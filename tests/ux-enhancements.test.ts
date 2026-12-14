import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { generate, pairwiseRuleConflict, ruleConflict } from '../src/engine/generator/generate.ts';
import { Rng } from '../src/engine/random.ts';
import { parsePresetPack } from '../src/presets.ts';
import { organizeLevels, compareChapters, type LevelEntry } from '../src/web/levelCatalog.ts';
import { formatDifficultyBadge } from '../src/web/difficultyStars.ts';
import { M, lang, setLang } from '../src/web/i18n.ts';
import { zh } from '../src/web/zh.ts';
import { buildTrueRandomOptions } from '../src/web/randomGenerator.ts';
import { FENCE_DIAMOND_SIDES, ROSE_GLYPHS, WATCHTOWER_DOTS } from '../src/web/board.ts';
import { boardPalette } from '../src/web/boardPalette.ts';
import { findViolations } from '../src/web/analysis.ts';
import { PlayerState, WALL } from '../src/web/model.ts';

const root = resolve(import.meta.dirname, '..');

test('official Chinese rule names and original-game clue visuals are wired cleanly', () => {
  assert.deepEqual(
    {
      areaNumber: zh.rule.areaNumber,
      precision: zh.rule.precision,
      range: zh.rule.range,
      shapeBank: zh.rule.shapeBank,
      polyomino: zh.rule.polyomino,
      gemini: zh.rule.gemini,
      delta: zh.rule.delta,
      rose: zh.rule.rose,
      sizeSeparation: zh.rule.sizeSeparation,
      solitude: zh.rule.solitude,
      boxy: zh.rule.boxy,
      nonBoxy: zh.rule.nonBoxy,
      inequality: zh.rule.inequality,
      difference: zh.rule.difference,
      mingle: zh.rule.mingle,
      match: zh.rule.match,
      mismatch: zh.rule.mismatch,
      fenceShape: zh.rule.fenceShape,
      compass: zh.rule.compass,
      bricky: zh.rule.bricky,
      loopy: zh.rule.loopy,
      watchtower: zh.rule.watchtower,
    },
    {
      areaNumber: '面积',
      precision: '精确',
      range: '范围',
      shapeBank: '形状池',
      polyomino: '拼块',
      gemini: '双生',
      delta: '异生',
      rose: '玫瑰窗',
      sizeSeparation: '差异化',
      solitude: '独居',
      boxy: '方块',
      nonBoxy: '非方块',
      inequality: '不等号',
      difference: '差值',
      mingle: '混合',
      match: '相同',
      mismatch: '相异',
      fenceShape: '围栏',
      compass: '罗盘',
      bricky: '砖纹',
      loopy: '环纹',
      watchtower: '望塔',
    },
  );
  // Watchtower shows 1..4 dice dots instead of numbers
  assert.equal(WATCHTOWER_DOTS[1].length, 1);
  assert.equal(WATCHTOWER_DOTS[2].length, 2);
  assert.equal(WATCHTOWER_DOTS[3].length, 3);
  assert.equal(WATCHTOWER_DOTS[4].length, 4);
  // Palisade diamond covers all 6 canonical side bitmasks
  for (const k of [0, 1, 3, 5, 7, 15]) {
    assert.equal(FENCE_DIAMOND_SIDES[k].length, 4);
  }
  assert.deepEqual([...ROSE_GLYPHS], ['○', '△', '□', '☆', '◇', '♡']);
});

test('setLang updates live bindings without reloading the page', () => {
  const original = lang;
  try {
    setLang('zh');
    assert.equal(lang, 'zh');
    assert.equal(M.rule.watchtower, '望塔');
    setLang('ko');
    assert.equal(lang, 'ko');
    assert.equal(M.rule.watchtower, '감시탑');
    setLang('en');
    assert.equal(lang, 'en');
    assert.equal(M.rule.watchtower, 'Watchtower');
  } finally {
    setLang(original);
  }
});

