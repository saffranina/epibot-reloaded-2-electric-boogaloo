const test = require('node:test');
const assert = require('node:assert/strict');
const { reunir } = require('../pomodoro/actividad/evolucion.js');

const E = (kind, date, extra) => ({ kind, date, value: null, ...extra });
const dias = [['2026-01-01', 4000], ['2026-01-02', null], ['2026-01-03', 0], ['2026-01-04', 900]].map(([fecha, pasos], i) => ({ fecha, pasos, parcial: i === 3 }));
const dolor = new Map([['2026-01-01', [{ zona: 'Lumbar', valor: 2 }, { zona: 'Rodillas', valor: 6 }]], ['2026-01-03', [{ zona: '', valor: 0 }]]]);
const de = (entradas) => Object.fromEntries(reunir({ entradas, dias, dolor }).map((s) => [s.id, s]));

test('sin dato no es cero, y hoy se ve pero no entra en la media de pasos', () => {
  const { pasos } = de([]);
  assert.deepEqual([...pasos.puntos], [['2026-01-01', 4000], ['2026-01-03', 0], ['2026-01-04', 900]]);
  assert.deepEqual([pasos.media, pasos.contados], [2000, 2]);
});
test('dolor: el valor más alto del día; «sin dolor» es cero', () => {
  assert.deepEqual([...de([]).dolor.puntos], [['2026-01-01', 6], ['2026-01-03', 0]]);
});
test('agua se suma por día; de varios pesos queda el último; fuera del período no entra', () => {
  const s = de([E('peso', '2026-01-03', { value: 80 }), E('peso', '2026-01-03', { value: 81 }), E('peso', '2025-12-01', { value: 99 }),
    E('agua', '2026-01-03', { value: 1 }), E('agua', '2026-01-03', { value: 2 }), E('agua', '2026-01-01', { value: 1 })]);
  assert.deepEqual([...s.peso.puntos], [['2026-01-03', 80]]);
  assert.deepEqual([...s.agua.puntos], [['2026-01-01', 1], ['2026-01-03', 3]]);
});
test('las demás medidas aparecen con dos días o más, y las kcal solo en días completos', () => {
  const ap = (f, v) => E('apetito', f, { measures: { 'Hambre física (0–10)': v } });
  assert.equal(de([ap('2026-01-01', '3')]).hambre, undefined);
  assert.deepEqual([...de([ap('2026-01-01', '3'), ap('2026-01-02', '5')]).hambre.puntos.values()], [3, 5]);
  const s = de([E('comida', '2026-01-01', { value: 300, meal: 'Desayuno' }), E('comida', '2026-01-02', { value: 1500 }), E('completo', '2026-01-02'), E('comida', '2026-01-03', { value: 1700 }), E('completo', '2026-01-03')]);
  assert.deepEqual([...s.kcal.puntos.keys()], ['2026-01-02', '2026-01-03']);
});
test('sin nada anotado siguen las cuatro principales', () => assert.deepEqual(Object.keys(de([])), ['pasos', 'dolor', 'peso', 'sueno']));
