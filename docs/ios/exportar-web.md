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

- Botón **Restaurar respaldo** de la app (`#respaldoElegir`): trae salud, caminatas y `foco`. Es repetible y nunca pisa lo que ya existe.
- `foco`: une los pomodoros por fecha, agrega tareas y notas por `id`, y toma ajustes y precios solo si la app no tiene propios. Valida todo antes de escribir y recarga la página al final.
- «Guardar respaldo» de la app ahora genera este mismo formato.
- Si `danados` no está vacío, la app avisa cuántos son.

Probado en Chromium con datos sintéticos: descarga, menú Compartir simulado, registro dañado, e importación en la app nueva comparando los registros uno por uno. No probado en Safari ni en un iPhone.
