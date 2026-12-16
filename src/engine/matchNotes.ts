import type { Puzzle } from './types.ts';
import type { Grid } from './grid.ts';
import { JOIN, type State } from './state.ts';
import type { Deduction } from './rules/rule.ts';
import { shapeSize } from './shape.ts';
import { symbolCells } from './rules/solitude.ts';
import { twinSupport, type TwinTrace } from './rules/shapeSupport.ts';
import type { WalkthroughLang } from './walkthrough.ts';

const coord = (g: Grid, c: number) => `R${Math.floor(c / g.w) + 1}C${(c % g.w) + 1}`;
const local = (lang: WalkthroughLang) => (en: string, zh: string, ko: string) => ({ en, zh, ko })[lang];

/** Start from printed clues only. A remaining divisor is not proof of a tiling. */
export function matchIntro(p: Puzzle, g: Grid, lang: WalkthroughLang): string {
  const t = local(lang);
  const n = g.activeCount;
  const sizes = Array.from({ length: n }, (_, i) => i + 1).filter((k) => n % k === 0);
  const area = g.holes.length ? `${g.w} × ${g.h} − ${g.holes.length} = ${n}` : `${g.w} × ${g.h} = ${n}`;
  const lines = [
    t(
      `Count the playable cells (${area}). Identical tiles must divide this total evenly. Try areas ${sizes.join(', ')}.`,
      `可用格数为 ${area}。同形区域要均分整块棋盘，所以面积只能是 ${sizes.join('、')}。`,
      `사용 가능한 칸은 ${area}칸입니다. 같은 모양으로 나누려면 넓이는 약수 ${sizes.join(', ')} 중 하나입니다.`,
    ),
  ];
  const possible = new Set(sizes);
  function reject(test: (k: number) => boolean, why: string) {
    const removed = [...possible].filter(test);
    if (!removed.length) return;
    for (const k of removed) possible.delete(k);
    const list = removed.join(', ');
    lines.push(t(`Exclude ${list}. ${why}`, `排除 ${list}。${why}`, `${list} 제외. ${why}`));
  }
  for (const c of p.clues) {
    if (c.type === 'rose' || c.type === 'solitude') {
      const count = c.type === 'rose' ? c.symbols.filter((s) => s.symbol === 0).length : symbolCells(p.clues).length;
      const eq = `${n} ÷ ${count} = ${n / count}`;
      reject(
        (k) => k * count !== n,
        t(
          `Each tile needs one symbol of this kind. There are ${count}, so we need ${count} tiles, each of area ${eq}.`,
          `每区必须恰有一个此类符号。共有 ${count} 个，因此分成 ${count} 区，每区 ${eq} 格。`,
          `각 구역에는 이 종류의 기호가 하나씩 필요합니다. 기호가 ${count}개이므로 구역당 ${eq}칸입니다.`,
        ),
      );
    } else if (c.type === 'range') {
      const lo = c.min ?? 1,
        hi = c.max ?? n,
        range = lo === hi ? String(lo) : `${lo}–${hi}`;
      reject(
        (k) => k < lo || k > hi,
        t(
          `The area clue requires ${range} cells per tile.`,
          `面积条件规定每区 ${range} 格。`,
          `넓이 조건은 구역당 ${range}칸입니다.`,
        ),
      );
    } else if (c.type === 'areaNumber' || c.type === 'polyomino') {
      const k = c.type === 'areaNumber' ? c.value : shapeSize(c.shape);
      const a = coord(g, c.cell);
      reject(
        (v) => v !== k,
        t(
          `The clue at ${a} fixes one tile at ${k} cells, so every copy has ${k}.`,
          `${a} 的线索指定 ${k} 格，所有同形块也必须为 ${k} 格。`,
          `${a}의 단서로 모든 조각이 ${k}칸입니다.`,
        ),
      );
    } else if (c.type === 'shapeBank') {
      const bank = new Set(c.shapes.map(shapeSize));
      reject(
        (k) => !bank.has(k),
        t('No listed shape has that area.', '形状库中没有这些面积。', '목록에 해당 넓이의 모양이 없습니다.'),
      );
    }
  }
  if (p.walls?.length)
    reject(
      (k) => k === n,
      t(
        'A printed wall separates two tiles.',
        '已有边界，至少需要两区。',
        '주어진 벽 때문에 두 구역 이상이 필요합니다.',
      ),
    );
  if (possible.size) {
    const list = [...possible].join(', ');
    lines.push(t(`Remaining tile area: ${list}.`, `剩余候选面积为 ${list}。`, `남은 넓이 후보는 ${list}입니다.`));
  }
  return lines.join('\n');
}

