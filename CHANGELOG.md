# Changelog

## Unreleased (`feat/deduction-skills-walkthrough`)

### Added
- **Expanded Solving Guide (51 techniques across 19 rule groups)**: Added 31 new deduction techniques from the Glimmith deduction compendium (covering Cross-rule, Loopy, Bricky, Palisade, Rose Window, Gemini/Delta, Shape Bank/Polyomino, Area/Range/Precision, Mingle, Mismatch, Match, Solitude, Boxy, Non-Boxy, Size Separation, Inequality, Difference, Watchtower, and Compass) with 3-stage interactive diagrams in ZH/EN/KO while preserving the 20 existing tips unchanged.
- **Rule-grouped navigation & cross-skill jump buttons**: Grouped the Solving Guide into collapsible sections per rule with rule-group filter pills and clickable **Related skills** jump buttons inside each card to navigate directly between linked techniques.
- **Deduction-skill logical solver propagators (`src/engine/rules/*`, `src/engine/logical.ts`)**:
  - Added `TwoRegionRule` (`src/engine/rules/twoRegion.ts`) enforcing `two-region-diagonal` (2×2 checkerboard ban) and facial boundary cycle `two-region-boundary` (single arc per region on each boundary component) when clues force ≤2 regions.
  - Added `LoopyRule` 2-coloring parity DSU (`loopy-parity`), exterior-frame & internal hole anchoring, concave-corner transfer (`loopy-corner`), no-crossing 2×2 transfer (`loopy-no-cross`), and fence parity coupling (`loopy-fence`).
  - Added `BrickyRule` concave-corner 4-border prohibition (fixing frame/hole corners in both `BrickyRule` and `analysis.ts`), `bricky-size-sep` diagonal equal-area join, and `bricky-loopy` degree-0/2 propagation under Size Separation + two allowed sizes.
  - Added `WatchtowerRule` `watchtower-local` partition filtering (excluding 2-dot planar `[0,1,1,0]` checkerboards via the Jordan Curve Theorem), `FenceShapeRule` area/rotation/pairwise-conflict filtering (`fence-comp`) and adjacent 3-side `fence-deadend`, and `CompassRule` half-plane Manhattan span bounds, multi-compass strip compatibility, and bottleneck propagation (`compass-reach`).
  - Added `RoseRule`/`SolitudeRule` conflict-aware reachability, cut-edge `rose-bridge`, 2-edge-cut `rose-narrow-exit`, and `solitude-owner` unique-owner claiming; `DifferenceRule` discrete size-domain bitmasks (`difference-domain`), signed-offset chains, and parity DSU; `InequalityRule` transitive cycle prevention and chain area budgets; `BoxyRule` finite rectangle sets & `boxy-unique-owner`; `NonBoxyRule` size-3/4 shape pinning & Tarjan 3..5-cell rectangular `nonboxy-cavity`; `MatchRule` divisor/parity filtering & dynamic `CoreRule.pockets()` exact multiples; `MismatchRule` exact-size shape census & generalized naked-pair reservation; `MingleRule` small-shape sets & `mingle-merge`; and `CoreRule` `area-budget` clique deduction.
- **Skill-weighted difficulty rating (`SKILL_WEIGHT`, `difficultyScore`, `STAR_THRESHOLDS`)**: Reworked `difficultyScore()` and monotonic `overStarCap()` in `src/engine/logical.ts` using explicit per-skill complexity weights (`fixed-wall` 0.05 → `loopy-parity` 0.55 → `compass-reach` 1.10 → `lookahead` 1.50 → `bifurcation` 2.20–5.0) calibrated with 5-fold stratified cross-validation across all 1,229 official puzzles in `public/presets/betaller.json`:
  - **Logical solve rate**: 59.2% (727/1229) → **74.5% (916/1229)** (`Broken=0`, `WrongSol=0`), including `Zone3 / 1-tatami` (37% → 84%), `Zone3 / 3-vertex-radar` (24% → 76%), `Zone1 / 10-same-shape-no-touch` → 95%, and `Zone3 / 6-compass-main` (18% → 48%).
  - **1–7★ rating accuracy**: Exact star match **23.8% → 43.1%** (`40.8%` 5-fold CV); within ±1★ **57.0% → 85.4%** (`85.4%` 5-fold CV).
