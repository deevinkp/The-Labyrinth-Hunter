import type { AlgorithmResult, CellCoord, WorldPoint } from './constants';
import type { Maze } from './maze';

export class BinaryHeap<T> {
  private readonly content: T[] = [];
  private readonly scoreFn: (item: T) => number;

  constructor(scoreFn: (item: T) => number) {
    this.scoreFn = scoreFn;
  }

  get size(): number {
    return this.content.length;
  }

  push(node: T): void {
    this.content.push(node);
    this.bubbleUp(this.content.length - 1);
  }

  pop(): T {
    const top = this.content[0];
    const end = this.content.pop()!;
    if (this.content.length > 0) {
      this.content[0] = end;
      this.sinkDown(0);
    }
    return top;
  }

  private bubbleUp(n: number): void {
    const el = this.content[n];
    const score = this.scoreFn(el);
    while (n > 0) {
      const parentIdx = ((n + 1) >> 1) - 1;
      const parent = this.content[parentIdx];
      if (score >= this.scoreFn(parent)) break;
      this.content[parentIdx] = el;
      this.content[n] = parent;
      n = parentIdx;
    }
  }

  private sinkDown(n: number): void {
    const len = this.content.length;
    const el = this.content[n];
    const elScore = this.scoreFn(el);
    while (true) {
      const rightIdx = (n + 1) << 1;
      const leftIdx = rightIdx - 1;
      let swap = -1;
      let leftScore = 0;
      if (leftIdx < len) {
        leftScore = this.scoreFn(this.content[leftIdx]);
        if (leftScore < elScore) swap = leftIdx;
      }
      if (rightIdx < len) {
        const rightScore = this.scoreFn(this.content[rightIdx]);
        if (rightScore < (swap === -1 ? elScore : leftScore)) swap = rightIdx;
      }
      if (swap === -1) break;
      this.content[n] = this.content[swap];
      this.content[swap] = el;
      n = swap;
    }
  }
}

function cellKey(r: number, c: number, cols: number): number {
  return r * cols + c;
}

function reconstructPath(cameFrom: Int32Array, goalKey: number, cols: number): CellCoord[] {
  const path: CellCoord[] = [];
  let cur = goalKey;
  while (cur !== -1) {
    path.push({ r: Math.floor(cur / cols), c: cur % cols });
    cur = cameFrom[cur];
  }
  path.reverse();
  return path;
}

export function findPathAStar(
  maze: Maze,
  start: CellCoord,
  goal: CellCoord,
  costFn: ((r: number, c: number) => number) | null = null
): AlgorithmResult {
  const t0 = performance.now();
  const total = maze.rows * maze.cols;
  const cols = maze.cols;
  const gScore = new Float32Array(total).fill(Infinity);
  const closed = new Uint8Array(total);
  const inOpen = new Uint8Array(total);
  const cameFrom = new Int32Array(total).fill(-1);

  const startK = cellKey(start.r, start.c, cols);
  const goalK = cellKey(goal.r, goal.c, cols);
  const openHeap = new BinaryHeap<{ r: number; c: number; k: number; g: number; f: number }>(
    (n) => n.f
  );

  gScore[startK] = 0;
  const h0 = Math.abs(goal.r - start.r) + Math.abs(goal.c - start.c);
  openHeap.push({ r: start.r, c: start.c, k: startK, g: 0, f: h0 });
  inOpen[startK] = 1;

  const openNodes: CellCoord[] = [];
  const closedNodes: CellCoord[] = [];
  let explored = 0;
  let found = false;

  while (openHeap.size > 0) {
    const cur = openHeap.pop();
    if (closed[cur.k]) continue;
    closed[cur.k] = 1;
    inOpen[cur.k] = 0;
    closedNodes.push({ r: cur.r, c: cur.c });
    explored++;

    if (cur.k === goalK) {
      found = true;
      break;
    }
    for (const n of maze.neighbors(cur.r, cur.c)) {
      const nk = cellKey(n.r, n.c, cols);
      if (closed[nk]) continue;
      const stepCost = costFn ? costFn(n.r, n.c) : 1;
      const tentativeG = gScore[cur.k] + stepCost;
      if (tentativeG < gScore[nk]) {
        cameFrom[nk] = cur.k;
        gScore[nk] = tentativeG;
        const h = Math.abs(goal.r - n.r) + Math.abs(goal.c - n.c);
        openHeap.push({ r: n.r, c: n.c, k: nk, g: tentativeG, f: tentativeG + h });
        inOpen[nk] = 1;
      }
    }
  }

  for (let k = 0; k < total; k++) {
    if (inOpen[k]) openNodes.push({ r: Math.floor(k / cols), c: k % cols });
  }
  const path = found ? reconstructPath(cameFrom, goalK, cols) : [];
  return {
    path,
    openNodes,
    closedNodes,
    exploredCount: explored,
    pathLength: Math.max(0, path.length - 1),
    ms: performance.now() - t0,
  };
}

