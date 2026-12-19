import { Icon } from '../ui/icons';

interface Props {
  dark: boolean;
  loading: boolean;
  onProjects: () => void;
  onCalendar: () => void;
  onLists: () => void;
  onRefresh: () => void;
  onTheme: () => void;
  onSettings: () => void;
}

export function MoreScreen({ dark, loading, onProjects, onCalendar, onLists, onRefresh, onTheme, onSettings }: Props) {
  const rows = [
    { icon: 'box', label: 'Proyectos', run: onProjects },
    { icon: 'calendar', label: 'Calendario', run: onCalendar },
    { icon: 'list', label: 'Listas y recetas', run: onLists },
    { icon: 'cloud', label: loading ? 'Actualizando…' : 'Actualizar desde Notion', run: onRefresh },
    { icon: dark ? 'sun' : 'moon', label: dark ? 'Modo claro' : 'Modo oscuro', run: onTheme },
    { icon: 'settings', label: 'Ajustes', run: onSettings },
  ];
  return (
    <ul className="n-menu">
      {rows.map((r) => (
        <li key={r.icon}>
          <button type="button" onClick={r.run}>
            <Icon name={r.icon} size={20} />
            <span>{r.label}</span>
            <Icon name="chevronRight" size={16} />
          </button>
        </li>
      ))}
    </ul>
  );
}
