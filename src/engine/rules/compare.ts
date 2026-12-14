import type { Grid } from '../grid.ts';
import { edgeBetween } from '../grid.ts';
import { WALL, type Comp, type State } from '../state.ts';
import type { DifferenceClue, InequalityClue, Labels } from '../types.ts';
import type { Deduction, Rule } from './rule.ts';

/**
 * Inequality (one side strictly larger) and Difference (areas differ by
 * exactly N) markers on an edge. Like Gemini/Delta the marked edge is a
 * border; area bounds flow between the two sides:
 *   Inequality: A > B  →  A.lo ≥ B.lo + 1, B.hi ≤ A.hi − 1 (chains through
 *               several markers by repeated propagation)
 *   Difference: |A − B| = N  →  A ∈ [B.lo − N, B.hi + N]; once one side is
 *               exact (x) the other is x−N or x+N, and whichever of the two
 *               the bounds still allow. The middle of that interval cannot be
 *               excluded by interval bounds alone (the ± the original's
 *               players complain about), so placements are checked exactly.
 */
export class InequalityRule implements Rule {
  readonly kind = 'inequality';
  /** [edge, cell on the larger side, cell on the smaller side] */
  private marks: [number, number, number][];
  /** Marks incident to each cell (for O(|cells|) placementConflict). */
  private marksAtCell: [number, number, number][][];

  constructor(clues: InequalityClue[], grid: Grid) {
    this.marks = clues.map((c) => {
      const e = edgeBetween(grid, c.edge.a, c.edge.b);
      if (e < 0) throw new Error(`inequality clue on non-adjacent cells ${c.edge.a},${c.edge.b}`);
      const big = c.larger === 'a' ? c.edge.a : c.edge.b;
      const small = c.larger === 'a' ? c.edge.b : c.edge.a;
      return [e, big, small];
    });
    this.marksAtCell = Array.from({ length: grid.cells }, () => []);
    for (const m of this.marks) {
      this.marksAtCell[m[1]].push(m);
      this.marksAtCell[m[2]].push(m);
    }
  }

  init(_state: State, out: Deduction[]): boolean {
    for (const m of this.marks) out.push({ edge: m[0], value: WALL, technique: 'marker-wall', tier: 1 });
    return true;
  }

  propagate(state: State): boolean {
    const compOf = state.compOf;
    const compById = state.compById;
    const marks = this.marks;
    for (let i = 0; i < marks.length; i++) {
      const m = marks[i];
      const A = compById[compOf[m[1]]]!;
      const B = compById[compOf[m[2]]]!;
      if (A === B) return false;
      if (!state.narrow(A, B.lo + 1, A.hi)) return false;
      if (!state.narrow(B, B.lo, A.hi - 1)) return false;
    }
    return true;
  }

  placementConflict(state: State, _base: Comp, cells: readonly number[], inside: Int32Array, stamp: number): boolean {
    const n = cells.length;
    const compOf = state.compOf;
    const compById = state.compById;
    for (let ci = 0; ci < n; ci++) {
      const c = cells[ci];
      const list = this.marksAtCell[c];
      for (let mi = 0; mi < list.length; mi++) {
        const m = list[mi];
        const big = m[1];
        const otherCellIdx = c === big ? m[2] : big;
        if (inside[otherCellIdx] === stamp) return true;
        const other = compById[compOf[otherCellIdx]]!;
        if (c === big ? n <= other.lo : n >= other.hi) return true;
      }
    }
    return false;
  }

  check(g: Grid, labels: Labels, regions: number[][]): boolean {
    for (const m of this.marks) {
      const a = labels[m[1]];
      const b = labels[m[2]];
      if (a === b) return false;
      if (regions[a].length <= regions[b].length) return false;
    }
    void g;
    return true;
  }
}

export class DifferenceRule implements Rule {
  readonly kind = 'difference';
  private marks: [number, number][];
  private marksAtCell: [number, number, number][][];

  constructor(clues: DifferenceClue[], grid: Grid) {
    this.marks = clues.map((c) => {
      const e = edgeBetween(grid, c.edge.a, c.edge.b);
      if (e < 0) throw new Error(`difference clue on non-adjacent cells ${c.edge.a},${c.edge.b}`);
      if (!Number.isInteger(c.value) || c.value < 0) throw new Error('difference value must be a non-negative integer');
      return [e, c.value];
    });
    this.marksAtCell = Array.from({ length: grid.cells }, () => []);
    for (const [e, n] of this.marks) {
      const a = grid.edgeA[e];
      const b = grid.edgeB[e];
      this.marksAtCell[a].push([b, n, e]);
      this.marksAtCell[b].push([a, n, e]);
    }
  }

  init(_state: State, out: Deduction[]): boolean {
    for (const [e] of this.marks) out.push({ edge: e, value: WALL, technique: 'marker-wall', tier: 1 });
    return true;
  }

  /** Narrow A given B and the difference N. */
  private narrowSide(state: State, A: Comp, B: Comp, n: number): boolean {
    if (B.lo === B.hi) {
      const x = B.lo;
      const v1 = x - n;
      const v2 = x + n;
      const ok1 = v1 >= 1 && v1 >= A.lo && v1 <= A.hi;
      const ok2 = v2 >= 1 && v2 >= A.lo && v2 <= A.hi;
      if (!ok1 && !ok2) return false;
      const lo = ok1 ? v1 : v2;
      const hi = ok2 ? v2 : v1;
      return state.narrow(A, lo, hi);
    }
    return state.narrow(A, B.lo - n, B.hi + n);
  }

  propagate(state: State): boolean {
    const g = state.grid;
    const edgeA = g.edgeA;
    const edgeB = g.edgeB;
    const compOf = state.compOf;
    const compById = state.compById;
    const marks = this.marks;
    for (let i = 0; i < marks.length; i++) {
      const e = marks[i][0];
      const n = marks[i][1];
      const A = compById[compOf[edgeA[e]]]!;
      const B = compById[compOf[edgeB[e]]]!;
      if (A === B) return false;
      if (!this.narrowSide(state, A, B, n) || !this.narrowSide(state, B, A, n)) return false;
    }
    return true;
  }

  placementConflict(state: State, _base: Comp, cells: readonly number[], inside: Int32Array, stamp: number): boolean {
    const size = cells.length;
    const compOf = state.compOf;
    const compById = state.compById;
    for (let ci = 0; ci < size; ci++) {
      const list = this.marksAtCell[cells[ci]];
      for (let mi = 0; mi < list.length; mi++) {
        const otherCellIdx = list[mi][0];
        if (inside[otherCellIdx] === stamp) return true;
        const n = list[mi][1];
        const other = compById[compOf[otherCellIdx]]!;
        const v1 = size - n;
        const v2 = size + n;
        const ok1 = v1 >= 1 && v1 >= other.lo && v1 <= other.hi;
        const ok2 = v2 >= 1 && v2 >= other.lo && v2 <= other.hi;
        if (!ok1 && !ok2) return true;
      }
    }
    return false;
  }

  check(g: Grid, labels: Labels, regions: number[][]): boolean {
    for (const [e, n] of this.marks) {
      const a = labels[g.edgeA[e]];
      const b = labels[g.edgeB[e]];
      if (a === b) return false;
      if (Math.abs(regions[a].length - regions[b].length) !== n) return false;
    }
    return true;
  }
}