export function findPathDijkstra(maze: Maze, start: CellCoord, goal: CellCoord): AlgorithmResult {
  const t0 = performance.now();
  const total = maze.rows * maze.cols;
  const cols = maze.cols;
  const dist = new Float32Array(total).fill(Infinity);
  const closed = new Uint8Array(total);
  const cameFrom = new Int32Array(total).fill(-1);
  const startK = cellKey(start.r, start.c, cols);
  const goalK = cellKey(goal.r, goal.c, cols);
  const pq = new BinaryHeap<{ r: number; c: number; k: number; d: number }>((n) => n.d);

  dist[startK] = 0;
  pq.push({ r: start.r, c: start.c, k: startK, d: 0 });
  let explored = 0;
  let found = false;

  while (pq.size > 0) {
    const cur = pq.pop();
    if (closed[cur.k]) continue;
    closed[cur.k] = 1;
    explored++;
    if (cur.k === goalK) {
      found = true;
      break;
    }
    for (const n of maze.neighbors(cur.r, cur.c)) {
      const nk = cellKey(n.r, n.c, cols);
      if (closed[nk]) continue;
      const nd = cur.d + 1;
      if (nd < dist[nk]) {
        dist[nk] = nd;
        cameFrom[nk] = cur.k;
        pq.push({ r: n.r, c: n.c, k: nk, d: nd });
      }
    }
  }
  const path = found ? reconstructPath(cameFrom, goalK, cols) : [];
  return {
    path,
    exploredCount: explored,
    pathLength: Math.max(0, path.length - 1),
    ms: performance.now() - t0,
  };
}

export function findPathBFS(maze: Maze, start: CellCoord, goal: CellCoord): AlgorithmResult {
  const t0 = performance.now();
  const total = maze.rows * maze.cols;
  const cols = maze.cols;
  const visited = new Uint8Array(total);
  const cameFrom = new Int32Array(total).fill(-1);
  const startK = cellKey(start.r, start.c, cols);
  const goalK = cellKey(goal.r, goal.c, cols);
  const q: Array<{ r: number; c: number; k: number }> = [{ r: start.r, c: start.c, k: startK }];
  let head = 0;
  visited[startK] = 1;
  let explored = 0;
  let found = false;

  while (head < q.length) {
    const cur = q[head++];
    explored++;
    if (cur.k === goalK) {
      found = true;
      break;
    }
    for (const n of maze.neighbors(cur.r, cur.c)) {
      const nk = cellKey(n.r, n.c, cols);
      if (!visited[nk]) {
        visited[nk] = 1;
        cameFrom[nk] = cur.k;
        q.push({ r: n.r, c: n.c, k: nk });
      }
    }
  }
  const path = found ? reconstructPath(cameFrom, goalK, cols) : [];
  return {
    path,
    exploredCount: explored,
    pathLength: Math.max(0, path.length - 1),
    ms: performance.now() - t0,
  };
}

export function smoothWorldPath(maze: Maze, cells: CellCoord[]): WorldPoint[] {
  if (cells.length === 0) return [];
  const pts = cells.map((c) => maze.cellToWorld(c.r, c.c));
  if (pts.length <= 2) return pts;
  const smoothed: WorldPoint[] = [pts[0]];
  let idx = 0;
  while (idx < pts.length - 1) {
    let furthest = idx + 1;
    for (let test = pts.length - 1; test > idx + 1; test--) {
      const a = pts[idx];
      const b = pts[test];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const len = Math.hypot(dx, dz) || 1;
      const px = (-dz / len) * 0.42;
      const pz = (dx / len) * 0.42;
      if (
        maze.hasLineOfSight(a.x, a.z, b.x, b.z) &&
        maze.hasLineOfSight(a.x + px, a.z + pz, b.x + px, b.z + pz) &&
        maze.hasLineOfSight(a.x - px, a.z - pz, b.x - px, b.z - pz)
      ) {
        furthest = test;
        break;
      }
    }
    smoothed.push(pts[furthest]);
    idx = furthest;
  }
  return smoothed;
}
