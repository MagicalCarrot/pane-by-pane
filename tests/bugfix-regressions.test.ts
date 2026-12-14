import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createEngine, initialState, propagate, verify } from '../src/engine/engine.ts';
import { edgeBetween, isHorizontalEdge, makeGrid } from '../src/engine/grid.ts';
import { allDeductions, solveLogically } from '../src/engine/logical.ts';
import { Rng } from '../src/engine/random.ts';
import { exactPartition } from '../src/engine/generator/partition.ts';
import { generate, sameLabels } from '../src/engine/generator/generate.ts';
import { shapeFromName } from '../src/engine/shape.ts';
import { solve } from '../src/engine/solver.ts';
import { JOIN, State, WALL as EWALL } from '../src/engine/state.ts';
import type { Puzzle } from '../src/engine/types.ts';
import { parsePresetPack } from '../src/presets.ts';
import { fromBetallerJSON } from '../src/importBetaller.ts';
import { findViolations, nextHint } from '../src/web/analysis.ts';
import { installAndroidBack } from '../src/web/androidBack.ts';
import { restoredPuzzleArgs, type LastPuzzle } from '../src/web/lastPuzzle.ts';
import { organizeLevels } from '../src/web/levelCatalog.ts';
import { readLevelProgress, saveLevelProgress } from '../src/web/levelProgress.ts';
import { PlayerState, WALL } from '../src/web/model.ts';
import { uniqueRuleClues } from '../src/web/ruleHelp.ts';
import { particle } from '../src/web/i18n.ts';

test('MismatchRule does not double-count two components pinned to the same shape in one pocket', () => {
  const puzzle: Puzzle = {
    width: 4,
    height: 4,
    holes: [8, 9, 12],
    walls: [
      { a: 2, b: 3 },
      { a: 0, b: 4 }, { a: 1, b: 5 }, { a: 2, b: 6 },
      { a: 3, b: 7 },
      { a: 5, b: 6 },
    ],
    clues: [
      { type: 'mismatch' },
      { type: 'polyomino', cell: 0, shape: shapeFromName('I3') },
      { type: 'polyomino', cell: 1, shape: shapeFromName('I3') },
      { type: 'areaNumber', cell: 3, value: 1 },
      { type: 'polyomino', cell: 4, shape: shapeFromName('I2') },
      { type: 'areaNumber', cell: 13, value: 3 },
      { type: 'areaNumber', cell: 7, value: 4 },
    ],
  };
  const eng = createEngine(puzzle);
  // Pocket A {0,1,2}=I3, B {3}=O1, C {4,5}=I2, D split into {6,7,10,11}=O4 and {13,14,15}=I3? No, {10,13,14}=L3 & {6,7,11,15}=L4
  const sol = Int32Array.from([
    0, 0, 0, 1,
    2, 2, 3, 3,
    -1, -1, 4, 3,
    -1, 4, 4, 3,
  ]);
  assert.equal(verify(eng, sol), true);
  assert.ok(solve(eng, { limit: 2 }).solutions.length >= 1, 'complete solver must find valid solution');
  assert.equal(solveLogically(eng).broken, false, 'logical solver must not declare valid puzzle broken');
});

test('CoreRule catches contradiction on closed component with pre-pinned wrong shape', () => {
  const puzzle: Puzzle = {
    width: 3,
    height: 2,
    clues: [{ type: 'polyomino', cell: 0, shape: shapeFromName('L3') }],
  };
  const eng = createEngine(puzzle);
  const st = initialState(eng)!;
  assert.ok(st);
  // Join 3 collinear cells (0,1,2) into I3 on a Polyomino(L3) clue
  assert.equal(st.setEdge(edgeBetween(eng.grid, 0, 1), JOIN), true);
  assert.equal(st.setEdge(edgeBetween(eng.grid, 1, 2), JOIN), true);
  assert.equal(propagate(eng, st), false, 'closing I3 on an L3 polyomino must be rejected');
});

test('allDeductions shares narrowed facts across rules, prefers lower tiers, and handles complete states', () => {
  const puzzle: Puzzle = {
    width: 2,
    height: 2,
    clues: [
      { type: 'areaNumber', cell: 0, value: 2 },
      { type: 'inequality', edge: { a: 0, b: 1 }, larger: 'a' },
    ],
  };
  const eng = createEngine(puzzle);
  const st = initialState(eng, { propagate: false })!;
  const ds = allDeductions(eng, st)!;
  assert.ok(ds && ds.length > 0);
  const e13 = edgeBetween(eng.grid, 1, 3);
  const d13 = ds.find((d) => d.edge === e13);
  assert.ok(d13, 'CoreRule must see hi=1 narrowed by InequalityRule');
  assert.equal(d13.value, EWALL);
  assert.equal(d13.tier, 1);

  // Calling allDeductions on a complete state returns [] instead of throwing
  const full = initialState(eng)!;
  assert.equal(full.isComplete(), true);
  assert.deepEqual(allDeductions(eng, full), []);
});

