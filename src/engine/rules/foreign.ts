import { edgeBetween, neighbourInDirection, otherCell, type Grid } from '../grid.ts';
import { canonical, type Pt } from '../shape.ts';
import type { CompassClue, FenceShapeClue, Labels } from '../types.ts';
import type { Deduction, Rule } from './rule.ts';
import { JOIN, UNKNOWN, WALL, type Comp, type State } from '../state.ts';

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

interface PreparedCompass {
  cell: number;
  x: number;
  y: number;
  up: number;
  down: number;
  left: number;
  right: number;
  eUp: number;
  eRight: number;
  eDown: number;
  eLeft: number;
}

/** Original Glimmith compass counts cells of its region anywhere on each side. */
export class CompassRule implements Rule {
  readonly kind = 'compass';
  private readonly clues: CompassClue[];
  private preparedGrid: Grid | null = null;
  private prepared: PreparedCompass[] = [];
  private clueAtCell: Int32Array = new Int32Array(0);
  private seenStamp: Int32Array = new Int32Array(0);
  private stamp = 0;
  private stack: number[] = [];

  constructor(clues: CompassClue[]) {
    this.clues = clues;
  }

  private ensurePrepared(g: Grid): void {
    if (this.preparedGrid === g) return;
    this.preparedGrid = g;
    this.clueAtCell = new Int32Array(g.cells).fill(-1);
    this.seenStamp = new Int32Array(g.cells);
    this.stamp = 0;
    this.prepared = this.clues.map((c, idx) => {
      const x = c.cell % g.w;
      const y = (c.cell - x) / g.w;
      this.clueAtCell[c.cell] = idx;
      const edgeDir = (dir: number) => {
        const n = neighbourInDirection(g, c.cell, dir);
        return n >= 0 ? edgeBetween(g, c.cell, n) : -1;
      };
      return {
        cell: c.cell,
        x,
        y,
        up: c.up,
        down: c.down,
        left: c.left,
        right: c.right,
        eUp: edgeDir(0),
        eRight: edgeDir(1),
        eDown: edgeDir(2),
        eLeft: edgeDir(3),
      };
    });
  }

  init(state: State, out: Deduction[]): boolean {
    const g = state.grid;
    this.ensurePrepared(g);
    for (let i = 0; i < this.prepared.length; i++) {
      const c = this.prepared[i];
      const comp = state.comp(c.cell);
      const minV = (c.up > 0 ? c.up : 0) + (c.down > 0 ? c.down : 0);
      const minH = (c.left > 0 ? c.left : 0) + (c.right > 0 ? c.right : 0);
      const minArea = 1 + (minV > minH ? minV : minH);
      let maxArea = comp.hi;
      if (c.up === 0 && c.down === 0 && c.left >= 0 && c.right >= 0) {
        const exact = 1 + c.left + c.right;
        if (exact < maxArea) maxArea = exact;
      }
      if (c.left === 0 && c.right === 0 && c.up >= 0 && c.down >= 0) {
        const exact = 1 + c.up + c.down;
        if (exact < maxArea) maxArea = exact;
      }
      if (!state.narrow(comp, minArea, maxArea)) return false;
      if (c.up === 0 && c.eUp >= 0) out.push({ edge: c.eUp, value: WALL, technique: 'compass', tier: 1 });
      if (c.right === 0 && c.eRight >= 0) out.push({ edge: c.eRight, value: WALL, technique: 'compass', tier: 1 });
      if (c.down === 0 && c.eDown >= 0) out.push({ edge: c.eDown, value: WALL, technique: 'compass', tier: 1 });
      if (c.left === 0 && c.eLeft >= 0) out.push({ edge: c.eLeft, value: WALL, technique: 'compass', tier: 1 });
    }
    return true;
  }

