const test = require('node:test');
const assert = require('node:assert/strict');
const { vistaDosis, medicamentosConDosis } = require('../pomodoro/actividad/dosis.js');

const E = (kind, date, extra = {}) => ({ kind, date, created: 1, ...extra });
const base = [
  E('wegovy', '2026-01-05', { value: 0.5, action: 'Toma o aplicación' }),
  E('wegovy', '2026-01-12', { value: 1, measures: { 'Próxima aplicación anotada': '2026-01-19' } }),
];
const fila = (r, fecha) => r.find((f) => f.fecha === fecha);

test('cuenta días desde la última dosis real y no inventa la próxima anotada', () => {
  const r = vistaDosis(base, { hasta: '2026-01-21', dias: 21, medicamento: 'Wegovy' });
  assert.equal(r.length, 21);
  assert.equal(fila(r, '2026-01-04').diasDesde, null);
  assert.equal(fila(r, '2026-01-05').diasDesde, 0);
  assert.equal(fila(r, '2026-01-05').dosis, 0.5);
  assert.equal(fila(r, '2026-01-11').diasDesde, 6);
  // El 19 estaba anotada pero no hay registro de que se la aplicó.
  assert.equal(fila(r, '2026-01-19').diasDesde, 7);
  assert.equal(fila(r, '2026-01-21').diasDesde, 9);
  assert.equal(fila(r, '2026-01-21').ultimaDosis, 1);
  assert.equal(fila(r, '2026-01-21').dosis, null);
});

test('inicio, cambio o suspensión no son una aplicación', () => {
  const r = vistaDosis([E('medicacion', '2026-01-05', { drug: 'Wegovy', action: 'Cambio de dosis', value: 1 }),
    E('medicacion', '2026-01-06', { drug: 'Mounjaro', action: 'Toma o aplicación', value: 5 })],
  { hasta: '2026-01-07', dias: 3, medicamento: 'Wegovy' });
  assert.ok(r.every((f) => f.diasDesde === null));
});

test('lista los medicamentos con aplicaciones registradas', () => {
  assert.deepEqual(medicamentosConDosis([...base, E('medicacion', '2026-01-06', { drug: 'Mounjaro', action: 'Toma o aplicación' }),
    E('medicacion', '2026-01-06', { drug: 'Otro', action: 'Suspensión' })]), ['Wegovy', 'Mounjaro']);
});

test('junta síntomas del día: cero es dato, ausente es null', () => {
  const r = vistaDosis([...base,
    E('apetito', '2026-01-12', { measures: { 'Hambre física': '0', 'Pensamientos sobre comida (food noise)': '3' } }),
    E('apetito', '2026-01-12', { measures: { 'Hambre física': '4' } }),
    E('digestivo', '2026-01-12', { measures: { 'Escala de Bristol (1–7)': '4', Urgencia: '2' } }),
    E('digestivo', '2026-01-12', { measures: { 'Escala de Bristol (1–7)': '6', 'Cólicos': '0' } }),
    E('sueno', '2026-01-12', { value: 7.5 }),
    E('ciclo', '2026-01-12', { measures: { Sangrado: 'Leve' } }),
  ], { hasta: '2026-01-13', dias: 2, medicamento: 'Wegovy' });
  const d = fila(r, '2026-01-12');
  assert.equal(d.hambre, 4);
  assert.equal(d.foodNoise, 3);
  assert.deepEqual(d.bristol, [4, 6]);
  assert.equal(d.urgencia, 2);
  assert.equal(d.colicos, 0);
  assert.equal(d.sueno, 7.5);
  assert.equal(d.menstruacion, 'Leve');
  const s = fila(r, '2026-01-13');
  assert.deepEqual([s.hambre, s.foodNoise, s.bristol, s.urgencia, s.colicos, s.sueno, s.menstruacion], Array(7).fill(null));
});

test('sueño y menstruación importados completan, pero lo escrito a mano manda', () => {
  const importado = { sueno: new Map([['2026-01-12', 6], ['2026-01-13', 8]]), menstruacion: new Map([['2026-01-13', 'Moderado']]) };
  const r = vistaDosis([...base, E('sueno', '2026-01-12', { value: 7.5 })],
    { hasta: '2026-01-13', dias: 2, medicamento: 'Wegovy', importado });
  assert.equal(fila(r, '2026-01-12').sueno, 7.5);
  assert.equal(fila(r, '2026-01-13').sueno, 8);
  assert.equal(fila(r, '2026-01-13').menstruacion, 'Moderado');
});

test('las escalas se leen con el nombre que guarda el formulario del diario', () => {
  const [f] = vistaDosis([
    { kind: 'apetito', date: '2026-01-12', created: 1, measures: { 'Hambre física (0–10)': '4', 'Pensamientos sobre comida (food noise) (0–10)': '2' } },
    { kind: 'digestivo', date: '2026-01-12', created: 1, measures: { 'Urgencia (0–10)': '1', 'Cólicos (0–10)': '5' } },
  ], { hasta: '2026-01-12', dias: 1, medicamento: 'Wegovy' });
  assert.deepEqual([f.hambre, f.foodNoise, f.urgencia, f.colicos], [4, 2, 1, 5]);
});
