import type { Grid } from '../grid.ts';
import { edgeBetween } from '../grid.ts';
import { allPolyominoes, canonicalKey, isRectangleKey, parseKey, regionKey, shapeSize, type ShapeKey } from '../shape.ts';
import { WALL, type Comp, type State } from '../state.ts';
import type { DeltaClue, GeminiClue, Labels, PolyominoClue, ShapeBankClue } from '../types.ts';
import { JOIN, UNKNOWN } from '../state.ts';
import type { Deduction, RegionSizes, Rule } from './rule.ts';

/** Shape Bank: every region's free-polyomino shape is in the bank. */
export class ShapeBankRule implements Rule {
  readonly kind = 'shapeBank';
  readonly bank: Set<ShapeKey>;
  constructor(clues: ShapeBankClue[]) {
    // Several bank clues intersect.
    let bank: Set<ShapeKey> | null = null;
    for (const c of clues) {
      const s = new Set<ShapeKey>(c.shapes.map(canonicalKey));
      if (bank === null) {
        bank = s;
      } else {
        const prev: Set<ShapeKey> = bank;
        bank = new Set<ShapeKey>([...prev].filter((k) => s.has(k)));
      }
    }
    this.bank = bank ?? new Set<ShapeKey>();
  }

  init(state: State): boolean {
    for (const comp of state.comps.values()) if (!state.restrictShapes(comp, this.bank)) return false;
    return true;
  }

  propagate(): boolean {
    return true;
  }

  regionSizes(): RegionSizes {
    return { sizes: [...new Set([...this.bank].map(shapeSize))] };
  }

  check(g: Grid, _labels: Labels, regions: number[][]): boolean {
    return regions.every((r) => this.bank.has(regionKey(g.w, r)));
  }
}

/** Polyomino: the region containing the clue cell has exactly the given shape. */
export class PolyominoRule implements Rule {
  readonly kind = 'polyomino';
  private clues: PolyominoClue[];
  constructor(clues: PolyominoClue[]) {
    this.clues = clues.map((c) => ({ ...c, shape: canonicalKey(c.shape) }));
  }

  init(state: State): boolean {
    for (const c of this.clues) if (!state.restrictShapes(state.comp(c.cell), [c.shape])) return false;
    return true;
  }

  propagate(): boolean {
    return true;
  }

  check(g: Grid, labels: Labels, regions: number[][]): boolean {
    return this.clues.every((c) => regionKey(g.w, regions[labels[c.cell]]) === c.shape);
  }
}

/**
 * Gemini (same shape) and Delta (different shape) markers on an edge. The
 * marked edge is always a border. Facts flow between the two sides:
 *   Gemini: bounds and shape candidates are shared (intersected).
 *   Delta:  once one side is pinned to a single shape, the other excludes it.
 */
export class PairShapeRule implements Rule {
  readonly kind: 'gemini' | 'delta';
  private edges: number[];
  /** Marked edges incident to each cell (for O(|cells|) placementConflict). */
  private edgesAtCell: number[][];

  constructor(kind: 'gemini' | 'delta', clues: (GeminiClue | DeltaClue)[], grid: Grid) {
    this.kind = kind;
    this.edges = clues.map((c) => {
      const e = edgeBetween(grid, c.edge.a, c.edge.b);
      if (e < 0) throw new Error(`${kind} clue on non-adjacent cells ${c.edge.a},${c.edge.b}`);
      return e;
    });
    this.edgesAtCell = Array.from({ length: grid.cells }, () => []);
    for (const e of this.edges) {
      this.edgesAtCell[grid.edgeA[e]].push(e);
      this.edgesAtCell[grid.edgeB[e]].push(e);
    }
  }

  init(_state: State, out: Deduction[]): boolean {
    for (const e of this.edges) out.push({ edge: e, value: WALL, technique: 'marker-wall', tier: 1 });
    return true;
  }

