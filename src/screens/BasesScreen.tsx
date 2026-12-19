import { useCallback, useEffect, useState, type DragEvent } from 'react';
import { longDate, MONTHS, todayISO, fromISODate } from '../domain/dates';
import { boardColumn, cellText, columnsOf, groupBy, type BaseInfo } from '../notion/bases';
import { localDay, patch, titleOf, type NotionPage, type NotionSchema } from '../notion/model';
import { create, refresh, write } from '../notion/store';
import { Icon } from '../ui/icons';
import { useBack } from './back';
import { sundayGrid, step } from './CalendarScreen';
import { errorText, type Actions } from './context';
import { IconButton, TopBar } from './TopBar';

const KEY = 'bases';
export const readBases = (): BaseInfo[] => {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '[]') as BaseInfo[];
  } catch {
    return [];
  }
};

type View = 'lista' | 'tabla' | 'tablero' | 'calendario';
const VIEWS: { id: View; label: string }[] = [
  { id: 'lista', label: 'Lista' },
  { id: 'tabla', label: 'Tabla' },
  { id: 'tablero', label: 'Tablero' },
  { id: 'calendario', label: 'Calendario' },
];

interface Props {
  current: string | null;
  onPick: (id: string | null) => void;
  bases: BaseInfo[];
  onBases: (bases: BaseInfo[]) => void;
  schemas: Map<string, NotionSchema>;
  pagesOf: (id: string) => NotionPage[];
  titles: Map<string, string>;
  actions: Actions;
  onOpen: (id: string) => void;
}

export function BasesScreen({ current, onPick, bases, onBases, schemas, pagesOf, titles, actions, onOpen }: Props) {
  const { client } = actions;
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  useBack(current !== null, () => onPick(null));

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const found = await client.searchDataSources();
      localStorage.setItem(KEY, JSON.stringify(found));
      onBases(found);
      setError('');
    } catch (err) {
      setError(errorText(err));
    }
    setLoading(false);
  }, [client, onBases]);
  useEffect(() => void load(), [load]);

  const base = bases.find((b) => b.id === current);
  if (base) return <BaseView key={base.id} base={base} schema={schemas.get(base.id)} pages={pagesOf(base.id)} titles={titles} actions={actions} onOpen={onOpen} onBack={() => onPick(null)} />;

  return (
    <>
      <TopBar title="Bases">
        <IconButton icon="cloud" label="Volver a buscar bases" onClick={() => void load()} />
      </TopBar>
      {error && <p className="n-banner">No se pudo buscar. {error}</p>}
      <ul className="n-menu">
        {[...bases]
          .sort((a, b) => a.title.localeCompare(b.title, 'es'))
          .map((b) => (
            <li key={b.id}>
              <button type="button" onClick={() => onPick(b.id)}>
                <Icon name="database" size={20} />
                <span>{b.title || 'Sin título'}</span>
                <Icon name="chevronRight" size={16} />
              </button>
            </li>
          ))}
      </ul>
      {bases.length === 0 && <p className="empty">{loading ? 'Buscando en Notion…' : 'La conexión no ve ninguna base.'}</p>}
      <p className="n-meta">Salen las bases que compartiste con la conexión en Notion, también las nuevas.</p>
    </>
  );
}

interface ViewProps {
  base: BaseInfo;
  schema?: NotionSchema;
  pages: NotionPage[];
  titles: Map<string, string>;
  actions: Actions;
  onOpen: (id: string) => void;
  onBack: () => void;
}

const wide = () => typeof window.matchMedia === 'function' && window.matchMedia('(min-width: 900px)').matches;

