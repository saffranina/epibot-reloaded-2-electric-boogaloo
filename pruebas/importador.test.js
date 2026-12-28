const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('./sintetico.js');
const Z = require('../pomodoro/actividad/zip.js');
const X = require('../pomodoro/actividad/xml-salud.js');

const DIA = Date.UTC(2026, 0, 10, 15); // 12:00 en -0300
const TODO = { categorias: ['pasos', 'distancia', 'sueno', 'menstruacion'], desde: '2000-01-01', hasta: '2100-01-01' };
const blob = (b) => new Blob([b]);
const analizar = (b, opciones = TODO, limites) => X.analizar(blob(b), opciones, { limites });
const deXML = (xml, opciones) => analizar(S.exportacion(xml), opciones);
const dePartes = async (partes, limites) => { // sin ZIP, en trozos a elección
  const lector = X.crearLector(TODO, limites);
  for (const p of partes) lector.escribir(p);
  return lector.terminar();
};

test('encuentra exportar.xml o export.xml e ignora export_cda.xml', async () => {
  const xml = S.documento(S.registro({ inicio: DIA, valor: 100 }));
  for (const nombre of ['exportar.xml', 'export.xml']) {
    const r = await analizar(S.exportacion(xml, nombre));
    assert.equal(r.muestras.length, 1);
    assert.equal(r.exportado, '2026-01-20');
  }
  await assert.rejects(analizar(S.zip([{ nombre: 'apple_health_export/export_cda.xml', datos: xml }])), /exportación de Apple Salud/);
});

test('lee una muestra con su día local, sus instantes y su fuente', async () => {
  const [m] = (await deXML(S.documento(S.registro({ inicio: DIA, valor: 100, fuente: 'Reloj &amp; más' })))).muestras;
  assert.deepEqual([m.categoria, m.dia, m.valor, m.fuente, m.inicio, m.fin], ['pasos', '2026-01-10', 100, 'Reloj & más', DIA, DIA + 60000]);
});

test('acepta el DOCTYPE interno de Apple partido en cualquier punto', async () => {
  const xml = S.documento(S.registro({ inicio: DIA, valor: 7, cierre: '>' }) + '  <MetadataEntry key="a>b" value="1"/>\n </Record>\n');
  assert.equal((await dePartes([...xml])).muestras.length, 1);
  for (const n of [2, 7, 64, 1000]) assert.equal((await dePartes(xml.match(new RegExp(`[^]{1,${n}}`, 'g')))).muestras.length, 1);
});

test('rechaza entidades propias o externas y DTD externas', async () => {
  const cuerpo = '<HealthData></HealthData>';
  for (const d of ['<!DOCTYPE HealthData [<!ENTITY x SYSTEM "file:///etc/passwd">]>', '<!DOCTYPE HealthData [<!ENTITY a "aaaa">]>',
    '<!DOCTYPE HealthData SYSTEM "http://ejemplo.com/a.dtd">', '<!DOCTYPE HealthData PUBLIC "x" "http://ejemplo.com/a.dtd" [ ]>', '<!DOCTYPE HealthData [ %x; ]>']) {
    await assert.rejects(dePartes([d + cuerpo]), /entidades|externa/, d);
  }
  await assert.rejects(dePartes([S.documento(S.registro({ inicio: DIA, valor: 1, fuente: '&xxe;' }))]), /entidad/i);
});

test('XML truncado, mal cerrado, demasiado profundo o que no es de Salud: error', async () => {
  const xml = S.documento(S.registro({ inicio: DIA, valor: 1 }));
  await assert.rejects(dePartes([xml.slice(0, -20)]), /incompleto|dañado/);
  await assert.rejects(dePartes(['<HealthData><a></b></HealthData>']), /dañado/);
  await assert.rejects(dePartes(['<otro></otro>']), /Apple Salud/);
  await assert.rejects(dePartes(['']), /Apple Salud/);
  await assert.rejects(dePartes(['<HealthData>' + '<a>'.repeat(100)]), /profund/);
  await assert.rejects(dePartes(['<HealthData>', '<a b="' + 'x'.repeat(5000), 'y'.repeat(5000)], { etiqueta: 4096 }), /dañado/);
});

