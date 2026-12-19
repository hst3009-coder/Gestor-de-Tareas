import type { ReactNode } from 'react';
import { Icon } from '../ui/icons';
import { useBack } from './back';

/** Panel que sube desde abajo en el celular y queda centrado en la PC. */
interface Props {
  title: string;
  onClose: () => void;
  children: ReactNode;
  /** Pantalla completa con botón de volver; `tools` va a la derecha de la cabecera. */
  full?: boolean;
  tools?: ReactNode;
}

export function Sheet({ title, onClose, children, full, tools }: Props) {
  // Se quita el foco antes de cerrar para que lo escrito se guarde.
  useBack(true, () => {
    (document.activeElement as HTMLElement | null)?.blur();
    onClose();
  });
  if (full) {
    return (
      <div className="r-page" role="dialog" aria-modal="true" aria-label={title}>
        <div className="r-page-head">
          <button type="button" className="r-icon" aria-label="Cerrar" onClick={onClose}>
            <Icon name="chevronLeft" size={28} />
          </button>
          {tools}
        </div>
        {children}
      </div>
    );
  }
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
