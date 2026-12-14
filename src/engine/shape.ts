/**
 * Polyomino shapes. A shape is a set of integer points. Two shapes are the
 * same "free polyomino" if one can be rotated and/or reflected into the other
 * (the game treats rotations and reflections as equal for Shape Bank, Gemini,
 * Delta and Polyomino clues).
 *
 * `ShapeKey` is the canonical string of a free polyomino, e.g. "0,0;1,0;2,0;2,1".
 */
export type Pt = readonly [number, number];
export type ShapeKey = string;

export function normalize(pts: readonly Pt[]): Pt[] {
  let mx = Infinity;
  let my = Infinity;
  for (const [x, y] of pts) {
    if (x < mx) mx = x;
    if (y < my) my = y;
  }
  const out: Pt[] = pts.map(([x, y]) => [x - mx, y - my] as const);
  out.sort((a, b) => a[1] - b[1] || a[0] - b[0]);
  return out;
}

function keyFromNormalized(norm: readonly Pt[]): string {
  let out = '';
  for (let i = 0; i < norm.length; i++) {
    if (i > 0) out += ';';
    out += norm[i][0] + ',' + norm[i][1];
  }
  return out;
}

/** Key of a fixed (already normalized) orientation. */
export function fixedKey(pts: readonly Pt[]): string {
  return keyFromNormalized(normalize(pts));
}

const TRANSFORMS: ((p: Pt) => Pt)[] = [
  ([x, y]) => [x, y],
  ([x, y]) => [-y, x],
  ([x, y]) => [-x, -y],
  ([x, y]) => [y, -x],
  ([x, y]) => [-x, y],
  ([x, y]) => [y, x],
  ([x, y]) => [x, -y],
  ([x, y]) => [-y, -x],
];

/** Distinct orientations (rotations + reflections) of a shape, normalized. */
export function orientations(pts: readonly Pt[]): Pt[][] {
  const seen = new Map<string, Pt[]>();
  for (let ti = 0; ti < TRANSFORMS.length; ti++) {
    const t = TRANSFORMS[ti];
    const o = normalize(pts.map(t));
    seen.set(keyFromNormalized(o), o);
  }
  return [...seen.values()];
}

const CACHE_LIMIT = 25_000;
const canonCache = new Map<string, ShapeKey>();

/** Canonical key of the free polyomino: lexicographically smallest orientation key. */
export function canonical(pts: readonly Pt[]): ShapeKey {
  const norm0 = normalize(pts);
  const fk = keyFromNormalized(norm0);
  const hit = canonCache.get(fk);
  if (hit) return hit;
  let best = fk;
  for (let ti = 1; ti < TRANSFORMS.length; ti++) {
    const k = keyFromNormalized(normalize(norm0.map(TRANSFORMS[ti])));
    if (k < best) best = k;
  }
  if (canonCache.size >= CACHE_LIMIT) canonCache.clear();
  canonCache.set(fk, best);
  return best;
}

const canonKeyCache = new Map<string, ShapeKey>();
/** Canonicalize a raw shape key string with O(1) memoization. */
export function canonicalKey(key: string): ShapeKey {
  let hit = canonKeyCache.get(key);
  if (hit !== undefined) return hit;
  hit = canonical(parseKey(key));
  if (canonKeyCache.size >= CACHE_LIMIT) canonKeyCache.clear();
  canonKeyCache.set(key, hit);
  return hit;
}

export function parseKey(key: string): Pt[] {
  return key.split(';').map((s) => {
    const [x, y] = s.split(',').map(Number);
    return [x, y] as const;
  });
}

const sizeCache = new Map<ShapeKey, number>();
export function shapeSize(key: ShapeKey): number {
  let n = sizeCache.get(key);
  if (n === undefined) {
    n = key.split(';').length;
    if (sizeCache.size >= CACHE_LIMIT) sizeCache.clear();
    sizeCache.set(key, n);
  }
  return n;
}

const orientCache = new Map<ShapeKey, Pt[][]>();
export function keyOrientations(key: ShapeKey): Pt[][] {
  let o = orientCache.get(key);
  if (!o) {
    o = orientations(parseKey(key));
    if (orientCache.size >= CACHE_LIMIT) orientCache.clear();
    orientCache.set(key, o);
  }
  return o;
}