test('CoreRule cached placements respect subsequent lo/hi narrowing and prefer lower-tier edge deductions', () => {
  // Cached comp.plc filtering on lo/hi narrowing (3x2 grid allows L3 + L3)
  const p1: Puzzle = {
    width: 3,
    height: 2,
    clues: [{ type: 'shapeBank', shapes: [shapeFromName('I2'), shapeFromName('L3')] }],
  };
  const eng1 = createEngine(p1);
  const st1 = initialState(eng1)!;
  assert.ok(st1.comp(0).plc && st1.comp(0).plc!.length > 0);
  assert.equal(st1.setEdge(edgeBetween(eng1.grid, 0, 1), JOIN), true);
  assert.equal(st1.setEdge(edgeBetween(eng1.grid, 1, 2), EWALL), true);
  assert.equal(st1.narrow(st1.comp(0), 3, 3), true);
  assert.equal(propagate(eng1, st1), true);
  assert.deepEqual([...st1.comp(0).shapes!], [shapeFromName('L3')]);

  // Lower-tier preference on same edge
  const p2: Puzzle = {
    width: 2,
    height: 2,
    clues: [
      { type: 'polyomino', cell: 0, shape: shapeFromName('I2') },
      { type: 'areaNumber', cell: 1, value: 1 },
    ],
  };
  const eng2 = createEngine(p2);
  const st2 = initialState(eng2, { propagate: false })!;
  const ds2 = allDeductions(eng2, st2)!;
  const e01 = edgeBetween(eng2.grid, 0, 1);
  const d01 = ds2.find((d) => d.edge === e01);
  assert.ok(d01);
  assert.equal(d01.tier, 1);
  assert.equal(d01.technique, 'size-full');
});

test('verify handles non-canonical labels, exactPartition is seed-reproducible, and edge-case grids avoid NaN', () => {
  const puzzle: Puzzle = {
    width: 2,
    height: 2,
    clues: [
      { type: 'areaNumber', cell: 0, value: 1 },
      { type: 'areaNumber', cell: 1, value: 3 },
    ],
  };
  const eng = createEngine(puzzle);
  assert.equal(verify(eng, Int32Array.from([0, 1, 1, 1])), true);
  assert.equal(verify(eng, Int32Array.from([1, 0, 0, 0])), true);
  assert.equal(verify(eng, Int32Array.from([9, 4, 4, 4])), true);
  assert.equal(verify(eng, Int32Array.from([1, 1, 1, 0])), false);

  // exactPartition must not mutate cached allPolyominoes
  const g43 = makeGrid(4, 3);
  const a = exactPartition(g43, 4, new Rng(42));
  const b = exactPartition(g43, 4, new Rng(42));
  assert.ok(a && b);
  assert.deepEqual(Array.from(a), Array.from(b));

  // 1x3 grid: vertical edges are NOT horizontal edges
  const g13 = makeGrid(1, 3);
  assert.equal(isHorizontalEdge(g13, 0), false);
  assert.equal(isHorizontalEdge(g13, 1), false);

  // 1x1 grid (0 edges) and all-hole grid (0 active cells) produce finite progress & difficulty
  const r1 = solveLogically({ width: 1, height: 1, clues: [] });
  assert.equal(Number.isNaN(r1.progress), false);
  assert.equal(Number.isNaN(r1.difficulty), false);
  const r0 = solveLogically({ width: 1, height: 1, holes: [0], clues: [] });
  assert.equal(Number.isNaN(r0.difficulty), false);
});

