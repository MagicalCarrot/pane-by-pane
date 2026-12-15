import type { Grid } from '../grid.ts';
import { edgeBetween, neighbourInDirection, otherCell, vertexCells } from '../grid.ts';
import { JOIN, UNKNOWN, WALL, type State } from '../state.ts';
import type { Clue, Labels } from '../types.ts';
import type { Deduction, Rule } from './rule.ts';

/**
 * Determine whether a puzzle's clues force the solution to have at most 2 regions
 * (and return any known pair of cells that must lie in opposite regions).
 */
export function detectTwoRegionPair(clues: Clue[], grid: Grid): [number, number] | null {
  for (const c of clues) {
    if (c.type === 'rose') {
      const counts = new Map<number, number[]>();
      for (const s of c.symbols) {
        let arr = counts.get(s.symbol);
        if (!arr) { arr = []; counts.set(s.symbol, arr); }
        arr.push(s.cell);
      }
      for (const arr of counts.values()) {
        if (arr.length === 2) return [arr[0], arr[1]];
      }
    }
  }
  if (clues.some((c) => c.type === 'solitude')) {
    const syms = new Set<number>();
    for (const c of clues) {
      if (c.type === 'areaNumber' || c.type === 'polyomino' || c.type === 'palisade' || c.type === 'fenceShape' || c.type === 'compass') syms.add(c.cell);
      else if (c.type === 'rose') for (const s of c.symbols) syms.add(s.cell);
    }
    if (syms.size === 2) {
      const [a, b] = [...syms];
      return [a, b];
    }
  }
  const nums = clues.filter((c): c is Extract<Clue, { type: 'areaNumber' }> => c.type === 'areaNumber');
  if (nums.length === 2 && nums[0].value !== nums[1].value && nums[0].value + nums[1].value === grid.activeCount) {
    return [nums[0].cell, nums[1].cell];
  }
  return null;
}

export function isTwoRegionPuzzle(clues: Clue[], grid: Grid): boolean {
  if (detectTwoRegionPair(clues, grid) !== null) return true;
  let minSize = 1;
  let maxSize = grid.cells;
  for (const c of clues) {
    if (c.type === 'range') {
      if (c.min !== undefined) minSize = Math.max(minSize, c.min);
      if (c.max !== undefined) maxSize = Math.min(maxSize, c.max);
    }
  }
  if (minSize === maxSize && minSize * 2 === grid.activeCount) return true;
  return false;
}

/**
 * Trace planar boundary cycles (exterior + any internal holes) as ordered sequences
 * of active cells along each facial walk.
 */
function buildBoundaryCycles(g: Grid): number[][] {
  const { w, h, active } = g;
  const dirs: [number, number][] = [[0, -1], [1, 0], [0, 1], [-1, 0]]; // N, E, S, W
  // A boundary directed edge is (cell, dir) where cell is active and neighbour(cell, dir) is inactive/OOB.
  // Encode directed boundary half-edge as cell * 4 + dir.
  const isBoundary = (c: number, dir: number): boolean => {
    if (c < 0 || !active[c]) return false;
    const x = c % w;
    const y = (c - x) / w;
    const nx = x + dirs[dir][0];
    const ny = y + dirs[dir][1];
    if (nx < 0 || ny < 0 || nx >= w || ny >= h) return true;
    return !active[ny * w + nx];
  };

  const visited = new Uint8Array(g.cells * 4);
  const cycles: number[][] = [];

  for (let c = 0; c < g.cells; c++) {
    if (!active[c]) continue;
    for (let d = 0; d < 4; d++) {
      const startKey = c * 4 + d;
      if (visited[startKey] || !isBoundary(c, d)) continue;
      const cycle: number[] = [];
      let curC = c;
      let curD = d;
      for (;;) {
        const k = curC * 4 + curD;
        if (visited[k]) break;
        visited[k] = 1;
        if (cycle.length === 0 || cycle[cycle.length - 1] !== curC) cycle.push(curC);
        // Walk clockwise around the active region (keeping inactive face on the left/outside):
        // From boundary edge `curD` on `curC`, move to the next boundary edge along the same face.
        // Step along edge direction (curD + 1) % 4:
        const moveDir = (curD + 1) & 3;
        const x = curC % w;
        const y = (curC - x) / w;
        const nx = x + dirs[moveDir][0];
        const ny = y + dirs[moveDir][1];
        const nextStraight = nx >= 0 && ny >= 0 && nx < w && ny < h && active[ny * w + nx] ? ny * w + nx : -1;
        if (nextStraight < 0) {
          // Turn right on the same cell
          curD = moveDir;
        } else {
          // Check diagonal cell in direction (curD + moveDir)
          const dx = x + dirs[moveDir][0] + dirs[curD][0];
          const dy = y + dirs[moveDir][1] + dirs[curD][1];
          const diag = dx >= 0 && dy >= 0 && dx < w && dy < h && active[dy * w + dx] ? dy * w + dx : -1;
          if (diag >= 0) {
            // Concave corner: step diagonally into diag, facing (curD + 3) % 4
            curC = diag;
            curD = (curD + 3) & 3;
          } else {
            // Continue straight along the face
            curC = nextStraight;
          }
        }
      }
      if (cycle.length >= 4) cycles.push(cycle);
    }
  }
  return cycles;
}