  propagate(state: State): boolean {
    const g = state.grid;
    const edgeA = g.edgeA;
    const edgeB = g.edgeB;
    const compOf = state.compOf;
    const compById = state.compById;
    const edges = this.edges;
    const isGemini = this.kind === 'gemini';
    for (let i = 0; i < edges.length; i++) {
      const e = edges[i];
      let A = compById[compOf[edgeA[e]]]!;
      let B = compById[compOf[edgeB[e]]]!;
      if (A === B) return false;
      if (isGemini) {
        const lo = A.lo > B.lo ? A.lo : B.lo;
        const hi = A.hi < B.hi ? A.hi : B.hi;
        if (!state.narrow(A, lo, hi) || !state.narrow(B, lo, hi)) return false;
        A = compById[A.id]!;
        B = compById[B.id]!;
        if (A.notShapes.size > 0) for (const k of A.notShapes) if (!state.excludeShape(B, k)) return false;
        if (B.notShapes.size > 0) for (const k of B.notShapes) if (!state.excludeShape(A, k)) return false;
        A = compById[A.id]!;
        B = compById[B.id]!;
        if (A.shapes && !state.restrictShapes(B, A.shapes)) return false;
        if (B.shapes && !state.restrictShapes(A, B.shapes)) return false;
      } else {
        if (A.shapes?.size === 1) for (const k of A.shapes) if (!state.excludeShape(B, k)) return false;
        A = compById[A.id]!;
        B = compById[B.id]!;
        if (B.shapes?.size === 1) for (const k of B.shapes) if (!state.excludeShape(A, k)) return false;
      }
    }
    return true;
  }

  placementConflict(state: State, _base: Comp, cells: readonly number[], inside: Int32Array, stamp: number, knownKey?: ShapeKey): boolean {
    const g = state.grid;
    const n = cells.length;
    const isGemini = this.kind === 'gemini';
    const edgeA = g.edgeA;
    const edgeB = g.edgeB;
    const compOf = state.compOf;
    const compById = state.compById;
    let key: ShapeKey | undefined = knownKey;
    for (let ci = 0; ci < n; ci++) {
      const c = cells[ci];
      const list = this.edgesAtCell[c];
      for (let ei = 0; ei < list.length; ei++) {
        const e = list[ei];
        const a = edgeA[e];
        const b = edgeB[e];
        const otherCellIdx = a === c ? b : a;
        if (inside[otherCellIdx] === stamp) return true;
        const other = compById[compOf[otherCellIdx]]!;
        if (isGemini) {
          if (n < other.lo || n > other.hi) return true;
          if (other.shapes || other.notShapes.size > 0) {
            key ??= regionKey(g.w, cells);
            if (other.notShapes.has(key)) return true;
            if (other.shapes && !other.shapes.has(key)) return true;
          }
        } else if (other.shapes?.size === 1) {
          key ??= regionKey(g.w, cells);
          if (other.shapes.has(key)) return true;
        }
      }
    }
    return false;
  }

  check(g: Grid, labels: Labels, regions: number[][]): boolean {
    for (const e of this.edges) {
      const a = labels[g.edgeA[e]];
      const b = labels[g.edgeB[e]];
      if (a === b) return false;
      const same = regionKey(g.w, regions[a]) === regionKey(g.w, regions[b]);
      if (same !== (this.kind === 'gemini')) return false;
    }
    return true;
  }
}

/**
 * Mingle Shape: bordering regions have different shapes, Delta on every
 * border. Once a region's shape is pinned, every region across a wall from it
 * excludes that shape; a candidate placement is rejected when a pinned
 * component outside it touches it (they will share a border).
 */
const SMALL_1_TO_3: ShapeKey[] = [...allPolyominoes(1), ...allPolyominoes(2), ...allPolyominoes(3)];
const KEY_O1: ShapeKey = allPolyominoes(1)[0];
const KEY_I2: ShapeKey = allPolyominoes(2)[0];

export class MingleRule implements Rule {
  readonly kind = 'mingle';

  init(): boolean {
    return true;
  }

  private pinned(c: Comp): ShapeKey | null {
    if (c.shapes?.size === 1) for (const k of c.shapes) return k;
    return null;
  }

