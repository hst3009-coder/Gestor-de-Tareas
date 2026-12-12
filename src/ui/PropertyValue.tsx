import { useEffect, useState } from 'react';
import * as repo from '../data/repo';
import { chipColors } from '../domain/colors';
import { friendlyDate, todayISO } from '../domain/dates';
import { newId } from '../domain/ids';
import type { CellValue, Color, Database, Property, Row } from '../domain/types';
import { COLORS } from '../domain/types';
import { computeRollup, isDone } from '../domain/values';
import type { Workspace } from './hooks';
import { Icon } from './icons';
import { OptionPicker, Popover } from './Popover';
import { useDark } from './theme-context';

export function Chip({ color, children }: { color: Color; children: React.ReactNode }) {
  const c = chipColors(color, useDark());
  return (
    <span className="chip" style={{ background: c.bg, color: c.fg }}>
      {children}
    </span>
  );
}

export function SpaceChip({ ws, spaceId }: { ws: Workspace; spaceId: string | null }) {
  const s = spaceId ? ws.spacesById.get(spaceId) : null;
  if (!s) return null;
  return <Chip color={s.color}>{s.name}</Chip>;
}

export function ProgressBar({ done, total }: { done: number; total: number }) {
  const pct = total ? Math.round((done / total) * 100) : 0;
  return (
    <span className="rollup">
      <span className="bar thin" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
        <span style={{ width: `${pct}%` }} />
      </span>
      {done} de {total}
    </span>
  );
}

const nextColor = (prop: Property): Color => COLORS[(prop.options?.length ?? 0) % COLORS.length];

/** Valor en solo lectura, para listas y tarjetas. Devuelve null si está vacío. */
export function PropertyDisplay({ row, prop, ws }: { row: Row; prop: Property; ws: Workspace }) {
  const v = row.values[prop.id];
  switch (prop.type) {
    case 'select': {
      const o = prop.options?.find((x) => x.id === v);
      return o ? <Chip color={o.color}>{o.name}</Chip> : null;
    }
    case 'multiSelect': {
      const ids = Array.isArray(v) ? v : [];
      const opts = ids.map((id) => prop.options?.find((o) => o.id === id)).filter((o) => !!o);
      return opts.length ? (
        <>
          {opts.map((o) => (
            <Chip key={o!.id} color={o!.color}>
              {o!.name}
            </Chip>
          ))}
        </>
      ) : null;
    }
    case 'relation': {
      const rel = (Array.isArray(v) ? v : []).map((id) => ws.rowsById.get(id)).filter((r) => !!r);
      return rel.length ? (
        <>
          {rel.map((r) => (
            <span key={r!.id} className="rel-chip">
              ↗ {r!.title || 'Sin título'}
            </span>
          ))}
        </>
      ) : null;
    }
    case 'rollup': {
      const r = computeRollup(row, prop, ws);
      if (r.kind === 'progress') return <ProgressBar done={r.done} total={r.total} />;
      if (r.kind === 'number') return <span className="tag">{r.value}</span>;
      return null;
    }
    case 'checkbox':
      return v === true ? <span className="tag">✓ {prop.name}</span> : null;
    case 'date':
      return typeof v === 'string' && v ? <span className="tag">{friendlyDate(v)}</span> : null;
    case 'number':
      return typeof v === 'number' ? <span className="tag">{v.toLocaleString('es-DO')}</span> : null;
    default:
      return typeof v === 'string' && v ? <span className="tag">{v}</span> : null;
  }
}

function TextInput({ value, onCommit, type = 'text', placeholder }: { value: string; onCommit: (v: string) => void; type?: string; placeholder?: string }) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  return (
    <input
      className="cell-input"
      type={type}
      value={draft}
      placeholder={placeholder}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => draft !== value && onCommit(draft)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
        if (e.key === 'Escape') {
          setDraft(value);
          (e.target as HTMLInputElement).blur();
        }
      }}
    />
  );
}

