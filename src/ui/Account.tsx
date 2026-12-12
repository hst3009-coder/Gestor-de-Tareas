import { GoogleAuthProvider, signInWithPopup, signInWithRedirect, signOut, type User } from 'firebase/auth';
import { useState } from 'react';
import { firebase } from '../data/firebase';
import { pendingCount, type SyncState } from '../data/sync';
import { Icon } from './icons';

const SYNC_TEXT: Record<SyncState, string> = {
  local: 'Solo en este dispositivo',
  connecting: 'Conectando…',
  synced: 'Sincronizado',
  pending: 'Guardando en la nube…',
  offline: 'Sin internet: se guarda aquí y se sube después',
  error: 'No se pudo sincronizar',
};

export async function signIn() {
  const fb = firebase();
  if (!fb) return;
  const provider = new GoogleAuthProvider();
  // En el iPhone, abierta desde la pantalla de inicio, no se pueden abrir ventanas: se entra por redirección.
  const standalone = window.matchMedia?.('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
  if (standalone) return signInWithRedirect(fb.auth, provider);
  try {
    await signInWithPopup(fb.auth, provider);
  } catch (e) {
    const code = (e as { code?: string }).code;
    if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') await signInWithRedirect(fb.auth, provider);
    else if (code !== 'auth/popup-closed-by-user' && code !== 'auth/cancelled-popup-request') throw e;
  }
}

/** Botón de cuenta: entrar con Google para tener las tareas en la PC y en el celular. */
export function AccountButton({ user, sync }: { user: User | null; sync: SyncState }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const configured = !!firebase();
  const state: SyncState = user ? sync : 'local';
  const label = user ? (user.displayName ?? user.email ?? 'Mi cuenta') : configured ? 'Entrar para sincronizar' : 'Mis tareas';

  return (
    <div className="popover-anchor">
      <button type="button" className="toggle-row" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        <Icon name={user ? 'cloud' : 'user'} size={16} />
        <span style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{label}</span>
          <span className="small-muted" style={{ fontWeight: 500, display: 'flex', alignItems: 'center', gap: 6 }}>
            <span className={`sync-dot ${state}`} /> {SYNC_TEXT[state]}
          </span>
        </span>
      </button>
      {open && (
        <div className="popover" style={{ top: 'auto', bottom: 'calc(100% + 6px)', left: 0, right: 0, maxWidth: 'none' }}>
          {!configured && (
            <p className="banner" style={{ margin: 0 }}>
              Tus tareas se guardan en este dispositivo. Para verlas en la PC y en el celular hay que conectar Firebase (ver el README).
            </p>
          )}
          {configured && !user && (
            <button
              type="button"
              className="menu-item"
              onClick={async () => {
                setError(null);
                try {
                  await signIn();
                  setOpen(false);
                } catch {
                  setError('No se pudo entrar. Intenta de nuevo.');
                }
              }}
            >
              <Icon name="user" size={16} /> Entrar con Google
            </button>
          )}
          {user && (
            <button
              type="button"
              className="menu-item"
              onClick={async () => {
                const pending = await pendingCount();
                if (pending > 0 && !window.confirm(`Hay ${pending} cambio(s) que todavía no se han subido a la nube. Si sales y entra otra cuenta en este dispositivo, se perderán. ¿Salir de todos modos?`)) return;
                await signOut(firebase()!.auth);
                setOpen(false);
              }}
            >
              <Icon name="x" size={16} /> Salir (las tareas se quedan en este dispositivo)
            </button>
          )}
          {error && <p className="small-muted" style={{ color: 'var(--danger)', margin: '6px 8px' }}>{error}</p>}
        </div>
      )}
    </div>
  );
}
