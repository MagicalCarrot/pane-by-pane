import { createEngine, initialState, propagate, verify, type Engine, type Step } from './engine.ts';
import type { CoreRule } from './rules/core.ts';
import type { RoseRule } from './rules/rose.ts';
import type { Deduction } from './rules/rule.ts';
import type { WatchtowerRule } from './rules/topo.ts';
import { chooseEdge } from './solver.ts';
import { JOIN, UNKNOWN, WALL, type State } from './state.ts';
import type { Labels, Puzzle } from './types.ts';

/**
 * Solver B: human-style. Applies the cheapest available deduction tier each
 * round and records the sequence. When no direct deduction exists it first
 * looks one move ahead (an edge whose other value breaks a rule at once —
 * tier 3, "lookahead"), then tries a single hypothetical ("if this edge were
 * a JOIN, we reach a contradiction, so it is a WALL") — tiers 4-6 by how much
 * has to be worked out inside it. Puzzles that need deeper guessing are
 * reported as not logically solvable.
 */
export interface LogicalResult {
  solved: boolean;
  /** the puzzle is inconsistent (no solution) */
  broken: boolean;
  steps: Step[];
  deductions: number;
  maxTier: number;
  bifurcations: number;
  techniques: Record<string, number>;
  /** raw difficulty score, see `difficultyScore` */
  difficulty: number;
  /** 1..7 star rating */
  stars: number;
  /** progress when we gave up: fraction of edges determined */
  progress: number;
  labels?: Labels;
  /** if bifurcation discovered a distinct valid solution (proving non-uniqueness) */
  altSolution?: Labels;
}

export const TIER_NAMES: Record<number, string> = {
  1: 'trivial',
  2: 'local',
  3: 'placement/reach/lookahead',
  4: 'short what-if',
  5: 'what-if chain',
  6: 'deep what-if',
};

/** Cost of one step at each tier, used by the difficulty score. */
const TIER_COST: Record<number, number> = { 1: 0.1, 2: 0.25, 3: 0.5, 4: 1.0, 5: 2.0, 6: 3.5 };

/**
 * Tier of a hypothetical from how many edges had to be settled inside it
 * before the contradiction showed. Propagation rounds are a poor measure: a
 * corridor of forced joins takes many rounds but one glance.
 */
function hypotheticalTier(inner: number): number {
  return inner <= 3 ? 4 : inner <= 10 ? 5 : 6;
}

export interface LogicalOptions {
  /** allow one-move lookahead (tier 3, default true) */
  allowLookahead?: boolean;
  /** allow hypotheticals (tiers 4-6, default true) */
  allowBifurcation?: boolean;
  /** max hypotheticals before giving up (default 40) */
  maxBifurcations?: number;
  /** stop early as soon as the monotonic difficulty score guarantees stars > maxStars */
  maxStars?: number;
  /** optional wall-clock deadline (Date.now() ms) */
  deadlineMs?: number;
  /**
   * Optional known valid solution (used by the generator). Since all clues are
   * true of this solution and propagators are sound, only the edge value
   * opposite to `knownSolution` can ever cause a contradiction in lookahead
   * and bifurcation — halving search work with bit-for-bit identical output.
   */
  knownSolution?: Labels;
}

