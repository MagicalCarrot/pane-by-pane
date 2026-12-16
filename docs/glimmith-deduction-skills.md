# The Artisan of Glimmith — Deduction Skills (Rule-Grouped Compendium)

Sources:

- [环纹奇偶染色技巧教学攻略](https://www.bilibili.com/video/BV1CrQUBgECk/)
- [常用技巧简易教学合集](https://www.bilibili.com/video/BV1XAdJB7EgR/)
- [围栏—从入门到精通](https://www.bilibili.com/video/BV1zWdSBLEqo/)
- [超强攻略 全谜题逻辑解法合订本](https://www.bilibili.com/video/BV1XCQLBfEMM/)

This is a skills-only reference. Deductions that appeared in several videos have been merged once under the rule they belong to. “Forest Path Entrance” (林间小径入口), “Castle Gate” (城堡大门), and “Hedge Maze” (树篱迷宫) are **region names, not rules**; their unique skills are folded into the relevant rule sections below (for example, Hedge Maze is entirely Compass teaching puzzles).

Rule names: 环纹 Loopy · 砖纹 Bricky · 围栏 Palisade · 玫瑰窗 Rose Window · 双生 Gemini · 异生 Delta · 形状池 Shape Bank · 拼块 Polyomino · 精确 Precision · 面积 Area · 范围 Range · 混合 Mixed/Mingle · 相异 Mismatch · 相同 Match · 独居 Solitude · 方块 Boxy · 非方块 Not Boxy · 同大不邻 Different-adjacent-sizes / 差异化 · 不等号 Inequality · 差值 Difference · 瞭望塔 Watchtower · 罗盘 Compass.

Unless a rule says otherwise, shapes may be rotated and reflected, and “area” means number of cells.

---

# Part I — Cross-rule fundamentals

## 1. A border always separates two different regions

Two cells on opposite sides of a drawn border can never belong to the same region, no matter how a connection is routed around the board. Conversely, whenever two cells are proved to be in different regions, draw the border between them immediately (the video's “second law of puzzle solving”). Forced borders are as valuable as forced joins: they block impossible shapes, routes, and area claims.

## 2. Forced expansion and forced sealing

If a region's current cells cannot yet reach its minimum area or required shape, every cell that every feasible extension must include is part of that region; every side through which it cannot extend is sealed. Repeatedly applying “expand or seal” propagates along board edges and around placed pieces.

Useful special cases:

- If the shape bank has no straight segment of length 3, any required branch of length 2 must stop; its far end is sealed.
- A 3-side 围栏 is a dead end: the region can leave only through its one open side, which caps reach in all other directions.
- When every allowed shape has the same maximum span, a cell near the board edge may be forced to turn in the only direction that still has room.

## 3. Placement enumeration and the common-intersection rule

For a constrained cell, list every legal placement of every allowed shape that contains it. Then:

- cells occurring in **every** surviving placement are certainly in that region — mark/join them;
- edges that are borders in every surviving placement are forced borders;
- eliminate a placement if it blocks another region from being placed, leaves an isolated cell or symbol with no valid owner, exceeds an area/range bound, or violates a shape rule.

This “find the common part (公共部分)” logic lets you make progress before the exact shape or clue owner is known. It is the workhorse of Shape Bank, Polyomino, Match, Boxy, and many mixed puzzles.

## 4. Area counting, remainders, and the unique-exit pocket

### 4.1 Basic area budgets

- **Total area = sum of region areas.** If the numbers already sum to the playable area, every cell is accounted for and no extra region or spare cell exists. Total area ÷ exact area = number of regions.
- **Subtract fixed regions and forced cells**, then fit the remainder into allowed sizes. A remainder that cannot be formed from the allowed sizes refutes the branch.
- **Mandatory growth:** a clue with minimum area `m` must keep growing until it has `m` cells; every cell that every legal size-`m` shape would include is forced. Sides through which it cannot reach `m` are sealed.
- **Budget against maximum reach:** count the most cells a region can still reach before walls, other regions, or same-value restrictions stop it. If reachable < required, it must escape another way; if required is only just above reachable, the boundary is forced. If exact area equals the local maximum, it must absorb every reachable cell.
- **Tight bounds:** compare total board area with the cheapest allowed grouping; if the minimum total already equals the board area, every lower bound is tight. Likewise if total area minus known regions leaves exactly enough for the remaining minima, all remaining cells are forced.

### 4.2 Unique-exit (half-closed) pocket principle

A **pocket** is a set of `p` cells whose only connection to the rest of the board is one exit cell/edge `e`. Examples: an L-shaped 3-cell corner, a 2×2 corner with a one-cell mouth, or a large block with one narrow neck.

**Lemma.** If every region must have area at least `m`, with `m ≥ p`, then all `p` pocket cells belong to one region. If `m > p`, that region must also include the exit `e` and at least `m − p` cells beyond it.

Why: a proper part of the pocket has fewer than `m` cells, so any region meeting it would have to grow out through the single exit. Two different regions cannot both use the same exit cell; they would merge. Hence only one region can meet the pocket, and it occupies all of it.

**Exact-area version.** If every region has exact area `A`, only the region containing the exit can cross the bottleneck; every other region in the pocket is a complete `A`-cell block. If the crossing region has `k` cells inside the pocket, then

`k ≡ p (mod A)`, with `1 ≤ k ≤ p`.

It therefore needs `A − k` cells outside through the exit. Example: a 35-cell pocket with exact area 3 gives `35 ≡ 2 (mod 3)`, so the exit region takes 2 cells inside and pulls in exactly 1 cell from outside; the other 33 cells form eleven closed 3-regions. If `p mod A ≠ 0`, the exit region must straddle the bottleneck.

**Application — deliberately create a pocket for contradiction.** Suppose a candidate edge is a border (sealed). If that would create a single-exit pocket whose size is at least the minimum area and would force a forbidden shape — e.g. a 2×2 region when the shape bank has no 2×2, or a shape already used under 相异 — the supposition is false. The edge is not a border; those cells must connect. This works with any forbidden consequence: wrong area, repeated shape, forbidden rectangle, stranded cell, or an over-large forced arm.

### 4.3 Removing fixed pieces and remainders

When some regions or single cells are forced, subtract them from the board. The remainder constrains which piece can straddle a bottleneck:

- 35 remaining cells with 3-area pieces leaves remainder 2: the two extra cells cannot join a 3-region.
- 17 dominoes cover 34 of 35 cells: the last cell must be the sole 1-region.
- 26 cells with 5-area pieces leaves remainder 1: the exit region pulls exactly one cell outward.
- A 2×4 pocket with exact area 3 has six cells inside its rim, so it must take one cell from outside.

## 5. No stranded cell and no closed-off void

After every tentative placement, check the leftover space. A placement that creates an empty cell or small pocket with no possible region/symbol owner is wrong. This “single-cell bomb” test repeatedly decides between two placements.

Also reject any region cut off from its required symbol(s), forced to contain two symbols that may not share a region, or forced into a shape/rectangle forbidden by the active rules. A 2×2 pocket under Not Boxy or certain Mixed pools is a common instant contradiction.

## 6. Bookkeeping and search discipline

- Draw every border you have proved; do not rely on memory, especially for 围栏 and shape requirements.
- Use the same color for known-same-region cells even when their connecting path is not yet known.
- When absolute color, parity, area, or shape is unknown, use placeholder labels and propagate equal/opposite relations first; anchor them later.
- Start from the most constrained cell (few placements, corner, narrow tip). Prefer a start whose few options propagate far.
- After every placement, rescan for newly forced borders, newly formed junction patterns, and new pockets. Cascades are often longer than the initial deduction.
- Small bounded casework is acceptable when the remaining orientations are few and wrong branches die quickly; test the rarest orientation or the most constrained cell first.
- Use symmetry (mirror/rotation) to reuse one half's refutation when the board and clues are symmetric.
- Do not rely on uniqueness of the solution as a given; prove alternatives impossible by contradiction.

## 7. Two-region theorems (boundary and diagonal)

These apply whenever the whole board — or any clearly closed local sub-board — is known to have **exactly two regions**. Sources: 玫瑰窗 with exactly two symbols; two area clues whose sizes sum to the whole playable area; any other rule forcing exactly two regions. They apply on arbitrary shapes, including holes and concave corners; apply per boundary component.

### 7.1 Boundary formula (双区域边界定式)

On any one boundary component, each region touches the boundary in **at most one contiguous arc**. Thus the boundary consists of at most two color runs, such as `AAAA BBBBB`, or only one run. A pattern `AAAA BBB AAAA` (A–B–A) is impossible.

Why: if A appeared in two separated boundary arcs, A's two parts must connect through the interior, cutting the intervening B boundary segment off from the rest of B; then B cannot be connected. Whichever color connects first cuts the other.

Use: if a boundary cell is known to join an existing boundary run, it cannot have another-color boundary cells between it and the run. If the boundary starts A then B, it cannot switch back to A. With holes, apply the rule separately on each boundary component.

### 7.2 Diagonal formula (双区域对角定式)

An interior 2×2 checkerboard of alternating regions is impossible:

```text
A  B
B  A        ← forbidden with only two regions
```

Equivalently, `A B / ? A ⇒ ? = B`; if one diagonal pair is the same color and one cell of the other diagonal is the opposite color, the fourth cell must also be the opposite color. Symmetric for rotations/color swap.

Why: with only two connected regions, both colors would need to connect across the central vertex; their connections would have to cross in the plane.

### 7.3 Consequences

- Two-region puzzles have **no 4-way crossings anywhere** (equivalent to a free 砖纹 restriction), even when 砖纹 is not printed.
- If 环纹 is also active, T-junctions are already forbidden, so every boundary vertex has degree 0 or 2; boundaries are disjoint simple loops.
- When the two-region situation is combined with 环纹 coloring, each color is one whole region (all Blue cells connected, all Yellow cells connected), not merely a parity class.
- The boundary formula is also valid for two congruent regions under 相同 as long as their connectivity is established.

---

# Part II — Rule-by-rule skills

## 环纹 (Loopy)

Rule reminder: the number of boundary segments meeting at every grid vertex must be even — 0, 2, or 4. A T-junction with exactly 3 is forbidden. The board frame and fixed obstacle edges count as boundary too.

### Coloring model

Under 环纹 every region can be painted with one of two colors so that regions sharing a border have opposite colors; crossing a border flips color. Conversely, adjacent cells of the same color are necessarily the same region, and adjacent different colors are separated by a border. Use Blue/Yellow (or any two colors); the names are arbitrary and swapping both globally changes nothing.

**Why it works:** the boundary drawing has only even-degree vertices, so every boundary component is an Eulerian closed walk and every closed walk crosses borders an even number of times. In graph terms, the planar dual of the region adjacency graph is bipartite. A consistent two-coloring always exists and is a complete alternative representation of a valid 环纹 division.

### Setup

1. Fix the regions touching the **outer frame** of the board as Blue. On an irregular board, propagate around boundary corners (see below) until the whole outer layer is Blue. Do **not** automatically paint cells around an internal hole Blue; they can be either color, with only local relative parity fixed.
2. Whenever a different-region relation is known, color the neighbor opposite. Whenever adjacent cells have the same color, merge them: no border.
3. Continue with area/shape/connectivity constraints whenever color alone stalls.

### Core deductions

- **Same color = same region.** If two edge-adjacent cells share a color, they must belong to the same region. Do not draw a border between them; join them in area/shape tests. Adjacent different colors force a border. (Non-adjacent same-colored cells may still be different regions of the same parity.)
- **Opposite-color propagation.** Any clue that proves two regions differ gives opposite colors; crossing any known border flips parity. Propagate through the board.
- **Boundary-corner parity transfer (环纹 only).** At a concave corner where three quadrants are playable and one is outside/obstacle, the two playable cells diagonally opposite across that corner have the same color; the third (notch) cell may be either. At the corner vertex there are two frame segments and two possible internal edges. If exactly one internal edge were a border, there would be 3 border segments (forbidden T); so either both internal edges are borders or neither. In both cases the diagonal cells match. This lets you fill an irregular outer layer Blue.
- **Interior-corner transfer (requires no crossing).** If a 2×2 block is `A B / B ?`, then `? = B`; if `?` were A, all four edges around the central vertex would be borders (a 4-way crossing). Apply only when crossings are forbidden: **砖纹 is active**, or the puzzle has exactly **two regions**. Without one of those, `?` may be either color; boundary/hole corner transfer remains valid without 砖纹.
- **Combine with area/shape/symbol clues.** Once adjacent same-color cells merge, area clues apply to that connected component. If a region reaches its required size, all remaining adjacent cells must be opposite; if one more cell of color C would exceed the maximum, it cannot be C. If a color component is too small with one exit, that exit must be the same color. Reject a color hypothesis if it makes the region unable to reach its range, gives an impossible shape, makes a rectangle under 非方块, violates Gemini/Delta, isolates a required symbol, or merges symbols that must be separate.
- **Pending parity (待定奇偶性法).** When a local cluster has no anchored absolute color, introduce placeholder colors (e.g. Purple for the unknown parity, Red for its opposite) and treat them as normal colors under every rule. A common trick: color the unknown core Purple and its surrounding ring Red, then fill the ring by corner propagation. Once any cell in a placeholder class is forced to a real color by area/shape/connectivity/anchor, relabel the entire class at once (Purple=Yellow, Red=Blue); alternatively, assume one mapping, derive a contradiction via area/shape clues, and use the opposite. This works because only equal/opposite parity matters and each parity component has a global flip symmetry.
**Pitfalls:** Blue/Yellow are parity labels, not official colors; same color implies same region only for adjacent cells; internal holes are not automatically Blue; do not apply interior-corner transfer without 砖纹 or a proven two-region situation.

---

## 砖纹 (Bricky)

Rule reminder: **no grid vertex may have exactly four region-border edges meeting**. A T-junction of three borders is allowed. Bricky forbids 4-way crossings; 环纹 forbids 3-way T-junctions.

### Skills

- **Complete “ladder” (梯纹) structures immediately.** A partial corner/border configuration that would otherwise force four meeting borders demands its missing side be present/absent and often forces adjoining cells to be same or different regions. Rescan for newly formed ladders after every placement; completing one creates more ladders and area deductions.
- **Reject orientations that complete a crossing.** If placing a 1×1, S/Z, or other shape leaves diagonal neighbors that must remain separate, closing that corner would create a forbidden 4-way crossing; reject the orientation before deeper area counting. Allowed T-junctions remain legal, so do not ban diagonal contact or T-junctions in plain 砖纹.
- **Bricky + large shape pools/areas.** Enumerate area divisors/shape candidates, then prune by whether a placement forces a 4-way crossing or a sealed pocket. Keep a shape/area ledger when shapes are used once; after each branch, rescan newly formed ladders and cavities.
- **Bricky + 差异化 (different adjacent areas) — global corollary.** Diagonally adjacent cells known to have the **same area** must belong to the same region: if they were different regions, 差异化 would force the other two cells to be different areas too, and the four sectors around the vertex would require a crossing. Contrapositive: diagonally adjacent cells known to be in different regions cannot have the same area. More generally, two same-area regions already known to be different cannot be orthogonally or diagonally adjacent, so an equal-area region is barred from the entire 8-neighborhood of the other.
- **Bricky + 差异化 + areas restricted to {4,5} — effective Loopy.** At an interior vertex, 3 border edges would make the three surrounding regions pairwise adjacent; with only two allowed sizes, two would have equal area, contradicting 差异化. Four edges violate 砖纹. Hence every interior vertex has degree 0 or 2 only — boundaries behave like disjoint loops (“内部只有环纹”). This stronger property belongs to that combination, not plain 砖纹.
- **Bricky + 差异化 + area range {6,7} (AB appendix).** The same pigeonhole argument gives interior boundary degree 0 or 2. Thus boundary lines never end inside the board and always separate a 6-region from a 7-region; a line cannot run far without enclosing an over-7 region. Proof techniques: guess a necessary bottleneck and prove it must exist; test the direct shortest route first (detours only enlarge); force an over-large region to touch a hole or the outer border; avoid merging two forced groups that would exceed area 7 by extending a boundary region; use symmetry to reuse refutations; prove “must” via contradiction when assuming one escape route absent forces another; propagate with corner forcing and area budgets.
- **Deliberate edge-closing to manufacture a contradiction.** Assume a candidate edge is a border; T-junctions then force extra cells (“补格”). Kill the branch with a pool limit (two T's demand a third cell that the pool cannot supply), a forbidden rectangle, a forced 2×2, or a 4-way crossing. Therefore the edge is not a border; those cells connect. The same works with a shape/orientation that forces a crossing.
- **Seal edges proactively under shape pools.** Every length-2 piece should have its borders closed immediately; otherwise forced T-cells are missed. Filled T-junctions reveal new forced cells.
- **Area/count budgets.** Total area pins leftovers: e.g. seventeen 2-regions use 34 of 35 cells, leaving one cell that must be the only 1-region (the one no 2-region can reach). When every remaining region is a domino, each corner forces at least one diagonal cell to join its region.

---

## 围栏 (Palisade)

Rule reminder: a 围栏 clue tells you the border status of **that one clue cell's four sides**, not the shape of the whole region. The symbol may be rotated (all rotations are valid). The cell is still part of a larger region through every side left open. Always draw the borders that are known; unmarked fence requirements are the main source of visual mistakes.

### The six clue types

| Clue type | Meaning on the clue cell | Local consequence |
| --- | --- | --- |
| **0 sides** (十字/无边) | no side is a border | clue + all four orthogonal neighbors are the **same region**; minimum local size 5 |
| **1 side** (单边) | exactly one side is a border, three open | clue + three open-side neighbors are one region; the bordered-side neighbor is a different region; minimum local size 4 |
| **2 adjacent sides** (L / 拐角 / 拐弯) | two consecutive sides are borders, two consecutive open | clue + two open-side neighbors are one region; the two border-side neighbors are different regions (they may or may not be the same as each other); minimum local size 3 |
| **2 opposite sides** (对边 / 平行 / 直线) | two opposite sides are borders, two opposite open | clue + the two open-side neighbors are one region; the two border-side neighbors are different regions; minimum local size 3 |
| **3 sides** (三边) | three sides are borders, one open | a dead end with only one exit; the three border-side neighbors are different regions; minimum local size 2 |
| **4 sides** (四边) | all four sides are borders | clue is a single-cell region |

### Single-clue propagation

- **0-side / 4-side:** 0-side joins the clue to all four neighbors; 4-side isolates the clue as a 1-cell region.
- **1-side:** immediately join the clue to its three open-side neighbors and mark the fourth side bordered. If two orthogonal neighbors are already known to be in the same region, that region cannot be the lone border-side neighbor, so the clue joins it. Most common: an L-shaped group of neighbors is already connected; the clue next to that corner joins it.
- **3-side:** an entering known region arm fixes the unique open side and seals the other three. If two neighbors already belong to the same region, the clue must be different from that region (only one neighbor can be on the open side). The clue is a dead end: a region entering it cannot leave through another side.
- **L (2 adjacent):** a known border side forces the opposite side open (an L must branch perpendicular to its border); a branch entering from one side forces the opposite side closed (an L cannot go straight through). Two consecutive sides open, two consecutive closed; knowing one side leaves two mirror orientations but fixes the opposite side.
- **Straight (2 opposite):** one known border fixes the opposite border and makes the perpendicular sides open; a branch entering one side fixes the straight axis (opposite side open, two perpendicular sides bordered).
- **General fallback:** every clue has only 2 or 4 rotations. Test those tiny orientation sets and reject any orientation that forces known-different regions to merge, separates known-same cells, collides with a known border, or makes a region continuation impossible.

### Local combination templates (围栏组合定式)

- **1-side + straight clue placed diagonally:** one orientation of the 1-side clue would force its three branches into the straight clue's necessary branch directions; neither horizontal nor vertical straight orientation can accommodate them. That orientation dies, forcing the 1-side branches away from the straight clue. Rotate the whole template with the clues.
- **Two 1-side clues placed diagonally and known to be in different regions:** each needs three open branches; branches pointing into each other's necessary space are eliminated, forcing both clues' branches away from the collision.
- **L clue near fixed cells:** if an L-orientation would force two already-different regions to become one region (or connect them), that orientation is impossible; the L must turn the other way. Also reject when a nearby straight clue would become unplaceable in either axis.
- **Parallel straight clues:** a row/column of adjacent straight clues has only two global possibilities — **all horizontal** or **all vertical**. Test them as a whole; one orientation will make adjacent branches conflict or make a nearby L unable to turn. This is a strong “try the two global states” template.
- **Chained L clues (staircase):** an L clue whose branch enters the next L clue fixes that clue's orientation; the next then closes its opposite side and forces a branch onward. The whole staircase propagates until a clue without the L pattern is reached. Pairs of adjacent L clues transmit branches the same way.
- **Hidden area cost when joining a region:** a single-edge fence adds at least **two extra cells** beyond the clue; an L or straight fence adds at least **one** extra cell; a three-edge fence can be only two cells including the clue. Before joining a known component to a fence, add these mandatory cells: if that exceeds the exact area cap, the join is impossible and the edge is a border.

### 围栏 + area / connectivity

- **Two 1-side clues cannot merge under exact area 5:** together they would force at least 6 cells. (For other exact/minimum areas, recompute the local lower bound.)
- **Test a proposed connection first:** if joining a component to a fence clue adds the clue's required neighborhood and exceeds the maximum/exact area, the connection is impossible. The video's exact-5 example: a component that would connect to an L-fence must add the L's extra branch and exceeds 5.
- **Dead-end reachability:** a 3-side clue is a dead end, so cells next to dead ends can expand only into those limited arms. Count the maximum reachable cells without crossing a border. If even taking all dead-end arms cannot reach the minimum area, the region must escape in another direction; if the exact area equals that local maximum, it must absorb all those cells. Example: with exact area 5, a cell whose four neighbors are all 3-side dead ends must take itself plus all four dead-end branches, fixing the entire region.
- **Adjacent three-edge fences cannot be one region** when minimum area ≥ 3: together they contribute only two cells. More generally, two dead ends meeting cannot grow; their exits must go elsewhere.
- **Fixed expansion count:** every fence type forces a fixed number of local cells; compare with the component's known partial area long before drawing all borders. The same reasoning works with connectivity requirements, not only numeric area.
- **围栏 + Match (same-shape pairing):** fence borders only separate regions the same-shape pairing does not require; a fence that isolates a symbol from its only matching partner or forces two identical shapes to touch is invalid. For two congruent regions, cells without a fence edge (0-side clue cells) must correspond position by position; outer-border-touching cells cannot be such fence-free cells. Match the pattern of fence-free cells, not just the outline.
- **围栏 + shape pools:** the fence template can force a whole footprint (e.g. a single-edge fence implies a T/cross local template, so a square region containing it has that cell at a side midpoint). Shape pools lacking straight length 3 seal fence extensions immediately.

### 围栏 + two-coloring

Valid when (a) the whole board or a local region is known to have exactly **two regions** (Rose Window with two symbols; two area clues filling the board), or (b) **环纹 Loopy** is active. Some advanced patterns require the stronger no-crossing property: **two-region OR 环纹 + 砖纹**; plain 环纹 alone is not enough for those.

Let **C** be the clue cell's color and look at its four orthogonal neighbors:

| Clue type | Neighbors' colors | Clue cell's color |
| --- | --- | --- |
| 0-side | all four equal C | C |
| 4-side | all four equal the opposite color of C | C (alone) |
| 1-side | three equal C, one equal opposite C | C = the majority color |
| 3-side | three equal opposite C, one equal C | C = the minority color |
| L (2 adjacent) | two adjacent neighbors equal C; the other adjacent pair equals opposite C | C = the open-side pair's color |
| straight (2 opposite) | one opposite pair equals C; the other opposite pair equals opposite C | C = one of the two pairs (rotation decides which) |

Consequences:

- **1-side:** if any two neighbors share a color, that color must be C (the three-neighbor majority); if two known neighbors differ, the other two are both C and hence same-colored. The unique opposite-colored neighbor sits across the bordered side. Once C is known, that neighbor identifies the bordered side.
- **3-side:** if any two neighbors share a color, they must both be in the three-neighbor wall group, so C is the opposite color; the two remaining neighbors both equal C. The lone same-color neighbor sits across the open side.
- **L:** directly opposite neighbors always have different colors; the four neighbors split into two monochromatic adjacent pairs of opposite colors. C follows the two open-side neighbors.
- **Straight:** directly opposite neighbors are always the same color; the two opposite pairs are opposite colors. If any one neighbor color is known, all four neighbors are immediately fixed; C itself still depends on which straight orientation is chosen.
- **0-side / 4-side:** 0-side all four neighbors share C; 4-side all four neighbors are opposite C.
- **Diagonal / chain transfer from 1-side and 3-side clues:** the four neighbors always form a 3+1 color split. Among the four corner pairs of adjacent neighbors, two pairs are same-colored and two differ, alternating around the clue. Knowing equality/difference of one adjacent pair determines the others: a differently colored pair forces the opposite pair to be same-colored and vice versa. Chaining these relations from clue to clue gives the advanced “diagonal color propagation” used when the clue cells' own colors are unknown.
- **L/straight chains:** L clues transmit colors around corners; straight clues act as local color amplifiers (one neighbor color fixes all four). A clue's own color often stays unknown (especially straight/L until rotation is fixed), but its neighbors can still be colored — do not wait to know the clue color before propagating.
- **Advanced patterns requiring two-region or 环纹 + 砖纹:** 2×2 interior-corner transfer is available (`A B / B ? ⇒ ? = B`). The video's “33 diagonal” pattern (two 3-side clues diagonally placed) and adjacent 3-side clue patterns work by testing fence orientations and forbidding any orientation that creates a 4-way alternating crossing; the other border/branch configuration is forced. The adjacent 3-side pattern has one exception: the two cells between them form a 2-cell same-region island; the pattern is valid only when that exception is ruled out.

---

## 玫瑰窗 (Rose Window)

Rule reminder: every region contains **exactly one of each symbol type** appearing in the puzzle. Therefore a region can never contain two symbols of the same type, and a region must reach a symbol of every type it currently lacks. With exactly two symbols total, the board has exactly two regions (use the two-region theorems, Part I §7).

### Skills

- **Adjacent equal symbols must be separated.** Two edge-adjacent symbols of the same type cannot be in one region; draw a border between them. Different symbol types may share a region and usually must.
- **Symbol ownership by reachability.** A cell or partial region must connect to exactly one symbol of each type. If only one compatible symbol of a needed type is reachable after accounting for borders and other regions, that connection is forced; if two same-type symbols can only be reached through the same cells, one ownership is eliminated.
- **Planarity / non-crossing routing.** Two regions cannot cross. If assigning symbols to two regions would require crossing paths in the plane, that assignment is impossible; swap the ownership. This repeatedly decides which symbol belongs to which region.
- **No isolated unsymboled region.** Every cell belongs to some region; a candidate route that leaves a pocket or single cell with no reachable required symbol is impossible.
- **Distance / shape reach limits.** Each allowed shape or area limits how far a region can reach from a start cell. A symbol beyond the maximum possible step count or in a direction the shape cannot travel cannot belong to that region. In pentomino boards the video bounds the maximum reachable Manhattan distance of each shape.
- **Narrow-exit counting.** If a pocket contains `k` symbols of a type and its exit is only `w` cells wide, at least `k` distinct regions must pass through the exit (one symbol of that type per region); each needs its own exit cell, so `w ≥ k`. When `w = k`, every exit cell belongs to a different one of those regions and each carries a distinct symbol type, fixing many routes.
- **Stub / symbol-set accounting (large multi-symbol puzzles).** Treat each partial region or “stub” by the set of symbol types it already contains. A region may combine only stubs with disjoint symbol sets (no duplicate type), and its union must eventually cover all types. Count how many missing symbol types exist, how many single-symbol stubs remain, and which pairings are possible (2+2, 2+1+1+1, etc.). Combine with non-crossing and adjacency to force pairings. In the final large puzzle, a wide exit and count of 15 two-symbol stubs force a specific partition into 2+2 pairs plus single-stub groups; symbol counts rule out the too-small branch count.
- **One-to-one pairing counts.** If the number of target Rose symbols equals the number of remaining shape pieces/pieces-to-place, each piece pairs with exactly one target symbol and all cells unreachable by any piece belong to a single leftover region.
- **Extreme-width argument.** If an exit is wider than the minimum number of regions implied by the symbol count, test whether extra regions are possible; symbol counting (each region needs every type, duplicates forbidden) can rule out the too-small region count and force more branches.
---

## 双生 (Gemini) and 异生 (Delta)

Rule reminder: a Gemini clue says the two regions touching its edge have the **same shape**; a Delta clue says they have **different shapes**. Shape identity allows rotation/reflection as the game does.

### Skills

- **Clue = equality/inequality of shape labels.** With a small shape pool, label each shape candidate and propagate along the clue graph: Gemini copies the shape label to the other side; Delta excludes it. With only two possible shapes this is binary parity: Gemini = same label, Delta = flip. Chains of clues propagate shape identity over long distances.
- **One cell touching both a Gemini and a Delta clue:** the two neighboring regions across the cell must have different shapes, so they can be separated/identified accordingly. A cell between two Gemini clues shares shape with both; between two Delta clues it differs from both. One Gemini + one Delta pointing at the same region immediately gives two regions that must differ (and fixes labels if each has only two candidates).
- **Candidate-set propagation.** Track each region's possible shapes. Gemini intersects the two sets (the shared shape must be possible for both); Delta removes the other region's shape from the candidates when one is fixed. Once a candidate set is a singleton, propagate that shape through all Gemini/Delta edges.
- **Shape equality with geometry.** Gemini regions must have identical dimensions and silhouette, including the same protrusions/corners. If one region has a fixed bulge or extra cell, its Gemini partner must contain the same feature. A partner without room for that feature is impossible; a Delta partner must avoid it. This geometric matching often decides placements before label propagation.
- **Local contradiction via both symbols.** Assuming a cell belongs to a particular region can force two regions to be both Gemini-equal and Delta-different, or force equal-shape regions to touch where another rule forbids it. Eliminate that assignment.
- **Area/partition with Gemini/Delta.** Use the shape pool's areas to list area partitions (e.g. remaining area 10 = 5+5 only; 16 = 5+5+3+3 only), then let Gemini/Delta decide which pieces occupy which parts. A region's shape constrains its twin's size and footprint.
- **Twin area parity.** Gemini pairs have equal area, so two twin regions contribute an even total; an odd total in a closed area containing only twin pairs is a contradiction. Propagating a known area across a Gemini link tells the partner's area; minimum expansion and separation then produce new forced values.
- **Twin congruence by orientation.** For identical shapes, test the orientation classes (translation, left-right mirror, up-down mirror, 180° rotation). Board symmetry and extra cells can rule out several classes at once. A twin must contain the same distinctive substructure (width-five section, short L-arm); if the partner cannot contain it, reject.
- **Delta in Mixed/pools.** A Delta neighbor must avoid the shape; when only a non-rectangular shape is left under Not Boxy, or only the 3-cell L remains under a restricted pool, the Delta edge fixes the partner's shape.

---

## 形状池 (Shape Bank) and 拼块 (Polyomino)

Rule reminder: every region is a polyomino allowed by the given shape bank/pool (rotations and reflections as the game permits); copies may repeat unless another rule (Mismatch, Mingle, etc.) restricts them. With exact area, the allowed shapes are all free polyominoes of that area.

### Shape names used by the videos

- Area 3: **I** (straight triomino), **L** (3-cell L).
- Area 4: **I, L, T, S/Z, O** (2×2), J (mirror L under reflection).
- Area 5: **F, I, L, N, P, T, U, V, W, X, Y, Z** (free pentominoes).
- Larger named shapes appear (hexominoes, 3×3 minus a corner, etc.); you rarely need the full 35-hexomino list — know the pentominoes and the shapes actually in the puzzle.

### Skills

- **Placement enumeration + common intersection.** For a constrained cell, list every legal placement of every allowed shape containing it. Keep only those leaving the rest tileable. Cells common to all surviving placements are certainly in that region; borders common to all are forced. This is the workhorse of the whole family.
- **Read the bank's common geometry before placing.** Ask what every allowed shape has in common: all stems/arms have length 3; no shape has a straight run of 3; all pieces are built from 2×2 blocks; every shape has a T-shaped or hook-shaped core; maximum horizontal reach is 3; all pieces are staircase-like; etc. A common feature can be forced at a cell even when the exact shape is unknown, and non-common directions are sealed. Examples: staircase pools with no straight length 3 force every opening to bend; pools with only big L/T shapes force arms of length 3 or 5; a lone shape always containing a T forces that T at every branch.
- **Eliminate a placement because it blocks another piece.** A locally legal placement that occupies the only possible seat of another required shape is impossible. Symmetrically, once a placement is forced elsewhere, cells it does not contain cannot belong to it. If a remaining region cannot be any shape in the pool, the current branch is dead.
- **Holes and single-cell voids.** Any placement/extension leaving a stranded single cell or a non-tileable small void is wrong. Some pieces must enclose a board hole; test which hole/corner placement avoids voids.
- **Area partitions and remainders.** For leftover area, list possible sums of piece areas (8 = 4+4 or 5+3; 26 = five 5s + 1; 35 = eleven 3s + 2; 9 = 4+5 or 3+3+3). Rule out partitions whose leftover shape cannot fit; remainder cells cannot be swallowed by a piece of the main size.
- **Forced-extension / dead-end propagation.** A bar or triomino blocked sideways must lie the other way, and if blocked at one end must extend at least one cell the other way. Applying this repeatedly cascades across the board. A 3-cell end exists only horizontally if its column is too short; a four-cell edge must lie in its row or column, the other orientation ruled out by length. If all shapes have a maximum run/height, a cell at the edge may be forced to turn.
- **One-of-two shared-cell argument.** If a short arm must hit one of two cells A or B, and in either case the other cell is covered by the perpendicular arm, then exactly one of A, B belongs to each of the two pieces. Use this either/or to force neighboring placements.
- **Seal-and-count contradiction.** Pretend to close a seam to create a half-closed pocket: compare its cell count with piece sizes. If the pocket would force a single forbidden shape, needs a piece that does not exist, or counting forced arms inside exceeds its area (e.g. 9+9+4 = 22 > 21), the seam cannot be closed — the region must connect out. (General pocket lemma: Part I §4.2.)
- **Path reinterpretation.** Some shape banks (e.g. a 3×3 block with one entering notch and one exiting bulge) can be read as directed path pieces; the puzzle becomes “visit every cell with paths/loops”. Look at entry/exit on the four sides, degree constraints, and corridor connectivity.
- **Shape inventory when each piece can be used once.** Track used shapes; reject any placement that repeats one; when the total area equals the sum of all available shapes' areas, each must occur exactly once. This merges naturally with Mismatch and Match.
- **Search order.** Start from the most constrained cell/tip or the rarest piece/orientation. After placing a piece, check all adjacent cells for voids, forced ends, and newly impossible placements. Do not forget reflection when the rules allow it.

---

## 精确 (Precision)

Rule reminder: every region has exactly the stated area; any free polyomino of that area allowed by the other active rules may be used.

### Skills

- **Explicit shape dictionary by size.** See the shape names under Shape Bank. For area 3 only I/L; area 4 only I/L/T/S/O; area 5 the twelve pentominoes. Use the names when propagating Gemini/Delta or Mingle shape rules.
- **Half-closed pocket count.** Apply the unique-exit lemma (Part I §4.2). A single-exit pocket whose count is not a multiple of the exact area forces the exit region to take a fixed number of cells inside and pull the remainder outside; if the remainder is zero, the exit region can close inside. This decides borders at the mouth.
- **Area remainder / divisibility after a proposed placement.** After tentatively fixing a region, the leftover area must be divisible by the exact area (or decomposable into allowed exact-area regions). A proposed placement leaving an area not divisible by the exact area is impossible. When divided by exact area, the remainder (if nonzero) belongs to the region straddling the bottleneck; remainder 1 means the crossing piece has one cell on one side and must grab the rest on the other.
- **Region count from total area.** Total playable area ÷ exact area = number of regions. Use that count with symbol counts, Gemini chains, or shape-pool counts (e.g. 40/8 = 5 regions; 32/16 = 2 regions → two-region theorems).
- **Reachability within remaining area.** A region with `r` cells left can reach only cells within its remaining step budget. If a target cell is farther than `r` or every path crosses a border, eliminate that region candidate. Use this for both colors in two-region puzzles.
- **Mandatory-growth test.** A clue with exact area `A` that currently has fewer than `A` cells must extend; every cell common to all legal size-`A` completions is forced. If only one completion exists, the whole region is fixed.
- **Candidate-set elimination via Gemini/Delta.** Combine each cell's possible shapes with the equality/difference relations; when every candidate for a cell would violate a relation or strand a cell, force it.
- **Two-region case.** When total area = 2 × exact area, the two-region theorems apply. Example: a 32-cell board with exact area 16 has exactly two regions; use boundary-run and no-checkerboard formulas, then test color placements by whether one region would exceed 16.

---

## 面积 (Area)

Rule reminder: area numbers constrain regions' sizes (exact, minimum, maximum, or ranges depending on the clue style). Apply the general area-budget rules from Part I §4 throughout.

### Skills

- **Area budget first.** Total playable cells = sum of region areas. If the given numbers already sum to the board, every cell is accounted for — no extra region or spare cell exists. If a region currently has fewer cells than its number, the difference must come from outside through its available opening.
- **Minimum-cost allocation.** Compare total board area with the minimum area required by the allowed grouping. In a 4/5/6 example the cheapest pattern uses 30 of 32 cells, leaving slack 2; any alternative costs ≥4 extra and is impossible. Choose the grouping(s) with the right total, then place.
- **Reach envelopes.** Count the maximum cells a region can reach before hitting a wall, another region, or a same-value restriction. If max reachable < required, it must use another exit; if required is only just above reachable, the boundary is forced. A 7-region with only 8 reachable cells can give up at most one; one with only 6 reachable must expand elsewhere.
- **Area arithmetic from the outside in.** Subtract known regions and forced single cells; the leftover must be tiled by remaining sizes. Use divisibility/parity (an odd leftover cannot be made only of 2s).
- **Sealed-pocket counting.** Use the unique-exit modular count (Part I §4.2) in both directions: the count inside a piece plus the outside cells it must pull through its mouth determines its boundary.
- **Area + connectivity.** A region of given area must stay connected and reach its clue symbol; a detour consumes area budget, so an overly long route is impossible even if geometrically reachable. When areas sum to the board, placing pieces is equivalent to keeping every remaining cell connected to its number; pack tightly against edges to preserve connectivity.
- **Must-take cells (pair/triple coverage).** Prove that each region or piece must claim at least one cell of a chosen pair/triple; a rival cannot monopolize all of them. This forces placements without full enumeration and is a common large-puzzle shortcut.
- **Aggregate quota across a cut.** If a large region touches many marked boundary pairs, each pair must have at least one outside cell. If the number of pairs equals the outside-area quota, exactly one cell per pair is outside and every unmarked cell is inside. Grow outward from that alternating pattern.
- **Twin / pair area reasoning.** Gemini regions have equal area, so two twin regions contribute an even total; an odd total in a closed twin-only area is impossible. Propagating a known area across a Gemini link gives the partner's area; minimum expansion and separation create new forced area values.
- **Topology as area routing.** Long regions act as walls: two other regions that must connect across the board have to pass on opposite sides of the wall. Once routing is known, leftover area deficits pinpoint the last cells. Some large-area puzzles are essentially connectivity/topology puzzles with an area label.
- **Area + Rose Window.** A Rose Window region may have a plain area matching its symbol count (e.g. area 4 with four symbols), or contain two Gemini-paired area clues; each pair must match equally. Test candidate pairs by whether the route would pass extra symbols or strand a required one.
- **Rectangle partitions with area clues (Shikaku) + 差异化.** Used in the “Castle Gate” sets: regions are rectangles whose area equals their clue, and touching rectangles cannot share the same area. Enumerate factor pairs (e.g. 72→24 or 36; allowed small rectangles from 1×n, 2×n, 3×3/3×4), use row/column spans to fix orientation, and eliminate rectangles that force two equal-area neighbors. An enclosed rectangle may have to be one piece (e.g. a 2×2 cannot split into two 1×2s when 差异化 forbids equal adjacent areas).
- **Uniqueness via extremes.** For a large region, test the alternative to the obvious placement: grow it to its minimum then maximum feasible size, check factor pairs, use the two-region boundary formula to exclude an alternative spanning too many boundary fragments, then kill the last with width bounds.
- **Practical caveat.** When area numbers are huge or the board is very open, intuition-first packing plus exact-area checks may be faster than a full uniqueness proof; the compendium notes some large-area puzzles are essentially bounded enumeration.

---

## 范围 (Range)

Rule reminder: every region's area must lie between the stated minimum and maximum (ranges may differ per clue/puzzle).

### Skills

- **Lower/upper bound arithmetic.** Combine region count with total area: 25 cells with every region ≥8 allows at most three regions, forcing 8+8+9; 20 remaining cells in three regions each ≤7 forces 6+7+7; 35 cells in four regions of ≥9 is impossible. Work both bounds simultaneously.
- **Mandatory growth from minimum size.** Every clue cell must grow until it reaches its minimum. A large minimum forces growth in all four directions (a 4–7 clue becoming a cross/X) or forces a mandatory run of cells from each end (a 3–5 range forcing at least three cells per arm). Mark mandatory cells before enumerating shapes.
- **Tightest-placement test.** Shrink a candidate region to its most compact legal placement. If even that compact version exceeds its maximum, starves another region below its minimum, or leaves an unfillable pocket, the placement is impossible.
- **Pockets below the minimum must merge.** If cutting a cell off would leave a component with fewer cells than the minimum area (e.g. a 2-cell pocket when ≥3 is required), that cut is impossible; the pocket must merge with its neighbor through that side. This also kills dead-end branches that cannot reach the lower bound.
- **Slack budget.** After a tight placement, count surplus cells that can still be reassigned. If only one spare cell is allowed, test each possible home, since moving it usually starves another region.
- **Tight-value interleaving.** When regions with tight values (8 and 9) share edges, branch on which side takes the larger value, refute one branch by reachability, then compare shapes on both sides.
- **Range + Gemini/Delta/Mingle.** Lower/upper bounds propagate across equal-shape pairs and shape-difference constraints: a twin must be able to reach the same area range; a same-shape neighbor is forbidden; a region whose only remaining legal area is taken by a neighbor must change shape/size or disconnect.
- **Area + twin/alternation template.** In mixed sets, if twin pairs and range bounds force a strip to alternate values (e.g. 4,2,4,2), label positions A/B and use a cell-void or adjacency contradiction to decide which label is the larger region.

---

## 混合 (Mixed / Mingle)

Rule reminder: orthogonally adjacent regions must not have the same **shape** (shapes compared up to rotation/reflection). Different-shape neighbors are allowed. If two equal shapes are forced adjacent, either they are actually one region (if the union is allowed) or one of them must change shape.

### Skills

- **Neighbor-shape exclusion.** A region touching known regions of shapes X, Y, … cannot itself have shape X or Y. If the rule set's shape pool is effectively distinguished by size (e.g. 1,2,3 or 2,3,4,5,6), a cell touching a 5 and a 6 must take the remaining allowed size 4; one touching 2 and 3 in a {2,3,4} pool must be 4 (often the 2×2).
- **Equal shapes cannot stay separate adjacent.** If two same-shape pieces are forced to touch, join them into one region when the union is allowed; if the merged size/shape is not permitted, that touching configuration is impossible. This is a strong “merge-or-else” deduction.
- **Forced extension by exclusion.** A cell next to a size-1 region (or any region) must grow into a different shape; every extension direction that would make it touch another region of the same shape is forbidden, so it must extend along the remaining direction. Repeatedly applying this determines whole shapes.
- **Packing lemmas for narrow pockets.** Under Mingle, a 2×2 pocket often cannot be split (2+2, 1+2+1, four 1s all create equal-shaped neighbors); a 2×3 pocket with no allowed 2×2 shape would need six 1s, so it must contain a 2×2. Check every partition of a pocket against the no-equal-neighbor rule.
- **Alternation labels.** A strip that must alternate sizes can be labeled A/B and propagated; a third cell then fixes whether A or B is the larger/smaller shape. Same-shape adjacency forces components to merge rather than remain separate.
- **Mingle + shapes / Rose Window.** First decide which symbol or shape can reach which region, then enforce no-equal-neighbor between adjacent candidate regions. Shape pools made only of L triominoes and 2×2s reduce “cannot be 2×2” to “must be 3-L”, a common forcing step.
- **Mixed area arithmetic.** List allowed size/shape partitions of the remaining area; reject partitions that necessarily create equal-shaped neighbors or leave a forbidden small remainder. Example: remaining area 12 with sizes 2,3,4 is constrained by how many 3s fit; if placing a 3 strands a single cell, no 3 is possible and the rest must alternate 2-4-2-4.
- **Merging distinct pieces into one region.** If two otherwise separate same-shape pieces are adjacent and their union is an allowed shape, they must be one region; if their union is not allowed, they cannot be adjacent. Use this to force or reject connections along edges.

---

## 相异 (Mismatch)

Rule reminder: **every region must have a different shape from every other region on the board** (global uniqueness, not merely adjacent unlike Mixed). Shapes are compared up to rotation/reflection. It pairs naturally with exact-area/shape-pool rules. Contrast: 混合/Mingle only forbids equal shapes **adjacent**; 相异 forbids repeats anywhere.

### Skills

- **Inventory of used shapes.** Track every fixed region's shape. A new region may use only a shape not yet used anywhere; if stopping a region would leave it in a shape that already appeared (even far away), it must extend or turn. This is the single most-used check.
- **Shape census by area.** With exact area, total area determines the number of regions. If the allowed distinct shapes' areas sum to the total, each allowed shape must occur exactly once (e.g. 5×12 with exact-5 → all twelve pentominoes). With minimum-area rules, if the sum of minimum possible areas equals the board area, every bound is tight and the complete size/shape census is forced.
- **Area partition into unused shapes.** The remaining area must be expressible as a sum of areas of still-unused shapes; reject an extension if the leftover would require a repeated shape or an unavailable area (remaining area 6 but candidates leave 8, 9, or 11 → reject).
- **Feature-based elimination.** Ask whether an unused shape contains the required building block: a straight run of 3/4, a 2×2 block, a T-junction, etc. In a pentomino census only P contains a 2×2; a bent region with a 2×2 cannot be P. If every shape with a required feature is already used, the region must avoid that feature or extend differently.
- **Reserve “slots”, not just named shapes.** If two regions each can only be a domino or an L, those two options are reserved; every other region must avoid both. If either of two regions must be an L, the L is effectively consumed even before you know its owner.
- **Deliberate sealing test.** Close an edge temporarily; if that forces a shape already used (or a shape whose defining feature is unavailable), the edge cannot be a border — the cells must connect. Single-exit pockets make this test especially sharp.
- **Distance repetition check.** When choosing an orientation, immediately compare the full outline with all fixed shapes. A locally legal shape may repeat a remote one once its last cell is placed; reject as soon as the duplicate arises.
- **Small-orientation branching.** When casework is unavoidable, branch on the rarest placement or a binary orientation, and reject a branch at the first duplicate/unplaceable region. Familiarity with the free pentominoes/hexominoes speeds this up.
- **Mismatch + rectangle inventory (Boxy/Shikaku).** If all regions are rectangles and must differ, enumerate every distinct rectangle that fits and obeys allowed areas; if their areas sum to the board area, every one must occur. Rectangles with identical dimensions cannot be adjacent; use equal-area adjacency as a contradiction test. Ignore transposed duplicates such as 1×2 and 2×1.

---

## 相同 (Match)

Rule reminder: all regions must be congruent copies of one shape, allowing rotations and reflections unless stated otherwise. Total board area ÷ number of regions = area of each region.

### Skills

- **Area first.** Compute the shape area from total area / number of regions; eliminate allowed pieces whose area does not match. All regions have the same area, so any placement or leftover area that cannot be filled by copies of that area is impossible.
- **Checkerboard parity quota.** Color the board like a chessboard into + and − cells. If the board's two parity counts are unequal, congruent regions cannot all contain the same number of + and − cells; each region must receive a fixed quota consistent with the total imbalance. Use this as a hard cap: once a branch exceeds the allowed count of one parity, it fails. Any shape with equal numbers of + and − cells is impossible when the board is unbalanced (e.g. a domino or balanced S/Z may be ruled out, leaving an L).
- **Span / extremal test.** If a cell were part of a region, that region would have to span a certain width, height, or diagonal. Check whether every other region could still contain a congruent copy; if even the most favorable placement cannot supply the span, exclude that cell. Test the most generous placement first.
- **Distinctive-feature matching.** Every region must contain the same V-shape, width-four section, long arm, or other defining local feature. A region without room for the feature is impossible; once one region is placed, every other region must contain a congruent copy of each feature. Avoid double-counting cells forced into two candidate copies. A distinctive large feature (e.g. a nine-cell L) typically has only one congruent location elsewhere, fixing the translation/reflection/rotation mapping.
- **Eight orientations.** Enumerate four rotations and their reflections. Reject an orientation immediately if its outline forces the wrong area or a boundary conflict; the correct copy often fits the available area exactly.
- **Two-region boundary formula.** With exactly two congruent regions, the boundary theorem (Part I §7) applies: each region occupies at most one contiguous arc of a boundary component; never A–B–A.
- **Global run fingerprints in large proofs.** Congruence preserves straight-run lengths and bounding boxes: a forced 7-long run in one region forces a 7-long run in every region (some orientation). Reject shapes lacking a required run or containing an impossible cavity. Use this with exact total area and region count to list the few possible area sizes.
- **Large-puzzle area squeeze.** Equal area `A` must divide total area and region count `r = total/A`. Combine clue lower bounds with forced-distinct regions to bound `r` from below, leaving a short candidate list for `A`; then eliminate candidates one by one with singleton hunts (cells that cannot join any region must be new regions) until `r = total/A`.

---

## 独居 (Solitude)

Rule reminder: every region contains **exactly one symbol in total** (any symbol type). No region may contain two symbols, and no region may contain zero symbols; every blank cell must ultimately join a symbol-bearing region.

### Skills

- **Separate every adjacent pair of symbols.** Two symbols (same or different type) can never share a region, so any two orthogonally adjacent symbols must be separated by a border.
- **No empty region.** Every cell must belong to a region containing a symbol. A pocket or single cell that cannot itself contain a symbol must connect to a symbol-bearing region; a boundary or route that strands it is impossible.
- **Reachability plus capacity.** A blank cell must be able to reach a symbol by a route that fits the region's allowed area/range. If every route exceeds the allowance, or only one symbol remains reachable, the cell's owner is forced. If no symbol is reachable at all, the cell must be part of a larger surrounding region instead.
- **Area budget when capacity is tight.** Derive each unresolved region's allowed area from total area and known clues. Estimate the minimum cells each unresolved region must consume; if the residual area equals the sum of those minima, every bound is tight and all remaining cells are forced. Count confirmed cells against upper limits and charge mandatory corridors.
- **Connectivity bottlenecks.** If a region must pass through a corridor/staircase, all cells common to every possible route are forced into it. If a possible route would encircle another symbol or leave it no exit, that route is impossible.
- **Fence orientations under Solitude.** Test each 围栏 orientation: does it leave a cell with no reachable symbol, or force a branch whose area exceeds the allowance? If yes, the other orientation is forced. With exactly two symbols, the board has exactly two regions and the two-region boundary/diagonal theorems apply globally.
- **Solitude + 围栏.** A 4-side fence is a single-cell region that must contain the symbol; a 3-side fence is a dead end whose only exit must lead to the region's symbol; blank cells squeezed between fenced branches cannot form symbol-free regions and must merge or force another orientation. Branches entering incompatible fence openings cannot belong to one region.
---

## 方块 (Boxy)

Rule reminder: every region is a rectangle or square (its entire minimal bounding rectangle must be filled by that region; it cannot turn or have a notch).

### Skills

- **Close the bounding rectangle.** Once two cells are known to share a region, every cell inside their minimal bounding rectangle must also belong to that region. This immediately rejects an owner whose rectangle would swallow another clue, exceed its area, or include a known different-region cell. Conversely, fence whole straight sides; a rectangle cannot be fenced piecemeal.
- **Do not over-fence.** Knowing a clue's owner does not by itself fix the rectangle's full extent; fence only what is proved.
- **Branch by rectangle closure.** When a tip could extend two ways, assume one: if that rectangle would include a cell owned by another region or trap a symbol, the branch is impossible; the other orientation is forced.
- **Unique ownership / common overlap.** For every empty cell, ask which clue's rectangle can still cover it. If only one clue can reach it, that clue must own it, which can fix a 1×N bar or a 2×3. Alternatively intersect all legal rectangles for a clue; the common cells are certainly that region.
- **Area inventory.** List allowed rectangle areas, subtract known areas, and test only feasible splits of the remainder (13→5+8 or 3+10; 5×5 minus two 6s and three 3s leaves 4). If remaining rectangle sizes are forced by factor pairs (1×n, 2×n, 3×3/3×4), use row/column spans to choose orientation.
- **Boxy + Mismatch (相异).** Enumerate all distinct rectangles that fit and obey allowed areas; if their areas sum to the board, every one must occur. Rectangles with identical dimensions cannot be adjacent; use same-area adjacency as a contradiction test. Ignore transposed duplicates (1×2 vs 2×1).
- **Boxy + Mixed (混合).** Enclosed 2×2 cavities cannot be split into 1×2 plus two 1×1s if that would put equal shapes adjacent; hence a 2×2 cavity often must be one 2×2 region. Reject any rectangle orientation that makes two identical rectangles touch.
- **Boxy + Shikaku / area clues.** On area-clue rectangle regions, factor pairs and boundary distances are the main constraints: an area-12 clue can be 1×12, 2×6, or 3×4 if spans allow; force by testing spans against other clues' required space.
- **Boxy + Compass.** Directional counts become sub-rectangles cut off through the clue (see Compass).

---

## 非方块 (Not Boxy)

Rule reminder: no region may be a rectangle/square. Every region must have a bend, protrusion, or non-rectangular outline.

### Skills

- **Size → shape dictionary.** Without other restrictions: area 3 can only be the L triomino; area 4 can only be L, T, or S/Z (not I or O). This restricts allowed shapes, forces other regions to be larger when small shapes are taken, and constrains pocket partitions (8→4+4 or 3+5; 9→4+5 or 3+3+3, etc.).
- **Every narrow tip must protrude and turn.** A tip forced to grow cannot terminate as a straight bar; if one direction is too short, blocked, or yields too large an area, the opposite/turning direction is forced. Applying “protrude → must bend” repeatedly propagates across the board.
- **Deliberate sealing (故意封边) contradiction.** Tentatively close an edge; if the resulting pocket must be a rectangle (a 2×2 chamber, a single straight bar), or a single-exit region would be forced into a forbidden shape/excessive area, the edge is not a border; those cells connect. Conversely, sealing can force a pocket to be one region when its area/minimum leaves no other choice.
- **Living-space count.** For exact area k, count cells the region can still reach and subtract unavoidable exclusions. If only one optional cell remains, all others are certainly in the region. Enumerate placements of L/T/S/Z and eliminate any that creates a single cell, an enclosed rectangle, or (with 相异/双生) an adjacent identical shape.
- **No 2-cell enclosed cavities.** A 2-cell isolated pocket can only be a 1×2 rectangle, forbidden by Not Boxy; treat any candidate cut creating one as an immediate contradiction.
- **Not Boxy + Mismatch.** Each allowed non-rectangular shape may occur only once; enumerate L/T/S/Z possibilities, then reject orientations forcing repeated shapes or identical-shape adjacency. Mismatch's inventory/area-partition skills transfer directly.
- **Not Boxy + Gemini/Delta.** A Gemini pair must both be non-rectangular with the same outline; a Delta partner must avoid that outline. If one side has only a rectangle available, it is impossible; the twin's bend/arm must appear on both sides.
- **Not Boxy + Rose Window.** A region must bend while collecting every required symbol; reject any route that would make it a straight bar or rectangle. A sealed 2×3 pocket cannot be a single region; splitting it may violate symbol counts, so check both.
- **Case checking as last resort.** For large non-rectangular shapes, test candidate sizes/positions and reject each by a single cell, a 2×2 cavity, a forbidden bar, or a Gemini/Delta mismatch.

---

## 同大不邻 (Different adjacent areas / 差异化)

Rule reminder: orthogonally adjacent regions must have **different areas**. Allowed areas may be restricted (e.g. only {3,4}, {2,3,4}, {3,4,5}, or ≤3). Unnumbered cells still have areas and must grow.

### Skills

- **Size by neighbors.** A region touching regions of known sizes cannot take those sizes. With three allowed sizes, touching two different known sizes leaves the third. Adjacent equal-area clues must be joined into one region; cells next to a same-size region are forbidden territory for that region.
- **Survival space.** Count cells a region can still occupy before exceeding its area or touching an equal-size region. If that count equals the required/minimum area, the region is fixed; if below the minimum, it must escape through another side. A new end must keep growing until it reaches minimum size.
- **T-junction lemma (two allowed sizes).** At an interior degree-3 boundary vertex, the three surrounding regions are pairwise adjacent. With only two possible sizes, two must be equal and adjacent — contradiction. Therefore a T-junction is impossible; boundary degree at every interior vertex is 0, 2, or 4. If the drawing has a T, complete it to a crossing (or rule the T out). An L-bend has two possibilities (cross or no boundary); eliminate the one whose regions overflow their area. Add 砖纹 and 4-way crossings are also banned, giving effective 环纹 (degree 0/2); see Bricky for the combined corollaries.
- **Global area budget with reservation.** Subtract fixed areas from the total, then fit the remainder into allowed sizes. If three 13s leave exactly 10 cells and ten boundary pairs each need at least one non-13 cell, each pair gets exactly one; any candidate forcing two non-13 neighbors is impossible. Saturation makes lower bounds exact.
- **Cavity arithmetic.** Test how a small cavity can split into allowed sizes without equal neighbors: 2×2 can be 1+3 but not 2+2; area 5 can be 1+4 or 2+3; area 6 cannot be 3+3; a 9-cell compartment can be 2+3+4. Reject covers that create equal-size contact or an unfillable remainder.
- **Large-area saturation.** If the minimum feasible total equals the board area, every region must be as small as allowed and every cell belongs to a numbered region; likewise if all remaining regions have the same size and sum to the total, no extra region can exist and ownership is fixed by reachability/oversize checks.
- **Bookkeeping/notes.** Mark each region's tentative area and unavoidable common cells; at high difficulty write the areas next to each region. Branch only where a choice is genuinely binary; otherwise record forced growth.

---

## 不等号 (Inequality)

Rule reminder: an inequality clue sits on an edge between two regions and points toward the **smaller** region. The two regions therefore have strictly different areas, with the tip side smaller.

### Skills

- **Chain labeling with lower bounds.** Each arrow adds at least 1 when moving from tip side to larger side. Label along chains ≥1, ≥2, ≥3, … . Weights/transitivity: if A > B > C, then A cannot be the same region as B or C, and those extra cuts are forced. Give every member of a run of signs its successive lower bound, not just the first.
- **Area budget from summed minima.** Sum the minima along a chain or around a cycle and compare with remaining board area. With ≥18 and ≥19 but only 39 cells, two spare cells force 19+20 (not 20+21), fixing the two areas; certain pairs must be shared. If a branch forces 10+11+12 > 32, it is impossible.
- **Geometric caps and forced detours.** Count a region's maximum span from walls/corridors; a forced detour around another region's bounding box gives a minimum cell count. When geometric minimum equals maximum, the area is exact (e.g. 19), which forces the other side through the inequality.
- **Area partition checks alongside 差异化/shape rules.** Leftover 9+3 must split as 5+4+3 (2+2 would put equal areas adjacent); residual 1+1 is rejected because the two 1-regions would touch. Use allowed shape areas and adjacency rules to decide which sum is feasible.
- **Case split + common part.** Branch on a cell's area or orientation; contradiction picks the branch. Even before deciding, intersect surviving placements to force a cell, edge, or T/cross.
- **Combinations.** With square tiles + 差异化, a sealed 2×2 must be one 2×2 region (splitting leaves adjacent 1×1s). With shape pools, possible areas shrink to e.g. {6,8}; both are 2×N shapes, so a common cell is forced; a candidate area 9 is excluded if it would touch the small end of a clue. With area ranges, a chain reads 3,4,5,6. Use single-exit pockets to cap area and force the exit direction.
- **No circular inequalities.** If allowing a merge would make one region transitively both smaller and larger than another, the merge is impossible; cut it and extend the other way. Use this “cycle” check as a pruning test.
- **Closed frames with fixed area.** If every enclosed frame has area 6 and a frame contains the small tip of a sign, the large partner would need >6 cells, which cannot fit in that frame. Therefore the frame must contain several regions summing to 6, and any region inside is <6. This pins chains that stall against a frame.
- **Bounded-neighborhood maxima.** Three-sided enclosures and board edges give a hard spatial maximum; combine it with a chain lower bound to fix an area exactly. A chain cell needing more room than remains is forced out through its only exit. When a growing region meets another chain, upgrade its bound and propagate along that chain.
- **Do not propagate blindly.** A small-tip bound is safe only if no other known area can reach the small end; a neighboring 4-region may still connect to satisfy the larger end. Check reachability before labeling.
- **Shape inventory at high difficulty.** Region shapes are limited and often used once; once some shapes are forced, remaining area pins the shape. An area-4 region may be I, L, S, Z, T, or O; exclude already-used or geometrically impossible shapes. Do not memorize the 35 hexominoes; knowing the pentominoes is usually enough.

---

## 差值 (Difference)

Rule reminder: the number on the symbol is the **absolute difference in area** between the two regions touching it. Direction is unknown, so always consider both assignments; difference 0 forces equal areas.

### Skills

- **Immediate bounds.** The larger side has area at least `D + 1`; the smaller at least 1. If the smaller side lies in a bounded space of maximum `m`, the larger is at least `m + D`; when the small side has only one plausible home (e.g. a 2×2 frame max 4 and D=5), the inside/outside assignment and minimum outer area are fixed.
- **Difference 0.** The two regions have equal areas. A zero-difference clue forces area equality; two equal-area regions deduced from other clues cannot touch a nonzero-difference symbol. Under 差异化/相异-like restrictions, use the rule set carefully — equal-area neighbors may still be distinct regions or may be forbidden depending on the active rules.
- **Parity.** Difference 1 changes the parity of the area; difference 0 preserves it. Even differences keep parity, odd differences flip it; a parity clash along a chain kills the branch. Two touching cells with different parity cannot have difference 0.
- **Paired increments (write subregions relative to the large one).** Write each smaller partner as `X − D` against the large area `X`. Partners from different symbols with different D values cannot be equal; a single region constrained by two difference symbols must satisfy both equations. If one candidate value would make two differing symbols' partners equal, force a border between them.
- **Budget proves a shared large region.** Assume the several large sides are different regions and sum the minimum cells they require; if the total exceeds the board, they must all be the same large region (e.g. minimum total 21 on a 20-cell remainder).
- **Connectivity proves small regions distinct.** If two `X − D` parts were one region, they would have to connect across the board, cutting the large region off from a required symbol or sealing its exits. If both possible joinings fail, they are separate small regions of the same area.
- **Solve areas as equations before routing.** With three regions let the smallest be X; allowed areas may be X, X+1, X+5, X+6. The largest must exist, so the third is X+1 or X+5; total area gives 3X+7 or 3X+11. The non-integer branch dies, fixing X and all areas. Similarly, minimum-area sums over all regions can pin the smallest admissible X exactly when larger X overflows.
- **Difference-propagation chains.** From known area a, each incident difference d leaves `a ± d`. Chains filter hard: 2→7 only via 1,3,5,7; 2→8 only via 2,4,6,8. On a 1-2-4-7 chain the difference 7 forces 8 and 1; ascending 1,2,4,8 works, while the other order demands an impossible area 5.
- **Placeholder area labels for two candidate areas.** Label regions A (same area) and B (different); difference 0 means A, difference equal to the gap means B. Pin A and B once a shape pool rules out the alternative. Enumerate `a ± d` candidates and prune by available space.
- **Survival space / single-exit constraint.** Count the maximum cells a region can reach; an area exceeding it is impossible. A single-exit pocket has a forced minimum area and often a forced shape (area 4 → 2×2 O when O is allowed). Sealing an edge that creates such a pocket of an already-used or forbidden shape is a standard contradiction.
- **Shape-pool exhaustion with difference lines.** Count the possible shapes per area (e.g. under 相异: one area-2 region, two area-3 regions I and L). Six difference-2 lines but only three small regions means each region must serve two lines, pinning them. Subtract fixed areas from the remaining total to get a multiset (9=3+3+3; 13=4+3+3+3; 14=4+5+5); shape uniqueness eliminates candidates.
- **Budget + connectivity interplay.** A large region may be forced to avoid a zero-difference partner's area because the other side cannot fit; use that to force its outline, then enumerate the few fitting shapes. At the end, check remaining area decompositions; Difference is harder than Inequality because direction is unknown.

---

## 瞭望塔 (Watchtower)

Rule reminder: a watchtower clue gives the number of **distinct regions touching the clue cell** through its four orthogonal sides. A 1-clue means all four neighbors belong to one region; a 4-clue means all four neighbors belong to four different regions; 2- and 3-clues are intermediate.

### Skills

- **Edge-count reading.** A k-clue needs at least k open sides facing distinct regions. A 3-clue must have at least three distinct neighbors (at most one side can be closed/merged into one region); a 4-clue has all four neighbors different. If opening a proposed pair would strand a single cell or leave too little room, the opposite pair must be open. With only I/L triominoes, a 3-clue often cannot seal two adjacent sides because no allowed shape could cover the cell.
- **3-clue turn budget.** In shape-pool or path-like reasoning, a bend wrapping inward around a 3-clue may be impossible; turns are permitted only at 2-clue sites. A long path needing turns can spend them only at 2-clues; with only two 2-clues the route is forced. Likewise an area-4 region with no turn site must be a straight bar.
- **2-clue = exactly two regions among its four neighbors.** If one region occupies one neighbor cell, the other three neighbors must all belong to the second region. A 2-clue can also be satisfied by a single diagonally connected region occupying three cells plus another single cell — do not assume the split is 1+2 cells; diagonal connectivity matters.
- **No inward pinch / neighborhood maximum.** A region cannot occupy cells around a tower in a way that forces an extra distinct neighbor: e.g. three neighbors merging into one region (turning a 2-clue into effectively 1) or a 2×2 block inside a 2-clue makes the clue fail. Conversely, knowing which neighbor cells are the same region reduces the tower count. Use as a consistency check near a clue.
- **Reachability / area totals.** Area clues summing to total board area mean every cell belongs to a numbered region, giving every cell an owner; towers then test whether candidate owners meet the required distinct count. With all regions area 16 on a 64-cell board, corner 4-clues force four regions around each corner, and two-region boundary/topology formulas propagate.
- **Contradiction checklist at a watchtower candidate:** a wall that strands a single cell; a single-exit pocket whose forced shape is used or forbidden; a route that encloses and suffocates another region; area exceeding reachable space; area below minimum size; a clash with Mixed/Mismatch shape rules. A watchtower alone is weak (“like an accessory”); it gains force when combined with shape pools, exact area, or distinctness rules.
- **Two 2-clues / turn sites in a chain:** if a region must turn twice and only two 2-clues can host turns, the route through both is forced; if an area-4 region has no 2-clue available for a turn, it must be a straight tetromino.

---

## 罗盘 (Compass)

Note: “树篱迷宫” (Hedge Maze) is a region of Compass teaching puzzles plus two hard red examples; it has no separate maze/loop rule. The Z appendix is a detailed Compass + Match proof.

### Rule reading

Each direction shown on a compass clue gives the number of **other cells of the same region** lying in that half-plane (strictly right/left/above/below the clue cell). The clue cell itself is excluded. A cell counted for “up 3” may be above-left or above-right; a cell above-left can count toward both “up” and “left”. Regions may contain several compass clues, and counts cover all cells of the region, not only a straight line.

### Skills

- **Area lower bound from counts.** A single count `n` needs at least `n + 1` cells including the clue. Two perpendicular counts need a connected footprint; the shared quadrant counts for both. Example: 左3上3 needs at least 5 cells (two shared up-left cells + one up-only + one left-only + clue).
- **Zeros and boundary seals.** A 0 in a direction forbids any same-region cell in that entire half-plane; if that direction is also blocked by the board edge, the corresponding side of the clue is closed. A 左0+下0 with 上3 can leave only a straight 3-bar upward.
- **Saturation.** When exact area equals the minimum implied by counts, the region cannot extend into uncounted directions. Without an exact cap, 左2 may still extend right or up as long as the left-half count stays 2; do not over-seal.
- **Winding accounts for all cells in the half-plane.** Counted cells need not be in a straight line; a region may detour around blockers. A cell farther right/left/up/down that belongs to the region still adds to that direction's count regardless of the connecting path.
- **Sharing test for multiple clues.** Two compass clues can be one region only if their counts are compatible after accounting for each other and for cells between them. For two clues in the same column, a “right 1” and a “right 2” cannot share (the left clue's right count would include the right clue plus its right-side cells); two “right 2” clues may share if overlaps do not overfill. In general, for two same-direction clues, the difference in counts equals the number of region cells in the strip between them (plus the other clue itself).
- **Shared-quadrant trap.** Two perpendicular counts create two exclusive arms and one common quadrant. Putting too many cells in the shared quadrant can disconnect the clue or make the footprint non-contiguous; small counts often force the shared contribution to 0. 左0/右0/上0/下0 with perpendicular counts fixes straight bars.
- **Compass + Boxy/rectangle regions.** When the region must be a rectangle, directional counts are sub-rectangles cut off through the clue: 下9 means 1×9 or 3×3; 下5 means 1×5; 右12 means 2×6; 右20 means 4×5. Use factor pairs and row/column room to choose orientation.
- **Compass + Match (相同) proof structure (Z appendix).** Total area 80 with all regions congruent, so common area A divides 80. Count lower bounds (左3上3 forces area ≥5) and prove several clues cannot share a region, giving a minimum region count; this leaves only A ∈ {10,8,5}. For each A, hunt singletons: a cell that cannot join any known region without breaking A or a count becomes a new separate region; accumulate until the number of regions reaches 80/A, eliminating that A. Use no-splitting, forced straight-run fingerprints (a forced 7-run in one region forces a 7-run in every region), cavity checks, and finally enumerate the few remaining loose cells. The proof eliminates candidates one by one; finding cells that must be separate regions is the key.

---

## Cross-rule deductions for difficult boards

These additional techniques were developed and tested in Pane by Pane. The examples below are independent of the video references above.

Work from cells already joined into blocks. An unknown edge still permits either a join or a wall. For the techniques below, make a permanent mark only if **every** surviving possibility agrees. If you stop listing possibilities early, leave the mark undecided. If none survive, recheck the starting marks.

### Connected region outlines (`region-options`)

**When** — Start at a numbered cell near a corner, a Compass with tight counts, or a nearly enclosed Rose or Solitude symbol. This is particularly useful when counting reachable cells alone leaves several exits.

**How** — Grow an outline from the chosen block. At each open side, either include the entire neighboring block or leave it outside. Keep the outline connected and respect existing walls. Whenever it can legally stop, record that outline before considering larger ones. For each candidate check the area, the symbols, every covered Compass, and the other active rules. A diagonal cell can count toward both a horizontal and a vertical Compass quota.

**Why** — The final region must be one of these outlines. Join adjacent cells present in every outline. Wall an always-present cell off from a neighbor present in none. A cell present in only some outlines stays undecided.

For example, suppose an area-three clue has only two possible outlines, {A, B, C} and {A, B, D}. If A touches B, join them. If B also touches E, wall B off from E. Neither C nor D is forced by this list.

### Reserve cells for a symbol (`owner-quota`)

**When** — Use this under Solitude or a one-symbol Rose Window, especially when a few Compass arrows or numbered areas constrain large blank spaces.

**How** — Give each symbol its own color. For each blank block, list the colors that could reach it without crossing a wall, passing through another symbol, or exceeding the owner's area or directional counts. If only one color remains, reserve that block for its symbol even before you know the connecting path. Count those reservations together. Remove any color that cannot also take the next block. Repeat the reachability check whenever a list shrinks.

**Why** — Exactly one symbol must own each cell. Adjacent blocks with disjoint lists need a wall. Two neighbors reserved for the same symbol must join. For example, a Compass requiring two cells east of it can take no further eastern cells once two are reserved. Do not draw a particular route between distant reservations unless that route is forced.

**Area check** — For each owner, count its reserved cells as a minimum and all the cells it could still reach as a maximum. Tighten both using any area clues. Subtract the other owners’ minima from the playable area to get this owner's upper bound. Subtract their maxima to get its lower bound. For example, the 25 playable cells of puzzle 1319 contain three Solitude symbols. Two have areas 6 and 5, so the fence symbol must own the other 14 cells. This argument works because every region has exactly one owner.

### Match across distant corners

**When** — All regions are congruent, their area is known, and a large piece has too many possible shapes to draw from memory. Start at the most cramped corner or narrow arm.

**How** — Draw each connected outline of the required area containing the starting block. Remove it mentally. Each disconnected remainder must have area divisible by the piece area. Then choose an uncovered corner and try to cover it with a translated, rotated or reflected copy that avoids the first outline and holes. Repeat for every still-unchecked cell. Reject the outline if even one cell cannot receive a copy.

**Why** — Every remaining cell belongs to a congruent region. A single uncovered cell disproves a template. Finding a possible copy for each cell is only a necessary test, since those copies could overlap. Keep survivors as candidates and use the ordinary placement intersection rule.

### Both ways force the same edge (`both-ways`)

**When** — A border can go either way, yet both choices trigger nearby consequences. Good starting points are a Gemini or Delta marker with little space, a Loopy corner, or a tight Size Separation pair.

**How** — On one copy of the board join the two cells and follow direct deductions. On a fresh copy draw a wall there and follow the same rules. Compare the resulting marks away from the tested edge. If both copies force the same wall or join, draw that mark on the original board. Leave the tested edge open unless one case contradicts a rule.

**Why** — There are exactly two possibilities for an edge. A consequence common to both holds independently of which is right. An unmarked edge in one copy gives no information.

### Compare complete alternatives (`region-cases`, `match-cases`, `junction-cases`)

**When** — The local intersection is empty, but each candidate changes the space or clues available to neighboring regions. Choose just one of these small lists.

- **Region** — Use the complete outline list above. Join each outline internally and wall its perimeter on a separate copy. In Solitude, check whether neighboring blank cells still have an owner. In Size Separation, check which neighboring areas the new perimeter forbids.
- **Match area** — List every divisor of the playable area within the common area bounds. For each size, apply it to all regions and check pocket remainders, checkerboard counts, and congruent placements. For example, 24 cells with allowed areas 4 through 8 give cases 4, 6 and 8.
- **Junction** — Around a 2×2 corner list the possible settings of its undecided internal edges. Four unknown edges give at most sixteen patterns. Remove a pattern if joins reconnect the ends of a wall. Use the adjacent Watchtower count, Loopy restrictions or Bricky junction rule only when active. If a neighboring junction shares an important edge, combine the two lists on a 2×3 or 3×2 patch and require both patterns to agree on that edge. Start with a patch where most edges are already known.

**How and why** — Apply direct deductions separately in each case. Cross out contradictions. Copy only results shared by all remaining cases. The alternatives cover every legal completion, so a shared result is forced even if several cases survive. Never choose the first plausible completion or assume a puzzle has only one solution.

### Practice on the Betaller pack

| Puzzle | What to try |
| --- | --- |
| 0372 · Match | Count 18 playable cells. Write down 1, 2, 3, 6, 9 and 18 before ruling out sizes. Check whether a piece containing the cell with three walled sides can be repeated throughout the board. Remember to allow single cells. |
| 0662 · Watchtower | Apply the local counts first. Pick an unresolved edge beside a tower, follow the counts once with a join and once with a wall, and compare the marks at neighboring towers. |
| 1025 · Gemini and Delta | Start beside the two Delta markers in the top row. For each possible outline, close the perimeter and check what shapes the neighboring markers can still accept. |
| 0276 · Mingle | Use the pre-drawn walls to shorten the pattern list at a junction. Discard patterns that force two touching regions to close with congruent shapes. |

---

## Reading the walkthrough

### Match (相同)

1. Count playable cells. List every divisor of that total. Each is a possible tile area until a clue or a geometric argument rules it out.
2. Check the printed restrictions. In #0254 the 20 cells give 1, 2, 4, 5, 10 and 20. The exact area clue rules out every size except 4. In #0960 there are 92 cells and two copies of one Rose symbol. Each region needs exactly one, so there are two regions of 46 cells each.
3. Check colors and walls. For instance, every domino uses one square of each checkerboard color. The two extra cells of one color in #0372 rule out dominoes. A printed internal wall rules out a single region.
4. For two congruent pieces, label the piece containing the first square A. Try a partner square and orientation in B. A square without a possible predecessor must be in A. Following a mapping alternates A and B. Reject any mapping that contradicts a known join or wall. Mark an edge only when every surviving mapping agrees.
5. For a smaller shape, place it over the anchor in every legal orientation. A neighbor always included must join the anchor if adjacent. A neighbor always excluded must be separated. When several areas remain, compare their consequences before marking anything.

### Following a contradiction

In #0618, suppose R7C2 and R7C3 join. That connects R7C3 to R6C2. Both touch R6C3, so the two facing sides of R6C3 must be alike. The fence there requires exactly one wall on those sides in every rotation. Reject the assumed join and draw a border.

### When local moves stall

- **Linked implications** (#0172). If a join forces another mark, reversing the second mark rules out the join. Follow these implications until a case conflicts or both cases give the same edge.
- **Watchtower diagonal paths** (#0491). When opposite corners must connect, temporarily block a route. If no other route connects the corners, the missing link is required.
- **Connections across a cut** (#1329). Sweep across the board. Keep track of fragments touching the cut and counts still needed by their clues. A fragment that loses its last contact cannot reconnect later. Keep only marks that agree across all surviving cases.
- **Complete outlines** (#1024). List possible outlines for required cells. Cross out overlaps and incompatible shape pairs. Compare the remaining combinations. If the list is incomplete, draw no conclusion from the missing cases.

## Final search checklist

1. Draw every forced border and join; never leave a proved separation unmarked.
2. Look for a constrained cell with few placements; intersect surviving placements and seal non-common sides.
3. Test the tightest legal size/shape first; reject if it overflows, starves another region, or leaves a void.
4. Seal a candidate edge hypothetically; reject if it forces a forbidden shape, duplicate, rectangle, single cell, or area violation.
5. Count total area against region count and allowed sizes; use remainders at bottlenecks.
6. Branch only on small binary choices or the rarest orientation; propagate to contradiction and reuse symmetry.
7. Recheck the active rule combinations at the end: a branch that satisfies one rule often violates another (Mingle adjacency, Gemini/Delta shape, Solitude symbol counts, 围栏 borders, 砖纹 crossings).
