import { useEffect, useState } from 'react';

// Categorical slots 1–3 of the validated reference palette (light / dark steps).
const LIGHT = { dark: false, trad: '#257de0', roth: '#f47230', custom: '#00b894', grid: '#e6e6e6', axis: '#666666', text: '#191919', surface: '#ffffff' };
const DARK = { dark: true, trad: '#338ced', roth: '#e76624', custom: '#00a888', grid: '#333333', axis: '#9c9c9c', text: '#efefef', surface: '#191919' };
export type Theme = Omit<typeof LIGHT, 'dark'> & { dark: boolean };

export function useTheme(): Theme {
  const q = typeof window !== 'undefined' ? window.matchMedia('(prefers-color-scheme: dark)') : null;
  const [dark, setDark] = useState(q?.matches ?? false);
  useEffect(() => {
    if (!q) return;
    const h = (e: MediaQueryListEvent) => setDark(e.matches);
    q.addEventListener('change', h);
    return () => q.removeEventListener('change', h);
  }, []);
  return dark ? DARK : LIGHT;
}

export const seriesColor = (t: Theme, id: string) => (id === 'trad' ? t.trad : id === 'roth' ? t.roth : t.custom);

/** Diverging endpoints: Traditional (blue) ↔ gray ↔ Roth (orange). Deep steps for the ends. */
export const DIVERGING = {
  light: { neg: '#0f4a96', mid: '#efefef', pos: '#b8440f' },
  dark: { neg: '#519ced', mid: '#383838', pos: '#f08a55' },
};
