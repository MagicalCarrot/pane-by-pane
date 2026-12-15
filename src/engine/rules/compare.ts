import type { Grid } from '../grid.ts';
import { edgeBetween } from '../grid.ts';
import { shapeSize } from '../shape.ts';
import { UNKNOWN, WALL, type Comp, type State } from '../state.ts';
import type { DifferenceClue, InequalityClue, Labels } from '../types.ts';
import type { Deduction, Rule } from './rule.ts';

/**
 * Inequality (one side strictly larger) and Difference (areas differ by
 * exactly N) markers on an edge. Like Gemini/Delta the marked edge is a
 * border; area bounds flow between the two sides:
 *   Inequality: A > B  →  A.lo ≥ B.lo + 1, B.hi ≤ A.hi − 1, plus transitive
 *               acyclic merge prevention (`inequality-trans`) and chain budgets.
 *   Difference: |A − B| = N  →  exact AC-3 interval pruning, sign locking
 *               with signed-offset components (`difference-chain`), and
 *               area-parity propagation (`difference-parity`).
 */
export class InequalityRule implements Rule {
  readonly kind = 'inequality';
  /** [edge, cell on the larger side, cell on the smaller side] */
  private marks: [number, number, number][];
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

  /** Check whether component `startId` can reach `targetId` strictly via `big -> small` edges. */
  private canReach(state: State, startId: number, targetId: number): boolean {
    if (startId === targetId) return false;
    const compOf = state.compOf;
    const seen = new Set<number>([startId]);
    const stack = [startId];
    const marks = this.marks;
    while (stack.length) {
      const cur = stack.pop()!;
      for (let i = 0; i < marks.length; i++) {
        const bigId = compOf[marks[i][1]];
        if (bigId !== cur) continue;
        const smallId = compOf[marks[i][2]];
        if (smallId === targetId) return true;
        if (!seen.has(smallId)) {
          seen.add(smallId);
          stack.push(smallId);
        }
      }
    }
    return false;
  }

  mergeConflict(state: State, A: Comp, B: Comp): boolean {
    return this.canReach(state, A.id, B.id) || this.canReach(state, B.id, A.id);
  }

