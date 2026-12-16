// node scripts/benchmark-solver.ts [match|mismatch|difference] [--direct-only] [--json=results.json]
// --fixed-fences creates a separate synthetic Palisade sample. Never mix it
// into the official benchmark: a fixed orientation supplies extra information.
import { readFileSync, writeFileSync } from 'node:fs';
import { makeGrid, neighbourInDirection } from '../src/engine/grid.ts';
import { createEngine, verify } from '../src/engine/engine.ts';
import { solveLogically } from '../src/engine/logical.ts';
import type { Puzzle } from '../src/engine/types.ts';

const args = process.argv.slice(2);
const filter = args.find(x => !x.startsWith('--'));
const json = args.find(x => x.startsWith('--json='))?.slice(7);
if (json && !json.endsWith('.json')) throw new Error('Choose a .json output file');
const levels: { id: string; puzzle: Puzzle; stars: number; solution: number[] }[] =
  JSON.parse(readFileSync('public/presets/betaller.json', 'utf8')).levels;
const rows = [];
const fixed = args.includes('--fixed-fences');
for (const { id, puzzle: source, stars, solution } of levels) {
  let puzzle = source;
  if (fixed) {
    if (!source.clues.some(c => c.type === 'fenceShape')) continue;
    const grid = makeGrid(source.width, source.height, source.holes);
    puzzle = {
      ...source, clues: source.clues.map(c => {
        if (c.type !== 'fenceShape') return c;
        let sides = 0;
        for (let d = 0; d < 4; d++) {
          const other = neighbourInDirection(grid, c.cell, d);
          if (other < 0 || solution[c.cell] !== solution[other]) sides |= 1 << d;
        }
        return { type: 'palisade', cell: c.cell, sides };
      })
    };
    if (!verify(createEngine(puzzle), Int32Array.from(solution))) throw Error('Invalid converted puzzle ' + id);
  }
  const rules = [...new Set(puzzle.clues.map(c => c.type as string))];
  if (filter && !rules.includes(filter)) continue;
  for (const direct of [true, false]) {
    if (!direct && args.includes('--direct-only')) continue;
    const start = performance.now();
    const deadlineMs = Date.now() + 2500;
    const r = solveLogically(puzzle, { deadlineMs, allowLookahead: !direct, allowBifurcation: !direct });
    const ms = performance.now() - start;
    const timeout = !r.solved && !r.broken && Date.now() >= deadlineMs;
    const eng = createEngine(puzzle);
    const g = eng.grid;
    // Compare partitions independently of region numbering. Never supply the answer to the solver.
    let wrong = r.solved && (!r.labels || !verify(eng, r.labels));
    if (r.labels) for (let e = 0; e < g.edges; e++) {
      const a = g.edgeA[e], b = g.edgeB[e];
      if ((solution[a] === solution[b]) !== (r.labels[a] === r.labels[b])) wrong = true;
    }
    rows.push({
      id, rules, direct, ms, solved: r.solved, broken: r.broken, wrong, timeout, fixed,
      error: Math.abs(stars - r.stars), stars: r.stars, expected: stars, score: r.difficulty, ratingVersion: 2, techniques: r.techniques
    });
  }
}
if (!rows.length) throw new Error('No matching puzzles');
if (json) writeFileSync(json, JSON.stringify(rows), { flag: 'wx' });
const groups = fixed ? ['palisade'] : filter ? [filter] : ['all', ...new Set(rows.flatMap(row => row.rules))];
for (const rule of groups) {
  const group = rows.filter(x => rule === 'all' || x.rules.includes(rule));
  for (const direct of [true, false]) {
    const set = group.filter(x => x.direct === direct);
    if (!set.length) continue;
    console.log(JSON.stringify({
      rule, direct, fixed, n: set.length, solved: set.filter(x => x.solved).length,
      broken: set.filter(x => x.broken).length, wrong: set.filter(x => x.wrong).length,
      timeout: set.filter(x => x.timeout).length,
      ...fixed ? {} : {
        exact: set.filter(x => !x.error).length,
        within: set.filter(x => x.error <= 1).length, mae: +(set.reduce((s, x) => s + x.error, 0) / set.length).toFixed(3)
      },
      avgMs: +(set.reduce((s, x) => s + x.ms, 0) / set.length).toFixed(2)
    }));
  }
}
if (rows.some(x => x.broken || x.wrong)) {
  console.error(rows.filter(x => x.broken || x.wrong).map(x => x.id));
  process.exitCode = 1;
}
