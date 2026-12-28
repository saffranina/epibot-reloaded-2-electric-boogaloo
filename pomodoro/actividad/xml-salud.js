/* Lee la exportación de Apple Salud (ZIP) por partes: nunca tiene el XML entero en memoria.
   No resuelve entidades ni abre nada externo. Todo ocurre en el dispositivo. */
(function (root, crear) {
  const enNode = typeof module !== 'undefined' && module.exports;
  const api = crear(enNode ? require('./zip.js') : root.FocoZip);
  if (enNode) module.exports = api;
  else root.FocoXmlSalud = api;
})(typeof self !== 'undefined' ? self : this, (zip) => {
  'use strict';

  const ARCHIVO = /^(?:apple_health_export\/)?(?:export|exportar)\.xml$/;
  const LIMITES = { profundidad: 32, etiqueta: 1 << 20, muestras: 1500000 };
  const CATEGORIAS = {
    HKQuantityTypeIdentifierStepCount: 'pasos',
    HKQuantityTypeIdentifierDistanceWalkingRunning: 'distancia',
    HKCategoryTypeIdentifierSleepAnalysis: 'sueno',
    HKCategoryTypeIdentifierMenstrualFlow: 'menstruacion',
  };
  const METROS = { m: 1, km: 1000, mi: 1609.344, ft: 0.3048 };
  const FLUJO = { None: 'Ninguno', Light: 'Leve', Medium: 'Moderado', Heavy: 'Abundante', Unspecified: 'Sin especificar' };
  const NIVELES = ['Ninguno', 'Sin especificar', 'Leve', 'Moderado', 'Abundante'];

  const danado = () => new Error('El archivo de Salud está dañado o incompleto. No se importó nada.');
  const ajeno = () => new Error('No parece una exportación de Apple Salud.');

  // Etiqueta completa: los valores entre comillas pueden contener «>».
  const ETIQUETA = /<(\/?)([A-Za-z_][\w:.-]*)((?:\s+[\w:.-]+\s*=\s*(?:"[^"<]*"|'[^'<]*'))*)\s*(\/?)>/y;
  const ENTIDADES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
  const texto = (v) => v.replace(/&([^;&]*);?/g, (todo, n) => {
    if (todo.endsWith(';')) {
      if (Object.hasOwn(ENTIDADES, n)) return ENTIDADES[n];
      const num = /^#(?:x([0-9a-f]{1,6})|(\d{1,7}))$/i.exec(n), punto = num && (num[1] ? parseInt(num[1], 16) : Number(num[2]));
      if (num && punto <= 0x10ffff) return String.fromCodePoint(punto);
    }
    throw new Error('El archivo usa una entidad no permitida. No se importó nada.');
  });
  function atributos(crudo) {
    const r = {};
    for (const [, k, a, b] of crudo.matchAll(/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) r[k] = texto(a ?? b);
    return r;
  }

  // "2026-01-10 12:00:00 -0300" -> instante y desfase con el que se escribió.
  function momento(s) {
    const m = /^(\d{4}-\d\d-\d\d) (\d\d:\d\d:\d\d) ([+-])(\d\d)(\d\d)$/.exec(s || '');
    if (!m) return null;
    const local = Date.parse(`${m[1]}T${m[2]}Z`), zona = (m[3] === '-' ? -1 : 1) * (Number(m[4]) * 60 + Number(m[5])) * 60000;
    return Number.isFinite(local) ? { ms: local - zona, local } : null;
  }
  const diaDe = (local) => new Date(local).toISOString().slice(0, 10);

  function aMuestra(a) {
    const categoria = CATEGORIAS[a.type], ini = momento(a.startDate), fin = momento(a.endDate);
    if (!ini || !fin || fin.ms < ini.ms) return null;
    let valor, dia = diaDe(ini.local);
    if (categoria === 'pasos' || categoria === 'distancia') {
      const factor = categoria === 'pasos' ? (a.unit === 'count' ? 1 : NaN) : METROS[a.unit];
      valor = a.value?.trim() ? Number(a.value) * factor : NaN;
      if (!Number.isFinite(valor) || valor < 0) return null;
    } else if (categoria === 'sueno') {
      const v = /^HKCategoryValueSleepAnalysis(\w+)$/.exec(a.value || '');
      if (!v) return null;
      if (!v[1].startsWith('Asleep')) return undefined; // «en cama» y «despierta» no son sueño
      valor = 'Dormida';
      dia = diaDe(fin.local + 6 * 36e5); // la noche cuenta para el día en que despiertas
    } else {
      valor = FLUJO[/^HKCategoryValue(?:MenstrualFlow|VaginalBleeding)(\w+)$/.exec(a.value || '')?.[1]];
      if (!valor) return null;
    }
    const fuente = a.sourceName || '';
    // La huella usa instantes, no la hora escrita: si exportas en otra zona horaria, coincide.
    return { huella: [categoria, ini.ms, fin.ms, valor, fuente].join('|'), categoria, dia, inicio: ini.ms, fin: fin.ms, valor, fuente };
  }

  function crearLector({ categorias, desde, hasta }, limites = {}) {
    const lim = { ...LIMITES, ...limites };
    const quiero = new Set(categorias), muestras = new Map(), pila = [];
    let buffer = '', enDTD = false, vioDTD = false, raiz = false, cerrada = false, exportado = null, descartadas = 0, mayorBuffer = 0;

    function registro(crudo) {
      const tipo = /\stype\s*=\s*["']([\w]+)["']/.exec(crudo)?.[1];
      if (!Object.hasOwn(CATEGORIAS, tipo || '') || !quiero.has(CATEGORIAS[tipo])) return;
      const m = aMuestra(atributos(crudo));
      if (m === null) descartadas++;
      else if (m && m.dia >= desde && m.dia <= hasta) {
        muestras.set(m.huella, m);
        if (muestras.size > lim.muestras) throw new Error('Hay demasiadas muestras. Elige menos fechas o categorías.');
      }
    }

    // Recorre el DOCTYPE interno sin interpretarlo. Devuelve dónde sigue, o -1 si falta texto.
    function saltarDTD(i) {
      while (i < buffer.length) {
        const c = buffer[i];
        if (c === ']') { enDTD = false; return i + 1; }
        if (c === '%') throw new Error('El archivo define entidades. No se importó nada.');
        if (c !== '<') { i++; continue; }
        if (buffer.length - i < 9) return ~i;
        if (buffer.startsWith('<!--', i)) {
          const f = buffer.indexOf('-->', i + 4);
          if (f < 0) return ~i;
          i = f + 3;
          continue;
        }
        if (buffer.startsWith('<!ENTITY', i)) throw new Error('El archivo define entidades. No se importó nada.');
        const d = /<[!?](?:[^"'<>]|"[^"]*"|'[^']*')*>/y;
        d.lastIndex = i;
        if (!d.exec(buffer)) return ~i;
        i = d.lastIndex;
      }
      return ~i;
    }

    function avanzar(final) {
      let i = 0;
      const esperar = () => {
        if (final || buffer.length - i > lim.etiqueta) throw raiz || !final ? danado() : ajeno();
      };
      for (;;) {
        if (enDTD) {
          const s = saltarDTD(i);
          if (s < 0) { i = ~s; if (i < buffer.length || final) esperar(); break; }
          i = s;
          const f = /\s*>/y;
          f.lastIndex = i;
          if (!f.exec(buffer)) { enDTD = true; i--; esperar(); break; } // vuelve a leer «]» con más texto
          i = f.lastIndex;
        }
        const lt = buffer.indexOf('<', i);
        if (lt < 0) { i = buffer.length; break; }
        i = lt;
        const sig = buffer[i + 1];
        if (sig === undefined) { esperar(); break; }
        if (sig === '?' || sig === '!') {
          if (sig === '!' && buffer.length - i < 9) { esperar(); break; }
          if (sig === '!' && buffer.startsWith('<!DOCTYPE', i)) {
            if (vioDTD || raiz) throw danado();
            const d = /<!DOCTYPE\s+[\w:.-]+(?:\s*([[>])|\s+["'A-Z])/y;
            d.lastIndex = i;
            const m = d.exec(buffer);
            if (!m) { esperar(); break; }
            if (m[1] !== '[' && m[1] !== '>') throw new Error('El archivo pide una definición externa. No se importó nada.');
            vioDTD = true; enDTD = m[1] === '['; i = d.lastIndex;
            continue;
          }
          const cierre = sig === '?' ? '?>' : buffer.startsWith('<!--', i) ? '-->' : null;
          if (!cierre) throw danado();
          const f = buffer.indexOf(cierre, i + 2);
          if (f < 0) { esperar(); break; }
          i = f + cierre.length;
          continue;
        }
        ETIQUETA.lastIndex = i;
        const m = ETIQUETA.exec(buffer);
        if (!m) { esperar(); break; }
        i = ETIQUETA.lastIndex;
        const [, cierra, nombre, attrs, sola] = m;
        if (cierra) {
          if (attrs || sola || pila.pop() !== nombre) throw danado();
          if (!pila.length) cerrada = true;
          continue;
        }
        if (!raiz) {
          if (nombre !== 'HealthData') throw ajeno();
          raiz = true;
        } else if (cerrada) throw danado();
        if (nombre === 'Record') registro(attrs);
        else if (nombre === 'ExportDate') {
          const e = momento(atributos(attrs).value);
          if (e) exportado = diaDe(e.local);
        }
        if (!sola) {
          if (pila.length >= lim.profundidad) throw new Error('El archivo tiene demasiada profundidad. No se importó nada.');
          pila.push(nombre);
        } else if (!pila.length) cerrada = true;
      }
      buffer = buffer.slice(i);
    }

    return {
      escribir(parte) {
        buffer += parte;
        mayorBuffer = Math.max(mayorBuffer, buffer.length);
        avanzar(false);
      },
      terminar() {
        avanzar(true);
        if (!raiz) throw ajeno();
        if (!cerrada) throw danado();
        const lista = [...muestras.values()], resumen = {};
        for (const m of lista) {
          const r = resumen[m.categoria] ??= { muestras: 0, dias: new Set() };
          r.muestras++;
          r.dias.add(m.dia);
        }
        for (const [c, { muestras: n, dias }] of Object.entries(resumen)) {
          const o = [...dias].sort();
          resumen[c] = { muestras: n, dias: o.length, desde: o[0], hasta: o.at(-1) };
        }
        return { muestras: lista, exportado, descartadas, resumen, mayorBuffer };
      },
    };
  }

  async function analizar(blob, opciones, { limites = {}, alAvanzar = () => {} } = {}) {
    const candidatos = (await zip.listar(blob, limites)).filter((e) => ARCHIVO.test(e.nombre));
    if (!candidatos.length) throw new Error('El ZIP no contiene una exportación de Apple Salud (exportar.xml).');
    if (candidatos.length > 1) throw new Error('El ZIP tiene más de una exportación. Usa el archivo tal como lo entrega Salud.');
    const [entrada] = candidatos, lector = crearLector(opciones, limites), decodificar = new TextDecoder('utf-8', { fatal: true });
    const utf8 = (...a) => { try { return decodificar.decode(...a); } catch { throw danado(); } };
    let leidos = 0;
    for await (const parte of zip.leer(blob, entrada, limites)) {
      lector.escribir(utf8(parte, { stream: true }));
      leidos += parte.length;
      alAvanzar(leidos / entrada.tamano);
    }
    lector.escribir(utf8());
    return lector.terminar();
  }

  /* ---------- De muestras a días ---------- */

  function unirTramos(tramos) {
    let total = 0, fin = -Infinity;
    for (const [a, b] of tramos.sort((x, y) => x[0] - y[0])) {
      if (b > fin) { total += b - Math.max(a, fin); fin = b; }
    }
    return total;
  }

  // El archivo no trae el total que calcula Salud. Sumar iPhone y Watch contaría dos veces los mismos
  // pasos, así que cada día usa solo la fuente con el total más alto.
  function porFuente(muestras) {
    const dias = new Map();
    for (const m of muestras) {
      if (!dias.has(m.dia)) dias.set(m.dia, new Map());
      const f = dias.get(m.dia);
      f.set(m.fuente, (f.get(m.fuente) || 0) + m.valor);
    }
    return [...dias].sort(([a], [b]) => a.localeCompare(b)).map(([fecha, f]) => {
      const [fuente, total] = [...f].sort((a, b) => b[1] - a[1])[0];
      return { fecha, total: Math.round(total), fuente, fuentes: f.size };
    });
  }

  // `exportados`: días en que se hicieron los archivos. El último quedó a medias, por eso es parcial.
  function agregarPorDia(muestras, exportados = []) {
    const de = (c) => muestras.filter((m) => m.categoria === c);
    const ultimo = exportados.filter(Boolean).sort().at(-1) ?? '9999';
    const sueno = new Map(), menstruacion = new Map();
    for (const m of de('sueno')) sueno.set(m.dia, [...(sueno.get(m.dia) || []), [m.inicio, m.fin]]);
    for (const m of de('menstruacion')) {
      if (NIVELES.indexOf(m.valor) > NIVELES.indexOf(menstruacion.get(m.dia))) menstruacion.set(m.dia, m.valor);
    }
    return {
      pasos: porFuente(de('pasos')).map(({ fecha, total, fuente, fuentes }) => ({ fecha, pasos: total, parcial: fecha >= ultimo, fuente, fuentes })),
      distancia: new Map(porFuente(de('distancia')).map((d) => [d.fecha, d.total])),
      sueno: new Map([...sueno].map(([dia, t]) => [dia, Math.round(unirTramos(t) / 36e4) / 10])),
      menstruacion,
    };
  }

  return { crearLector, analizar, agregarPorDia };
});
