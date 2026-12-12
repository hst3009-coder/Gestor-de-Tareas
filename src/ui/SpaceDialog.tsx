import { useState } from 'react';
import * as repo from '../data/repo';
import { chipColors } from '../domain/colors';
import type { Color, ID, Space } from '../domain/types';
import { ColorSwatches } from './DatabaseDialog';
import { Dialog } from './Dialog';
import { Icon } from './icons';
import { useDark } from './theme-context';

export function SpaceDialog({ space, onClose, onCreated, onDeleted }: { space?: Space; onClose: () => void; onCreated?: (id: ID) => void; onDeleted?: () => void }) {
  const dark = useDark();
  const [name, setName] = useState(space?.name ?? '');
  const [color, setColor] = useState<Color>(space?.color ?? 'blue');
  const [icon, setIcon] = useState(space?.icon ?? '');
  const shown = (icon.trim() || name.trim()[0] || '•').slice(0, 2).toUpperCase();
  const c = chipColors(color, dark);

  const save = async () => {
    if (!name.trim()) return;
    if (space) await repo.updateSpace(space.id, { name: name.trim(), color, icon: shown });
    else onCreated?.(await repo.createSpace({ name, color, icon }));
    onClose();
  };

  return (
    <Dialog title={space ? 'Editar espacio' : 'Nuevo espacio'} onClose={onClose}>
      <form
        style={{ display: 'flex', flexDirection: 'column', gap: 14 }}
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <div className="row-gap">
          <span className="space-badge" style={{ width: 44, height: 44, fontSize: 16, borderRadius: 12, background: c.bg, color: c.fg }}>
            {shown}
          </span>
          <label className="field" style={{ flex: 1 }}>
            Nombre
            <input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="Ej. Suplidora, Banca, UNPHU" />
          </label>
        </div>
        <label className="field">
          Letra o ícono
          <input value={icon} maxLength={2} onChange={(e) => setIcon(e.target.value)} placeholder="Se usa la primera letra si lo dejas vacío" />
        </label>
        <div className="field">
          Color
          <ColorSwatches value={color} onChange={setColor} />
        </div>
        <div className="dialog-actions">
          {space && (
            <button
              type="button"
              className="btn danger"
              style={{ marginRight: 'auto' }}
              onClick={async () => {
                if (!window.confirm(`¿Borrar el espacio «${space.name}»? Sus tareas no se borran: quedan sin espacio.`)) return;
                await repo.deleteSpace(space.id);
                onDeleted?.();
                onClose();
              }}
            >
              <Icon name="trash" size={16} /> Borrar
            </button>
          )}
          <button type="button" className="btn" onClick={onClose}>
            Cancelar
          </button>
          <button type="submit" className="btn primary" disabled={!name.trim()}>
            {space ? 'Guardar' : 'Crear espacio'}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
