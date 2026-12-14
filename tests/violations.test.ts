import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findViolations } from '../src/web/analysis.ts';
import { PlayerState, WALL } from '../src/web/model.ts';
import { edgeBetween } from '../src/engine/grid.ts';
import { shapeFromName } from '../src/engine/shape.ts';
import type { Puzzle } from '../src/engine/types.ts';

/** Draw walls around a set of cells. */
function enclose(ps: PlayerState, cells: number[]): void {
  const set = new Set(cells);
  const g = ps.grid;
  for (const c of cells) for (let i = 0; i < g.adj[c].length; i++) if (!set.has(g.adj[c][i])) ps.setEdge(g.adjEdge[c][i], WALL);
}

test('shape bank: an enclosed region whose shape is not in the bank is a violation', () => {
  const puzzle: Puzzle = { width: 4, height: 4, clues: [{ type: 'shapeBank', shapes: [shapeFromName('I3'), shapeFromName('L3')] }] };
  const ps = new PlayerState(puzzle);
  // nothing drawn: the whole board (16 cells) is bigger than the largest bank shape → not flagged
  assert.equal(findViolations(puzzle, ps).cells.size, 0);
  // enclose a 2x2 square (O4): size 4 > bankMax 3 → not flagged (could still be split)
  enclose(ps, [0, 1, 4, 5]);
  assert.equal(findViolations(puzzle, ps).cells.size, 0);
  // enclose an I3 → fine
  const ps2 = new PlayerState(puzzle);
  enclose(ps2, [0, 1, 2]);
  assert.equal(findViolations(puzzle, ps2).cells.size, 0);
  // enclose a domino → too small, flagged
  const ps3 = new PlayerState(puzzle);
  enclose(ps3, [0, 1]);
  assert.deepEqual([...findViolations(puzzle, ps3).cells].sort(), [0, 1]);
  // bank with a 4-cell shape: an enclosed O4 when the bank has only T4 → flagged
  const puzzle2: Puzzle = { width: 4, height: 4, clues: [{ type: 'shapeBank', shapes: [shapeFromName('T4')] }] };
  const ps4 = new PlayerState(puzzle2);
  enclose(ps4, [0, 1, 4, 5]);
  assert.deepEqual([...findViolations(puzzle2, ps4).cells].sort(), [0, 1, 4, 5]);
});

test('area number and paint violations', () => {
  const puzzle: Puzzle = { width: 4, height: 2, clues: [{ type: 'areaNumber', cell: 0, value: 3 }, { type: 'areaNumber', cell: 3, value: 2 }] };
  const ps = new PlayerState(puzzle);
  enclose(ps, [0, 1]); // region of 2 containing a 3 → flagged
  assert.deepEqual([...findViolations(puzzle, ps).cells].sort(), [0, 1]);
  const ps2 = new PlayerState(puzzle);
  const id = ps2.newRegion(0);
  ps2.extend(1, id);
  ps2.extend(2, id);
  ps2.extend(3, id); // one paint region holding 3 and 2 → flagged
  assert.equal(findViolations(puzzle, ps2).cells.size, 4);
  const ps3 = new PlayerState(puzzle);
  // a wall that is merely different from the solution is not a violation
  ps3.setEdge(edgeBetween(ps3.grid, 1, 2), WALL);
  assert.equal(findViolations(puzzle, ps3).cells.size, 0);
});

test('fixed walls: the brush stops at one, drawing on it is ignored, paint across one is flagged', () => {
  const puzzle: Puzzle = { width: 3, height: 1, walls: [{ a: 0, b: 1 }], clues: [] };
  const ps = new PlayerState(puzzle);
  const e = edgeBetween(ps.grid, 0, 1);
  assert.equal(ps.fixed[e], 1);
  ps.setEdge(e, WALL);
  assert.equal(ps.edge[e], 0, 'fixed walls are not player marks');
  assert.equal(ps.areaOf(0).count, 1, 'fixed wall bounds the area');
  const id = ps.newRegion(0);
  assert.ok(!ps.extend(1, id), 'the brush cannot cross a fixed wall');
  assert.equal(ps.paint[1], 0);
  assert.equal(findViolations(puzzle, ps).edges.size, 0);
  // paint that nevertheless straddles a fixed wall (e.g. an old save) flags the wall
  ps.paint[1] = id;
  const v = findViolations(puzzle, ps);
  assert.deepEqual([...v.edges], [e]);
  assert.equal(v.cells.size, 0);
});

