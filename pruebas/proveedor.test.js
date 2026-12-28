const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../pomodoro/actividad/proveedor.js');

const web = { location: { protocol: 'https:', hostname: 'saffranina.github.io', search: '' } };
const nativo = (plugin, extra = {}) => ({ location: { protocol: 'capacitor:', hostname: 'localhost', search: '' },
  Capacitor: { isNativePlatform: () => true, Plugins: { FocoActividad: plugin } }, ...extra });

test('en la web no hay proveedor de Salud y la app no falla', async () => {
  const p = P.elegirProveedor(web);
  assert.equal(await p.estado(), 'no-disponible');
  await assert.rejects(p.pasosDiarios(7));
});

test('el simulado solo se activa en un servidor local de pruebas', () => {
  const en = (protocol, hostname) => P.elegirProveedor({ location: { protocol, hostname, search: '?simulado=1' } }).origen;
  assert.equal(en('http:', 'localhost'), 'simulado');
  assert.equal(en('http:', '127.0.0.1'), 'simulado');
  assert.notEqual(en('https:', 'saffranina.github.io'), 'simulado');
  assert.notEqual(en('capacitor:', 'localhost'), 'simulado');
});

test('una página remota no obtiene el puente aunque exista Capacitor', async () => {
  const p = P.elegirProveedor({ ...nativo({}), location: { protocol: 'https:', hostname: 'ejemplo.com', search: '' } });
  assert.equal(await p.estado(), 'no-disponible');
});

test('el nativo pasa la lectura tal cual, incluido null', async () => {
  const dias = [{ fecha: '2026-01-01', pasos: null, parcial: false }, { fecha: '2026-01-02', pasos: 10, parcial: true }];
  const p = P.elegirProveedor(nativo({ estado: async () => ({ estado: 'solicitado' }), conectar: async () => ({}),
    pasosDiarios: async ({ dias: n }) => ({ origen: 'apple-salud', zona: 'UTC', leido: 'z', dias: n === 7 ? dias : [] }) }));
  assert.equal(await p.estado(), 'solicitado');
  assert.deepEqual((await p.pasosDiarios(7)).dias, dias);
});

test('actualizar distingue datos, sin muestras y error, sin afirmar permisos', async () => {
  const con = (fn) => ({ origen: 'simulado', estado: async () => 'solicitado', pasosDiarios: fn });
  const dia = (pasos) => async () => ({ dias: [{ fecha: '2026-01-01', pasos, parcial: false }] });
  assert.equal((await P.leer(con(dia(0)))).resultado, 'con-datos');
  const vacio = await P.leer(con(dia(null)));
  assert.equal(vacio.resultado, 'sin-muestras');
  assert.match(P.MENSAJES['sin-muestras'], /no .*(indica|dice)/i);
  assert.equal((await P.leer(con(async () => { throw Object.assign(new Error('x'), { code: 'BLOQUEADO' }); }))).resultado, 'bloqueado');
  assert.equal((await P.leer(con(async () => { throw new Error('x'); }))).resultado, 'error');
  assert.equal((await P.leer({ ...con(dia(1)), estado: async () => 'por-conectar' })).resultado, 'por-conectar');
});

test('el simulado entrega 7 días locales, hoy parcial y al menos un día sin dato', async () => {
  const p = P.crearSimulado(() => new Date(2026, 0, 10, 15, 0), '');
  const { dias, origen } = await p.pasosDiarios(7);
  assert.equal(origen, 'simulado');
  assert.deepEqual(dias.map((d) => d.fecha), ['04', '05', '06', '07', '08', '09', '10'].map((d) => '2026-01-' + d));
  assert.deepEqual(dias.map((d) => d.parcial), [false, false, false, false, false, false, true]);
  assert.ok(dias.some((d) => d.pasos === null));
});