  private exceedsWith(
    c: PreparedCompass,
    curUp: number,
    curDown: number,
    curLeft: number,
    curRight: number,
    other: Comp,
    w: number,
  ): boolean {
    let u = curUp;
    let d = curDown;
    let l = curLeft;
    let r = curRight;
    const cells = other.cells;
    const cx = c.x;
    const cy = c.y;
    for (let i = 0; i < cells.length; i++) {
      const cell = cells[i];
      const px = cell % w;
      const py = (cell - px) / w;
      if (py < cy) {
        if (c.up >= 0 && ++u > c.up) return true;
      } else if (py > cy) {
        if (c.down >= 0 && ++d > c.down) return true;
      }
      if (px < cx) {
        if (c.left >= 0 && ++l > c.left) return true;
      } else if (px > cx) {
        if (c.right >= 0 && ++r > c.right) return true;
      }
    }
    return false;
  }

  mergeConflict(state: State, A: Comp, B: Comp): boolean {
    const g = state.grid;
    this.ensurePrepared(g);
    const clueAtCell = this.clueAtCell;
    const w = g.w;
    const checkCells = (owner: Comp, other: Comp): boolean => {
      const cells = owner.cells;
      for (let i = 0; i < cells.length; i++) {
        const idx = clueAtCell[cells[i]];
        if (idx < 0) continue;
        const c = this.prepared[idx];
        let u = 0;
        let d = 0;
        let l = 0;
        let r = 0;
        const cx = c.x;
        const cy = c.y;
        for (let j = 0; j < cells.length; j++) {
          const cell = cells[j];
          const px = cell % w;
          const py = (cell - px) / w;
          if (py < cy) u++;
          else if (py > cy) d++;
          if (px < cx) l++;
          else if (px > cx) r++;
        }
        if ((c.up >= 0 && u > c.up) || (c.down >= 0 && d > c.down) || (c.left >= 0 && l > c.left) || (c.right >= 0 && r > c.right)) {
          return true;
        }
        if (this.exceedsWith(c, u, d, l, r, other, w)) return true;
      }
      return false;
    };
    return checkCells(A, B) || checkCells(B, A);
  }

