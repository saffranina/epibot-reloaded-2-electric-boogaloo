/* Guarda los pasos leídos de Apple Salud y las caminatas anotadas a mano.
   Usa claves propias (foco.actividad.v1. y foco.movimiento.v1.): los registros de Mi salud
   (foco.salud.v1. y v2.) nunca se tocan desde acá, y las versiones anteriores de Foco,
   que no conocen estas claves, siguen funcionando. */
(function (root, crear) {
  const enNode = typeof module !== 'undefined' && module.exports;
  const api = crear(enNode ? require('./calculos.js') : root.FocoCalculos);
  if (enNode) module.exports = api;
  else root.FocoRegistros = api;
})(typeof self !== 'undefined' ? self : this, (calculos) => {
  'use strict';

  const PASOS = 'foco.actividad.v1.pasos.';
  const CAMINATA = 'foco.movimiento.v1.caminata.';
  const ORIGENES = ['apple-salud', 'simulado'];
  const MOMENTOS = ['durante', 'despues', 'diaSiguiente'];

  const esFecha = (f) => {
    if (typeof f !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(f)) return false;
    const t = Date.parse(f + 'T00:00:00Z');
    return Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === f;
  };
  const claves = (almacen, prefijo) => {
    const r = [];
    for (let i = 0; i < almacen.length; i++) {
      const k = almacen.key(i);
      if (k?.startsWith(prefijo)) r.push(k);
    }
    return r;
  };

  // Escribe todo o nada: si algo falla (por ejemplo, falta espacio), deja lo que había.
  function escribirTodo(almacen, pares) {
    const previos = [];
    try {
      for (const [k, v] of pares) {
        previos.push([k, almacen.getItem(k)]);
        almacen.setItem(k, v);
      }
    } catch (error) {
      for (const [k, v] of previos.reverse()) {
        if (v === null) almacen.removeItem(k);
        else almacen.setItem(k, v);
      }
      throw error;
    }
  }

  /* ---------- Pasos de Apple Salud ---------- */

  function guardarLectura(almacen, lectura) {
    if (!ORIGENES.includes(lectura?.origen) || !Array.isArray(lectura.dias) || !Number.isFinite(Date.parse(lectura.leido))) throw new Error('Lectura no válida');
    for (const d of lectura.dias) {
      if (!esFecha(d?.fecha) || !(d.pasos === null || (Number.isInteger(d.pasos) && d.pasos >= 0))) throw new Error('Lectura no válida');
    }
    // Un día sin muestras no se guarda: ni como cero ni borrando una lectura anterior.
    const conDatos = lectura.dias.filter((d) => d.pasos !== null);
    escribirTodo(almacen, conDatos.map((d) => [PASOS + lectura.origen + '.' + d.fecha, JSON.stringify({
      fecha: d.fecha, pasos: d.pasos, parcial: !!d.parcial, origen: lectura.origen, zona: lectura.zona || '', actualizado: lectura.leido,
    })]));
    return { conDatos: conDatos.length, sinDatos: lectura.dias.length - conDatos.length };
  }

  function leerJSON(almacen, clave) {
    try { return JSON.parse(almacen.getItem(clave)); } catch { return null; }
  }

  const leerPasos = (almacen) => claves(almacen, PASOS).map((k) => leerJSON(almacen, k))
    .filter((d) => d && esFecha(d.fecha) && Number.isInteger(d.pasos)).sort((a, b) => a.fecha.localeCompare(b.fecha));

  function eliminarPasosImportados(almacen) {
    const lista = claves(almacen, PASOS);
    lista.forEach((k) => almacen.removeItem(k));
    return lista.length;
  }

  // Un solo número por día. Si hay varias fuentes, se elige una y las demás se muestran aparte.
  function combinarPasos(fechas, hoy, { apple = [], archivo = [], manual = [] }) {
    const fuentes = [['apple-salud', apple], ['archivo', archivo], ['manual', manual]]
      .map(([origen, lista]) => [origen, new Map(lista.map((d) => [d.fecha, d]))]);
    return fechas.map((fecha) => {
      const hay = fuentes.filter(([, m]) => m.has(fecha)).map(([origen, m]) => {
        const d = m.get(fecha);
        return { origen: d.origen || origen, pasos: d.pasos, parcial: !!d.parcial, actualizado: d.actualizado || null };
      });
      const [elegida, ...otros] = hay;
      return { fecha, pasos: elegida ? elegida.pasos : null, origen: elegida?.origen ?? null,
        parcial: fecha === hoy || !!elegida?.parcial, actualizado: elegida?.actualizado ?? null, otros };
    });
  }

  /* ---------- Caminatas ---------- */

  // En cada momento: null = sin registrar · [] = sin dolor · [{ zona, valor }] = dolor por zona.
  function validarCaminata(c) {
    const falla = (texto) => { throw new Error(texto); };
    const opcional = (v, ok) => v === null || (Number.isFinite(v) && ok(v));
    if (!esFecha(c?.fecha)) falla('Elige una fecha.');
    if (!(Number.isFinite(c.minutos) && c.minutos > 0 && c.minutos <= 1440)) falla('Anota cuántos minutos caminaste.');
    if (!opcional(c.metros, (v) => v > 0)) falla('La distancia debe ser mayor que cero, o quedar vacía.');
    if (!opcional(c.descansos, (v) => Number.isInteger(v) && v >= 0)) falla('Los descansos van en números enteros, o vacío.');
    for (const m of MOMENTOS) {
      const lista = c.dolor?.[m];
      if (lista === null) continue;
      if (!Array.isArray(lista)) falla('Falta el dolor de la caminata.');
      const vistas = new Set();
      for (const z of lista) {
        const zona = typeof z?.zona === 'string' ? z.zona.trim().toLocaleLowerCase('es') : '';
        if (!zona) falla('Escribe la zona del dolor.');
        if (vistas.has(zona)) falla('Hay una zona repetida.');
        if (!(Number.isInteger(z.valor) && z.valor >= 0 && z.valor <= 10)) falla('El dolor va de 0 a 10.');
        vistas.add(zona);
      }
    }
  }

  function guardarCaminata(almacen, c, id = crypto.randomUUID()) {
    validarCaminata(c);
    const texto = (v) => String(v || '').trim();
    const previa = leerJSON(almacen, CAMINATA + id);
    almacen.setItem(CAMINATA + id, JSON.stringify({
      fecha: c.fecha, hora: texto(c.hora), minutos: c.minutos, metros: c.metros, terreno: texto(c.terreno),
      descansos: c.descansos, motivo: texto(c.motivo), nota: texto(c.nota),
      dolor: Object.fromEntries(MOMENTOS.map((m) => [m, c.dolor[m]?.map((z) => ({ zona: z.zona.trim(), valor: z.valor })) ?? null])),
      creado: previa?.creado ?? Date.now(),
    }));
    return id;
  }

  const leerCaminatas = (almacen) => claves(almacen, CAMINATA).map((k) => {
    const c = leerJSON(almacen, k);
    try { validarCaminata(c); } catch { return null; }
    return { ...c, id: k.slice(CAMINATA.length) };
  }).filter(Boolean).sort((a, b) => b.fecha.localeCompare(a.fecha) || (b.hora || '').localeCompare(a.hora || '') || b.creado - a.creado);

  const borrarCaminata = (almacen, id) => almacen.removeItem(CAMINATA + id);

  // Reúne el dolor anotado en el diario («Movilidad y dolor») y en las caminatas.
  function eventosDolor(entradas, caminatas) {
    const eventos = [];
    for (const e of entradas) {
      const v = e.kind === 'movilidad' ? calculos.medida(e, 'Dolor') : undefined;
      if (v === undefined || v === '' || !Number.isFinite(Number(v))) continue;
      eventos.push({ fecha: e.date, zona: e.measures['Zona del dolor'] || '', valor: Number(v) });
    }
    for (const c of caminatas) {
      for (const m of MOMENTOS) {
        const lista = c.dolor[m];
        if (!lista) continue;
        const fecha = m === 'diaSiguiente' ? calculos.sumarDias(c.fecha, 1) : c.fecha;
        for (const z of lista.length ? lista : [{ zona: '', valor: 0 }]) eventos.push({ fecha, zona: z.zona, valor: z.valor });
      }
    }
    return eventos;
  }

  // Caminatas de la última semana cuyo «día siguiente» ya llegó y sigue sin registrar.
  const pendientesDiaSiguiente = (caminatas, hoy) => caminatas.filter((c) => {
    const pasaron = calculos.diferenciaDias(c.fecha, hoy);
    return c.dolor.diaSiguiente === null && pasaron >= 1 && pasaron <= 7;
  });

  return { esFecha, escribirTodo, guardarLectura, leerPasos, eliminarPasosImportados, combinarPasos,
    validarCaminata, guardarCaminata, leerCaminatas, borrarCaminata, eventosDolor, pendientesDiaSiguiente };
});