  propagate(state: State, out: Deduction[]): boolean {
    const g = state.grid;
    const edge = state.edge;
    const compOf = state.compOf;
    const compById = state.compById;
    for (const rawComp of state.comps.values()) {
      let comp = compById[rawComp.id]!;
      // Exclude impossible small sizes encoded via notShapes even when shapes is null.
      if (comp.lo === 1 && comp.notShapes.has(KEY_O1)) {
        if (!state.narrow(comp, 2, comp.hi)) return false;
        comp = compById[comp.id]!;
      }
      if (comp.lo === 2 && comp.notShapes.has(KEY_O1) && comp.notShapes.has(KEY_I2)) {
        if (!state.narrow(comp, 3, comp.hi)) return false;
        comp = compById[comp.id]!;
      }
      if (comp.shapes === null && comp.hi <= 3) {
        const allowed = SMALL_1_TO_3.filter((k) => {
          const sz = shapeSize(k);
          return sz >= comp.lo && sz <= comp.hi && !comp.notShapes.has(k);
        });
        if (!state.restrictShapes(comp, allowed)) return false;
        comp = compById[comp.id]!;
      }
      const k = this.pinned(comp);
      if (k === null) continue;
      const cells = comp.cells;
      for (let ci = 0; ci < cells.length; ci++) {
        const c = cells[ci];
        const es = g.adjEdge[c];
        const nbs = g.adj[c];
        for (let i = 0; i < es.length; i++) {
          const e = es[i];
          const ev = edge[e];
          const oid = compOf[nbs[i]];
          if (oid === comp.id) continue;
          const nb = compById[oid]!;
          if (ev === WALL) {
            if (!state.excludeShape(nb, k)) return false;
          } else if (ev === UNKNOWN && this.pinned(nb) === k) {
            // Mingle: two touching components pinned to the same shape cannot stay separate.
            out.push({ edge: e, value: JOIN, technique: 'mingle-merge', tier: 2 });
          }
        }
      }
    }
    return true;
  }

  placementConflict(state: State, base: Comp, cells: readonly number[], inside: Int32Array, stamp: number, knownKey?: ShapeKey): boolean {
    const g = state.grid;
    let key: ShapeKey | null = knownKey ?? null;
    for (let ci = 0; ci < cells.length; ci++) {
      const c = cells[ci];
      const nbs = g.adj[c];
      for (let i = 0; i < nbs.length; i++) {
        const o = nbs[i];
        if (inside[o] === stamp) continue;
        const oc = state.comp(o);
        if (oc === base) continue;
        const k = this.pinned(oc);
        if (k === null) continue;
        key ??= regionKey(g.w, cells);
        if (k === key) return true;
      }
    }
    return false;
  }

  check(g: Grid, labels: Labels, regions: number[][]): boolean {
    const keys = regions.map((r) => regionKey(g.w, r));
    for (let e = 0; e < g.edges; e++) {
      const a = labels[g.edgeA[e]];
      const b = labels[g.edgeB[e]];
      if (a !== b && keys[a] === keys[b]) return false;
    }
    return true;
  }
}

const shapeParityCache = new Map<ShapeKey, number>();
function shapeParityDiff(k: ShapeKey): number {
  let d = shapeParityCache.get(k);
  if (d !== undefined) return d;
  let bal = 0;
  for (const [x, y] of parseKey(k)) bal += (x + y) & 1 ? -1 : 1;
  d = Math.abs(bal);
  shapeParityCache.set(k, d);
  return d;
}

const gridParityCache = new WeakMap<Grid, number>();
function boardParityDiff(g: Grid): number {
  let d = gridParityCache.get(g);
  if (d !== undefined) return d;
  let bal = 0;
  for (let c = 0; c < g.cells; c++) {
    if (!g.active[c]) continue;
    const x = c % g.w;
    const y = (c - x) / g.w;
    bal += (x + y) & 1 ? -1 : 1;
  }
  d = Math.abs(bal);
  gridParityCache.set(g, d);
  return d;
}

/**
 * Match: every region has the same shape, so every region has the same area.
 * Enforces divisor bounds (`match-divisor`), checkerboard parity quota
 * (`match-parity`), and global shape-set intersection across all components.
 */
export class MatchRule implements Rule {
  readonly kind = 'match';
  private exactSize: number | null = null;
  private cachedOwner = -1;
  private cachedVersion = -1;
  private cachedLo = 1;
  private cachedHi = 999;
  private cachedSingle: ShapeKey | null = null;

  init(): boolean {
    return true;
  }

  /** Dynamic exact region size once Match narrows all regions to a single area. */
  currentExactSize(): number | null {
    return this.exactSize;
  }

