import type { ReactNode } from 'react';
import { Icon } from '../ui/icons';

export function TopBar({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <header className="r-top">
      <h1>{title}</h1>
      {children}
    </header>
  );
}

export function IconButton({ icon, label, onClick, on }: { icon: string; label: string; onClick: () => void; on?: boolean }) {
  return (
    <button type="button" className={`r-icon ${on ? 'on' : ''}`} aria-label={label} aria-pressed={on} onClick={onClick}>
      <Icon name={icon} size={26} />
    </button>
  );
}
