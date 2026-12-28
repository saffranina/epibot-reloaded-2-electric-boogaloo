/* Respaldo en JSON con versión. Lleva los registros de Mi salud y las caminatas de un
   dispositivo a otro (por ejemplo, de la app web a la app del iPhone).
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

  function crear(almacen, ahora) {
    const lista = [];
    let omitidos = 0;
    for (let i = 0; i < almacen.length; i++) {
      const clave = almacen.key(i);
      if (!SALUD.test(clave) && !CAMINATA.test(clave)) continue;
      let valor = null;
      try { valor = JSON.parse(almacen.getItem(clave)); } catch { /* dañado: se cuenta abajo */ }
      if (registroValido(clave, valor)) lista.push({ clave, valor });
      else omitidos++;
    }
    lista.sort((a, b) => (a.clave < b.clave ? -1 : 1));
    return { formato: FORMATO, version: VERSION, creado: ahora, omitidos, registros: lista };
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
    const plan = { nuevos: [], iguales: 0, distintos: 0 };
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
    registros.escribirTodo(almacen, faltan);
    return faltan.length;
  }

  return { TIPOS, crear, leer, planificar, restaurar };
});
