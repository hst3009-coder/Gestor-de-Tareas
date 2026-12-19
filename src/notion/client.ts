// Llamadas a la API de Notion: ritmo de ~3 por segundo, reintentos y paginación.

import type { NotionPage, NotionSchema, PropertyPatch } from './model';

export const NOTION_VERSION = '2026-03-11';
const BASE = 'https://api.notion.com/v1';

/** `status` 0 significa que no hubo respuesta (sin red o respuesta perdida). */
export class NotionError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = 'NotionError';
    this.status = status;
  }
}

export interface ClientOptions {
  token: string;
  fetchImpl?: typeof fetch;
  /** Separación mínima entre peticiones. */
  gapMs?: number;
  sleep?: (ms: number) => Promise<void>;
}

export interface FileRef {
  name?: string;
  file?: { url: string };
  external?: { url: string };
}

export interface Block {
  id: string;
  type: string;
  to_do?: { rich_text: { plain_text: string }[]; checked: boolean };
  audio?: FileRef;
  file?: FileRef;
  pdf?: FileRef;
}

export interface QueryResult {
  pages: NotionPage[];
  complete: boolean;
}

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export function createClient({ token, fetchImpl, gapMs = 340, sleep = wait }: ClientOptions) {
  let nextAt = 0;

  async function slot() {
    const now = Date.now();
    const at = Math.max(now, nextAt);
    nextAt = at + gapMs;
    if (at > now) await sleep(at - now);
  }

  /** `safeToRetry` es falso al crear: repetir podría duplicar. Un 429 sí se repite, porque no se procesó. */
  async function request<T>(method: string, path: string, body?: unknown, safeToRetry = true): Promise<T> {
    for (let attempt = 0; ; attempt++) {
      await slot();
      let res: Response;
      try {
        res = await (fetchImpl ?? fetch)(BASE + path, {
          method,
          headers: {
            Authorization: `Bearer ${token}`,
            'Notion-Version': NOTION_VERSION,
            // Con un archivo, el navegador pone su propio Content-Type.
            ...(body && !(body instanceof FormData) ? { 'Content-Type': 'application/json' } : {}),
          },
          body: body instanceof FormData ? body : body ? JSON.stringify(body) : undefined,
        });
      } catch {
        throw new NotionError(0, 'No hay respuesta de Notion. Revisa tu conexión.');
      }
      if (res.ok) {
        try {
          return (await res.json()) as T;
        } catch {
          throw new NotionError(0, 'La respuesta de Notion llegó incompleta.');
        }
      }
      const retry = res.status === 429 || (safeToRetry && res.status >= 500);
      if (retry && attempt < 3) {
        const after = Number(res.headers.get('Retry-After'));
        await sleep(after > 0 ? after * 1000 : 1000 * (attempt + 1));
        continue;
      }
      const detail = (await res.json().catch(() => null)) as { message?: string } | null;
      throw new NotionError(res.status, detail?.message ?? `Notion respondió ${res.status}`);
    }
  }

  return {
    retrieveDataSource: (id: string) => request<NotionSchema>('GET', `/data_sources/${id}`),

    /** Todas las páginas de la base. `complete` es falso si Notion avisa que cortó el resultado. */
    async query(id: string, filter?: unknown): Promise<QueryResult> {
      const pages: NotionPage[] = [];
      let cursor: string | undefined;
      let complete = true;
      do {
        const res = await request<{
          results: NotionPage[];
          has_more: boolean;
          next_cursor: string | null;
          request_status?: { type?: string };
        }>('POST', `/data_sources/${id}/query`, {
          page_size: 100,
          sorts: [{ timestamp: 'created_time', direction: 'ascending' }],
          ...(filter ? { filter } : {}),
          ...(cursor ? { start_cursor: cursor } : {}),
        });
        pages.push(...res.results);
        if (res.request_status?.type === 'incomplete') complete = false;
        cursor = res.has_more ? (res.next_cursor ?? undefined) : undefined;
      } while (cursor);
      return { pages, complete };
    },

    updatePage: (id: string, body: { properties?: Record<string, PropertyPatch>; in_trash?: boolean }) =>
      request<NotionPage>('PATCH', `/pages/${id}`, body),

    pageMarkdown: (id: string) => request<{ markdown: string; truncated: boolean }>('GET', `/pages/${id}/markdown?markdown_version=v2`),

    /** Los bloques de primer nivel de una página. */
    async blockChildren(id: string): Promise<Block[]> {
      const blocks: Block[] = [];
      let cursor: string | undefined;
      do {
        const res = await request<{ results: Block[]; has_more: boolean; next_cursor: string | null }>(
          'GET',
          `/blocks/${id}/children?page_size=100${cursor ? `&start_cursor=${cursor}` : ''}`,
        );
        blocks.push(...res.results);
        cursor = res.has_more ? (res.next_cursor ?? undefined) : undefined;
      } while (cursor);
      return blocks;
    },

    /** Solo cambia la marca: el texto de la casilla no se toca. Repetirlo da lo mismo. */
    setChecked: (blockId: string, checked: boolean) => request<unknown>('PATCH', `/blocks/${blockId}`, { to_do: { checked } }),

    appendBlocks: (id: string, children: unknown[]) => request<unknown>('PATCH', `/blocks/${id}/children`, { children, position: { type: 'end' } }, false),

    deleteBlock: (blockId: string) => request<unknown>('DELETE', `/blocks/${blockId}`),

    /** Sube un archivo y devuelve su id; hay que adjuntarlo antes de una hora. */
    async uploadFile(file: Blob, filename: string): Promise<string> {
      const { id } = await request<{ id: string }>('POST', '/file_uploads', { filename, content_type: file.type }, false);
      const form = new FormData();
      form.append('file', file, filename);
      await request<unknown>('POST', `/file_uploads/${id}/send`, form, false);
      return id;
    },

    createPage: (dataSourceId: string, properties: Record<string, PropertyPatch>, children?: unknown[], template?: { type: 'default'; timezone: string }) =>
      request<NotionPage>(
        'POST',
        '/pages',
        { parent: { type: 'data_source_id', data_source_id: dataSourceId }, properties, ...(children ? { children } : {}), ...(template ? { template } : {}) },
        false,
      ),

    /** Todas las bases de datos que la conexión puede ver. */
    async searchDataSources(): Promise<{ id: string; title: string }[]> {
      const found: { id: string; title: string }[] = [];
      let cursor: string | undefined;
      do {
        const res = await request<{ results: { id: string; title?: { plain_text: string }[] }[]; has_more: boolean; next_cursor: string | null }>('POST', '/search', {
          filter: { property: 'object', value: 'data_source' },
          page_size: 100,
          ...(cursor ? { start_cursor: cursor } : {}),
        });
        found.push(...res.results.map((r) => ({ id: r.id, title: (r.title ?? []).map((t) => t.plain_text).join('') })));
        cursor = res.has_more ? (res.next_cursor ?? undefined) : undefined;
      } while (cursor);
      return found;
    },
  };
}

export type NotionClient = ReturnType<typeof createClient>;
