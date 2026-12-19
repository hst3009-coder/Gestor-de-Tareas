// Las bases que alimentan Hoy y Abierto, y qué significa "abierto" en cada una.

import { doneNames, localDay, patch, titleOf, type NotionPage, type NotionSchema, type PropertyPatch } from './model';

export type Kind = 'tarea' | 'evento' | 'proyecto' | 'pendiente' | 'receta' | 'nota' | 'fila';

export interface Source {
  id: string;
  kind: Kind;
  label: string;
  statusProp?: string;
  checkboxProp?: string;
  dateProp: string;
  /** Propiedad de selección que se muestra junto al título. */
  tagProp: string;
  include?: (page: NotionPage) => boolean;
}

export const TASKS_ID = '1c143338-cae9-82be-8b90-07b4a3bca7d5';

export const LISTS_ID = 'ef0e69dd-c071-4ec2-a9a9-4597ec16345c';
export const RECIPES_ID = '2e543338-cae9-810b-b0a6-000b28cf5eaa';

/** No entra en Abierto: no tiene nada que terminar. */
export const RECIPES: Source = { id: RECIPES_ID, kind: 'receta', label: 'Recetas', dateProp: '', tagProp: 'Tipo de Comida' };

export const NOTES_ID = '1b643338-cae9-82e6-a5ee-87d0641d670d';

export const NOTES: Source = { id: NOTES_ID, kind: 'nota', label: 'Notas', dateProp: '', tagProp: 'Tipo' };

export const EVENTS_ID = '40843338-cae9-820e-b37e-0722c69196cb';

export const SOURCES: Source[] = [
  { id: TASKS_ID, kind: 'tarea', label: 'Tareas', statusProp: 'Estado', dateProp: 'Fecha límite', tagProp: 'Área' },
  { id: EVENTS_ID, kind: 'evento', label: 'Eventos', statusProp: 'Estado', dateProp: 'Fecha', tagProp: 'Tipo' },
  { id: '45643338-cae9-8260-95d0-878480ad0eda', kind: 'proyecto', label: 'Proyectos', statusProp: 'Estado', dateProp: 'Fecha objetivo', tagProp: 'Área' },
  {
    id: LISTS_ID,
    kind: 'pendiente',
    label: 'Pendientes',
    checkboxProp: 'Hecho',
    dateProp: 'Fecha',
    tagProp: 'Quién',
    include: (p) => p.properties['Lista']?.select?.name === 'Pendientes' && p.properties['Quién']?.select?.name !== 'Pareja',
  },
];

export interface Item {
  page: NotionPage;
  source: Source;
  title: string;
  /** Día local de la fecha, si tiene. */
  day: string | null;
  tag: string | null;
  priority: string | null;
}

export function isOpen(source: Source, page: NotionPage, schema: NotionSchema): boolean {
  if (page.in_trash || (source.include && !source.include(page))) return false;
  if (source.checkboxProp) return !page.properties[source.checkboxProp]?.checkbox;
  const value = page.properties[source.statusProp!]?.status?.name;
  return !value || !doneNames(schema.properties[source.statusProp!]).includes(value);
}

export function toItem(source: Source, page: NotionPage): Item {
  const date = page.properties[source.dateProp]?.date;
  return {
    page,
    source,
    title: titleOf(page),
    day: date ? localDay(date.start) : null,
    tag: page.properties[source.tagProp]?.select?.name ?? null,
    priority: page.properties['Prioridad']?.select?.name ?? null,
  };
}

/** Con fecha primero (la más antigua arriba), luego lo más reciente. */
export function sortItems(items: Item[]): Item[] {
  return [...items].sort(
    (a, b) => (a.day ?? '9999').localeCompare(b.day ?? '9999') || b.page.created_time.localeCompare(a.page.created_time),
  );
}

const RANK: Record<string, number> = { Alta: 0, Media: 1, Baja: 2 };

/** Primero la prioridad más alta; a igualdad, la fecha más cercana. */
export function byPriority(items: Item[]): Item[] {
  return sortItems(items).sort((a, b) => (RANK[a.priority ?? ''] ?? 3) - (RANK[b.priority ?? ''] ?? 3));
}

/** El orden de la pantalla Tareas: por día y, dentro del día, por prioridad. */
export const byDayAndPriority = (items: Item[]): Item[] => byPriority(items).sort((a, b) => (a.day ?? '9999').localeCompare(b.day ?? '9999'));

/** De las tareas con fecha de hoy, cuántas ya están hechas. */
export function todayProgress(tasks: NotionPage[], schema: NotionSchema | undefined, today: string) {
  const source = SOURCES[0];
  const due = tasks.map((p) => ({ p, day: toItem(source, p).day })).filter((x) => x.day === today);
  return { total: due.length, done: schema ? due.filter((x) => !isOpen(source, x.p, schema)).length : 0 };
}

export const forToday = (items: Item[], today: string) => items.filter((i) => i.day !== null && i.day <= today);

/** Cambio que marca el elemento como terminado, o `null` si la base no tiene con qué. */
export function donePatch(source: Source, schema: NotionSchema): Record<string, PropertyPatch> | null {
  if (source.checkboxProp) return { [source.checkboxProp]: patch.checkbox(true) };
  const done = doneNames(schema.properties[source.statusProp!])[0];
  return done ? { [source.statusProp!]: patch.status(done) } : null;
}
