# Changelog

## Unreleased (`feat/deduction-skills-walkthrough`)

### Added
- **Expanded Solving Guide (51 techniques across 19 rule groups)**: Added 31 new deduction techniques from the Glimmith deduction compendium (covering Cross-rule, Loopy, Bricky, Palisade, Rose Window, Gemini/Delta, Shape Bank/Polyomino, Area/Range/Precision, Mingle, Mismatch, Match, Solitude, Boxy, Non-Boxy, Size Separation, Inequality, Difference, Watchtower, and Compass) with 3-stage interactive diagrams in ZH/EN/KO while preserving the 20 existing tips unchanged.
- **Rule-grouped navigation & cross-skill jump buttons**: Grouped the Solving Guide into collapsible sections per rule with rule-group filter pills and clickable **Related skills** jump buttons inside each card to navigate directly between linked techniques.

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