- Added unit tests for all new deduction skills and skill-weight monotonicity in `tests/deduction-skills.test.ts`.
- **Post-Completion Step-by-Step Logical Walkthrough (`src/engine/walkthrough.ts`, `src/web/walkthroughUi.ts`, `src/web/board.ts`)**:
  - Added `Logical Solution` (`#done-walkthrough`) option upon puzzle completion to inspect the full verified solution step by step (`buildWalkthrough` with localized explanations in `zh`/`en`/`ko`, search fallback when direct local deductions exhaust, and `TECHNIQUE_TO_LESSON` guide links).
  - Added canvas highlights in `Board.draw()` (`WalkthroughOverlay`) showing focused cells/components, supporting amber context borders/clue edges, target crimson borders, emerald join dashes + perpendicular bridges, and target vertex rings.
  - Added the Sudoku.coach-style interactive chatbox panel (`#walkthrough-panel`) with two-beat **Explain → Apply → Next** cycling, `Prev`/`|<`/`>|`/`Back to Board` navigation, clickable chat step history, keyboard shortcuts (`ArrowRight`/`Space`/`ArrowLeft`/`Escape`), and **"Open in Guide →"** links jumping directly to the matching lesson.
  - Added unit tests for technique-to-lesson coverage, step transition soundness across 21 official rule sets, stained-glass edge rendering (`playerStateFromEdges`), and HTML/UI wiring in `tests/walkthrough.test.ts`.
- **Walkthrough UX & Solving Guide Refinements (`src/engine/walkthrough.ts`, `src/web/walkthroughUi.ts`, `src/web/board.ts`, `src/web/tipCatalog.ts`, `src/web/tipScenes.ts`, `src/web/tipGallery.ts`)**:
  - Updated walkthrough apply phase (`phase === 'applied'`) to clear deduction overlays (`board.walkthrough = null`) so players see the clean board after each step.
  - Added full causal `ContradictionChain` tracing (`traceContradictionChain`, `explainContradictionChain`) and an interactive **Visualize Chain** (`wt-chain-btn`) frame stepper in `walkthroughUi.ts` highlighting hypothetical purple assumptions, intermediate deduced steps, and red rule conflicts in `Board.draw()`.
  - Batched consecutive same-skill simple deductions (`SIMPLE_BATCH_TECHNIQUES`) into single walkthrough steps instead of splitting repeated trivial moves.
  - Deduplicated the Solving Guide down to **43 unique lessons** (removing 8 overlapping entries including `combinedArea`, `pocketMerge`, `sizeChain`, `brickyCorner`, `voidCheck`, `loopyPending`, `loopyNoCross`, `rangeBounds`), stripped `01 ·`..`05 ·` title prefixes, and replaced all placeholder characters with authentic game clue canvas icons (`roseSymbolIcon`, `compassIcon`, `fenceDiamondIcon`, `palisadeIcon`, `inequalityBadgeIcon`, `differenceBadgeIcon`, `watchtowerBadgeIcon`, `edgeBadgeIcon`, `shapeIcon`).
- **Humanlike guide-first solver skills (`src/engine/rules/core.ts`, `shapes.ts`, `foreign.ts`, `index.ts`, `src/engine/logical.ts`, `src/engine/walkthrough.ts`)**: The solver now exhausts more Solving Guide techniques before falling back to if-else chains (lookahead/bifurcation):
  - `pocket-indivisible`: a sealed N-cell pocket that cannot hold two regions (every region must have area > ⌊N/2⌋, or no two allowed sizes sum to N) is filled by a single region, joining all its internal borders.
  - `pocket-exit`: a single-exit side of a pocket smaller than or equal to the minimum region area is joined (and its exit bridge joined when strictly smaller).
  - `reach-bridge` and sole-neighbor `forced-exit`: an open border whose wall would leave a region unable to reach its required area is joined; a region with only one compatible neighbor merges through all its open borders.
  - `shape-bank-geom`: Shape Bank boards without 2×2-containing shapes wall off the 4th corner of a 2×2, and straight runs are capped by the longest bank shape; Shape Bank and Gemini/Delta now reject merges that would violate markers (`mergeConflict`), including transitive `A ~gemini B ≠delta C` triangles, with tighter Gemini twin area caps.
  - Match: closed components of any size pin all regions, candidate sizes are restricted to divisors of the pocket GCD, and shapes are enumerated up to size 6. Mismatch + Non-Boxy pocket counting fixed. Compass: 4-way/axis upper bounds on region area and non-tight bottleneck `compass-reach`.
  - Added new skill weights to `SKILL_WEIGHT` (43 solver techniques), walkthrough names/reasons (ZH/EN/KO), simple-skill batching, guide links, and unit tests.
  - **1,229-puzzle official benchmark (2.5 s/puzzle)**: logical solve rate **74.7% → 77.0% (946/1229)**, `Broken=0`, `WrongSol=0`; difficulty within ±1★ **85.7%** (exact 42.1%). Biggest gains: Gemini 62.4% → 72.6%, Delta 70.7% → 80.8%, Inequality 69.4% → 76.4%, Range 73.3% → 77.7%, Non-Boxy 77.1% → 81.4%.

