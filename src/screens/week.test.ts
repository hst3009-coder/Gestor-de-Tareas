import { weekOf } from './week';

describe('semana de Inicio', () => {
  it('va de lunes a domingo, también cuando hoy es domingo', () => {
    expect([weekOf('2026-12-19')[0], weekOf('2026-12-20')[6], weekOf('2026-12-21')[0]]).toEqual(['2026-12-14', '2026-12-20', '2026-12-21']);
  });
});
