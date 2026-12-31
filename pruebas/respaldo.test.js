const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { Almacen } = require('./util.js');
const B = require('../pomodoro/actividad/respaldo.js');

const j = JSON.stringify;
const DATOS = {
  'foco.salud.v1.aaa': j({ kind: 'peso', date: '2026-01-01', value: 80.5, site: '', time: '08:00', note: '', created: 1 }),
  'foco.salud.v2.bbb': j({ kind: 'movilidad', date: '2026-01-02', value: null, note: 'ñandú "x"', created: 2, measures: { Dolor: '4', 'Zona del dolor': 'Rodillas' } }),
  'foco.salud.v2.completo1': j({ kind: 'completo', date: '2026-01-02', created: 3 }),
  'foco.salud.v2.presion1': j({ kind: 'presion', date: '2026-01-02', value: 120, diastolic: 80, note: '', created: 3 }),
  'foco.movimiento.v1.caminata.c1': j({ fecha: '2026-01-02', hora: '', minutos: 20, metros: null, terreno: '', descansos: null, motivo: '', nota: '', dolor: { durante: null, despues: [], diaSiguiente: null }, creado: 4 }),
};
const AJENOS = { settings: '{}', 'foco.actividad.v1.pasos.apple-salud.2026-01-02': j({ pasos: 1 }), 'foco.precios.v1': '{}' };

test('respaldo y restauración en una copia vacía: idéntico, clave por clave', () => {
  const copia = B.crear(new Almacen({ ...DATOS, ...AJENOS }), '2026-01-03T00:00:00Z');
  assert.equal(copia.formato, 'foco-salud');
  assert.equal(copia.version, 1);
  const destino = new Almacen({ settings: '{"a":1}' });
  const plan = B.planificar(destino, B.leer(j(copia)));
  assert.deepEqual([plan.nuevos.length, plan.iguales, plan.distintos], [5, 0, 0]);
  B.restaurar(destino, plan);
  assert.deepEqual(destino.copia(), { settings: '{"a":1}', ...DATOS });
});

test('restaurar nunca sobrescribe: si el registro cambió, queda el del dispositivo', () => {
  const copia = B.crear(new Almacen(DATOS), 'x');
  const editado = j({ kind: 'peso', date: '2026-01-01', value: 79, note: 'corregido', created: 1 });
  const destino = new Almacen({ 'foco.salud.v1.aaa': editado });
  const plan = B.planificar(destino, B.leer(j(copia)));
  assert.deepEqual([plan.nuevos.length, plan.distintos], [4, 1]);
  B.restaurar(destino, plan);
  assert.equal(destino.getItem('foco.salud.v1.aaa'), editado);
});

test('restaurar dos veces no duplica', () => {
  const a = new Almacen(DATOS), antes = a.copia();
  const plan = B.planificar(a, B.leer(j(B.crear(a, 'x'))));
  assert.deepEqual([plan.nuevos.length, plan.iguales], [0, 5]);
  assert.equal(B.restaurar(a, plan), 0);
  assert.deepEqual(a.copia(), antes);
});

test('si falla a la mitad, vuelve a como estaba', () => {
  const destino = new Almacen({ settings: '{}' }, 3);
  const plan = B.planificar(destino, B.leer(j(B.crear(new Almacen(DATOS), 'x'))));
  assert.throws(() => B.restaurar(destino, plan));
  assert.deepEqual(destino.copia(), { settings: '{}' });
});

test('si un registro aparece entre el plan y la restauración, no se pisa', () => {
  const destino = new Almacen();
  const plan = B.planificar(destino, B.leer(j(B.crear(new Almacen(DATOS), 'x'))));
  destino.setItem('foco.salud.v1.aaa', 'otro');
  B.restaurar(destino, plan);
  assert.equal(destino.getItem('foco.salud.v1.aaa'), 'otro');
});

test('rechaza archivos ajenos, dañados o de una versión futura', () => {
  assert.throws(() => B.leer('{'), /no es un respaldo/i);
  assert.throws(() => B.leer(j({ formato: 'otro' })), /no es un respaldo/i);
  assert.throws(() => B.leer(j({ formato: 'foco-salud', version: 2, registros: [] })), /más nueva/);
});

test('rechaza el archivo entero si trae claves o registros que romperían Foco', () => {
  const uno = (clave, valor) => j({ formato: 'foco-salud', version: 1, registros: [{ clave, valor }] });
  const ok = { kind: 'peso', date: '2026-01-01', value: 80, note: '', created: 1 };
  assert.equal(B.leer(uno('foco.salud.v1.a', ok)).registros.length, 1);
  for (const [clave, valor] of [
    ['settings', {}], ['foco.actividad.v1.pasos.apple-salud.2026-01-01', {}], ['foco.salud.v1.', ok],
    ['foco.salud.v1.a', { ...ok, kind: 'inventado' }], ['foco.salud.v1.a', { ...ok, kind: 'toString' }],
    ['foco.salud.v1.a', { ...ok, date: '2026-02-31' }],
    ['foco.salud.v1.a', { ...ok, value: 'mucho' }], ['foco.salud.v1.a', { ...ok, created: 'hoy' }], ['foco.salud.v1.a', null],
    ['foco.salud.v2.a', { ...ok, kind: 'presion' }], ['foco.salud.v2.a', { ...ok, kind: 'movilidad', measures: 3 }],
    ['foco.salud.v2.a', { ...ok, kind: 'medicacion' }], ['foco.salud.v2.a', { ...ok, kind: 'comida', ingredients: {} }],
    ['foco.movimiento.v1.caminata.a', { fecha: '2026-01-01', minutos: -4 }],
  ]) assert.throws(() => B.leer(uno(clave, valor)), undefined, clave + j(valor));
});