export function solveLogically(puzzle: Puzzle | Engine, opts: LogicalOptions = {}): LogicalResult {
  const engine = 'rules' in puzzle ? puzzle : createEngine(puzzle);
  const allowLook = opts.allowLookahead ?? true;
  const allowBif = opts.allowBifurcation ?? true;
  const maxBif = opts.maxBifurcations ?? Math.max(40, Math.round(engine.grid.activeCount * 0.6));
  const deadlineMs = opts.deadlineMs;
  const knownSolution = opts.knownSolution;
  const maxScore = opts.maxStars !== undefined && opts.maxStars >= 1 && opts.maxStars < 7
    ? STAR_THRESHOLDS[opts.maxStars - 1]
    : Infinity;
  const norm = Math.sqrt(Math.max(1, engine.grid.activeCount) / 36);
  const steps: Step[] = [];
  const result: LogicalResult = {
    solved: false,
    broken: false,
    steps,
    deductions: 0,
    maxTier: 0,
    bifurcations: 0,
    techniques: {},
    difficulty: 0,
    stars: 1,
    progress: 0,
  };
  let capIdx = 0;
  let capMaxTier = 0;
  let capDirect = 0;
  let capHypo = 0;
  const overStarCap = (extraTier = 0, extraHypo = 0): boolean => {
    if (maxScore === Infinity) return false;
    while (capIdx < steps.length) {
      const s = steps[capIdx++];
      if (s.tier > capMaxTier) capMaxTier = s.tier;
      const c = TIER_COST[s.tier] ?? 1;
      if (s.techniques['bifurcation']) capHypo += c;
      else capDirect += c;
    }
    const maxTier = extraTier > capMaxTier ? extraTier : capMaxTier;
    const hypo = capHypo + extraHypo;
    return WEIGHT_TIER * maxTier + (WEIGHT_HYPO * hypo + WEIGHT_DIRECT * capDirect) / norm >= maxScore;
  };
  const finish = (state: State | null): LogicalResult => {
    for (const s of steps) {
      result.deductions += s.edges;
      result.maxTier = Math.max(result.maxTier, s.tier);
      for (const [t, n] of Object.entries(s.techniques)) result.techniques[t] = (result.techniques[t] ?? 0) + n;
    }
    result.bifurcations = result.techniques['bifurcation'] ?? 0;
    if (state) result.progress = engine.grid.edges === 0 ? 1 : 1 - state.unknownCount / engine.grid.edges;
    result.difficulty = difficultyScore(result, engine);
    result.stars = starsFor(result.difficulty);
    return result;
  };

  const state = initialState(engine, { stepwise: true, steps });
  if (!state) {
    result.broken = true;
    return finish(null);
  }

  let lookaheadRounds = 0;
  for (;;) {
    if (deadlineMs !== undefined && Date.now() >= deadlineMs) return finish(state);
    if (!propagate(engine, state, { stepwise: true, steps })) {
      result.broken = true;
      return finish(state);
    }
    if (state.isComplete()) {
      const labels = state.labels();
      if (!verify(engine, labels)) {
        result.broken = true;
        return finish(state);
      }
      result.solved = true;
      result.labels = labels;
      return finish(state);
    }
    if (overStarCap()) return finish(state);
    if (deadlineMs !== undefined && Date.now() >= deadlineMs) return finish(state);
    // One look ahead: every edge whose other value breaks a rule at once.
    // Each is sound on its own, and adding facts only makes the others more
    // certain, so they are applied together as one round.
    // On large boards with a known solution, run a tiny bounded DFS probe before the
    // first full lookahead sweep so non-unique clue drops abort in ~1-3ms instead of
    // paying for hundreds of edge clones across multiple lookahead rounds.
    if (knownSolution && lookaheadRounds === 0 && engine.grid.edges > 220) {
      const alt = probeAltSolution(engine, state, knownSolution, 24, deadlineMs);
      if (alt) {
        result.altSolution = alt;
        return finish(state);
      }
    }
    if (allowLook && !overStarCap(3, 0)) {
      lookaheadRounds++;
      const looks = lookahead(engine, state, deadlineMs, knownSolution);
      if (looks.length) {
        let n = 0;
        for (const d of looks) {
          const cur = state.edge[d.edge];
          if (cur === d.value) continue;
          if (cur !== UNKNOWN || !state.setEdge(d.edge, d.value)) {
            result.broken = true;
            return finish(state);
          }
          n++;
        }
        steps.push({ tier: 3, techniques: { lookahead: n }, edges: n });
        continue;
      }
    }
    if (!allowBif || result.bifurcations >= maxBif) return finish(state);
    if (overStarCap(4, TIER_COST[4])) return finish(state);
    if (deadlineMs !== undefined && Date.now() >= deadlineMs) return finish(state);
    // When solving inside the generator with a known solution, a tiny bounded DFS probe
    // catches 99%+ of non-unique removals in <0.5ms before exhaustive bifurcation runs.
    if (knownSolution && (result.bifurcations === 0 || result.bifurcations === 2)) {
      const alt = probeAltSolution(engine, state, knownSolution, 40, deadlineMs);
      if (alt) {
        result.altSolution = alt;
        return finish(state);
      }
    }
    const found = bifurcate(engine, state, deadlineMs, knownSolution);
    if (!found) return finish(state);
    if (found.altSolution) {
      result.altSolution = found.altSolution;
      return finish(state);
    }
    if (!state.setEdge(found.edge, found.value)) {
      result.broken = true;
      return finish(state);
    }
    steps.push({ tier: hypotheticalTier(found.inner), techniques: { bifurcation: 1 }, edges: 1 });
    result.bifurcations++;
  }
}

