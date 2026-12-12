# Gestor de tareas

App de tareas al estilo Notion, pero más sencilla: espacios (Suplidora, Banca, UNPHU, Personal), bases de datos con las columnas que tú quieras y varias vistas. Funciona en la PC y en el celular, con modo claro y oscuro, y sigue funcionando sin internet.

## Qué hace hoy

- **Hoy y Próximas:** las tareas con fecha de hoy (y las vencidas) con su avance, y las que vienen después.
- **Espacios:** cada uno con su color y letra. Filtra todo lo que ves por espacio.
- **Bases de datos tipo Notion:** cada fila es una tarea, una lista de to-do o lo que quieras. Propiedades: texto, número, fecha, selección, etiquetas, casilla, relación con otra base y resumen (avance de la checklist, % marcadas, conteo o suma).
- **To-do que influyen en las tareas:** una tarea se relaciona con una lista de to-do, y su columna **Avance** muestra cuántos puntos van hechos.
- **Vistas:** Lista, Tablero, Calendario y Tabla, con filtros, orden y agrupación. Galería, Línea de tiempo y Gráfico aparecen como "Próximamente".
- **Captura rápida:** `Ctrl K` (o `Cmd K`) en la PC, botón **+** en el celular. Entiende "hoy", "mañana", "el viernes" y `#espacio`.
- **Celular:** desliza una tarea a la derecha para completarla y a la izquierda para pasarla a mañana.

## Cómo correrla

```bash
npm install
npm run dev
```

Sin más configuración, todo se guarda en el navegador de ese dispositivo.

## Sincronizar PC y celular (Firebase)

La conexión ya está programada; solo falta tu proyecto de Firebase.

1. En la [consola de Firebase](https://console.firebase.google.com/), crea un proyecto y dentro una **app web**.
2. **Authentication → Sign-in method:** activa **Google**. En **Settings → Authorized domains** debe estar `localhost` (viene por defecto) y, cuando la publiques, el dominio donde quede.
3. **Firestore Database:** crea una base aparte llamada `gestor-de-tareas` en modo producción, para no tocar otras apps del mismo proyecto. (Si usas la `(default)`, deja vacío `VITE_FIREBASE_DATABASE_ID` y quita `"database"` de `firebase.json`.)
4. Copia `.env.example` a `.env.local` y pega los valores de la app web (Configuración del proyecto → Tus apps), con `VITE_FIREBASE_DATABASE_ID=gestor-de-tareas`. Ese archivo no se sube a GitHub.
5. Publica las reglas solo en esa base: `npx firebase-tools deploy --only firestore:rules` (`firebase.json` ya apunta a `gestor-de-tareas`), o pega `firestore.rules` en la consola, pestaña Reglas de esa base.
6. `npm run dev`, abre el botón de cuenta (abajo a la izquierda en la PC, en **Espacios** en el celular) y entra con Google.

Cómo funciona:

- Cada cambio se guarda primero en el dispositivo y luego se sube a `users/{tu-uid}/…`. Sin internet sigue funcionando y sube todo al volver.
- Solo sube después de leer lo que ya hay en la nube, y si editas lo mismo en dos lugares gana la edición más reciente.
- La primera vez que entras en un dispositivo, lo que ya tenías ahí pasa a tu cuenta. Si después entra otra cuenta en ese mismo dispositivo, se borra lo local de la anterior y se baja lo de la nueva.
- Si sales con cambios sin subir, la app te avisa antes.

Para probar sin tocar la nube: pon `VITE_FIREBASE_EMULATORS=true` en `.env.local` y corre `npx firebase-tools emulators:start` (necesita Java).

## Instalarla en el celular

La app ya es instalable (PWA): tiene ícono, abre a pantalla completa y funciona sin internet. Esto aplica cuando esté publicada en una dirección `https`.

- **iPhone:** ábrela en Safari → Compartir → **Agregar a pantalla de inicio**.
- **Android:** ábrela en Chrome → menú → **Instalar app**. Manteniendo pulsado el ícono salen los atajos **Hoy** y **Agregar tarea**.

## Comandos

```bash
npm run typecheck   # revisa los tipos
npm test            # pruebas
npm run build       # versión para publicar, en dist/
```

## Cómo está hecho

- React 19 + TypeScript + Vite.
- Dexie (IndexedDB) guarda todo en el dispositivo; `src/data/sync.ts` lo sincroniza con Firestore.
- `src/domain/` tiene la lógica sin pantalla (filtros, orden, grupos, resúmenes, fechas, captura rápida), con pruebas.
- `src/data/repo.ts` es el único lugar que cambia datos (mantiene las relaciones en los dos sentidos).
- `src/ui/` y `src/views/` son las pantallas.

## Pendiente

- Vistas Galería, Línea de tiempo y Gráfico.
- Arrastrar tarjetas del tablero con el dedo en el celular (en la PC ya se arrastran).
- Cerrar una tarea sola cuando su lista de to-do llegue al 100%.
- Publicar la app en Firebase Hosting (`firebase.json` ya está listo, falta tu proyecto).
- App de Android empaquetada con Capacitor y su widget de pantalla de inicio con las tareas de Hoy.
