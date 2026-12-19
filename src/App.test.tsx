import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import App from './App';
import { cache, clearCache } from './notion/store';

beforeAll(() => {
  window.matchMedia ??= ((query: string) => ({ matches: false, media: query })) as unknown as typeof window.matchMedia;
});

beforeEach(async () => {
  localStorage.clear();
  await clearCache();
});

afterEach(() => vi.unstubAllGlobals());

describe('App', () => {
  it('sin token pide conectar Notion', () => {
    render(<App />);
    expect(screen.getByLabelText('Token de Notion')).toBeTruthy();
  });

  it('muestra lo abierto y abre su detalle', async () => {
    // Respuesta simulada: solo para la prueba.
    const tasks = '1c143338-cae9-82be-8b90-07b4a3bca7d5';
    const page = {
      id: 'p1',
      created_time: '2026-12-01T10:00:00.000Z',
      properties: {
        Tarea: { type: 'title', title: [{ type: 'text', plain_text: 'Tarea de prueba' }] },
        Estado: { type: 'status', status: { name: 'Por hacer' } },
      },
    };
    vi.stubGlobal('fetch', async (url: string) => {
      const json = (body: unknown) => new Response(JSON.stringify(body));
      if (url.endsWith('/query')) return json({ results: url.includes(tasks) ? [page] : [], has_more: false });
      return json({ properties: { Tarea: { type: 'title' }, Estado: { type: 'status', status: { options: [], groups: [] } } } });
    });
    localStorage.setItem('notion-token', 'x');
    render(<App />);
    fireEvent.click(await screen.findByText('Tarea de prueba', {}, { timeout: 4000 }));
    await waitFor(() => expect(screen.getByRole('dialog', { name: 'Tareas' })).toBeTruthy());
    expect(await cache.pages.count()).toBe(1);
  });
});
