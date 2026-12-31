/* Evolución en Resumen: una gráfica pequeña por medida, cada una con su propia escala.
   Los días sin registro quedan vacíos: no se rellenan con ceros ni se estiman. */
(function (root, crear) {
  const enNode = typeof module !== 'undefined' && module.exports;
  const api = crear(enNode ? require('./calculos.js') : root.FocoCalculos);
  if (enNode) module.exports = api;
  else root.FocoEvolucion = api;
})(typeof self !== 'undefined' ? self : this, (C) => {
  'use strict';

  /* ---------- Datos ---------- */

  // tipo: 'barras' para totales del día; 'linea' para mediciones. cifra: qué número encabeza la tarjeta.
  const PRINCIPALES = [
    { id: 'pasos', nombre: 'Pasos', unidad: '', tipo: 'barras', cifra: 'media', destino: '#caminar', decimales: 0 },
    { id: 'dolor', nombre: 'Dolor máximo', unidad: 'de 10', tipo: 'linea', cifra: 'media', dominio: [0, 10], destino: '#caminar', decimales: 1 },
    { id: 'peso', nombre: 'Peso', unidad: 'kg', tipo: 'linea', cifra: 'ultimo', destino: '#peso', decimales: 1 },
    { id: 'sueno', nombre: 'Sueño', unidad: 'h', tipo: 'barras', cifra: 'media', destino: '#diario', decimales: 1 },
  ];
  const escala = (id, nombre, kind, medida) => ({ id, nombre, kind, medida, unidad: 'de 10', tipo: 'linea', cifra: 'media', dominio: [0, 10], destino: '#diario', decimales: 1 });
  const OTRAS = [
    { id: 'agua', nombre: 'Agua', unidad: 'vasos', tipo: 'barras', cifra: 'media', destino: '#diario', decimales: 1 },
    { id: 'cafe', nombre: 'Café', unidad: 'tazas', tipo: 'barras', cifra: 'media', destino: '#diario', decimales: 1 },
    { id: 'kcal', nombre: 'Kcal, días completos', unidad: 'kcal', tipo: 'barras', cifra: 'media', destino: '#diario', decimales: 0 },
    escala('hambre', 'Hambre', 'apetito', 'Hambre física'),
    escala('noise', 'Food noise', 'apetito', 'Pensamientos sobre comida (food noise)'),
    escala('antojos', 'Antojos', 'apetito', 'Antojos'),
    escala('saciedad', 'Saciedad precoz', 'apetito', 'Saciedad precoz'),
    escala('nauseas', 'Náuseas', 'digestivo', 'Náuseas'),
    escala('urgencia', 'Urgencia', 'digestivo', 'Urgencia'),
    escala('colicos', 'Cólicos', 'digestivo', 'Cólicos'),
    { ...escala('bristol', 'Bristol', 'digestivo', 'Escala de Bristol (1–7)'), unidad: 'de 7', dominio: [1, 7] },
    escala('animo', 'Ánimo', 'cognicion', 'Ánimo'),
    escala('energia', 'Energía física', 'cognicion', 'Energía física'),
    escala('niebla', 'Niebla mental', 'cognicion', 'Niebla mental'),
    escala('concentracion', 'Concentración', 'cognicion', 'Concentración'),
    { id: 'sistolica', nombre: 'Presión sistólica', unidad: 'mmHg', tipo: 'linea', cifra: 'ultimo', destino: '#diario', decimales: 0 },
    { id: 'diastolica', nombre: 'Presión diastólica', unidad: 'mmHg', tipo: 'linea', cifra: 'ultimo', destino: '#diario', decimales: 0 },
  ];

  const media = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
  const numero = (v) => (v === undefined || v === null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));

  // Un valor por fecha para cada medida. `dias`: pasos ya combinados; `dolor`: Map fecha → zonas.
  function reunir({ entradas, dias, dolor }) {
    const desde = dias[0].fecha, hasta = dias.at(-1).fecha, dentro = entradas.filter((e) => e.date >= desde && e.date <= hasta);
    const porDia = (lista, leer, juntar) => {
      const m = new Map();
      for (const e of lista) { const v = numero(leer(e)); if (v !== null) m.set(e.date, [...(m.get(e.date) || []), v]); }
      return new Map([...m].sort(([a], [b]) => (a < b ? -1 : 1)).map(([f, xs]) => [f, juntar(xs)]));
    };
    const de = (kind) => dentro.filter((e) => e.kind === kind), suma = (xs) => xs.reduce((a, b) => a + b, 0);
    const primero = (xs) => xs[0]; // las entradas vienen de la más nueva a la más vieja
    const valores = {
      pasos: new Map(dias.filter((d) => d.pasos !== null).map((d) => [d.fecha, d.pasos])),
      dolor: new Map(dias.filter((d) => dolor.has(d.fecha)).map((d) => [d.fecha, Math.max(...dolor.get(d.fecha).map((z) => z.valor))])),
      peso: porDia(de('peso'), (e) => e.value, primero), sueno: porDia(de('sueno'), (e) => e.value, primero),
      agua: porDia(de('agua'), (e) => e.value, suma), cafe: porDia(de('cafe'), (e) => e.value, suma),
      sistolica: porDia(de('presion'), (e) => e.value, media), diastolica: porDia(de('presion'), (e) => e.diastolic, media),
    };
    // Un día con un solo desayuno no es la energía del día: mismo criterio que el informe.
    const completos = new Set(de('completo').map((e) => e.date)), comidas = de('comida');
    const entero = (f) => completos.has(f) || ['Desayuno', 'Almuerzo', 'Cena'].every((c) => comidas.some((e) => e.date === f && e.meal === c));
    valores.kcal = porDia(comidas.filter((e) => entero(e.date)), (e) => e.value, suma);
    const parciales = new Set(dias.filter((d) => d.parcial).map((d) => d.fecha));
    return [...PRINCIPALES.map((s) => ({ ...s, principal: true })), ...OTRAS].map((s) => {
      const puntos = valores[s.id] || porDia(de(s.kind), (e) => C.medida(e, s.medida), media);
      // El día de hoy todavía suma: se ve, pero no entra en la media de los totales.
      const cuentan = [...puntos].filter(([f]) => !(s.tipo === 'barras' && s.id !== 'sueno' && parciales.has(f))).map(([, v]) => v);
      return { ...s, puntos, dias: dias.map((d) => d.fecha), parciales, media: cuentan.length ? media(cuentan) : null, contados: cuentan.length };
    }).filter((s) => s.principal || s.puntos.size >= 2);
  }

  if (typeof document === 'undefined') return { reunir };

  /* ---------- Dibujo ---------- */

  const NS = 'http://www.w3.org/2000/svg';
  const svg = (tag, atributos, texto) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(atributos)) e.setAttribute(k, v); if (texto !== undefined) e.textContent = texto; return e; };
  const crear = (tag, texto, clase) => { const e = document.createElement(tag); if (texto !== undefined) e.textContent = texto; if (clase) e.className = clase; return e; };
  const corta = (f) => parseKey(f).toLocaleDateString('es-UY', { day: 'numeric', month: 'short' });
  const formato = (s, v) => new Intl.NumberFormat('es-UY', { maximumFractionDigits: s.decimales }).format(v);
  const conUnidad = (s, v) => formato(s, v) + (s.unidad ? ' ' + s.unidad : '');
  let abierta = null, ultimo = null;

  function limites(s) {
    if (s.dominio) return s.dominio;
    const xs = [...s.puntos.values()], alto = Math.max(...xs), bajo = Math.min(...xs);
    if (s.tipo === 'barras') return [0, alto || 1]; // las barras siempre salen de cero
    const aire = (alto - bajo) * 0.15 || Math.max(1, alto * 0.02);
    return [bajo - aire, alto + aire];
  }

  function dibujar(s, grande) {
    const W = grande ? 330 : 150, H = grande ? 150 : 58, M = grande ? { i: 40, d: 8, a: 10, b: 22 } : { i: 3, d: 5, a: 5, b: 3 };
    const [min, max] = limites(s), n = s.dias.length, ancho = W - M.i - M.d, alto = H - M.a - M.b, paso = ancho / n;
    const x = (i) => M.i + paso * (i + 0.5), y = (v) => M.a + alto * (1 - (v - min) / (max - min));
    const g = svg('svg', { viewBox: '0 0 ' + W + ' ' + H, 'aria-hidden': 'true', class: 'evo-svg' });
    if (grande) {
      for (const v of [min, (min + max) / 2, max]) {
        g.append(svg('line', { x1: M.i, x2: W - M.d, y1: y(v), y2: y(v), class: 'evo-guia' }), svg('text', { x: M.i - 5, y: y(v) + 3.5, 'text-anchor': 'end', class: 'evo-texto' }, formato(s, v)));
      }
      g.append(svg('text', { x: M.i, y: H - 6, class: 'evo-texto' }, corta(s.dias[0])), svg('text', { x: W - M.d, y: H - 6, 'text-anchor': 'end', class: 'evo-texto' }, corta(s.dias.at(-1))));
    } else g.append(svg('line', { x1: M.i, x2: W - M.d, y1: H - M.b, y2: H - M.b, class: 'evo-guia' }));
    const puntos = s.dias.map((f, i) => ({ f, i, v: s.puntos.get(f) })).filter((p) => p.v !== undefined);
    if (s.tipo === 'barras') {
      const w = Math.max(1.4, Math.min(24, paso - (paso > 5 ? 2 : 0.6)));
      for (const p of puntos) {
        const h = Math.max(p.v > 0 ? 1.5 : 0.8, y(min) - y(p.v)), r = Math.min(4, w / 2, h);
        const x0 = x(p.i) - w / 2, x1 = x0 + w, b = y(min), t = b - h;
        g.append(svg('path', { d: `M${x0} ${b}V${t + r}Q${x0} ${t} ${x0 + r} ${t}H${x1 - r}Q${x1} ${t} ${x1} ${t + r}V${b}Z`, class: 'evo-barra' + (s.parciales.has(p.f) && s.id !== 'sueno' ? ' parcial' : '') }));
      }
    } else {
      g.append(svg('polyline', { points: puntos.map((p) => x(p.i) + ',' + y(p.v)).join(' '), class: 'evo-linea' }));
      // Los puntos son los días anotados; la línea solo los une.
      const r = grande ? 4 : 2.2;
      if (grande || puntos.length <= 16) for (const p of puntos) g.append(svg('circle', { cx: x(p.i), cy: y(p.v), r, class: 'evo-punto' }));
      else { const p = puntos.at(-1); g.append(svg('circle', { cx: x(p.i), cy: y(p.v), r: 3, class: 'evo-punto' })); }
    }
    const marca = svg('line', { y1: M.a, y2: H - M.b, class: 'evo-marca', visibility: 'hidden' });
    g.append(marca);
    return { g, puntos, x, W, marca };
  }

  function subtitulo(s) {
    if (s.cifra === 'ultimo') {
      const xs = [...s.puntos], [f0, v0] = xs[0], [f1, v1] = xs.at(-1), d = Math.round((v1 - v0) * 10) / 10;
      return f0 === f1 ? corta(f1) : (d === 0 ? 'Igual' : (d > 0 ? '+' : '−') + formato(s, Math.abs(d)) + ' ' + s.unidad) + ' desde el ' + corta(f0);
    }
    return s.contados ? 'media · ' + s.contados + (s.contados === 1 ? ' día' : ' días') : 'solo hoy, parcial';
  }

  function tarjeta(s) {
    const caja = crear('div', undefined, 'evo-tarjeta'), grande = abierta === s.id;
    const boton = crear('button', undefined, 'evo-cabeza');
    boton.type = 'button';
    boton.append(crear('span', s.nombre, 'evo-nombre'));
    if (!s.puntos.size) {
      boton.disabled = true;
      boton.append(crear('b', '—'), crear('small', 'Sin datos en este período'));
      caja.append(boton);
      return caja;
    }
    const cifra = s.cifra === 'ultimo' ? [...s.puntos.values()].at(-1) : s.media ?? [...s.puntos.values()].at(-1);
    const b = crear('b', formato(s, cifra)), sub = crear('small', subtitulo(s));
    if (s.unidad) b.append(crear('i', ' ' + s.unidad));
    boton.setAttribute('aria-expanded', String(grande));
    boton.setAttribute('aria-label', s.nombre + ': ' + conUnidad(s, cifra) + ', ' + sub.textContent + (grande ? '. Achicar' : '. Ampliar'));
    boton.append(b, sub);
    const { g, puntos, x, W, marca } = dibujar(s, grande);
    caja.classList.toggle('grande', grande);
    caja.append(boton, g);
    const alternar = () => { abierta = grande ? null : s.id; repintar(); };
    boton.addEventListener('click', alternar);
    if (!grande) g.addEventListener('click', alternar);
    else {
      const dato = crear('p', 'Desliza el dedo por la gráfica para ver cada día.', 'evo-dato');
      dato.setAttribute('role', 'status');
      const mirar = (e) => {
        const r = g.getBoundingClientRect(), px = (e.clientX - r.left) * W / r.width;
        const p = puntos.reduce((a, c) => (Math.abs(x(c.i) - px) < Math.abs(x(a.i) - px) ? c : a));
        marca.setAttribute('x1', x(p.i)); marca.setAttribute('x2', x(p.i)); marca.setAttribute('visibility', 'visible');
        dato.replaceChildren(crear('b', conUnidad(s, p.v)), ' · ' + corta(p.f) + (s.parciales.has(p.f) && s.tipo === 'barras' && s.id !== 'sueno' ? ', parcial' : ''));
      };
      g.addEventListener('pointerdown', mirar);
      g.addEventListener('pointermove', mirar);
      const ir = crear('a', 'Ver más ›', 'evo-ir');
      ir.href = s.destino;
      const pie = crear('div', undefined, 'evo-pie');
      pie.append(dato, ir);
      caja.append(pie);
    }
    return caja;
  }

  function pintarTabla(series) {
    const cols = series.filter((s) => s.puntos.size), fechas = [...(cols[0]?.dias || [])].reverse().filter((f) => cols.some((s) => s.puntos.has(f)));
    const fila = (celdas, tag) => { const tr = crear('tr'); celdas.forEach((c, i) => tr.append(crear(i ? tag : 'th', c))); return tr; };
    document.querySelector('#evoTabla').replaceChildren(fila(['Fecha', ...cols.map((s) => s.nombre)], 'th'), ...fechas.map((f) => fila([corta(f), ...cols.map((s) => (s.puntos.has(f) ? formato(s, s.puntos.get(f)) : '—'))], 'td')));
    document.querySelector('#evoNumeros').hidden = !fechas.length;
  }

  // `datosDe(n)` devuelve lo que necesita `reunir` para los últimos n días.
  function pintar(datosDe) {
    ultimo = datosDe;
    const n = Number(document.querySelector('#evoRango [aria-pressed="true"]').dataset.dias), series = reunir(datosDe(n));
    document.querySelector('#evoPrincipales').replaceChildren(...series.filter((s) => s.principal).map(tarjeta));
    const otras = series.filter((s) => !s.principal);
    document.querySelector('#evoOtras').replaceChildren(...otras.map(tarjeta));
    document.querySelector('#evoMas').hidden = !otras.length;
    document.querySelector('#evoMas summary').textContent = 'Más mediciones (' + otras.length + ')';
    pintarTabla(series);
  }
  function repintar() { if (ultimo) pintar(ultimo); }
  for (const b of document.querySelectorAll('#evoRango button')) {
    b.addEventListener('click', () => {
      for (const o of document.querySelectorAll('#evoRango button')) o.setAttribute('aria-pressed', String(o === b));
      repintar();
    });
  }
  return { reunir, pintar };
});
