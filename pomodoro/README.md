# Foco · Pomodoro 🍅

Temporizador pomodoro instalable en el teléfono (PWA). No necesita Mac ni App Store.

## Funciones

- Enfoque / pausa corta / pausa larga (25 / 5 / 15 min, configurable)
- Pausa larga automática cada N pomodoros
- Lista de tareas en orden de importancia, con pomodoros estimados y hechos (🍅🍅◯)
- Libreta de distracciones: anota lo que se te cruza sin parar el temporizador y revísalo en la pausa
- Estadísticas: racha de días, totales, minutos por día y tareas más trabajadas
- Sonido de campanita al empezar y al terminar
- Sonido al terminar, pantalla encendida mientras corre y notificaciones (donde el sistema lo permita)
- Compañía: los dos chibis (o solo el rubio o el pelirrojo) cambian según lo que haces:
  caminan o leen mientras te concentras, toman café en la pausa corta, duermen en la
  pausa larga, celebran cuando terminas un pomodoro y se enojan si reinicias. Tócalos
  para que te digan algo.
- Funciona sin conexión una vez instalada
- El tiempo se calcula con la hora de fin, así que sigue siendo correcto si sales de la app

## Mi salud

Foco tiene cinco pestañas: **Resumen**, **Diario**, **Caminar**, **Peso** y **Foco**. Podés cambiar
de una a otra sin detener el temporizador. El **engranaje** reúne los ajustes, Apple Salud y el respaldo.
El informe para el médico y las exportaciones a PDF y CSV están en **Resumen → Informe médico**. Desde **Peso → Laboratorio** podés explorar la evolución de cada medición por fecha.

En **Diario**, elegí una fecha para anotar comidas, kcal, vasos de agua,
cafés, pasos, sueño, presión arterial, peso, aplicaciones de Wegovy y cómo te sentiste.
El agua y el café se suman con un toque. Los pasos y las horas de sueño se cargan
como totales del día y se pueden corregir. Las kcal de cada entrada son opcionales.

