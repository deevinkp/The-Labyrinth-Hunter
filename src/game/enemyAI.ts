import * as THREE from 'three';
import {
  BALANCE,
  type AdaptiveDifficulty,
  type AlgorithmComparison,
  type CellCoord,
  type EnemyState,
  type LevelConfig,
  type WorldPoint,
} from './constants';
import type { Maze } from './maze';
import { findPathAStar, findPathBFS, findPathDijkstra, smoothWorldPath } from './pathfinding';
import type { AudioEngine } from './audio';

interface HearingEvent {
  x: number;
  z: number;
  range: number;
  priority: number;
  reason: string;
  cell: CellCoord;
}

export interface PlayerSnapshot {
  x: number;
  z: number;
  cell: CellCoord;
  flashlightOn: boolean;
  hiding: boolean;
}

export function loadAdapt(): AdaptiveDifficulty {
  try {
    const raw = localStorage.getItem(BALANCE.STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<AdaptiveDifficulty>;
      return {
        speedMult: THREE.MathUtils.clamp(parsed.speedMult || 1.0, 0.85, 1.25),
        visionMult: THREE.MathUtils.clamp(parsed.visionMult || 1.0, 0.85, 1.25),
        cleanWins: parsed.cleanWins || 0,
        deaths: parsed.deaths || 0,
      };
    }
  } catch {
    // ignore storage errors
  }
  return { speedMult: 1.0, visionMult: 1.0, cleanWins: 0, deaths: 0 };
}

export function saveAdapt(adapt: AdaptiveDifficulty): void {
  try {
    localStorage.setItem(BALANCE.STORAGE_KEY, JSON.stringify(adapt));
  } catch {
    // ignore storage errors
  }
}

export class EnemyAI {
  readonly maze: Maze;
  readonly levelCfg: LevelConfig;
  readonly adapt: AdaptiveDifficulty;
  state: EnemyState = 'PATROL';
  x = 0;
  z = 0;
  yaw = 0;
  speed = 0;
  graceTimer = BALANCE.LEVEL_START_GRACE_SEC;

  replanTimer = 0;
  targetCell: CellCoord | null = null;
  rawPath: CellCoord[] = [];
  smoothPath: WorldPoint[] = [];
  waypointIdx = 0;
  lastOpenNodes: CellCoord[] = [];
  lastClosedNodes: CellCoord[] = [];
  comparison: AlgorithmComparison = { astar: null, dijkstra: null, bfs: null };

  lastKnownPlayer: { x: number; z: number; cell: CellCoord } | null = null;
  investigatePoint: HearingEvent | null = null;
  searchTimer = 0;
  searchQueue: CellCoord[] = [];
  losActive = false;
  lastSawPlayerAt = -99;
  lastDetectionReason = 'It tracked your scent through the maze.';
  hearingEvents: HearingEvent[] = [];
  timesSpotted = 0;
  wasChasing = false;

  readonly heatmap: Float32Array[];
  readonly deadEndMemory = new Map<string, { r: number; c: number; count: number }>();
  private lastPlayerCell: CellCoord = { r: 0, c: 0 };

  constructor(maze: Maze, levelCfg: LevelConfig, adapt: AdaptiveDifficulty) {
    this.maze = maze;
    this.levelCfg = levelCfg;
    this.adapt = adapt;
    this.heatmap = Array.from({ length: maze.rows }, () => new Float32Array(maze.cols));
  }

  spawnAt(r: number, c: number): void {
    const w = this.maze.cellToWorld(r, c);
    this.x = w.x;
    this.z = w.z;
    this.pickPatrolTarget();
    this.replanNow();
  }

  effectiveBaseSpeed(): number {
    return this.levelCfg.enemySpeed * this.adapt.speedMult;
  }

  effectiveVisionRange(flashlightOn: boolean): number {
    return (
      this.levelCfg.visionRange *
      this.adapt.visionMult *
      (flashlightOn ? 1.0 : BALANCE.VISION_DARK_MULT)
    );
  }