test('a region that grows into a same-hue neighbour is recoloured', () => {
  const puzzle: Puzzle = { width: 4, height: 1, clues: [] };
  for (let trial = 0; trial < 20; trial++) {
    const ps = new PlayerState(puzzle);
    const a = ps.newRegion(0);
    const b = ps.newRegion(3);
    ps.hue[b] = ps.hue[a]; // force a clash once they touch
    ps.extend(1, a);
    ps.extend(2, b);
    assert.notEqual(ps.hue[a], ps.hue[b]);
  }
});

test('solitude, boxy and area-marker violations', () => {
  // solitude: a walled region without a symbol, paint joining two symbols
  const sol: Puzzle = { width: 4, height: 1, clues: [{ type: 'solitude' }, { type: 'areaNumber', cell: 0, value: 2 }, { type: 'areaNumber', cell: 3, value: 2 }] };
  const ps = new PlayerState(sol);
  enclose(ps, [1]); // cell 1 alone holds no symbol
  assert.deepEqual([...findViolations(sol, ps).cells].sort(), [0, 1], 'cell 1 holds no symbol; cell 0 is walled in below its number');
  const ps2 = new PlayerState(sol);
  const id = ps2.newRegion(0);
  for (const c of [1, 2, 3]) ps2.extend(c, id); // two symbols in one paint region
  assert.equal(findViolations(sol, ps2).cells.size, 4);
  // boxy: a definite L-shaped region is flagged; non-boxy flags a definite rectangle and any walled region under three cells
  const boxy: Puzzle = { width: 3, height: 2, clues: [{ type: 'boxy' }] };
  const ps3 = new PlayerState(boxy);
  enclose(ps3, [0, 1, 3]);
  const l = ps3.newRegion(0);
  ps3.extend(1, l);
  ps3.extend(3, l);
  assert.deepEqual([...findViolations(boxy, ps3).cells].sort(), [0, 1, 3]);
  const nonBoxy: Puzzle = { width: 3, height: 2, clues: [{ type: 'nonBoxy' }] };
  const ps4 = new PlayerState(nonBoxy);
  enclose(ps4, [0, 1]);
  assert.deepEqual([...findViolations(nonBoxy, ps4).cells].sort(), [0, 1]);
  // inequality / difference between two definite regions
  const ineq: Puzzle = { width: 4, height: 1, clues: [{ type: 'inequality', edge: { a: 1, b: 2 }, larger: 'a' }, { type: 'difference', edge: { a: 2, b: 3 }, value: 1 }] };
  const ps5 = new PlayerState(ineq);
  for (const cells of [[0, 1], [2], [3]]) {
    enclose(ps5, cells);
    const r = ps5.newRegion(cells[0]);
    for (const c of cells.slice(1)) ps5.extend(c, r);
  }
  assert.equal(findViolations(ineq, ps5).cells.size, 2, 'cells 2 and 3 have equal areas but a difference of 1 is marked');
  const ineqOnly: Puzzle = { width: 4, height: 1, clues: [{ type: 'inequality', edge: { a: 1, b: 2 }, larger: 'a' }] };
  const ps6 = new PlayerState(ineqOnly);
  for (const cells of [[0], [1], [2, 3]]) {
    enclose(ps6, cells);
    const r = ps6.newRegion(cells[0]);
    for (const c of cells.slice(1)) ps6.extend(c, r);
  }
  assert.deepEqual([...findViolations(ineqOnly, ps6).cells].sort(), [1, 2, 3], 'the left side of the sign is not larger');
});

