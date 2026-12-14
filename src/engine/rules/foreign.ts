import { edgeBetween, neighbourInDirection, type Grid } from '../grid.ts';
import { canonical, type Pt } from '../shape.ts';
import type { CompassClue, FenceShapeClue, Labels } from '../types.ts';
import type { Deduction, Rule } from './rule.ts';
import { JOIN, UNKNOWN, WALL, type State } from '../state.ts';

export function fenceRotations(sides: number): number[] {
  const out: number[] = [];
  let s = sides & 15;
  for (let i = 0; i < 4; i++) {
    if (!out.includes(s)) out.push(s);
    s = ((s & 1) << 1) | ((s & 2) << 1) | ((s & 4) << 1) | ((s & 8) >> 3);
  }
  return out;
}

export function canonicalFenceSides(sides: number): number {
  return Math.min(...fenceRotations(sides));
}

export function fencePatternKey(sides: number): string {
  const p: Pt[] = [[1, 1]];
  if (sides & 1) p.push([1, 0]);
  if (sides & 2) p.push([2, 1]);
  if (sides & 4) p.push([1, 2]);
  if (sides & 8) p.push([0, 1]);
  return canonical(p);
}

/** Original Glimmith fence clues compare the cross up to rotation/reflection. */
export class FenceShapeRule implements Rule {
  readonly kind = 'fenceShape';
  private readonly clues: { cell: number; sides: number; rots: number[] }[];
  /** Lazily precomputed per-grid edge tuples and frame-compatible rotations. */
  private preparedGrid: Grid | null = null;
  private prepared: { e0: number; e1: number; e2: number; e3: number; rots: number[] }[] = [];

  constructor(clues: FenceShapeClue[]) {
    this.clues = clues.map((c) => ({ cell: c.cell, sides: c.sides, rots: fenceRotations(c.sides) }));
  }

  private ensurePrepared(g: Grid): void {
    if (this.preparedGrid === g) return;
    this.preparedGrid = g;
    this.prepared = this.clues.map((c) => {
      const edges = [-1, -1, -1, -1];
      let frameMask = 0;
      for (let dir = 0; dir < 4; dir++) {
        const n = neighbourInDirection(g, c.cell, dir);
        if (n < 0) frameMask |= 1 << dir;
        else edges[dir] = edgeBetween(g, c.cell, n);
      }
      const rots = c.rots.filter((r) => (r & frameMask) === frameMask);
      return { e0: edges[0], e1: edges[1], e2: edges[2], e3: edges[3], rots };
    });
  }

  init(state: State, out: Deduction[]): boolean {
    this.ensurePrepared(state.grid);
    return this.propagate(state, out);
  }

  propagate(state: State, out: Deduction[]): boolean {
    this.ensurePrepared(state.grid);
    const edge = state.edge;
    const prep = this.prepared;
    for (let ci = 0; ci < prep.length; ci++) {
      const c = prep[ci];
      let knownWall = 0;
      let knownJoin = 0;
      const e0 = c.e0;
      const e1 = c.e1;
      const e2 = c.e2;
      const e3 = c.e3;
      if (e0 >= 0) {
        const v = edge[e0];
        if (v === WALL) knownWall |= 1;
        else if (v === JOIN) knownJoin |= 1;
      }
      if (e1 >= 0) {
        const v = edge[e1];
        if (v === WALL) knownWall |= 2;
        else if (v === JOIN) knownJoin |= 2;
      }
      if (e2 >= 0) {
        const v = edge[e2];
        if (v === WALL) knownWall |= 4;
        else if (v === JOIN) knownJoin |= 4;
      }
      if (e3 >= 0) {
        const v = edge[e3];
        if (v === WALL) knownWall |= 8;
        else if (v === JOIN) knownJoin |= 8;
      }
      let wallAll = 15;
      let joinAll = 15;
      let valid = 0;
      const rots = c.rots;
      for (let ri = 0; ri < rots.length; ri++) {
        const r = rots[ri];
        if ((r & knownWall) !== knownWall || (r & knownJoin) !== 0) continue;
        valid++;
        wallAll &= r;
        joinAll &= ~r & 15;
      }
      if (valid === 0) return false;
      if (e0 >= 0 && edge[e0] === UNKNOWN) {
        if (wallAll & 1) out.push({ edge: e0, value: WALL, technique: 'palisade', tier: 1 });
        else if (joinAll & 1) out.push({ edge: e0, value: JOIN, technique: 'palisade', tier: 1 });
      }
      if (e1 >= 0 && edge[e1] === UNKNOWN) {
        if (wallAll & 2) out.push({ edge: e1, value: WALL, technique: 'palisade', tier: 1 });
        else if (joinAll & 2) out.push({ edge: e1, value: JOIN, technique: 'palisade', tier: 1 });
      }
      if (e2 >= 0 && edge[e2] === UNKNOWN) {
        if (wallAll & 4) out.push({ edge: e2, value: WALL, technique: 'palisade', tier: 1 });
        else if (joinAll & 4) out.push({ edge: e2, value: JOIN, technique: 'palisade', tier: 1 });
      }
      if (e3 >= 0 && edge[e3] === UNKNOWN) {
        if (wallAll & 8) out.push({ edge: e3, value: WALL, technique: 'palisade', tier: 1 });
        else if (joinAll & 8) out.push({ edge: e3, value: JOIN, technique: 'palisade', tier: 1 });
      }
    }
    return true;
  }

  check(grid: Grid, labels: Labels): boolean {
    const { w, h } = grid;
    for (const { cell, sides } of this.clues) {
      const x = cell % w, y = Math.floor(cell / w), region = labels[cell];
      let mask = 0;
      for (const [dx, dy, bit] of [[0, -1, 1], [1, 0, 2], [0, 1, 4], [-1, 0, 8]]) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || nx >= w || ny < 0 || ny >= h || !grid.active[ny * w + nx] ||
            labels[ny * w + nx] !== region) mask |= bit;
      }
      if (fencePatternKey(mask) !== fencePatternKey(sides)) return false;
    }
    return true;
  }
}

/** Original Glimmith compass counts cells of its region anywhere on each side. */
export class CompassRule implements Rule {
  readonly kind = 'compass';
  private readonly clues: CompassClue[];
  constructor(clues: CompassClue[]) { this.clues = clues; }
  init(_state: State): boolean { return true; }
  propagate(_state: State): boolean { return true; }

  check(grid: Grid, labels: Labels): boolean {
    for (const clue of this.clues) {
      const x = clue.cell % grid.w, y = Math.floor(clue.cell / grid.w);
      const counts = { up: 0, down: 0, left: 0, right: 0 };
      for (let c = 0; c < grid.cells; c++) {
        if (c === clue.cell || labels[c] !== labels[clue.cell]) continue;
        const px = c % grid.w, py = Math.floor(c / grid.w);
        if (py < y) counts.up++;
        if (py > y) counts.down++;
        if (px < x) counts.left++;
        if (px > x) counts.right++;
      }
      for (const d of ['up', 'down', 'left', 'right'] as const) {
        if (clue[d] >= 0 && clue[d] !== counts[d]) return false;
      }
    }
    return true;
  }
}
