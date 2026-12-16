import { regionKey } from '../shape.ts';
import { JOIN, WALL, type State } from '../state.ts';
import type { CompassRule } from './foreign.ts';
import type { Rule } from './rule.ts';

/** Try connected templates at a cramped anchor. Every remaining cell
 * needs a disjoint congruent copy. A work cap cancels the whole pass. */
export function matchTemplates(s: State, rules: Rule[]): boolean {
  const g = s.grid;
  if (g.activeCount > 96 || g.cells > 200) return true;
  const components = [...s.comps.values()];
  const anchor = components.sort((a, b) => s.openEdges(a).length - s.openEdges(b).length || b.cells.length - a.cells.length)[0];
  if (!anchor || anchor.shapes || anchor.lo !== anchor.hi || anchor.hi > 18 || anchor.hi < 7 || g.activeCount < 3 * anchor.hi) return true;
  const n = anchor.hi;
  const marked = new Int32Array(g.cells);
  const queued = new Uint8Array(g.cells);
  const frontier: number[] = [], cells: number[] = [];
  const keys = new Set<string>();
  const hooks = rules.filter(r => r.placementConflict);
  const compass = rules.find(r => r.kind === 'compass') as CompassRule | undefined;
  const copy = new Int32Array(g.cells);
  let copyStamp = 0;
  const order = Array.from({ length: g.cells }, (_, i) => i).filter(c => g.active[c]).sort((a, b) => g.adj[a].length - g.adj[b].length);
  const seen = new Int32Array(g.cells);
  const todo: number[] = [];
  let stamp = 0, budget = g.activeCount <= 54 ? 1500000 : 180000;
  let translations = 3000000;
  function test() {
    for (const r of hooks) if (r.placementConflict!(s, anchor, cells, marked, 1)) return;
    // Every disconnected remainder must contain a whole number of copies.
    stamp++;
    for (const a of order) {
      if (marked[a] || seen[a] === stamp) continue;
      todo.length = 0; todo.push(a); seen[a] = stamp;
      for (let i = 0; i < todo.length; i++) {
        const b = todo[i];
        for (let j = 0; j < g.adj[b].length; j++) {
          const c = g.adj[b][j];
          if (!marked[c] && seen[c] !== stamp && s.edge[g.adjEdge[b][j]] !== WALL) {
            todo.push(c); seen[c] = stamp;
          }
        }
      }
      if (todo.length % n) return;
    }
    // Match a low-degree square first to reject most orientations quickly.
    const template = cells.slice().sort((a, b) => g.adj[a].length - g.adj[b].length);
    stamp++;
    const image: number[] = [];
    targetLoop: for (const target of order) {
      if (marked[target] || seen[target] === stamp) continue;
      for (let o = 0; o < 8; o++) {
        origin: for (const source of template) {
          if (--translations < 0) { budget = -1; return; }
          image.length = 0;
          const dx = target % g.w, dy = Math.floor(target / g.w);
          for (const c of template) {
            const u = c % g.w - source % g.w, v = Math.floor(c / g.w) - Math.floor(source / g.w);
            const x = dx + (o & 1 ? -1 : 1) * (o & 4 ? v : u), y = dy + (o & 2 ? -1 : 1) * (o & 4 ? u : v);
            const b = x + y * g.w;
            if (x < 0 || x >= g.w || y < 0 || y >= g.h || !g.active[b] || marked[b]) continue origin;
            image.push(b);
          }
          // A translated copy must preserve whole blocks and all cell clues.
          copyStamp++;
          for (const b of image) copy[b] = copyStamp;
          for (const b of image) for (let j = 0; j < g.adj[b].length; j++) {
            const value = s.edge[g.adjEdge[b][j]];
            if (value && (value === JOIN) !== (copy[g.adj[b][j]] === copyStamp)) continue origin;
          }
          for (const r of hooks) if (r.placementConflict!(s, s.comp(target), image, copy, copyStamp)) continue origin;
          for (const b of image) seen[b] = stamp;
          continue targetLoop;
        }
      }
      return;
    }
    keys.add(regionKey(g.w, cells));
  }
  function visit(id: number, index: number) {
    if (--budget < 0 || keys.size > 60) return;
    const comp = s.compById[id]!;
    if (cells.length + comp.cells.length > n) return;
    for (const c of comp.cells) for (let j = 0; j < g.adj[c].length; j++) {
      if (marked[g.adj[c][j]] && s.edge[g.adjEdge[c][j]] === WALL) return;
    }
    const len = frontier.length;
    for (const c of comp.cells) {
      marked[c] = 1; cells.push(c);
      for (let j = 0; j < g.adj[c].length; j++) {
        const other = s.compOf[g.adj[c][j]];
        if (s.edge[g.adjEdge[c][j]] || queued[other]) continue;
        queued[other] = 1; frontier.push(other);
      }
    }
    if (cells.length === n) test();
    else if (!compass?.overQuota(cells, g.w)) {
      for (let i = index; i < frontier.length && budget >= 0 && keys.size <= 60; i++) visit(frontier[i], i + 1);
    }
    while (frontier.length > len) queued[frontier.pop()!] = 0;
    cells.length -= comp.cells.length;
    for (const c of comp.cells) marked[c] = 0;
  }
  queued[anchor.id] = 1;
  visit(anchor.id, 0);
  if (budget < 0 || keys.size > 60) return true;
  return s.restrictShapes(anchor, keys);
}
