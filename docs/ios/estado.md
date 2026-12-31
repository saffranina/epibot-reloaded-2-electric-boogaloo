# Foco en iPhone: estado

Última sesión: 28/12/2026, en la nube. Rama `claude/vibrant-turing-4lwr0o`. Sin unir, sin publicar.

## Qué hay y cómo se comprobó

| Parte | Implementado | Comprobado |
|---|---|---|
| Panel de 7 días: pasos, dolor por zona, origen, hora | sí | navegador real, datos sintéticos |
| Caminata rápida y recordatorio del día siguiente | sí | navegador real |
| Comparar períodos | sí | incluye la serie obligatoria: 4000 / 3500 / 2800 |
| Vista de dosis | sí | pruebas de lógica y navegador |
| Importador ZIP con lotes reversibles | sí | repetido, corrupto, truncado, solapado, otra zona, cancelado, 69,2 MB |
| Respaldo y restauración en JSON | sí | copia sintética, clave por clave |
| Conectar, actualizar, eliminar | sí | **solo con proveedor simulado** |
| Reglas de días en Swift | sí | 6 pruebas con Swift 6.0.3 en Linux |
| Lectura de HealthKit y puente en Swift | sí | **solo revisión de tipos contra imitaciones escritas a mano; nunca con Apple** |
| Proyecto de Xcode | sí | **solo su estructura; nunca abierto en Xcode** |
| Anclas (Plan 2) | `LectorIncremental.swift`, sin conectar | solo tipos |

No probado: Safari o WebKit, iPhone, menú Compartir, permiso real de Salud, un ZIP real.

## Comandos y resultados

| Comando | Resultado |
|---|---|
| `npm test` (Node 22, sin instalar nada) | 68 bien, 0 fallos |
| `npm run test:navegador` (necesita Playwright) | 10 bien, 0 fallos |
| `ios/preparar-web.sh /tmp/public && FOCO_WEB=/tmp/public npm run test:navegador` | 10 bien: la copia para iPhone funciona con la red bloqueada |
| `cd ios && swift test` | 6 bien, 0 fallos |
| Versión anterior de Foco con claves nuevas | abre y muestra el diario |

Importar 76.723 muestras de pasos desde 69,2 MB de XML (ZIP de 3,0 MB) tomó 6,6 s en el servidor. En un iPhone puede tardar más.

Para ver la pantalla con datos inventados: `cd pomodoro && python3 -m http.server 8000` y abrir `http://localhost:8000/?simulado=1#caminar`. También `simulado=vacio` y `simulado=error`. Solo funciona en `localhost`.

## Archivos

- Nuevos: `pomodoro/actividad/`, `ios/`, `pruebas/`, `docs/ios/`, `package.json`.
- Cambiados: `pomodoro/index.html` (panel, diálogos, scripts), `pomodoro/sw.js` (versión v25 y archivos nuevos), `pomodoro/salud.js` (en la app del iPhone, el CSV sale por Compartir), `pomodoro/README.md`, `pomodoro/style.css` y `pomodoro/salud.css` (letra).
- Letra: Helvética en toda la app y en la maqueta, por pedido de Deb. Las dos tipografías anteriores siguen en `pomodoro/fonts/`, sin usarse. En el servidor se vio con Nimbus Sans, un equivalente libre; falta verla en el iPhone.
- Rediseño con pestañas: hecho, ver [pestanas.md](pestanas.md). «Contar cómo estoy» funciona con texto o con el dictado del teclado; falta el micrófono propio.
- Exportar en JSON desde la web publicada: listo, **sin publicar**. Formato y qué falta importar: [exportar-web.md](exportar-web.md).

---

## Guía para la Mac y el iPhone

Hace falta: Mac con Xcode instalado desde la App Store, el iPhone (iOS 16.4 o superior), su cable y una cuenta de Apple. **No compres nada.** Si Xcode pide pagar, para ahí.

### 1. Preparar Xcode (una vez)

1. Abre Xcode una vez y acepta lo que instale.
2. Abre **Terminal** y pega, línea por línea:

```bash
sudo xcode-select -s /Applications/Xcode.app/Contents/Developer
xcodebuild -version
```

La segunda línea debe mostrar un número de versión.

### 2. Traer el proyecto

```bash
cd ~/Documents
git clone https://github.com/saffranina/epibot-reloaded-2-electric-boogaloo.git foco
cd foco
git checkout claude/vibrant-turing-4lwr0o
open ios/App/App.xcodeproj
```

Espera a que Xcode termine de descargar Capacitor (arriba dice «Resolving packages»).

### 3. Compilar sin firma (comprobación rápida)

```bash
(cd ios && swift test)
xcodebuild -project ios/App/App.xcodeproj -scheme App -destination 'generic/platform=iOS Simulator' CODE_SIGNING_ALLOWED=NO build
```

Al final debe decir `BUILD SUCCEEDED`. Si no, copia las líneas con `error:` y pásaselas a Claude.