export type MatchEvidence =
  | { kind: 'sizes'; cases: NonNullable<Deduction['areaCases']> }
  | { kind: 'placements'; anchor: number; target: number; count: number; example: readonly number[]; joined: boolean }
  | { kind: 'twins'; trace: TwinTrace; a: number; b: number };

export function matchEvidence(state: State, d: Deduction): MatchEvidence | undefined {
  if (d.areaCases) return { kind: 'sizes', cases: d.areaCases };
  const g = state.grid,
    a = g.edgeA[d.edge],
    b = g.edgeB[d.edge];
  if (d.technique === 'match-twins') {
    const trace: TwinTrace = { candidates: 0, survivors: 0 };
    if (twinSupport(state, [], trace) && trace.survivors) return { kind: 'twins', trace, a, b };
  }
  if (d.technique !== 'shape-place') return;
  for (const comp of state.comps.values()) {
    const ps = comp.plc;
    if (!ps?.length) continue;
    for (const [u, v] of [
      [a, b],
      [b, a],
    ]) {
      if (!ps.every((p) => p.cells.includes(u) && p.cells.includes(v) === (d.value === JOIN))) continue;
      return {
        kind: 'placements',
        anchor: comp.cells[0],
        target: v,
        count: ps.length,
        example: ps[0].cells,
        joined: d.value === JOIN,
      };
    }
  }
}