En **Comida o kcal → Calcular con ingredientes**, elegí un alimento y anotá los
gramos que comiste. También podés usar una etiqueta e ingresar sus kcal por porción
y la cantidad consumida, en porciones, gramos o mililitros. Foco suma los aportes
y guarda el detalle cuando guardás la comida. El catálogo funciona sin conexión
y usa valores por 100 g de porción comestible de la [Tabla SARA 2 del Ministerio de Salud](https://iah.salud.gob.ar/doc/720.pdf).

Con el último peso y la última altura registrados hasta la fecha elegida, Foco
calcula el IMC. Desde **Historial completo** podés consultar, editar y eliminar
tus registros. Se guardan en el navegador de este dispositivo.

### Contar cómo estoy

En **Resumen → Contar cómo estoy** puedes escribir, o dictar con el micrófono del teclado, algo como «Dormí cinco horas, me duelen las rodillas un seis y caminé veinte minutos». Foco muestra lo que entendió para que lo corrijas antes de guardar. El texto se interpreta en el dispositivo. El dictado del teclado depende de Apple y de los ajustes del iPhone.

### Mi día

En el diario, la tarjeta **Mi día** guarda un texto libre por fecha sobre cómo estuvo el día. Se escribe con **Escribir** y se corrige con **Editar**. Esos textos aparecen en el resumen para el control, en la sección "Mi día".

### Pasos, dolor y caminatas

La tarjeta **¿Puedo caminar más con menos dolor?** de la pestaña Caminar muestra los últimos 7 días con pasos, dolor por zona, origen y hora de actualización. Los días sin datos no cuentan como cero y hoy es siempre parcial. Desde ahí puedes anotar una caminata, comparar períodos y ver los días desde la última dosis registrada.

En **engranaje → Apple Salud y respaldo** puedes importar el ZIP que exporta la app Salud (se lee en el dispositivo y cada importación se puede deshacer) y guardar o restaurar un respaldo en JSON. Apple Salud directo solo funciona en la app para iPhone: ver [docs/ios](../docs/ios/estado.md).

### Metas, metabolismo y evolución

Desde la pestaña Peso podés definir metas personales por indicador y fecha. La calculadora de metabolismo basal utiliza el último peso disponible para la fecha elegida y permite ajustar el peso para el cálculo. Usa las ecuaciones de Schofield para personas de 18 años en adelante de la [tabla 5.2 de FAO/OMS/UNU](https://www.fao.org/4/Y5686e/y5686e07.htm).

En **Peso → Laboratorio → Evolución de mis mediciones**, una fecha de comparación divide dos períodos de 14 días. La fecha elegida inicia el segundo período. Cada día con datos aporta una media diaria.

### Medicación

En **Peso → Medicación** podés registrar tomas, aplicaciones, inicios, cambios de dosis o frecuencia, suspensiones y reinicios. Elegí el medicamento y los mg o ingresá otra dosis. El filtro reúne todos los eventos de un mismo medicamento por fecha. Las compras nuevas usan pesos uruguayos (UYU) por defecto.

### Costo-beneficio de Wegovy

La tarjeta **Costo-beneficio de Wegovy** (debajo del peso, en el diario) muestra:

- **Gasto acumulado** a precio normal y con Farmacard. Las compras registradas cuentan con el **importe que realmente pagaste**, con ofertas y descuentos incluidos. Las plumas que usaste sin compra registrada se estiman con tus aplicaciones (1 pluma = 4 dosis semanales = 1 mes) y los precios de referencia.
- **Costo por kilo bajado** desde el peso del inicio del tratamiento. Se actualiza con cada pesaje.
- **Costo real y costo estimado** lado a lado: lo pagado en tus compras registradas y todas las plumas usadas a precio de lista (normal y Farmacard), con el ahorro y el descuento promedio de tus compras.
- **Indicadores**: kilos bajados, ritmo (recta de tus pesajes), costo por kilo real y de lista, costo por semana y cuántas plumas tienen compra registrada.
- **Proyecciones** con la dosis actual (lista, Farmacard y con tu descuento): el próximo mes, hasta tu meta de peso (fecha estimada) y hasta la semana 68 de STEP 1.
- **Comparador** de Wegovy 2,4 mg frente a Mounjaro 5 y 10 mg: costo mensual, pérdida media en los ensayos y costo por kilo esperado.
- **Resumen para el control** con:
  - un **resumen narrativo** al principio, para leer sin tablas (tratamiento y dosis, peso, tolerancia, hábitos, otra información clínica y gasto);
  - la curva de peso, el % bajado y las semanas en cada dosis;
  - el gasto, los indicadores y las proyecciones;
  - un **resumen de tus registros de salud** (promedios desde el inicio y en las últimas 4 semanas, rangos y últimos valores; reacciones, otra medicación, laboratorio y eventos);
  - un **anexo con todos los registros** del período;
  - las referencias.

  Se guarda o se comparte como PDF.

Los precios (Farmashop Uruguay, al 17/12/2026) se editan en la misma tarjeta y se guardan en el dispositivo.

El resumen y el historial se exportan como **PDF generado en la app** (con [jsPDF](https://github.com/parallax/jsPDF), licencia MIT, incluido en `vendor/`). Se abre el menú Compartir del iPhone para guardarlo en Archivos o enviarlo, porque las apps instaladas en la pantalla de inicio no pueden imprimir.

Referencias: STEP 1 (Wilding et al., N Engl J Med 2021;384:989-1002), SURMOUNT-1 (Jastreboff et al., N Engl J Med 2022;387:205-216) y SURMOUNT-5 (Aronne et al., N Engl J Med 2025;393:26-36).

## Instalar en iPhone

1. Abre la URL de la app en **Safari** (`https://saffranina.github.io/epibot-reloaded-2-electric-boogaloo/`).
2. Toca **Compartir** → **Agregar a pantalla de inicio**.
3. Ábrela desde el ícono: se ve como una app normal, a pantalla completa.

> Nota: iOS congela las apps web en segundo plano, así que no pueden sonar con la
> pantalla bloqueada. Lo más fiable es dejar la app abierta (mantiene la pantalla
> encendida mientras corre). Si sales y vuelves, el temporizador se pone al día solo.

## Publicación

El workflow `.github/workflows/pomodoro-pages.yml` publica la carpeta `pomodoro/`
en GitHub Pages cada vez que cambia en `main`. Solo hay que activarlo una vez:
**Settings → Pages → Build and deployment → Source: GitHub Actions**.

## Probar localmente

```bash
cd pomodoro
python3 -m http.server 8000
# abre http://localhost:8000
```

## Créditos

- Letra: Helvética, la que ya trae el dispositivo.
- Ilustraciones de los personajes: de la autora del proyecto.
