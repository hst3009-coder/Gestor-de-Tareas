import type { Color } from './types';

/** Fondo y texto de cada color, en claro y oscuro (contraste 4.5:1 o más). */
const PALETTE: Record<Color, { light: [string, string]; dark: [string, string]; dot: string }> = {
  orange: { light: ['#FDEBDB', '#8F420A'], dark: ['#4A2E17', '#F8B57E'], dot: '#F28C38' },
  green: { light: ['#DDF3E8', '#1B6544'], dark: ['#173D2D', '#7FD6AC'], dot: '#2F9E6E' },
  blue: { light: ['#DCE8FD', '#1D47C2'], dark: ['#1B2D52', '#9DBCFB'], dot: '#3B6FE0' },
  pink: { light: ['#FBE1EE', '#9C2459'], dark: ['#4A1C33', '#F29BC4'], dot: '#D9488F' },
  purple: { light: ['#EFE6FB', '#5B2EA6'], dark: ['#3A2E4A', '#CBB2F2'], dot: '#8A5CD6' },
  teal: { light: ['#D7F2F2', '#0D6262'], dark: ['#173D3D', '#7FD6D6'], dot: '#1F9C9C' },
  yellow: { light: ['#FFF1D6', '#7A4B00'], dark: ['#3D3218', '#F3CE7A'], dot: '#D9A21B' },
  gray: { light: ['#EEEDE8', '#45484F'], dark: ['#33353D', '#C5C7CD'], dot: '#8E9099' },
};

export function chipColors(color: Color, dark: boolean): { bg: string; fg: string; dot: string } {
  const p = PALETTE[color] ?? PALETTE.gray;
  const [bg, fg] = dark ? p.dark : p.light;
  return { bg, fg, dot: p.dot };
}

export const COLOR_NAMES: Record<Color, string> = {
  orange: 'Naranja',
  green: 'Verde',
  blue: 'Azul',
  pink: 'Rosado',
  purple: 'Morado',
  teal: 'Turquesa',
  yellow: 'Amarillo',
  gray: 'Gris',
};
