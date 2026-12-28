#!/bin/bash
# Copia la app web (pomodoro/) a la carpeta que va dentro de la app del iPhone.
# Xcode lo ejecuta solo en cada compilación. No necesita Node ni internet.
#   uso: preparar-web.sh CARPETA_DESTINO
set -euo pipefail
ORIGEN="$(cd "$(dirname "$0")/../pomodoro" && pwd)"
DESTINO="${1:?Falta la carpeta de destino}"
case "$(basename "$DESTINO")" in public|public-*) ;; *) echo "error: el destino debe llamarse public" >&2; exit 1 ;; esac

rm -rf "$DESTINO"
mkdir -p "$DESTINO"
cp -R "$ORIGEN/." "$DESTINO/"
rm -f "$DESTINO/README.md" "$DESTINO/sw.js"
# Capacitor los busca aunque no se usen complementos de Cordova.
: > "$DESTINO/cordova.js"
: > "$DESTINO/cordova_plugins.js"

# Dentro del iPhone la página solo puede cargar lo que viene en la app y no puede conectarse a ningún servidor.
CSP="default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' data: blob:; connect-src 'self'; worker-src 'self'; object-src 'none'; base-uri 'none'"
awk -v csp="$CSP" '{ print } !hecho && /<meta charset="utf-8">/ { print "  <meta http-equiv=\"Content-Security-Policy\" content=\"" csp "\">"; hecho = 1 }' \
  "$ORIGEN/index.html" > "$DESTINO/index.html"
grep -q 'Content-Security-Policy' "$DESTINO/index.html" || { echo "error: no se pudo proteger index.html" >&2; exit 1; }
echo "Foco web copiado en $DESTINO"
