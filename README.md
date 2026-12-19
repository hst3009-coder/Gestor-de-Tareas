# Gestor de Tareas

Tu Notion, más cómodo en el celular. Lee y escribe directo en Notion; no tiene base de datos propia.

## Qué hace

- **Inicio:** accesos para crear, tareas, notas, calendario, proyectos y el resumen de la semana.
- **Tareas, Notas, Proyectos, Calendario y Listas**, con captura rápida, notas de voz y recordatorios.
- **Hábitos:** marca las casillas del registro de hoy y mira la semana.
- **Todas las bases:** las que compartas con la conexión, en lista, tabla, tablero o calendario.
- **Widget de Android:** lo de hoy y lo vencido, según la última vez que abriste la app.
- Modo claro y oscuro. Sin internet se ve lo último leído; no se guardan cambios.

## Conectarla a Notion

1. En Notion crea una conexión (integración interna) y copia su token.
2. Comparte con esa conexión las bases que quieras ver.
3. Pega el token en la app, en Ajustes. Se queda en tu dispositivo.

## Android (APK)

En GitHub: **Actions → APK de Android → Run workflow**. El APK queda en los archivos de esa ejecución (`gestor-apk`).

Antes de instalar el primer APK de GitHub, y para que cada uno se instale encima del anterior, guarda la firma como secreto del repositorio
(`ANDROID_DEBUG_KEYSTORE`, el archivo `~/.android/debug.keystore` de tu PC en base64). En PowerShell:

```powershell
[Convert]::ToBase64String([IO.File]::ReadAllBytes("$env:USERPROFILE\.android\debug.keystore")) | Set-Clipboard
```

## iPhone y PC

Publica la web (`npm run build`, carpeta `dist/`) y en el iPhone usa Safari → Compartir → Agregar a pantalla de inicio. No hay widget en iPhone.

## Desarrollo

```bash
npm install
npm run dev
npm run typecheck
npm test
```
