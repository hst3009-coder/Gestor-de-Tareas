// Copia local de Notion (desechable) y las escrituras. Lo que protege los datos:
// una lectura atrasada no pisa lo recién escrito, un fallo revierte solo su propiedad y crear no se repite solo.

import Dexie, { type Table } from 'dexie';
import { NotionError, type NotionClient } from './client';
import { patch, type NotionPage, type NotionSchema, type PropertyPatch, type PropertyValue } from './model';

export interface CachedPage {
  id: string;
  ds: string;
  page: NotionPage;
}

class Cache extends Dexie {
  pages!: Table<CachedPage, string>;
  schemas!: Table<NotionSchema, string>;
  constructor() {
    super('gestor-notion');
    this.version(1).stores({ pages: 'id, ds', schemas: 'id' });
  }
}

export const cache = new Cache();

let seq = 0;
/** Última escritura de cada página: su número y su hora. */
const writtenAt = new Map<string, { seq: number; at: number }>();
/** Notion tarda unos segundos en reflejar un cambio en sus consultas. */
const SETTLE_MS = 60_000;
const pending = new Map<string, number>();
const queues = new Map<string, Promise<unknown>>();
/** Último valor confirmado por Notion de cada propiedad con escrituras en curso. */
const confirmed = new Map<string, { value: PropertyValue; queued: number }>();
const reading = new Map<string, { again: boolean; done: Promise<void> }>();

const touch = (id: string) => writtenAt.set(id, { seq: ++seq, at: Date.now() });

export async function clearCache(): Promise<void> {
  writtenAt.clear();
  confirmed.clear();
  await Promise.all([cache.pages.clear(), cache.schemas.clear()]);
}

// ───────────── Lectura ─────────────

async function readOnce(client: NotionClient, ds: string): Promise<void> {
  const started = seq;
  const existing = (await cache.pages.where('ds').equals(ds).primaryKeys()) as string[];
  const schema = await client.retrieveDataSource(ds);
  const { pages, complete } = await client.query(ds);
  await cache.transaction('rw', cache.pages, cache.schemas, async () => {
    await cache.schemas.put({ id: ds, properties: schema.properties });
    const protectedId = (id: string) => {
      const last = writtenAt.get(id);
      return (pending.get(id) ?? 0) > 0 || (!!last && (last.seq > started || Date.now() - last.at < SETTLE_MS));
    };
    await cache.pages.bulkPut(pages.filter((p) => !protectedId(p.id)).map((page) => ({ id: page.id, ds, page })));
    if (complete) {
      const came = new Set(pages.map((p) => p.id));
      await cache.pages.bulkDelete(existing.filter((id) => !came.has(id) && !protectedId(id)));
    }
  });
  if (!complete) throw new NotionError(200, 'Notion no devolvió la base completa; puede faltar algo.');
}

/** Una sola lectura por base a la vez; si piden otra mientras tanto, corre al terminar. */
export function refresh(client: NotionClient, ds: string): Promise<void> {
  const current = reading.get(ds);
  if (current) {
    current.again = true;
    return current.done;
  }
  const state = { again: false, done: Promise.resolve() };
  reading.set(ds, state);
  state.done = (async () => {
    try {
      do {
        state.again = false;
        await readOnce(client, ds);
      } while (state.again);
    } finally {
      reading.delete(ds);
    }
  })();
  return state.done;
}

// ───────────── Escritura ─────────────

async function setProps(id: string, props: Record<string, PropertyValue>) {
  const row = await cache.pages.get(id);
  if (!row) return;
  await cache.pages.put({ ...row, page: { ...row.page, properties: { ...row.page.properties, ...props } } });
}

/** El cambio que se envía, con la forma que tiene una propiedad leída, para mostrarlo al instante. */
function preview(before: PropertyValue, change: PropertyPatch): PropertyValue {
  const next = { ...before, ...change } as PropertyValue;
  for (const key of ['title', 'rich_text'] as const) {
    if (key in change) {
      next[key] = (change[key] as { text: { content: string } }[]).map((t) => ({ type: 'text', plain_text: t.text.content }));
    }
  }
  return next;
}

