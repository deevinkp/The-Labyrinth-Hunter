export type DirKey = 'N' | 'E' | 'S' | 'W';
export type EnemyState = 'PATROL' | 'INVESTIGATE' | 'CHASE' | 'SEARCH';
export type GameMode = 'TITLE' | 'PLAYING' | 'PAUSED' | 'BRAIN' | 'DEATH' | 'WIN';

export interface CellCoord {
  r: number;
  c: number;
}

export interface WorldPoint {
  x: number;
  z: number;
}

export interface LevelConfig {
  id: number;
  name: string;
  rows: number;
  cols: number;
  enemySpeed: number;
  visionRange: number;
  batteryDrain: number;
  batteries: number;
  lockers: number;
  decoys: number;
  shiftWalls: number;
  braidRate: number;
}

export interface AdaptiveDifficulty {
  speedMult: number;
  visionMult: number;
  cleanWins: number;
  deaths: number;
}

export interface AlgorithmResult {
  path: CellCoord[];
  openNodes?: CellCoord[];
  closedNodes?: CellCoord[];
  exploredCount: number;
  pathLength: number;
  ms: number;
}

export interface AlgorithmComparison {
  astar: AlgorithmResult | null;
  dijkstra: AlgorithmResult | null;
  bfs: AlgorithmResult | null;
}

export interface HUDState {
  elapsedSec: number;
  levelName: string;
  rows: number;
  cols: number;
  hasKey: boolean;
  fragsCollected: number;
  decoysLeft: number;
  shiftTimer: number;
  stamina: number;
  maxStamina: number;
  battery: number;
  flashlightOn: boolean;
  currentNoise: number;
  hiding: boolean;
  promptText: string;
  toastText: string;
}

export interface EndStats {
  levelId: number;
  levelName: string;
  isFinalLevel: boolean;
  elapsedSec: number;
  timesSpotted: number;
  noiseScore: number;
  fragsCollected: number;
  detectionReason: string;
  prevSpeedMult: number;
  speedMult: number;
}

export interface BrainTelemetry {
  state: EnemyState;
  targetCell: CellCoord | null;
  pathLength: number;
  losActive: boolean;
  distance: number;
  visionRange: number;
  deadEndCount: number;
  speedMult: number;
  visionMult: number;
  comparison: AlgorithmComparison;
}

export const BALANCE = {
  CELL_SIZE: 4.0,
  WALL_HEIGHT: 3.8,
  WALL_THICKNESS: 0.28,
  PLAYER_RADIUS: 0.44,
  PLAYER_EYE_HEIGHT: 1.62,
  PLAYER_WALK_SPEED: 3.6,
  PLAYER_SPRINT_SPEED: 6.2,
  PLAYER_MAX_STAMINA: 120,
  STAMINA_DRAIN_PER_SEC: 24,
  STAMINA_REGEN_PER_SEC: 17,
  FLASHLIGHT_BATTERY_MAX: 100,
  BATTERY_PICKUP_AMOUNT: 42,
  ENEMY_BASE_SPEED: 2.38,
  ENEMY_CHASE_MULT: 1.48,
  ENEMY_INVESTIGATE_MULT: 1.15,
  ENEMY_CATCH_DIST: 0.92,
  LEVEL_START_GRACE_SEC: 3.0,
  AI_REPLAN_INTERVAL_SEC: 0.4,
  MAZE_SHIFT_INTERVAL_SEC: 45.0,
  MAZE_SHIFT_WARNING_SEC: 4.0,
  BREADCRUMB_DURATION_SEC: 14.0,
  HEARING_WALK_RANGE: 4.2,
  HEARING_SPRINT_RANGE: 16.5,
  HEARING_BUMP_RANGE: 12.0,
  HEARING_DECOY_RANGE: 24.0,
  VISION_HALF_ANGLE_RAD: (52 * Math.PI) / 180,
  VISION_DARK_MULT: 0.46,
  STORAGE_KEY: 'labyrinth_hunter_adapt_v1',
};

export const LEVELS: LevelConfig[] = [
  {
    id: 1,
    name: 'Level 1',
    rows: 10,
    cols: 10,
    enemySpeed: 2.25,
    visionRange: 14.5,
    batteryDrain: 1.35,
    batteries: 3,
    lockers: 3,
    decoys: 2,
    shiftWalls: 3,
    braidRate: 0.22,
  },
  {
    id: 2,
    name: 'Level 2',
    rows: 14,
    cols: 14,
    enemySpeed: 2.52,
    visionRange: 16.5,
    batteryDrain: 1.65,
    batteries: 4,
    lockers: 4,
    decoys: 3,
    shiftWalls: 4,
    braidRate: 0.2,
  },
  {
    id: 3,
    name: 'Level 3',
    rows: 18,
    cols: 18,
    enemySpeed: 2.78,
    visionRange: 18.5,
    batteryDrain: 1.95,
    batteries: 5,
    lockers: 5,
    decoys: 3,
    shiftWalls: 5,
    braidRate: 0.18,
  },
];

export const DIRS: ReadonlyArray<{ key: DirKey; dr: number; dc: number; opp: DirKey }> = [
  { key: 'N', dr: -1, dc: 0, opp: 'S' },
  { key: 'E', dr: 0, dc: 1, opp: 'W' },
  { key: 'S', dr: 1, dc: 0, opp: 'N' },
  { key: 'W', dr: 0, dc: -1, opp: 'E' },
];

export function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}
