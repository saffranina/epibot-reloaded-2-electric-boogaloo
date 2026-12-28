const test = require('node:test');
const assert = require('node:assert/strict');
const { Almacen } = require('./util.js');
const R = require('../pomodoro/actividad/registros.js');

const MANUAL = 'foco.salud.v2.pasos.2026-01-02';
const manual = JSON.stringify({ kind: 'pasos', date: '2026-01-02', value: 5000, created: 1 });
const lectura = (dias, extra = {}) => ({ origen: 'apple-salud', zona: 'America/Montevideo', leido: '2026-01-03T12:00:00Z', dias, ...extra });

test('guardar una lectura no toca los registros manuales', () => {
  const a = new Almacen({ [MANUAL]: manual });
  R.guardarLectura(a, lectura([{ fecha: '2026-01-02', pasos: 7000, parcial: false }]));
  assert.equal(a.getItem(MANUAL), manual);
  assert.equal(R.leerPasos(a).length, 1);
});

test('un día sin muestras no se guarda como cero ni borra lo que ya había', () => {
  const a = new Almacen();
  R.guardarLectura(a, lectura([{ fecha: '2026-01-02', pasos: 7000, parcial: false }, { fecha: '2026-01-01', pasos: null, parcial: false }]));
  const r = R.guardarLectura(a, lectura([{ fecha: '2026-01-02', pasos: null, parcial: false }], { leido: '2026-01-04T12:00:00Z' }));
  assert.equal(r.conDatos, 0);
  assert.deepEqual(R.leerPasos(a).map((x) => [x.fecha, x.pasos, x.actualizado]), [['2026-01-02', 7000, '2026-01-03T12:00:00Z']]);
});

test('un cero real de Salud sí se guarda', () => {
  const a = new Almacen();
  R.guardarLectura(a, lectura([{ fecha: '2026-01-02', pasos: 0, parcial: false }]));
  assert.equal(R.leerPasos(a)[0].pasos, 0);
});

test('actualizar dos veces reemplaza el mismo día importado, sin duplicar', () => {
  const a = new Almacen();
  R.guardarLectura(a, lectura([{ fecha: '2026-01-03', pasos: 100, parcial: true }]));
  R.guardarLectura(a, lectura([{ fecha: '2026-01-03', pasos: 900, parcial: false }]));
  assert.deepEqual(R.leerPasos(a).map((x) => [x.pasos, x.parcial]), [[900, false]]);
});

test('una lectura con datos inválidos se rechaza entera', () => {
  for (const malo of [{ fecha: '2026-13-45', pasos: 1 }, { fecha: '2026-01-01', pasos: -1 }, { fecha: '2026-01-01', pasos: 1.5 }, { fecha: '2026-01-01', pasos: '9' }]) {
    const a = new Almacen();
    assert.throws(() => R.guardarLectura(a, lectura([{ fecha: '2026-01-02', pasos: 5, parcial: false }, malo])));
    assert.equal(a.length, 0);
  }
  assert.throws(() => R.guardarLectura(new Almacen(), lectura([], { origen: 'otro' })));
});

test('si se llena el almacenamiento, no queda una lectura a medias', () => {
  const a = new Almacen({ [MANUAL]: manual }, 2);
  const antes = a.copia();
  assert.throws(() => R.guardarLectura(a, lectura([{ fecha: '2026-01-02', pasos: 1, parcial: false }, { fecha: '2026-01-03', pasos: 2, parcial: false }])));
  assert.deepEqual(a.copia(), antes);
});

test('eliminar importados deja intacto lo manual y las caminatas', () => {
  const a = new Almacen({ [MANUAL]: manual, 'foco.movimiento.v1.caminata.x': '{}' });
  R.guardarLectura(a, lectura([{ fecha: '2026-01-02', pasos: 7000, parcial: false }]));
  assert.equal(R.eliminarPasosImportados(a), 1);
  assert.deepEqual(Object.keys(a.copia()), [MANUAL, 'foco.movimiento.v1.caminata.x']);
});

test('combinar elige una sola fuente por día y nunca suma', () => {
  const d = R.combinarPasos(['2026-01-01', '2026-01-02', '2026-01-03', '2026-01-04'], '2026-01-04', {
    apple: [{ fecha: '2026-01-02', pasos: 7000, parcial: false, origen: 'apple-salud', actualizado: 'z' }],
    archivo: [{ fecha: '2026-01-02', pasos: 6500, parcial: false }, { fecha: '2026-01-03', pasos: 3000, parcial: true }],
    manual: [{ fecha: '2026-01-02', pasos: 5000 }, { fecha: '2026-01-04', pasos: 1200 }],
  });
  assert.deepEqual(d.map((x) => [x.fecha, x.pasos, x.origen, x.parcial]), [
    ['2026-01-01', null, null, false],
    ['2026-01-02', 7000, 'apple-salud', false],
    ['2026-01-03', 3000, 'archivo', true],
    ['2026-01-04', 1200, 'manual', true], // hoy siempre es parcial
  ]);
  assert.deepEqual(d[1].otros.map((o) => [o.origen, o.pasos]), [['archivo', 6500], ['manual', 5000]]);
});

