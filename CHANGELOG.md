# Changelog

Changes since commit `1a94530`:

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
