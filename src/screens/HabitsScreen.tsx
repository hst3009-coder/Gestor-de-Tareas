import { useEffect, useState } from 'react';
import { fromISODate, longDate, todayISO } from '../domain/dates';
import { AVOID_DEFAULT, createToday, HABITS_ID, habitNames, lastDays, recordsOf, score } from '../notion/habits';
import { patch, type NotionPage, type NotionSchema } from '../notion/model';
import { refresh, write } from '../notion/store';
import { Icon } from '../ui/icons';
import { errorText, type Actions } from './context';
import { IconButton, TopBar } from './TopBar';

const KEY = 'habits-avoid';
const readAvoid = (): string[] => {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? 'null') ?? AVOID_DEFAULT;
  } catch {
    return AVOID_DEFAULT;
  }
};

export function HabitsScreen({ pages, schema, actions, onBack }: { pages: NotionPage[]; schema?: NotionSchema; actions: Actions; onBack: () => void }) {
  const { client, notify } = actions;
  const today = todayISO();
  const [day, setDay] = useState(today);
  const [avoid, setAvoid] = useState(readAvoid);
  const [editing, setEditing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    refresh(client, HABITS_ID).then(
      () => alive && (setLoading(false), setError('')),
      (err) => alive && (setLoading(false), setError(errorText(err))),
    );
    return () => {
      alive = false;
    };
  }, [client]);

  const names = schema ? habitNames(schema) : [];
  const records = recordsOf(pages, day);
  const record = records[0];
  const current = score(record, names, avoid);

  const toggleAvoid = (name: string) => {
    const next = avoid.includes(name) ? avoid.filter((n) => n !== name) : [...avoid, name];
    localStorage.setItem(KEY, JSON.stringify(next));
    setAvoid(next);
  };

  const create = async () => {
    setCreating(true);
    try {
      await createToday(client, today);
    } catch (err) {
      notify(`No se confirmó. ${errorText(err)}`);
    }
    setCreating(false);
  };

  return (
    <>
      <TopBar title="Hábitos">
        <IconButton icon="settings" label="Marcar hábitos a evitar" on={editing} onClick={() => setEditing(!editing)} />
        <IconButton icon="x" label="Volver" onClick={onBack} />
      </TopBar>
      {error && <p className="n-banner">No se pudo leer Hábitos. {error}</p>}

      <div className="r-week">
        {lastDays(today).map((d) => {
          const s = score(recordsOf(pages, d)[0], names, avoid);
          const has = recordsOf(pages, d).length > 0;
          return (
            <button type="button" key={d} className={d === day ? 'sel' : ''} aria-pressed={d === day} aria-label={longDate(d)} onClick={() => setDay(d)}>
              <span>{['D', 'L', 'M', 'M', 'J', 'V', 'S'][fromISODate(d).getDay()]}</span>
              <strong>{Number(d.slice(8))}</strong>
              <small>{has ? `${s.percent}%` : '—'}</small>
            </button>
          );
        })}
      </div>

      {editing && <p className="n-meta">Toca los hábitos que quieres EVITAR: cuentan como cumplidos cuando no los marcas.</p>}
      {record && (
        <>
          <p className="r-sub">
            {current.done} de {current.total} cumplidos
          </p>
          <span className="r-bar blue">
            <span style={{ width: `${current.percent}%` }} />
          </span>
        </>
      )}
      {records.length > 1 && <p className="n-banner">Hay {records.length} registros de este día; se usa el primero.</p>}

      <ul className="r-list">
        {names.map((name) => {
          const checked = !!record?.properties[name]?.checkbox;
          const bad = avoid.includes(name);
          return (
            <li key={name}>
              <button
                type="button"
                className={`r-habit ${checked ? (bad ? 'bad' : 'on') : ''}`}
                aria-pressed={editing ? bad : checked}
                disabled={!editing && !record}
                onClick={() => (editing ? toggleAvoid(name) : void write(client, record!.id, { [name]: patch.checkbox(!checked) }).catch((err) => notify(`No se guardó. ${errorText(err)}`)))}
              >
                <span className="r-habit-box">{checked && <Icon name="check" size={18} stroke={3} color="#fff" />}</span>
                <span className="r-title">{name}</span>
                {bad && <span className="r-pill p-alta">Evitar</span>}
              </button>
            </li>
          );
        })}
      </ul>

      {!record && !loading && day === today && (
        <button type="button" className="r-cta" disabled={creating} onClick={() => void create()}>
          {creating ? 'Creando…' : 'Crear el de hoy'}
        </button>
      )}
      {!record && day !== today && <p className="empty">No hay registro de ese día.</p>}
      {loading && !record && <p className="empty">Cargando desde Notion…</p>}
    </>
  );
}
