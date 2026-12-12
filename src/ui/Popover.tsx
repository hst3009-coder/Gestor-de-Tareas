import { useEffect, useRef, useState, type ReactNode } from 'react';
import { chipColors } from '../domain/colors';
import type { Color } from '../domain/types';
import { Icon } from './icons';
import { useDark } from './theme-context';

/** Menú que se abre debajo de su botón y se cierra al hacer clic afuera o con Escape. */
export function Popover({
  open,
  onClose,
  children,
  align = 'left',
}: {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
  align?: 'left' | 'right';
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent | TouchEvent) => {
      const anchor = ref.current?.parentElement;
      if (anchor && !anchor.contains(e.target as Node)) onClose();
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('mousedown', onDown);
    document.addEventListener('touchstart', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('touchstart', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div ref={ref} className={`popover ${align === 'right' ? 'right' : ''}`} role="dialog">
      {children}
    </div>
  );
}

export interface PickerOption {
  id: string;
  label: string;
  color?: Color;
}

/**
 * Lista con buscador para elegir una o varias opciones; si lo escrito no existe, ofrece crearlo.
 * Sirve para selección, etiquetas, relaciones y espacios.
 */
export function OptionPicker({
  options,
  selected,
  multi,
  onChange,
  onCreate,
  createLabel = 'Crear',
  allowClear = true,
  placeholder = 'Buscar…',
}: {
  options: PickerOption[];
  selected: string[];
  multi?: boolean;
  onChange: (ids: string[]) => void;
  onCreate?: (label: string) => void;
  createLabel?: string;
  allowClear?: boolean;
  placeholder?: string;
}) {
  const dark = useDark();
  const [q, setQ] = useState('');
  const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const shown = options.filter((o) => norm(o.label).includes(norm(q)));
  const exact = options.some((o) => norm(o.label) === norm(q.trim()));
  const pick = (id: string) => {
    if (multi) onChange(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id]);
    else onChange(selected[0] === id && allowClear ? [] : [id]);
  };
  return (
    <>
      <input
        className="search"
        autoFocus
        value={q}
        placeholder={placeholder}
        aria-label={placeholder}
        onChange={(e) => setQ(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== 'Enter') return;
          e.preventDefault();
          if (shown.length === 1) pick(shown[0].id);
          else if (q.trim() && !exact && onCreate) {
            onCreate(q.trim());
            setQ('');
          }
        }}
      />
      <div className="menu-scroll">
        {shown.map((o) => {
          const c = o.color ? chipColors(o.color, dark) : null;
          return (
            <button key={o.id} type="button" className="menu-item" onClick={() => pick(o.id)}>
              {c ? (
                <span className="chip" style={{ background: c.bg, color: c.fg }}>
                  {o.label}
                </span>
              ) : (
                <span>{o.label}</span>
              )}
              {selected.includes(o.id) && (
                <span className="tick">
                  <Icon name="check" size={16} />
                </span>
              )}
            </button>
          );
        })}
        {shown.length === 0 && !onCreate && <span className="placeholder" style={{ padding: 8 }}>Nada que coincida</span>}
      </div>
      {onCreate && q.trim() && !exact && (
        <button
          type="button"
          className="menu-item"
          onClick={() => {
            onCreate(q.trim());
            setQ('');
          }}
        >
          <Icon name="plus" size={16} /> {createLabel} «{q.trim()}»
        </button>
      )}
    </>
  );
}
