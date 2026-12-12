import { parseCapture } from './capture';
import type { Space } from './types';

const sp = (id: string, name: string): Space => ({ id, name, color: 'gray', icon: name[0], order: 0, createdAt: 0, updatedAt: 0 });
const spaces = [sp('s', 'Suplidora'), sp('u', 'UNPHU'), sp('p', 'Personal')];
const today = '2026-12-12';

describe('captura rápida', () => {
  it('saca espacio y día de la semana', () => {
    expect(parseCapture('llamar al proveedor el lunes #suplidora', spaces, today)).toEqual({
      title: 'llamar al proveedor',
      date: '2026-12-14',
      spaceId: 's',
    });
  });

  it('entiende hoy, mañana y pasado mañana', () => {
    expect(parseCapture('cuadre de caja hoy', spaces, today).date).toBe(today);
    expect(parseCapture('pagar la luz mañana', spaces, today).date).toBe('2026-12-13');
    expect(parseCapture('estudiar pasado mañana #unp', spaces, today)).toMatchObject({ date: '2026-12-14', spaceId: 'u', title: 'estudiar' });
  });

  it('acepta tildes y mayúsculas', () => {
    expect(parseCapture('Repasar el Miércoles #PERSONAL', spaces, today)).toMatchObject({ date: '2026-12-16', spaceId: 'p', title: 'Repasar' });
  });

  it('deja el texto como está si el espacio no existe', () => {
    expect(parseCapture('comprar #regalos', spaces, today)).toEqual({ title: 'comprar #regalos', date: null, spaceId: null });
  });

  it('no confunde palabras que contienen hoy', () => {
    expect(parseCapture('revisar la hoya', spaces, today).date).toBeNull();
  });
});
