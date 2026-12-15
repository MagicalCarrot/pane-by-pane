import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createEngine, verify } from '../src/engine/engine.ts';
import { TECHNIQUE_LABELS } from '../src/engine/logical.ts';
import { JOIN as ENGINE_JOIN, UNKNOWN, WALL as ENGINE_WALL } from '../src/engine/state.ts';
import { RULE_KINDS, type Puzzle, type RuleKind } from '../src/engine/types.ts';
import {
  buildWalkthrough,
  explainWalkthroughStep,
  TECHNIQUE_TO_LESSON,
} from '../src/engine/walkthrough.ts';
import { HUES, NONE as PLAYER_NONE, WALL as PLAYER_WALL } from '../src/web/model.ts';
import { allLessons } from '../src/web/tipGallery.ts';
import { playerStateFromEdges } from '../src/web/walkthroughUi.ts';
import { parsePresetPack, type PresetLevel } from '../src/presets.ts';

function arraysEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

test('TECHNIQUE_TO_LESSON covers all techniques and targets valid guide lessons', () => {
  const validLessons = new Set(allLessons('en').map((l) => l.id));
  const expectedKeys = [...Object.keys(TECHNIQUE_LABELS), 'complete-search'];

  for (const tech of expectedKeys) {
    const target = TECHNIQUE_TO_LESSON[tech];
    assert.ok(target, `Missing TECHNIQUE_TO_LESSON entry for "${tech}"`);
    assert.ok(validLessons.has(target as never), `Unknown lesson id "${target}" for "${tech}"`);
  }

  for (const [tech, lesson] of Object.entries(TECHNIQUE_TO_LESSON)) {
    assert.ok(validLessons.has(lesson as never), `Invalid mapped lesson "${lesson}" on "${tech}"`);
  }
});

test('buildWalkthrough produces sound, complete, explained step-by-step traces on diverse official puzzles', () => {
  const raw = fs.readFileSync(path.resolve('public/presets/betaller.json'), 'utf8');
  const pack = parsePresetPack(JSON.parse(raw), 'betaller', { verifySolutions: false });
  const levels = pack.levels;
  assert.ok(levels.length > 100, 'Expected official pack to contain levels');

  // Pick one compact/medium level for as many distinct rule kinds as available (at least 14 diverse puzzles).
  const picked: PresetLevel[] = [];
  const pickedIds = new Set<string>();
  const targetRules: RuleKind[] = [
    'areaNumber',
    'bricky',
    'loopy',
    'boxy',
    'nonBoxy',
    'palisade',
    'fenceShape',
    'watchtower',
    'compass',
    'difference',
    'inequality',
    'rose',
    'solitude',
    'mingle',
    'match',
    'mismatch',
    'gemini',
    'delta',
    'range',
    'shapeBank',
    'sizeSeparation',
  ];
  for (const rule of targetRules) {
    const candidate = levels.find(
      (lv) =>
        !pickedIds.has(lv.id) &&
        lv.puzzle.width * lv.puzzle.height <= 64 &&
        lv.puzzle.clues.some((c) => c.type === rule),
    );
    if (candidate) {
      picked.push(candidate);
      pickedIds.add(candidate.id);
    }
  }
  assert.ok(picked.length >= 12, `Expected at least 12 diverse rule puzzles, got ${picked.length}`);

  const validLessons = new Set(allLessons('en').map((l) => l.id));

  for (const lv of picked) {
    const engine = createEngine(lv.puzzle);
    const res = buildWalkthrough(lv.puzzle, { deadlineMs: Date.now() + 5000 });
    assert.equal(res.broken, false, `${lv.id}: walkthrough marked broken`);
    assert.equal(res.solved, true, `${lv.id}: walkthrough failed to reach complete solution`);
    assert.ok(res.labels, `${lv.id}: missing solution labels`);
    assert.equal(verify(engine, res.labels), true, `${lv.id}: verified labels failed engine.verify`);
    assert.ok(res.steps.length > 0, `${lv.id}: expected at least 1 walkthrough step`);
    assert.ok(
      arraysEqual(res.steps[0].beforeEdges, res.initialEdges),
      `${lv.id}: step 0 beforeEdges must match initialEdges`,
    );

    for (let i = 0; i < res.steps.length; i++) {
      const s = res.steps[i];
      if (i + 1 < res.steps.length) {
        assert.ok(
          arraysEqual(s.afterEdges, res.steps[i + 1].beforeEdges),
          `${lv.id}: step ${i} afterEdges must equal step ${i + 1} beforeEdges`,
        );
      }

      // Check deducedEdges match the exact transition diff between beforeEdges and afterEdges.
      const diffMap = new Map<number, number>();
      for (let e = 0; e < engine.grid.edges; e++) {
        if (s.beforeEdges[e] !== s.afterEdges[e]) diffMap.set(e, s.afterEdges[e]);
      }
      assert.equal(s.deducedEdges.length, diffMap.size, `${lv.id}: step ${i} deducedEdges diff count mismatch`);
      for (const ch of s.deducedEdges) {
        assert.equal(diffMap.get(ch.edge), ch.value, `${lv.id}: step ${i} deduced edge ${ch.edge} value mismatch`);
      }

      assert.ok(s.focusCells.length > 0, `${lv.id}: step ${i} expected non-empty focusCells`);
      assert.ok(s.focusEdges.length > 0, `${lv.id}: step ${i} expected non-empty focusEdges`);

      for (const lang of ['zh', 'en', 'ko'] as const) {
        const exp = explainWalkthroughStep(s, lv.puzzle, engine.grid, lang);
        assert.ok(exp.title.trim().length > 0, `${lv.id}: empty title in ${lang}`);
        assert.ok(exp.actionLabel.trim().length > 0, `${lv.id}: empty actionLabel in ${lang}`);
        assert.ok(exp.summary.trim().length > 0, `${lv.id}: empty summary in ${lang}`);
        assert.ok(validLessons.has(exp.lessonId as never), `${lv.id}: invalid lessonId ${exp.lessonId}`);
      }
    }

    const lastAfter = res.steps[res.steps.length - 1].afterEdges;
    for (let e = 0; e < lastAfter.length; e++) {
      assert.notEqual(lastAfter[e], UNKNOWN, `${lv.id}: edge ${e} left UNKNOWN after final step`);
    }
  }
  void RULE_KINDS;
});