/** Human-readable names for techniques (used by the web UI's hints). */
export const TECHNIQUE_LABELS: Record<string, string> = {
  'fixed-wall': '미리 그어진 경계선입니다',
  'marker-wall': '마커가 있는 자리는 경계선입니다',
  'same-symbol': '같은 기호끼리는 한 구역이 될 수 없습니다',
  'one-symbol': '구역마다 기호는 하나뿐이므로 두 기호 사이는 경계선입니다',
  'pocket-count': '경계선을 그으면 잘리는 칸 수로는 구역을 채울 수 없습니다',
  'boxy-fill': '직사각형 구역이므로 모서리 안쪽 칸은 모두 같은 구역입니다',
  palisade: '울타리 기호가 이 변을 정합니다',
  compass: '나침반 기호가 이 변을 정합니다',
  'mismatch-count': '작은 모양이 모두 쓰였으므로 이 구역은 더 나눌 수 없습니다',
  bricky: '한 꼭짓점에 경계선 넷이 모일 수 없으니 남은 변은 이어집니다',
  loopy: '꼭짓점의 경계선 수는 짝수여야 하므로 남은 변이 정해집니다',
  watchtower: '감시탑이 보는 구역 수가 이 변을 정합니다',
  'size-full': '이 구역은 이미 최대 넓이이므로 더 넓어질 수 없습니다',
  'merge-conflict': '양쪽을 합치면 규칙에 어긋나므로 경계선입니다',
  'forced-exit': '이 구역이 더 커질 수 있는 길이 이 한 곳뿐입니다',
  'reach-exact': '필요한 넓이를 채우려면 닿을 수 있는 칸을 전부 써야 합니다',
  'shape-place': '허용된 형태를 놓아 보면 여기는 정해져 있습니다',
  lookahead: '반대로 놓으면 바로 규칙에 어긋납니다',
  bifurcation: '반대로 가정하면 모순이 납니다',
};

/**
 * The next deduction from an arbitrary (consistent, propagated) state: the
 * cheapest direct deduction, else the shallowest hypothetical. Used for hints.
 */
export function nextDeduction(engine: Engine, state: State): Deduction | null {
  return allDeductions(engine, state)?.[0] ?? null;
}

/**
 * Every deduction available from a state, cheapest tier first (null on
 * contradiction). Falls back to one hypothetical when no direct deduction
 * exists. Lets a UI pick among equally cheap deductions, e.g. the one nearest
 * to where the player is working.
 */
export function allDeductions(engine: Engine, state: State): Deduction[] | null {
  const work = state.clone();
  const out: Deduction[] = [];
  for (const r of engine.rules) if (!r.propagate(work, out)) return null;
  if (state.isComplete()) return [];
  out.sort((a, b) => a.tier - b.tier);
  const seen = new Set<number>();
  const fresh = out.filter((d) => state.edge[d.edge] === 0 && !seen.has(d.edge) && seen.add(d.edge));
  if (fresh.length) return fresh;
  const looks = lookahead(engine, state);
  if (looks.length) return looks;
  const b = bifurcate(engine, state);
  return b ? [{ edge: b.edge, value: b.value, technique: 'bifurcation', tier: hypotheticalTier(b.inner) }] : [];
}

