import { createClient, NotionError, type NotionClient } from './client';
import { doneNames, isPlainText, moveDate, patch, todoName, type NotionPage, type NotionSchema } from './model';
import { byPriority, donePatch, isOpen, SOURCES, todayProgress, toItem } from './sources';
import { cache, clearCache, create, refresh, trash, write } from './store';

// Respuestas simuladas: solo existen dentro de las pruebas.
const page = (id: string, title: string, estado = 'Por hacer'): NotionPage => ({
  id,
  created_time: '2026-12-01T10:00:00.000Z',
  properties: {
    Tarea: { type: 'title', title: [{ type: 'text', plain_text: title }] },
    Estado: { type: 'status', status: { name: estado } },
  },
});

const schema: NotionSchema = {
  id: 'ds',
  properties: {
    Estado: {
      type: 'status',
      status: {
        options: [
          { id: 'a', name: 'Por hacer' },
          { id: 'b', name: 'Hecho' },
        ],
        groups: [
          { name: 'To-do', option_ids: ['a'] },
          { name: 'Complete', option_ids: ['b'] },
        ],
      },
    },
  },
};

function fake(over: Partial<NotionClient> = {}): NotionClient {
  return {
    retrieveDataSource: async () => schema,
    query: async () => ({ pages: [], complete: true }),
    updatePage: async (id) => page(id, 'x'),
    createPage: async () => page('new', 'x'),
    pageMarkdown: async () => ({ markdown: '', truncated: false }),
    appendBlocks: async () => ({}),
    blockChildren: async () => [],
    setChecked: async () => ({}),
    deleteBlock: async () => ({}),
    searchDataSources: async () => [],
    uploadFile: async () => 'file',
    ...over,
  };
}

function deferred<T>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((a, b) => {
    resolve = a;
    reject = b;
  });
  return { promise, resolve, reject };
}

const titleIn = async (id: string) => (await cache.pages.get(id))?.page.properties.Tarea.title?.[0].plain_text;
const statusIn = async (id: string) => (await cache.pages.get(id))?.page.properties.Estado.status?.name;
const seed = (p: NotionPage) => cache.pages.put({ id: p.id, ds: 'ds', page: p });

beforeEach(async () => {
  localStorage.clear();
  await clearCache();
});

describe('cliente', () => {
  const res = (status: number, body: unknown, headers: Record<string, string> = {}) =>
    new Response(JSON.stringify(body), { status, headers });
  const make = (responses: Response[]) => {
    const calls: unknown[] = [];
    const client = createClient({
      token: 't',
      gapMs: 0,
      sleep: async () => {},
      fetchImpl: (async (_u: string, init: RequestInit) => {
        calls.push(init.body);
        return responses.shift()!;
      }) as unknown as typeof fetch,
    });
    return { client, calls };
  };

  it('junta todas las páginas y avisa si Notion cortó el resultado', async () => {
    const { client } = make([
      res(200, { results: [page('1', 'a')], has_more: true, next_cursor: 'c' }),
      res(200, { results: [page('2', 'b')], has_more: false, next_cursor: null, request_status: { type: 'incomplete' } }),
    ]);
    const out = await client.query('ds');
    expect(out.pages.map((p) => p.id)).toEqual(['1', '2']);
    expect(out.complete).toBe(false);
  });

  it('reintenta un 429 pero no repite una creación que dio 500', async () => {
    const ok = make([res(429, {}, { 'Retry-After': '1' }), res(200, schema)]);
    await ok.client.retrieveDataSource('ds');
    expect(ok.calls).toHaveLength(2);
    const bad = make([res(500, {}), res(200, page('1', 'a'))]);
    await expect(bad.client.createPage('ds', {})).rejects.toMatchObject({ status: 500 });
    expect(bad.calls).toHaveLength(1);
  });
});

describe('lectura', () => {
  it('no pisa una escritura hecha después de empezar a leer, ni borra lo recién creado', async () => {
    await seed(page('1', 'viejo'));
    const slow = deferred<{ pages: NotionPage[]; complete: boolean }>();
    const client = fake({ query: () => slow.promise, createPage: async () => page('2', 'nueva') });
    const reading = refresh(client, 'ds');
    await new Promise((r) => setTimeout(r, 10));
    await write(fake({ updatePage: async () => page('1', 'nuevo') }), '1', { Tarea: patch.title('nuevo') });
    await create(client, 'ds', 'Tarea', 'nueva', {});
    slow.resolve({ pages: [page('1', 'viejo')], complete: true });
    await reading;
    expect(await titleIn('1')).toBe('nuevo');
    expect(await titleIn('2')).toBe('nueva');
  });

  it('borra lo que ya no está solo si la lectura llegó completa', async () => {
    await seed(page('1', 'a'));
    await expect(refresh(fake({ query: async () => ({ pages: [], complete: false }) }), 'ds')).rejects.toThrow();
    expect(await cache.pages.count()).toBe(1);
    await refresh(fake(), 'ds');
    expect(await cache.pages.count()).toBe(0);
  });
});