/**
 * Two-Region theorems (Part I §7): when the entire board has at most two connected
 * regions, the region map is a global 2-coloring where:
 *  - any 2x2 alternating checkerboard (A B / B A) is impossible (`two-region-diagonal`, tier 2)
 *  - each boundary component has at most two contiguous color runs (`two-region-boundary`, tier 3)
 */
export class TwoRegionRule implements Rule {
  readonly kind = 'twoRegion';
  private readonly diffSeed: [number, number] | null;
  private cyclesGrid: Grid | null = null;
  private cycles: number[][] = [];
  private quads: [number, number, number, number][] = [];
  private parRoot: Int32Array = new Int32Array(0);
  private parDiff: Uint8Array = new Uint8Array(0);

  constructor(diffSeed: [number, number] | null) {
    this.diffSeed = diffSeed;
  }

  private ensurePrepared(g: Grid): void {
    if (this.cyclesGrid === g) return;
    this.cyclesGrid = g;
    this.cycles = buildBoundaryCycles(g);
    this.quads = [];
    for (let y = 0; y < g.h - 1; y++) {
      for (let x = 0; x < g.w - 1; x++) {
        const [nw, ne, sw, se] = vertexCells(g, x + 1, y + 1);
        if (nw >= 0 && ne >= 0 && sw >= 0 && se >= 0) this.quads.push([nw, ne, sw, se]);
      }
    }
    this.parRoot = new Int32Array(g.cells);
    this.parDiff = new Uint8Array(g.cells);
  }

  private find(x: number): [number, number] {
    const root = this.parRoot;
    const diff = this.parDiff;
    let cur = x;
    let parity = 0;
    while (root[cur] !== cur) {
      parity ^= diff[cur];
      cur = root[cur];
    }
    // Path compression
    let p = x;
    let acc = parity;
    while (p !== cur) {
      const nxt = root[p];
      const d = diff[p];
      root[p] = cur;
      diff[p] = acc;
      acc ^= d;
      p = nxt;
    }
    return [cur, parity];
  }

  private unite(a: number, b: number, rel: number): boolean {
    const [ra, pa] = this.find(a);
    const [rb, pb] = this.find(b);
    if (ra === rb) return (pa ^ pb) === rel;
    this.parRoot[rb] = ra;
    this.parDiff[rb] = pa ^ pb ^ rel;
    return true;
  }

  init(): boolean {
    return true;
  }