  propagate(state: State): boolean {
    const g = state.grid;
    const total = g.activeCount;
    const bDiff = boardParityDiff(g);
    let lo = 1;
    let hi = total;
    let commonShapes: Set<ShapeKey> | null = null;
    const commonNot = new Set<ShapeKey>();

    for (const comp of state.comps.values()) {
      if (comp.lo > lo) lo = comp.lo;
      if (comp.hi < hi) hi = comp.hi;
      for (const k of comp.notShapes) commonNot.add(k);
      if (comp.shapes) {
        if (commonShapes === null) {
          commonShapes = new Set(comp.shapes);
        } else {
          for (const k of [...commonShapes]) if (!comp.shapes.has(k)) commonShapes.delete(k);
          if (commonShapes.size === 0) return false;
        }
      }
    }

    // Snap [lo, hi] to divisors of `total`
    while (lo <= hi && total % lo !== 0) lo++;
    while (lo <= hi && total % hi !== 0) hi--;
    if (lo > hi) return false;

    if (commonShapes !== null) {
      for (const k of [...commonShapes]) {
        const sz = shapeSize(k);
        if (commonNot.has(k) || sz < lo || sz > hi || total % sz !== 0 || (total / sz) * shapeParityDiff(k) < bDiff) {
          commonShapes.delete(k);
        }
      }
      if (commonShapes.size === 0) return false;
      let sLo = Infinity;
      let sHi = 0;
      for (const k of commonShapes) {
        const sz = shapeSize(k);
        if (sz < sLo) sLo = sz;
        if (sz > sHi) sHi = sz;
      }
      if (sLo > lo) lo = sLo;
      if (sHi < hi) hi = sHi;
      if (lo > hi) return false;
    }

    this.exactSize = lo === hi ? lo : null;

    if (commonShapes === null && this.exactSize !== null && this.exactSize <= 5) {
      const parityRatio = total / this.exactSize;
      commonShapes = new Set(
        allPolyominoes(this.exactSize).filter(
          (k) => !commonNot.has(k) && parityRatio * shapeParityDiff(k) >= bDiff,
        ),
      );
      if (commonShapes.size === 0) return false;
    }

    for (const comp of state.comps.values()) {
      if (!state.narrow(comp, lo, hi)) return false;
      if (commonShapes !== null) {
        if (!state.restrictShapes(comp, commonShapes)) return false;
      } else if (commonNot.size > 0) {
        for (const k of commonNot) if (!state.excludeShape(comp, k)) return false;
      }
    }
    this.cachedOwner = state.ownerId;
    this.cachedVersion = state.version;
    this.cachedLo = lo;
    this.cachedHi = hi;
    if (commonShapes?.size === 1) {
      for (const k of commonShapes) this.cachedSingle = k;
    } else {
      this.cachedSingle = null;
    }
    return true;
  }

  placementConflict(state: State, _base: Comp, cells: readonly number[], _inside?: Int32Array, _stamp?: number, knownKey?: ShapeKey): boolean {
    if (state.ownerId !== this.cachedOwner || state.version !== this.cachedVersion) {
      let lo = 1;
      let hi = state.grid.activeCount;
      let single: ShapeKey | null = null;
      for (const comp of state.comps.values()) {
        if (comp.lo > lo) lo = comp.lo;
        if (comp.hi < hi) hi = comp.hi;
        if (comp.shapes?.size === 1) {
          for (const s of comp.shapes) single = s;
        }
      }
      this.cachedOwner = state.ownerId;
      this.cachedVersion = state.version;
      this.cachedLo = lo;
      this.cachedHi = hi;
      this.cachedSingle = single;
    }
    if (cells.length < this.cachedLo || cells.length > this.cachedHi) return true;
    if (this.cachedSingle !== null) {
      const key = knownKey ?? regionKey(state.grid.w, cells);
      if (key !== this.cachedSingle) return true;
    }
    return false;
  }

  check(g: Grid, _labels: Labels, regions: number[][]): boolean {
    const keys = regions.map((r) => regionKey(g.w, r));
    return keys.every((k) => k === keys[0]);
  }
}

/**
 * Mismatch: no two regions share a shape. A shape one component is pinned to
 * is excluded from every other. The original's Mismatch-only windows rest on
 * counting: once every polyomino of up to m cells is taken by a finished
 * region, a walled-off pocket of up to 2m+1 cells cannot be cut in two (one
 * piece would have at most m cells and repeat a taken shape), so it joins
 * (`mismatch-count`, tier 2).
 */
export class MismatchRule implements Rule {
  readonly kind = 'mismatch';
  /** with Boxy, the inventory of shapes is the rectangles only */
  private rectangles: boolean;
  private conflictRules: Rule[] = [];
  private cachedOwner = -1;
  private cachedVersion = -1;
  private cachedPinned = new Map<ShapeKey, number[]>();
  constructor(rectangles = false) {
    this.rectangles = rectangles;
  }

  setConflictRules(rules: Rule[]): void {
    this.conflictRules = rules.filter((r) => r.mergeConflict !== undefined && r !== this);
  }

  private hasConflict(state: State, A: Comp, B: Comp): boolean {
    if (state.mergeConflict(A, B)) return true;
    for (let i = 0; i < this.conflictRules.length; i++) {
      if (this.conflictRules[i].mergeConflict!(state, A, B)) return true;
    }
    return false;
  }