/**
 * Edges whose other value breaks a rule at once: setting it is rejected, or
 * one pass of the rules finds a contradiction ("a wall here traps the 5 with
 * three cells"). A human sees these in one look; the solver's direct
 * propagators phrase only some of them, so they are found by trying.
 */
interface LookaheadContext {
  coreRule?: CoreRule;
  coreDeps: number[][] | null;
  hasBoxy: boolean;
  roseByIdx: ({ rule: RoseRule; deps: number[][] } | undefined)[];
  watchtowerRule?: WatchtowerRule;
  dirtyMark: Int32Array;
  dirtyStamp: number;
  dirtyList: number[];
  roseDirtyMark: Int32Array;
  roseDirtyStamp: number;
  roseDirtyList: number[];
  towerTmp: number[];
}

function lookahead(engine: Engine, state: State, deadlineMs?: number, knownSolution?: Labels): Deduction[] {
  const out: Deduction[] = [];
  const g = engine.grid;
  const ds: Deduction[] = [];
  const rules = engine.rules;
  const coreRule = rules.find((r) => r.kind === 'core') as CoreRule | undefined;
  const hasGlobalShapeRule = rules.some((r) => r.kind === 'match' || r.kind === 'mismatch');
  const hasBoxy = rules.some((r) => r.kind === 'boxy');
  const watchtowerRule = rules.find((r) => r.kind === 'watchtower') as WatchtowerRule | undefined;
  const roseByIdx: ({ rule: RoseRule; deps: number[][] } | undefined)[] = new Array(rules.length);
  if (!hasGlobalShapeRule) {
    for (let i = 0; i < rules.length; i++) {
      const r = rules[i];
      if (r.kind === 'rose' || r.kind === 'solitude') {
        roseByIdx[i] = { rule: r as RoseRule, deps: (r as RoseRule).buildLookaheadDeps(state) };
      }
    }
  }
  const ctx: LookaheadContext = {
    coreRule,
    coreDeps: !hasGlobalShapeRule && coreRule ? coreRule.buildLookaheadDeps(state) : null,
    hasBoxy,
    roseByIdx,
    watchtowerRule,
    dirtyMark: new Int32Array(g.cells),
    dirtyStamp: 0,
    dirtyList: [],
    roseDirtyMark: new Int32Array(g.cells),
    roseDirtyStamp: 0,
    roseDirtyList: [],
    towerTmp: [],
  };
  for (let e = 0; e < g.edges; e++) {
    if (state.edge[e] !== UNKNOWN) continue;
    if (deadlineMs !== undefined && (e & 15) === 0 && Date.now() >= deadlineMs) return out;
    if (knownSolution) {
      const solVal = knownSolution[g.edgeA[e]] === knownSolution[g.edgeB[e]] ? JOIN : WALL;
      const opp: 1 | 2 = solVal === JOIN ? WALL : JOIN;
      if (breaksAtOnce(engine, state, e, opp, ds, ctx)) {
        out.push({ edge: e, value: solVal, technique: 'lookahead', tier: 3 });
      }
    } else {
      for (const v of [JOIN, WALL] as const) {
        if (!breaksAtOnce(engine, state, e, v, ds, ctx)) continue;
        out.push({ edge: e, value: v === JOIN ? WALL : JOIN, technique: 'lookahead', tier: 3 });
        break;
      }
    }
  }
  return out;
}

