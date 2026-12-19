import type { ReactNode } from 'react';
import { Icon } from '../ui/icons';

/** Panel que sube desde abajo en el celular y queda centrado en la PC. */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="n-scrim" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="n-sheet" role="dialog" aria-modal="true" aria-label={title}>
        <div className="n-sheet-head">
          <h2>{title}</h2>
          <button type="button" className="btn ghost" aria-label="Cerrar" onClick={onClose}>
            <Icon name="x" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