### 4. Firmar

1. En Xcode, columna izquierda: **App** (ícono azul) → en TARGETS, **App** → **Signing & Capabilities**.
2. Marca **Automatically manage signing**. En **Team**, elige **Add an Account…** y entra con tu cuenta de Apple.
3. Si dice que el *Bundle Identifier* no está disponible, agrégale algo al final, por ejemplo `io.github.saffranina.foco.deb`.
4. Debe aparecer **HealthKit** en la lista. Si no está: **+ Capability** → HealthKit. No marques *Clinical Health Records* ni *Background Delivery*.
5. Si Xcode dice que tu cuenta no admite HealthKit, para ahí. Se puede seguir con el importador ZIP.

### 5. Probar en el iPhone

1. Conecta el iPhone con el cable y toca **Confiar**.
2. En el iPhone: Ajustes → Privacidad y seguridad → **Modo de desarrollador** → activar. Se reinicia.
3. En Xcode, arriba, elige tu iPhone y toca **▶**.
4. Si el iPhone dice «Desarrollador no confiable»: Ajustes → General → VPN y gestión de dispositivos → tu cuenta → Confiar.
5. En Foco: **engranaje → Apple Salud y respaldo → Conectar**. Activa **Pasos**.
6. Ve a **Caminar**. Deben verse los últimos 7 días.

Para el simulador, que no trae pasos: Product → Scheme → Edit Scheme → Run → Arguments → agrega `-FocoSimulado`.

### 6. Qué comprobar

- [ ] Los pasos de **ayer** coinciden con la app Salud. Es la comprobación más importante: confirma que iPhone y Watch no se cuentan dos veces.
- [ ] Hoy dice «parcial» y crece después de caminar y tocar «Actualizar pasos».
- [ ] «+ Dolor» y «+ Caminata» aparecen en la tabla, y siguen ahí tras cerrar y abrir la app.
- [ ] Negar el permiso (Salud → tu foto → Apps → Foco): Foco sigue funcionando y no muestra ceros.
- [ ] «Eliminar datos importados» no borra el dolor.
- [ ] «Guardar respaldo» abre Compartir y guarda el archivo.
- [ ] Importar un ZIP de Salud, y cancelarlo a la mitad.
- [ ] En modo avión todo sigue funcionando.
- [ ] El texto no queda tapado por la cámara ni por la barra de abajo.

### Importante sobre tus datos

- La app del iPhone empieza **vacía**: no ve lo que tienes en la Foco web. El botón «Guardar respaldo» todavía no está en la web publicada; llega cuando se una esta rama a `main`, que además publica la web. Mientras tanto, sigue usando la web como siempre y prueba la app con registros de ejemplo.
- Con una cuenta gratuita, la app deja de abrir a los 7 días. Conecta el iPhone y toca ▶ otra vez. **No borres la app**: al borrarla se pierden sus datos.
- En la app no suena el aviso del temporizador con la pantalla bloqueada. Para eso sigue usando la web.

## Sesión en la Mac, 28/12/2026

- Compila en Xcode 27.3 para simulador y para iPhone (sin firma). `swift test`: 6 bien.
- Simulador iPhone 18 Pro, iOS 27.3: abre, guarda el peso y lo conserva al reabrir. El permiso de Salud se muestra y pide solo Pasos; sin muestras lo explica sin poner ceros.
- Corregido: no se podía escribir en los campos de Mi salud (`user-select: none` heredado).
- Corregido: el dolor, el hambre y los síntomas del diario no llegaban a Caminar ni a la tabla de dosis. El formulario guarda «Dolor (0–10)» y se buscaba «Dolor».
- Sin correr en esta Mac por falta de Node: `npm test` completo y `npm run test:navegador`. Los recorridos de navegador se adaptaron a las pestañas, pero todavía no se ejecutaron.
- Falta: iPhone real, pasos reales y menú Compartir.

## Pendiente

- **Plan 2 (Mac):** conectar `LectorIncremental` (guardar el ancla solo después de aplicar los cambios, procesar borrados), `HKObserverQuery` con la capacidad *Background Delivery*, y más métricas, cada una con su permiso.
- **Plan 5 (Mac):** pruebas en dispositivo, modo avión, widgets, avisos nativos del temporizador.
- Las caminatas están en el informe médico y en el respaldo, pero todavía no en el CSV ni en el historial en PDF.
- El importador no trae peso. Se dejó fuera porque la báscula es secundaria.
- El ícono de 1024 px es una ampliación del de 512. Conviene reemplazarlo por el dibujo original.
- Los textos anteriores de Mi salud usan voseo («Elegí», «Registrás»). Los nuevos usan «tú». Los anteriores no se tocaron.

## Riesgos y reversión

Están en [arquitectura.md](arquitectura.md#riesgos). Nada llegó a `main`: para descartar todo, basta con no unir la rama.
