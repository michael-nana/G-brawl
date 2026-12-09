// src/brand.ts — palette blanc / noir / un peu de rouge
export const brand = {
  bg: '#FBFAF8',
  panel: '#FFFFFF',
  ink: '#0E0E0E',
  muted: '#6F6F6F',
  border: '#ECEAE6',
  soft: '#F0EEEA',
  red: '#E5262B',
};

export type ThemeMode = 'light' | 'dark';
export type BrandColors = typeof brand;

export const darkBrand: BrandColors = {
  bg: '#0B0B0B',
  panel: '#151515',
  ink: '#F7F7F7',
  muted: '#A8A8A8',
  border: '#303030',
  soft: '#222222',
  red: '#FF555A',
};

export function brandFor(mode: ThemeMode): BrandColors {
  return mode === 'dark' ? darkBrand : brand;
}

export function colorsFor(mode: ThemeMode) {
  const palette = brandFor(mode);
  return {
    background: palette.bg,
    panel: palette.panel,
    panel2: palette.soft,
    border: palette.border,
    text: palette.ink,
    muted: palette.muted,
    accent: mode === 'dark' ? '#FFFFFF' : '#111111',
    accentSoft: palette.soft,
    accent2: '#B99AFF',
    danger: mode === 'dark' ? '#FF7E89' : '#C92F3A',
    success: mode === 'dark' ? '#9DE3B3' : '#267A46',
  };
}