function breaksAtOnce(
  engine: Engine,
  state: State,
  e: number,
  v: 1 | 2,
  ds: Deduction[],
  ctx: LookaheadContext,
): boolean {
  const g = engine.grid;
  const a = g.edgeA[e];
  const b = g.edgeB[e];
  const origIdA = state.compOf[a];
  const origIdB = state.compOf[b];
  const next = state.clone();
  if (!next.setEdge(e, v)) return true;
  const vAfterEdge = next.version;
  const nextIdA = next.compOf[a];
  const nextIdB = next.compOf[b];
  ds.length = 0;

  const rules = engine.rules;
  const coreRule = ctx.coreRule;
  const roseByIdx = ctx.roseByIdx;

  for (let i = 0; i < rules.length; i++) {
    const r = rules[i];
    if (r === coreRule) {
      // CoreRule.pockets() only checks `edge === WALL`; a JOIN never alters pockets or bridges.
      if (v === JOIN) coreRule.skipPocketsOnce = true;
      // BoxyRule.mergeConflict inspects WALL edges inside joint bounding boxes, so only
      // skip full CoreRule scan under Boxy on JOIN (WALL could affect an enclosing bbox).
      if (ctx.coreDeps && next.version === vAfterEdge && (!ctx.hasBoxy || v === JOIN)) {
        // Build the small set of components that could possibly be affected by setting edge `e`.
        const mark = ctx.dirtyMark;
        const st = ++ctx.dirtyStamp;
        const list = ctx.dirtyList;
        list.length = 0;
        const addId = (id: number) => {
          if (id >= 0 && mark[id] !== st) {
            mark[id] = st;
            list.push(id);
          }
        };
        const addWithDeps = (origId: number) => {
          addId(next.compOf[origId]);
          const deps = ctx.coreDeps![origId];
          for (let di = 0; di < deps.length; di++) addId(next.compOf[deps[di]]);
        };
        addId(nextIdA);
        addId(nextIdB);
        addWithDeps(origIdA);
        addWithDeps(origIdB);
        if (v === JOIN) {
          // Open neighbours of the merged component may now conflict with it.
          const merged = next.compById[nextIdA];
          if (merged) {
            const cells = merged.cells;
            for (let ci = 0; ci < cells.length; ci++) {
              const c = cells[ci];
              const es = g.adjEdge[c];
              const nbs = g.adj[c];
              for (let ei = 0; ei < es.length; ei++) {
                if (next.edge[es[ei]] === UNKNOWN) addId(next.compOf[nbs[ei]]);
              }
            }
          }
          if (ctx.watchtowerRule) {
            const tmp = ctx.towerTmp;
            tmp.length = 0;
            ctx.watchtowerRule.sharedTowerComps(state, origIdA, origIdB, tmp);
            for (let ti = 0; ti < tmp.length; ti++) addWithDeps(tmp[ti]);
          }
        }
        // Keep ascending comp.id order to match state.comps.values() iteration exactly.
        for (let li = 1; li < list.length; li++) {
          const x = list[li];
          let lj = li - 1;
          while (lj >= 0 && list[lj] > x) {
            list[lj + 1] = list[lj];
            lj--;
          }
          list[lj + 1] = x;
        }
        coreRule.dirtyCompIdsOnce = list;
      }
      const ok = coreRule.propagate(next, ds);
      coreRule.skipPocketsOnce = false;
      coreRule.dirtyCompIdsOnce = null;
      if (!ok) return true;
      continue;
    }
    const roseEntry = roseByIdx[i];
    if (roseEntry && next.version === vAfterEdge) {
      const mark = ctx.roseDirtyMark;
      const st = ++ctx.roseDirtyStamp;
      const list = ctx.roseDirtyList;
      list.length = 0;
      const addId = (id: number) => {
        if (id >= 0 && mark[id] !== st) {
          mark[id] = st;
          list.push(id);
        }
      };
      addId(nextIdA);
      addId(nextIdB);
      const depA = roseEntry.deps[origIdA];
      for (let di = 0; di < depA.length; di++) addId(next.compOf[depA[di]]);
      const depB = roseEntry.deps[origIdB];
      for (let di = 0; di < depB.length; di++) addId(next.compOf[depB[di]]);
      if (!roseEntry.rule.propagateSubset(next, list, v, origIdA, origIdB, nextIdA)) return true;
      continue;
    }
    if (!r.propagate(next, ds)) return true;
  }
  for (let i = 0; i < ds.length; i++) {
    const d = ds[i];
    const cur = next.edge[d.edge];
    if (cur === d.value) continue;
    if (cur !== UNKNOWN || !next.setEdge(d.edge, d.value)) return true;
  }
  return false;
}

