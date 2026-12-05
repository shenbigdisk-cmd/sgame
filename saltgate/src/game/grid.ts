/**
 * Tile grid, movement cost, A* pathfinding and line of sight.
 *
 * Maps are authored as ASCII art (see data/maps.ts) and compiled into a
 * Uint8Array of tile ids. Movement is 8-directional with corner rules, the
 * same feel as the Infinity Engine: diagonal travel costs the same as
 * orthogonal, but you cannot slip through two diagonal walls.
 */

export const TILE = {
  floor: 0,
  floorAlt: 1,
  wood: 2,
  grass: 3,
  sand: 4,
  water: 5,
  lava: 6,
  wall: 7,
  wallAlt: 8,
  rock: 9,
  tree: 10,
  rubble: 11,
  bridge: 12,
  stairsDown: 13,
  stairsUp: 14,
  carpet: 15,
  moss: 16,
  marble: 17,
  pit: 18,
  /** Knee-high stone: blocks movement, not sight. Partial cover. */
  lowWall: 19,
  /** Shallow marsh water: passable, slows you, no defensible footing. */
  shallow: 20,
  /** Brambles / reeds: passable and painful to cross, blocks sight. */
  bramble: 21,
  /** Packed dirt / gravel road: the fast, open lane of a battlefield. */
  dirt: 22,
  /** Cracked flagstone: broken pavement, open ground. */
  flagstone: 23,
} as const;

export type TileId = (typeof TILE)[keyof typeof TILE];

const BLOCKING = new Set<number>([TILE.wall, TILE.wallAlt, TILE.rock, TILE.tree, TILE.water, TILE.lava, TILE.pit, TILE.lowWall]);
const SLOW = new Set<number>([TILE.rubble, TILE.moss, TILE.sand, TILE.shallow, TILE.bramble]);
/** Tiles that soak up missiles / break line of sight. */
const OPAQUE = new Set<number>([TILE.wall, TILE.wallAlt, TILE.rock, TILE.tree, TILE.bramble]);
/** Low obstacles: block movement but can be shot over. */
const LOW_COVER = new Set<number>([TILE.lowWall, TILE.rubble]);

export function isBlocking(tile: number): boolean {
  return BLOCKING.has(tile);
}
export function isOpaque(tile: number): boolean {
  return OPAQUE.has(tile);
}
/** Does this tile give cover against missiles while standing next to it? */
export function isLowCover(tile: number): boolean {
  return LOW_COVER.has(tile);
}

/** Cover AC bonus for a defender, given the tiles between it and the shooter. */
export function coverBonus(fromX: number, fromY: number, toX: number, toY: number, map: TileMap): number {
  let x0 = Math.round(fromX);
  let y0 = Math.round(fromY);
  const x1 = Math.round(toX);
  const y1 = Math.round(toY);
  const dx = Math.abs(x1 - x0);
  const dy = Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx - dy;
  let guard = 0;
  // skip the shooter's own tile and the last tile (the target)
  let bonus = 0;
  let steps = 0;
  while (guard++ < 512) {
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * err;
    if (e2 > -dy) {
      err -= dy;
      x0 += sx;
    }
    if (e2 < dx) {
      err += dx;
      y0 += sy;
    }
    steps++;
    if ((x0 === x1 && y0 === y1) || (x0 === Math.round(fromX) && y0 === Math.round(fromY))) continue;
    if (isLowCover(map.tile(x0, y0))) {
      // one tile of cover is worth 2 AC; each further one adds 1, capped at 4
      bonus = Math.min(4, bonus + (steps === 1 ? 2 : 1));
    }
  }
  return bonus;
}

export function tileCost(tile: number): number {
  if (BLOCKING.has(tile)) return Infinity;
  return SLOW.has(tile) ? 2 : 1;
}

export class TileMap {
  readonly w: number;
  readonly h: number;
  readonly tiles: Uint8Array;
  /** Per-tile height offset (stairs, platforms). Kept simple: 0 or a step. */
  readonly height: Float32Array;

  constructor(w: number, h: number, tiles?: Uint8Array) {
    this.w = w;
    this.h = h;
    this.tiles = tiles ?? new Uint8Array(w * h);
    this.height = new Float32Array(w * h);
  }

