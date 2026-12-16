import { propagate, verify, type Engine } from './engine.ts';
import { JOIN, WALL, type State } from './state.ts';
import type { Deduction } from './rules/rule.ts';
import type { BoxyRule } from './rules/boxy.ts';
import { regionOptions } from './rules/regionOptions.ts';
import { symbolCells } from './rules/solitude.ts';
import { regionKey } from './shape.ts';

interface Cover {
  used: bigint;
  joins: bigint;
  walls: bigint;
  shapes: bigint;
  pairs: number[];
}

/** A placement table, folded one required cell at a time. Histories
 * occupying the same cells and carrying the same pending shape constraints
 * admit the same continuations. Intersect, never union, their forced marks. */
export function coverSupport(engine: Engine, state: State, deadline: number): Deduction[] {
  if (Date.now() >= deadline) return [];
  const {
    grid: g,
    puzzle: { clues },
    rules,
  } = engine;
  const box = rules.find((r) => r.kind === 'boxy') as BoxyRule | undefined;
  const rose = clues.find((c) => c.type === 'rose');
  const owners = clues.some((c) => c.type === 'solitude')
    ? symbolCells(clues)
    : rose?.symbols.filter((s) => s.symbol === 0).map((s) => s.cell);
  const distinct = clues.some((c) => c.type === 'mismatch');
  const pairs = clues.filter((c) => c.type === 'gemini' || c.type === 'delta');
  const range = clues.find((c) => c.type === 'range');
  const nums = clues.filter((c) => c.type === 'areaNumber').map((c) => c.cell);
  const all = Array.from({ length: g.cells }, (_, i) => i).filter((c) => g.active[c]);
  const complete = !!owners || (range?.max ?? Infinity) <= 7;
  const twinCells = pairs.filter((c) => c.type === 'gemini').flatMap((c) => [c.edge.a, c.edge.b]);
  const anchors = owners ?? (complete ? all : twinCells.length ? twinCells : nums);
  if (!anchors.length) return [];
  const ids = new Set(anchors.map((c) => state.compOf[c]));
  const lists: number[][][] = [];
  if (box && owners) {
    const hooks = rules.filter((r) => r.placementConflict);
    for (const a of owners) {
      const list = box.ownerRectangles(state, a);
      if (!list || Date.now() >= deadline) return [];
      const inside = new Int32Array(g.cells);
      lists.push(
        list.filter((cells, i) => {
          for (const c of cells) inside[c] = i + 1;
          return !hooks.some((r) => r.placementConflict!(state, state.comp(a), cells, inside, i + 1));
        }),
      );
    }
  } else if (!regionOptions(state, rules, [], false, lists, { ids, deadline }) || lists.length !== ids.size) return [];
  const flags = Array.from({ length: Math.max(g.edges, g.cells) }, (_, i) => 1n << BigInt(i));
  const full = all.reduce((x, c) => x | flags[c], 0n);
  const needed = complete ? all : anchors;
  const columns: Cover[][] = Array.from({ length: g.cells }, () => []);
  const shapes = new Map<string, number>();
  const seen = new Set<bigint>();
  for (const list of lists)
    for (const cells of list) {
      let used = 0n;
      for (const c of cells) used |= flags[c];
      if (seen.has(used)) continue;
      if (seen.size >= 40000 || (seen.size % 256 === 0 && Date.now() >= deadline)) return [];
      seen.add(used);
      let joins = 0n,
        walls = 0n;
      for (const c of cells)
        for (let j = 0; j < g.adj[c].length; j++) {
          const e = g.adjEdge[c][j];
          if (used & flags[g.adj[c][j]]) joins |= flags[e];
          else walls |= flags[e];
        }
      let shape = 0;
      if (distinct || pairs.length) {
        const key = regionKey(g.w, cells);
        if (!shapes.has(key)) shapes.set(key, shapes.size + 1);
        shape = shapes.get(key)!;
      }
      const tile = {
        used,
        joins,
        walls,
        shapes: distinct ? 1n << BigInt(shape) : 0n,
        pairs: pairs.map((q) => (used & (flags[q.edge.a] | flags[q.edge.b]) ? shape : 0)),
      };
      for (const c of cells) columns[c].push(tile);
    }
  const first: Cover = { used: 0n, joins: 0n, walls: 0n, shapes: 0n, pairs: pairs.map(() => 0) };
  let layer = new Map<string | bigint, Cover>([[0n, first]]);
  let work = 0;
  const order = needed.slice().sort((a, b) => columns[a].length - columns[b].length);
  const signature = (r: Cover) => (distinct || pairs.length ? [r.used, r.shapes, ...r.pairs].join('/') : r.used);
  const required = order.reduce((mask, c) => mask | flags[c], 0n);
  for (let round = 0; round < order.length; round++) {
    let settled = true;
    const next = new Map<string | bigint, Cover>();
    function save(row: Cover) {
      const key = signature(row),
        prev = next.get(key);
      if (!prev) next.set(key, row);
      else {
        prev.joins &= row.joins;
        prev.walls &= row.walls;
      }
    }
    for (const row of layer.values()) {
      if (next.size > 40000 || Date.now() >= deadline) return [];
      if ((required & row.used) === required) {
        save(row);
        continue;
      }
      settled = false;
      // Advance one tile per layer. Use the cell with the fewest supports
      // to keep the table narrow, including any newly isolated corners.
      let options: Cover[] | undefined;
      for (const c of order) {
        if (row.used & flags[c]) continue;
        const viable: Cover[] = [];
        for (const t of columns[c]) {
          if (++work > 24000000) return [];
          if (row.used & t.used || row.shapes & t.shapes) continue;
          viable.push(t);
          if (options && viable.length >= options.length) break;
        }
        if (!options || viable.length < options.length) options = viable;
        if (options.length <= 1 || (!owners && options.length > 100)) break;
      }
      tiles: for (const t of options!) {
        const links = row.pairs.slice();
        for (let j = 0; j < pairs.length; j++)
          if (t.pairs[j]) {
            if (links[j] && (links[j] === t.pairs[j]) !== (pairs[j].type === 'gemini')) continue tiles;
            links[j] = links[j] ? 0 : t.pairs[j];
          }
        save({
          used: row.used | t.used,
          joins: row.joins | t.joins,
          walls: row.walls | t.walls,
          shapes: row.shapes | t.shapes,
          pairs: links,
        });
      }
    }
    if (!next.size) return [];
    layer = next;
    if (settled) break;
  }
  let joins = -1n,
    walls = -1n,
    found = false;
  for (const r of layer.values()) {
    if (complete && r.used !== full) continue;
    if (range?.min && r.used !== full && all.filter((c) => !(r.used & flags[c])).length < range.min) continue;
    if (!complete && layer.size <= 800) {
      if (Date.now() >= deadline) return [];
      const s = state.clone();
      let ok = true;
      for (let e = 0; e < g.edges; e++)
        if (!s.edge[e] && (r.joins | r.walls) & flags[e]) {
          if (!s.setEdge(e, r.joins & flags[e] ? JOIN : WALL)) {
            ok = false;
            break;
          }
        }
      if (!ok || !propagate(engine, s, { settledRef: { count: 0 } }) || (s.isComplete() && !verify(engine, s.labels())))
        continue;
      for (let e = 0; e < g.edges; e++)
        if (s.edge[e] === JOIN) r.joins |= flags[e];
        else if (s.edge[e] === WALL) r.walls |= flags[e];
    }
    joins &= r.joins;
    walls &= r.walls;
    found = true;
  }
  const out: Deduction[] = [];
  if (found)
    for (let e = 0; e < g.edges; e++)
      if (!state.edge[e] && (joins | walls) & flags[e]) {
        out.push({ edge: e, value: joins & flags[e] ? JOIN : WALL, technique: 'cover-table', tier: 6 });
      }
  return out;
}