/**
 * Find the edge whose one value leads to a contradiction with the least work
 * inside the hypothetical (edges settled before it breaks) — the "what-if" a
 * human would spot first.
 */
function bifurcate(
  engine: Engine,
  state: State,
  deadlineMs?: number,
  knownSolution?: Labels,
): { edge: number; value: 1 | 2; inner: number; altSolution?: Labels } | null {
  const g = engine.grid;
  const tried = new Set<number>();
  const order: number[] = [chooseEdge(state)];
  for (const comp of [...state.comps.values()].sort((a, b) => (a.hi - a.cells.length) - (b.hi - b.cells.length))) {
    for (const e of state.openEdges(comp)) order.push(e);
  }
  const large = g.edges > 220;
  const maxCandidates = large ? 48 : Infinity;
  const quickInner = large ? 6 : 3;
  let best: { edge: number; value: 1 | 2; inner: number; altSolution?: Labels } | null = null;
  const settledRef = { count: 0 };
  for (const e of order) {
    if (tried.has(e)) continue;
    if (tried.size >= maxCandidates) break;
    if (deadlineMs !== undefined && Date.now() >= deadlineMs) break;
    tried.add(e);
    if (knownSolution) {
      const solVal: 1 | 2 = knownSolution[g.edgeA[e]] === knownSolution[g.edgeB[e]] ? JOIN : WALL;
      const v: 1 | 2 = solVal === JOIN ? WALL : JOIN;
      const next = state.clone();
      settledRef.count = 0;
      const capEdges = best ? best.inner : undefined;
      if (!next.setEdge(e, v) || !propagate(engine, next, { stepwise: true, settledRef, maxEdges: capEdges })) {
        const inner = settledRef.count;
        if (!best || inner < best.inner) best = { edge: e, value: solVal, inner };
        if (inner <= quickInner) return best;
      } else if (next.isComplete()) {
        const labels = next.labels();
        if (verify(engine, labels)) {
          // Setting edge `e` opposite to `knownSolution` completed to a distinct valid solution:
          // puzzle is non-unique and cannot be logically solved.
          return { edge: -1, value: JOIN, inner: 0, altSolution: labels };
        }
      }
    } else {
      for (const v of [JOIN, WALL] as const) {
        const next = state.clone();
        settledRef.count = 0;
        const capEdges = best ? best.inner : undefined;
        if (!next.setEdge(e, v) || !propagate(engine, next, { stepwise: true, settledRef, maxEdges: capEdges })) {
          const inner = settledRef.count;
          if (!best || inner < best.inner) best = { edge: e, value: v === JOIN ? WALL : JOIN, inner };
          if (inner <= quickInner) return best;
        }
      }
    }
  }
  return best;
}

/**
 * Fast bounded solution-guided DFS probe to detect non-uniqueness before an
 * exhaustive `bifurcate()` sweep. Forces one edge opposite to `knownSolution`,
 * then prefers `knownSolution`'s values on remaining edges so local swaps
 * complete in a handful of nodes. Sound: only returns a verified complete
 * solution that disagrees with `knownSolution`.
 */
