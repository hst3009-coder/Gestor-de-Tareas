import { NotionError, type NotionClient } from './client';
import { appendLines, UncertainAppend } from './content';

// Respuestas simuladas: solo existen dentro de las pruebas.
function fake(markdown: () => string, append: () => Promise<unknown>) {
  const calls = { append: 0 };
  const client = {
    pageMarkdown: async () => ({ markdown: markdown(), truncated: false }),
    appendBlocks: async () => {
      calls.append++;
      return append();
    },
  } as unknown as NotionClient;
  return { client, calls };
}

const lost = () => Promise.reject(new NotionError(0, 'sin respuesta'));

describe('agregar líneas', () => {
  it('si la respuesta se pierde pero la línea está, no falla ni repite', async () => {
    const { client, calls } = fake(() => 'Antes\nsal', lost);
    await expect(appendLines(client, 'p', 'sal', 'Antes')).resolves.toBeUndefined();
    expect(calls.append).toBe(1);
  });

  it('al reintentar mira primero si ya está', async () => {
    let page = 'Antes';
    const { client, calls } = fake(() => page, lost);
    await expect(appendLines(client, 'p', 'sal', 'Antes')).rejects.toBeInstanceOf(UncertainAppend);
    page = 'Antes\nsal';
    await appendLines(client, 'p', 'sal', 'Antes', true);
    expect(calls.append).toBe(1);
  });
});