  recordPlayerTelemetry(player: PlayerSnapshot, dt: number): void {
    const cell = this.maze.worldToCell(player.x, player.z);
    this.heatmap[cell.r][cell.c] = Math.min(10, this.heatmap[cell.r][cell.c] + dt * 1.1);
    if (cell.r !== this.lastPlayerCell.r || cell.c !== this.lastPlayerCell.c) {
      this.heatmap[cell.r][cell.c] = Math.min(10, this.heatmap[cell.r][cell.c] + 0.35);
      if (this.maze.isDeadEnd(this.lastPlayerCell.r, this.lastPlayerCell.c)) {
        const key = `${this.lastPlayerCell.r},${this.lastPlayerCell.c}`;
        const cur = this.deadEndMemory.get(key) || {
          r: this.lastPlayerCell.r,
          c: this.lastPlayerCell.c,
          count: 0,
        };
        cur.count = Math.min(5, cur.count + 1);
        this.deadEndMemory.set(key, cur);
      }
      this.lastPlayerCell = cell;
    }
  }

  emitNoise(x: number, z: number, range: number, priority: number, reason: string): void {
    if (this.graceTimer > 0) return;
    if (Math.hypot(x - this.x, z - this.z) <= range) {
      this.hearingEvents.push({
        x,
        z,
        range,
        priority,
        reason,
        cell: this.maze.worldToCell(x, z),
      });
    }
  }

  pickPatrolTarget(): void {
    const cur = this.maze.worldToCell(this.x, this.z);
    if (this.deadEndMemory.size > 0 && Math.random() < 0.32) {
      const list = Array.from(this.deadEndMemory.values());
      const pick = list[Math.floor(Math.random() * list.length)];
      if (pick.r !== cur.r || pick.c !== cur.c) {
        this.targetCell = { r: pick.r, c: pick.c };
        return;
      }
    }
    let totalW = 0;
    const candidates: Array<{ r: number; c: number; w: number }> = [];
    for (let r = 0; r < this.maze.rows; r++) {
      for (let c = 0; c < this.maze.cols; c++) {
        if (Math.abs(r - cur.r) + Math.abs(c - cur.c) < 2) continue;
        const w = 0.6 + this.heatmap[r][c] * 1.45;
        totalW += w;
        candidates.push({ r, c, w });
      }
    }
    let pick = Math.random() * totalW;
    for (const cand of candidates) {
      pick -= cand.w;
      if (pick <= 0) {
        this.targetCell = { r: cand.r, c: cand.c };
        return;
      }
    }
    this.targetCell = {
      r: Math.floor(Math.random() * this.maze.rows),
      c: Math.floor(Math.random() * this.maze.cols),
    };
  }

  private buildSearchQueue(centerCell: CellCoord): void {
    const queue: CellCoord[] = [];
    for (const de of this.deadEndMemory.values()) {
      if (Math.abs(de.r - centerCell.r) + Math.abs(de.c - centerCell.c) <= 5) {
        queue.push({ r: de.r, c: de.c });
      }
    }
    for (let r = 0; r < this.maze.rows; r++) {
      for (let c = 0; c < this.maze.cols; c++) {
        const d = Math.abs(r - centerCell.r) + Math.abs(c - centerCell.c);
        if (d >= 1 && d <= 4 && this.maze.neighbors(r, c).length >= 3) {
          queue.push({ r, c });
        }
      }
    }
    if (queue.length === 0) queue.push({ r: centerCell.r, c: centerCell.c });
    this.searchQueue = queue.slice(0, 4);
  }

