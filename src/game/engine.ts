import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  BALANCE,
  DIRS,
  LEVELS,
  type AdaptiveDifficulty,
  type BrainTelemetry,
  type CellCoord,
  type DirKey,
  type EndStats,
  type GameMode,
  type HUDState,
} from './constants';
import { Maze } from './maze';
import { findPathAStar } from './pathfinding';
import { EnemyAI, loadAdapt, saveAdapt } from './enemyAI';
import { AudioEngine } from './audio';
import { buildProceduralTextures, type ProceduralTextures } from './textures';
import {
  buildBatteryModel,
  buildExitDoor,
  buildFragmentModel,
  buildKeyModel,
  buildLockerModel,
  buildMonsterModel,
  type ExitDoorModel,
  type MonsterModel,
} from './models';

export interface EngineCallbacks {
  onModeChange: (mode: GameMode) => void;
  onHUDUpdate: (hud: HUDState) => void;
  onBrainUpdate: (telemetry: BrainTelemetry) => void;
  onDeath: (stats: EndStats) => void;
  onWin: (stats: EndStats) => void;
  onJumpScare: (active: boolean) => void;
  onLockerOverlay: (active: boolean) => void;
  onEffects: (heartbeatOpacity: number, chromaticOpacity: number) => void;
  onWebGLError: () => void;
}

interface WallRecord {
  r: number;
  c: number;
  dir: DirKey;
  mesh: THREE.Mesh;
  closed: boolean;
  targetY: number;
  locked: boolean;
}

interface CollectibleItem {
  mesh: THREE.Group;
  cell: CellCoord;
  x: number;
  z: number;
  collected: boolean;
}

interface LockerItem {
  mesh: THREE.Group;
  cell: CellCoord;
  x: number;
  z: number;
  yaw: number;
}

interface DecoyItem {
  mesh: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  landed: boolean;
  life: number;
  pulseAt: number;
}

interface ParticleItem {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  vx: number;
  vy: number;
  vz: number;
}

const _mat4 = new THREE.Matrix4();

export class LabyrinthEngine {
  private readonly container: HTMLElement;
  private readonly cb: EngineCallbacks;
  private readonly isSoftwareGl: boolean;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly canvas: HTMLCanvasElement;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly flashlight: THREE.SpotLight;
  private readonly textures: ProceduralTextures;
  readonly audio = new AudioEngine();
  private adapt: AdaptiveDifficulty = loadAdapt();

  private minimapCanvas: HTMLCanvasElement | null = null;
  private brainCanvas: HTMLCanvasElement | null = null;

  mode: GameMode = 'TITLE';
  selectedLevelIdx = 0;
  levelIdx = 0;
  private maze: Maze | null = null;
  private worldGroup: THREE.Group | null = null;
  private wallRecords: WallRecord[] = [];
  private shiftAnim: WallRecord[] = [];
  private shiftTimer = BALANCE.MAZE_SHIFT_INTERVAL_SEC;
  private shiftWarningPlayed = false;
  private elapsedSec = 0;
  private noiseScore = 0;
  private heartbeatPhase = 0;
  private shakeIntensity = 0;
  private toastText = '';
  private toastTimer = 0;
  private explored: Uint8Array[] = [];
  private breadcrumbTimer = 0;
  private breadcrumbMesh: THREE.Mesh | null = null;
  private particles: ParticleItem[] = [];
  private dustPoints: THREE.Points | null = null;
  private decoys: DecoyItem[] = [];
  private keyObj: CollectibleItem | null = null;
  private exitObj: (ExitDoorModel & { cell: CellCoord; x: number; z: number; unlocked: boolean }) | null = null;
  private batteries: CollectibleItem[] = [];
  private fragments: CollectibleItem[] = [];
  private lockers: LockerItem[] = [];
  private enemyModel: MonsterModel | null = null;
  private enemyAI: EnemyAI | null = null;

  private player = {
    x: 0,
    z: 0,
    yaw: 0,
    pitch: 0,
    cell: { r: 0, c: 0 } as CellCoord,
    stamina: BALANCE.PLAYER_MAX_STAMINA,
    battery: BALANCE.FLASHLIGHT_BATTERY_MAX,
    flashlightOn: true,
    hasKey: false,
    fragsCollected: 0,
    decoysLeft: 2,
    hiding: false,
    hidingLocker: null as LockerItem | null,
    bobPhase: 0,
    currentNoise: 0,
    lastBumpAt: -10,
  };

  private keys: Record<string, boolean> = {};
  private pointerLocked = false;
  private dragLooking = false;
  private lastMouseX = 0;
  private lastMouseY = 0;
  private lastMs = performance.now();
  private lastHudEmitMs = 0;
  private lastBrainEmitMs = 0;
  private frameId = 0;
  private scareTimeout = 0;
  private disposed = false;

  constructor(container: HTMLElement, cb: EngineCallbacks) {
    this.container = container;
    this.cb = cb;

    this.isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas');
        const gl = probe.getContext('webgl2') || probe.getContext('webgl');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const gpu = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    this.canvas = document.createElement('canvas');
    this.canvas.className = 'block w-full h-full';
    this.canvas.setAttribute('aria-label', 'The Labyrinth Hunter 3D game viewport');

    try {
      this.renderer = new THREE.WebGLRenderer({
        canvas: this.canvas,
        antialias: !this.isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      this.cb.onWebGLError();
      throw new Error('WebGL unavailable');
    }

    this.container.appendChild(this.canvas);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(window.innerWidth, window.innerHeight);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x06080a);
    this.scene.fog = new THREE.FogExp2(0x06080a, 0.068);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    if ('environmentIntensity' in this.scene) {
      (this.scene as THREE.Scene & { environmentIntensity: number }).environmentIntensity = 0.22;
    }
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.08, 70);
    this.scene.add(this.camera);

    const hemi = new THREE.HemisphereLight(0x2d3b4d, 0x0c0e11, 0.26);
    this.scene.add(hemi);

    this.flashlight = new THREE.SpotLight(0xffe6b8, 16.5, 28, Math.PI / 5.4, 0.62, 1.5);
    this.flashlight.position.set(0.18, -0.14, -0.05);
    this.flashlight.target.position.set(0, -0.08, -10);
    if (!this.isSoftwareGl) {
      this.flashlight.castShadow = true;
      this.flashlight.shadow.mapSize.set(1024, 1024);
      this.flashlight.shadow.bias = -0.0005;
      this.flashlight.shadow.normalBias = 0.02;
    }
    this.camera.add(this.flashlight);
    this.camera.add(this.flashlight.target);

    const personalGlow = new THREE.PointLight(0x88a4c0, 0.85, 6.5, 2);
    this.camera.add(personalGlow);

    this.textures = buildProceduralTextures(this.renderer.capabilities.getMaxAnisotropy());

    this.bindEvents();
    this.buildLevel(0);
    if (!this.isSoftwareGl) this.renderer.compile(this.scene, this.camera);
    this.tick();
  }

  setMinimapCanvas(cv: HTMLCanvasElement | null): void {
    this.minimapCanvas = cv;
    if (cv) this.renderMinimap();
  }

  setBrainCanvas(cv: HTMLCanvasElement | null): void {
    this.brainCanvas = cv;
    if (cv && this.mode === 'BRAIN') {
      this.renderAIBrain();
    }
  }

  setSelectedLevel(idx: number): void {
    this.selectedLevelIdx = idx;
    this.buildLevel(idx);
  }

  setMode(mode: GameMode): void {
    this.mode = mode;
    this.cb.onModeChange(mode);
    if (mode !== 'PLAYING' && document.pointerLockElement === this.canvas) {
      document.exitPointerLock?.();
    }
    if (mode === 'BRAIN') {
      requestAnimationFrame(() => this.renderAIBrain());
    }
    if (mode === 'PLAYING') {
      this.canvas.requestPointerLock?.();
    }
  }