const rectKeyCache = new Map<ShapeKey, boolean>();
export function isRectangleKey(key: ShapeKey): boolean {
  let hit = rectKeyCache.get(key);
  if (hit !== undefined) return hit;
  const pts = parseKey(key);
  let w = 0;
  let h = 0;
  for (const [x, y] of pts) {
    if (x + 1 > w) w = x + 1;
    if (y + 1 > h) h = y + 1;
  }
  hit = w * h === pts.length;
  if (rectKeyCache.size >= CACHE_LIMIT) rectKeyCache.clear();
  rectKeyCache.set(key, hit);
  return hit;
}

/** Cells of a grid region → shape points. */
export function cellsToPts(w: number, cells: readonly number[]): Pt[] {
  return cells.map((c) => [c % w, Math.floor(c / w)] as const);
}

export function regionKey(w: number, cells: readonly number[]): ShapeKey {
  return canonical(cellsToPts(w, cells));
}

// ---------------------------------------------------------------------------
// Names for small shapes, for display / readable JSON.

const NAMED: [string, string][] = [
  ['O1', '0,0'],
  ['I2', '0,0;1,0'],
  ['I3', '0,0;1,0;2,0'],
  ['L3', '0,0;1,0;0,1'],
  ['I4', '0,0;1,0;2,0;3,0'],
  ['O4', '0,0;1,0;0,1;1,1'],
  ['T4', '0,0;1,0;2,0;1,1'],
  ['L4', '0,0;1,0;2,0;0,1'],
  ['S4', '1,0;2,0;0,1;1,1'],
  ['F5', '1,0;2,0;0,1;1,1;1,2'],
  ['I5', '0,0;1,0;2,0;3,0;4,0'],
  ['L5', '0,0;1,0;2,0;3,0;0,1'],
  ['N5', '2,0;3,0;0,1;1,1;2,1'],
  ['P5', '0,0;1,0;0,1;1,1;0,2'],
  ['T5', '0,0;1,0;2,0;1,1;1,2'],
  ['U5', '0,0;2,0;0,1;1,1;2,1'],
  ['V5', '0,0;0,1;0,2;1,2;2,2'],
  ['W5', '0,0;0,1;1,1;1,2;2,2'],
  ['X5', '1,0;0,1;1,1;2,1;1,2'],
  ['Y5', '0,0;1,0;2,0;3,0;1,1'],
  ['Z5', '0,0;1,0;1,1;1,2;2,2'],
];

const nameByKey = new Map<ShapeKey, string>();
const keyByName = new Map<string, ShapeKey>();
for (const [name, k] of NAMED) {
  const ck = canonical(parseKey(k));
  nameByKey.set(ck, name);
  keyByName.set(name, ck);
}

/** Short name like "T4" or "L5"; unnamed shapes get "P<size>:<key>". */
export function shapeName(key: ShapeKey): string {
  return nameByKey.get(key) ?? `P${shapeSize(key)}:${key}`;
}

/** Inverse of shapeName; also accepts raw keys. */
export function shapeFromName(name: string): ShapeKey {
  const k = keyByName.get(name);
  if (k) return k;
  const m = /^P\d+:(.*)$/.exec(name);
  return canonical(parseKey(m ? m[1] : name));
}

export function shapeToAscii(key: ShapeKey): string[] {
  const pts = parseKey(key);
  let w = 0;
  let h = 0;
  for (const [x, y] of pts) {
    w = Math.max(w, x + 1);
    h = Math.max(h, y + 1);
  }
  const rows = Array.from({ length: h }, () => Array.from({ length: w }, () => '.'));
  for (const [x, y] of pts) rows[y][x] = '#';
  return rows.map((r) => r.join(''));
}

const polyCache = new Map<number, ShapeKey[]>();
/** Every free polyomino of `n` cells (1, 1, 2, 5, 12, 35, 108, 369, 1285 for n = 1..9). */
export function allPolyominoes(n: number): ShapeKey[] {
  const hit = polyCache.get(n);
  if (hit) return hit;
  let cur = new Set<ShapeKey>(['0,0']);
  for (let k = 1; k < n; k++) {
    const next = new Set<ShapeKey>();
    for (const key of cur) {
      const pts = parseKey(key);
      const has = new Set(pts.map(([x, y]) => `${x},${y}`));
      for (const [x, y] of pts) {
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
          const nk = `${x + dx},${y + dy}`;
          if (has.has(nk)) continue;
          next.add(canonical([...pts, [x + dx, y + dy]]));
        }
      }
    }
    cur = next;
  }
  const out = [...cur];
  polyCache.set(n, out);
  return out;
}