  propagate(state: State, out: Deduction[]): boolean {
    const compOf = state.compOf;
    const compById = state.compById;
    const marks = this.marks;
    if (marks.length === 0) return true;

    // Multi-pass bound narrowing + transitive cycle check
    let changed = true;
    for (let iter = 0; iter <= marks.length && changed; iter++) {
      changed = false;
      for (let i = 0; i < marks.length; i++) {
        const m = marks[i];
        const aId = compOf[m[1]];
        const bId = compOf[m[2]];
        if (aId === bId) return false;
        let A = compById[aId]!;
        let B = compById[bId]!;
        const v0 = state.version;
        if (!state.narrow(A, B.lo + 1, A.hi)) return false;
        A = compById[aId]!;
        if (!state.narrow(B, B.lo, A.hi - 1)) return false;
        if (state.version !== v0) changed = true;
      }
      if (iter === marks.length && changed) return false; // cycle detected
    }

    // Explicit transitive cycle detection & upper-bound squeeze over strict chains
    // Collect active nodes in the inequality DAG
    const adj = new Map<number, number[]>();
    const nodes = new Set<number>();
    for (let i = 0; i < marks.length; i++) {
      const u = compOf[marks[i][1]];
      const v = compOf[marks[i][2]];
      nodes.add(u);
      nodes.add(v);
      let list = adj.get(u);
      if (!list) { list = []; adj.set(u, list); }
      if (!list.includes(v)) list.push(v);
    }

    // DFS cycle check + longest-chain bound check
    const color = new Map<number, number>(); // 0=unvisited, 1=visiting, 2=done
    const bestChain = new Map<number, number[]>(); // node -> longest descending chain of distinct comps starting at node
    const dfs = (u: number): boolean => {
      color.set(u, 1);
      let longestTail: number[] = [];
      for (const v of adj.get(u) ?? []) {
        const c = color.get(v) ?? 0;
        if (c === 1) return false;
        if (c === 0 && !dfs(v)) return false;
        const tail = bestChain.get(v)!;
        if (tail.length > longestTail.length) longestTail = tail;
      }
      color.set(u, 2);
      bestChain.set(u, [u, ...longestTail]);
      return true;
    };
    for (const u of nodes) {
      if ((color.get(u) ?? 0) === 0 && !dfs(u)) return false;
    }

    // Every chain of strict inequalities consists of pairwise-distinct regions, so sum(lo) <= activeCount
    const activeCount = state.grid.activeCount;
    for (const chain of bestChain.values()) {
      if (chain.length < 2) continue;
      let sumLo = 0;
      for (let i = 0; i < chain.length; i++) sumLo += compById[chain[i]]!.lo;
      if (sumLo > activeCount) return false;
      for (let i = 0; i < chain.length; i++) {
        const comp = compById[chain[i]]!;
        const maxAllowed = activeCount - (sumLo - comp.lo);
        if (maxAllowed < comp.hi && !state.narrow(comp, comp.lo, maxAllowed)) return false;
      }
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
  private hasSizeSep: boolean;

  constructor(clues: DifferenceClue[], grid: Grid, hasSizeSep = false) {
    this.hasSizeSep = hasSizeSep;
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

  /** AC-3 interval narrowing for |A - B| = n; returns whether A's direction is locked (0=both, +1: A=B+n, -1: A=B-n). */
  private narrowSide(state: State, A: Comp, B: Comp, n: number): { ok: boolean; lock: -1 | 0 | 1 } {
    const sLo = Math.max(A.lo, B.lo - n);
    const sHi = Math.min(A.hi, B.hi - n);
    const hasSmall = sLo <= sHi;
    const lLo = Math.max(A.lo, B.lo + n);
    const lHi = Math.min(A.hi, B.hi + n);
    const hasLarge = lLo <= lHi;
    if (!hasSmall && !hasLarge) return { ok: false, lock: 0 };
    if (B.lo === B.hi && hasSmall && hasLarge && n > 0) {
      // Exact B: A is in {B-n, B+n}; narrow outer bounds to [B-n, B+n]
      return { ok: state.narrow(A, sLo, lHi), lock: 0 };
    }
    const newLo = hasSmall && hasLarge ? Math.min(sLo, lLo) : hasSmall ? sLo : lLo;
    const newHi = hasSmall && hasLarge ? Math.max(sHi, lHi) : hasSmall ? sHi : lHi;
    const lock: -1 | 0 | 1 = n === 0 ? 0 : (hasSmall && !hasLarge ? -1 : !hasSmall && hasLarge ? 1 : 0);
    return { ok: state.narrow(A, newLo, newHi), lock };
  }

  /** Build parity & signed-offset classes for current state. Returns null on contradiction. */
  private analyzeChains(state: State): {
    parRoot: Map<number, number>;
    parDiff: Map<number, number>;
    offRoot: Map<number, number>;
    offVal: Map<number, number>;
  } | null {
    const g = state.grid;
    const compOf = state.compOf;
    const compById = state.compById;

    const parRoot = new Map<number, number>();
    const parDiff = new Map<number, number>();
    const pFind = (x: number): [number, number] => {
      if (!parRoot.has(x)) { parRoot.set(x, x); parDiff.set(x, 0); return [x, 0]; }
      let cur = x;
      let d = 0;
      while (parRoot.get(cur)! !== cur) {
        d ^= parDiff.get(cur)!;
        cur = parRoot.get(cur)!;
      }
      return [cur, d];
    };
    const pUnite = (a: number, b: number, rel: number): boolean => {
      const [ra, pa] = pFind(a);
      const [rb, pb] = pFind(b);
      if (ra === rb) return (pa ^ pb) === rel;
      parRoot.set(rb, ra);
      parDiff.set(rb, pa ^ pb ^ rel);
      return true;
    };

    const offRoot = new Map<number, number>();
    const offVal = new Map<number, number>();
    const oFind = (x: number): [number, number] => {
      if (!offRoot.has(x)) { offRoot.set(x, x); offVal.set(x, 0); return [x, 0]; }
      let cur = x;
      let d = 0;
      while (offRoot.get(cur)! !== cur) {
        d += offVal.get(cur)!;
        cur = offRoot.get(cur)!;
      }
      return [cur, d];
    };
    // Enforce val(b) - val(a) = delta
    const oUnite = (a: number, b: number, delta: number): boolean => {
      const [ra, va] = oFind(a);
      const [rb, vb] = oFind(b);
      if (ra === rb) return vb - va === delta;
      offRoot.set(rb, ra);
      offVal.set(rb, va + delta - vb);
      return true;
    };

    for (let i = 0; i < this.marks.length; i++) {
      const [e, n] = this.marks[i];
      const aId = compOf[g.edgeA[e]];
      const bId = compOf[g.edgeB[e]];
      if (aId === bId) return null;
      if (n === 0 && this.hasSizeSep) return null;
      if (!pUnite(aId, bId, n & 1)) return null;
      const A = compById[aId]!;
      const B = compById[bId]!;
      if (n === 0) {
        if (!oUnite(aId, bId, 0)) return null;
      } else {
        // Check if sign is locked
        const canBgtA = Math.max(B.lo, A.lo + n) <= Math.min(B.hi, A.hi + n);
        const canAgtB = Math.max(A.lo, B.lo + n) <= Math.min(A.hi, B.hi + n);
        if (!canBgtA && !canAgtB) return null;
        if (canBgtA && !canAgtB) {
          if (!oUnite(aId, bId, n)) return null;
        } else if (canAgtB && !canBgtA) {
          if (!oUnite(bId, aId, n)) return null;
        }
      }
    }
    return { parRoot, parDiff, offRoot, offVal };
  }

  mergeConflict(state: State, A: Comp, B: Comp): boolean {
    const chains = this.analyzeChains(state);
    if (!chains) return true;
    const findPar = (x: number): [number, number] | null => {
      if (!chains.parRoot.has(x)) return null;
      let cur = x;
      let d = 0;
      while (chains.parRoot.get(cur)! !== cur) {
        d ^= chains.parDiff.get(cur)!;
        cur = chains.parRoot.get(cur)!;
      }
      return [cur, d];
    };
    const pA = findPar(A.id);
    const pB = findPar(B.id);
    if (pA && pB && pA[0] === pB[0] && pA[1] !== pB[1]) return true;

    const findOff = (x: number): [number, number] | null => {
      if (!chains.offRoot.has(x)) return null;
      let cur = x;
      let d = 0;
      while (chains.offRoot.get(cur)! !== cur) {
        d += chains.offVal.get(cur)!;
        cur = chains.offRoot.get(cur)!;
      }
      return [cur, d];
    };
    const oA = findOff(A.id);
    const oB = findOff(B.id);
    if (oA && oB && oA[0] === oB[0] && oA[1] !== oB[1]) return true;
    return false;
  }

  propagate(state: State, out: Deduction[]): boolean {
    const g = state.grid;
    const edgeA = g.edgeA;
    const edgeB = g.edgeB;
    const compOf = state.compOf;
    const compById = state.compById;
    const marks = this.marks;

    for (let iter = 0; iter < 4; iter++) {
      const v0 = state.version;
      for (let i = 0; i < marks.length; i++) {
        const e = marks[i][0];
        const n = marks[i][1];
        const aId = compOf[edgeA[e]];
        const bId = compOf[edgeB[e]];
        if (aId === bId) return false;
        let A = compById[aId]!;
        let B = compById[bId]!;
        if (!this.narrowSide(state, A, B, n).ok) return false;
        A = compById[aId]!;
        B = compById[bId]!;
        if (!this.narrowSide(state, B, A, n).ok) return false;
      }

      const chains = this.analyzeChains(state);
      if (!chains) return false;

      // Signed-offset propagation (`difference-chain`)
      const byOffRoot = new Map<number, [Comp, number][]>();
      for (const id of chains.offRoot.keys()) {
        let cur = id;
        let d = 0;
        while (chains.offRoot.get(cur)! !== cur) {
          d += chains.offVal.get(cur)!;
          cur = chains.offRoot.get(cur)!;
        }
        const comp = compById[id]!;
        let arr = byOffRoot.get(cur);
        if (!arr) { arr = []; byOffRoot.set(cur, arr); }
        arr.push([comp, d]);
      }
      for (const list of byOffRoot.values()) {
        if (list.length < 2) continue;
        let baseLo = -Infinity;
        let baseHi = Infinity;
        for (let i = 0; i < list.length; i++) {
          const [comp, d] = list[i];
          if (comp.lo - d > baseLo) baseLo = comp.lo - d;
          if (comp.hi - d < baseHi) baseHi = comp.hi - d;
        }
        if (baseLo > baseHi) return false;
        for (let i = 0; i < list.length; i++) {
          const [comp, d] = list[i];
          if (!state.narrow(comp, baseLo + d, baseHi + d)) return false;
        }
      }

      // Parity propagation (`difference-parity`)
      const byParRoot = new Map<number, [Comp, number][]>();
      for (const id of chains.parRoot.keys()) {
        let cur = id;
        let d = 0;
        while (chains.parRoot.get(cur)! !== cur) {
          d ^= chains.parDiff.get(cur)!;
          cur = chains.parRoot.get(cur)!;
        }
        const comp = compById[id]!;
        let arr = byParRoot.get(cur);
        if (!arr) { arr = []; byParRoot.set(cur, arr); }
        arr.push([comp, d]);
      }
      for (const list of byParRoot.values()) {
        let knownRootPar: number | null = null;
        for (let i = 0; i < list.length; i++) {
          const [comp, rel] = list[i];
          let p: number | null = null;
          if (comp.lo === comp.hi) {
            p = comp.lo & 1;
          } else if (comp.shapes && comp.shapes.size > 0) {
            let parityMask = 0;
            for (const k of comp.shapes) parityMask |= 1 << (shapeSize(k) & 1);
            if (parityMask === 1) p = 0;
            else if (parityMask === 2) p = 1;
          }
          if (p !== null) {
            const rp = p ^ rel;
            if (knownRootPar !== null && knownRootPar !== rp) return false;
            knownRootPar = rp;
          }
        }
        if (knownRootPar !== null) {
          for (let i = 0; i < list.length; i++) {
            const [comp, rel] = list[i];
            const needP = knownRootPar ^ rel;
            const nLo = (comp.lo & 1) === needP ? comp.lo : comp.lo + 1;
            const nHi = (comp.hi & 1) === needP ? comp.hi : comp.hi - 1;
            if (!state.narrow(comp, nLo, nHi)) return false;
            const updated = compById[comp.id]!;
            if (updated.shapes) {
              for (const k of [...updated.shapes]) {
                if ((shapeSize(k) & 1) !== needP && !state.excludeShape(updated, k)) return false;
              }
            }
          }
        }
      }

      if (!this.domainPropagate(state, out)) return false;
      if (state.version === v0) break;
    }
    return true;
  }

  /**
   * difference-domain (tier 2): discrete AC-3 size-set propagation across
   * difference marks and SizeSeparation borders (`dom[id]` bitmask over sizes).
   * Narrow intervals cannot express non-contiguous sets such as `{1, 4}` under max 4.
   */
  private domainPropagate(state: State, out: Deduction[]): boolean {
    const g = state.grid;
    const compById = state.compById;
    const compOf = state.compOf;
    const ids = state.compIds;
    const dom = new Map<number, bigint>();
    const baseMask = new Map<number, bigint>();
    for (let i = 0; i < ids.length; i++) {
      const comp = compById[ids[i]]!;
      if (comp.hi < comp.lo) return false;
      let m = 0n;
      if (comp.shapes && comp.shapes.size > 0) {
        for (const k of comp.shapes) {
          const sz = shapeSize(k);
          if (sz >= comp.lo && sz <= comp.hi) m |= 1n << BigInt(sz);
        }
      } else {
        m = ((1n << BigInt(comp.hi - comp.lo + 1)) - 1n) << BigInt(comp.lo);
      }
      if (m === 0n) return false;
      dom.set(comp.id, m);
      baseMask.set(comp.id, m);
    }

    const marks = this.marks;
    const edgeA = g.edgeA;
    const edgeB = g.edgeB;
    let changed = true;
    while (changed) {
      changed = false;
      for (let i = 0; i < marks.length; i++) {
        const [e, n] = marks[i];
        const aId = compOf[edgeA[e]];
        const bId = compOf[edgeB[e]];
        if (aId === bId) return false;
        const dA = dom.get(aId)!;
        const dB = dom.get(bId)!;
        if (n === 0) {
          const both = dA & dB;
          if (both === 0n) return false;
          if (both !== dA) { dom.set(aId, both); changed = true; }
          if (both !== dB) { dom.set(bId, both); changed = true; }
        } else {
          const shift = BigInt(n);
          const nA = dA & (((dB << shift) | (dB >> shift)) & baseMask.get(aId)!);
          if (nA === 0n) return false;
          if (nA !== dA) { dom.set(aId, nA); changed = true; }
          const nB = dB & (((nA << shift) | (nA >> shift)) & baseMask.get(bId)!);
          if (nB === 0n) return false;
          if (nB !== dB) { dom.set(bId, nB); changed = true; }
        }
      }
      if (this.hasSizeSep) {
        for (let e = 0; e < g.edges; e++) {
          if (state.edge[e] !== WALL) continue;
          const aId = compOf[edgeA[e]];
          const bId = compOf[edgeB[e]];
          if (aId === bId) continue;
          const dA = dom.get(aId)!;
          const dB = dom.get(bId)!;
          if ((dB & (dB - 1n)) === 0n) {
            if (dA === dB) return false;
            if ((dA & dB) !== 0n) { dom.set(aId, dA & ~dB); changed = true; }
          }
          const curA = dom.get(aId)!;
          if ((curA & (curA - 1n)) === 0n) {
            if (dB === curA) return false;
            if ((dB & curA) !== 0n) { dom.set(bId, dB & ~curA); changed = true; }
          }
        }
      }
    }

    for (let i = 0; i < ids.length; i++) {
      const comp = compById[ids[i]]!;
      const m = dom.get(comp.id)!;
      if (m === baseMask.get(comp.id)!) continue;
      const minB = (m & -m).toString(2).length - 1;
      const maxB = m.toString(2).length - 1;
      if (!state.narrow(comp, minB, maxB)) return false;
      const updated = compById[comp.id]!;
      if (updated.shapes) {
        for (const k of [...updated.shapes]) {
          if ((m & (1n << BigInt(shapeSize(k)))) === 0n && !state.excludeShape(updated, k)) return false;
        }
      }
    }

    for (let e = 0; e < g.edges; e++) {
      if (state.edge[e] !== UNKNOWN) continue;
      const aId = compOf[edgeA[e]];
      const bId = compOf[edgeB[e]];
      if (aId === bId) continue;
      const dA = dom.get(aId)!;
      const dB = dom.get(bId)!;
      const both = dA & dB;
      if (both === 0n) {
        out.push({ edge: e, value: WALL, technique: 'difference-domain', tier: 2 });
        continue;
      }
      const maxBoth = both.toString(2).length - 1;
      const compA = compById[aId]!;
      const compB = compById[bId]!;
      if (compA.cells.length + compB.cells.length > maxBoth) {
        out.push({ edge: e, value: WALL, technique: 'difference-domain', tier: 2 });
      }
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
