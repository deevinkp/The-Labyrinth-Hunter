import { BALANCE, DIRS, type CellCoord, type DirKey, type WorldPoint } from './constants';

export interface MazeCell {
  r: number;
  c: number;
  walls: Record<DirKey, boolean>;
  visited: boolean;
}

export class Maze {
  readonly rows: number;
  readonly cols: number;
  readonly grid: MazeCell[][];

  constructor(rows: number, cols: number, braidRate = 0.2) {
    this.rows = rows;
    this.cols = cols;
    this.grid = [];
    for (let r = 0; r < rows; r++) {
      const row: MazeCell[] = [];
      for (let c = 0; c < cols; c++) {
        row.push({ r, c, walls: { N: true, E: true, S: true, W: true }, visited: false });
      }
      this.grid.push(row);
    }
    this.generateBacktracker();
    this.braidDeadEnds(braidRate);
  }

  inBounds(r: number, c: number): boolean {
    return r >= 0 && r < this.rows && c >= 0 && c < this.cols;
  }

  setWallBetween(r: number, c: number, dirKey: DirKey, closed: boolean): boolean {
    const d = DIRS.find((x) => x.key === dirKey);
    if (!d) return false;
    const nr = r + d.dr;
    const nc = c + d.dc;
    if (!this.inBounds(r, c) || !this.inBounds(nr, nc)) return false;
    this.grid[r][c].walls[dirKey] = closed;
    this.grid[nr][nc].walls[d.opp] = closed;
    return true;
  }

  private generateBacktracker(): void {
    const stack: MazeCell[] = [this.grid[0][0]];
    this.grid[0][0].visited = true;
    while (stack.length > 0) {
      const curr = stack[stack.length - 1];
      const unvisited: Array<{ d: (typeof DIRS)[number]; next: MazeCell }> = [];
      for (const d of DIRS) {
        const nr = curr.r + d.dr;
        const nc = curr.c + d.dc;
        if (this.inBounds(nr, nc) && !this.grid[nr][nc].visited) {
          unvisited.push({ d, next: this.grid[nr][nc] });
        }
      }
      if (unvisited.length === 0) {
        stack.pop();
        continue;
      }
      const pick = unvisited[Math.floor(Math.random() * unvisited.length)];
      curr.walls[pick.d.key] = false;
      pick.next.walls[pick.d.opp] = false;
      pick.next.visited = true;
      stack.push(pick.next);
    }
  }

  private braidDeadEnds(rate: number): void {
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        if (this.neighbors(r, c).length === 1 && Math.random() < rate) {
          const candidates = DIRS.filter(
            (d) => this.grid[r][c].walls[d.key] && this.inBounds(r + d.dr, c + d.dc)
          );
          if (candidates.length > 0) {
            const chosen = candidates[Math.floor(Math.random() * candidates.length)];
            this.setWallBetween(r, c, chosen.key, false);
          }
        }
      }
    }
  }

  isDeadEnd(r: number, c: number): boolean {
    return this.neighbors(r, c).length <= 1;
  }

  neighbors(r: number, c: number): Array<{ r: number; c: number; dir: DirKey }> {
    const res: Array<{ r: number; c: number; dir: DirKey }> = [];
    const cell = this.grid[r][c];
    for (const d of DIRS) {
      if (!cell.walls[d.key]) {
        const nr = r + d.dr;
        const nc = c + d.dc;
        if (this.inBounds(nr, nc)) res.push({ r: nr, c: nc, dir: d.key });
      }
    }
    return res;
  }

  cellToWorld(r: number, c: number): WorldPoint {
    return {
      x: (c - this.cols / 2 + 0.5) * BALANCE.CELL_SIZE,
      z: (r - this.rows / 2 + 0.5) * BALANCE.CELL_SIZE,
    };
  }

  worldToCell(x: number, z: number): CellCoord {
    const c = Math.floor(x / BALANCE.CELL_SIZE + this.cols / 2);
    const r = Math.floor(z / BALANCE.CELL_SIZE + this.rows / 2);
    return {
      r: Math.max(0, Math.min(this.rows - 1, r)),
      c: Math.max(0, Math.min(this.cols - 1, c)),
    };
  }

  bfsDistances(startR: number, startC: number): number[][] {
    const dist = Array.from({ length: this.rows }, () => new Array<number>(this.cols).fill(-1));
    const q: CellCoord[] = [{ r: startR, c: startC }];
    let head = 0;
    dist[startR][startC] = 0;
    while (head < q.length) {
      const cur = q[head++];
      for (const n of this.neighbors(cur.r, cur.c)) {
        if (dist[n.r][n.c] === -1) {
          dist[n.r][n.c] = dist[cur.r][cur.c] + 1;
          q.push({ r: n.r, c: n.c });
        }
      }
    }
    return dist;
  }

  isFullyConnected(): boolean {
    const dist = this.bfsDistances(0, 0);
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        if (dist[r][c] === -1) return false;
      }
    }
    return true;
  }

  hasLineOfSight(x1: number, z1: number, x2: number, z2: number): boolean {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.05) return true;
    const steps = Math.max(4, Math.ceil(dist / 0.25));
    let prev = this.worldToCell(x1, z1);
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const cur = this.worldToCell(x1 + dx * t, z1 + dz * t);
      if (cur.r !== prev.r || cur.c !== prev.c) {
        const dr = cur.r - prev.r;
        const dc = cur.c - prev.c;
        if (Math.abs(dr) + Math.abs(dc) === 1) {
          const dir = DIRS.find((d) => d.dr === dr && d.dc === dc);
          if (dir && this.grid[prev.r][prev.c].walls[dir.key]) return false;
        } else {
          const vDir: DirKey = dr > 0 ? 'S' : 'N';
          const hDir: DirKey = dc > 0 ? 'E' : 'W';
          const block1 =
            this.grid[prev.r][prev.c].walls[vDir] ||
            (this.inBounds(prev.r + dr, prev.c) && this.grid[prev.r + dr][prev.c].walls[hDir]);
          const block2 =
            this.grid[prev.r][prev.c].walls[hDir] ||
            (this.inBounds(prev.r, prev.c + dc) && this.grid[prev.r][prev.c + dc].walls[vDir]);
          if (block1 && block2) return false;
        }
        prev = cur;
      }
    }
    return true;
  }

  cardinalDirectionLabel(r: number, c: number): string {
    const nr = r < this.rows * 0.35 ? 'north' : r > this.rows * 0.65 ? 'south' : '';
    const ew = c < this.cols * 0.35 ? 'west' : c > this.cols * 0.65 ? 'east' : '';
    if (nr && ew) return `the ${nr}-${ew} wing`;
    if (nr) return `the ${nr} corridor`;
    if (ew) return `the ${ew} corridor`;
    return 'the central passages';
  }
}