## v1.2.0 (since commit `f858172`)

### Fixed
- **Non-stacking border markers**: Prevented `gemini`/`delta` and `inequality`/`difference` clues from stacking on the same edge (`usedEdges`), alternating `inequality`/`difference` across edges when both are active.
- **Guaranteed requested cell-clue coverage**: Ensured every requested cell-clue kind appears at least once when there are enough regions (`clues.ts`), and deduplicated per-region watchtower candidate vertices.
- **Constraint-aware partitioning**: Enforced `noCross` (diagonal margins), `noRectangles`, `sizeSeparation`, `distinctNeighbours`, and `distinctShapes` in `loopyPartition`; enforced active constraints during small-region merging in `growPartition` and in `pairPartition`; fixed `hasBrickyCrossAt` 4-wall vertex detection, `tileWithHoles` `noCross` handling, `catalogBank` rectangle/random fallbacks, `shapeBank + mismatch` hole punching (`punchToAtMost`), and avoided forcing `distinctSizes` when `gemini` is active.

### Performance & Large-Board Generation
- **Faster core generator primitives**: Added O(|region|) Tarjan `findTips` for `roseSymbolCells`/`tipCount`, dead-pocket pruning and reusable shuffle buffers in `tilePartition`/`tileWithHoles`, reusable stamp/DFS buffers with incremental `isNiceAfterRemoval` in `mask.ts`, and lazily compiled fast checkers in `WitnessStore` (also filtering weakened clue candidates).
- **Large-board (`>= 12×12`) high-difficulty improvements**: Enabled `distinctSizes` up front for large non-`boxy`/non-`gemini` `areaNumber` boards, scaled per-attempt `minDeadline` with board area and `maxMs`, skipped doomed Stage 2 multi-clue/multi-wall chunks after Stage 1 direct pruning, prioritized 2+-clue regions first in Stage 2, and added a 24-node `probeAltSolution` DFS pre-check before the first `lookahead()` round (`logical.ts`).
- **Non-`areaNumber` large-board improvements**: Added a bounded solution-guided `checkPinned()` fast-path (`maxBifurcations: 2`, 400 ms), relaxed default `maxClues` to `0.62×` active cells on large `fenceShape` boards, and added an adjacent-distinct-shape fallback (`distinctShapesAdj`) for large `shapeBank`/`compass` boards.

## v1.1.0 (since commit `1a94530`)

### Added
- **Compass rule in puzzle generator & solver**: Added full constraint propagation (`CompassRule`), clue derivation (including partial-direction weakening and Solitude support), Generator UI checkbox, True Random support, and localized hints (ZH/EN/KO).
- **Puzzle timer & pause cover**: Added a top-left solve timer and **Stop** button; stopping the timer pauses the clock and covers the board with an opaque **"Timer stopped"** overlay and a **"Click to resume"** button (automatically stops when the puzzle is solved).
- **JSON puzzle export**: Replaced the broken link-copy share action on puzzle completion with a direct `.json` file export compatible with **Import local JSON pack**.
- **Rose Window limit raised to 5**: Increased the maximum Rose Window symbol count from 4 to 5 (`○ △ □ ☆ ◇`) and adjusted automatic region size bands for 5-symbol boards.

### Fixed
- **Fixed borders on edge-marker clues**: Every `difference`, `inequality`, `gemini`, and `delta` clue edge now always displays a fixed border across generated puzzles, official Betaller presets, and custom JSON imports.
- **`match` + `shapeBank` decoy shapes**: Generating with both Match and Shape Bank now always includes at least 2 shapes in the bank (adding decoy shapes) so the Match rule remains meaningful.
- **`match` + `non-boxy` allowed**: Removed the false contradiction between Match and Non-Boxy so puzzles can generate identical non-rectangular regions.
- **`match`-only generation guard**: Added a clear rule check requiring a companion rule when Match is selected alone (preventing trivial all-`1×1` non-unique boards) and stopped True Random from picking Match solo.
