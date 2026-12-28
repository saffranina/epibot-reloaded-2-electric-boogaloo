# Pasar los datos de la web a la app: formato del JSON

Botón nuevo en la web publicada: **Salud → abajo de todo → «Exportar todos mis datos (.json)»**. Crea `foco-respaldo-AAAA-MM-DD.json`. Solo lee; no envía nada a ningún servidor.

**Estado: listo y probado, sin publicar.** El cambio está en [exportar-web.patch](exportar-web.patch), hecho sobre `main` (`bf1e035`) y sin el rediseño. Se publica al unirlo a `main`, y eso lo autoriza Deb. Después se puede borrar el parche.

## Formato

Es el mismo respaldo de `pomodoro/actividad/respaldo.js` (`foco-salud`, versión 1) con dos campos más:

```json
{
  "formato": "foco-salud",
  "version": 1,
  "creado": "2026-12-28T15:00:00.000Z",
  "omitidos": 0,
  "registros": [
    { "clave": "foco.salud.v1.<id>", "valor": { "kind": "peso", "date": "2026-12-20", "value": 80.5, "note": "", "site": "", "time": "", "created": 1 } }
  ],
  "foco": {
    "history": {}, "tasks": [], "currentTask": null, "notes": [], "settings": {}, "foco.precios.v1": {}
  },
  "danados": [ { "clave": "foco.salud.v2.<id>", "texto": "contenido original" } ]
}
```

- `registros`: todo Mi salud (`foco.salud.v1.*` y `v2.*`) y las caminatas. `clave` es la de `localStorage` y `valor`, su contenido.
- `foco`: pomodoros, tareas, notas, ajustes y precios. Cada nombre es la clave de `localStorage`; las que no existen no aparecen. No van `deviceId`, `pushOn` ni `state`, que son propios de cada dispositivo.
- `danados`: registros que no se pudieron leer o validar, tal cual. `omitidos` cuenta los de `registros` que faltan por eso.

## Para importarlo

- **La salud ya se importa hoy** con el botón «Restaurar respaldo» de la app (`#respaldoElegir`). `FocoRespaldo.leer` ignora los campos que no conoce. Es repetible y nunca pisa un registro existente.
- **Falta** restaurar `foco`. Sugerencia: agregar solo lo que no exista (tareas y notas por `id`, `history` por fecha), no pisar nada, validar antes de escribir y recargar la página al final, porque `app.js` guarda estas claves en memoria.
- Si `danados` no está vacío, avisar cuántos son.

Probado en Chromium con datos sintéticos: descarga, menú Compartir simulado, registro dañado, e importación en la app nueva comparando los registros uno por uno. No probado en Safari ni en un iPhone.
