/* Recorridos en Chromium con datos sintéticos. Usa Playwright instalado en el sistema.
   FOCO_WEB permite probar otra carpeta (por ejemplo, la copia preparada para iPhone).
   FOCO_CAPTURAS guarda capturas en esa carpeta. */
const { test, before, after, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require('playwright');
const S = require('../sintetico.js');

const WEB = path.resolve(process.env.FOCO_WEB || path.join(__dirname, '../../pomodoro'));
const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
let servidor, base, navegador, contexto, pagina, errores, externas;

before(async () => {
  servidor = http.createServer((q, r) => {
    const ruta = path.join(WEB, decodeURIComponent(new URL(q.url, 'http://x').pathname).replace(/\/$/, '/index.html'));
    if (!ruta.startsWith(WEB) || !fs.existsSync(ruta)) { r.writeHead(404).end(); return; }
    r.writeHead(200, { 'Content-Type': TIPOS[path.extname(ruta)] || 'application/octet-stream' }).end(fs.readFileSync(ruta));
  });
  await new Promise((ok) => servidor.listen(0, '127.0.0.1', ok));
  base = `http://127.0.0.1:${servidor.address().port}/`;
  navegador = await chromium.launch();
});
after(async () => { await navegador?.close(); servidor?.close(); });
beforeEach(async () => {
  contexto = await navegador.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, timezoneId: 'America/Montevideo', locale: 'es-UY', serviceWorkers: 'block' });
  // Martes 20 de enero de 2026, 15:00 en Montevideo.
  await contexto.clock.setFixedTime(new Date('2026-01-20T18:00:00Z'));
  pagina = await contexto.newPage();
  errores = []; externas = [];
  pagina.on('pageerror', (e) => errores.push(e.message));
  pagina.on('console', (m) => { if (m.type() === 'error') errores.push(m.text()); });
  pagina.on('request', (r) => { if (!r.url().startsWith(base) && !/^(data|blob):/.test(r.url())) externas.push(r.url()); });
  pagina.on('dialog', (d) => d.accept());
});
afterEach(async () => {
  await contexto.close();
  assert.deepEqual(errores, []);
  assert.deepEqual(externas, [], 'ninguna conexión hacia afuera');
});

const sembrar = (registros) => pagina.addInitScript((r) => {
  if (sessionStorage.sembrado) return;
  sessionStorage.sembrado = '1';
  for (const [k, v] of Object.entries(r)) localStorage.setItem(k, JSON.stringify(v));
}, registros);
const abrir = (consulta = '') => pagina.goto(base + consulta + '#caminar');
const texto = (s) => pagina.locator(s).innerText();
const datos = () => pagina.evaluate(() => Object.fromEntries(Object.entries(localStorage).filter(([k]) => k.startsWith('foco.salud.') || k.startsWith('foco.movimiento.'))));
const captura = async (nombre, opciones = {}) => { if (process.env.FOCO_CAPTURAS) await pagina.screenshot({ path: path.join(process.env.FOCO_CAPTURAS, nombre + '.png'), ...opciones }); };
const fila = (fecha) => pagina.locator('#caminarDias tr').filter({ has: pagina.locator('th', { hasText: fecha }) });

const E = (kind, date, extra) => ({ kind, date, value: null, note: '', site: '', time: '', created: 1, ...extra });
const DIARIO = {
  'foco.salud.v2.pasos.2026-01-18': E('pasos', '2026-01-18', { value: 5000 }),
  'foco.salud.v2.pasos.2026-01-15': E('pasos', '2026-01-15', { value: 1800 }),
  'foco.salud.v2.d1': E('movilidad', '2026-01-18', { measures: { 'Dolor (0–10)': '4', 'Zona del dolor': 'Rodillas' } }),
  'foco.salud.v2.d2': E('movilidad', '2026-01-18', { measures: { 'Dolor (0–10)': '2', 'Zona del dolor': 'Lumbar' } }),
  'foco.salud.v2.d3': E('movilidad', '2026-01-19', { measures: { 'Dolor (0–10)': '0' } }),
  'foco.salud.v1.w1': E('wegovy', '2026-01-16', { value: 0.5 }),
  'foco.salud.v2.a1': E('apetito', '2026-01-17', { measures: { 'Hambre física (0–10)': '3', 'Pensamientos sobre comida (food noise) (0–10)': '0' } }),
  'foco.salud.v2.g1': E('digestivo', '2026-01-17', { measures: { 'Escala de Bristol (1–7)': '4', 'Urgencia (0–10)': '1', 'Cólicos (0–10)': '2' } }),
};