  idx(x: number, y: number): number {
    return y * this.w + x;
  }
  inside(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x < this.w && y < this.h;
  }
  tile(x: number, y: number): number {
    if (!this.inside(x, y)) return TILE.wall;
    return this.tiles[this.idx(x, y)];
  }
  /** Alias of tile(), reads more naturally in tests and tools. */
  at(x: number, y: number): number {
    return this.tile(x, y);
  }
  set(x: number, y: number, t: number): void {
    if (this.inside(x, y)) this.tiles[this.idx(x, y)] = t;
  }
  /** Walkable ignoring creature occupancy. */
  walkable(x: number, y: number): boolean {
    return this.inside(x, y) && !isBlocking(this.tile(x, y));
  }
  cost(x: number, y: number): number {
    if (!this.walkable(x, y)) return Infinity;
    return tileCost(this.tile(x, y));
  }
  opaque(x: number, y: number): boolean {
    return !this.inside(x, y) || isOpaque(this.tile(x, y));
  }
}

export interface Point {
  x: number;
  y: number;
}

const NEIGHBOURS: Array<[number, number, number]> = [
  [1, 0, 1],
  [-1, 0, 1],
  [0, 1, 1],
  [0, -1, 1],
  [1, 1, 1.4142],
  [1, -1, 1.4142],
  [-1, 1, 1.4142],
  [-1, -1, 1.4142],
];

export interface PathOptions {
  /** Blocked cells that are not walls (doors closed, creatures). */
  blocked?: (x: number, y: number) => boolean;
  /** Maximum number of expanded nodes before giving up. */
  maxNodes?: number;
}

/**
 * A* over the tile grid. Returns world-space waypoints (tile centres) that end
 * with the requested destination cell, or an empty array if unreachable.
 */
export function findPath(map: TileMap, from: Point, to: Point, opts: PathOptions = {}): Point[] {
  const startX = Math.round(from.x);
  const startY = Math.round(from.y);
  const goalX = Math.round(to.x);
  const goalY = Math.round(to.y);
  if (!map.walkable(goalX, goalY)) {
    // find nearest walkable neighbour for the goal (clicked on a wall)
    const near = nearestWalkable(map, goalX, goalY, opts.blocked);
    if (!near) return [];
    return findPath(map, from, near, opts);
  }
  if (startX === goalX && startY === goalY) return [{ x: goalX, y: goalY }];
  const maxNodes = opts.maxNodes ?? 6000;
  const w = map.w;
  const size = map.w * map.h;
  const gScore = new Float32Array(size).fill(Infinity);
  const fScore = new Float32Array(size).fill(Infinity);
  const came = new Int32Array(size).fill(-1);
  const closed = new Uint8Array(size);
  const open: number[] = [];
  const startI = startY * w + startX;
  const goalI = goalY * w + goalX;
  gScore[startI] = 0;
  fScore[startI] = heuristic(startX, startY, goalX, goalY);
  open.push(startI);

  const inOpen = new Set<number>([startI]);
  let expanded = 0;
  while (open.length) {
    // small maps: linear scan is fine and avoids a heap dependency
    let best = 0;
    for (let i = 1; i < open.length; i++) if (fScore[open[i]] < fScore[open[best]]) best = i;
    const current = open.splice(best, 1)[0];
    inOpen.delete(current);
    if (current === goalI) return reconstruct(came, current, w);
    if (++expanded > maxNodes) return [];
    closed[current] = 1;
    const cx = current % w;
    const cy = (current - cx) / w;
    for (const [dx, dy, step] of NEIGHBOURS) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (!map.inside(nx, ny)) continue;
      const nCost = map.cost(nx, ny);
      if (!Number.isFinite(nCost)) continue;
      if (opts.blocked?.(nx, ny)) continue;
      if (dx !== 0 && dy !== 0) {
        // no cutting corners between two blockers
        if (!map.walkable(cx + dx, cy) || !map.walkable(cx, cy + dy)) continue;
      }
      const ni = ny * w + nx;
      if (closed[ni]) continue;
      // slow tiles add to the effective step
      const tentative = gScore[current] + step * (nCost > 1 ? 1.5 : 1);
      if (tentative < gScore[ni]) {
        came[ni] = current;
        gScore[ni] = tentative;
        fScore[ni] = tentative + heuristic(nx, ny, goalX, goalY);
        if (!inOpen.has(ni)) {
          open.push(ni);
          inOpen.add(ni);
        }
      }
    }
  }
  return [];
}