  replanNow(): void {
    if (!this.targetCell) this.pickPatrolTarget();
    const start = this.maze.worldToCell(this.x, this.z);
    const goal = this.targetCell!;
    const costFn =
      this.state === 'CHASE'
        ? null
        : (r: number, c: number) => (this.deadEndMemory.has(`${r},${c}`) ? 0.85 : 1.0);

    const astar = findPathAStar(this.maze, start, goal, costFn);
    const dijkstra = findPathDijkstra(this.maze, start, goal);
    const bfs = findPathBFS(this.maze, start, goal);

    this.rawPath = astar.path;
    this.lastOpenNodes = astar.openNodes ?? [];
    this.lastClosedNodes = astar.closedNodes ?? [];
    this.comparison = { astar, dijkstra, bfs };
    this.smoothPath = smoothWorldPath(this.maze, astar.path);
    this.waypointIdx = this.smoothPath.length > 1 ? 1 : 0;
    this.replanTimer = 0;
  }

  private canSeePlayer(player: PlayerSnapshot, nowSec: number): boolean {
    if (player.hiding && nowSec - this.lastSawPlayerAt > 1.2) return false;
    const dx = player.x - this.x;
    const dz = player.z - this.z;
    const dist = Math.hypot(dx, dz);
    if (dist > this.effectiveVisionRange(player.flashlightOn)) return false;

    if (dist > 1.8) {
      const fwdX = Math.sin(this.yaw);
      const fwdZ = Math.cos(this.yaw);
      const dot = (dx * fwdX + dz * fwdZ) / (dist || 1);
      if (dot < Math.cos(BALANCE.VISION_HALF_ANGLE_RAD)) return false;
    }
    return this.maze.hasLineOfSight(this.x, this.z, player.x, player.z);
  }

