/* Respaldo en JSON con versión. Lleva todo de un dispositivo a otro (por ejemplo, de la app web a la
   del iPhone): Mi salud, caminatas, pomodoros, tareas, notas, ajustes y precios. Formato en docs/ios/exportar-web.md.
   Restaurar solo agrega lo que falta: nunca cambia un registro que ya existe. */
(function (root, crear) {
  const enNode = typeof module !== 'undefined' && module.exports;
  const api = crear(enNode ? require('./registros.js') : root.FocoRegistros);
  if (enNode) module.exports = api;
  else root.FocoRespaldo = api;
})(typeof self !== 'undefined' ? self : this, (registros) => {
  'use strict';

  const FORMATO = 'foco-salud', VERSION = 1;
  const SALUD = /^foco\.salud\.v[12]\.[\w.-]{1,100}$/;
  const CAMINATA = /^foco\.movimiento\.v1\.caminata\.[\w-]{1,100}$/;
  // Los mismos tipos que conoce salud.js (una prueba avisa si dejan de coincidir).
  const TIPOS = ['comida', 'agua', 'cafe', 'pasos', 'sueno', 'presion', 'peso', 'altura', 'wegovy', 'bienestar', 'diario', 'completo',
    'apetito', 'digestivo', 'movilidad', 'cognicion', 'ciclo', 'laboratorio', 'evento', 'compra', 'medicacion', 'meta'];
  const CON_VALOR = ['agua', 'cafe', 'pasos', 'sueno', 'presion', 'peso', 'altura', 'wegovy'];

  const texto = (v) => v === undefined || typeof v === 'string';
  const numero = (v) => typeof v === 'number' && Number.isFinite(v);
  function registroValido(clave, v) {
    if (!v || typeof v !== 'object' || Array.isArray(v)) return false;
    if (CAMINATA.test(clave)) {
      try { registros.validarCaminata(v); return true; } catch { return false; }
    }
    return SALUD.test(clave) && TIPOS.includes(v.kind) && registros.esFecha(v.date) && numero(v.created)
      && (v.value === undefined || v.value === null || numero(v.value)) && (!CON_VALOR.includes(v.kind) || numero(v.value))
      && ['note', 'site', 'time', 'meal', 'drug', 'action', 'frequency'].every((k) => texto(v[k]))
      && (v.kind !== 'presion' || numero(v.diastolic)) && (v.kind !== 'medicacion' || !!v.drug)
      && (v.ingredients === undefined || Array.isArray(v.ingredients))
      && (v.measures === undefined || (v.measures && typeof v.measures === 'object' && Object.values(v.measures).every((x) => typeof x === 'string')));
  }

  /* ---------- Pomodoros, tareas, notas, ajustes y precios ---------- */

  // Lo propio de cada dispositivo (deviceId, pushOn, state) no va.
  const FOCO = ['history', 'tasks', 'currentTask', 'notes', 'settings', 'foco.precios.v1'];
  const PRECIOS = 'foco.precios.v1';
  const objeto = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
  const cuenta = (v) => Number.isInteger(v) && v >= 0;
  const conId = (v) => objeto(v) && typeof v.id === 'string' && !!v.id;
  const pomodoro = (p) => objeto(p) && p.mode === 'focus' && numero(p.minutes) && p.minutes > 0 && texto(p.task) && texto(p.taskId) && texto(p.time);
  const tarea = (t) => conId(t) && typeof t.title === 'string' && cuenta(t.est) && cuenta(t.done) && typeof t.completed === 'boolean';
  const nota = (n) => conId(n) && typeof n.text === 'string' && texto(n.time);
  const precios = (v) => objeto(v) && objeto(v.Wegovy) && objeto(v.Mounjaro);
  const AJUSTES = { focus: [1, 120], short: [1, 60], long: [1, 60], every: [2, 10] };
  const ajustes = (v) => (objeto(v) ? Object.fromEntries(Object.entries(v).filter(([k, x]) => (Object.hasOwn(AJUSTES, k)
    ? Number.isInteger(x) && x >= AJUSTES[k][0] && x <= AJUSTES[k][1]
    : k === 'buddy' ? ['ambos', 'rubio', 'rojo'].includes(x) : ['autoStart', 'sound', 'loud', 'keepAwake'].includes(k) && typeof x === 'boolean'))) : {});

  const leerClave = (almacen, clave) => { try { return JSON.parse(almacen.getItem(clave)); } catch { return null; } };

  // Junta sin pisar: agrega lo que falta y deja lo del dispositivo como está.
  function planificarFoco(almacen, foco) {
    const r = { pares: [], pomodoros: 0, tareas: 0, notas: 0, ajustes: false, precios: false, invalidos: 0 };
    if (!objeto(foco)) return r;
    const validos = (lista, ok) => { const v = Array.isArray(lista) ? lista.filter(ok) : []; r.invalidos += (Array.isArray(lista) ? lista.length : 0) - v.length; return v; };
    const poner = (clave, valor) => r.pares.push([clave, JSON.stringify(valor)]);

    if (objeto(foco.history)) {
      const local = leerClave(almacen, 'history'), junto = objeto(local) ? { ...local } : {};
      for (const [dia, lista] of Object.entries(foco.history)) {
        if (!registros.esFecha(dia)) { r.invalidos++; continue; }
        // Dos pomodoros iguales en el mismo minuto cuentan como dos, pero restaurar otra vez no los repite.
        const quedan = (Array.isArray(junto[dia]) ? junto[dia] : []).map(canonico);
        const faltan = validos(lista, pomodoro).filter((p) => { const i = quedan.indexOf(canonico(p)); if (i < 0) return true; quedan.splice(i, 1); return false; });
        if (!faltan.length) continue;
        junto[dia] = [...(Array.isArray(junto[dia]) ? junto[dia] : []), ...faltan].sort((a, b) => (a.time || '').localeCompare(b.time || ''));
        r.pomodoros += faltan.length;
      }
      if (r.pomodoros) poner('history', junto);
    }
    for (const [clave, ok, que] of [['tasks', tarea, 'tareas'], ['notes', nota, 'notas']]) {
      const local = leerClave(almacen, clave), lista = Array.isArray(local) ? local : [], ids = new Set(lista.map((x) => x?.id));
      const faltan = validos(foco[clave], ok).filter((x) => !ids.has(x.id) && ids.add(x.id));
      if (faltan.length) { poner(clave, [...lista, ...faltan]); r[que] = faltan.length; }
      if (clave === 'tasks' && !leerClave(almacen, 'currentTask') && typeof foco.currentTask === 'string' && [...lista, ...faltan].some((t) => t.id === foco.currentTask && !t.completed)) poner('currentTask', foco.currentTask);
    }
    const mios = ajustes(foco.settings);
    if (almacen.getItem('settings') === null && Object.keys(mios).length) { poner('settings', mios); r.ajustes = true; }
    if (almacen.getItem(PRECIOS) === null && precios(foco[PRECIOS])) { poner(PRECIOS, foco[PRECIOS]); r.precios = true; }
    return r;
  }

  function crear(almacen, ahora) {
    const lista = [], foco = {}, danados = [];
    let omitidos = 0;
    for (let i = 0; i < almacen.length; i++) {
      const clave = almacen.key(i);
      if (FOCO.includes(clave)) {
        try { foco[clave] = JSON.parse(almacen.getItem(clave)); } catch { danados.push({ clave, texto: almacen.getItem(clave) }); }
        continue;
      }
      if (!SALUD.test(clave) && !CAMINATA.test(clave)) continue;
      let valor = null;
      try { valor = JSON.parse(almacen.getItem(clave)); } catch { /* dañado: se cuenta abajo */ }
      if (registroValido(clave, valor)) lista.push({ clave, valor });
      else { omitidos++; danados.push({ clave, texto: almacen.getItem(clave) }); }
    }
    lista.sort((a, b) => (a.clave < b.clave ? -1 : 1));
    return { formato: FORMATO, version: VERSION, creado: ahora, omitidos, registros: lista, foco, danados };
  }

  function leer(contenido) {
    let r;
    try { r = JSON.parse(contenido); } catch { r = null; }
    if (r?.formato !== FORMATO || !Number.isInteger(r.version)) throw new Error('Este archivo no es un respaldo de Foco.');
    if (r.version > VERSION) throw new Error('El respaldo se hizo con una versión más nueva de Foco. Actualiza la app.');
    if (!Array.isArray(r.registros) || !r.registros.every((x) => typeof x?.clave === 'string' && registroValido(x.clave, x.valor))) {
      throw new Error('El respaldo tiene registros dañados. No se cambió nada.');
    }
    return r;
  }

  const canonico = (v) => JSON.stringify(v, (_, x) => (x && typeof x === 'object' && !Array.isArray(x)
    ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x));

  function planificar(almacen, respaldo) {
    const plan = { nuevos: [], iguales: 0, distintos: 0, foco: planificarFoco(almacen, respaldo.foco), danados: Array.isArray(respaldo.danados) ? respaldo.danados.length : 0 };
    for (const { clave, valor } of respaldo.registros) {
      const actual = almacen.getItem(clave);
      if (actual === null) { plan.nuevos.push([clave, JSON.stringify(valor)]); continue; }
      let mismo = false;
      try { mismo = canonico(JSON.parse(actual)) === canonico(valor); } catch { /* el local está dañado: no se toca */ }
      plan[mismo ? 'iguales' : 'distintos']++;
    }
    return plan;
  }

  function restaurar(almacen, plan) {
    const faltan = plan.nuevos.filter(([clave]) => almacen.getItem(clave) === null);
    registros.escribirTodo(almacen, [...faltan, ...plan.foco.pares]);
    return faltan.length;
  }

  return { TIPOS, crear, leer, planificar, restaurar };
});
