#!/usr/bin/env bash
# Publica la app en Firebase Hosting (sitio gestor-de-tareas-hst).
# Pensado para Cloud Shell: usa tu sesión de Google, baja la configuración web
# de Firebase al momento (no hay claves en el repositorio), compila y publica
# SOLO el Hosting. No toca reglas ni datos de Firestore.
set -euo pipefail

PROJECT="${PROJECT:-project-b1664caa-7e06-4276-a53}"
APP_ID="${APP_ID:-1:1047012157347:web:cdc7ddf2e1d974a2575c16}"
DATABASE_ID="${DATABASE_ID:-gestor-de-tareas}"

cd "$(dirname "$0")/.."

if command -v firebase >/dev/null 2>&1; then FIREBASE=(firebase); else FIREBASE=(npx -y firebase-tools@latest); fi

echo "== Configuración web de Firebase"
"${FIREBASE[@]}" apps:sdkconfig WEB "$APP_ID" --project "$PROJECT" --json > /tmp/gestor-sdkconfig.json
DATABASE_ID="$DATABASE_ID" node -e '
const r = JSON.parse(require("fs").readFileSync("/tmp/gestor-sdkconfig.json", "utf8")).result;
const c = r.sdkConfig || JSON.parse(r.fileContents.slice(r.fileContents.indexOf("{"), r.fileContents.lastIndexOf("}") + 1));
const lines = {
  VITE_FIREBASE_API_KEY: c.apiKey,
  VITE_FIREBASE_AUTH_DOMAIN: c.authDomain,
  VITE_FIREBASE_PROJECT_ID: c.projectId,
  VITE_FIREBASE_STORAGE_BUCKET: c.storageBucket,
  VITE_FIREBASE_MESSAGING_SENDER_ID: c.messagingSenderId,
  VITE_FIREBASE_APP_ID: c.appId,
  VITE_FIREBASE_DATABASE_ID: process.env.DATABASE_ID,
};
for (const [k, v] of Object.entries(lines)) { if (!v) throw new Error("Falta " + k); }
require("fs").writeFileSync(".env.local", Object.entries(lines).map(([k, v]) => k + "=" + v).join("\n") + "\n");
'
rm -f /tmp/gestor-sdkconfig.json

echo "== Compilando"
npm ci --no-audit --no-fund
npm run build

echo "== Publicando en Hosting"
"${FIREBASE[@]}" deploy --only hosting --project "$PROJECT" --non-interactive
echo "PUBLICADO_OK"