function heuristic(ax: number, ay: number, bx: number, by: number): number {
  const dx = Math.abs(ax - bx);
  const dy = Math.abs(ay - by);
  // octile distance
  return dx + dy + (1.4142 - 2) * Math.min(dx, dy);
}

function reconstruct(came: Int32Array, current: number, w: number): Point[] {
  const out: Point[] = [];
  let node = current;
  while (node >= 0) {
    const x = node % w;
    const y = (node - x) / w;
    out.push({ x, y });
    node = came[node];
  }
  out.reverse();
  out.shift(); // drop the start cell
  return simplify(out);
}

/** Collapse collinear runs into straight segments. */
export function simplify(path: Point[]): Point[] {
  if (path.length < 3) return path;
  const out: Point[] = [path[0]];
  for (let i = 1; i < path.length - 1; i++) {
    const a = out[out.length - 1];
    const b = path[i];
    const c = path[i + 1];
    const d1x = b.x - a.x;
    const d1y = b.y - a.y;
    const d2x = c.x - b.x;
    const d2y = c.y - b.y;
    if (d1x !== d2x || d1y !== d2y) out.push(b);
  }
  out.push(path[path.length - 1]);
  return out;
}

export function nearestWalkable(map: TileMap, x: number, y: number, blocked?: (x: number, y: number) => boolean): Point | null {
  if (map.walkable(x, y) && !blocked?.(x, y)) return { x, y };
  for (let r = 1; r < 8; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const nx = x + dx;
        const ny = y + dy;
        if (map.walkable(nx, ny) && !blocked?.(nx, ny)) return { x: nx, y: ny };
      }
    }
  }
  return null;
}

/** Bresenham-based line of sight with wall blocking. */
export function hasLineOfSight(map: TileMap, ax: number, ay: number, bx: number, by: number, extraOpaque?: (x: number, y: number) => boolean): boolean {
  let x0 = Math.round(ax);
  let y0 = Math.round(ay);
  const x1 = Math.round(bx);
  const y1 = Math.round(by);
  const dx = Math.abs(x1 - x0);
  const dy = Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx - dy;
  let guard = 0;
  while (guard++ < 512) {
    if (x0 === x1 && y0 === y1) return true;
    const e2 = 2 * err;
    if (e2 > -dy) {
      err -= dy;
      x0 += sx;
    }
    if (e2 < dx) {
      err += dx;
      y0 += sy;
    }
    if (x0 === x1 && y0 === y1) return true;
    if (map.opaque(x0, y0)) return false;
    if (extraOpaque?.(x0, y0)) return false;
  }
  return false;
}

/** Chebyshev distance in tiles. */
export function tileDistance(ax: number, ay: number, bx: number, by: number): number {
  return Math.max(Math.abs(Math.round(ax) - Math.round(bx)), Math.abs(Math.round(ay) - Math.round(by)));
}

export function euclidean(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(ax - bx, ay - by);
}

/** Compile ASCII rows into a TileMap. Unknown characters become floor. */
export function fromAscii(rows: string[], legend: Record<string, number>): TileMap {
  const h = rows.length;
  const w = Math.max(...rows.map((r) => r.length));
  const map = new TileMap(w, h);
  for (let y = 0; y < h; y++) {
    const row = rows[y];
    for (let x = 0; x < w; x++) {
      const ch = row[x] ?? " ";
      map.set(x, y, legend[ch] ?? TILE.floor);
    }
  }
  return map;
}

/** Flood fill reachable cells (used for "explore" checks and spawn validation). */
export function reachableCells(map: TileMap, from: Point, limit = 100000): Set<number> {
  const seen = new Set<number>();
  const queue: Point[] = [from];
  seen.add(map.idx(from.x, from.y));
  while (queue.length && seen.size < limit) {
    const p = queue.shift()!;
    for (const [dx, dy] of NEIGHBOURS) {
      const nx = p.x + dx;
      const ny = p.y + dy;
      if (!map.walkable(nx, ny)) continue;
      const i = map.idx(nx, ny);
      if (seen.has(i)) continue;
      seen.add(i);
      queue.push({ x: nx, y: ny });
    }
  }
  return seen;
}