test('sin Apple Salud, Foco funciona y muestra lo manual', async () => {
  await sembrar(DIARIO);
  await abrir();
  assert.match(await texto('#caminarHoy'), /todavía no hay pasos/);
  assert.match(await fila('18 ene').innerText(), /5\.000[\s\S]*A mano[\s\S]*Rodillas 4 · Lumbar 2/);
  assert.match(await fila('19 ene').innerText(), /Sin datos[\s\S]*Sin dolor/);
  assert.match(await fila('17 ene').innerText(), /Sin datos[\s\S]*Sin registrar/);
  await pagina.click('#caminarIntegraciones');
  assert.match(await texto('#saludEstado'), /solo se puede leer desde la app/);
  assert.ok(await pagina.isDisabled('#saludConectar'));
});

test('se llega desde Ajustes; conectar, actualizar y eliminar con el proveedor simulado', async () => {
  await sembrar(DIARIO);
  await pagina.goto(base + '?simulado=1#foco');
  const antes = await datos();
  await pagina.click('#settingsBtn');
  await pagina.click('#integracionesBtn');
  assert.match(await texto('#saludEstado'), /Sin conectar/);
  assert.equal(await pagina.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('foco.actividad.')).length), 0, 'no lee antes de tocar Conectar');
  await pagina.click('#saludConectar');
  await pagina.waitForFunction(() => /Pasos actualizados/.test(document.querySelector('#saludEstado').textContent));
  await captura('integraciones');
  await pagina.locator('#integracionesDialog').getByLabel('Cerrar').click();
  await pagina.goto(base + '?simulado=1#caminar');
  assert.match(await texto('#caminarHoy'), /5\.200 pasos hoy, hasta ahora/);
  assert.match(await fila('20 ene').innerText(), /Hoy · parcial/);
  assert.match(await fila('18 ene').innerText(), /3\.500[\s\S]*Datos simulados[\s\S]*También a mano: 5\.000/);
  assert.match(await fila('17 ene').innerText(), /Sin datos/);
  assert.match(await fila('19 ene').innerText(), /\t0\n/);
  await pagina.locator('#caminarCard').scrollIntoViewIfNeeded();
  await captura('panel');
  await pagina.click('#caminarIntegraciones');
  await pagina.click('#importadosEliminar');
  await pagina.waitForFunction(() => /eliminados/.test(document.querySelector('#saludEstado').textContent));
  assert.deepEqual(await datos(), antes);
});

test('sin muestras y error se explican sin inventar permisos ni borrar lo anterior', async () => {
  for (const [escenario, espera] of [['vacio', /no indica cuál/], ['error', /No se pudo leer/]]) {
    await pagina.goto(base + '?simulado=' + escenario + '#caminar');
    await pagina.click('#caminarIntegraciones');
    await pagina.click('#saludConectar');
    await pagina.waitForFunction((r) => new RegExp(r).test(document.querySelector('#saludEstado').textContent), espera.source);
    assert.match(await texto('#caminarHoy'), /todavía no hay pasos/);
  }
});

test('caminata: guardar, dolor en el panel y recordar el día siguiente', async () => {
  await abrir();
  await pagina.click('#caminataNueva');
  await pagina.click('#caminataForm button[type=submit]');
  assert.match(await texto('#caminataError'), /minutos/);
  await pagina.fill('#caminataMinutos', '22,5');
  await pagina.fill('#caminataFecha', '2026-01-19');
  await pagina.fill('#caminataMetros', '1200');
  await pagina.selectOption('#caminataMotivo', 'Dolor');
  const durante = pagina.locator('[data-momento=durante]');
  await durante.locator('select').selectOption('si');
  await durante.getByLabel('Zona del dolor').fill('Rodillas');
  await durante.getByLabel('Dolor de 0 a 10').fill('11');
  await pagina.click('#caminataForm button[type=submit]');
  assert.match(await texto('#caminataError'), /0 a 10/);
  await durante.getByLabel('Dolor de 0 a 10').fill('5');
  await pagina.locator('[data-momento=despues] select').selectOption('no');
  await captura('caminata', { fullPage: false });
  await pagina.click('#caminataForm button[type=submit]');
  assert.match(await fila('19 ene').innerText(), /Rodillas 5/);
  assert.match(await texto('#caminarPendientes'), /día siguiente/);
  await pagina.locator('#caminarPendientes button').click();
  await pagina.locator('[data-momento=diaSiguiente] select').selectOption('no');
  await pagina.click('#caminataForm button[type=submit]');
  assert.equal(await texto('#caminarPendientes'), '');
  assert.match(await fila('20 ene').innerText(), /Sin dolor/);
  await pagina.click('#caminatasCaja summary');
  assert.match(await texto('#caminatasLista'), /22,5 min · 1\.200 m[\s\S]*Durante: Rodillas 5[\s\S]*Después: sin dolor/);
  await pagina.reload();
  await pagina.click('#caminatasCaja summary');
  assert.match(await texto('#caminatasLista'), /22,5 min/);
});