test('True Random generator produces valid, conflict-free, varied sizes and rules for every difficulty', () => {
  const rng = new Rng(20261214);
  const rand = () => rng.next();
  const sizes = new Set<string>();
  const ruleCombos = new Set<string>();

  for (let star = 1; star <= 7; star++) {
    for (let i = 0; i < 30; i++) {
      const opts = buildTrueRandomOptions([star, star], rand);
      assert.deepEqual(opts.stars, [star, star]);
      assert.ok(opts.rules.length >= 1 && opts.rules.length <= 3);
      assert.equal(ruleConflict(opts.rules), null, `conflict for ${opts.rules.join(',')}`);
      assert.ok(opts.width >= 4 && opts.width <= 11);
      assert.ok(opts.height >= 4 && opts.height <= 11);
      assert.ok(Math.abs(opts.width - opts.height) <= 2);
      sizes.add(`${opts.width}x${opts.height}`);
      ruleCombos.add([...opts.rules].sort().join('+'));
    }
  }
  assert.ok(sizes.size >= 8, `expected varied sizes, got ${sizes.size}`);
  assert.ok(ruleCombos.size >= 15, `expected varied rule sets, got ${ruleCombos.size}`);

  // End-to-end smoke test: True Random options actually generate a playable puzzle
  const smokeRng = new Rng(77);
  const smoke = buildTrueRandomOptions([2, 3], () => smokeRng.next());
  const res = generate({ ...smoke, seed: 42, attempts: 60, maxMs: 5000 });
  assert.ok(res !== null, `True Random smoke failed for ${smoke.width}x${smoke.height} ${smoke.rules.join(',')}`);
});

test('difficulty badge renders clearly across all languages and ranges', () => {
  assert.equal(formatDifficultyBadge(1, 'zh'), '1/7 简单');
  assert.equal(formatDifficultyBadge(3, 'en'), '3/7 Medium');
  assert.equal(formatDifficultyBadge(7, 'ko'), '7/7 마스터');
  assert.equal(formatDifficultyBadge(0, 'en'), '0/7 Intro');
  assert.equal(formatDifficultyBadge(12, 'zh'), '12★ 极限');
  assert.equal(formatDifficultyBadge(-1, 'en'), '');
});

test('HTML structure places Generator between Levels and Settings, shows difficulty badge, and removes Eraser', () => {
  const html = readFileSync(resolve(root, 'index.html'), 'utf8');
  const levelsIdx = html.indexOf('id="levels-entry"');
  const genIdx = html.indexOf('id="generator-entry"');
  const settingsIdx = html.indexOf('id="settings-entry"');
  assert.ok(levelsIdx > 0 && genIdx > levelsIdx && settingsIdx > genIdx, 'Generator button must be between Levels and Settings');
  assert.ok(!html.includes('id="generator-tools"'), 'Generator must be separated from Settings');
  assert.ok(html.includes('id="generator-dialog"'), 'Generator must have its own dialog');
  assert.ok(html.includes('id="generate-random"'), 'True Random button must exist in Generator');
  assert.ok(!html.includes('id="eraser"'), 'Eraser button should be removed');

  const starsIdx = html.indexOf('id="stars"');
  const diffIdx = html.indexOf('id="difficulty-badge"');
  assert.ok(starsIdx > 0 && diffIdx > starsIdx && diffIdx - starsIdx < 120, 'Difficulty badge must appear immediately right of stars');
  assert.ok(html.includes('V21a2 2 0 1 1-4 0'), 'Settings gear SVG must be symmetric and centered around (12, 12)');

  const mainTs = readFileSync(resolve(root, 'src/web/main.ts'), 'utf8');
  assert.ok(!mainTs.includes("location.reload"), 'Language switch must not reload or close Settings');
});

test('official Betaller puzzle pack is bundled and organized into Zone 1-3', (t) => {
  // Zone 3 orders 7-zone3-mixed before 7-finalboss
  assert.ok(compareChapters('7-zone3-mixed', '7-finalboss') < 0);
  const betallerPath = resolve(root, 'public/presets/betaller.json');
  if (!existsSync(betallerPath)) {
    t.skip('public/presets/betaller.json is gitignored and pulled during CI build');
    return;
  }
  const raw = JSON.parse(readFileSync(betallerPath, 'utf8'));
  const pack = parsePresetPack(raw, 'Glimmith');
  assert.ok(pack.levels.length >= 1200, `expected >= 1200 official levels, got ${pack.levels.length}`);
  const entries: LevelEntry[] = pack.levels.map((level) => ({
    key: `betaller:${level.id}`,
    label: level.title,
    level,
    packName: pack.name,
  }));
  const zones = organizeLevels(entries);
  assert.deepEqual(zones.map((z) => z.key), ['Zone1', 'Zone2', 'Zone3']);
  assert.equal(zones.reduce((sum, z) => sum + z.count, 0), pack.levels.length);
});