function BaseView({ base, schema, pages, titles, actions, onOpen, onBack }: ViewProps) {
  const { client, notify } = actions;
  const [view, setView] = useState<View>(() => (localStorage.getItem(`view:${base.id}`) as View | null) ?? (wide() ? 'tabla' : 'lista'));
  const [query, setQuery] = useState('');
  const [adding, setAdding] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [month, setMonth] = useState(todayISO());

  useEffect(() => {
    refresh(client, base.id).then(
      () => setError(''),
      (err) => setError(errorText(err)),
    );
  }, [client, base.id]);

  const column = schema ? boardColumn(schema) : null;
  const columns = schema ? columnsOf(schema) : [];
  const dateName = columns.find((c) => schema!.properties[c].type === 'date');
  const shown = pages.filter((p) => !query || titleOf(p).toLowerCase().includes(query.toLowerCase())).sort((a, b) => b.created_time.localeCompare(a.created_time));
  const views = VIEWS.filter((v) => (v.id !== 'tablero' || column) && (v.id !== 'calendario' || dateName));
  const active = views.some((v) => v.id === view) ? view : 'lista';

  const add = async () => {
    const title = adding?.trim();
    if (!title || !schema || saving) return;
    setSaving(true);
    try {
      const page = await create(client, base.id, columns[0], title, {});
      setAdding(null);
      onOpen(page.id);
    } catch (err) {
      notify(`No se pudo crear. ${errorText(err)}`);
    }
    setSaving(false);
  };

  // Arrastrar una tarjeta a otra columna cambia su estado (en la PC).
  const drop = (option: string | null) => (e: DragEvent) => {
    e.preventDefault();
    const id = e.dataTransfer.getData('text/plain');
    const page = pages.find((p) => p.id === id);
    if (!page || !column || !schema) return;
    const type = schema.properties[column.name].type;
    if (type === 'status' && !option) return;
    void write(client, id, { [column.name]: type === 'status' ? patch.status(option!) : patch.select(option) }).catch((err) => notify(`No se movió. ${errorText(err)}`));
  };

  const card = (page: NotionPage) => (
    <button type="button" key={page.id} className="r-card" draggable onDragStart={(e) => e.dataTransfer.setData('text/plain', page.id)} onClick={() => onOpen(page.id)}>
      <strong>{titleOf(page) || 'Sin título'}</strong>
      <span className="r-sub">
        {columns
          .slice(1)
          .filter((c) => c !== column?.name)
          .map((c) => cellText(page, c, titles))
          .filter(Boolean)
          .slice(0, 3)
          .join(' • ')}
      </span>
    </button>
  );

  const days = dateName ? new Map<string, NotionPage[]>() : null;
  if (days) {
    for (const page of shown) {
      const date = page.properties[dateName!]?.date;
      if (date) days.set(localDay(date.start), [...(days.get(localDay(date.start)) ?? []), page]);
    }
  }
  const shownMonth = fromISODate(month);

  return (
    <>
      <TopBar title={base.title || 'Sin título'}>
        <IconButton icon="plus" label="Nueva fila" onClick={() => setAdding('')} />
        <IconButton icon="x" label="Volver a Bases" onClick={onBack} />
      </TopBar>
      <div className="r-chips" role="group" aria-label="Vista">
        {views.map((v) => (
          <button
            type="button"
            key={v.id}
            className={active === v.id ? 'on' : ''}
            aria-pressed={active === v.id}
            onClick={() => {
              localStorage.setItem(`view:${base.id}`, v.id);
              setView(v.id);
            }}
          >
            {v.label}
          </button>
        ))}
      </div>
      <input className="r-input" type="search" aria-label="Buscar" placeholder="Buscar..." value={query} onChange={(e) => setQuery(e.target.value)} />
      {adding !== null && (
        <form
          className="n-add"
          onSubmit={(e) => {
            e.preventDefault();
            void add();
          }}
        >
          <input className="r-input" autoFocus aria-label="Nombre" placeholder="Nombre" value={adding} onChange={(e) => setAdding(e.target.value)} />
          <button type="submit" className="btn primary" disabled={!adding.trim() || saving}>
            Crear
          </button>
        </form>
      )}
      {error && <p className="n-banner">No se pudo leer. {error}</p>}

      {active === 'lista' && <div>{shown.map(card)}</div>}

      {active === 'tabla' && schema && (
        <div className="r-table">
          <table>
            <thead>
              <tr>
                {columns.map((c) => (
                  <th key={c}>{c}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {shown.map((page) => (
                <tr key={page.id}>
                  {columns.map((c, i) => (
                    <td key={c}>
                      {i === 0 ? (
                        <button type="button" onClick={() => onOpen(page.id)}>
                          {titleOf(page) || 'Sin título'}
                        </button>
                      ) : (
                        cellText(page, c, titles)
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {active === 'tablero' && column && (
        <div className="r-board">
          {groupBy(shown, column)
            .filter((g) => g.option !== null || g.pages.length > 0)
            .map((g) => (
              <section key={g.option ?? ''} onDragOver={(e) => e.preventDefault()} onDrop={drop(g.option)}>
                <h3>
                  {g.option ?? 'Sin valor'} <span className="n-meta">{g.pages.length}</span>
                </h3>
                {g.pages.map(card)}
              </section>
            ))}
        </div>
      )}

      {active === 'calendario' && days && (
        <>
          <div className="r-month">
            <button type="button" className="r-icon" aria-label="Mes anterior" onClick={() => setMonth(step(month, 'mes', -1))}>
              <Icon name="chevronLeft" size={26} />
            </button>
            <h2>
              {MONTHS[shownMonth.getMonth()]} {shownMonth.getFullYear()}
            </h2>
            <button type="button" className="r-icon" aria-label="Mes siguiente" onClick={() => setMonth(step(month, 'mes', 1))}>
              <Icon name="chevronRight" size={26} />
            </button>
          </div>
          <div className="r-grid">
            {['Do', 'Lu', 'Ma', 'Mi', 'Ju', 'Vi', 'Sá'].map((d) => (
              <b key={d}>{d}</b>
            ))}
            {sundayGrid(shownMonth.getFullYear(), shownMonth.getMonth())
              .flat()
              .map((d) => (
                <div key={d} className={fromISODate(d).getMonth() === shownMonth.getMonth() ? '' : 'out'} aria-label={longDate(d)}>
                  <span className={d === todayISO() ? 'today' : ''}>{Number(d.slice(8))}</span>
                  {(days.get(d) ?? []).map((p) => (
                    <button type="button" key={p.id} onClick={() => onOpen(p.id)}>
                      {titleOf(p) || 'Sin título'}
                    </button>
                  ))}
                </div>
              ))}
          </div>
        </>
      )}
      {shown.length === 0 && !error && <p className="empty">Sin filas.</p>}
    </>
  );
}
