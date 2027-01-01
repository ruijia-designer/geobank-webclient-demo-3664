import { useMemo, useState } from 'react';
import type { Project } from '../types';

const UNKNOWN = '';
const yearKey = (year: string) => /^[1-9]\d{3}$/.test(year) ? year : UNKNOWN;

// Annual legend stops, from the newest year to the oldest.
const YEAR_PALETTE = [
  '#f4431d', '#f85a1d', '#fa7421', '#fb8c25', '#fca22a', '#fbb830', '#f9ce36',
  '#f3e13b', '#e1e63e', '#c7e744', '#a9e54d', '#8fe356', '#76e161', '#5fdf6f',
  '#4adf85', '#3adf9e', '#2fddb8', '#27d9d0', '#22d2e6', '#20c6f5', '#20b4fb',
  '#239ffc', '#2a88fb', '#3071f8', '#355ef5', '#3d4af0',
];

// Keep the same scale across searches, viewport changes and filter selections.
function yearScale(allowed: Project[]) {
  const years = [...new Set(allowed.map(p => yearKey(p.year)))].filter(Boolean).sort().reverse();
  const colors = new Map([[UNKNOWN, '#8595a3']]);
  if (!years.length) return colors;
  const newest = Number(years[0]);
  const span = newest - Number(years.at(-1)) || 1;
  for (const year of years) {
    const position = (newest - Number(year)) * (YEAR_PALETTE.length - 1) / span;
    const start = Math.floor(position);
    const end = Math.ceil(position);
    colors.set(year, start === end ? YEAR_PALETTE[start]
      : `color-mix(in srgb, ${YEAR_PALETTE[start]}, ${YEAR_PALETTE[end]} ${(position - start) * 100}%)`);
  }
  return colors;
}

export function useYearLegend(enabled: boolean, allowed: Project[], projects: Project[]) {
  const colors = useMemo(() => yearScale(allowed), [allowed]);
  const [pinned, setPinned] = useState<string | null>(null);
  const [preview, setPreview] = useState<string | null>(null);

  const visibleYears = new Set(enabled ? projects.map(p => yearKey(p.year)) : []);
  const items = [...visibleYears].sort().reverse().map(year => ({ year, color: colors.get(year)! }));

  // Do not bring back a hidden selection when a search is cleared.
  if (pinned !== null && !visibleYears.has(pinned)) setPinned(null);
  if (preview !== null && !visibleYears.has(preview)) setPreview(null);

  const active = preview ?? pinned;
  const styleForYear = enabled ? (year: string) => {
    const key = yearKey(year);
    return {
      color: colors.get(key)!,
      emphasis: active === null ? undefined : key === active ? 'match' : 'muted',
    };
  } : undefined;
  function clear() {
    setPreview(null);
    setPinned(null);
  }
  function toggle(year: string) {
    if (pinned === year) setPreview(null);
    setPinned(current => current === year ? null : year);
  }

  return { items, preview, pinned, setPreview, toggle, clear, styleForYear };
}