test('visual & state audit regressions: dark walls contrast, watchtower immediate violation, empty pack rejection, no emoji fallback', () => {
  // 1. Dark theme walls must be high-contrast light silver, not invisible dark charcoal
  const night = boardPalette('dark');
  assert.notEqual(night.playerWall, '#12151c');
  assert.notEqual(night.initialWall, '#06070a');
  // 2. No Unicode zodiac emoji (♊) in desc.gemini across all languages
  const orig = lang;
  try {
    for (const l of ['zh', 'en', 'ko'] as const) {
      setLang(l);
      assert.ok(!M.desc.gemini.includes('\u264A'), `${l} desc.gemini must not contain emoji U+264A`);
      assert.ok(!M.desc.palisade.startsWith(M.rule.palisade), `${l} desc.palisade must not duplicate its heading`);
    }
  } finally {
    setLang(orig);
  }
  // 3. Empty preset pack is rejected
  assert.throws(() => parsePresetPack({ version: 1, name: 'Empty', levels: [] }));
  // 4. Watchtower flags immediate contradiction (4-dot tower with two cells painted the same region)
  const wtPuzzle = {
    width: 2,
    height: 2,
    clues: [{ type: 'watchtower' as const, x: 1, y: 1, count: 4 }],
  };
  const ps = new PlayerState(wtPuzzle);
  const r = ps.newRegion(0);
  ps.extend(1, r);
  assert.equal(findViolations(wtPuzzle, ps).cells.size, 4);
  // 1-dot watchtower flags immediately when a wall separates two incident cells
  const wt1 = {
    width: 2,
    height: 2,
    clues: [{ type: 'watchtower' as const, x: 1, y: 1, count: 1 }],
  };
  const ps1 = new PlayerState(wt1);
  ps1.setEdge(0, WALL);
  assert.equal(findViolations(wt1, ps1).cells.size, 4);
});

test('pairwiseRuleConflict disables contradicting rules, Workshop panel removed, hotkeys shown in info dialog', () => {
  // Mutual exclusions are flagged
  assert.equal(pairwiseRuleConflict(['gemini'], 'sizeSeparation'), 'gemini-sizeSeparation');
  assert.equal(pairwiseRuleConflict(['gemini'], 'mingle'), 'gemini-mingle');
  assert.equal(pairwiseRuleConflict(['gemini'], 'mismatch'), 'mismatch-gemini');
  assert.equal(pairwiseRuleConflict(['rose'], 'solitude'), 'rose-solitude');
  assert.equal(pairwiseRuleConflict(['boxy'], 'nonBoxy'), 'boxy-nonBoxy');
  assert.equal(pairwiseRuleConflict(['match'], 'mismatch'), 'match-mismatch');
  assert.equal(pairwiseRuleConflict(['match'], 'delta'), 'match-shapes');
  assert.equal(pairwiseRuleConflict(['match'], 'inequality'), 'match-shapes');
  // Non-conflicting and companion-requiring rules remain selectable
  assert.equal(pairwiseRuleConflict(['areaNumber'], 'boxy'), null);
  assert.equal(pairwiseRuleConflict([], 'solitude'), null);
  assert.equal(pairwiseRuleConflict(['boxy'], 'boxy'), null);

  const html = readFileSync(resolve(root, 'index.html'), 'utf8');
  assert.ok(!html.includes('id="community-panel"'), 'Workshop panel should be removed');
  assert.ok(!html.includes('id="levels-view-community"'), 'Workshop tab should be removed');
  assert.ok(html.includes('id="hotkey-list"'), 'Info dialog must display hotkeys section');

  const orig = lang;
  try {
    for (const l of ['zh', 'en', 'ko'] as const) {
      setLang(l);
      assert.ok(M.hotkeys.length >= 6, `${l} hotkeys should list all shortcuts`);
      assert.ok(M.ctl.some(([k]) => /Shift/i.test(k)), `${l} controls must document Shift + Left-click`);
      assert.ok(M.ctl.some(([k]) => /Ctrl/i.test(k)), `${l} controls must document Hold Ctrl`);
    }
  } finally {
    setLang(orig);
  }
});
