# Foco con pestañas

Aprobado por Deb el 28/12/2026. Reemplaza el reparto de `propuesta/` (Hoy, Tendencias, Foco, Yo): el peso queda a la vista y no dentro de «Yo».

| Pestaña | Dirección | Contenido |
|---|---|---|
| Resumen | `#resumen` | Contar, Registrar e Informe médico; lo de hoy; evolución de cada medida a 7, 30 o 90 días |
| Diario | `#diario` | Día: comidas, agua, café, pasos a mano, sueño, Mi día, mediciones. Historial completo |
| Caminar | `#caminar` | Pasos y dolor de 7 días, caminatas, comparar períodos |
| Peso | `#peso`, `#peso-medicacion`, `#peso-laboratorio` | Peso, IMC y metas / medicación, dosis y costos / laboratorio y evolución |
| Foco | `#foco` | Temporizador, tareas, estadísticas |

- El engranaje reúne ajustes, Apple Salud y respaldo. Los informes y exportaciones están en Resumen → Informe médico.
- Evolución (`evolucion.js`): una gráfica por medida con su propia escala. Las cuatro principales siempre se ven; las demás, con dos días o más. Hoy no entra en la media de los totales.
- La app ofrece sola un respaldo que encuentre en Archivos → En mi iPhone → Foco.
- `#salud`, la dirección anterior, abre Diario.
- Cambia la pantalla, no los datos: las claves guardadas son las mismas.
- Hay una sola lista de registros. `salud.js` la mueve entre Diario y Peso → Medicación.
- Colores en `:root` de `style.css`, claro y oscuro según el teléfono. El color de las pausas solo cambia dentro de Foco.
- Alternativas descartadas: las 4 pestañas de la propuesta (escondían el peso) y separar cada tema en un archivo HTML (perdería el temporizador al cambiar de pantalla).
- «Contar cómo estoy» (Resumen): `relato.js` entiende el texto con reglas propias, en el teléfono; `contar.js` muestra los datos para revisar y guarda todo junto o nada.
  - Entiende sueño, dolor por zona, caminata, agua, hambre y Bristol, solo de hoy. Lo dudoso queda para completar y las dosis no se guardan.
  - La voz es la del teclado del iPhone. El micrófono propio (entrega 4 de `propuesta/`) no está hecho.
  - Frases de prueba en `pruebas/relato.test.js`. Si una frase real falla, agregarla ahí.
- Para después: micrófono propio, cobertura de días y aviso de sesgo, en `propuesta/`.
