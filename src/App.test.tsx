import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import App from './App';
import { db } from './data/db';

beforeAll(() => {
  window.matchMedia ??= ((query: string) => ({
    matches: false,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia;
});

beforeEach(async () => {
  await db.delete();
  await db.open();
});

describe('App', () => {
  it('abre en Hoy, agrega una tarea y la muestra en la base de Tareas', async () => {
    render(<App />);
    await waitFor(() => expect(screen.getAllByText('Tareas').length).toBeGreaterThan(0));

    const input = screen.getByLabelText('Agregar tarea rápida');
    fireEvent.change(input, { target: { value: 'Llamar al proveedor #suplidora' } });
    await act(async () => {
      fireEvent.submit(input.closest('form')!);
    });
    await waitFor(() => expect(screen.getAllByText('Llamar al proveedor').length).toBeGreaterThan(0));

    const row = (await db.rows.toArray())[0];
    expect(row.spaceId).toBe('sp-suplidora');

    fireEvent.click(screen.getAllByText('Tareas')[0].closest('button')!);
    await screen.findByRole('button', { name: /Ajustes de la base/ });
    expect(screen.getAllByText('Llamar al proveedor').length).toBeGreaterThan(0);
  });
});