test('una muestra con valor o fecha rara se descarta y se cuenta', async () => {
  const r = await deXML(S.documento([
    S.registro({ inicio: DIA, valor: 5 }), S.registro({ inicio: DIA, valor: 'NaN' }), S.registro({ inicio: DIA, valor: -3 }),
    S.registro({ inicio: DIA, fin: DIA - 1000, valor: 3 }), S.registro({ inicio: DIA, valor: 3 }).replace(/startDate="[^"]*"/, 'startDate="ayer"'),
    S.registro({ inicio: DIA, valor: 3, unidad: 'kg' }),
  ].join('')));
  assert.equal(r.muestras.length, 1);
  assert.equal(r.descartadas, 5);
});

test('filtra por categoría y por fechas', async () => {
  const xml = S.documento(S.registro({ inicio: DIA, valor: 5 }) + S.registro({ inicio: DIA + 5 * 864e5, valor: 6 })
    + S.registro({ tipo: 'HKQuantityTypeIdentifierDistanceWalkingRunning', unidad: 'km', inicio: DIA, valor: 1.5 })
    + S.registro({ tipo: 'HKQuantityTypeIdentifierBodyMass', unidad: 'kg', inicio: DIA, valor: 80 }));
  const r = await deXML(xml, { categorias: ['pasos'], desde: '2026-01-01', hasta: '2026-01-12' });
  assert.deepEqual(r.muestras.map((m) => m.valor), [5]);
  const t = await deXML(xml);
  assert.deepEqual(t.muestras.map((m) => [m.categoria, m.valor]), [['pasos', 5], ['pasos', 6], ['distancia', 1500]]);
  assert.deepEqual(t.resumen.pasos, { muestras: 2, dias: 2, desde: '2026-01-10', hasta: '2026-01-15' });
});

test('muestras repetidas dentro del archivo cuentan una vez', async () => {
  const r = S.registro({ inicio: DIA, valor: 5 });
  assert.equal((await deXML(S.documento(r + r))).muestras.length, 1);
});

test('exportar de nuevo en otra zona horaria da la misma huella', async () => {
  const en = async (zona) => (await deXML(S.documento(S.registro({ inicio: DIA, valor: 5, zona }), { zona }))).muestras[0].huella;
  assert.equal(await en(-180), await en(120));
});

/* ---------- Suma por día ---------- */

const agregar = async (cuerpo, exportado) => {
  const r = await deXML(S.documento(cuerpo, exportado ? { exportado } : {}));
  return X.agregarPorDia(r.muestras, [r.exportado]);
};

test('iPhone y Watch no se suman: por día queda la fuente con más pasos', async () => {
  const a = await agregar(S.registro({ inicio: DIA, valor: 1000 }) + S.registro({ inicio: DIA + 36e5, valor: 500 })
    + S.registro({ inicio: DIA, valor: 1400, fuente: 'Reloj sintético' }));
  assert.deepEqual(a.pasos, [{ fecha: '2026-01-10', pasos: 1500, parcial: false, fuente: 'iPhone sintético', fuentes: 2 }]);
});

test('el día en que se exportó el archivo queda parcial', async () => {
  assert.equal((await agregar(S.registro({ inicio: DIA, valor: 9 }), DIA + 36e5)).pasos[0].parcial, true);
});

test('sueño: une tramos superpuestos, no cuenta «en cama» y va al día en que despiertas', async () => {
  const s = (h1, h2, valor, fuente) => S.registro({ tipo: 'HKCategoryTypeIdentifierSleepAnalysis', unidad: '', fuente, valor: 'HKCategoryValueSleepAnalysis' + valor,
    inicio: Date.UTC(2026, 0, 10, 3) + h1 * 36e5, fin: Date.UTC(2026, 0, 10, 3) + h2 * 36e5 }); // 0 = medianoche local
  const a = await agregar(s(-2, 8, 'InBed') + s(-1, 2, 'AsleepCore') + s(2, 6, 'AsleepDeep') + s(0, 5, 'AsleepUnspecified', 'Otra app') + s(3, 4, 'Awake'));
  assert.deepEqual([...a.sueno], [['2026-01-10', 7]]);
});

