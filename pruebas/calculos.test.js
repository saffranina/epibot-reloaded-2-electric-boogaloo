const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../pomodoro/actividad/calculos.js');

const dias = (valores, desde = '2026-01-01') =>
  valores.map((pasos, i) => ({ fecha: C.sumarDias(desde, i), pasos, parcial: false }));
const SERIE = [2000, 3000, null, 4000, 0, 5000, 10000];

test('serie de referencia: media 4000 y mediana 3500 con 6 días observados', () => {
  const r = C.resumirPasos(dias(SERIE));
  assert.equal(r.media, 4000);
  assert.equal(r.mediana, 3500);
  assert.equal(r.observados, 6);
  assert.equal(r.diasPeriodo, 7);
  assert.equal(r.faltantes, 1);
});

test('serie de referencia con el último día parcial: media 2800 de 5 días completos', () => {
  const d = dias(SERIE);
  d[6].parcial = true;
  const r = C.resumirPasos(d);
  assert.equal(r.media, 2800);
  assert.equal(r.observados, 5);
  assert.equal(r.parciales, 1);
  assert.equal(r.faltantes, 1);
});

test('un cero registrado cuenta como observado', () => {
  assert.equal(C.resumirPasos(dias([0, 1000])).media, 500);
});

test('sin días observados no inventa ceros', () => {
  const r = C.resumirPasos(dias([null, null]));
  assert.equal(r.media, null);
  assert.equal(r.mediana, null);
  assert.equal(r.mediaSinMaximo, null);
  assert.equal(r.observados, 0);
});

test('sensibilidad: quita un solo día máximo aunque haya empate', () => {
  assert.equal(C.resumirPasos(dias(SERIE)).mediaSinMaximo, 2800);
  assert.equal(C.resumirPasos(dias([1000, 5000, 5000])).mediaSinMaximo, 3000);
  assert.equal(C.resumirPasos(dias([1000])).mediaSinMaximo, null);
});

test('promedio móvil de 7 días usa solo los observados y dice cuántos son', () => {
  const m = C.promedioMovil(dias([...SERIE, null]), 7);
  assert.equal(m.length, 8);
  assert.deepEqual(m[6], { fecha: '2026-01-07', media: 4000, observados: 6 });
  // Sale el 2000 del primer día; el nuevo día no tiene dato: quedan 3000, 4000, 0, 5000 y 10000.
  assert.deepEqual(m[7], { fecha: '2026-01-08', media: 4400, observados: 5 });
});

test('promedio móvil: sin ventana completa o sin observados no hay valor', () => {
  const m = C.promedioMovil(dias([1000, 2000, 3000]), 7);
  assert.ok(m.every((x) => x.media === null));
  assert.equal(C.promedioMovil(dias(Array(7).fill(null)), 7)[6].media, null);
});

test('promedio móvil excluye los días parciales', () => {
  const d = dias(SERIE);
  d[6].parcial = true;
  assert.equal(C.promedioMovil(d, 7)[6].media, 2800);
});

test('períodos comparables: misma duración, contiguos, sin incluir hoy', () => {
  assert.deepEqual(C.periodos('2026-03-15', 7), {
    anterior: { desde: '2026-03-01', hasta: '2026-03-07' },
    actual: { desde: '2026-03-08', hasta: '2026-03-14' },
  });
  assert.equal(C.fechasEntre('2026-02-27', '2026-03-02').join(), '2026-02-27,2026-02-28,2026-03-01,2026-03-02');
});

test('comparar rechaza períodos de distinta duración', () => {
  assert.throws(() => C.comparar(dias([1, 2]), dias([1, 2, 3])), /misma duración/);
});

test('comparar da la diferencia de medias, y null si un período no tiene datos', () => {
  assert.equal(C.comparar(dias([1000, 2000]), dias([3000, null])).diferenciaMedia, 1500);
  assert.equal(C.comparar(dias([null, null]), dias([3000, null])).diferenciaMedia, null);
});

test('dolor diario: máximo por zona, cero explícito distinto de sin registrar', () => {
  const eventos = [
    { fecha: '2026-01-01', zona: 'Rodillas', valor: 3 },
    { fecha: '2026-01-01', zona: 'rodillas ', valor: 6 },
    { fecha: '2026-01-01', zona: 'Lumbar', valor: 2 },
    { fecha: '2026-01-02', zona: '', valor: 0 },
  ];
  const d = C.dolorPorDia(eventos);
  assert.deepEqual(d.get('2026-01-01'), [{ zona: 'Rodillas', valor: 6 }, { zona: 'Lumbar', valor: 2 }]);
  assert.deepEqual(d.get('2026-01-02'), [{ zona: '', valor: 0 }]);
  assert.equal(d.get('2026-01-03'), undefined);
});

test('resumen de dolor: promedia el máximo de cada día y solo los días registrados', () => {
  const d = C.dolorPorDia([
    { fecha: '2026-01-01', zona: 'Rodillas', valor: 6 },
    { fecha: '2026-01-01', zona: 'Lumbar', valor: 2 },
    { fecha: '2026-01-03', zona: '', valor: 0 },
  ]);
  assert.deepEqual(C.resumirDolor(d, C.fechasEntre('2026-01-01', '2026-01-07')),
    { media: 3, observados: 2, diasPeriodo: 7 });
  assert.equal(C.resumirDolor(new Map(), ['2026-01-01']).media, null);
});

test('las cuentas de fechas no se corren con el cambio de horario', () => {
  assert.equal(C.sumarDias('2026-03-08', 1), '2026-03-09');
  assert.equal(C.sumarDias('2026-10-25', 7), '2026-11-01');
  assert.equal(C.diferenciaDias('2026-03-01', '2026-04-01'), 31);
});

test('«sin dolor» desaparece si ese día también hay dolor en una zona', () => {
  const d = C.dolorPorDia([
    { fecha: '2026-01-01', zona: '', valor: 0 }, { fecha: '2026-01-01', zona: 'Lumbar', valor: 4 },
    { fecha: '2026-01-02', zona: '', valor: 5 }, { fecha: '2026-01-02', zona: 'Lumbar', valor: 4 },
  ]);
  assert.deepEqual(d.get('2026-01-01'), [{ zona: 'Lumbar', valor: 4 }]);
  assert.equal(d.get('2026-01-02').length, 2);
});