test('comparación y vista de dosis', async () => {
  const serie = [2000, 3000, null, 4000, 0, 5000, 10000];
  const registros = { ...DIARIO };
  delete registros['foco.salud.v2.pasos.2026-01-18']; delete registros['foco.salud.v2.pasos.2026-01-15'];
  serie.forEach((v, i) => { if (v !== null) registros['foco.salud.v2.pasos.2026-01-' + (13 + i)] = E('pasos', '2026-01-' + (13 + i), { value: v }); });
  await sembrar(registros);
  await abrir();
  await pagina.click('#compararCaja summary');
  const tabla = await texto('#compararFilas');
  assert.match(tabla, /media\)\s+—\s+4\.000/);
  assert.match(tabla, /Mediana\s+—\s+3\.500/);
  assert.match(tabla, /más alto\s+—\s+2\.800/);
  assert.match(tabla, /0 de 7\s+6 de 7/);
  assert.match(tabla, /4\.000 \(6 días\)/);
  await pagina.goto(base + '#peso-medicacion');
  await pagina.click('#dosisCaja summary');
  assert.match(await texto('#dosisResumen'), /hace 4 días, 0,5 mg/);
  assert.match(await pagina.locator('#dosisFilas tr', { hasText: '17 ene' }).innerText(), /17 ene\.?\s+1\s+—\s+3\s+0\s+1\s+4\s+2\s+—\s+—/);
  assert.equal(await pagina.evaluate(() => document.documentElement.scrollWidth), 390, 'la página no se desborda a lo ancho');
  assert.ok(await pagina.evaluate(() => document.querySelector('#compararCaja').getBoundingClientRect().right) <= 390);
  assert.ok(await pagina.evaluate(() => document.querySelector('.comparar-tabla').getBoundingClientRect().right) <= 390);
  await pagina.goto(base + '#caminar');
  await pagina.locator('#compararCaja').evaluate((e) => e.scrollIntoView());
  await captura('comparar-y-dosis');
});

/* ---------- Importador ---------- */

const T = Date.UTC(2026, 0, 15, 15);
const pasos = (i, valor, extra = {}) => S.registro({ inicio: T + i * 864e5, valor, ...extra });
const comoArchivo = (buffer) => ({ name: 'exportar.zip', mimeType: 'application/zip', buffer });
async function revisar(buffer) {
  if (!(await pagina.locator('#integracionesDialog').isVisible())) await pagina.click('#caminarIntegraciones');
  await pagina.setInputFiles('#importarArchivo', buffer.length > 3e7 ? undefined : comoArchivo(buffer));
  await pagina.click('#importarAnalizar');
}
const hasta = (r) => pagina.waitForFunction((x) => new RegExp(x).test(document.querySelector('#importarEstado').textContent), r.source, { timeout: 60000 });
const importar = async (buffer) => {
  await revisar(buffer);
  await pagina.waitForSelector('#importarResumen:visible');
  const resumen = await texto('#importarLista');
  await pagina.click('#importarConfirmar');
  await hasta(/Importación lista/);
  return resumen;
};
const contar = () => pagina.evaluate(async () => {
  const { muestras, lotes } = await window.FocoImportado.leerDesde('2000-01-01');
  return [muestras.length, lotes.length];
});