test('un registro local dañado no impide respaldar el resto, y se avisa', () => {
  const copia = B.crear(new Almacen({ ...DATOS, 'foco.salud.v2.rota': '{' }), 'x');
  assert.equal(copia.registros.length, 5);
  assert.equal(copia.omitidos, 1);
});

test('la lista de tipos del respaldo coincide con la de salud.js', () => {
  const fuente = fs.readFileSync(path.join(__dirname, '../pomodoro/salud.js'), 'utf8');
  const bloque = fuente.slice(fuente.indexOf('const types = {'), fuente.indexOf('// Los campos son opcionales'));
  const tipos = [...bloque.matchAll(/^ {4}(\w+): \{/gm)].map((m) => m[1]);
  assert.ok(tipos.length > 15);
  assert.deepEqual([...B.TIPOS].sort(), tipos.sort());
});

/* ---------- Pomodoros, tareas, notas, ajustes y precios ---------- */

const P = (time, task = 'Informe') => ({ mode: 'focus', minutes: 25, task, taskId: 't1', time });
const T = (id, extra) => ({ id, title: 'Tarea ' + id, est: 2, done: 1, completed: false, ...extra });
const PRECIOS = { date: '2026-12-17', Wegovy: { 0.25: { normal: 100 } }, Mounjaro: {} };
const FOCO = {
  history: j({ '2026-01-01': [P('09:00'), P('09:00'), P('10:00')] }), tasks: j([T('t1'), T('t2', { completed: true })]), currentTask: j('t1'),
  notes: j([{ id: 'n1', text: 'Llamar', time: '09:10' }]), settings: j({ focus: 50, buddy: 'rojo' }), 'foco.precios.v1': j(PRECIOS),
};
const PROPIO = { deviceId: j('x'), pushOn: 'true', state: j({ mode: 'focus' }) };
const pasar = (destino, origen) => { const plan = B.planificar(destino, B.leer(j(B.crear(new Almacen(origen), 'x')))); B.restaurar(destino, plan); return plan; };

test('pasa todo a una app vacía, y nada propio del otro dispositivo', () => {
  const destino = new Almacen({ tasks: '[]' }), plan = pasar(destino, { ...DATOS, ...FOCO, ...PROPIO });
  assert.deepEqual(destino.copia(), { ...DATOS, ...FOCO });
  assert.deepEqual([plan.nuevos.length, plan.foco.pomodoros, plan.foco.tareas, plan.foco.notas, plan.foco.ajustes, plan.foco.precios], [5, 3, 2, 1, true, true]);
});

test('pasar todo otra vez no repite nada', () => {
  const destino = new Almacen({ ...DATOS, ...FOCO }), antes = destino.copia(), plan = pasar(destino, { ...DATOS, ...FOCO });
  assert.deepEqual(plan.foco.pares, []);
  assert.deepEqual(destino.copia(), antes);
});

test('junta con lo que ya había en la app sin pisarlo', () => {
  const destino = new Almacen({
    history: j({ '2026-01-01': [P('09:00'), P('15:00', 'Otra')], '2026-01-02': [P('08:00')] }), tasks: j([T('t1', { title: 'Editada', done: 9 }), T('t9')]),
    currentTask: j('t9'), settings: j({ focus: 30 }), 'foco.precios.v1': j({ ...PRECIOS, date: 'mía' }),
  });
  pasar(destino, FOCO);
  const v = (k) => JSON.parse(destino.getItem(k));
  assert.deepEqual(v('history')['2026-01-01'].map((p) => p.time), ['09:00', '09:00', '10:00', '15:00']);
  assert.equal(v('history')['2026-01-02'].length, 1);
  assert.deepEqual(v('tasks').map((t) => t.title), ['Editada', 'Tarea t9', 'Tarea t2']);
  assert.equal(v('currentTask'), 't9');
  assert.deepEqual(v('settings'), { focus: 30 });
  assert.equal(v('foco.precios.v1').date, 'mía');
});

test('lo que no tiene la forma esperada no entra, y se cuenta', () => {
  const plan = B.planificar(new Almacen(), B.leer(j({ formato: 'foco-salud', version: 1, registros: [], danados: [{ clave: 'a', texto: '{' }], foco: {
    history: { ayer: [P('1')], '2026-01-01': [P('09:00'), { mode: 'focus', minutes: 'x' }] }, tasks: [T('t1'), { id: 1 }, null], notes: 'no', settings: { focus: 9999, raro: 1, sound: false }, 'foco.precios.v1': {}, deviceId: 'x',
  } })));
  assert.deepEqual([plan.foco.pomodoros, plan.foco.tareas, plan.foco.invalidos, plan.danados, plan.foco.precios], [1, 1, 4, 1, false]);
  assert.deepEqual(JSON.parse(plan.foco.pares.find(([k]) => k === 'settings')[1]), { sound: false });
  assert.deepEqual(plan.foco.pares.map(([k]) => k).sort(), ['history', 'settings', 'tasks']);
});