test('compass violations, solitude compass counting, multiple edge markers and intersected shape banks', () => {
  // Compass: cell 1 (row 0, col 1) wants right=1, left=0
  const comp: Puzzle = {
    width: 3,
    height: 1,
    clues: [{ type: 'compass', cell: 1, up: -1, down: -1, left: 0, right: 1 }, { type: 'solitude' }],
  };
  // Painting cell 0 into cell 1 breaks left=0 immediately
  const ps = new PlayerState(comp);
  const id = ps.newRegion(1);
  ps.extend(0, id);
  assert.deepEqual([...findViolations(comp, ps).cells].sort(), [0, 1]);
  // Enclosing [1, 2] satisfies both compass and solitude (compass counts as 1 symbol)
  const ps2 = new PlayerState(comp);
  enclose(ps2, [1, 2]);
  const r1 = ps2.newRegion(1);
  ps2.extend(2, r1);
  // Cell 0 alone has no symbol → flagged; cells [1, 2] are valid → not flagged
  assert.deepEqual([...findViolations(comp, ps2).cells].sort(), [0]);

  // Two markers on the same edge: inequality satisfied, but delta violated (same shape)
  const dual: Puzzle = {
    width: 4,
    height: 1,
    clues: [
      { type: 'difference', edge: { a: 1, b: 2 }, value: 0 },
      { type: 'delta', edge: { a: 1, b: 2 } },
    ],
  };
  const ps3 = new PlayerState(dual);
  for (const cells of [[0, 1], [2, 3]]) {
    enclose(ps3, cells);
    const r = ps3.newRegion(cells[0]);
    for (const c of cells.slice(1)) ps3.extend(c, r);
  }
  assert.deepEqual([...findViolations(dual, ps3).cells].sort(), [0, 1, 2, 3]);

  // Intersected shape banks: only I2 is in both banks
  const multiBank: Puzzle = {
    width: 3,
    height: 2,
    clues: [
      { type: 'shapeBank', shapes: [shapeFromName('I2'), shapeFromName('I3')] },
      { type: 'shapeBank', shapes: [shapeFromName('I2'), shapeFromName('L3')] },
    ],
  };
  const ps4 = new PlayerState(multiBank);
  enclose(ps4, [0, 1, 2]); // I3 is not in the intersection → definite region flagged
  const r3 = ps4.newRegion(0);
  ps4.extend(1, r3);
  ps4.extend(2, r3);
  assert.deepEqual([...findViolations(multiBank, ps4).cells].sort(), [0, 1, 2]);
});

test('shape bank: adjacent differently-painted valid regions inside a walled strip are not flagged', () => {
  // Mirrors a 1×4 walled column inside a puzzle with bank {I2, L4, O4}:
  // two stacked 2-cell dominoes painted in different colours with no wall between them are valid.
  const puzzle: Puzzle = {
    width: 3,
    height: 4,
    clues: [{ type: 'shapeBank', shapes: [shapeFromName('I2'), shapeFromName('L4'), shapeFromName('O4')] }],
  };
  const ps = new PlayerState(puzzle);
  const col = [1, 4, 7, 10];
  enclose(ps, col);
  // Before painting, 1×4 walled strip can still split into two I2 dominoes (4 >= 2 * bankMin=4) → not flagged
  assert.equal(findViolations(puzzle, ps).cells.size, 0);
  // Paint top two cells as one domino and bottom two cells as a different region (no border drawn between 4 and 7)
  const top = ps.newRegion(1);
  ps.extend(4, top);
  const bot = ps.newRegion(7);
  ps.extend(10, bot);
  assert.equal(findViolations(puzzle, ps).cells.size, 0);
  // Painting all four cells as a single I4 region IS a violation
  const psBad = new PlayerState(puzzle);
  enclose(psBad, col);
  const whole = psBad.newRegion(1);
  for (const c of [4, 7, 10]) psBad.extend(c, whole);
  assert.deepEqual([...findViolations(puzzle, psBad).cells].sort((a, b) => a - b), col);
});
