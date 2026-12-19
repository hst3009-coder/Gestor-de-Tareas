import { Capacitor } from '@capacitor/core';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { listenBack } from './screens/back';
import './styles.css';
import './look.css';

listenBack();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// En producción, guarda la app en el dispositivo para que abra sin internet y se pueda instalar.
// En el APK los archivos ya van dentro: un service worker solo serviría versiones viejas.
if (import.meta.env.PROD && !Capacitor.isNativePlatform() && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch((err) => console.error('No se pudo activar el modo sin internet', err));
  });
}
