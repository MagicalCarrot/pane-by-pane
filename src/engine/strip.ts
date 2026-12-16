import { edgeBetween, neighbourInDirection, vertexCells } from './grid.ts';
import { JOIN, WALL, type State } from './state.ts';
import type { Engine } from './engine.ts';
import type { Deduction } from './rules/rule.ts';
import { detectTwoRegionPair } from './rules/twoRegion.ts';
import { symbolCells } from './rules/solitude.ts';
import { fenceRotations } from './rules/foreign.ts';

interface Profile {
  color: Uint8Array;
  block: Uint8Array;
  closed: number;
  counts: Uint8Array;
  joins: bigint;
  walls: bigint;
  turns: number;
}

/**
 * Sweep a cut across a board with named regions. A profile remembers which
 * fragments still touch the cut, their color, and outstanding clue counts.
 * Histories meeting at the same profile are interchangeable for the checks
 * below. Union their edge supports instead of choosing a representative
 * answer. Any omitted constraint only enlarges the set of possible marks.
 */
export function stripSupport(engine: Engine, state: State, deadline?: number, direction?: number): Deduction[] {
  if (deadline !== undefined && Date.now() >= deadline) return [];
  const {
    grid: g,
    puzzle: { clues },
  } = engine;
  if (g.cells > 200) return [];
  const rose = clues.find((c) => c.type === 'rose');
  const seeds = clues.some((c) => c.type === 'solitude')
    ? symbolCells(clues)
    : rose
      ? rose.symbols.filter((s) => s.symbol === 0).map((s) => s.cell)
      : detectTwoRegionPair(clues, g);
  const anchors = seeds ?? [];
  const anonymous = !seeds;
  if (anonymous ? Math.min(g.w, g.h) > 7 : anchors.length < 2 || anchors.length > 8) return [];
  const k = anonymous ? 8 : anchors.length;
  const active = Array.from({ length: g.cells }, (_, i) => i).filter((i) => g.active[i]);
  const masks = new Uint8Array(g.cells).fill((1 << k) - 1);
  const bits = Array.from({ length: k }, (_, i) => 1 << i);
  anchors.forEach((c, i) => (masks[c] = bits[i]));
  const x = (c: number) => c % g.w,
    y = (c: number) => Math.floor(c / g.w);
  const rect = k === 2 && g.cells === active.length;
  for (const c of active)
    for (let i = 0; i < anchors.length; i++) {
      const a = state.comp(c),
        b = state.comp(anchors[i]);
      if (a === b) masks[c] &= bits[i];
      else if (state.mergeConflict(a, b) || engine.rules.some((r) => r.mergeConflict?.(state, a, b)))
        masks[c] &= ~bits[i];
    }
  // With exactly two colors every strict inequality names the same larger side.
  const ineq = clues.filter((c) => c.type === 'inequality');
  const nums = clues.filter((c) => c.type === 'areaNumber');
  const range = clues.find((c) => c.type === 'range');
  const sizes = anchors.map((c) => state.comp(c));
  const constraints: { cells: number[]; test: (row: Uint8Array) => boolean }[] = [];
  const quotas: { bit: number; total: number; includes: (c: number) => boolean }[] = [];
  const conditional: { cell: number; total: number; includes: (c: number) => boolean }[] = [];
  if (rose)
    for (let i = 0; i < rose.symbolCount; i++) {
      const cells = rose.symbols.filter((s) => s.symbol === i).map((s) => s.cell);
      for (const a of cells)
        for (const b of cells) if (a < b) constraints.push({ cells: [a, b], test: (r) => r[a] !== r[b] });
    }
  if (ineq.length && k === 2) {
    const big = ineq.map((c) => c.edge[c.larger]);
    constraints.push({ cells: big, test: (r) => big.every((c) => r[c] === r[big[0]]) });
  }
  for (const clue of clues) {
    if (clue.type === 'watchtower') {
      const cells = vertexCells(g, clue.x, clue.y).filter((c) => c >= 0);
      constraints.push({
        cells,
        test: (r) => {
          if (
            cells.length === 4 &&
            r[cells[0]] === r[cells[3]] &&
            r[cells[1]] === r[cells[2]] &&
            r[cells[0]] !== r[cells[1]]
          )
            return false;
          let used = 0;
          for (const c of cells) used |= r[c];
          let n = 0;
          while (used) {
            used &= used - 1;
            n++;
          }
          return n === clue.count;
        },
      });
    }
    if (clue.type === 'fenceShape') {
      const ns = [0, 1, 2, 3].map((d) => neighbourInDirection(g, clue.cell, d));
      const allowed = fenceRotations(clue.sides);
      constraints.push({
        cells: [clue.cell, ...ns.filter((c) => c >= 0)],
        test: (r) => {
          let mask = 0;
          for (let i = 0; i < 4; i++) if (r[ns[i]] !== r[clue.cell]) mask |= 1 << i;
          return allowed.includes(mask);
        },
      });
    }
    if (clue.type === 'compass') {
      const a = clue.cell,
        bit = masks[a];
      const sides = [
        (c: number) => y(c) < y(a),
        (c: number) => x(c) > x(a),
        (c: number) => y(c) > y(a),
        (c: number) => x(c) < x(a),
      ];
      [clue.up, clue.right, clue.down, clue.left].forEach((total, d) => {
        if (total < 0) return;
        if (bit & (bit - 1)) conditional.push({ cell: a, total, includes: sides[d] });
        else quotas.push({ bit, total, includes: sides[d] });
      });
    }
  }
  // If a path to the owner has to spend more cells on one side of a
  // compass than it allows, this color cannot reach the square.
  for (let h = 0; h < anchors.length; h++) {
    const bit = bits[h],
      anchor = anchors[h];
    for (const q of [...quotas.filter((q) => q.bit === bit), { total: sizes[h].hi, includes: () => true }]) {
      const cost = new Int32Array(g.cells).fill(g.cells + 1);
      const queue = [anchor];
      cost[anchor] = Number(q.includes(anchor));
      for (const a of queue)
        for (let j = 0; j < g.adj[a].length; j++) {
          const b = g.adj[a][j],
            d = cost[a] + Number(q.includes(b));
          if (d >= cost[b] || !(masks[b] & bit) || state.edge[g.adjEdge[a][j]] === WALL) continue;
          cost[b] = d;
          queue.push(b);
        }
      for (const c of active) if (cost[c] > q.total) masks[c] &= ~bit;
    }
  }
  // Only two regions can touch a rectangular perimeter in at most two runs.
  // Count transitions along the frame as each perimeter edge is processed.
  direction ??=
    g.w > g.h || (g.w === g.h && quotas.length > k) ? 4 : (quotas.length || conditional.length) && g.w < g.h ? 3 : 0;
  const dx = direction & 1 ? -1 : 1,
    dy = direction & 2 ? -1 : 1;
  const order = active
    .slice()
    .sort((a, b) =>
      direction & 4 ? dx * (x(a) - x(b)) || dy * (y(a) - y(b)) : dy * (y(a) - y(b)) || dx * (x(a) - x(b)),
    );
  const pos = new Int32Array(g.cells);
  order.forEach((c, i) => (pos[c] = i));
  const last = pos.slice();
  const checks = order.map(() => [] as typeof constraints);
  for (const rule of constraints) {
    const i = Math.max(...rule.cells.map((c) => pos[c]));
    checks[i].push(rule);
    for (const c of rule.cells) last[c] = Math.max(last[c], i);
  }
  // Check fence rotations as soon as a side is seen. Waiting for the
  // fourth neighbour can leave a full row of already impossible profiles.
  for (const clue of clues)
    if (clue.type === 'fenceShape') {
      const a = clue.cell,
        ns = [0, 1, 2, 3].map((d) => neighbourInDirection(g, a, d));
      const rots = fenceRotations(clue.sides);
      const indices = [...new Set([a, ...ns.filter((b) => b >= 0)].map((b) => Math.max(pos[a], pos[b])))];
      for (const i of indices)
        checks[i].push({
          cells: [],
          test: (r) => {
            let known = 0,
              walls = 0;
            for (let d = 0; d < 4; d++)
              if (ns[d] < 0 || pos[ns[d]] <= i) {
                known |= 1 << d;
                if (r[ns[d]] !== r[a]) walls |= 1 << d;
              }
            return rots.some((m) => (m & known) === walls);
          },
        });
    }
  const keepCounts = nums.length > 0 || ineq.length > 0 || !!range;
  if (keepCounts && !anonymous)
    for (const c of [...nums.map((c) => c.cell), ...ineq.flatMap((c) => [c.edge.a, c.edge.b])]) {
      if (masks[c] & (masks[c] - 1)) last[c] = order.length;
    }
  const remain = quotas.map((q) => active.filter((c) => q.includes(c) && masks[c] & q.bit).length);
  const certain = quotas.map((q) => active.filter((c) => q.includes(c) && masks[c] === q.bit).length);
  const flags = Array.from({ length: g.edges }, (_, i) => 1n << BigInt(i));
  let layer = new Map<string, Profile>();
  layer.set('', {
    color: new Uint8Array(g.cells),
    block: new Uint8Array(g.cells),
    closed: 0,
    counts: new Uint8Array(2 * k + quotas.length + conditional.length * (k + 1)),
    joins: 0n,
    walls: 0n,
    turns: 0,
  });
  let work = 0;
  let live: number[] = [];
  for (let i = 0; i < order.length; i++) {
    const c = order[i];
    const num = nums.find((n) => n.cell === c);
    const next = new Map<string, Profile>();
    const front = order.slice(0, i + 1).filter((b) => g.adj[b].some((n) => pos[n] > i));
    const expire = order.slice(0, i + 1).filter((b) => g.adj[b].reduce((m, n) => Math.max(m, pos[n]), pos[b]) === i);
    const retain = order.slice(0, i + 1).filter((b) => last[b] > i && !front.includes(b));
    const previous = g.adj[c]
      .filter((b) => pos[b] < i)
      .map((b) => ({
        b,
        e: edgeBetween(g, b, c),
        border:
          rect &&
          ((x(b) === x(c) && (x(c) === 0 || x(c) === g.w - 1)) || (y(b) === y(c) && (y(c) === 0 || y(c) === g.h - 1))),
      }));
    const subset = quotas.map((q) => q.includes(c));
    const potential = conditional.map((q) => order.slice(i + 1).filter(q.includes).length);
    subset.forEach((v, j) => {
      if (v && masks[c] & quotas[j].bit) remain[j]--;
      if (v && masks[c] === quotas[j].bit) certain[j]--;
    });
    const future = order.slice(i + 1).reduce((m, b) => m | (masks[b] & (masks[b] - 1) ? 0 : masks[b]), 0);
    for (const row of layer.values()) {
      if (
        ++work > 650000 ||
        next.size > 40000 ||
        ((work & 511) === 0 && deadline !== undefined && Date.now() >= deadline)
      )
        return [];
      let available = masks[c] & ~row.closed;
      if (anonymous) {
        // Names of unseen regions are interchangeable. Only one fresh color
        // is needed. If no slot is available abandon this entire comparison.
        const used = live.reduce((v, b) => v | row.color[b], 0);
        const fresh = available & ~used;
        if (!fresh) return [];
        available &= used | (fresh & -fresh);
      }
      colors: for (let h = 0; h < k; h++) {
        const bit = bits[h];
        if (!(bit & available)) continue;
        const r = row.color;
        r[c] = bit;
        let { joins, walls, turns, closed } = row;
        for (const { b, e, border } of previous) {
          const same = r[b] === bit;
          if (state.edge[e] && state.edge[e] !== (same ? JOIN : WALL)) continue colors;
          if (same) joins |= flags[e];
          else {
            walls |= flags[e];
            if (border && ++turns > 2) continue colors;
          }
        }
        for (const check of checks[i]) if (!check.test(r)) continue colors;
        const counts = row.counts.slice();
        if (keepCounts) {
          const target = counts[counts.length - k + h];
          if (num && target && num.value !== target) continue;
          if (num) counts[counts.length - k + h] = num.value;
          if (
            ++counts[h] >
            Math.min(sizes[h]?.hi ?? g.cells, range?.max ?? g.cells, target || g.cells, num?.value ?? g.cells)
          )
            continue;
        }
        for (let j = 0; j < conditional.length; j++) {
          const q = conditional[j],
            base = k + quotas.length + j * (k + 1);
          if (c === q.cell) counts[base + k] = bit;
          const chosen = counts[base + k];
          if (chosen === 255) continue;
          if (q.includes(c) && (!chosen || chosen === bit)) counts[base + h]++;
          if (!chosen) continue;
          const owner = 31 - Math.clz32(chosen);
          if (counts[base + owner] > q.total || counts[base + owner] + potential[j] < q.total) continue colors;
          if (q.cell === c) for (let z = 0; z < k; z++) if (z !== owner) counts[base + z] = 0;
        }
        for (let j = 0; j < quotas.length; j++)
          if (subset[j]) {
            if (quotas[j].bit === bit) counts[k + j]++;
            if (counts[k + j] + certain[j] > quotas[j].total || counts[k + j] + remain[j] < quotas[j].total)
              continue colors;
          }
        const block = row.block.slice();
        block[c] = c + 1;
        for (const { b } of previous)
          if (r[b] === bit && block[b] !== block[c]) {
            const old = block[b];
            for (const u of front) if (block[u] === old) block[u] = block[c];
            for (const u of expire) if (block[u] === old) block[u] = block[c];
          }
        // When the last contact disappears the component can never grow
        // again. No other fragment of its color may remain or reappear.
        for (const b of expire) {
          if (front.some((u) => block[u] === block[b])) continue;
          if (
            future & r[b] ||
            front.some((u) => r[u] === r[b]) ||
            expire.some((u) => r[u] === r[b] && block[u] !== block[b])
          )
            continue colors;
          closed |= r[b];
          const owner = 31 - Math.clz32(r[b]);
          for (let j = 0; j < conditional.length; j++) {
            const base = k + quotas.length + j * (k + 1);
            if (counts[base + k] === r[b]) {
              if (counts[base + owner] !== conditional[j].total) continue colors;
              counts[base + k] = 255;
            }
            counts[base + owner] = 0;
          }
          if (anonymous && keepCounts && counts[owner]) {
            const target = counts[counts.length - k + owner];
            if ((target && counts[owner] !== target) || counts[owner] < (range?.min ?? 1)) continue colors;
            counts[owner] = counts[counts.length - k + owner] = 0;
          }
          for (let j = 0; j < quotas.length; j++)
            if (quotas[j].bit === r[b] && counts[k + j] !== quotas[j].total) continue colors;
        }
        if (anonymous) closed &= retain.reduce((v, b) => v | r[b], 0);
        if (i === order.length - 1 && keepCounts && !anonymous) {
          const count = (b: number) => counts[31 - Math.clz32(r[b])];
          for (const n of nums) if (count(n.cell) !== n.value) continue colors;
          for (const q of ineq)
            if (count(q.edge[q.larger]) <= count(q.edge[q.larger === 'a' ? 'b' : 'a'])) continue colors;
        }
        let key = String.fromCharCode(closed, turns, ...counts);
        for (const b of front) {
          const id = block[b];
          // Canonicalize by the first position on the cut, independently
          // of which earlier square originally joined these fragments.
          const rep = front.find((u) => block[u] === id)!;
          key += String.fromCharCode(r[b], rep);
        }
        for (const b of retain) key += String.fromCharCode(r[b]);
        const old = next.get(key);
        if (old) {
          old.joins |= joins;
          old.walls |= walls;
        } else next.set(key, { color: r.slice(), block, closed, counts, joins, walls, turns });
      }
    }
    if (!next.size) return [];
    layer = next;
    live = front;
  }
  let joins = 0n,
    walls = 0n;
  for (const row of layer.values()) {
    joins |= row.joins;
    walls |= row.walls;
  }
  const out: Deduction[] = [];
  for (let e = 0; e < g.edges; e++)
    if (!state.edge[e] && (joins ^ walls) & flags[e]) {
      out.push({ edge: e, value: joins & flags[e] ? JOIN : WALL, technique: 'strip-support', tier: 6 });
    }
  return out;
}
