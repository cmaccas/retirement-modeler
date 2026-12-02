import { useEffect, useState } from 'react';

// Categorical slots 1–3 of the validated reference palette (light / dark steps).
const LIGHT = { trad: '#257de0', roth: '#f47230', custom: '#00b894', grid: '#e6e6e6', axis: '#666666', text: '#191919', surface: '#ffffff' };
const DARK = { trad: '#338ced', roth: '#e76624', custom: '#00a888', grid: '#333333', axis: '#9c9c9c', text: '#efefef', surface: '#191919' };
export type Theme = typeof LIGHT;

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
