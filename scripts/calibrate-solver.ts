// node scripts/calibrate-solver.ts results.json
// Fit incremental inventory and placement effort on a full benchmark run.
// Keep each official star rating balanced across five deterministic folds.
import { readFileSync } from 'node:fs';

interface Row {
  direct: boolean;
  rules: string[];
  score: number;
  ratingVersion?: number;
  expected: number;
  techniques: Record<string, number>;
}
const data: Row[] = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const threshold = [2.22, 3.20, 4.93, 5.72, 6.46, 8.93];
const counts = new Map<number, number>();
const rows = data.filter(r => !r.direct).map(r => {
  const count = counts.get(r.expected) ?? 0;
  counts.set(r.expected, count + 1);
  const inventory = Number(r.rules.includes('mismatch'));
  const cover = Number(!!(r.techniques['mismatch-cover'] || r.techniques['match-cover'] || r.techniques['match-twins']));
  const score = r.score - (r.ratingVersion === 2 ? 0.4 * inventory + 0.8 * cover : 0);
  return { score, target: r.expected, fold: count % 5, inventory, cover };
});
if (!rows.length || !rows.every(r => Number.isFinite(r.score) && Number.isFinite(r.target))) throw Error('Missing scores or stars');
type Sample = typeof rows;
interface Params { inventory: number; cover: number; cuts: number[] }
const original = { inventory: 0, cover: 0, cuts: threshold };
function evaluate(sample: Sample, p: Params) {
  let exact = 0, within = 0, absolute = 0;
  for (const row of sample) {
    const score = Math.round(100 * (row.score + row.inventory * p.inventory + row.cover * p.cover)) / 100;
    let stars = 1;
    for (const t of p.cuts) if (score >= t) stars++;
    const error = Math.abs(stars - row.target);
    absolute += error;
    if (error === 0) exact++;
    if (error <= 1) within++;
  }
  // Prioritize ratings within one star, with additional credit for exact
  // matches and a penalty proportional to the magnitude of each error.
  return { exact, within, absolute, utility: 3 * within + exact - absolute };
}
function fit(train: Sample, adjustCuts: boolean) {
  let best = original;
  let utility = -Infinity;
  for (let i = 0; i <= 10; i++) for (let c = 0; c <= 15; c++) {
    const p = { inventory: i / 10, cover: c / 10, cuts: threshold };
    const u = evaluate(train, p).utility;
    if (u > utility) { utility = u; best = p; }
  }
  if (adjustCuts) for (let j = 0; j < threshold.length; j++) {
    for (let step = -5; step <= 5; step++) {
      const cuts = best.cuts.slice();
      cuts[j] = Math.round(100 * threshold[j] + step * 5) / 100;
      const u = evaluate(train, { ...best, cuts }).utility;
      if (u > utility) { utility = u; best = { ...best, cuts }; }
    }
  }
  return best;
}
console.log('Unadjusted', evaluate(rows, original));
for (const adjustCuts of [false, true]) {
  const cv = { exact: 0, within: 0, absolute: 0, utility: 0 };
  for (let fold = 0; fold < 5; fold++) {
    const p = fit(rows.filter(r => r.fold !== fold), adjustCuts);
    const result = evaluate(rows.filter(r => r.fold === fold), p);
    for (const k of Object.keys(cv) as (keyof typeof cv)[]) cv[k] += result[k];
  }
  const fitAll = fit(rows, adjustCuts);
  console.log({ adjustCuts, cv, fitAll, all: evaluate(rows, fitAll) });
}
