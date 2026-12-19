// El texto de una página: leerlo y agregar líneas al final. Nunca edita ni borra lo ya escrito.

import { NotionError, type NotionClient } from './client';
import { patch } from './model';

const flat = (s: string) => s.replace(/\\/g, '');
const count = (text: string, part: string) => flat(text).split(flat(part)).length - 1;

export const splitLines = (text: string) => text.split('\n').map((l) => l.trim()).filter(Boolean);

export function toBlocks(lines: string[]) {
  return lines.map((line) => ({ object: 'block', type: 'paragraph', paragraph: patch.text(line) }));
}

/** No hubo respuesta y no se ve el texto en la página: puede que se haya guardado. */
export class UncertainAppend extends Error {}

/**
 * Agrega líneas al final. `before` es el contenido que se veía antes de agregar.
 * Con `check` (un reintento) primero mira si ya están, para no duplicarlas.
 */
export async function appendLines(client: NotionClient, pageId: string, text: string, before: string, check = false): Promise<void> {
  const lines = splitLines(text);
  if (!lines.length) return;
  if (lines.length > 100) throw new Error('Máximo 100 líneas de una vez.');
  const last = lines[lines.length - 1];
  const landed = async () => count((await client.pageMarkdown(pageId)).markdown, last) > count(before, last);
  if (check && (await landed())) return;
  try {
    await client.appendBlocks(pageId, toBlocks(lines));
  } catch (err) {
    const status = err instanceof NotionError ? err.status : 0;
    if (status !== 0 && status < 500) throw err;
    if (await landed().catch(() => false)) return;
    throw new UncertainAppend((err as Error).message);
  }
}