test('importa, no duplica lo repetido o solapado, y cada lote se deshace', async () => {
  await sembrar(DIARIO);
  await abrir();
  const manual = await datos();
  const a = S.exportacion(S.documento(pasos(0, 1000) + pasos(1, 2000)));
  const b = S.exportacion(S.documento(pasos(1, 2000, { zona: 120 }) + pasos(3, 3000), { zona: 120 }));
  assert.match(await importar(a), /Pasos: 2 muestras en 2 días/);
  assert.deepEqual(await contar(), [2, 1]);
  assert.match(await fila('16 ene').innerText(), /2\.000[\s\S]*Archivo de Salud/);
  await revisar(a);
  await hasta(/ya estaba importado/);
  assert.match(await importar(b), /1 ya estaban/);
  assert.deepEqual(await contar(), [3, 2]);
  assert.match(await fila('18 ene').innerText(), /3\.000[\s\S]*También a mano: 5\.000/);
  await captura('importador');
  // Deshacer el primero conserva la muestra que también trajo el segundo.
  await pagina.locator('#lotesLista li').last().getByText('Deshacer').click();
  await hasta(/deshecha/);
  assert.deepEqual(await contar(), [2, 1]);
  await pagina.locator('#lotesLista').getByText('Deshacer').click();
  await pagina.waitForFunction(() => !document.querySelector('#lotesLista').children.length);
  assert.deepEqual(await contar(), [0, 0]);
  assert.deepEqual(await datos(), manual);
});

test('ZIP corrupto o truncado: mensaje y nada guardado', async () => {
  await abrir();
  const bueno = S.exportacion(S.documento(Array.from({ length: 200 }, (_, i) => pasos(-i, 10 + i)).join('')));
  const roto = Buffer.from(bueno);
  roto.fill(0xff, 900, 980);
  for (const [z, r] of [[bueno.subarray(0, 700), /ZIP/], [roto, /dañad|ZIP/], [Buffer.from('nada'), /ZIP/]]) {
    await revisar(z);
    await hasta(r);
    assert.deepEqual(await contar(), [0, 0]);
  }
});

test('cancelar en el resumen o en plena escritura no deja nada a medias', async () => {
  await abrir();
  const z = S.exportacion(S.documento(Array.from({ length: 60000 }, (_, i) => S.registro({ inicio: T - i * 120000, valor: 1 + (i % 50) })).join('')));
  await revisar(z);
  await pagina.waitForSelector('#importarResumen:visible');
  await pagina.click('#importarDescartar');
  assert.deepEqual(await contar(), [0, 0]);
  await revisar(z);
  await pagina.waitForSelector('#importarResumen:visible');
  await pagina.evaluate(() => {
    const barra = document.querySelector('#importarBarra');
    new MutationObserver(() => { if (barra.value > 0) document.querySelector('#importarCancelar').click(); }).observe(barra, { attributes: true });
    document.querySelector('#importarConfirmar').click();
  });
  await hasta(/cancelada/);
  assert.deepEqual(await contar(), [0, 0]);
});

test('archivo grande (~69 MB de XML): cancelar mientras lee, y después importar', { timeout: 180000 }, async () => {
  await abrir();
  const { xml, pasos: total } = S.exportacionGrande();
  const z = S.exportacion(xml);
  await pagina.click('#caminarIntegraciones');
  await pagina.fill('#importarDesde', '2020-01-01');
  await revisar(z);
  await pagina.waitForFunction(() => document.querySelector('#importarBarra').value >= 5);
  await pagina.click('#importarCancelar');
  assert.match(await texto('#importarEstado'), /cancelada/);
  assert.deepEqual(await contar(), [0, 0]);
  const t = Date.now();
  await importar(z);
  assert.deepEqual(await contar(), [total, 1]);
  console.log(`# ${total} muestras leídas y guardadas en ${((Date.now() - t) / 1000).toFixed(1)} s`);
});

test('respaldo: guardar, restaurar en otro dispositivo y no pisar cambios', async () => {
  await sembrar(DIARIO);
  await abrir();
  const original = await datos();
  await pagina.click('#caminarIntegraciones');
  const [descarga] = await Promise.all([pagina.waitForEvent('download'), pagina.click('#respaldoCrear')]);
  const buffer = fs.readFileSync(await descarga.path());
  assert.equal(JSON.parse(buffer).version, 1);
  await pagina.evaluate(() => { localStorage.clear(); localStorage.setItem('foco.salud.v2.pasos.2026-01-18', '{"kind":"pasos","date":"2026-01-18","value":1,"note":"","created":9}'); });
  await pagina.setInputFiles('#respaldoArchivo', { name: 'r.json', mimeType: 'application/json', buffer });
  await pagina.waitForFunction(() => /Se agregaron 7/.test(document.querySelector('#respaldoEstado').textContent));
  const final = await datos();
  assert.equal(JSON.parse(final['foco.salud.v2.pasos.2026-01-18']).value, 1);
  delete final['foco.salud.v2.pasos.2026-01-18'];
  delete original['foco.salud.v2.pasos.2026-01-18'];
  assert.deepEqual(final, original);
  assert.match(await fila('18 ene').innerText(), /Rodillas 4/);
});