function probeAltSolution(
  engine: Engine,
  root: State,
  knownSolution: Labels,
  nodeBudget: number,
  deadlineMs?: number,
): Labels | null {
  const g = engine.grid;
  let nodes = 0;
  const finishDiverged = (st: State): Labels | null => {
    if (st.isComplete()) {
      const labels = st.labels();
      return verify(engine, labels) ? labels : null;
    }
    if (nodes >= nodeBudget) return null;
    if (deadlineMs !== undefined && (nodes & 7) === 0 && Date.now() >= deadlineMs) return null;
    const e = chooseEdge(st);
    if (e < 0) return null;
    const solVal: 1 | 2 = knownSolution[g.edgeA[e]] === knownSolution[g.edgeB[e]] ? JOIN : WALL;
    const oppVal: 1 | 2 = solVal === JOIN ? WALL : JOIN;
    // Prefer staying close to `knownSolution` first so local ambiguities finish immediately.
    for (const v of [solVal, oppVal] as const) {
      if (nodes >= nodeBudget) return null;
      nodes++;
      const next = st.clone();
      if (next.setEdge(e, v) && propagate(engine, next)) {
        const hit = finishDiverged(next);
        if (hit) return hit;
      }
    }
    return null;
  };

  // Pick up to 5 promising open edges (most constrained first) as divergence seeds.
  const seeds: number[] = [];
  const e0 = chooseEdge(root);
  if (e0 >= 0) seeds.push(e0);
  if (seeds.length < 5) {
    for (const comp of root.comps.values()) {
      if (comp.hi - comp.cells.length > 4) continue;
      const open = root.openEdges(comp);
      for (let i = 0; i < open.length && seeds.length < 5; i++) {
        if (!seeds.includes(open[i])) seeds.push(open[i]);
      }
      if (seeds.length >= 5) break;
    }
  }
  for (let i = 0; i < seeds.length && nodes < nodeBudget; i++) {
    if (deadlineMs !== undefined && Date.now() >= deadlineMs) return null;
    const e = seeds[i];
    if (root.edge[e] !== UNKNOWN) continue;
    const oppVal: 1 | 2 = knownSolution[g.edgeA[e]] === knownSolution[g.edgeB[e]] ? WALL : JOIN;
    nodes++;
    const next = root.clone();
    if (next.setEdge(e, oppVal) && propagate(engine, next)) {
      const hit = finishDiverged(next);
      if (hit) return hit;
    }
  }
  return null;
}

/**
 * Difficulty heuristic. Solver time is *not* a good proxy for human
 * difficulty; the deduction sequence is. We weight the hardest technique
 * needed, hypotheticals, and the length of the chain, normalised by grid size.
 */
export function difficultyScore(r: Pick<LogicalResult, 'steps' | 'maxTier' | 'solved'>, engine: Engine): number {
  let direct = 0;
  let hypo = 0;
  for (const s of r.steps) {
    const c = TIER_COST[s.tier] ?? 1;
    if (s.techniques['bifurcation']) hypo += c;
    else direct += c;
  }
  // normalise the amount of work by grid size so 5x5 and 8x8 are comparable
  const norm = Math.sqrt(Math.max(1, engine.grid.activeCount) / 36);
  let score = WEIGHT_TIER * r.maxTier + (WEIGHT_HYPO * hypo + WEIGHT_DIRECT * direct) / norm;
  if (!r.solved) score += 8;
  return Math.round(score * 100) / 100;
}

/**
 * The hardest technique and the hypotheticals carry the score; the length of
 * the routine chain only nudges it. (A long chain of easy steps is work, not
 * difficulty.)
 */
const WEIGHT_TIER = 1.0;
const WEIGHT_HYPO = 1.0;
const WEIGHT_DIRECT = 0.2;

// Star boundaries, read against the score's parts (max tier + hypotheticals
// + a fifth of the routine chain):
//   1★ only trivial/local steps       2★ placement, reach or one-look steps
//   3★ a short what-if                 4★ several short what-ifs, or one chain
//   5★ three chains, or one deep       6★ a deep what-if plus chains
//   7★ two deep what-ifs and more
// Minimal 6x6 puzzles land mostly at 2-5★, 8x8 at 4-7★.
const STAR_THRESHOLDS = [3.5, 5.5, 8, 10.5, 14, 18];
export function starsFor(score: number): number {
  let s = 1;
  for (const t of STAR_THRESHOLDS) if (score >= t) s++;
  return s;
}