test('playerStateFromEdges paints closed or joined regions and renders walls without leaking open singletons', () => {
  const puzzle: Puzzle = {
    width: 3,
    height: 3,
    clues: [{ type: 'areaNumber', cell: 0, value: 3 }],
  };
  const g = createEngine(puzzle).grid;
  const edges = new Uint8Array(g.edges);

  // Enclose L-shape {0, 1, 3} as one completed joined region.
  const findEdge = (a: number, b: number) => {
    for (let e = 0; e < g.edges; e++) {
      if ((g.edgeA[e] === a && g.edgeB[e] === b) || (g.edgeA[e] === b && g.edgeB[e] === a)) return e;
    }
    return -1;
  };
  edges[findEdge(0, 1)] = ENGINE_JOIN;
  edges[findEdge(0, 3)] = ENGINE_JOIN;
  edges[findEdge(1, 2)] = ENGINE_WALL;
  edges[findEdge(1, 4)] = ENGINE_WALL;
  edges[findEdge(3, 4)] = ENGINE_WALL;
  edges[findEdge(3, 6)] = ENGINE_WALL;

  const ps = playerStateFromEdges(puzzle, edges);
  assert.equal(ps.edge[findEdge(1, 2)], PLAYER_WALL);
  assert.equal(ps.edge[findEdge(0, 1)], PLAYER_NONE);

  // Cells 0, 1, 3 must share one non-zero paint region with a valid hue.
  assert.ok(ps.paint[0] > 0);
  assert.equal(ps.paint[1], ps.paint[0]);
  assert.equal(ps.paint[3], ps.paint[0]);
  const hue = ps.hue[ps.paint[0]];
  assert.ok(Number.isInteger(hue) && hue >= 0 && hue < HUES.length);

  // Open untouched singletons (such as bottom-right cell 8) must remain unpainted.
  assert.equal(ps.paint[8], 0);
});

test('HTML and main web app wire walkthrough button, chatbox panel, and controller', () => {
  const html = fs.readFileSync(path.resolve('index.html'), 'utf8');
  for (const id of [
    'id="done-walkthrough"',
    'id="walkthrough-panel"',
    'id="walkthrough-chat"',
    'id="walkthrough-next"',
    'id="walkthrough-prev"',
    'id="walkthrough-close"',
  ]) {
    assert.ok(html.includes(id), `Expected ${id} in index.html`);
  }

  const mainSrc = fs.readFileSync(path.resolve('src/web/main.ts'), 'utf8');
  assert.match(mainSrc, /createWalkthroughController\(/);
  assert.match(mainSrc, /\$\('done-walkthrough'\)\.addEventListener\('click'/);
});
