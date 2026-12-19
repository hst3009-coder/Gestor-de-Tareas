import { useRef } from 'react';
import type { Actions } from './context';
import { ACCENTS, DEFAULTS, shrinkPhoto, type Prefs } from './prefs';
import { Sheet } from './Sheet';

const THEMES = [
  { id: 'auto', label: 'Automático' },
  { id: 'light', label: 'Claro' },
  { id: 'dark', label: 'Oscuro' },
] as const;
const SIZES = [
  { zoom: 0.9, label: 'Pequeño' },
  { zoom: 1, label: 'Normal' },
  { zoom: 1.12, label: 'Grande' },
];

export function Appearance({ prefs, onChange, actions, onClose }: { prefs: Prefs; onChange: (change: Partial<Prefs>) => boolean; actions: Actions; onClose: () => void }) {
  const file = useRef<HTMLInputElement>(null);
  const pick = async (photo: File) => {
    try {
      if (!onChange({ cover: await shrinkPhoto(photo) })) actions.notify('La foto no cupo en el teléfono.');
    } catch {
      actions.notify('No se pudo leer esa foto.');
    }
  };

  return (
    <Sheet title="Apariencia" onClose={onClose}>
      <div className="r-pref">
        <h3>Tema</h3>
        <div className="r-modes wide" role="group" aria-label="Tema">
          {THEMES.map((t) => (
            <button type="button" key={t.id} className={prefs.theme === t.id ? 'on' : ''} aria-pressed={prefs.theme === t.id} onClick={() => onChange({ theme: t.id })}>
              {t.label}
            </button>
          ))}
        </div>
        <p className="n-meta">Automático sigue el modo claro u oscuro del teléfono.</p>

        <h3>Color</h3>
        <div className="r-swatches" role="group" aria-label="Color">
          {ACCENTS.map((a) => (
            <button type="button" key={a.color} style={{ background: a.color }} aria-label={a.label} aria-pressed={prefs.accent === a.color} onClick={() => onChange({ accent: a.color })} />
          ))}
        </div>

        <h3>Tamaño</h3>
        <div className="r-modes wide" role="group" aria-label="Tamaño">
          {SIZES.map((s) => (
            <button type="button" key={s.zoom} className={prefs.zoom === s.zoom ? 'on' : ''} aria-pressed={prefs.zoom === s.zoom} onClick={() => onChange({ zoom: s.zoom })}>
              {s.label}
            </button>
          ))}
        </div>

        <h3>Foto del saludo en Inicio</h3>
        <div className="r-pref-row">
          <button type="button" className="btn" onClick={() => file.current?.click()}>
            Elegir foto
          </button>
          {prefs.cover && (
            <button type="button" className="btn" onClick={() => onChange({ cover: '' })}>
              Quitar la mía
            </button>
          )}
          <input
            ref={file}
            type="file"
            accept="image/*"
            hidden
            onChange={(e) => {
              const photo = e.target.files?.[0];
              if (photo) void pick(photo);
              e.target.value = '';
            }}
          />
        </div>

        <h3>Tu nombre</h3>
        <input className="r-input" aria-label="Tu nombre" value={prefs.name} onChange={(e) => onChange({ name: e.target.value })} />

        <h3>En Inicio</h3>
        <label className="r-check">
          <input type="checkbox" checked={prefs.priorities} onChange={(e) => onChange({ priorities: e.target.checked })} /> Tarjeta de Tareas
        </label>
        <label className="r-check">
          <input type="checkbox" checked={prefs.recent} onChange={(e) => onChange({ recent: e.target.checked })} /> Tarjeta de Notas
        </label>

        <h3>Calendario</h3>
        <label className="r-check">
          <input type="checkbox" checked={prefs.dots} onChange={(e) => onChange({ dots: e.target.checked })} /> Marcar los días con pendientes
        </label>

        <button type="button" className="btn" onClick={() => onChange(DEFAULTS)}>
          Volver al diseño original
        </button>
      </div>
    </Sheet>
  );
}