  private inventory(m: number): number {
    if (this.rectangles) {
      let count = 0;
      for (let w = 1; w * w <= m; w++) if (m % w === 0) count++;
      return count;
    }
    if (m > 8) return Infinity;
    return allPolyominoes(m).length;
  }

  init(): boolean {
    return true;
  }

  /** Pocket id per cell: cells joined through non-wall edges (components that could still become one region). */
  private pockets(state: State): { pocketOf: Int32Array; sizes: number[]; inner: number[][] } {
    const g = state.grid;
    const pocketOf = new Int32Array(g.cells).fill(-1);
    const sizes: number[] = [];
    const inner: number[][] = [];
    for (let start = 0; start < g.cells; start++) {
      if (!g.active[start] || pocketOf[start] >= 0) continue;
      const id = sizes.length;
      const cells: number[] = [start];
      const edges: number[] = [];
      pocketOf[start] = id;
      for (let i = 0; i < cells.length; i++) {
        const c = cells[i];
        const es = g.adjEdge[c];
        for (let j = 0; j < es.length; j++) {
          const e = es[j];
          if (state.edge[e] === WALL) continue;
          if (state.edge[e] === UNKNOWN && g.adj[c][j] > c) edges.push(e);
          const o = g.adj[c][j];
          if (pocketOf[o] < 0) {
            pocketOf[o] = id;
            cells.push(o);
          }
        }
      }
      sizes.push(cells.length);
      inner.push(edges);
    }
    return { pocketOf, sizes, inner };
  }