/* ---------- Caminatas ---------- */

const caminata = (extra = {}) => ({ fecha: '2026-01-02', hora: '10:30', minutos: 20, metros: null, terreno: '', descansos: null, motivo: '', nota: '',
  dolor: { durante: null, despues: null, diaSiguiente: null }, ...extra });

test('una caminata se guarda, se lee y se borra', () => {
  const a = new Almacen();
  const id = R.guardarCaminata(a, caminata({ metros: 850, descansos: 0, dolor: { durante: [{ zona: 'Rodillas', valor: 3 }], despues: [], diaSiguiente: null } }));
  const [c] = R.leerCaminatas(a);
  assert.equal(c.id, id);
  assert.equal(c.descansos, 0);
  assert.deepEqual(c.dolor.despues, []);
  assert.equal(c.dolor.diaSiguiente, null);
  R.borrarCaminata(a, id);
  assert.equal(R.leerCaminatas(a).length, 0);
});

test('editar conserva el identificador', () => {
  const a = new Almacen();
  const id = R.guardarCaminata(a, caminata());
  R.guardarCaminata(a, caminata({ minutos: 25 }), id);
  assert.deepEqual(R.leerCaminatas(a).map((c) => [c.id, c.minutos]), [[id, 25]]);
});

test('valida duración, distancia y dolor 0–10 con zona', () => {
  const a = new Almacen();
  const con = (durante) => caminata({ dolor: { durante, despues: null, diaSiguiente: null } });
  for (const malo of [caminata({ minutos: 0 }), caminata({ minutos: null }), caminata({ metros: -1 }), caminata({ fecha: 'ayer' }), caminata({ descansos: 1.5 }),
    con([{ zona: 'Lumbar', valor: 11 }]), con([{ zona: ' ', valor: 4 }]), con([{ zona: 'Lumbar', valor: null }]),
    con([{ zona: 'Lumbar', valor: 1 }, { zona: 'lumbar', valor: 2 }])]) {
    assert.throws(() => R.guardarCaminata(a, malo));
  }
  assert.equal(a.length, 0);
});

test('el dolor de la caminata va a su día y el del día siguiente al otro', () => {
  const ev = R.eventosDolor([], [caminata({ dolor: { durante: [{ zona: 'Lumbar', valor: 2 }], despues: null, diaSiguiente: [] } })]);
  assert.deepEqual(ev, [{ fecha: '2026-01-02', zona: 'Lumbar', valor: 2 }, { fecha: '2026-01-03', zona: '', valor: 0 }]);
});

test('el dolor manual del diario entra; sin número no se inventa', () => {
  const ev = R.eventosDolor([
    { kind: 'movilidad', date: '2026-01-02', measures: { Dolor: '4', 'Zona del dolor': 'Rodillas' } },
    { kind: 'movilidad', date: '2026-01-03', measures: { 'Zona del dolor': 'Rodillas' } },
    { kind: 'movilidad', date: '2026-01-04', measures: { Dolor: '0' } },
    { kind: 'peso', date: '2026-01-04', value: 80 },
  ], []);
  assert.deepEqual(ev, [{ fecha: '2026-01-02', zona: 'Rodillas', valor: 4 }, { fecha: '2026-01-04', zona: '', valor: 0 }]);
});

test('recuerda preguntar por el día siguiente solo cuando ya llegó y falta', () => {
  const c = (fecha, diaSiguiente) => ({ id: fecha, ...caminata({ fecha, dolor: { durante: null, despues: null, diaSiguiente } }) });
  const lista = [c('2026-01-05', null), c('2026-01-04', null), c('2026-01-03', []), c('2025-12-01', null)];
  assert.deepEqual(R.pendientesDiaSiguiente(lista, '2026-01-05').map((x) => x.fecha), ['2026-01-04']);
});

test('una caminata dañada no impide leer las demás', () => {
  const a = new Almacen({ 'foco.movimiento.v1.caminata.rota': '{', 'foco.movimiento.v1.caminata.mala': '{"fecha":1}' });
  R.guardarCaminata(a, caminata());
  assert.equal(R.leerCaminatas(a).length, 1);
});

test('el dolor se lee con el nombre que guarda el formulario del diario', () => {
  const ev = R.eventosDolor([{ kind: 'movilidad', date: '2026-01-02', measures: { 'Dolor (0–10)': '3', 'Zona del dolor': 'Rodillas' } }], []);
  assert.deepEqual(ev, [{ fecha: '2026-01-02', zona: 'Rodillas', valor: 3 }]);
});
