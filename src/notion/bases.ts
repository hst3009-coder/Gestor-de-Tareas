// Cualquier base de datos que la conexión pueda ver: cómo se llama y cómo mostrarla según sus columnas.

import type { NotionPage, NotionSchema } from './model';
import type { Source } from './sources';

export interface BaseInfo {
  id: string;
  title: string;
}

const firstOf = (schema: NotionSchema, type: string) => Object.keys(schema.properties).find((k) => schema.properties[k].type === type);

export function genericSource(base: BaseInfo, schema: NotionSchema): Source {
  const status = firstOf(schema, 'status');
  return {
    id: base.id,
    kind: 'fila',
    label: base.title || 'Sin título',
    statusProp: status,
    // Solo una casilla que diga "hecho": marcar cualquier otra cambiaría un dato ajeno.
    checkboxProp: status ? undefined : Object.keys(schema.properties).find((k) => schema.properties[k].type === 'checkbox' && /^(hecho|completad[oa]|terminad[oa]|listo|done)$/i.test(k.trim())),
    dateProp: firstOf(schema, 'date') ?? '',
    tagProp: firstOf(schema, 'select') ?? '',
  };
}

export interface Column {
  name: string;
  options: { name: string; color?: string }[];
}

/** La columna por la que se arma el tablero: el estado, o si no hay, la primera selección. */
export function boardColumn(schema: NotionSchema): Column | null {
  const name = firstOf(schema, 'status') ?? firstOf(schema, 'select');
  if (!name) return null;
  const prop = schema.properties[name];
  return { name, options: (prop.status?.options ?? prop.select?.options ?? []).map((o) => ({ name: o.name, color: o.color })) };
}

export const groupBy = (pages: NotionPage[], column: Column) =>
  [...column.options.map((o) => o.name), null].map((option) => ({
    option,
    pages: pages.filter((p) => ((p.properties[column.name]?.status ?? p.properties[column.name]?.select)?.name ?? null) === option),
  }));

/** El texto corto de una celda. */
export function cellText(page: NotionPage, name: string, titles: Map<string, string>): string {
  const v = page.properties[name] as unknown as Record<string, any> | undefined;
  if (!v) return '';
  const raw = v[v.type as string];
  if (raw === null || raw === undefined) return '';
  if (v.type === 'title' || v.type === 'rich_text') return raw.map((t: { plain_text: string }) => t.plain_text).join('');
  if (v.type === 'select' || v.type === 'status') return raw.name;
  if (v.type === 'multi_select') return raw.map((o: { name: string }) => o.name).join(', ');
  if (v.type === 'checkbox') return raw ? '✓' : '';
  if (v.type === 'date') return raw.start.slice(0, 10);
  if (v.type === 'relation') return raw.map((r: { id: string }) => titles.get(r.id) ?? '…').join(', ');
  if (v.type === 'formula') return raw[raw.type] === null || typeof raw[raw.type] === 'object' ? '' : String(raw[raw.type]);
  if (v.type === 'people') return raw.map((p: { name?: string }) => p.name ?? '').join(', ');
  if (typeof raw === 'object') return '';
  return String(raw);
}

/** Las columnas, con el título primero. */
export const columnsOf = (schema: NotionSchema) =>
  Object.keys(schema.properties).sort((a, b) => Number(schema.properties[b].type === 'title') - Number(schema.properties[a].type === 'title'));
