# Foco con pestañas

Aprobado por Deb el 28/12/2026. Reemplaza el reparto de `propuesta/` (Hoy, Tendencias, Foco, Yo): el peso queda a la vista y no dentro de «Yo».

| Pestaña | Dirección | Contenido |
|---|---|---|
| Resumen | `#resumen` | Lo de hoy: pasos, dolor, último peso, última dosis, sueño, agua. Botón Registrar |
| Diario | `#diario` | Día: comidas, agua, café, pasos a mano, sueño, Mi día, mediciones. Historial completo |
| Caminar | `#caminar` | Pasos y dolor de 7 días, caminatas, comparar períodos |
| Peso | `#peso`, `#peso-medicacion`, `#peso-laboratorio` | Peso, IMC y metas / medicación, dosis y costos / laboratorio y evolución |
| Foco | `#foco` | Temporizador, tareas, estadísticas |

- El engranaje reúne ajustes, Apple Salud, respaldo y exportaciones.
- `#salud`, la dirección anterior, abre Diario.
- Cambia la pantalla, no los datos: las claves guardadas son las mismas.
- Hay una sola lista de registros. `salud.js` la mueve entre Diario y Peso → Medicación.
- Colores en `:root` de `style.css`, claro y oscuro según el teléfono. El color de las pausas solo cambia dentro de Foco.
- Alternativas descartadas: las 4 pestañas de la propuesta (escondían el peso) y separar cada tema en un archivo HTML (perdería el temporizador al cambiar de pantalla).
- Para después: «Contar cómo estoy», cobertura de días y aviso de sesgo, todo en `propuesta/`.
