import { useState } from 'react';
import { createClient } from '../notion/client';
import { TASKS_ID } from '../notion/sources';
import { errorText } from './context';
import { Sheet } from './Sheet';

interface Props {
  token: string;
  onSave: (token: string) => void;
  onClose: () => void;
}

export function Settings({ token, onSave, onClose }: Props) {
  const [value, setValue] = useState(token);
  const [result, setResult] = useState('');

  const test = async () => {
    setResult('Probando…');
    try {
      await createClient({ token: value.trim() }).retrieveDataSource(TASKS_ID);
      setResult('Conectado. Se guardó en este dispositivo.');
      onSave(value.trim());
    } catch (err) {
      setResult(errorText(err));
    }
  };

  return (
    <Sheet title="Ajustes" onClose={onClose}>
      <label className="field">
        <span>Token de Notion</span>
        <input type="password" autoComplete="off" value={value} onChange={(e) => setValue(e.target.value)} />
      </label>
      <p className="n-meta">Se guarda solo en este dispositivo. La conexión necesita acceso a "Base de Datos", "Nosotros" y las páginas de Recetas y Hábitos.</p>
      {result && <p className="n-banner">{result}</p>}
      <div className="n-actions">
        {token && (
          <button
            type="button"
            className="btn danger"
            onClick={() => {
              setValue('');
              setResult('');
              onSave('');
            }}
          >
            Borrar token
          </button>
        )}
        <button type="button" className="btn primary" disabled={!value.trim()} onClick={test}>
          Probar y guardar
        </button>
      </div>
    </Sheet>
  );
}
