import { Icon } from '../ui/icons';

interface Props {
  loading: boolean;
  onProjects: () => void;
  onHabits: () => void;
  onBases: () => void;
  onCalendar: () => void;
  onLists: () => void;
  onRefresh: () => void;
  onAppearance: () => void;
  onSettings: () => void;
}

export function MoreScreen({ loading, onHabits, onBases, onProjects, onCalendar, onLists, onRefresh, onAppearance, onSettings }: Props) {
  const rows = [
    { icon: 'checkCircle', label: 'Hábitos', run: onHabits },
    { icon: 'database', label: 'Todas las bases', run: onBases },
    { icon: 'box', label: 'Proyectos', run: onProjects },
    { icon: 'calendar', label: 'Calendario', run: onCalendar },
    { icon: 'list', label: 'Listas y recetas', run: onLists },
    { icon: 'cloud', label: loading ? 'Actualizando…' : 'Actualizar desde Notion', run: onRefresh },
    { icon: 'palette', label: 'Apariencia', run: onAppearance },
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