test('menstruación: guarda el nivel, incluido ninguno', async () => {
  const m = (n, v) => S.registro({ tipo: 'HKCategoryTypeIdentifierMenstrualFlow', unidad: '', inicio: DIA + n * 864e5, valor: 'HKCategoryValueMenstrualFlow' + v });
  const a = await agregar(m(0, 'Light') + m(0, 'Heavy') + m(1, 'None'));
  assert.deepEqual([...a.menstruacion], [['2026-01-10', 'Abundante'], ['2026-01-11', 'Ninguno']]);
});

/* ---------- ZIP ---------- */

const XML = S.documento(S.registro({ inicio: DIA, valor: 100 }).repeat(50));

test('ZIP truncado, corrupto o que no es ZIP: error claro', async () => {
  const bueno = S.exportacion(XML);
  await assert.rejects(analizar(bueno.subarray(0, bueno.length >> 1)), /ZIP/);
  await assert.rejects(analizar(Buffer.from('hola')), /ZIP/);
  await assert.rejects(analizar(Buffer.alloc(0)), /ZIP/);
  const roto = Buffer.from(bueno);
  const inicio = roto.indexOf('apple_health_export/exportar.xml') + 32;
  roto.fill(0xff, inicio + 20, inicio + 60);
  await assert.rejects(analizar(roto), /dañado/);
  await assert.rejects(analizar(S.zip([{ nombre: 'export.xml', datos: XML, crc: 1 }])), /dañado/);
});

test('rechaza rutas inseguras aunque el XML sea bueno', async () => {
  for (const nombre of ['../afuera.xml', '/etc/x', 'a/../../b', 'a\\b', 'C:/x', 'a/' + 'b/'.repeat(20) + 'c']) {
    await assert.rejects(analizar(S.zip([{ nombre: 'export.xml', datos: XML }, { nombre, datos: '' }])), /ruta/, nombre);
  }
});

test('limita entradas y bytes descomprimidos', async () => {
  const z = S.zip([{ nombre: 'export.xml', datos: XML }, { nombre: 'a', datos: '' }, { nombre: 'b', datos: '' }]);
  await assert.rejects(analizar(z, TODO, { entradas: 2 }), /demasiados archivos/);
  await assert.rejects(analizar(z, TODO, { bytes: 1000 }), /demasiado grande/);
  // Bomba: declara poco y descomprime mucho.
  await assert.rejects(analizar(S.zip([{ nombre: 'export.xml', datos: XML, tamano: 500 }])), /dañado/);
});

test('rechaza cifrado, métodos raros y dos exportaciones en un mismo ZIP', async () => {
  await assert.rejects(analizar(S.zip([{ nombre: 'export.xml', datos: XML, bandera: 1 }])), /contraseña/);
  await assert.rejects(analizar(S.zip([{ nombre: 'export.xml', datos: XML, metodo: 9 }])), /ZIP/);
  await assert.rejects(analizar(S.zip([{ nombre: 'export.xml', datos: XML }, { nombre: 'exportar.xml', datos: XML }])), /más de una/);
  assert.equal((await analizar(S.zip([{ nombre: 'export.xml', datos: XML, metodo: 0 }]))).muestras.length, 1);
});

test('caso de referencia: ~69 MB de XML se leen por partes, sin guardar el XML', { timeout: 120000 }, async () => {
  let { xml, pasos } = S.exportacionGrande();
  const bytes = Buffer.byteLength(xml);
  const z = blob(S.exportacion(xml));
  xml = null;
  assert.ok(bytes > 68e6);
  let mayor = 0, avances = 0;
  const r = await X.analizar(z, TODO, { alAvanzar: (p) => { avances++; assert.ok(p >= mayor && p <= 1); mayor = p; } });
  assert.equal(r.muestras.length, pasos);
  assert.equal(mayor, 1);
  assert.ok(avances > 10);
  // El lector nunca retuvo más que un trozo y una etiqueta a medias.
  assert.ok(r.mayorBuffer < 1e6, 'buffer ' + r.mayorBuffer);
  console.log(`# XML ${(bytes / 1e6).toFixed(1)} MB, ZIP ${(z.size / 1e6).toFixed(1)} MB, ${pasos} muestras de pasos, buffer máximo ${r.mayorBuffer} caracteres`);
});
