import { boardColumn, genericSource, groupBy } from './bases';
import type { NotionPage, NotionSchema } from './model';

const schema = {
  id: 'x',
  properties: { Nombre: { type: 'title' }, Fase: { type: 'select', select: { options: [{ name: 'A' }, { name: 'B' }] } }, Listo: { type: 'checkbox' }, Cuando: { type: 'date' } },
} as NotionSchema;
const page = (id: string, fase: string | null) => ({ id, created_time: '', properties: { Fase: { type: 'select', select: fase ? { name: fase } : null } } }) as NotionPage;

describe('bases genéricas', () => {
  it('elige columnas según su tipo', () => {
    expect(genericSource({ id: 'x', title: 'Cosas' }, schema)).toMatchObject({ label: 'Cosas', checkboxProp: 'Listo', dateProp: 'Cuando', tagProp: 'Fase' });
  });

  it('arma el tablero con una columna para lo que no tiene valor', () => {
    const groups = groupBy([page('1', 'B'), page('2', null)], boardColumn(schema)!);
    expect(groups.map((g) => [g.option, g.pages.length])).toEqual([['A', 0], ['B', 1], [null, 1]]);
  });
});
