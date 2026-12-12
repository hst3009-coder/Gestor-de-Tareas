import { db } from './db';
import * as repo from './repo';
import { ensureSeed, SEED } from './seed';
import { applyRemote } from './sync';
import { shouldApplyRemote } from '../domain/merge';

beforeEach(async () => {
  await db.delete();
  await db.open();
  await ensureSeed();
});

describe('datos en el dispositivo', () => {
  it('crea los espacios y las dos bases de partida, sin tareas inventadas', async () => {
    expect((await db.spaces.orderBy('order').toArray()).map((s) => s.name)).toEqual(['Suplidora', 'Banca', 'UNPHU', 'Personal']);
    expect((await db.databases.toArray()).map((d) => d.name).sort()).toEqual(['Listas de to-do', 'Tareas']);
    expect(await db.rows.count()).toBe(0);
  });

  it('no vuelve a crear lo de partida', async () => {
    await repo.deleteSpace(SEED.spaces.banca);
    await ensureSeed();
    expect((await db.spaces.toArray()).filter((s) => !s.deleted)).toHaveLength(3);
  });

  it('una tarea nueva arranca Pendiente y se completa y descompleta', async () => {
    const id = await repo.createRow(SEED.tasks, { title: 'Cuadre de caja' });
    expect((await db.rows.get(id))!.values[SEED.p.status]).toBe(SEED.o.todo);
    await repo.toggleDone(id);
    expect((await db.rows.get(id))!.values[SEED.p.status]).toBe(SEED.o.done);
    await repo.toggleDone(id);
    expect((await db.rows.get(id))!.values[SEED.p.status]).toBe(SEED.o.todo);
  });

  it('liga tarea y lista en los dos sentidos', async () => {
    const task = await repo.createRow(SEED.tasks, { title: 'Hacer el pedido' });
    const list = await repo.createRow(SEED.todo, { title: 'Compras' });
    await repo.setValue(task, SEED.p.list, [list]);
    expect((await db.rows.get(list))!.values[SEED.p.task]).toEqual([task]);
    await repo.setValue(list, SEED.p.task, []);
    expect((await db.rows.get(task))!.values[SEED.p.list]).toEqual([]);
  });

  it('al borrar una lista se quita de la tarea', async () => {
    const list = await repo.createRow(SEED.todo, { title: 'Compras' });
    const task = await repo.createRow(SEED.tasks, { title: 'Pedido', values: { [SEED.p.list]: [list] } });
    expect((await db.rows.get(list))!.values[SEED.p.task]).toEqual([task]);
    await repo.deleteRow(list);
    expect((await db.rows.get(task))!.values[SEED.p.list]).toEqual([]);
  });

  it('una relación nueva crea la de vuelta y al borrarla se borran las dos con su resumen', async () => {
    const custom = await repo.createDatabase({ name: 'Insumos', spaceId: SEED.spaces.suplidora, color: 'orange' });
    const rel = await repo.addProperty(custom, { name: 'Lista de compras', type: 'relation', relation: { databaseId: SEED.todo } }, 'Insumos');
    await repo.addProperty(custom, { name: 'Avance', type: 'rollup', rollup: { relationPropertyId: rel, fn: 'checklistProgress' } });
    const todo = await db.databases.get(SEED.todo);
    expect(todo!.properties.some((p) => p.name === 'Insumos' && p.relation?.reversePropertyId === rel)).toBe(true);

    await repo.deleteProperty(custom, rel);
    expect((await db.databases.get(custom))!.properties).toHaveLength(0);
    expect((await db.databases.get(SEED.todo))!.properties.some((p) => p.name === 'Insumos')).toBe(false);
  });

  it('pasa una tarea a mañana', async () => {
    const id = await repo.createRow(SEED.tasks, { title: 'x' });
    await repo.moveToTomorrow(id);
    expect((await db.rows.get(id))!.values[SEED.p.date]).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('marca los cambios como pendientes de subir', async () => {
    const id = await repo.createRow(SEED.tasks, { title: 'x' });
    expect((await db.rows.get(id))!.dirty).toBe(1);
  });
});

describe('sincronización', () => {
  it('gana la edición más nueva', () => {
    const local = { id: 'a', createdAt: 0, updatedAt: 10 };
    expect(shouldApplyRemote(undefined, local)).toBe(true);
    expect(shouldApplyRemote(local, { ...local, updatedAt: 11 })).toBe(true);
    expect(shouldApplyRemote(local, { ...local, updatedAt: 9 })).toBe(false);
  });

  it('lo de partida de otro dispositivo ya editado reemplaza al local sin duplicar', async () => {
    const space = await db.spaces.get(SEED.spaces.suplidora);
    const remote = { ...space!, name: 'Suplidora Tejada', updatedAt: 500 };
    const applied = await applyRemote('spaces', remote);
    expect(applied).toBe(true);
    const all = await db.spaces.toArray();
    expect(all).toHaveLength(4);
    expect(all.find((s) => s.id === SEED.spaces.suplidora)).toMatchObject({ name: 'Suplidora Tejada', dirty: 0 });
  });
});
