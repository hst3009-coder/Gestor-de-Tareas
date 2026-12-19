// Cómo quiere ver la app quien la usa. Se guarda solo en este equipo.

import { useEffect, useState } from 'react';

export type ThemeMode = 'auto' | 'light' | 'dark';

export interface Prefs {
  theme: ThemeMode;
  accent: string;
  /** Tamaño de toda la interfaz. */
  zoom: number;
  name: string;
  /** Foto de portada elegida (data URL); vacío = la incluida. */
  cover: string;
  priorities: boolean;
  recent: boolean;
  /** Puntos en los días con pendientes del calendario. */
  dots: boolean;
}

const KEY = 'prefs';
export const DEFAULTS: Prefs = { theme: 'auto', accent: '#0a6cf5', zoom: 1, name: 'Halid', cover: '', priorities: true, recent: true, dots: false };
export const ACCENTS = [
  { color: '#0a6cf5', label: 'Azul' },
  { color: '#6a45d8', label: 'Morado' },
  { color: '#0f8a63', label: 'Verde' },
  { color: '#d9480f', label: 'Naranja' },
  { color: '#c81e5b', label: 'Rosa' },
  { color: '#39415e', label: 'Grafito' },
];

export function readPrefs(): Prefs {
  try {
    return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') };
  } catch {
    return DEFAULTS;
  }
}

export const isDark = (mode: ThemeMode, systemDark: boolean) => mode === 'dark' || (mode === 'auto' && systemDark);

const media = () => (typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-color-scheme: dark)') : null);

export function usePrefs() {
  const [prefs, setPrefs] = useState(readPrefs);
  const [systemDark, setSystemDark] = useState(() => !!media()?.matches);
  useEffect(() => {
    const query = media();
    const onChange = () => setSystemDark(!!query?.matches);
    query?.addEventListener('change', onChange);
    return () => query?.removeEventListener('change', onChange);
  }, []);
  const dark = isDark(prefs.theme, systemDark);
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = dark ? 'dark' : 'light';
    root.style.setProperty('--accent', prefs.accent);
    root.style.setProperty('zoom', String(prefs.zoom));
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#0e1220' : '#ffffff');
  }, [dark, prefs.accent, prefs.zoom]);

  /** Devuelve falso si no cupo en el almacenamiento del equipo. */
  const update = (change: Partial<Prefs>): boolean => {
    const next = { ...prefs, ...change };
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      return false;
    }
    setPrefs(next);
    return true;
  };
  return [prefs, update] as const;
}

/** Reduce una foto del teléfono para poder guardarla en el equipo. */
export async function shrinkPhoto(file: Blob, width = 1000): Promise<string> {
  const image = await createImageBitmap(file);
  const scale = Math.min(1, width / image.width);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.8);
}