  propagate(state: State, out: Deduction[]): boolean {
    if (!this.rectangles) {
      let commonExact: number | null = null;
      let uniformExact = true;
      for (const comp of state.comps.values()) {
        if (comp.lo === comp.hi && comp.lo <= 5) {
          if (comp.shapes === null) {
            const allowed = allPolyominoes(comp.lo).filter((k) => !comp.notShapes.has(k));
            if (!state.restrictShapes(comp, allowed)) return false;
          }
          if (commonExact === null) commonExact = comp.lo;
          else if (commonExact !== comp.lo) uniformExact = false;
        } else {
          uniformExact = false;
        }
      }
      if (uniformExact && commonExact !== null && commonExact >= 2 && commonExact <= 5) {
        const bank = allPolyominoes(commonExact);
        if (state.grid.activeCount === commonExact * bank.length) {
          // mismatch-census: every shape of size commonExact must appear once.
          for (const k of bank) {
            let holder: Comp | null = null;
            let count = 0;
            for (const comp of state.comps.values()) {
              if (comp.shapes ? comp.shapes.has(k) : !comp.notShapes.has(k)) {
                holder = comp;
                count++;
                if (count > 1) break;
              }
            }
            if (count === 0) return false;
            if (count === 1 && holder && (!holder.shapes || holder.shapes.size !== 1)) {
              if (!state.restrictShapes(holder, [k])) return false;
            }
          }
        }
      }
    }

    const { pocketOf, sizes, inner } = this.pockets(state);
    // pinned components: a single allowed shape, or closed
    const pinned = new Map<number, ShapeKey>(); // comp id → shape
    const byShape = new Map<ShapeKey, number>();
    for (const comp of state.comps.values()) {
      let k: ShapeKey | null = null;
      if (comp.shapes?.size === 1) for (const s of comp.shapes) k = s;
      else if (state.isClosed(comp)) k = state.shapeOf(comp);
      if (k === null) continue;
      const otherId = byShape.get(k);
      if (otherId !== undefined) {
        const otherComp = state.compById[otherId]!;
        if (pocketOf[otherComp.cells[0]] !== pocketOf[comp.cells[0]] || this.hasConflict(state, otherComp, comp)) {
          return false;
        }
      }
      pinned.set(comp.id, k);
      byShape.set(k, comp.id);
    }

    // a pinned shape is excluded from every component that can never merge with it
    for (const [id, k] of pinned) {
      const owner = state.compById[id]!;
      const pk = pocketOf[owner.cells[0]];
      for (const comp of state.comps.values()) {
        if (comp.id === id) continue;
        if (pocketOf[comp.cells[0]] === pk && !this.hasConflict(state, owner, comp)) continue;
        if (!state.excludeShape(comp, k)) return false;
      }
    }

    // Slot reservation across mutually non-mergeable components (naked pairs of size-2 shape sets).
    const pairBuckets = new Map<string, { comp: Comp; pk: number; keys: ShapeKey[] }[]>();
    for (const comp of state.comps.values()) {
      if (!comp.shapes || comp.shapes.size !== 2) continue;
      const pk = pocketOf[comp.cells[0]];
      const keys = [...comp.shapes].sort();
      const sig = `${keys[0]}|${keys[1]}`;
      let list = pairBuckets.get(sig);
      if (!list) { list = []; pairBuckets.set(sig, list); }
      list.push({ comp, pk, keys });
    }
    for (const list of pairBuckets.values()) {
      if (list.length < 2) continue;
      const group: { comp: Comp; pk: number; keys: ShapeKey[] }[] = [];
      for (const item of list) {
        let conflictsAll = true;
        for (const m of group) {
          if (m.pk === item.pk && !this.hasConflict(state, m.comp, item.comp)) {
            conflictsAll = false;
            break;
          }
        }
        if (conflictsAll) group.push(item);
      }
      if (group.length > 2) return false;
      if (group.length === 2) {
        const c1 = group[0];
        const c2 = group[1];
        const [k1, k2] = c1.keys;
        for (const comp of state.comps.values()) {
          if (comp.id === c1.comp.id || comp.id === c2.comp.id) continue;
          const pk = pocketOf[comp.cells[0]];
          const sep1 = pk !== c1.pk || this.hasConflict(state, comp, c1.comp);
          const sep2 = pk !== c2.pk || this.hasConflict(state, comp, c2.comp);
          if (!sep1 || !sep2) continue;
          if (!state.excludeShape(comp, k1) || !state.excludeShape(comp, k2)) return false;
        }
      }
    }

    if (pinned.size === 0) return true;

    // counting: a pocket cannot be cut when every shape a piece could take is already taken elsewhere
    const pinnedPocket = new Map<number, ShapeKey[]>();
    for (const [id, k] of pinned) {
      const pk = pocketOf[state.comps.get(id)!.cells[0]];
      (pinnedPocket.get(pk) ?? pinnedPocket.set(pk, []).get(pk)!).push(k);
    }
    for (let pk = 0; pk < sizes.length; pk++) {
      if (!inner[pk].length) continue;
      const own = pinnedPocket.get(pk) ?? [];
      // a component inside pinned to a smaller shape means the pocket will be cut
      if (own.some((k) => shapeSize(k) !== sizes[pk])) continue;
      const takenShapes = new Set<ShapeKey>();
      for (const [id, k] of pinned) if (pocketOf[state.comps.get(id)!.cells[0]] !== pk) takenShapes.add(k);
      const takenBySize = new Map<number, number>();
      for (const k of takenShapes) takenBySize.set(shapeSize(k), (takenBySize.get(shapeSize(k)) ?? 0) + 1);
      let m = 0;
      while (takenBySize.get(m + 1) === this.inventory(m + 1)) m++;
      // a cut leaves one piece of at most floor(n/2) cells, all of whose shapes are taken
      if (m > 0 && Math.floor(sizes[pk] / 2) <= m) for (const e of inner[pk]) out.push({ edge: e, value: JOIN, technique: 'mismatch-count', tier: 2 });
    }
    return true;
  }

  placementConflict(state: State, base: Comp, cells: readonly number[], inside: Int32Array, stamp: number, knownKey?: ShapeKey): boolean {
    if (state.ownerId !== this.cachedOwner || state.version !== this.cachedVersion) {
      this.cachedPinned.clear();
      for (const comp of state.comps.values()) {
        if (comp.shapes?.size === 1) {
          for (const s of comp.shapes) {
            let arr = this.cachedPinned.get(s);
            if (!arr) { arr = []; this.cachedPinned.set(s, arr); }
            arr.push(comp.cells[0]);
          }
        }
      }
      this.cachedOwner = state.ownerId;
      this.cachedVersion = state.version;
    }
    if (this.cachedPinned.size === 0) return false;
    const key = knownKey ?? regionKey(state.grid.w, cells);
    const cellList = this.cachedPinned.get(key);
    if (cellList === undefined) return false;
    for (let i = 0; i < cellList.length; i++) {
      const cell0 = cellList[i];
      if (state.compOf[cell0] !== base.id && inside[cell0] !== stamp) return true;
    }
    return false;
  }

  check(g: Grid, _labels: Labels, regions: number[][]): boolean {
    const keys = regions.map((r) => regionKey(g.w, r));
    return new Set(keys).size === keys.length;
  }
}