  propagate(state: State, out: Deduction[]): boolean {
    const g = state.grid;
    this.ensurePrepared(g);
    const root = this.parRoot;
    const diff = this.parDiff;
    for (let c = 0; c < g.cells; c++) {
      root[c] = c;
      diff[c] = 0;
    }
    if (this.diffSeed && !this.unite(this.diffSeed[0], this.diffSeed[1], 1)) return false;

    for (let e = 0; e < g.edges; e++) {
      const v = state.edge[e];
      if (v === UNKNOWN) continue;
      if (!this.unite(g.edgeA[e], g.edgeB[e], v === WALL ? 1 : 0)) return false;
    }

    // Also incorporate exact-size/no-merge clues? No, walls suffice + seed.
    const boundarySet = new Set<number>();
    let changed = true;
    let rounds = 0;
    while (changed && rounds < 4) {
      changed = false;
      rounds++;
      // 1) Diagonal formula (2x2 A B / B A forbidden -> tier 2)
      for (let qi = 0; qi < this.quads.length; qi++) {
        const [nw, ne, sw, se] = this.quads[qi];
        // Cyclic order: nw, ne, se, sw
        const pairs: [number, number, number, number][] = [
          [nw, ne, se, sw],
          [ne, se, sw, nw],
          [se, sw, nw, ne],
          [sw, nw, ne, se],
        ];
        for (let pi = 0; pi < 4; pi++) {
          const [a, b, c, d] = pairs[pi];
          // If b and d are same color, and a is opposite b -> c must match b
          const [rb, pb] = this.find(b);
          const [rd, pd] = this.find(d);
          if (rb !== rd || pb !== pd) continue;
          const [ra, pa] = this.find(a);
          if (ra !== rb || pa === pb) continue;
          const [rc, pc] = this.find(c);
          if (rc === rb) {
            if (pc !== pb) return false;
          } else {
            if (!this.unite(b, c, 0)) return false;
            changed = true;
          }
        }
      }
      if (changed) continue;

      // 2) Boundary formula per facial cycle (at most 2 color runs -> tier 3)
      for (let ci = 0; ci < this.cycles.length; ci++) {
        const cyc = this.cycles[ci];
        const m = cyc.length;
        if (m < 4) continue;
        const byRoot = new Map<number, { idx: number; p: number }[]>();
        for (let i = 0; i < m; i++) {
          const [r, p] = this.find(cyc[i]);
          let arr = byRoot.get(r);
          if (!arr) { arr = []; byRoot.set(r, arr); }
          arr.push({ idx: i, p });
        }
        for (const list of byRoot.values()) {
          if (list.length < 3) continue;
          const p0: number[] = [];
          const p1: number[] = [];
          for (const item of list) (item.p === 0 ? p0 : p1).push(item.idx);
          if (p0.length === 0 || p1.length === 0) continue;
          const checkInterleave = (as: number[], bs: number[]): boolean => {
            let gapsWithB = 0;
            for (let ai = 0; ai < as.length; ai++) {
              const start = as[ai];
              const end = as[(ai + 1) % as.length];
              const hasB = bs.some((b) => (start < end ? b > start && b < end : b > start || b < end));
              if (hasB) gapsWithB++;
              if (gapsWithB >= 2) return false;
            }
            if (as.length >= 2 && gapsWithB === 1) {
              for (let ai = 0; ai < as.length; ai++) {
                const start = as[ai];
                const end = as[(ai + 1) % as.length];
                const hasB = bs.some((b) => (start < end ? b > start && b < end : b > start || b < end));
                if (hasB) {
                  let k = (end + 1) % m;
                  while (k !== start) {
                    const [rk, pk] = this.find(cyc[k]);
                    const [ra, pa] = this.find(cyc[as[0]]);
                    if (rk === ra) {
                      if (pk !== pa) return false;
                    } else {
                      this.unite(cyc[as[0]], cyc[k], 0);
                      boundarySet.add(cyc[k]);
                      changed = true;
                    }
                    k = (k + 1) % m;
                  }
                  break;
                }
              }
            }
            return true;
          };
          if (!checkInterleave(p0, p1)) return false;
          if (!checkInterleave(p1, p0)) return false;
        }
      }
    }

    // Emit forced edges from the 2-region parity graph
    for (let e = 0; e < g.edges; e++) {
      if (state.edge[e] !== UNKNOWN) continue;
      const a = g.edgeA[e];
      const b = g.edgeB[e];
      const [ra, pa] = this.find(a);
      const [rb, pb] = this.find(b);
      if (ra === rb) {
        const val = pa === pb ? JOIN : WALL;
        const fromBoundary = boundarySet.has(a) || boundarySet.has(b);
        out.push({
          edge: e,
          value: val,
          technique: fromBoundary ? 'two-region-boundary' : 'two-region-diagonal',
          tier: fromBoundary ? 3 : 2,
        });
      }
    }
    return true;
  }

  check(g: Grid, labels: Labels): boolean {
    const seen = new Set<number>();
    for (let c = 0; c < g.cells; c++) {
      if (g.active[c]) seen.add(labels[c]);
      if (seen.size > 2) return false;
    }
    return true;
  }
}
