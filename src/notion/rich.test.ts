import { parseEditor, toRichBlocks } from './rich';

const parse = (html: string) => {
  const div = document.createElement('div');
  div.innerHTML = html;
  return parseEditor(div);
};

describe('editor de notas', () => {
  it('conserva párrafos, listas y casillas', () => {
    expect(parse('Hola<div><br></div><ul><li>uno</li><li>dos</li></ul><ol><li>tres</li></ol><div>☐ pedir</div>').map((l) => [l.type, l.spans.map((s) => s.text).join('')])).toEqual([
      ['paragraph', 'Hola'],
      ['bulleted_list_item', 'uno'],
      ['bulleted_list_item', 'dos'],
      ['numbered_list_item', 'tres'],
      ['to_do', 'pedir'],
    ]);
  });

  it('conserva negrita, cursiva y subrayado', () => {
    const [block] = toRichBlocks(parse('a <b>b</b> <i><u>c</u></i>'));
    const rich = (block as unknown as { paragraph: { rich_text: { text: { content: string }; annotations: Record<string, boolean> }[] } }).paragraph.rich_text;
    expect(rich.find((r) => r.text.content === 'b')!.annotations.bold).toBe(true);
    expect(rich.find((r) => r.text.content === 'c')!.annotations).toMatchObject({ italic: true, underline: true });
  });

  it('no crea bloques vacíos', () => {
    expect(parse('<div><br></div><div>☐ </div>')).toEqual([]);
  });
});
