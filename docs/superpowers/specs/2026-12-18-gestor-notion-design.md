# Gestor de Notion para el celular

## Objetivo
Manejar el Notion del dueño desde el celular más fácil que con la app de Notion.
Con datos reales, sin base de datos propia. Web/PWA (iPhone y PC) y APK Android.

## Secciones
| Sección | Qué muestra |
|---|---|
| Hoy | Carrusel con lo de hoy y lo vencido, avance de hábitos y la lista **Abierto** |
| Listas | Una por cada opción de `Lista` en "Tareas y listas", más Recetas |
| Hábitos | Casillas de hoy e historial de la semana |
| Bases | Todas las que la conexión pueda ver, con tabla, tablero o calendario según sus columnas |

**Abierto** (cada elemento dice qué es):
- Tareas: `Estado` fuera del grupo completado.
- Eventos: `Estado` distinto de Realizado y Cancelado.
- Proyectos: `Estado` distinto de Completado.
- "Tareas y listas": solo `Lista = Pendientes`, sin marcar, y `Quién` distinto de Pareja.

En Ajustes se puede sumar o quitar cualquier base con columna de estado o casilla.

## Enfoques
- **A (elegido): motor genérico.** Se lee el esquema de cada base y se dibuja según el tipo de columna.
  Hoy, Listas y Hábitos son pantallas sobre ese motor con una configuración por base. Las bases nuevas salen solas.
- B: una pantalla hecha a mano por base. Más pulido al inicio, pero una base nueva exige programar.
- C: incrustar Notion. No resuelve la queja: la experiencia móvil.

Se reutiliza el repo: vistas, filtros, fechas, captura rápida y estilos. `src/domain` y sus pruebas se adaptan:
fuera los espacios; los valores admiten fechas de Notion y relaciones. Se quitan Firebase, `seed.ts`,
`merge.ts`, espacios, checklist y los editores de bases y propiedades.

## Conexión
- `api.notion.com` directo desde la app, `Notion-Version: 2026-03-11`. El preflight CORS está comprobado
  (`Access-Control-Allow-Origin: *`); el primer paso es una llamada real con token.
- El token lo pega el dueño; queda en el dispositivo (`localStorage`), nunca en el código ni en el build.
  Ajustes tiene "Probar" y "Borrar token"; un 401 lleva ahí.
- Descubrir bases: `POST /v1/search` con filtro `data_source`. Se comparte con la conexión "Base de Datos",
  "Nosotros" y las páginas de Recetas y Hábitos. Una base nueva aparece si queda dentro de lo compartido.
- Las bases que la configuración necesita (Tareas, Eventos, Proyectos, Tareas y listas, Recetas, Hábitos)
  se reconocen por id de *data source* (no el de la URL). Si falta una, esa sección lo dice; no se inventa nada.

| Base | Data source |
|---|---|
| Tareas | `1c143338-cae9-82be-8b90-07b4a3bca7d5` |
| Eventos | `40843338-cae9-820e-b37e-0722c69196cb` |
| Proyectos | `45643338-cae9-8260-95d0-878480ad0eda` |
| Tareas y listas | `ef0e69dd-c071-4ec2-a9a9-4597ec16345c` |
| Recetas | `2e543338-cae9-810b-b0a6-000b28cf5eaa` |
| Habitos | `2eb43338-cae9-80e2-a8ed-000ba3c662fd` |

El grupo completado de un `status` se toma del esquema de la base.

## Columnas
| Tipo | En la app |
|---|---|
| título, texto, número, select, multi-select, status, fecha, casilla, url | ver y editar |
| relación | nombres que ya estén en la copia, si no "N relacionadas"; solo lectura |
| fórmula, rollup, personas, archivos, lugar y cualquier otro | solo lectura, o "ver en Notion" |

Texto con formato, menciones o enlaces: solo lectura, para no aplanarlo.
`status` se escribe como `{status:{name}}`. La app nunca crea opciones ni cambia esquemas.

## Hábitos
- "Habitos" ya tiene un registro por día, creado solo a medianoche (título `Habitos`, columna `Fecha`).
  La app busca el de hoy (fecha local) y marca sus casillas; las columnas nuevas salen solas.