  propagate(state: State, out: Deduction[]): boolean {
    const g = state.grid;
    this.ensurePrepared(g);
    const w = g.w;
    const edge = state.edge;
    const compOf = state.compOf;
    const compById = state.compById;

    for (let ci = 0; ci < this.prepared.length; ci++) {
      const c = this.prepared[ci];
      let comp = compById[compOf[c.cell]]!;
      const cx = c.x;
      const cy = c.y;
      let curUp = 0;
      let curDown = 0;
      let curLeft = 0;
      let curRight = 0;
      const compCells = comp.cells;
      for (let i = 0; i < compCells.length; i++) {
        const cell = compCells[i];
        const px = cell % w;
        const py = (cell - px) / w;
        if (py < cy) curUp++;
        else if (py > cy) curDown++;
        if (px < cx) curLeft++;
        else if (px > cx) curRight++;
      }
      if (
        (c.up >= 0 && curUp > c.up) ||
        (c.down >= 0 && curDown > c.down) ||
        (c.left >= 0 && curLeft > c.left) ||
        (c.right >= 0 && curRight > c.right)
      ) {
        return false;
      }

      if (state.isClosed(comp)) {
        if (
          (c.up >= 0 && curUp !== c.up) ||
          (c.down >= 0 && curDown !== c.down) ||
          (c.left >= 0 && curLeft !== c.left) ||
          (c.right >= 0 && curRight !== c.right)
        ) {
          return false;
        }
        continue;
      }

      const needUp = c.up >= 0 ? c.up - curUp : 0;
      const needDown = c.down >= 0 ? c.down - curDown : 0;
      const needLeft = c.left >= 0 ? c.left - curLeft : 0;
      const needRight = c.right >= 0 ? c.right - curRight : 0;
      const needV = needUp + needDown;
      const needH = needLeft + needRight;
      const minTotal = compCells.length + (needV > needH ? needV : needH);
      if (minTotal > comp.lo) {
        if (!state.narrow(comp, minTotal, comp.hi)) return false;
        comp = compById[comp.id]!;
      }

      // Emit walls on open edges whose neighbour would overflow any saturated/zero direction.
      const satUp = c.up >= 0 && curUp === c.up;
      const satDown = c.down >= 0 && curDown === c.down;
      const satLeft = c.left >= 0 && curLeft === c.left;
      const satRight = c.right >= 0 && curRight === c.right;
      if (satUp || satDown || satLeft || satRight) {
        for (let i = 0; i < compCells.length; i++) {
          const cell = compCells[i];
          const es = g.adjEdge[cell];
          for (let j = 0; j < es.length; j++) {
            const e = es[j];
            if (edge[e] !== UNKNOWN) continue;
            const oid = compOf[otherCell(g, e, cell)];
            if (oid === comp.id) continue;
            const other = compById[oid]!;
            if (this.exceedsWith(c, curUp, curDown, curLeft, curRight, other, w)) {
              const tier = (c.up === 0 || c.down === 0 || c.left === 0 || c.right === 0) ? 1 : 2;
              out.push({ edge: e, value: WALL, technique: 'compass', tier });
            }
          }
        }
      }

      // Directional reachability: ensure enough compatible cells remain reachable in each needed direction.
      if (needUp > 0 || needDown > 0 || needLeft > 0 || needRight > 0) {
        if (this.stamp >= 0x7fffffff) {
          this.seenStamp.fill(0);
          this.stamp = 0;
        }
        const st = ++this.stamp;
        const seen = this.seenStamp;
        const stack = this.stack;
        stack.length = 0;
        seen[comp.id] = st;
        for (let i = 0; i < compCells.length; i++) stack.push(compCells[i]);
        let rUp = 0;
        let rDown = 0;
        let rLeft = 0;
        let rRight = 0;
        while (stack.length) {
          const cur = stack.pop()!;
          const es = g.adjEdge[cur];
          for (let i = 0; i < es.length; i++) {
            const e = es[i];
            if (edge[e] === WALL) continue;
            const n = otherCell(g, e, cur);
            const oid = compOf[n];
            if (seen[oid] === st) continue;
            seen[oid] = st;
            const oc = compById[oid]!;
            if (state.mergeConflict(comp, oc)) continue;
            if (this.exceedsWith(c, curUp, curDown, curLeft, curRight, oc, w)) continue;
            const oCells = oc.cells;
            for (let j = 0; j < oCells.length; j++) {
              const cell = oCells[j];
              const px = cell % w;
              const py = (cell - px) / w;
              if (py < cy) rUp++;
              else if (py > cy) rDown++;
              if (px < cx) rLeft++;
              else if (px > cx) rRight++;
              stack.push(cell);
            }
            if (rUp >= needUp && rDown >= needDown && rLeft >= needLeft && rRight >= needRight) {
              stack.length = 0;
              break;
            }
          }
        }
        if (rUp < needUp || rDown < needDown || rLeft < needLeft || rRight < needRight) {
          return false;
        }
      }
    }
    return true;
  }

  placementConflict(state: State, _base: Comp, cells: readonly number[], inside: Int32Array, stamp: number): boolean {
    const g = state.grid;
    this.ensurePrepared(g);
    const w = g.w;
    for (let i = 0; i < this.prepared.length; i++) {
      const c = this.prepared[i];
      if (inside[c.cell] !== stamp) continue;
      let u = 0;
      let d = 0;
      let l = 0;
      let r = 0;
      const cx = c.x;
      const cy = c.y;
      for (let j = 0; j < cells.length; j++) {
        const cell = cells[j];
        const px = cell % w;
        const py = (cell - px) / w;
        if (py < cy) u++;
        else if (py > cy) d++;
        if (px < cx) l++;
        else if (px > cx) r++;
      }
      if (
        (c.up >= 0 && u !== c.up) ||
        (c.down >= 0 && d !== c.down) ||
        (c.left >= 0 && l !== c.left) ||
        (c.right >= 0 && r !== c.right)
      ) {
        return true;
      }
    }
    return false;
  }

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
