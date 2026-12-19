// El tracker de hábitos: "Habitos" tiene un registro por día y una casilla por hábito.

import { addDays } from '../domain/dates';
import type { NotionClient } from './client';
import { localDay, patch, titleName, type NotionPage, type NotionSchema } from './model';
import { cache, create, refresh } from './store';

export const HABITS_ID = '2eb43338-cae9-80e2-a8ed-000ba3c662fd';
/** Los que se quieren evitar; se cambian dentro de la pantalla. */
export const AVOID_DEFAULT = ['Beber Refresco', 'Ver Redes Sociales Primero'];

export const habitNames = (schema: NotionSchema) =>
  Object.keys(schema.properties)
    .filter((name) => schema.properties[name].type === 'checkbox')
    .sort((a, b) => a.localeCompare(b, 'es'));

/** Los registros de un día, el más antiguo primero. */
export const recordsOf = (pages: NotionPage[], day: string) =>
  pages
    .filter((p) => {
      const date = p.properties['Fecha']?.date;
      return date && localDay(date.start) === day;
    })
    .sort((a, b) => a.created_time.localeCompare(b.created_time));

/** Cuántos hábitos se cumplieron: marcados, o sin marcar si es uno a evitar. */
export function score(page: NotionPage | undefined, names: string[], avoid: string[]) {
  const done = page ? names.filter((n) => !!page.properties[n]?.checkbox !== avoid.includes(n)).length : 0;
  return { done, total: names.length, percent: names.length ? Math.round((done / names.length) * 100) : 0 };
}

export const lastDays = (today: string, count = 7) => Array.from({ length: count }, (_, i) => addDays(today, i - count + 1));

const stored = async () => (await cache.pages.where('ds').equals(HABITS_ID).toArray()).map((r) => r.page);

/** Crea el registro de hoy con la plantilla de la base, mirando antes que no exista. */
export async function createToday(client: NotionClient, today: string): Promise<void> {
  await refresh(client, HABITS_ID);
  const pages = await stored();
  if (recordsOf(pages, today).length) return;
  const schema = await cache.schemas.get(HABITS_ID);
  const title = (pages[0] && titleName(pages[0])) || Object.keys(schema?.properties ?? {}).find((k) => schema!.properties[k].type === 'title') || 'Name';
  await create(client, HABITS_ID, title, 'Habitos', { Fecha: patch.date({ start: today, end: null }) }, { type: 'default', timezone: 'America/Santo_Domingo' });
}