export function explainMatch(ev: MatchEvidence, g: Grid, lang: WalkthroughLang): string {
  const t = local(lang),
    at = (c: number) => coord(g, c);
  if (ev.kind === 'placements') {
    const a = at(ev.anchor),
      b = at(ev.target),
      n = ev.count;
    const example = ev.example.map(at).join(', ');
    return t(
      `Trace the connected outlines through ${a} that respect the clues and walls. ${n} remain. One is (${example}). ${ev.joined ? 'Every outline includes' : 'No outline includes'} ${b}.`,
      `从 ${a} 沿未封边扩展，按线索和已有边界筛选，剩 ${n} 种摆法。例如（${example}）。${ev.joined ? '每种都包含' : '没有一种包含'} ${b}。`,
      `${a}에서 단서와 벽을 지키며 그리면 ${n}가지가 남습니다. 예시 (${example}). ${b}은 모두 ${ev.joined ? '포함됩니다' : '제외됩니다'}.`,
    );
  }
  if (ev.kind === 'sizes') {
    let balance = 0;
    for (let i = 0; i < g.cells; i++) if (g.active[i]) balance += ((i % g.w) + Math.floor(i / g.w)) % 2 ? 1 : -1;
    return (
      ev.cases
        .map((c) => {
          const where = c.cell === undefined ? '' : ' (' + at(c.cell) + ')';
          let prefix = String(c.size) + ' → ';
          if (!c.failure) return prefix + t('keep for comparison', '保留比较', '비교 후보');
          if (c.size === 2 && balance)
            return (
              prefix +
              t(
                `Every domino covers one black and one white cell. The board has ${Math.abs(balance)} extra cells of one color.`,
                `每个骨牌覆盖一黑一白两格，棋盘黑白格数却相差 ${Math.abs(balance)}。`,
                `도미노는 흑백 한 칸씩 덮지만 칸 수 차이가 ${Math.abs(balance)}입니다.`,
              )
            );
          if (c.example !== undefined) {
            const pair = at(g.edgeA[c.example]) + '–' + at(g.edgeB[c.example]);
            prefix +=
              pair + ' ' + (c.value === JOIN ? t('joins', '连通', '연결') : t('needs a wall', '画墙', '벽')) + ' → ';
          }
          if (c.failure === 'match' && c.size * 2 === g.activeCount)
            return (
              prefix +
              t(
                'no rotation or reflection can pair the two halves while respecting those edges',
                '旋转或翻转都无法在保留这些边的同时配出两块全等区域',
                '변을 지키며 돌리거나 뒤집어 두 조각을 맞출 수 없음',
              )
            );
          if (c.failure === 'match')
            return (
              prefix +
              t(
                'no common shape or pairing fits all regions',
                '找不到让所有区域同形的形状或配对',
                '공통 모양이나 대응이 없음',
              )
            );
          return (
            prefix +
            t(
              'the required pieces cannot fit the remaining constraints',
              '剩余空间和线索无法容纳所需区域',
              '남은 조건에 맞게 배치할 수 없음',
            ) +
            where
          );
        })
        .join('\n') +
      '\n' +
      t(
        'Keep only edges shared by every surviving size.',
        '只取所有保留面积都要求的边。',
        '남은 모든 넓이에서 일치하는 변만 표시합니다.',
      )
    );
  }
  const { to, from, orientation, candidates, survivors } = ev.trace;
  const start = g.active.indexOf(1);
  const first = t(
    `Call the piece containing ${at(start)} A. Try moving its first cell to each possible partner in B, including turns and flips. Reject a fit if a cell has neither a partner nor a source, or if it contradicts a known edge. The edge checks leave ${survivors} of ${candidates} geometric fits.`,
    `把含 ${at(start)} 的一块叫 A。逐格尝试它在 B 的对应位置，允许旋转、翻转。若某格既不能映出也不能映入，或与已知边界冲突，就排除。几何上可行的 ${candidates} 种对应中剩 ${survivors} 种。`,
    `${at(start)}을 포함하는 조각을 A라 하고 B의 각 칸에 돌리거나 뒤집어 맞춰 봅니다. 양방향 모두 대응이 없거나 기존 경계와 모순되면 제외합니다. ${candidates}가지 중 ${survivors}가지가 남습니다.`,
  );
  if (!to || !from || orientation === undefined || survivors !== 1)
    return (
      first +
      ' ' +
      t('All remaining pairings agree here.', '所有剩余配对都给出相同结论。', '모든 대응에서 이 변이 같습니다.')
    );
  const dx = orientation & 4 ? 'y' : 'x',
    dy = orientation & 4 ? 'x' : 'y';
  const transform = `${at(start)} → ${at(to[start])}, (x,y) → (${orientation & 1 ? '−' : ''}${dx},${orientation & 2 ? '−' : ''}${dy})`;
  const path = (cell: number) => {
    const cells = [cell];
    while (from[cell] >= 0 && cells.length <= g.activeCount) {
      cell = from[cell];
      if (cells.includes(cell)) return '';
      cells.push(cell);
    }
    return cells
      .reverse()
      .map((c, i) => at(c) + (i % 2 ? ' B' : ' A'))
      .join(' → ');
  };
  const paths = [path(ev.a), path(ev.b)].filter(Boolean).join('\n');
  return (
    first +
    '\n' +
    transform +
    '\n' +
    t(
      'Use offsets from the two anchors (right, down). A cell with no predecessor must be in A. Following the mapping switches pieces at each arrow. Equal letters join, different letters need a wall.',
      '用相对两锚点的位移（向右，向下）。没有前驱的格子只能属 A，每沿箭头走一次就换区。同字母连通，异字母画墙。',
      '두 기준점에서 오른쪽과 아래로의 변위를 씁니다. 이전 칸이 없으면 A입니다. 화살표마다 A와 B가 바뀝니다. 글자가 같으면 연결하고 다르면 벽을 긋습니다.',
    ) +
    '\n' +
    paths
  );
}
