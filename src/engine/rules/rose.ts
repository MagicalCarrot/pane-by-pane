import type { Grid } from '../grid.ts';
import { otherCell } from '../grid.ts';
import { WALL, type Comp, type State } from '../state.ts';
import type { Labels, RoseClue } from '../types.ts';
import type { Deduction, Rule } from './rule.ts';

/**
 * Rose Window: every region contains exactly one cell of each symbol kind.
 * (With one symbol kind this is a one-symbol rose window; the Solitude rule,
 * which counts every cell clue as a symbol, is built on the same class.)
 */
export class RoseRule implements Rule {
  readonly kind: string = 'rose';
  readonly k: number;
  /** symbol kind per cell, -1 if none */
  readonly symbolOf: Int8Array;
  /** technique name of the wall between two like symbols */
  protected wallTechnique = 'same-symbol';
  private seenStamp: Int32Array;
  private stamp = 0;
  private heldCache: Int16Array;
  private baseHeld: Int16Array;
  private stack: number[] = [];

  constructor(clue: RoseClue, grid: Grid) {
    this.k = clue.symbolCount;
    this.symbolOf = new Int8Array(grid.cells).fill(-1);
    this.seenStamp = new Int32Array(grid.cells);
    this.heldCache = new Int16Array(grid.cells);
    this.baseHeld = new Int16Array(grid.cells);
    for (const s of clue.symbols) {
      if (s.symbol < 0 || s.symbol >= this.k) throw new Error('rose symbol out of range');
      this.symbolOf[s.cell] = s.symbol;
    }
  }

  /** Bitmask of symbols held by a component. Returns -1 if a symbol repeats. */
  private held(c: Comp): number {
    let mask = 0;
    const cells = c.cells;
    for (let i = 0; i < cells.length; i++) {
      const s = this.symbolOf[cells[i]];
      if (s < 0) continue;
      if (mask & (1 << s)) return -1;
      mask |= 1 << s;
    }
    return mask;
  }

  init(state: State, out: Deduction[]): boolean {
    const g = state.grid;
    for (const comp of state.comps.values()) if (!state.narrow(comp, this.k, comp.hi)) return false;
    for (let e = 0; e < g.edges; e++) {
      const a = this.symbolOf[g.edgeA[e]];
      if (a >= 0 && a === this.symbolOf[g.edgeB[e]]) out.push({ edge: e, value: WALL, technique: this.wallTechnique, tier: 1 });
    }
    return true;
  }

  mergeConflict(_state: State, A: Comp, B: Comp): boolean {
    const a = this.held(A);
    if (a < 0) return true;
    const b = this.held(B);
    return b < 0 || (a & b) !== 0;
  }

  propagate(state: State, _out: Deduction[]): boolean {
    const full = (1 << this.k) - 1;
    const heldCache = this.heldCache;
    const ids = state.compIds;
    const compById = state.compById;
    for (let i = 0; i < ids.length; i++) {
      const comp = compById[ids[i]]!;
      const h = this.held(comp);
      if (h < 0) return false;
      heldCache[comp.id] = h;
    }
    for (let i = 0; i < ids.length; i++) {
      const comp = compById[ids[i]]!;
      const have = heldCache[comp.id];
      if (have === full) continue;
      if (state.isClosed(comp)) return false;
      // Each missing symbol must be reachable without crossing walls or
      // passing through a component that already holds a symbol we hold.
      const need = full & ~have;
      if (!this.canReach(state, comp, have, need, heldCache)) return false;
    }
    return true;
  }

  /**
   * Precompute per-component reachability witness reverse index at a fixpoint
   * so `lookahead()` only re-checks Rose components whose witness was touched.
   */
  buildLookaheadDeps(state: State): number[][] {
    const g = state.grid;
    const deps: number[][] = Array.from({ length: g.cells }, () => []);
    const full = (1 << this.k) - 1;
    const baseHeld = this.baseHeld;
    for (const comp of state.comps.values()) baseHeld[comp.id] = this.held(comp);
    const witness: number[] = [];
    for (const comp of state.comps.values()) {
      const have = baseHeld[comp.id];
      if (have < 0 || have === full) continue;
      const need = full & ~have;
      witness.length = 0;
      this.canReach(state, comp, have, need, baseHeld, witness);
      for (let i = 0; i < witness.length; i++) deps[witness[i]].push(comp.id);
    }
    return deps;
  }

