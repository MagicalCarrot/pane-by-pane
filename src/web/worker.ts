import { generate, type GenerateOptions } from '../engine/generator/generate.ts';
import type { LogicalResult } from '../engine/logical.ts';
import type { Puzzle } from '../engine/types.ts';

/** Messages between the page and the generator worker. */
export type WorkerIn = { type: 'generate'; jobId?: number; opts: GenerateOptions };
export type WorkerOut =
  | { type: 'progress'; jobId?: number; attempt: number; reason: string }
  | { type: 'result'; jobId?: number; puzzle: Puzzle; solution: number[]; analysis: Omit<LogicalResult, 'labels'>; seed: number; missed: boolean }
  | { type: 'none'; jobId?: number }
  | { type: 'error'; jobId?: number; message: string };

const post = (m: WorkerOut) => (self as unknown as { postMessage(m: unknown): void }).postMessage(m);

self.addEventListener('message', (ev: MessageEvent<WorkerIn>) => {
  const msg = ev.data;
  if (msg.type !== 'generate') return;
  const jobId = msg.jobId;
  try {
    const r = generate({
      ...msg.opts,
      onAttempt: (i) => post({ type: 'progress', jobId, attempt: i.attempt, reason: i.reason }),
    });
    if (!r) {
      post({ type: 'none', jobId });
      return;
    }
    const { labels: _labels, ...analysis } = r.analysis;
    post({ type: 'result', jobId, puzzle: r.puzzle, solution: Array.from(r.solution), analysis, seed: r.seed, missed: r.missed === true });
  } catch (err) {
    post({ type: 'error', jobId, message: err instanceof Error ? err.message : String(err) });
  }
});