test('findViolations detects paint-only palisade, fenceShape, bricky, and loopy violations', () => {
  // Paint-only palisade violation: cell 0 wants E=0 (join right), but cells 0 and 1 have different paint IDs
  const pal: Puzzle = { width: 2, height: 1, clues: [{ type: 'palisade', cell: 0, sides: 13 }] };
  const psPal = new PlayerState(pal);
  psPal.newRegion(0);
  psPal.newRegion(1);
  assert.deepEqual([...findViolations(pal, psPal).cells], [0]);

  // Paint-only fenceShape violation: cell 0 wants 2 walls (corner = 9 -> 2 borders, 2 joins), painted as isolated 1-cell region (4 borders)
  const fence: Puzzle = { width: 2, height: 2, clues: [{ type: 'fenceShape', cell: 0, sides: 9 }] };
  const psFence = new PlayerState(fence);
  for (let c = 0; c < 4; c++) psFence.newRegion(c);
  assert.ok(findViolations(fence, psFence).cells.has(0));

  // Paint-only bricky violation: 4 separate painted regions meeting at center vertex
  const bricky: Puzzle = { width: 2, height: 2, clues: [{ type: 'bricky' }] };
  const psBricky = new PlayerState(bricky);
  for (let c = 0; c < 4; c++) psBricky.newRegion(c);
  assert.equal(findViolations(bricky, psBricky).cells.size, 4);

  // Loopy: 3 walls + 1 painted join at interior vertex -> odd count (3) with all 4 edges decided
  const loopy: Puzzle = { width: 2, height: 2, clues: [{ type: 'loopy' }] };
  const psLoopy = new PlayerState(loopy);
  const g = psLoopy.grid;
  psLoopy.setEdge(edgeBetween(g, 0, 1), WALL);
  psLoopy.setEdge(edgeBetween(g, 0, 2), WALL);
  psLoopy.setEdge(edgeBetween(g, 1, 3), WALL);
  const reg = psLoopy.newRegion(2);
  psLoopy.extend(3, reg);
  assert.equal(findViolations(loopy, psLoopy).cells.size, 4);
});

test('nextHint hints unmarked init edges (rose/palisade) and marker edges are auto-fixed in PlayerState', () => {
  // Border-marker clues (gemini/delta/inequality/difference) are immediately fixed borders in PlayerState
  const gemPuzzle: Puzzle = { width: 2, height: 1, clues: [{ type: 'gemini', edge: { a: 0, b: 1 } }] };
  const psGem = new PlayerState(gemPuzzle);
  assert.equal(psGem.fixed[0], 1);

  // Unmarked init edge (rose same-symbol wall) is hinted instead of returning null
  const puzzle: Puzzle = {
    width: 2,
    height: 1,
    clues: [{ type: 'rose', symbolCount: 1, symbols: [{ cell: 0, symbol: 0 }, { cell: 1, symbol: 0 }] }],
  };
  const eng = createEngine(puzzle);
  const ps = new PlayerState(puzzle);
  const sol = Int32Array.from([0, 1]);
  const h = nextHint(eng, ps, sol);
  assert.ok(h && h.kind === 'step');
  assert.equal(h.value, 'wall');
  assert.equal(h.technique, 'same-symbol');
  // Once marked, puzzle is complete and nextHint returns null
  ps.setEdge(h.edge, WALL);
  assert.equal(nextHint(eng, ps, sol), null);
});

test('parsePresetPack canonicalizes solutions, normalizes fallbackName, and validates clue payloads', () => {
  const baseLevel = {
    id: 'lvl-1',
    title: 'Test',
    puzzle: { width: 2, height: 2, clues: [{ type: 'areaNumber', cell: 0, value: 3 }] },
    solution: [1, 1, 1, 0], // non-canonical valid solution
  };
  // Empty fallbackName must still produce a valid pack that round-trips cleanly
  const pack = parsePresetPack([baseLevel], '');
  assert.equal(pack.name.length > 0, true);
  assert.deepEqual(pack.levels[0].solution, [0, 0, 0, 1]);
  assert.doesNotThrow(() => parsePresetPack(pack));

  // Swapped INVALID solution [1, 0, 0, 0] must be rejected
  assert.throws(() => parsePresetPack([{ ...baseLevel, solution: [1, 0, 0, 0] }]));

  // Malformed clues and non-number stars must be rejected
  assert.throws(() => parsePresetPack([{
    ...baseLevel,
    puzzle: { width: 2, height: 2, clues: [{ type: 'rose', symbolCount: 0, symbols: [] }] },
    solution: [0, 0, 0, 0],
  }]));
  assert.throws(() => parsePresetPack([{
    ...baseLevel,
    puzzle: { width: 2, height: 2, clues: [{ type: 'shapeBank', shapes: ['bogus'] }] },
    solution: [0, 0, 0, 0],
  }]));
  assert.throws(() => parsePresetPack([{ ...baseLevel, stars: true as unknown as number }]));
});