describe('escritura', () => {
  it('si falla, revierte solo lo cambiado', async () => {
    await seed(page('1', 'a'));
    const client = fake({ updatePage: async () => Promise.reject(new NotionError(400, 'no')) });
    await expect(write(client, '1', { Estado: patch.status('Hecho') })).rejects.toThrow('no');
    expect(await statusIn('1')).toBe('Por hacer');
    expect(await titleIn('1')).toBe('a');
  });

  it('el primer fallo no deshace un segundo cambio en cola que sí entra', async () => {
    await seed(page('1', 'a'));
    const first = deferred<NotionPage>();
    let n = 0;
    const client = fake({ updatePage: () => (n++ === 0 ? first.promise : Promise.resolve(page('1', 'c'))) });
    const one = write(client, '1', { Tarea: patch.title('b') });
    await new Promise((r) => setTimeout(r, 10));
    const two = write(client, '1', { Tarea: patch.title('c') });
    first.reject(new NotionError(400, 'no'));
    await expect(one).rejects.toThrow();
    await two;
    expect(await titleIn('1')).toBe('c');
  });

  it('si se pierde la respuesta al crear, adopta la página en vez de duplicarla', async () => {
    let creations = 0;
    const client = fake({
      createPage: async () => {
        creations++;
        throw new NotionError(0, 'sin respuesta');
      },
      query: async () => ({ pages: [page('9', 'x')], complete: true }),
    });
    await expect(create(client, 'ds', 'Tarea', 'x', {})).resolves.toMatchObject({ id: '9' });
    expect(creations).toBe(1);
  });

  it('una lectura atrasada justo después de crear no borra la tarea nueva', async () => {
    await create(fake({ createPage: async () => page('2', 'nueva') }), 'ds', 'Tarea', 'nueva', {});
    await refresh(fake(), 'ds');
    expect(await titleIn('2')).toBe('nueva');
  });

  it('tras una creación incierta, el siguiente intento la busca antes de crear', async () => {
    let creations = 0;
    let found: NotionPage[] = [];
    const client = fake({
      createPage: async () => {
        creations++;
        throw new NotionError(0, 'sin respuesta');
      },
      query: async () => ({ pages: found, complete: true }),
    });
    await expect(create(client, 'ds', 'Tarea', 'x', {})).rejects.toThrow();
    found = [page('9', 'x')];
    await expect(create(client, 'ds', 'Tarea', 'x', {})).resolves.toMatchObject({ id: '9' });
    expect(creations).toBe(1);
  });

  it('manda a la papelera y quita de la copia', async () => {
    await seed(page('1', 'a'));
    const update = vi.fn(async () => page('1', 'a'));
    await trash(fake({ updatePage: update }), '1');
    expect(update).toHaveBeenCalledWith('1', { in_trash: true });
    expect(await cache.pages.count()).toBe(0);
  });
});

describe('modelo', () => {
  it('mueve una fecha con hora conservando hora, zona y duración', () => {
    expect(moveDate({ start: '2026-12-18T23:30:00.000-04:00', end: '2026-12-19T00:30:00.000-04:00' }, '2026-12-20')).toEqual({
      start: '2026-12-20T23:30:00.000-04:00',
      end: '2026-12-21T00:30:00.000-04:00',
    });
    expect(moveDate(null, '2026-12-20')).toEqual({ start: '2026-12-20', end: null });
  });

  it('reconoce el grupo completado y qué está abierto', () => {
    const tareas = SOURCES[0];
    expect(doneNames(schema.properties.Estado)).toEqual(['Hecho']);
    expect(todoName(schema.properties.Estado)).toBe('Por hacer');
    expect(isOpen(tareas, page('1', 'a'), schema)).toBe(true);
    expect(isOpen(tareas, page('1', 'a', 'Hecho'), schema)).toBe(false);
    expect(donePatch(tareas, schema)).toEqual({ Estado: { status: { name: 'Hecho' } } });
  });

  it('el texto con enlaces no se edita', () => {
    expect(isPlainText([{ type: 'text', plain_text: 'a', annotations: { bold: false, color: 'default' } }])).toBe(true);
    expect(isPlainText([{ type: 'text', plain_text: 'a', href: 'https://x' }])).toBe(false);
  });
});

describe('inicio', () => {
  const tareas = SOURCES[0];
  const task = (id: string, estado: string, prioridad: string | null, fecha: string) => {
    const p = page(id, id, estado);
    p.properties.Prioridad = { type: 'select', select: prioridad ? { name: prioridad } : null };
    p.properties['Fecha límite'] = { type: 'date', date: { start: fecha, end: null } };
    return p;
  };

  it('ordena por prioridad y luego por fecha', () => {
    const items = [task('sin', 'Por hacer', null, '2026-12-01'), task('baja', 'Por hacer', 'Baja', '2026-12-01'), task('alta', 'Por hacer', 'Alta', '2026-12-30')].map((p) => toItem(tareas, p));
    expect(byPriority(items).map((i) => i.title)).toEqual(['alta', 'baja', 'sin']);
  });

  it('cuenta las hechas entre las de hoy', () => {
    const pages = [task('a', 'Hecho', null, '2026-12-19'), task('b', 'Por hacer', null, '2026-12-19'), task('c', 'Hecho', null, '2026-12-18')];
    expect(todayProgress(pages, schema, '2026-12-19')).toEqual({ done: 1, total: 2 });
  });
});