  startLevel(idx: number): void {
    this.audio.init();
    this.buildLevel(idx);
    this.setMode('PLAYING');
    this.showToast(`${LEVELS[idx].name} — ${BALANCE.LEVEL_START_GRACE_SEC}s grace period`, 2.6);
    this.emitHUD();
  }

  toggleMute(): boolean {
    this.audio.init();
    this.audio.setMuted(!this.audio.muted);
    return this.audio.muted;
  }

  setVolume(v: number): void {
    this.audio.init();
    this.audio.setVolume(v);
  }

  returnToTitle(): void {
    this.cb.onLockerOverlay(false);
    this.buildLevel(this.selectedLevelIdx);
    this.setMode('TITLE');
  }

  private showToast(msg: string, dur = 2.6): void {
    this.toastText = msg;
    this.toastTimer = dur;
  }

  private bindEvents(): void {
    this.canvas.addEventListener('webglcontextlost', this.onContextLost);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
    this.canvas.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('resize', this.onResize);
  }

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    window.clearTimeout(this.scareTimeout);
    this.canvas.removeEventListener('webglcontextlost', this.onContextLost);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
    this.canvas.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('resize', this.onResize);
    this.clearLevel();
    this.textures.dispose();
    this.audio.dispose();
    this.renderer.dispose();
    if (this.canvas.parentElement === this.container) {
      this.container.removeChild(this.canvas);
    }
  }

  private onContextLost = (e: Event): void => {
    e.preventDefault();
  };

  private onPointerLockChange = (): void => {
    this.pointerLocked = document.pointerLockElement === this.canvas;
  };

  private onMouseDown = (e: MouseEvent): void => {
    if (this.mode === 'PLAYING' && !this.pointerLocked) {
      this.dragLooking = true;
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
      this.canvas.requestPointerLock?.();
    }
  };

  private onMouseUp = (): void => {
    this.dragLooking = false;
  };

  private onMouseMove = (e: MouseEvent): void => {
    if (this.mode !== 'PLAYING') return;
    let dx = 0;
    let dy = 0;
    if (this.pointerLocked) {
      dx = e.movementX || 0;
      dy = e.movementY || 0;
    } else if (this.dragLooking) {
      dx = e.clientX - this.lastMouseX;
      dy = e.clientY - this.lastMouseY;
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
    } else {
      return;
    }
    const sens = 0.0023;
    this.player.yaw -= dx * sens;
    this.player.pitch = THREE.MathUtils.clamp(this.player.pitch - dy * sens, -1.25, 1.25);
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    this.keys[e.code] = true;
    if (e.code === 'Tab') {
      e.preventDefault();
      if (this.mode === 'PLAYING') this.setMode('BRAIN');
      else if (this.mode === 'BRAIN') this.setMode('PLAYING');
    } else if (e.code === 'KeyP' || e.code === 'Escape') {
      if (this.mode === 'PLAYING') this.setMode('PAUSED');
      else if (this.mode === 'PAUSED') this.setMode('PLAYING');
      else if (this.mode === 'BRAIN') this.setMode('PLAYING');
    } else if (e.code === 'KeyF' && this.mode === 'PLAYING') {
      if (this.player.battery > 0) {
        this.player.flashlightOn = !this.player.flashlightOn;
        this.audio.playFlashlightClick(this.player.flashlightOn);
      }
    } else if (e.code === 'KeyE' && this.mode === 'PLAYING') {
      this.throwDecoy();
    } else if (e.code === 'Space' && this.mode === 'PLAYING') {
      e.preventDefault();
      this.toggleLocker();
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys[e.code] = false;
  };

  private onResize = (): void => {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  };

  private clearLevel(): void {
    if (this.worldGroup) {
      this.scene.remove(this.worldGroup);
      this.worldGroup.traverse((obj) => {
        if ((obj as THREE.Mesh).geometry) (obj as THREE.Mesh).geometry.dispose();
      });
      this.worldGroup = null;
    }
    this.particles.forEach((p) => this.scene.remove(p.mesh));
    this.particles = [];
    this.decoys.forEach((d) => this.scene.remove(d.mesh));
    this.decoys = [];
    if (this.breadcrumbMesh) {
      this.scene.remove(this.breadcrumbMesh);
      this.breadcrumbMesh.geometry.dispose();
      this.breadcrumbMesh = null;
    }
    if (this.dustPoints) {
      this.scene.remove(this.dustPoints);
      this.dustPoints.geometry.dispose();
      (this.dustPoints.material as THREE.Material).dispose();
      this.dustPoints = null;
    }
  }

  private buildDust(width: number, depth: number): void {
    const count = 260;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * width;
      pos[i * 3 + 1] = 0.25 + Math.random() * (BALANCE.WALL_HEIGHT - 0.5);
      pos[i * 3 + 2] = (Math.random() - 0.5) * depth;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xffe4b8,
      size: 0.055,
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
    });
    this.dustPoints = new THREE.Points(geo, mat);
    this.scene.add(this.dustPoints);
  }

  private spawnBurst(x: number, y: number, z: number, colorHex: number, count = 24, speed = 3.2): void {
    const geo = new THREE.SphereGeometry(0.055, 5, 5);
    const mat = new THREE.MeshBasicMaterial({ color: colorHex });
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, y, z);
      this.scene.add(mesh);
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI;
      const sp = speed * (0.4 + Math.random() * 0.8);
      this.particles.push({
        mesh,
        life: 0.7 + Math.random() * 0.6,
        maxLife: 1.3,
        vx: Math.sin(phi) * Math.cos(theta) * sp,
        vy: Math.abs(Math.cos(phi)) * sp + 0.8,
        vz: Math.sin(phi) * Math.sin(theta) * sp,
      });
    }
  }

  buildLevel(idx: number): void {
    this.clearLevel();
    this.levelIdx = idx;
    const cfg = LEVELS[idx];
    const maze = new Maze(cfg.rows, cfg.cols, cfg.braidRate);
    this.maze = maze;
    this.wallRecords = [];
    this.shiftAnim = [];
    this.shiftTimer = cfg.shiftInterval;
    this.shiftWarningPlayed = false;
    this.elapsedSec = 0;
    this.noiseScore = 0;
    this.breadcrumbTimer = 0;
    this.toastText = '';
    this.toastTimer = 0;
    this.explored = Array.from({ length: cfg.rows }, () => new Uint8Array(cfg.cols));

    const group = new THREE.Group();
    this.worldGroup = group;

    const totalW = cfg.cols * BALANCE.CELL_SIZE;
    const totalD = cfg.rows * BALANCE.CELL_SIZE;

    this.textures.floorMap.repeat.set(cfg.cols / 2, cfg.rows / 2);
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(totalW, totalD),
      new THREE.MeshStandardMaterial({ map: this.textures.floorMap, roughness: 0.78, metalness: 0.14 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    group.add(floor);

    this.textures.ceilMap.repeat.set(cfg.cols, cfg.rows);
    const ceil = new THREE.Mesh(
      new THREE.PlaneGeometry(totalW, totalD),
      new THREE.MeshStandardMaterial({ map: this.textures.ceilMap, roughness: 0.95, metalness: 0.05 })
    );
    ceil.rotation.x = Math.PI / 2;
    ceil.position.y = BALANCE.WALL_HEIGHT;
    group.add(ceil);

    const wallMat = new THREE.MeshStandardMaterial({
      map: this.textures.wallMap,
      bumpMap: this.textures.wallBump,
      bumpScale: 0.055,
      roughness: 0.88,
      metalness: 0.08,
    });
    const horizGeo = new THREE.BoxGeometry(
      BALANCE.CELL_SIZE + BALANCE.WALL_THICKNESS,
      BALANCE.WALL_HEIGHT,
      BALANCE.WALL_THICKNESS
    );
    const vertGeo = new THREE.BoxGeometry(
      BALANCE.WALL_THICKNESS,
      BALANCE.WALL_HEIGHT,
      BALANCE.CELL_SIZE + BALANCE.WALL_THICKNESS
    );
    const outerH: THREE.Matrix4[] = [];
    const outerV: THREE.Matrix4[] = [];

    for (let r = 0; r < cfg.rows; r++) {
      for (let c = 0; c < cfg.cols; c++) {
        const wPos = maze.cellToWorld(r, c);
        if (r === 0) {
          _mat4.makeTranslation(wPos.x, BALANCE.WALL_HEIGHT / 2, wPos.z - BALANCE.CELL_SIZE / 2);
          outerH.push(_mat4.clone());
        }
        if (r === cfg.rows - 1) {
          _mat4.makeTranslation(wPos.x, BALANCE.WALL_HEIGHT / 2, wPos.z + BALANCE.CELL_SIZE / 2);
          outerH.push(_mat4.clone());
        } else {
          const closed = maze.grid[r][c].walls.S;
          const mesh = new THREE.Mesh(horizGeo, wallMat);
          mesh.position.set(
            wPos.x,
            closed ? BALANCE.WALL_HEIGHT / 2 : -BALANCE.WALL_HEIGHT * 0.52,
            wPos.z + BALANCE.CELL_SIZE / 2
          );
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          group.add(mesh);
          this.wallRecords.push({ r, c, dir: 'S', mesh, closed, targetY: mesh.position.y, locked: false });
        }

        if (c === 0) {
          _mat4.makeTranslation(wPos.x - BALANCE.CELL_SIZE / 2, BALANCE.WALL_HEIGHT / 2, wPos.z);
          outerV.push(_mat4.clone());
        }
        if (c === cfg.cols - 1) {
          _mat4.makeTranslation(wPos.x + BALANCE.CELL_SIZE / 2, BALANCE.WALL_HEIGHT / 2, wPos.z);
          outerV.push(_mat4.clone());
        } else {
          const closed = maze.grid[r][c].walls.E;
          const mesh = new THREE.Mesh(vertGeo, wallMat);
          mesh.position.set(
            wPos.x + BALANCE.CELL_SIZE / 2,
            closed ? BALANCE.WALL_HEIGHT / 2 : -BALANCE.WALL_HEIGHT * 0.52,
            wPos.z
          );
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          group.add(mesh);
          this.wallRecords.push({ r, c, dir: 'E', mesh, closed, targetY: mesh.position.y, locked: false });
        }
      }
    }

    const instH = new THREE.InstancedMesh(horizGeo, wallMat, outerH.length);
    outerH.forEach((m, i) => instH.setMatrixAt(i, m));
    instH.computeBoundingSphere();
    instH.receiveShadow = true;
    group.add(instH);

    const instV = new THREE.InstancedMesh(vertGeo, wallMat, outerV.length);
    outerV.forEach((m, i) => instV.setMatrixAt(i, m));
    instV.computeBoundingSphere();
    instV.receiveShadow = true;
    group.add(instV);

    const distMap = maze.bfsDistances(0, 0);
    const cellsByDist: Array<{ r: number; c: number; d: number }> = [];
    for (let r = 0; r < cfg.rows; r++) {
      for (let c = 0; c < cfg.cols; c++) {
        if (r === 0 && c === 0) continue;
        cellsByDist.push({ r, c, d: distMap[r][c] });
      }
    }
    cellsByDist.sort((a, b) => b.d - a.d);
    const used = new Set<string>(['0,0']);

    const takeCell = (filterFn: (x: { r: number; c: number; d: number }) => boolean) => {
      const list = cellsByDist.filter((x) => !used.has(`${x.r},${x.c}`) && filterFn(x));
      const pick =
        list.length > 0
          ? list[Math.floor(Math.random() * Math.min(list.length, 6))]
          : cellsByDist[0];
      used.add(`${pick.r},${pick.c}`);
      return pick;
    };

    const exitCell = { r: cfg.rows - 1, c: cfg.cols - 1 };
    used.add(`${exitCell.r},${exitCell.c}`);
    const exitW = maze.cellToWorld(exitCell.r, exitCell.c);
    const exitModel = buildExitDoor();
    exitModel.group.position.set(exitW.x, 0, exitW.z + BALANCE.CELL_SIZE * 0.44);
    exitModel.group.rotation.y = Math.PI;
    group.add(exitModel.group);
    this.exitObj = { ...exitModel, cell: exitCell, x: exitW.x, z: exitW.z, unlocked: false };

    const maxD = cellsByDist[0].d;
    const keyCell = takeCell((x) => x.d >= maxD * 0.5 && x.d <= maxD * 0.92);
    const keyW = maze.cellToWorld(keyCell.r, keyCell.c);
    const keyMesh = buildKeyModel();
    keyMesh.position.set(keyW.x, 1.35, keyW.z);
    group.add(keyMesh);
    this.keyObj = { mesh: keyMesh, cell: keyCell, x: keyW.x, z: keyW.z, collected: false };

    this.fragments = [];
    for (let i = 0; i < 3; i++) {
      const fc = takeCell((x) => x.d >= maxD * (0.18 + i * 0.22));
      const fw = maze.cellToWorld(fc.r, fc.c);
      const fm = buildFragmentModel();
      fm.position.set(fw.x, 1.3, fw.z);
      group.add(fm);
      this.fragments.push({ mesh: fm, cell: fc, x: fw.x, z: fw.z, collected: false });
    }

    this.batteries = [];
    for (let i = 0; i < cfg.batteries; i++) {
      const bc = takeCell((x) => x.d >= 2);
      const bw = maze.cellToWorld(bc.r, bc.c);
      const bm = buildBatteryModel();
      bm.position.set(bw.x, 0.85, bw.z);
      group.add(bm);
      this.batteries.push({ mesh: bm, cell: bc, x: bw.x, z: bw.z, collected: false });
    }

    this.lockers = [];
    for (let i = 0; i < cfg.lockers; i++) {
      const lc = takeCell((x) => x.d >= 2 && DIRS.some((d) => maze.grid[x.r][x.c].walls[d.key]));
      const wallDir = DIRS.find((d) => maze.grid[lc.r][lc.c].walls[d.key]) || DIRS[0];
      const lw = maze.cellToWorld(lc.r, lc.c);
      const lm = buildLockerModel();
      const off = BALANCE.CELL_SIZE * 0.36;
      lm.position.set(lw.x + wallDir.dc * off, 0, lw.z + wallDir.dr * off);
      lm.rotation.y = Math.atan2(-wallDir.dc, -wallDir.dr);
      group.add(lm);
      for (const wr of this.wallRecords) {
        if (
          (wr.r === lc.r && wr.c === lc.c && wr.dir === wallDir.key) ||
          (wr.r === lc.r + wallDir.dr && wr.c === lc.c + wallDir.dc && wr.dir === wallDir.opp)
        ) {
          wr.locked = true;
        }
      }
      this.lockers.push({ mesh: lm, cell: lc, x: lm.position.x, z: lm.position.z, yaw: lm.rotation.y });
    }

    const monsterCell = takeCell((x) => x.d >= maxD * 0.58);
    this.enemyModel = buildMonsterModel();
    group.add(this.enemyModel.root);
    this.enemyAI = new EnemyAI(maze, cfg, this.adapt);
    this.enemyAI.spawnAt(monsterCell.r, monsterCell.c);

    const pStart = maze.cellToWorld(0, 0);
    const firstOpen = maze.neighbors(0, 0)[0] || { r: 0, c: 1, dir: 'E' as DirKey };
    const initYaw = Math.atan2(-firstOpen.c, -firstOpen.r);
    this.player = {
      x: pStart.x,
      z: pStart.z,
      yaw: initYaw,
      pitch: 0,
      cell: { r: 0, c: 0 },
      stamina: BALANCE.PLAYER_MAX_STAMINA,
      battery: BALANCE.FLASHLIGHT_BATTERY_MAX,
      flashlightOn: true,
      hasKey: false,
      fragsCollected: 0,
      decoysLeft: cfg.decoys,
      hiding: false,
      hidingLocker: null,
      bobPhase: 0,
      currentNoise: 0,
      lastBumpAt: -10,
    };
    this.explored[0][0] = 1;

    this.scene.add(group);
    this.buildDust(totalW, totalD);
    this.cb.onLockerOverlay(false);
    this.cb.onEffects(0, 0);
    this.camera.position.set(pStart.x, BALANCE.PLAYER_EYE_HEIGHT, pStart.z);
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.set(0, initYaw, 0);
  }

  private triggerMazeShift(): void {
    if (!this.maze || !this.enemyAI) return;
    const cfg = LEVELS[this.levelIdx];
    const maze = this.maze;
    const pCell = this.player.cell;
    const eCell = maze.worldToCell(this.enemyAI.x, this.enemyAI.z);

    const eligible = this.wallRecords.filter((w) => {
      if (w.locked) return false;
      const d = DIRS.find((x) => x.key === w.dir)!;
      const nr = w.r + d.dr;
      const nc = w.c + d.dc;
      const touchesActor =
        (w.r === pCell.r && w.c === pCell.c) ||
        (nr === pCell.r && nc === pCell.c) ||
        (w.r === eCell.r && w.c === eCell.c) ||
        (nr === eCell.r && nc === eCell.c);
      return !touchesActor;
    });

    for (let i = eligible.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [eligible[i], eligible[j]] = [eligible[j], eligible[i]];
    }

    let shifted = 0;
    for (const w of eligible) {
      if (shifted >= cfg.shiftWalls) break;
      const nextClosed = !w.closed;
      if (!nextClosed) {
        maze.setWallBetween(w.r, w.c, w.dir, false);
        w.closed = false;
        w.targetY = -BALANCE.WALL_HEIGHT * 0.52;
        this.shiftAnim.push(w);
        shifted++;
      } else {
        maze.setWallBetween(w.r, w.c, w.dir, true);
        if (maze.isFullyConnected()) {
          w.closed = true;
          w.targetY = BALANCE.WALL_HEIGHT / 2;
          this.shiftAnim.push(w);
          shifted++;
        } else {
          maze.setWallBetween(w.r, w.c, w.dir, false);
        }
      }
    }

    if (shifted > 0) {
      this.audio.playMazeShiftRumble(2.4);
      this.shakeIntensity = Math.max(this.shakeIntensity, 0.22);
      this.enemyAI.replanNow();
      this.showToast(`Labyrinth shifted — ${shifted} walls moved`, 3.0);
    }
  }

  private showBreadcrumbCompass(): void {
    if (!this.maze || !this.keyObj || !this.exitObj) return;
    if (this.breadcrumbMesh) {
      this.scene.remove(this.breadcrumbMesh);
      this.breadcrumbMesh.geometry.dispose();
      this.breadcrumbMesh = null;
    }
    const goal = this.player.hasKey ? this.exitObj.cell : this.keyObj.cell;
    const res = findPathAStar(this.maze, this.player.cell, goal);
    if (res.path.length < 2) return;
    const pts = res.path.map((c) => {
      const w = this.maze!.cellToWorld(c.r, c.c);
      return new THREE.Vector3(w.x, 0.08, w.z);
    });
    const curve = new THREE.CatmullRomCurve3(pts);
    const geo = new THREE.TubeGeometry(curve, Math.max(24, pts.length * 6), 0.045, 5, false);
    const mat = new THREE.MeshBasicMaterial({
      color: this.player.hasKey ? 0x10b981 : 0xf59e0b,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    this.breadcrumbMesh = new THREE.Mesh(geo, mat);
    this.scene.add(this.breadcrumbMesh);
    this.breadcrumbTimer = BALANCE.BREADCRUMB_DURATION_SEC;
  }

  private throwDecoy(): void {
    if (this.player.hiding || this.player.decoysLeft <= 0) return;
    this.player.decoysLeft--;
    const dirX = -Math.sin(this.player.yaw);
    const dirZ = -Math.cos(this.player.yaw);
    const mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.08, 0.22, 10),
      new THREE.MeshStandardMaterial({
        color: 0xe59a32,
        emissive: 0xd97706,
        emissiveIntensity: 1.5,
        metalness: 0.8,
        roughness: 0.25,
      })
    );
    mesh.position.set(this.player.x + dirX * 0.6, 1.35, this.player.z + dirZ * 0.6);
    this.scene.add(mesh);
    this.decoys.push({
      mesh,
      x: mesh.position.x,
      y: 1.35,
      z: mesh.position.z,
      vx: dirX * 9.0,
      vy: 2.2,
      vz: dirZ * 9.0,
      landed: false,
      life: 9.0,
      pulseAt: 0,
    });
    this.showToast('Decoy thrown', 1.5);
  }

  private toggleLocker(): void {
    const p = this.player;
    if (p.hiding) {
      const l = p.hidingLocker;
      p.hiding = false;
      p.hidingLocker = null;
      if (l) {
        p.x = l.x + Math.sin(l.yaw) * 0.88;
        p.z = l.z + Math.cos(l.yaw) * 0.88;
      }
      this.cb.onLockerOverlay(false);
      this.audio.playLockerCreak(false);
      return;
    }
    const near = this.lockers.find((l) => Math.hypot(p.x - l.x, p.z - l.z) < 1.8);
    if (near) {
      p.hiding = true;
      p.hidingLocker = near;
      p.yaw = near.yaw;
      p.pitch = 0;
      p.currentNoise = 0;
      this.cb.onLockerOverlay(true);
      this.audio.playLockerCreak(true);
    }
  }

  private resolveWallCollision(nx: number, nz: number): { x: number; z: number; bumped: boolean } {
    const maze = this.maze!;
    const r = BALANCE.PLAYER_RADIUS;
    let cx = nx;
    let cz = nz;
    let bumped = false;
    const cell = maze.worldToCell(cx, cz);
    const cw = maze.cellToWorld(cell.r, cell.c);
    const minBound = BALANCE.CELL_SIZE / 2 - BALANCE.WALL_THICKNESS / 2 - r;

    if (maze.grid[cell.r][cell.c].walls.N && cz - cw.z < -minBound) {
      cz = cw.z - minBound;
      bumped = true;
    }
    if (maze.grid[cell.r][cell.c].walls.S && cz - cw.z > minBound) {
      cz = cw.z + minBound;
      bumped = true;
    }
    if (maze.grid[cell.r][cell.c].walls.W && cx - cw.x < -minBound) {
      cx = cw.x - minBound;
      bumped = true;
    }
    if (maze.grid[cell.r][cell.c].walls.E && cx - cw.x > minBound) {
      cx = cw.x + minBound;
      bumped = true;
    }

    const limitX = (maze.cols * BALANCE.CELL_SIZE) / 2 - BALANCE.WALL_THICKNESS / 2 - r;
    const limitZ = (maze.rows * BALANCE.CELL_SIZE) / 2 - BALANCE.WALL_THICKNESS / 2 - r;
    return {
      x: Math.max(-limitX, Math.min(limitX, cx)),
      z: Math.max(-limitZ, Math.min(limitZ, cz)),
      bumped,
    };
  }

  private updatePlayer(dt: number, nowSec: number): string {
    const p = this.player;
    const maze = this.maze!;
    if (this.keys['ArrowLeft']) p.yaw += dt * 2.2;
    if (this.keys['ArrowRight']) p.yaw -= dt * 2.2;

    if (p.hiding && p.hidingLocker) {
      p.stamina = Math.min(BALANCE.PLAYER_MAX_STAMINA, p.stamina + BALANCE.STAMINA_REGEN_PER_SEC * dt);
      p.currentNoise = THREE.MathUtils.damp(p.currentNoise, 0, 10, dt);
      const l = p.hidingLocker;
      this.camera.position.set(
        l.x + Math.sin(l.yaw) * 0.25,
        BALANCE.PLAYER_EYE_HEIGHT * 0.94,
        l.z + Math.cos(l.yaw) * 0.25
      );
      this.camera.rotation.order = 'YXZ';
      this.camera.rotation.set(p.pitch * 0.35, p.yaw, 0);
      return 'Space — Exit locker';
    }

    const fwd =
      (this.keys['KeyW'] || this.keys['ArrowUp'] ? 1 : 0) -
      (this.keys['KeyS'] || this.keys['ArrowDown'] ? 1 : 0);
    const strafe = (this.keys['KeyD'] ? 1 : 0) - (this.keys['KeyA'] ? 1 : 0);
    const moving = fwd !== 0 || strafe !== 0;
    const wantsSprint =
      Boolean(this.keys['ShiftLeft'] || this.keys['ShiftRight']) && moving && p.stamina > 2;

    const speed = wantsSprint ? BALANCE.PLAYER_SPRINT_SPEED : BALANCE.PLAYER_WALK_SPEED;
    if (wantsSprint) {
      p.stamina = Math.max(0, p.stamina - BALANCE.STAMINA_DRAIN_PER_SEC * dt);
    } else {
      p.stamina = Math.min(
        BALANCE.PLAYER_MAX_STAMINA,
        p.stamina + BALANCE.STAMINA_REGEN_PER_SEC * (moving ? 0.55 : 1.0) * dt
      );
    }

    if (moving) {
      const len = Math.hypot(fwd, strafe) || 1;
      const mf = fwd / len;
      const ms = strafe / len;
      const fx = -Math.sin(p.yaw);
      const fz = -Math.cos(p.yaw);
      const rx = Math.cos(p.yaw);
      const rz = -Math.sin(p.yaw);
      const res = this.resolveWallCollision(
        p.x + (fx * mf + rx * ms) * speed * dt,
        p.z + (fz * mf + rz * ms) * speed * dt
      );
      p.x = res.x;
      p.z = res.z;

      this.audio.playPlayerStep(wantsSprint, nowSec);
      p.bobPhase += dt * (wantsSprint ? 13.5 : 8.2);
      p.currentNoise = THREE.MathUtils.damp(p.currentNoise, wantsSprint ? 1.0 : 0.24, 8, dt);
      this.noiseScore += (wantsSprint ? 18 : 2.2) * dt;

      if (wantsSprint) {
        this.enemyAI?.emitNoise(p.x, p.z, BALANCE.HEARING_SPRINT_RANGE, 2, 'It heard you sprinting');
      } else {
        this.enemyAI?.emitNoise(p.x, p.z, BALANCE.HEARING_WALK_RANGE, 0.5, 'It caught faint footsteps');
      }
      if (res.bumped && wantsSprint && nowSec - p.lastBumpAt > 0.9) {
        p.lastBumpAt = nowSec;
        this.audio.playWallBump();
        this.shakeIntensity = Math.max(this.shakeIntensity, 0.14);
        this.enemyAI?.emitNoise(p.x, p.z, BALANCE.HEARING_BUMP_RANGE, 2.2, 'It heard you crash into a wall');
        this.noiseScore += 14;
      }
    } else {
      p.currentNoise = THREE.MathUtils.damp(p.currentNoise, 0, 9, dt);
    }

    p.cell = maze.worldToCell(p.x, p.z);
    this.explored[p.cell.r][p.cell.c] = 1;
    for (const n of maze.neighbors(p.cell.r, p.cell.c)) this.explored[n.r][n.c] = 1;

    const cfg = LEVELS[this.levelIdx];
    if (p.flashlightOn && p.battery > 0) {
      p.battery = Math.max(0, p.battery - cfg.batteryDrain * dt);
      if (p.battery === 0) {
        p.flashlightOn = false;
        this.audio.playFlashlightClick(false);
        this.showToast('Flashlight battery depleted', 2.4);
      }
    }
    if (p.flashlightOn) {
      const low = p.battery < 22;
      const flick = low
        ? Math.random() < 0.14
          ? 0.25
          : 0.72 + Math.sin(nowSec * 31) * 0.22
        : 0.96 + Math.sin(nowSec * 19) * 0.04;
      this.flashlight.intensity = 16.5 * flick;
    } else {
      this.flashlight.intensity = 0;
    }

    const targetFov = wantsSprint ? 78 : 72;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 7, dt);
      this.camera.updateProjectionMatrix();
    }

    const bobY = moving
      ? Math.sin(p.bobPhase) * (wantsSprint ? 0.085 : 0.042)
      : Math.sin(nowSec * 1.4) * 0.012;
    const shakeX = (Math.random() - 0.5) * this.shakeIntensity * 0.25;
    const shakeY = (Math.random() - 0.5) * this.shakeIntensity * 0.22;
    this.camera.position.set(p.x + shakeX, BALANCE.PLAYER_EYE_HEIGHT + bobY + shakeY, p.z);
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.set(p.pitch, p.yaw, 0);

    if (this.keyObj && !this.keyObj.collected && Math.hypot(p.x - this.keyObj.x, p.z - this.keyObj.z) < 1.18) {
      this.keyObj.collected = true;
      this.keyObj.mesh.visible = false;
      p.hasKey = true;
      this.audio.playKeyPickup();
      this.spawnBurst(this.keyObj.x, 1.35, this.keyObj.z, 0xfbbf24, 30, 3.6);
      if (this.exitObj) {
        this.exitObj.unlocked = true;
        this.exitObj.panelMat.color.setHex(0x0b3b2c);
        this.exitObj.panelMat.emissive.setHex(0x10b981);
        this.exitObj.panelMat.emissiveIntensity = 1.4;
        this.exitObj.beaconMat.color.setHex(0x10b981);
        this.exitObj.beaconMat.emissive.setHex(0x10b981);
        this.exitObj.light.color.setHex(0x10b981);
        this.spawnBurst(this.exitObj.x, 1.6, this.exitObj.z, 0x34d399, 32, 4.0);
      }
      this.audio.playDoorUnlock();
      this.showToast('Key acquired — Exit unlocked!', 3.2);
      if (this.breadcrumbTimer > 0) this.showBreadcrumbCompass();
    }

    for (const b of this.batteries) {
      if (!b.collected && Math.hypot(p.x - b.x, p.z - b.z) < 1.05) {
        b.collected = true;
        b.mesh.visible = false;
        p.battery = Math.min(BALANCE.FLASHLIGHT_BATTERY_MAX, p.battery + BALANCE.BATTERY_PICKUP_AMOUNT);
        this.audio.playBatteryPickup();
        this.showToast(`+${BALANCE.BATTERY_PICKUP_AMOUNT}% battery`, 1.8);
      }
    }

    for (const f of this.fragments) {
      if (!f.collected && Math.hypot(p.x - f.x, p.z - f.z) < 1.12) {
        f.collected = true;
        f.mesh.visible = false;
        p.fragsCollected++;
        this.audio.playFragmentPickup();
        this.spawnBurst(f.x, 1.3, f.z, 0x38bdf8, 24, 2.8);
        for (let rr = Math.max(0, f.cell.r - 4); rr <= Math.min(maze.rows - 1, f.cell.r + 4); rr++) {
          for (let cc = Math.max(0, f.cell.c - 4); cc <= Math.min(maze.cols - 1, f.cell.c + 4); cc++) {
            this.explored[rr][cc] = 1;
          }
        }
        this.showBreadcrumbCompass();
        this.showToast(`Map fragment ${p.fragsCollected}/3 — Breadcrumb active`, 3.2);
      }
    }

    if (this.exitObj) {
      const distExit = Math.hypot(p.x - this.exitObj.x, p.z - this.exitObj.z);
      if (this.exitObj.unlocked && distExit < 1.55) {
        this.onLevelWin();
        return '';
      }
      if (this.lockers.some((l) => Math.hypot(p.x - l.x, p.z - l.z) < 1.8)) {
        return 'Space — Hide in locker';
      }
      if (distExit < 2.6 && !this.exitObj.unlocked) {
        return 'Exit locked — Find the key first';
      }
    }
    return '';
  }

  private updateMonsterVisual(dt: number, nowSec: number): void {
    if (!this.enemyModel || !this.enemyAI) return;
    const m = this.enemyModel;
    const ai = this.enemyAI;
    m.root.position.set(ai.x, 0, ai.z);
    m.root.rotation.y = ai.yaw;

    const stride = nowSec * (ai.state === 'CHASE' ? 11.5 : 6.2);
    const amp = Math.min(0.65, ai.speed * 0.19);
    m.leftLeg.rotation.x = Math.sin(stride) * amp;
    m.rightLeg.rotation.x = -Math.sin(stride) * amp;
    m.leftArm.rotation.x = -Math.sin(stride) * amp * 1.15 - (ai.state === 'CHASE' ? 0.55 : 0.12);
    m.rightArm.rotation.x = Math.sin(stride) * amp * 1.15 - (ai.state === 'CHASE' ? 0.55 : 0.12);

    const targetLean = ai.state === 'CHASE' ? 0.36 : ai.state === 'INVESTIGATE' ? 0.16 : 0.06;
    m.torsoPivot.rotation.x = THREE.MathUtils.damp(m.torsoPivot.rotation.x, targetLean, 5, dt);
    m.torsoPivot.position.y = 1.22 + Math.abs(Math.sin(stride)) * 0.08;
    m.headGroup.rotation.z = Math.sin(nowSec * 2.1) * (ai.state === 'CHASE' ? 0.18 : 0.08);

    const colHex =
      ai.state === 'CHASE'
        ? 0xff1e1e
        : ai.state === 'INVESTIGATE'
          ? 0xf59e0b
          : ai.state === 'SEARCH'
            ? 0xc084fc
            : 0xffa64d;
    m.eyeMat.emissive.setHex(colHex);
    m.stateLight.color.setHex(colHex);
    m.stateLight.intensity = ai.state === 'CHASE' ? 3.2 : 1.6;
  }

  private updateDecoys(dt: number, nowSec: number): void {
    for (let i = this.decoys.length - 1; i >= 0; i--) {
      const d = this.decoys[i];
      d.life -= dt;
      if (d.life <= 0) {
        this.scene.remove(d.mesh);
        this.decoys.splice(i, 1);
        continue;
      }
      if (!d.landed) {
        d.vy -= 14.5 * dt;
        const col = this.resolveWallCollision(d.x + d.vx * dt, d.z + d.vz * dt);
        if (col.bumped) {
          d.vx *= -0.35;
          d.vz *= -0.35;
        }
        d.x = col.x;
        d.z = col.z;
        d.y += d.vy * dt;
        d.mesh.rotation.x += dt * 10;
        d.mesh.rotation.z += dt * 7;
        if (d.y <= 0.12) {
          d.y = 0.12;
          d.landed = true;
          d.pulseAt = nowSec;
          this.audio.playDecoyClatter(d.x, d.y, d.z);
          this.enemyAI?.emitNoise(d.x, d.z, BALANCE.HEARING_DECOY_RANGE, 4.0, 'It investigated the decoy clatter');
        }
        d.mesh.position.set(d.x, d.y, d.z);
      } else if (nowSec - d.pulseAt > 1.8 && d.life > 1.5) {
        d.pulseAt = nowSec;
        this.audio.playDecoyClatter(d.x, d.y, d.z);
        this.enemyAI?.emitNoise(d.x, d.z, BALANCE.HEARING_DECOY_RANGE, 3.5, 'It chased a ringing decoy');
      }
    }
  }

  private onPlayerCaught(): void {
    this.mode = 'DEATH';
    this.audio.playJumpScare();
    this.cb.onLockerOverlay(false);
    this.cb.onEffects(0, 0);
    this.cb.onJumpScare(true);
    if (document.pointerLockElement === this.canvas) document.exitPointerLock?.();

    const prevSpeed = this.adapt.speedMult;
    this.adapt.deaths++;
    this.adapt.speedMult = THREE.MathUtils.clamp(this.adapt.speedMult - 0.04, 0.85, 1.25);
    this.adapt.visionMult = THREE.MathUtils.clamp(this.adapt.visionMult - 0.04, 0.85, 1.25);
    saveAdapt(this.adapt);

    const cfg = LEVELS[this.levelIdx];
    const stats: EndStats = {
      levelId: cfg.id,
      levelName: cfg.name,
      isFinalLevel: this.levelIdx >= LEVELS.length - 1,
      elapsedSec: this.elapsedSec,
      timesSpotted: this.enemyAI?.timesSpotted ?? 0,
      noiseScore: Math.round(this.noiseScore),
      fragsCollected: this.player.fragsCollected,
      detectionReason: this.enemyAI?.lastDetectionReason ?? 'It tracked you through the corridor.',
      prevSpeedMult: prevSpeed,
      speedMult: this.adapt.speedMult,
    };

    this.scareTimeout = window.setTimeout(() => {
      this.cb.onJumpScare(false);
      this.cb.onDeath(stats);
      this.cb.onModeChange('DEATH');
    }, 620);
  }

  private onLevelWin(): void {
    this.mode = 'WIN';
    this.audio.playVictory();
    this.cb.onLockerOverlay(false);
    this.cb.onEffects(0, 0);
    if (document.pointerLockElement === this.canvas) document.exitPointerLock?.();

    const prevSpeed = this.adapt.speedMult;
    const clean = (this.enemyAI?.timesSpotted ?? 0) <= 1 && this.player.stamina > 30;
    if (clean) {
      this.adapt.cleanWins++;
      this.adapt.speedMult = THREE.MathUtils.clamp(this.adapt.speedMult + 0.05, 0.85, 1.25);
      this.adapt.visionMult = THREE.MathUtils.clamp(this.adapt.visionMult + 0.04, 0.85, 1.25);
      saveAdapt(this.adapt);
    }

    const cfg = LEVELS[this.levelIdx];
    this.cb.onWin({
      levelId: cfg.id,
      levelName: cfg.name,
      isFinalLevel: this.levelIdx >= LEVELS.length - 1,
      elapsedSec: this.elapsedSec,
      timesSpotted: this.enemyAI?.timesSpotted ?? 0,
      noiseScore: Math.round(this.noiseScore),
      fragsCollected: this.player.fragsCollected,
      detectionReason: '',
      prevSpeedMult: prevSpeed,
      speedMult: this.adapt.speedMult,
    });
    this.cb.onModeChange('WIN');
  }

  private emitHUD(promptText = ''): void {
    const cfg = LEVELS[this.levelIdx];
    this.cb.onHUDUpdate({
      elapsedSec: this.elapsedSec,
      levelId: cfg.id,
      levelName: cfg.name,
      tier: cfg.tier,
      rows: cfg.rows,
      cols: cfg.cols,
      hasKey: this.player.hasKey,
      fragsCollected: this.player.fragsCollected,
      decoysLeft: this.player.decoysLeft,
      shiftTimer: this.shiftTimer,
      stamina: this.player.stamina,
      maxStamina: BALANCE.PLAYER_MAX_STAMINA,
      battery: this.player.battery,
      flashlightOn: this.player.flashlightOn,
      currentNoise: this.player.currentNoise,
      hiding: this.player.hiding,
      promptText,
      toastText: this.toastTimer > 0 ? this.toastText : '',
    });
    this.renderMinimap();
  }

  private renderMinimap(): void {
    const cv = this.minimapCanvas;
    const maze = this.maze;
    if (!cv || !maze) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    const w = cv.width;
    const h = cv.height;
    ctx.fillStyle = '#080b0f';
    ctx.fillRect(0, 0, w, h);

    const pad = 8;
    const cs = Math.min((w - pad * 2) / maze.cols, (h - pad * 2) / maze.rows);
    const ox = (w - maze.cols * cs) / 2;
    const oy = (h - maze.rows * cs) / 2;

    for (let r = 0; r < maze.rows; r++) {
      for (let c = 0; c < maze.cols; c++) {
        if (!this.explored[r][c]) continue;
        const x = ox + c * cs;
        const y = oy + r * cs;
        ctx.fillStyle = 'rgba(203, 213, 225, 0.11)';
        ctx.fillRect(x, y, cs, cs);
        ctx.strokeStyle = 'rgba(203, 213, 225, 0.52)';
        ctx.lineWidth = 1.2;
        const cell = maze.grid[r][c];
        ctx.beginPath();
        if (cell.walls.N) { ctx.moveTo(x, y); ctx.lineTo(x + cs, y); }
        if (cell.walls.S) { ctx.moveTo(x, y + cs); ctx.lineTo(x + cs, y + cs); }
        if (cell.walls.W) { ctx.moveTo(x, y); ctx.lineTo(x, y + cs); }
        if (cell.walls.E) { ctx.moveTo(x + cs, y); ctx.lineTo(x + cs, y + cs); }
        ctx.stroke();
      }
    }

    if (this.keyObj && !this.keyObj.collected && this.explored[this.keyObj.cell.r][this.keyObj.cell.c]) {
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.arc(
        ox + (this.keyObj.cell.c + 0.5) * cs,
        oy + (this.keyObj.cell.r + 0.5) * cs,
        Math.max(2.6, cs * 0.25),
        0,
        Math.PI * 2
      );
      ctx.fill();
    }

    if (this.exitObj && (this.explored[this.exitObj.cell.r][this.exitObj.cell.c] || this.player.hasKey)) {
      ctx.fillStyle = this.exitObj.unlocked ? '#10b981' : '#ef4444';
      ctx.fillRect(
        ox + (this.exitObj.cell.c + 0.25) * cs,
        oy + (this.exitObj.cell.r + 0.25) * cs,
        cs * 0.5,
        cs * 0.5
      );
    }

    const pc = maze.worldToCell(this.player.x, this.player.z);
    ctx.save();
    ctx.translate(ox + (pc.c + 0.5) * cs, oy + (pc.r + 0.5) * cs);
    ctx.rotate(-this.player.yaw);
    ctx.fillStyle = '#eceae4';
    ctx.beginPath();
    ctx.moveTo(0, -Math.max(4, cs * 0.36));
    ctx.lineTo(-Math.max(2.8, cs * 0.24), Math.max(3, cs * 0.25));
    ctx.lineTo(Math.max(2.8, cs * 0.24), Math.max(3, cs * 0.25));
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  private renderAIBrain(): void {
    const cv = this.brainCanvas;
    const maze = this.maze;
    const ai = this.enemyAI;
    if (!cv || !maze || !ai) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;

    const W = cv.width;
    const H = cv.height;
    ctx.fillStyle = '#07090d';
    ctx.fillRect(0, 0, W, H);
    const pad = 20;
    const cs = Math.min((W - pad * 2) / maze.cols, (H - pad * 2) / maze.rows);
    const ox = (W - maze.cols * cs) / 2;
    const oy = (H - maze.rows * cs) / 2;

    const toScreen = (wx: number, wz: number) => ({
      x: ox + (wx / BALANCE.CELL_SIZE + maze.cols / 2) * cs,
      y: oy + (wz / BALANCE.CELL_SIZE + maze.rows / 2) * cs,
    });

    let maxH = 0.01;
    for (let r = 0; r < maze.rows; r++) {
      for (let c = 0; c < maze.cols; c++) maxH = Math.max(maxH, ai.heatmap[r][c]);
    }
    for (let r = 0; r < maze.rows; r++) {
      for (let c = 0; c < maze.cols; c++) {
        const val = ai.heatmap[r][c];
        if (val > 0.05) {
          const norm = val / maxH;
          ctx.fillStyle = `rgba(249, ${Math.round(180 - norm * 105)}, 22, ${0.14 + norm * 0.48})`;
          ctx.fillRect(ox + c * cs + 1, oy + r * cs + 1, cs - 2, cs - 2);
        }
      }
    }

    ctx.fillStyle = 'rgba(99, 102, 241, 0.28)';
    for (const n of ai.lastClosedNodes) {
      ctx.fillRect(ox + n.c * cs + 3, oy + n.r * cs + 3, cs - 6, cs - 6);
    }
    ctx.fillStyle = 'rgba(56, 189, 248, 0.46)';
    for (const n of ai.lastOpenNodes) {
      ctx.fillRect(ox + n.c * cs + 4, oy + n.r * cs + 4, cs - 8, cs - 8);
    }

    ctx.strokeStyle = '#f43f5e';
    ctx.lineWidth = 1.5;
    for (const de of ai.deadEndMemory.values()) {
      ctx.strokeRect(ox + de.c * cs + 5, oy + de.r * cs + 5, cs - 10, cs - 10);
    }

    ctx.strokeStyle = 'rgba(226, 232, 240, 0.72)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let r = 0; r < maze.rows; r++) {
      for (let c = 0; c < maze.cols; c++) {
        const x = ox + c * cs;
        const y = oy + r * cs;
        const cell = maze.grid[r][c];
        if (cell.walls.N) { ctx.moveTo(x, y); ctx.lineTo(x + cs, y); }
        if (cell.walls.S) { ctx.moveTo(x, y + cs); ctx.lineTo(x + cs, y + cs); }
        if (cell.walls.W) { ctx.moveTo(x, y); ctx.lineTo(x, y + cs); }
        if (cell.walls.E) { ctx.moveTo(x + cs, y); ctx.lineTo(x + cs, y + cs); }
      }
    }
    ctx.stroke();

    if (this.keyObj && !this.keyObj.collected) {
      const k = toScreen(this.keyObj.x, this.keyObj.z);
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.arc(k.x, k.y, Math.max(4, cs * 0.2), 0, Math.PI * 2);
      ctx.fill();
    }
    if (this.exitObj) {
      const e = toScreen(this.exitObj.x, this.exitObj.z);
      ctx.fillStyle = '#10b981';
      ctx.fillRect(e.x - cs * 0.24, e.y - cs * 0.24, cs * 0.48, cs * 0.48);
    }
    ctx.fillStyle = '#34d399';
    for (const l of this.lockers) {
      const lp = toScreen(l.x, l.z);
      ctx.fillRect(lp.x - 3, lp.y - 3, 6, 6);
    }
    for (const d of this.decoys) {
      const dp = toScreen(d.x, d.z);
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(dp.x, dp.y, (BALANCE.HEARING_DECOY_RANGE / BALANCE.CELL_SIZE) * cs * 0.45, 0, Math.PI * 2);
      ctx.stroke();
    }

    const ep = toScreen(ai.x, ai.z);
    const visPx = (ai.effectiveVisionRange(this.player.flashlightOn) / BALANCE.CELL_SIZE) * cs;
    const coneAngle = Math.atan2(Math.cos(ai.yaw), Math.sin(ai.yaw));
    ctx.fillStyle =
      ai.state === 'CHASE'
        ? 'rgba(239,68,68,0.22)'
        : ai.state === 'INVESTIGATE'
          ? 'rgba(245,158,11,0.2)'
          : 'rgba(56,189,248,0.16)';
    ctx.beginPath();
    ctx.moveTo(ep.x, ep.y);
    ctx.arc(
      ep.x,
      ep.y,
      visPx,
      coneAngle - BALANCE.VISION_HALF_ANGLE_RAD,
      coneAngle + BALANCE.VISION_HALF_ANGLE_RAD
    );
    ctx.closePath();
    ctx.fill();

    if (ai.rawPath.length > 1) {
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ai.rawPath.forEach((cell, i) => {
        const x = ox + (cell.c + 0.5) * cs;
        const y = oy + (cell.r + 0.5) * cs;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
    }

    if (ai.targetCell) {
      const tx = ox + (ai.targetCell.c + 0.5) * cs;
      const ty = oy + (ai.targetCell.r + 0.5) * cs;
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(tx - 6, ty - 6);
      ctx.lineTo(tx + 6, ty + 6);
      ctx.moveTo(tx + 6, ty - 6);
      ctx.lineTo(tx - 6, ty + 6);
      ctx.stroke();
    }

    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(ep.x, ep.y, Math.max(5.5, cs * 0.25), 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    const pp = toScreen(this.player.x, this.player.z);
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(pp.x, pp.y, Math.max(4.5, cs * 0.2), 0, Math.PI * 2);
    ctx.fill();

    this.cb.onBrainUpdate({
      state: ai.state,
      targetCell: ai.targetCell,
      pathLength: Math.max(0, ai.rawPath.length - 1),
      losActive: ai.losActive,
      distance: Math.hypot(this.player.x - ai.x, this.player.z - ai.z),
      visionRange: ai.effectiveVisionRange(this.player.flashlightOn),
      deadEndCount: ai.deadEndMemory.size,
      speedMult: this.adapt.speedMult,
      visionMult: this.adapt.visionMult,
      comparison: ai.comparison,
    });
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const status = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (sync && status === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = (nowMs = performance.now()): void => {
    if (this.disposed) return;
    const dt = Math.min(0.05, Math.max(0.001, (nowMs - this.lastMs) / 1000));
    this.lastMs = nowMs;
    const nowSec = nowMs / 1000;

    if (this.mode === 'TITLE') {
      const angle = nowSec * 0.16;
      const r = BALANCE.CELL_SIZE * 2.2;
      this.camera.position.set(
        Math.cos(angle) * r * 0.35,
        1.9 + Math.sin(nowSec * 0.7) * 0.1,
        Math.sin(angle) * r * 0.35
      );
      this.camera.lookAt(Math.cos(angle + 1.2) * 8, 1.5, Math.sin(angle + 1.2) * 8);
      this.flashlight.intensity = 14 + Math.sin(nowSec * 7.5) * 1.5;
      if (this.keyObj && !this.keyObj.collected) {
        this.keyObj.mesh.rotation.y += dt * 1.4;
        this.keyObj.mesh.position.y = 1.35 + Math.sin(nowSec * 2.6) * 0.12;
      }
      this.audio.updateDynamicLayers('PATROL', 25, nowSec, false);
    }

    if (this.mode === 'PLAYING' || this.mode === 'BRAIN') {
      if (this.mode === 'PLAYING' && this.enemyAI) {
        this.elapsedSec += dt;
        if (this.toastTimer > 0) this.toastTimer = Math.max(0, this.toastTimer - dt);

        this.shiftTimer -= dt;
        if (this.shiftTimer <= BALANCE.MAZE_SHIFT_WARNING_SEC && !this.shiftWarningPlayed) {
          this.shiftWarningPlayed = true;
          this.audio.playMazeShiftRumble(1.4);
        }
        if (this.shiftTimer <= 0) {
          this.triggerMazeShift();
          this.shiftTimer = LEVELS[this.levelIdx].shiftInterval;
          this.shiftWarningPlayed = false;
        }

        const promptText = this.updatePlayer(dt, nowSec);
        if (this.mode === 'PLAYING') {
          this.enemyAI.recordPlayerTelemetry(this.player, dt);
          const aiRes = this.enemyAI.update(dt, this.player, nowSec, this.audio);
          this.updateMonsterVisual(dt, nowSec);
          this.updateDecoys(dt, nowSec);

          this.audio.updateListener(
            this.player.x,
            BALANCE.PLAYER_EYE_HEIGHT,
            this.player.z,
            this.player.yaw,
            this.player.pitch
          );
          this.audio.updateDynamicLayers(this.enemyAI.state, aiRes.dist, nowSec, true);

          const prox = Math.max(0, Math.min(1, 1 - aiRes.dist / 13.5));
          this.heartbeatPhase += dt * (4.2 + prox * 8.5);
          const pulse = Math.pow(Math.max(0, Math.sin(this.heartbeatPhase)), 3);
          this.cb.onEffects(
            prox > 0.12 ? prox * 0.42 + pulse * prox * 0.48 : 0,
            prox > 0.58 ? (prox - 0.58) * 2.2 : 0
          );
          this.shakeIntensity = Math.max(
            prox > 0.5 ? (prox - 0.5) * 0.38 : 0,
            this.shakeIntensity - dt * 0.5
          );

          if (aiRes.caught) {
            this.onPlayerCaught();
          } else if (nowMs - this.lastHudEmitMs > 60) {
            this.lastHudEmitMs = nowMs;
            this.emitHUD(promptText);
          }
        }
      } else if (this.mode === 'BRAIN' && nowMs - this.lastBrainEmitMs > 120) {
        this.lastBrainEmitMs = nowMs;
        this.renderAIBrain();
      }

      for (let i = this.shiftAnim.length - 1; i >= 0; i--) {
        const w = this.shiftAnim[i];
        w.mesh.position.y = THREE.MathUtils.damp(w.mesh.position.y, w.targetY, 3.6, dt);
        if (Math.abs(w.mesh.position.y - w.targetY) < 0.02) {
          w.mesh.position.y = w.targetY;
          this.shiftAnim.splice(i, 1);
        }
      }

      if (this.keyObj && !this.keyObj.collected) {
        this.keyObj.mesh.rotation.y += dt * 1.5;
        this.keyObj.mesh.position.y = 1.32 + Math.sin(nowSec * 2.6) * 0.11;
      }
      this.batteries.forEach((b, i) => {
        if (!b.collected) {
          b.mesh.rotation.y += dt * 1.1;
          b.mesh.position.y = 0.85 + Math.sin(nowSec * 2.4 + i) * 0.07;
        }
      });
      this.fragments.forEach((f, i) => {
        if (!f.collected) {
          f.mesh.rotation.y += dt * 1.8;
          f.mesh.rotation.x = Math.sin(nowSec * 1.5 + i) * 0.25;
          f.mesh.position.y = 1.3 + Math.sin(nowSec * 2.8 + i) * 0.1;
        }
      });

      if (this.breadcrumbTimer > 0 && this.breadcrumbMesh) {
        this.breadcrumbTimer -= dt;
        (this.breadcrumbMesh.material as THREE.MeshBasicMaterial).opacity = Math.max(
          0,
          Math.min(0.72, (this.breadcrumbTimer / 3.0) * 0.72)
        );
        if (this.breadcrumbTimer <= 0) {
          this.scene.remove(this.breadcrumbMesh);
          this.breadcrumbMesh.geometry.dispose();
          this.breadcrumbMesh = null;
        }
      }
    }

    if (this.dustPoints) {
      this.dustPoints.position.y = Math.sin(nowSec * 0.35) * 0.18;
    }
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= dt;
      if (pt.life <= 0) {
        this.scene.remove(pt.mesh);
        this.particles.splice(i, 1);
        continue;
      }
      pt.vy -= 5.2 * dt;
      pt.mesh.position.x += pt.vx * dt;
      pt.mesh.position.y += pt.vy * dt;
      pt.mesh.position.z += pt.vz * dt;
      pt.mesh.scale.setScalar(Math.max(0.01, pt.life / pt.maxLife));
    }

    this.renderer.render(this.scene, this.camera);
    if (this.isSoftwareGl) this.afterDraw(() => this.tick(performance.now()));
    else this.frameId = requestAnimationFrame(this.tick);
  };
}