test('fromBetallerJSON keeps constraint:null walls, rejects clues on blocked cells, and canonicalizes solution', () => {
  const mkCells = (extra: Record<string, unknown> = {}) => [
    { row: 0, col: 0, blocked: false, ...extra },
    { row: 0, col: 1, blocked: false },
    { row: 1, col: 0, blocked: false },
    { row: 1, col: 1, blocked: false },
  ];
  // constraint: null on is_boundary: true must be preserved as a fixed wall, and out-of-order regions canonicalized
  const level = fromBetallerJSON(
    {
      grid: { width: 2, height: 2 },
      rules: [{ type: 'area' }],
      cells: mkCells({ number: 2 }),
      edges: [
        { r1: 0, c1: 0, r2: 1, c2: 0, is_boundary: true, constraint: null },
        { r1: 0, c1: 1, r2: 1, c2: 1, is_boundary: true, constraint: null },
      ],
    },
    {
      grid: { width: 2, height: 2 },
      regions: [[[1, 0], [1, 1]], [[0, 0], [0, 1]]], // row 1 listed before row 0
    },
    'Zone1/1-single/0001',
  );
  assert.equal(level.puzzle.walls?.length, 2);
  assert.deepEqual(level.solution, [0, 0, 1, 1]);
  assert.doesNotThrow(() => parsePresetPack([level]));

  // Clue on a blocked cell must throw instead of being silently dropped
  assert.throws(() => fromBetallerJSON(
    {
      grid: { width: 2, height: 2 },
      rules: [{ type: 'area' }],
      cells: [
        { row: 0, col: 0, blocked: true, number: 2 },
        { row: 0, col: 1, blocked: false },
        { row: 1, col: 0, blocked: false },
        { row: 1, col: 1, blocked: false },
      ],
      edges: [],
    },
    { grid: { width: 2, height: 2 }, regions: [[[0, 1], [1, 0], [1, 1]]] },
    'blocked-clue',
  ), /blocked cell/i);
});

test('installAndroidBack handles synchronous non-Promise native Plugins.App without throwing', () => {
  let cb: (() => void) | undefined;
  let minimized = 0;
  const ok = installAndroidBack(() => false, {
    isNativePlatform: () => true,
    getPlatform: () => 'android',
    Plugins: {
      App: {
        // Synchronous handle (not a Promise), as injected by Capacitor native-bridge.js
        addListener: (_ev, fn) => { cb = fn; return { remove: () => {} }; },
        minimizeApp: () => { minimized++; },
      },
    },
  });
  assert.equal(ok, true);
  assert.ok(cb);
  cb!();
  assert.equal(minimized, 1);
});

test('restoredPuzzleArgs rejects corrupted payloads, levelProgress tolerates null storage, uniqueRuleClues intersects, levelCatalog trims IDs, discardLastChange leaves no redo', () => {
  // String solution must be rejected (even though Int32Array.from("1234") wouldn't throw)
  assert.throws(() => restoredPuzzleArgs({
    puzzle: { width: 2, height: 2, clues: [] },
    solution: '0011' as unknown as number[],
    stars: 1,
    difficulty: 1,
    hash: '',
  }));
  const valid: LastPuzzle = {
    puzzle: { width: 2, height: 2, clues: [] },
    solution: [0, 0, 1, 1],
    stars: 2,
    difficulty: 3,
    hash: '',
  };
  assert.equal(restoredPuzzleArgs(valid)[1].length, 4);

  // Null storage safety
  assert.equal(readLevelProgress(null).completed.size, 0);
  assert.equal(saveLevelProgress(null, readLevelProgress(null)), false);

  // uniqueRuleClues intersects multiple range and shapeBank clues
  const merged = uniqueRuleClues([
    { type: 'range', min: 2 },
    { type: 'range', max: 5 },
    { type: 'shapeBank', shapes: [shapeFromName('I2'), shapeFromName('I3')] },
    { type: 'shapeBank', shapes: [shapeFromName('I2'), shapeFromName('L3')] },
  ]);
  assert.deepEqual(merged[0], { type: 'range', min: 2, max: 5 });
  assert.deepEqual(merged[1], { type: 'shapeBank', shapes: [shapeFromName('I2')] });

  // levelCatalog trims spaced leaf IDs when sorting
  const zones = organizeLevels([
    { key: 'betaller:a', label: 'a', packName: 'p', level: { id: 'Zone1 / 1-single / 0008', title: '8', puzzle: { width: 2, height: 2, clues: [] }, solution: [0, 0, 1, 1], stars: 1, difficulty: 1 } },
    { key: 'betaller:b', label: 'b', packName: 'p', level: { id: 'Zone1/1-single/0002', title: '2', puzzle: { width: 2, height: 2, clues: [] }, solution: [0, 0, 1, 1], stars: 1, difficulty: 1 } },
  ]);
  assert.deepEqual(zones[0].chapters[0].levels.map((l) => l.key), ['betaller:b', 'betaller:a']);

  // discardLastChange reverts without pushing a phantom redo entry
  const ps = new PlayerState({ width: 2, height: 1, clues: [] });
  ps.beginChange();
  ps.newRegion(0);
  const revAfterPaint = ps.revision;
  ps.beginChange();
  ps.erasePaint(0);
  assert.equal(ps.discardLastChange(), true);
  assert.ok(ps.paint[0] > 0);
  assert.equal(ps.canRedo, false);
  assert.ok(ps.revision > revAfterPaint);

  // Korean particle check
  assert.equal(particle('4', '이어야', '여야'), '여야');
  assert.equal(particle('3', '이어야', '여야'), '이어야');
  assert.equal(particle('필요한 넓이', '이', '가'), '가');
});