  /**
   * Incremental propagate used during lookahead when only `dirtyIds` could be
   * affected. Reuses `baseHeld` computed once at fixpoint in O(1) instead of
   * rescanning every component on the board.
   */
  propagateSubset(
    state: State,
    dirtyIds: readonly number[],
    v: 1 | 2,
    origIdA: number,
    origIdB: number,
    mergedId: number,
  ): boolean {
    const full = (1 << this.k) - 1;
    const baseHeld = this.baseHeld;
    let patched = false;
    let prevHeld = 0;
    if (v === 1 && origIdA !== origIdB) {
      const ha = baseHeld[origIdA];
      const hb = baseHeld[origIdB];
      if (ha < 0 || hb < 0 || (ha & hb) !== 0) return false;
      prevHeld = baseHeld[mergedId];
      baseHeld[mergedId] = ha | hb;
      patched = true;
    }
    const compById = state.compById;
    let ok = true;
    for (let i = 0; i < dirtyIds.length; i++) {
      const comp = compById[dirtyIds[i]];
      if (!comp) continue;
      const have = baseHeld[comp.id];
      if (have < 0) { ok = false; break; }
      if (have === full) continue;
      if (state.isClosed(comp)) { ok = false; break; }
      const need = full & ~have;
      if (!this.canReach(state, comp, have, need, baseHeld)) { ok = false; break; }
    }
    if (patched) baseHeld[mergedId] = prevHeld;
    return ok;
  }

  private canReach(
    state: State,
    comp: Comp,
    have: number,
    need: number,
    heldArr: Int16Array,
    witnessOut?: number[],
  ): boolean {
    const g = state.grid;
    if (this.stamp >= 0x7fffffff) {
      this.seenStamp.fill(0);
      this.stamp = 0;
    }
    const st = ++this.stamp;
    const seen = this.seenStamp;
    const stack = this.stack;
    stack.length = 0;
    seen[comp.id] = st;
    if (witnessOut) witnessOut.push(comp.id);
    for (let i = 0; i < comp.cells.length; i++) stack.push(comp.cells[i]);
    let found = 0;
    while (stack.length) {
      const c = stack.pop()!;
      const es = g.adjEdge[c];
      for (let i = 0; i < es.length; i++) {
        const e = es[i];
        if (state.edge[e] === WALL) continue;
        const n = otherCell(g, e, c);
        const oid = state.compOf[n];
        if (seen[oid] === st) continue;
        seen[oid] = st;
        const h = heldArr[oid];
        if ((h & have) !== 0) continue;
        const oc = state.compById[oid]!;
        if (state.mergeConflict(comp, oc)) continue;
        if (witnessOut) witnessOut.push(oid);
        found |= h;
        if ((found & need) === need) return true;
        const ocCells = oc.cells;
        for (let j = 0; j < ocCells.length; j++) stack.push(ocCells[j]);
      }
    }
    return (found & need) === need;
  }

  placementConflict(_state: State, _base: Comp, cells: readonly number[]): boolean {
    let mask = 0;
    for (const c of cells) {
      const s = this.symbolOf[c];
      if (s < 0) continue;
      if (mask & (1 << s)) return true;
      mask |= 1 << s;
    }
    return mask !== (1 << this.k) - 1;
  }

  check(_g: Grid, _labels: Labels, regions: number[][]): boolean {
    const full = (1 << this.k) - 1;
    for (const r of regions) {
      let mask = 0;
      for (const c of r) {
        const s = this.symbolOf[c];
        if (s < 0) continue;
        if (mask & (1 << s)) return false;
        mask |= 1 << s;
      }
      if (mask !== full) return false;
    }
    return true;
  }
}
