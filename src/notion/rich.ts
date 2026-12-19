// Convierte lo escrito en el editor (HTML simple) en bloques de Notion con su formato.

export interface Span {
  text: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
}

export interface Line {
  type: 'paragraph' | 'bulleted_list_item' | 'numbered_list_item' | 'to_do';
  spans: Span[];
}

/** El botón de checklist marca la línea con esto. */
export const TODO_MARK = '☐ ';

export const lineText = (line: Line) => line.spans.map((s) => s.text).join('');

const BLOCKS = new Set(['DIV', 'P', 'UL', 'OL', 'LI', 'H1', 'H2', 'H3', 'BLOCKQUOTE']);

export function parseEditor(root: Node): Line[] {
  const lines: Line[] = [];
  let current: Line = { type: 'paragraph', spans: [] };
  const flush = (type: Line['type'] = 'paragraph') => {
    if (lineText(current).trim()) lines.push(current);
    current = { type, spans: [] };
  };

  const walk = (node: Node, style: Omit<Span, 'text'>, list: Line['type'] | null) => {
    if (node.nodeType === Node.TEXT_NODE) {
      const text = (node.textContent ?? '').replace(/\u00a0/g, ' ');
      text.split('\n').forEach((part, i) => {
        if (i > 0) flush(current.type);
        if (part) current.spans.push({ text: part, ...style });
      });
      return;
    }
    if (!(node instanceof Element)) return;
    const tag = node.tagName;
    if (tag === 'BR') return flush(list ?? 'paragraph');
    const css = (node as HTMLElement).style;
    const next = {
      ...style,
      ...(tag === 'B' || tag === 'STRONG' || css?.fontWeight === 'bold' ? { bold: true } : {}),
      ...(tag === 'I' || tag === 'EM' || css?.fontStyle === 'italic' ? { italic: true } : {}),
      ...(tag === 'U' || css?.textDecoration?.includes('underline') ? { underline: true } : {}),
    };
    const kind = tag === 'UL' ? 'bulleted_list_item' : tag === 'OL' ? 'numbered_list_item' : list;
    const block = BLOCKS.has(tag);
    if (block) flush(tag === 'LI' && kind ? kind : 'paragraph');
    node.childNodes.forEach((child) => walk(child, next, kind));
    if (block) flush(list ?? 'paragraph');
  };

  root.childNodes.forEach((child) => walk(child, {}, null));
  flush();

  return lines.map((line) => {
    if (!lineText(line).startsWith(TODO_MARK.trim())) return line;
    const spans = line.spans.map((s) => ({ ...s }));
    let cut = lineText(line).startsWith(TODO_MARK) ? TODO_MARK.length : 1;
    for (const span of spans) {
      const n = Math.min(cut, span.text.length);
      span.text = span.text.slice(n);
      cut -= n;
    }
    return { type: 'to_do' as const, spans: spans.filter((s) => s.text) };
  }).filter((line) => lineText(line).trim());
}

export function toRichBlocks(lines: Line[]) {
  return lines.map(({ type, spans }) => ({
    object: 'block',
    type,
    [type]: {
      rich_text: spans.flatMap(({ text, bold, italic, underline }) => {
        // Notion admite 2000 caracteres por tramo.
        const parts = text.match(/[\s\S]{1,2000}/g) ?? [];
        return parts.map((content) => ({ type: 'text', text: { content }, annotations: { bold: !!bold, italic: !!italic, underline: !!underline } }));
      }),
    },
  }));
}