- La app no lo crea por su cuenta. Si falta, ofrece un botón "Crear el de hoy", que vuelve a consultar antes y
  manda título, `Fecha` y la plantilla por defecto con `timezone: America/Santo_Domingo`.
- Si hay dos con la misma fecha, usa el más antiguo y avisa.
- En Ajustes se marcan los hábitos que son "a evitar", para pintarlos distinto.
- El porcentaje de la app cuenta las casillas; `Resultado` de Notion se muestra tal cual. "Analiticas" es solo una base más.

## Dentro de una página
Leer el contenido (`GET /v1/pages/{id}/markdown?markdown_version=v2`); si llega `truncated`, se ofrece "Ver en Notion".
Agregar líneas al final (`PATCH /v1/blocks/{id}/children`), partiendo textos de más de 2000 caracteres.
Si se pierde la respuesta, se leen los últimos bloques antes de ofrecer reintentar.
No se edita ni se borra lo que ya está escrito.

## Datos en el dispositivo
Dexie nueva (`gestor-notion`) como copia desechable; la vieja no se toca y sus tareas no se migran.

**Lectura**
- Cada base se lee al abrirla. Hoy lee solo las que usa. La cola respeta unas 3 peticiones por segundo y `Retry-After`.
- Trae todo de 100 en 100 y se aplica solo si llegaron todas las páginas. Con `request_status.type = incomplete`
  no se borra nada y se avisa. Solo una lectura completa, sin filtro, borra filas de la copia.
- Una lectura por base a la vez. No pisa filas escritas después de empezar ni con escritura pendiente;
  solo borra las que ya existían antes de empezar y no vinieron.

**Escritura**
- Editar es optimista; `PATCH` lleva solo lo cambiado; las de una fila van en orden.
- 429 o 5xx: reintentar. 4xx o sin red: revertir esa propiedad al último valor confirmado
  (salvo que tenga otro cambio en cola) y avisar.
- Texto: se guarda con blur o Enter y al ocultar la app; si falla queda un borrador.
- Crear exige título y no es optimista. Si se pierde la respuesta se busca antes de ofrecer reintentar;
  nunca solo. Agregar líneas a una página sigue la misma regla.
- Borrar pide confirmación y manda a la papelera (`in_trash: true`).

**Sin conexión:** se ve lo último leído, con un aviso fijo. No se guarda nada.

**Fechas:** se conserva el objeto de Notion (`start`, `end`, `time_zone`); se muestra el día local y la hora si la tiene.
Mover suma días a `start` y `end` sin cambiar su forma.

## Fases
Sonnet programa, Haiku busca y lee, Opus revisa cada fase antes de entregarla.
1. Conexión, motor de lectura y escritura, y Hoy con Abierto.
2. Listas y contenido de página.
3. Hábitos.
4. Bases y sus vistas (celular y escritorio como en Notion).
5. APK por GitHub Actions.
6. Widget Android (lo de hoy).

Publicar la web lo hace el dueño (Firebase Hosting). No se toca ningún dato en Firebase.

## Pruebas
Las de `src/domain` se conservan. Nuevas, con respuestas simuladas solo en pruebas: conversión por tipo,
paginación, lectura a medias o atrasada, reversión, creación con respuesta perdida, registro de hábitos duplicado
y fechas con hora y zona `America/Santo_Domingo`. Con Notion real, previo permiso: un registro "PRUEBA" que se
crea, edita, completa y va a la papelera.

## Cambios del 2026-12-19

**Diseño:** sigue la imagen de referencia de Halid (azul, tarjetas, barra Inicio · Tareas · + · Notas · Más). Sus textos son de ejemplo; la app muestra solo datos reales.

**Orden:** 1) estilo, navegación e Inicio (hecho); 2) detalle de tarea con checklist; 3) Proyectos, Calendario y notas de voz; 4) Hábitos, Bases y widget.

**Notas de voz:** la app graba y sube el audio a una página nueva de la base Notas (subida de archivos de Notion, bloque de audio). Sin transcripción en la app. Cuando Halid lo pida, Claude transcribe en su PC con Whisper (Python) y agrega el texto a esa nota, sin borrar el audio. Por comprobar al construir: subida desde el WebView, permiso de micrófono en Android y formato de audio que acepta Notion.

**Fuera por ahora:** captura por voz a texto, editor con formato e imágenes, adjuntos, deshacer/rehacer y recordatorios.
