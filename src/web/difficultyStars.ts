import type { Lang } from './i18n.ts';

/** Presentation-only compaction: preserve the actual star count in puzzle data. */
const MAX_VISIBLE_STARS = 24;

/**
 * Show every star for ordinary ratings, including ratings above seven.
 * For extreme imported values, keep the UI usable while showing the exact
 * remaining count instead of allocating an unbounded number of glyphs.
 */
export function formatStars(stars: number): string {
  if (!Number.isSafeInteger(stars) || stars < 0) return '—';
  const visible = Math.min(stars, MAX_VISIBLE_STARS);
  return '★'.repeat(visible) +
    (stars > visible ? ` +${stars - visible}★` : '☆'.repeat(Math.max(0, 7 - stars)));
}

const TIER_NAMES: Record<Lang, readonly string[]> = {
  zh: ['入门', '简单', '较易', '中等', '较难', '困难', '专家', '大师', '极限'],
  en: ['Intro', 'Easy', 'Casual', 'Medium', 'Tricky', 'Hard', 'Expert', 'Master', 'Extreme'],
  ko: ['입문', '쉬움', '보통 하', '보통', '어려움 하', '어려움', '전문가', '마스터', '극한'],
};

/** Short localized difficulty label shown to the right of the top-left stars. */
export function formatDifficultyBadge(stars: number, lang: Lang): string {
  if (!Number.isSafeInteger(stars) || stars < 0) return '';
  const names = TIER_NAMES[lang] ?? TIER_NAMES.en;
  if (stars > 7) return `${stars}★ ${names[8]}`;
  return `${stars}/7 ${names[stars]}`;
}
