// Lectura de propiedades de Notion y armado de los cambios que se envían. Sin efectos.

import { addDays, fromISODate, isISODate, toISODate } from '../domain/dates';

export interface RichText {
  type: string;
  plain_text: string;
  href?: string | null;
  annotations?: Record<string, boolean | string>;
}

export interface DateValue {
  start: string;
  end: string | null;
  time_zone?: string | null;
}

export interface Option {
  id?: string;
  name: string;
  color?: string;
}

export interface PropertyValue {
  id?: string;
  type: string;
  title?: RichText[];
  rich_text?: RichText[];
  select?: Option | null;
  status?: Option | null;
  multi_select?: Option[];
  date?: DateValue | null;
  checkbox?: boolean;
  number?: number | null;
  url?: string | null;
}

export interface NotionPage {
  id: string;
  created_time: string;
  url?: string;
  in_trash?: boolean;
  properties: Record<string, PropertyValue>;
}

export interface SchemaProperty {
  id?: string;
  type: string;
  select?: { options: Option[] };
  status?: { options: Option[]; groups: { name: string; option_ids: string[] }[] };
  multi_select?: { options: Option[] };
}

export interface NotionSchema {
  id: string;
  title?: unknown;
  properties: Record<string, SchemaProperty>;
}

export type PropertyPatch = Record<string, unknown>;

export function titleName(page: NotionPage): string {
  return Object.keys(page.properties).find((k) => page.properties[k].type === 'title') ?? '';
}

export function titleOf(page: NotionPage): string {
  return (page.properties[titleName(page)]?.title ?? []).map((t) => t.plain_text).join('');
}

/** El texto con enlaces, menciones o formato solo se edita en Notion, para no aplanarlo. */
export function isPlainText(parts: RichText[] | undefined): boolean {
  return (parts ?? []).every(
    (p) => p.type === 'text' && !p.href && Object.entries(p.annotations ?? {}).every(([k, v]) => (k === 'color' ? v === 'default' : !v)),
  );
}

/** Notion admite como máximo 2000 caracteres por bloque de texto. */
function textParts(text: string) {
  const parts: { text: { content: string } }[] = [];
  for (let i = 0; i < text.length; i += 2000) parts.push({ text: { content: text.slice(i, i + 2000) } });
  return parts;
}

export const patch = {
  title: (text: string): PropertyPatch => ({ title: textParts(text) }),
  text: (text: string): PropertyPatch => ({ rich_text: textParts(text) }),
  select: (name: string | null): PropertyPatch => ({ select: name ? { name } : null }),
  status: (name: string): PropertyPatch => ({ status: { name } }),
  checkbox: (v: boolean): PropertyPatch => ({ checkbox: v }),
  multi: (names: string[]): PropertyPatch => ({ multi_select: names.map((name) => ({ name })) }),
  number: (v: number | null): PropertyPatch => ({ number: v }),
  url: (v: string): PropertyPatch => ({ url: v || null }),
  date: (v: DateValue | null): PropertyPatch => ({ date: v }),
  relation: (ids: string[]): PropertyPatch => ({ relation: ids.map((id) => ({ id })) }),
};

/** Nombres de las opciones del grupo "completado" de una propiedad de estado. */
export function doneNames(prop: SchemaProperty | undefined): string[] {
  const status = prop?.status;
  if (!status) return [];
  const group = status.groups.find((g) => /^complet/i.test(g.name)) ?? status.groups[status.groups.length - 1];
  return status.options.filter((o) => o.id && group?.option_ids.includes(o.id)).map((o) => o.name);
}

/** Opción "por hacer" de una propiedad de estado. */
export function todoName(prop: SchemaProperty | undefined): string {
  const status = prop?.status;
  const ids = status?.groups.find((g) => /^to.?do|^por hacer/i.test(g.name))?.option_ids ?? status?.groups[0]?.option_ids;
  return status?.options.find((o) => o.id && ids?.includes(o.id))?.name ?? 'Por hacer';
}

// ───────────── Fechas ─────────────

/** Día local (AAAA-MM-DD) de una fecha de Notion, con o sin hora. */
export function localDay(value: string): string {
  return isISODate(value) ? value : toISODate(new Date(value));
}

export function localTime(value: string): string | null {
  if (isISODate(value)) return null;
  return new Date(value).toLocaleTimeString('es-DO', { hour: 'numeric', minute: '2-digit' });
}

/** Mueve la fecha para que empiece el día `day`, conservando hora, zona y duración. */
export function moveDate(current: DateValue | null | undefined, day: string): DateValue {
  if (!current) return { start: day, end: null };
  const delta = Math.round((fromISODate(day).getTime() - fromISODate(localDay(current.start)).getTime()) / 86_400_000);
  const shift = (v: string) => addDays(v.slice(0, 10), delta) + v.slice(10);
  return {
    start: shift(current.start),
    end: current.end ? shift(current.end) : null,
    ...(current.time_zone ? { time_zone: current.time_zone } : {}),
  };
}
