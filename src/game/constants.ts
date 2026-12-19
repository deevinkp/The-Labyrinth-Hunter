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
  tier: string;
  rows: number;
  cols: number;
  enemySpeed: number;
  visionRange: number;
  batteryDrain: number;
  batteries: number;
  lockers: number;
  decoys: number;
  shiftWalls: number;
  shiftInterval: number;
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
  levelId: number;
  levelName: string;
  tier: string;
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

export const TOTAL_LEVELS = 100;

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
  PROGRESS_STORAGE_KEY: 'labyrinth_hunter_progress_v1',
};

function tierForLevel(id: number): string {
  if (id <= 15) return 'Outer Halls';
  if (id <= 35) return 'Sunken Vaults';
  if (id <= 60) return 'Deep Catacombs';
  if (id <= 85) return 'Abyssal Wing';
  return 'The Core';
}

export const LEVELS: LevelConfig[] = Array.from({ length: TOTAL_LEVELS }, (_, i) => {
  const id = i + 1;
  const t = i / (TOTAL_LEVELS - 1); // 0..1 progression
  const size = Math.min(24, 10 + Math.floor(i / 7));
  return {
    id,
    name: `Level ${id}`,
    tier: tierForLevel(id),
    rows: size,
    cols: size,
    enemySpeed: Number((2.2 + t * 1.45).toFixed(2)),
    visionRange: Number((14.0 + t * 8.5).toFixed(1)),
    batteryDrain: Number((1.3 + t * 1.35).toFixed(2)),
    batteries: Math.min(8, 3 + Math.floor(size / 4) - 2),
    lockers: Math.min(8, 3 + Math.floor(size / 4) - 2),
    decoys: Math.min(5, 2 + Math.floor(i / 28)),
    shiftWalls: Math.min(8, 2 + Math.floor(i / 15)),
    shiftInterval: Math.round(48 - t * 22),
    braidRate: Number((0.24 - t * 0.11).toFixed(2)),
  };
});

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