/** Cambia propiedades: se ve al instante y, si Notion lo rechaza, se revierte solo lo cambiado. */
export async function write(client: NotionClient, id: string, changes: Record<string, PropertyPatch>): Promise<void> {
  const row = await cache.pages.get(id);
  if (!row) throw new NotionError(404, 'Ese elemento ya no está. Actualiza e inténtalo de nuevo.');
  const names = Object.keys(changes);
  const shown: Record<string, PropertyValue> = {};
  for (const name of names) {
    const before = row.page.properties[name];
    const key = `${id}\n${name}`;
    const entry = confirmed.get(key) ?? { value: before, queued: 0 };
    entry.queued++;
    confirmed.set(key, entry);
    shown[name] = preview(before, changes[name]);
  }
  pending.set(id, (pending.get(id) ?? 0) + 1);
  touch(id);
  await setProps(id, shown);

  const send = async () => {
    try {
      const saved = await client.updatePage(id, { properties: changes });
      for (const name of names) confirmed.get(`${id}\n${name}`)!.value = saved.properties[name] ?? shown[name];
    } finally {
      const revert: Record<string, PropertyValue> = {};
      for (const name of names) {
        const key = `${id}\n${name}`;
        const entry = confirmed.get(key)!;
        // Sin más cambios en cola, la pantalla queda igual a lo confirmado por Notion.
        if (--entry.queued === 0) {
          revert[name] = entry.value;
          confirmed.delete(key);
        }
      }
      touch(id);
      await setProps(id, revert);
      const left = pending.get(id)! - 1;
      if (left) pending.set(id, left);
      else pending.delete(id);
    }
  };

  const result = (queues.get(id) ?? Promise.resolve()).then(send, send);
  queues.set(id, result.catch(() => {}));
  return result;
}

/** Creaciones sin respuesta: antes de repetirlas se buscan en Notion. */
const UNCERTAIN_MS = 10 * 60_000;
const uncertainKey = (ds: string, title: string) => `incierta:${ds}:${title}`;

function uncertainSince(ds: string, title: string): string | null {
  const since = localStorage.getItem(uncertainKey(ds, title));
  return since && Date.now() - Date.parse(since) < UNCERTAIN_MS ? since : null;
}

/** Crea una página. No se muestra hasta que Notion la confirma, y nunca se repite sola. */
export async function create(
  client: NotionClient,
  ds: string,
  titleProp: string,
  title: string,
  props: Record<string, PropertyPatch>,
  template?: { type: 'default'; timezone: string },
): Promise<NotionPage> {
  // Notion redondea la hora de creación al minuto.
  const retrySince = uncertainSince(ds, title);
  const since = retrySince ?? new Date(Date.now() - 120_000).toISOString();
  const find = async () => {
    const { pages } = await client.query(ds, {
      and: [
        { property: titleProp, title: { equals: title } },
        { timestamp: 'created_time', created_time: { on_or_after: since } },
      ],
    });
    return pages[pages.length - 1];
  };
  let page = retrySince ? await find() : undefined;
  if (!page) {
    try {
      const properties = { ...props, [titleProp]: patch.title(title) };
      page = await (template ? client.createPage(ds, properties, undefined, template) : client.createPage(ds, properties));
    } catch (err) {
      // Sin respuesta o error del servidor: puede haberse creado.
      const status = err instanceof NotionError ? err.status : 0;
      if (status !== 0 && status < 500) throw err;
      page = await find().catch(() => undefined);
      if (!page) {
        localStorage.setItem(uncertainKey(ds, title), since);
        throw err;
      }
    }
  }
  localStorage.removeItem(uncertainKey(ds, title));
  touch(page.id);
  await cache.pages.put({ id: page.id, ds, page });
  return page;
}

/** A la papelera de Notion (se puede recuperar allí). */
export async function trash(client: NotionClient, id: string): Promise<void> {
  await (queues.get(id) ?? Promise.resolve());
  pending.set(id, (pending.get(id) ?? 0) + 1);
  try {
    await client.updatePage(id, { in_trash: true });
    touch(id);
    await cache.pages.delete(id);
  } finally {
    const left = pending.get(id)! - 1;
    if (left) pending.set(id, left);
    else pending.delete(id);
  }
}
