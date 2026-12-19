// El comienzo del texto de una página y su primera imagen, para las tarjetas de notas.

import { useEffect, useState } from 'react';
import type { NotionClient } from '../notion/client';

export interface Preview {
  text: string;
  image?: string;
}

// Solo en memoria: los enlaces de imagen de Notion vencen en una hora.
const seen = new Map<string, Preview>();

export function toPreview(markdown: string): Preview {
  const image = markdown.match(/!\[[^\]]*\]\((https?:\/\/[^)\s]+)\)/)?.[1];
  const text = markdown
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/<[^>]*>/g, '')
    .replace(/\*\*/g, '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/^(#{1,4}|- \[[ xX]\]|[-*])\s+/gm, '')
    .replace(/[*`\\]/g, '')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .join(' ')
    .slice(0, 90);
  return { text, image };
}

/** Una vista previa a la vez: así nunca hay muchas por delante de una escritura. */
let chain: Promise<unknown> = Promise.resolve();

export function usePreview(client: NotionClient, pageId: string): Preview | undefined {
  const [preview, setPreview] = useState(() => seen.get(pageId));
  useEffect(() => {
    let alive = true;
    if (seen.has(pageId)) return;
    chain = chain.then(async () => {
      // Si ya se salió de la pantalla, no se pide.
      if (!alive) return;
      try {
        const next = toPreview((await client.pageMarkdown(pageId)).markdown ?? '');
        seen.set(pageId, next);
        if (alive) setPreview(next);
      } catch {
        // Sin vista previa: la tarjeta queda solo con el título.
      }
    });
    return () => {
      alive = false;
    };
  }, [client, pageId]);
  return preview;
}
