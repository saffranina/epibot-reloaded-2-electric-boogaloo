# Foco en iPhone: arquitectura

Pregunta guía: **«¿puedo caminar más con menos dolor?»**. La báscula es secundaria.

## Punto de partida (28/12/2026)

- `claude/pomodoro-web-app-installable-1tzvgi` (PR #12) ya está unida a `main` en `bf1e035`. Este trabajo sale de ahí, en `claude/vibrant-turing-4lwr0o`.
- No hay `AGENTS.md` ni `CLAUDE.md`. No había pruebas automáticas ni paso de compilación, así que no hay fallos previos que anotar.
- Foco es HTML, CSS y JavaScript sin dependencias (salvo jsPDF, incluido en `pomodoro/vendor/`).

| Tema | Cómo es hoy |
|---|---|
| Registros de salud | `pomodoro/salud.js`: un registro por clave en `localStorage`, `foco.salud.v1.*` y `foco.salud.v2.*` |
| Dolor manual | tipo `movilidad`, campos `Dolor` (0–10) y `Zona del dolor` |
| Dosis | tipo `wegovy`, o `medicacion` con acción «Toma o aplicación» |
| Migraciones | no hay; las dos versiones conviven |
| Exportaciones | CSV (`salud.js`) y PDF (`pdf.js`, `tratamiento.js`) |
| Cuentas y sincronización | no hay |
| Red | solo el aviso del temporizador (`push-server/`), hoy desactivado (`PUSH_URL` vacío en `app.js`) |
| Publicación | cualquier cambio en `pomodoro/` que llegue a `main` se publica en GitHub Pages |

## Decisión: Capacitor con un puente Swift mínimo

La misma pantalla de `pomodoro/` viaja **dentro** de la app. Tres funciones en Swift leen los pasos.

```
Apple Salud ─► ProveedorHealthKit.swift ─► FocoActividadPlugin.swift ─► proveedor.js ─► registros.js ─► panel.js
ZIP de Salud ─► trabajador.js (zip.js, xml-salud.js) ─► almacen-importado.js (IndexedDB) ───────────────►  │
Dolor, caminatas, dosis (localStorage) ─────────────────────────────────────────────────────────────────►  │
```

| Alternativa | Por qué no |
|---|---|
| Seguir solo con la app web | Una PWA en Safari no puede leer HealthKit. Queda como vía el ZIP |
| App SwiftUI aparte con importación | Es más aislada, pero obliga a pasar el dolor de una app a otra a mano y a mantener dos pantallas. Es el plan B si Capacitor falla en la Mac |
| Reescribir Foco en Swift | Costo y riesgo altos, sin beneficio para la primera entrega |

Se usa Capacitor 8.7.2, fijado, con Swift Package Manager. La versión 9 pide Node 24 y es más nueva; no aporta nada que haga falta. En la Mac **no hace falta instalar Node ni CocoaPods**.

## Protección de los datos

- HealthKit no queda expuesto a páginas remotas: la app solo carga archivos incluidos, los enlaces externos se abren en Safari y el puente rechaza todo lo que no sea `capacitor://localhost`.
- `ios/preparar-web.sh` agrega una política (CSP) que impide a la pantalla conectarse a cualquier servidor. Los complementos de red de Capacitor están apagados.
- Registros de Capacitor apagados (`loggingBehavior: none`): en modo de prueba imprimirían los pasos en la consola.
- La carpeta de datos se excluye de la copia de iCloud. **Consecuencia:** si se pierde el iPhone o se borra la app, solo queda el respaldo hecho a mano.
- Solo lectura, y solo después de tocar «Conectar» o «Actualizar». Apple no le dice a la app si se negó la lectura, así que Foco nunca afirma que el permiso está concedido.

## Dónde se guarda cada cosa

| Clave | Contenido | «Eliminar datos importados» |
|---|---|---|
| `foco.salud.v1.*`, `v2.*` | Diario manual. **No se migró ni se modificó** | no lo toca |
| `foco.movimiento.v1.caminata.*` | Caminatas anotadas | no lo toca |
| `foco.actividad.v1.pasos.<origen>.<fecha>` | Pasos leídos de Apple Salud | lo borra |
| IndexedDB `foco-importaciones` | Muestras del ZIP, por lotes | lo borra |

Las caminatas usan una clave propia a propósito: la versión anterior de Foco no puede leer el historial si aparece un tipo desconocido en `foco.salud.v2.*`.

**Paso de la web al iPhone.** La app y Safari no comparten almacenamiento. `respaldo.js` exporta un JSON con versión (`foco-salud`, v1) con el diario y las caminatas. Al restaurar solo agrega lo que falta; si un registro existe y es distinto, queda el del dispositivo. No incluye pomodoros, tareas, precios ni datos importados.

## Reglas de los datos

- Sin dato es `null`, nunca cero. Un cero registrado sí cuenta.
- Hoy es siempre parcial y no entra en las medias.
- Un solo origen por día: Apple Salud, después archivo, después manual. Los demás se muestran aparte; nunca se suman.
- **HealthKit:** el total por día lo calcula HealthKit (`HKStatisticsCollectionQuery`, `cumulativeSum`), con días del calendario local.
- **ZIP:** el archivo no trae ese total. Cada día usa la fuente (iPhone o Watch) con más pasos, así que puede quedar algo por debajo de Salud.
- Las muestras del ZIP se identifican por tipo, instantes, valor y fuente. No cambian si se exporta en otra zona horaria. Si se cambia el nombre del iPhone, sus muestras entran de nuevo, pero el total del día no se duplica.

## Riesgos

| Riesgo | Qué hacer |
|---|---|
| Nada se compiló en Xcode todavía | Primer paso de la guía de `estado.md` |
| La documentación de Apple leída no afirma que `cumulativeSum` evite contar dos veces iPhone y Watch | Comparar un día completo con la app Salud |
| No se pudo confirmar que HealthKit funcione con una cuenta de Apple gratuita | Se ve al firmar en Xcode. Si no deja, parar; no comprar nada |
| Con cuenta gratuita la app vence a los 7 días | Volver a tocar ▶ en Xcode. No borrar la app: se borran sus datos |
| iOS puede limpiar `localStorage` si falta espacio | Respaldo periódico. A futuro, guardar en un archivo propio desde Swift |
| Al unir a `main` se publica la web | Decidirlo aparte |

## Cómo revertir

Nada de esto está en `main`. Para descartarlo basta con no unir la rama. Si ya se hubiera unido, `git revert` del commit de unión: la versión anterior ignora las claves nuevas (comprobado) y el diario queda igual.

Fuentes de Apple: [configurar](https://developer.apple.com/documentation/healthkit/setting-up-healthkit), [permisos](https://developer.apple.com/documentation/healthkit/authorizing-access-to-health-data), [estadísticas por día](https://developer.apple.com/documentation/healthkit/hkstatisticscollectionquery), [anclas](https://developer.apple.com/documentation/healthkit/hkanchoredobjectquery).