  update(
    dt: number,
    player: PlayerSnapshot,
    nowSec: number,
    audio: AudioEngine
  ): { caught: boolean; dist: number } {
    if (this.graceTimer > 0) {
      this.graceTimer = Math.max(0, this.graceTimer - dt);
      this.losActive = false;
      return { caught: false, dist: Math.hypot(player.x - this.x, player.z - this.z) };
    }

    const prevTarget = this.targetCell ? `${this.targetCell.r},${this.targetCell.c}` : '';
    const sees = this.canSeePlayer(player, nowSec);
    this.losActive = sees;

    let heard: HearingEvent | null = null;
    if (this.hearingEvents.length > 0) {
      this.hearingEvents.sort((a, b) => b.priority - a.priority);
      heard = this.hearingEvents[0];
      this.hearingEvents.length = 0;
    }

    const distToPlayer = Math.hypot(player.x - this.x, player.z - this.z);
    const locLabel = this.maze.cardinalDirectionLabel(player.cell.r, player.cell.c);

    if (sees) {
      this.lastSawPlayerAt = nowSec;
      this.lastKnownPlayer = { x: player.x, z: player.z, cell: { ...player.cell } };
      if (this.state !== 'CHASE') {
        this.state = 'CHASE';
        if (!this.wasChasing) {
          this.timesSpotted++;
          audio.playGrowl();
        }
        this.wasChasing = true;
      }
      this.targetCell = { ...player.cell };
      if (player.hiding) {
        this.lastDetectionReason = `It saw you duck into a locker near ${locLabel}.`;
      } else if (player.flashlightOn) {
        this.lastDetectionReason = `It spotted your flashlight beam ${distToPlayer.toFixed(1)}m away near ${locLabel}.`;
      } else {
        this.lastDetectionReason = `It spotted you moving in the dark near ${locLabel}.`;
      }
    } else if (this.state === 'CHASE') {
      if (heard && heard.priority >= 3) {
        this.state = 'INVESTIGATE';
        this.wasChasing = false;
        this.investigatePoint = heard;
        this.targetCell = { ...heard.cell };
        this.lastDetectionReason = `It followed a loud noise near ${this.maze.cardinalDirectionLabel(heard.cell.r, heard.cell.c)}.`;
      } else if (nowSec - this.lastSawPlayerAt > 3.2) {
        this.state = 'SEARCH';
        this.wasChasing = false;
        this.searchTimer = 7.5;
        this.buildSearchQueue(
          this.lastKnownPlayer ? this.lastKnownPlayer.cell : this.maze.worldToCell(this.x, this.z)
        );
        this.targetCell = this.searchQueue.shift() || this.targetCell;
      }
    } else if (heard && (this.state !== 'INVESTIGATE' || heard.priority >= 3)) {
      this.state = 'INVESTIGATE';
      this.investigatePoint = heard;
      this.targetCell = { ...heard.cell };
      if (heard.priority < 3) {
        this.lastDetectionReason = `${heard.reason} near ${this.maze.cardinalDirectionLabel(heard.cell.r, heard.cell.c)}.`;
      }
    }

    const nextTarget = this.targetCell ? `${this.targetCell.r},${this.targetCell.c}` : '';
    this.replanTimer += dt;
    if (nextTarget !== prevTarget || this.replanTimer >= BALANCE.AI_REPLAN_INTERVAL_SEC) {
      this.replanNow();
    }

    const base = this.effectiveBaseSpeed();
    let targetSpeed = base;
    if (this.state === 'CHASE') targetSpeed = base * BALANCE.ENEMY_CHASE_MULT;
    else if (this.state === 'INVESTIGATE') targetSpeed = base * BALANCE.ENEMY_INVESTIGATE_MULT;
    else if (this.state === 'SEARCH') targetSpeed = base * 1.05;
    this.speed = THREE.MathUtils.damp(this.speed, targetSpeed, 6, dt);

    if (this.smoothPath.length > 0 && this.waypointIdx < this.smoothPath.length) {
      let moveBudget = this.speed * dt;
      while (moveBudget > 0 && this.waypointIdx < this.smoothPath.length) {
        const wp = this.smoothPath[this.waypointIdx];
        const dx = wp.x - this.x;
        const dz = wp.z - this.z;
        const d = Math.hypot(dx, dz);
        if (d <= 0.14) {
          this.waypointIdx++;
          continue;
        }
        const step = Math.min(moveBudget, d);
        this.x += (dx / d) * step;
        this.z += (dz / d) * step;
        const desiredYaw = Math.atan2(dx, dz);
        let diff = desiredYaw - this.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.yaw += diff * Math.min(1, dt * 8.5);
        moveBudget -= step;
      }
    }

    const atTarget = !this.targetCell || this.waypointIdx >= this.smoothPath.length;
    if (atTarget) {
      if (this.state === 'PATROL') {
        this.pickPatrolTarget();
        this.replanNow();
      } else if (this.state === 'INVESTIGATE') {
        this.state = 'SEARCH';
        this.searchTimer = 6.5;
        this.buildSearchQueue(this.targetCell || this.maze.worldToCell(this.x, this.z));
        this.targetCell = this.searchQueue.shift() || this.targetCell;
        this.replanNow();
      } else if (this.state === 'SEARCH') {
        this.searchTimer -= dt;
        if (this.searchQueue.length > 0) {
          this.targetCell = this.searchQueue.shift()!;
          this.replanNow();
        } else if (this.searchTimer <= 0) {
          this.state = 'PATROL';
          this.pickPatrolTarget();
          this.replanNow();
        }
      }
    } else if (this.state === 'SEARCH') {
      this.searchTimer -= dt;
      if (this.searchTimer <= 0) {
        this.state = 'PATROL';
        this.pickPatrolTarget();
        this.replanNow();
      }
    }

    audio.updateMonsterPosition(this.x, 1.5, this.z);
    audio.playMonsterStep(this.speed, nowSec);
    audio.playMonsterBreath(distToPlayer, nowSec);

    const catchAllowed = !player.hiding || nowSec - this.lastSawPlayerAt <= 1.2;
    return { caught: catchAllowed && distToPlayer < BALANCE.ENEMY_CATCH_DIST, dist: distToPlayer };
  }
}