/** Editor del valor de una propiedad, igual en la tabla y en el detalle. */
export function PropertyEditor({ row, prop, database, ws }: { row: Row; prop: Property; database: Database; ws: Workspace }) {
  const [open, setOpen] = useState(false);
  const v = row.values[prop.id];
  const set = (value: CellValue) => repo.setValue(row.id, prop.id, value);

  switch (prop.type) {
    case 'text':
      return <TextInput value={typeof v === 'string' ? v : ''} placeholder="Vacío" onCommit={(s) => set(s)} />;
    case 'number':
      return (
        <TextInput
          type="number"
          value={typeof v === 'number' ? String(v) : ''}
          placeholder="Vacío"
          onCommit={(s) => set(s.trim() === '' ? null : Number(s))}
        />
      );
    case 'date':
      return (
        <input
          className="cell-input"
          type="date"
          aria-label={prop.name}
          value={typeof v === 'string' ? v : ''}
          onChange={(e) => set(e.target.value || null)}
        />
      );
    case 'checkbox':
      return (
        <button type="button" className={`box ${v === true ? 'on' : ''}`} aria-label={prop.name} aria-pressed={v === true} onClick={() => set(v !== true)} style={{ margin: '0 6px' }}>
          {v === true && <Icon name="check" size={11} stroke={4} color="#fff" />}
        </button>
      );
    case 'rollup': {
      const r = computeRollup(row, prop, ws);
      if (r.kind === 'progress') return <ProgressBar done={r.done} total={r.total} />;
      if (r.kind === 'number') return <span className="rollup">{r.value}</span>;
      return <span className="rollup">—</span>;
    }
    case 'select':
    case 'multiSelect': {
      const multi = prop.type === 'multiSelect';
      const selected = multi ? (Array.isArray(v) ? v : []) : typeof v === 'string' ? [v] : [];
      return (
        <div className="popover-anchor">
          <button type="button" className="cell-btn" onClick={() => setOpen((o) => !o)} aria-haspopup="dialog" aria-label={`${prop.name}: cambiar`}>
            {selected.length ? <PropertyDisplay row={row} prop={prop} ws={ws} /> : <span className="placeholder">Vacío</span>}
          </button>
          <Popover open={open} onClose={() => setOpen(false)}>
            <OptionPicker
              multi={multi}
              options={(prop.options ?? []).map((o) => ({ id: o.id, label: o.name, color: o.color }))}
              selected={selected}
              placeholder="Buscar o crear opción…"
              onChange={(ids) => {
                set(multi ? ids : ids[0] ?? null);
                if (!multi) setOpen(false);
              }}
              onCreate={async (label) => {
                const opt = { id: newId(), name: label, color: nextColor(prop) };
                await repo.updateProperty(database.id, prop.id, { options: [...(prop.options ?? []), opt] });
                await set(multi ? [...selected, opt.id] : opt.id);
                if (!multi) setOpen(false);
              }}
            />
          </Popover>
        </div>
      );
    }
    case 'relation': {
      const targetId = prop.relation?.databaseId;
      const target = targetId ? ws.databasesById.get(targetId) : undefined;
      const selected = Array.isArray(v) ? v : [];
      const candidates = ws.rows.filter((r) => r.databaseId === targetId && r.id !== row.id);
      return (
        <div className="popover-anchor">
          <button type="button" className="cell-btn" onClick={() => setOpen((o) => !o)} aria-haspopup="dialog" aria-label={`${prop.name}: cambiar`}>
            {selected.length ? <PropertyDisplay row={row} prop={prop} ws={ws} /> : <span className="placeholder">{target ? 'Ligar…' : 'Base borrada'}</span>}
          </button>
          {target && (
            <Popover open={open} onClose={() => setOpen(false)}>
              <span className="small-muted" style={{ padding: '2px 4px 6px' }}>
                Filas de {target.name}
              </span>
              <OptionPicker
                multi
                options={candidates.map((r) => ({ id: r.id, label: r.title || 'Sin título' }))}
                selected={selected}
                placeholder={`Buscar en ${target.name}…`}
                createLabel={`Nueva fila en ${target.name}:`}
                onChange={(ids) => set(ids)}
                onCreate={async (label) => {
                  const id = await repo.createRow(target.id, { title: label, spaceId: row.spaceId });
                  await set([...selected, id]);
                }}
              />
            </Popover>
          )}
        </div>
      );
    }
  }
}

/** ¿Cae antes de hoy y sigue sin hacer? */
export function isOverdue(date: string | null, row: Row, database: Database): boolean {
  return !!date && date < todayISO() && !isDone(row, database);
}
