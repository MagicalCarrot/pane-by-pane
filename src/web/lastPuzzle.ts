import type { Puzzle } from '../engine/types.ts';

/** The last opened window and its source level, persisted across app reloads. */
export interface LastPuzzle {
  puzzle: Puzzle;
  solution: number[];
  stars: number;
  difficulty: number;
  hash: string;
  presetKey?: string;
}

/** Keep the level identity when replaying a saved window, not just its marks. */
export function restoredPuzzleArgs(last: LastPuzzle): [
  puzzle: Puzzle, solution: Int32Array, stars: number, difficulty: number, presetKey?: string,
] {
  if (!last || typeof last !== 'object' || !last.puzzle || typeof last.puzzle !== 'object') {
    throw new Error('Invalid saved puzzle');
  }
  const { width, height, clues } = last.puzzle;
  if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height) ||
      width < 2 || height < 2 || width > 20 || height > 20 || !Array.isArray(clues)) {
    throw new Error('Invalid saved puzzle dimensions');
  }
  const cells = width * height;
  if (!Array.isArray(last.solution) || last.solution.length !== cells ||
      last.solution.some((n) => typeof n !== 'number' || !Number.isSafeInteger(n) || n < -1 || n > 399)) {
    throw new Error('Invalid saved solution');
  }
  if (typeof last.stars !== 'number' || !Number.isFinite(last.stars) || last.stars < 0 ||
      typeof last.difficulty !== 'number' || !Number.isFinite(last.difficulty) || last.difficulty < 0) {
    throw new Error('Invalid saved difficulty');
  }
  if (last.presetKey !== undefined && typeof last.presetKey !== 'string') {
    throw new Error('Invalid saved presetKey');
  }
  return [last.puzzle, Int32Array.from(last.solution), last.stars, last.difficulty, last.presetKey];
}
