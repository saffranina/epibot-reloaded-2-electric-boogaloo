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
- De palabras a escala (Mi día y «Contar cómo estoy»): `relato.js` usa una tabla fija (nada 0, apenas 1, poco 3, algo 5, bastante 7, mucho 8, muchísimo 10) y da vuelta lo que corresponde («bastante triste» es ánimo 3).
  - Las frases que las reglas no entienden van a la IA del dispositivo (`InterpreteRelato.swift`, Foundation Models, iOS 26). Nunca al modelo de los servidores de Apple.
  - Por qué no hace todo la IA: sola acertó 7 de 18 frases y confundía el sentido, el día y la persona. Como clasificadora de frases sueltas: 22 de 30 y ningún invento, medido en la Mac.
  - Lo estimado se guarda con `estimado: true` y la cita, y el informe lo aclara. Nada se guarda sin revisar.
  - En el simulador de iOS 27.3 el modelo rechaza todo («May contain unsafe content»). Se prueba en un iPhone con `-FocoProbarIA`.
- Para después: micrófono propio, cobertura de días y aviso de sesgo, en `propuesta/`.