test('generator optimizations preserve solver parity, CoW State isolation, and non-unique witness detection', () => {
  // 1. State.clone() copy-on-write isolation
  const g = makeGrid(3, 3);
  const s1 = new State(g);
  assert.equal(s1.narrow(s1.comp(0), 2, 5), true);
  const s2 = s1.clone();
  assert.equal(s2.narrow(s2.comp(0), 3, 4), true);
  assert.equal(s2.restrictShapes(s2.comp(0), [shapeFromName('I3'), shapeFromName('L3')]), true);
  assert.equal(s2.setEdge(edgeBetween(g, 0, 1), JOIN), true);
  assert.equal(s1.comp(0).lo, 2);
  assert.equal(s1.comp(0).hi, 5);
  assert.equal(s1.comp(0).shapes, null);
  assert.equal(s1.comp(0).cells.length, 1);
  assert.equal(s2.comp(0).lo, 3);
  assert.equal(s2.comp(0).hi, 3);
  assert.equal(s2.comp(0).cells.length, 2);

  // 2. knownSolution one-sided solveLogically produces exact parity on generated puzzles
  const configs = [
    { width: 6, height: 6, rules: ['areaNumber', 'delta'] as const, seed: 42 },
    { width: 6, height: 6, rules: ['boxy', 'rose'] as const, roseSymbols: 2, seed: 43 },
    { width: 6, height: 6, rules: ['polyomino', 'range', 'nonBoxy'] as const, seed: 44 },
  ];
  for (const cfg of configs) {
    const gen = generate({ ...cfg, rules: [...cfg.rules], stars: [2, 6], mask: 'symmetric', walls: true, attempts: 25 });
    assert.ok(gen, `failed to generate ${cfg.rules.join('+')}`);
    const rPlain = solveLogically(createEngine(gen.puzzle));
    const rGuided = solveLogically(createEngine(gen.puzzle), { knownSolution: gen.solution });
    assert.equal(rGuided.solved, rPlain.solved);
    assert.equal(rGuided.stars, rPlain.stars);
    assert.equal(rGuided.difficulty, rPlain.difficulty);
    assert.equal(rGuided.maxTier, rPlain.maxTier);
    assert.equal(rGuided.deductions, rPlain.deductions);
    assert.ok(rGuided.labels && rPlain.labels && sameLabels(rGuided.labels, rPlain.labels));
  }

  // 3. Non-unique puzzle with knownSolution returns a verified distinct altSolution
  const ambig: Puzzle = { width: 2, height: 2, clues: [{ type: 'range', min: 2, max: 2 }] };
  const solA = Int32Array.from([0, 0, 1, 1]);
  const resAmbig = solveLogically(createEngine(ambig), { knownSolution: solA });
  assert.equal(resAmbig.solved, false);
  assert.ok(resAmbig.altSolution, 'expected non-unique probe to return altSolution');
  assert.equal(verify(createEngine(ambig), resAmbig.altSolution!), true);
  assert.equal(sameLabels(resAmbig.altSolution!, solA), false);

  // 4. loopy + shapeBank does not punch unused bank holes
  const loopyBank = generate({ width: 6, height: 5, rules: ['loopy', 'shapeBank', 'difference'], seed: 806, stars: [1, 5], mask: 'symmetric', walls: true, attempts: 30 });
  assert.ok(loopyBank, 'expected loopy+shapeBank+difference to generate');
});
