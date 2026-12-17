/* Costo-beneficio del tratamiento con Wegovy y resumen para el control.
   Lee los registros de Mi salud (evento "salud:refresh" de salud.js) y no guarda
   nada propio salvo la tabla de precios, que se puede editar. */
(() => {
  'use strict';

  const $ = (sel) => document.querySelector(sel);
  const PRICES_KEY = 'foco.precios.v1';
  // 1 pluma = 4 dosis semanales = 1 mes de tratamiento.
  const DOSES_PER_PEN = 4;

  // Farmashop Uruguay, en pesos: [precio normal, con Farmacard]. null = sin dato.
  const DEFAULT_PRICES = {
    date: '2026-12-17',
    Wegovy: { '0.25': [8123, 6093], '0.5': [15601, 11701], '1': [18019, 13515], '1.7': [null, null], '2.4': [25849, 20849] },
    Mounjaro: { '2.5': [18565, 13924], '5': [24080, 19080], '7.5': [31351, 26351], '10': [34517, 29517] },
  };

  // Pérdida de peso media en los ensayos (verificada en las publicaciones originales).
  const REFS = {
    step1: 'Wilding JPH, et al. Once-Weekly Semaglutide in Adults with Overweight or Obesity (STEP 1). N Engl J Med 2021;384:989-1002. doi:10.1056/NEJMoa2032183',
    surmount1: 'Jastreboff AM, et al. Tirzepatide Once Weekly for the Treatment of Obesity (SURMOUNT-1). N Engl J Med 2022;387:205-216. doi:10.1056/NEJMoa2206038',
    surmount5: 'Aronne LJ, et al. Tirzepatide as Compared with Semaglutide for the Treatment of Obesity (SURMOUNT-5). N Engl J Med 2025;393:26-36. doi:10.1056/NEJMoa2416394',
  };
  const OPTIONS = [
    { drug: 'Wegovy', dose: '2.4', name: 'Wegovy 2,4 mg', molecule: 'semaglutida', loss: 14.9, weeks: 68, trial: 'STEP 1', ref: 'step1' },
    { drug: 'Mounjaro', dose: '5', name: 'Mounjaro 5 mg', molecule: 'tirzepatida', loss: 15.0, weeks: 72, trial: 'SURMOUNT-1', ref: 'surmount1' },
    { drug: 'Mounjaro', dose: '10', name: 'Mounjaro 10 mg', molecule: 'tirzepatida', loss: 19.5, weeks: 72, trial: 'SURMOUNT-1', ref: 'surmount1' },
  ];

  const num = new Intl.NumberFormat('es-UY', { maximumFractionDigits: 1 });
  const pct1 = new Intl.NumberFormat('es-UY', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  // Las dosis llevan hasta dos decimales (0,25 mg): no redondear.
  const mg = (dose) => new Intl.NumberFormat('es-UY', { maximumFractionDigits: 2 }).format(Number(dose)) + ' mg';
  // Espacio fijo para que "$" no quede separado del número al cortar la línea.
  const money = (value) => value == null ? '—' : '$\u00a0' + new Intl.NumberFormat('es-UY', { maximumFractionDigits: 0 }).format(Math.round(value));
  const parseKey = (key) => { const [y, m, d] = key.split('-').map(Number); return new Date(y, m - 1, d); };
  const fmtDate = (key) => new Intl.DateTimeFormat('es-UY', { day: 'numeric', month: 'short', year: 'numeric' }).format(parseKey(key));
  const daysBetween = (a, b) => Math.round((parseKey(b) - parseKey(a)) / 864e5);
  const el = (tag, text, cls) => { const n = document.createElement(tag); if (text != null) n.textContent = text; if (cls) n.className = cls; return n; };

  function loadPrices() {
    try {
      const saved = JSON.parse(localStorage.getItem(PRICES_KEY));
      if (saved?.Wegovy && saved?.Mounjaro) return saved;
    } catch { /* precios por defecto */ }
    return structuredClone(DEFAULT_PRICES);
  }
  let prices = loadPrices();
  const savePrices = () => { try { localStorage.setItem(PRICES_KEY, JSON.stringify(prices)); } catch { /* sin almacenamiento */ } };
  const price = (drug, dose, which) => prices[drug]?.[String(Number(dose))]?.[which] ?? null;

  /* ---------- Cálculos ---------- */

  const isWegovyName = (text) => /wegovy|semaglut/i.test(text || '');

  function analyze(entries, day) {
    const upTo = entries.filter((e) => e.date <= day);
    const applications = upTo.filter((e) => e.kind === 'wegovy' && e.value > 0)
      .sort((a, b) => a.date.localeCompare(b.date) || (a.time || '').localeCompare(b.time || ''));
    const weights = upTo.filter((e) => e.kind === 'peso' && e.value > 0)
      .sort((a, b) => a.date.localeCompare(b.date) || (a.time || '').localeCompare(b.time || ''));
    const height = upTo.filter((e) => e.kind === 'altura').sort((a, b) => b.date.localeCompare(a.date))[0];
    if (!applications.length) return null;

    const start = applications[0].date;
    // Peso de partida: el último pesaje hasta el día de la primera aplicación (o el primero que haya).
    const before = weights.filter((w) => w.date <= start);
    const baseline = before[before.length - 1] || weights[0] || null;
    const latest = weights[weights.length - 1] || null;
    const lost = baseline && latest && latest !== baseline ? baseline.value - latest.value : 0;

    // Semanas en cada dosis: tramos consecutivos de aplicaciones con la misma dosis.
    const runs = [];
    for (const a of applications) {
      const last = runs[runs.length - 1];
      if (last && last.dose === a.value) { last.count++; last.to = a.date; } else runs.push({ dose: a.value, count: 1, from: a.date, to: a.date });
    }

    // Plumas que hicieron falta según las aplicaciones (4 aplicaciones = 1 pluma), en orden.
    const needed = [];
    const perDose = new Map();
    for (const a of applications) perDose.set(String(a.value), (perDose.get(String(a.value)) || 0) + 1);
    for (const [dose, n] of perDose) for (let i = 0; i < Math.ceil(n / DOSES_PER_PEN); i++) needed.push(dose);

    // Compras registradas: cuentan con lo que realmente se pagó (ofertas y descuentos incluidos).
    // Sin importe en pesos, se valoran con el precio de referencia de su dosis.
    const purchases = upTo.filter((e) => e.kind === 'compra' && isWegovyName(e.measures?.Medicamento))
      .sort((a, b) => a.date.localeCompare(b.date));
    const bought = purchases.map((e) => {
      const m = e.measures || {};
      const n = Math.max(1, Number(m['Cantidad de plumas']) || 1);
      const dose = Number(m['Dosis de la pluma (mg)']) > 0 ? String(Number(m['Dosis de la pluma (mg)'])) : null;
      const real = (m.Moneda || 'UYU') === 'UYU' && m['Importe pagado'] != null && m['Importe pagado'] !== '' ? Number(m['Importe pagado']) : null;
      // Cada compra cubre plumas usadas: las de su dosis, o las más recientes si no se anotó la dosis.
      for (let i = 0; i < n; i++) {
        const at = dose && needed.lastIndexOf(dose) >= 0 ? needed.lastIndexOf(dose) : needed.length - 1;
        if (at >= 0) needed.splice(at, 1);
      }
      const ref = (which) => dose && price('Wegovy', dose, which) != null ? n * price('Wegovy', dose, which) : null;
      return { date: e.date, n, dose, real, normal: real ?? ref(0), farmacard: real ?? ref(1), note: e.note || '' };
    });
    // Plumas usadas sin compra registrada: se estiman con los precios de referencia.
    const missingMap = new Map();
    for (const dose of needed) missingMap.set(dose, (missingMap.get(dose) || 0) + 1);
    const missing = [...missingMap].sort((a, b) => a[0] - b[0]).map(([dose, n]) => {
      const pn = price('Wegovy', dose, 0), pf = price('Wegovy', dose, 1);
      return { dose, n, normal: pn == null ? null : n * pn, farmacard: pf == null ? null : n * pf };
    });

    let normal = 0, farmacard = 0, unpriced = 0, totalPens = 0;
    for (const r of [...bought, ...missing]) {
      totalPens += r.n;
      if (r.normal == null || r.farmacard == null) unpriced += r.n;
      else { normal += r.normal; farmacard += r.farmacard; }
    }
    const paid = bought.reduce((sum, b) => sum + (b.real ?? 0), 0);
    const boughtPens = bought.reduce((sum, b) => sum + b.n, 0);
    const missingPens = missing.reduce((sum, m) => sum + m.n, 0);

    return {
      day, start, applications, weights, baseline, latest, height, lost, runs, bought, missing, boughtPens, missingPens, totalPens,
      normal, farmacard, unpriced, paid,
      pct: baseline && lost ? lost / baseline.value * 100 : 0,
      weeks: Math.floor(daysBetween(start, day) / 7) + 1,
      perKg: lost > 0.1 ? { normal: normal / lost, farmacard: farmacard / lost } : null,
    };
  }

  function comparison(baseKg) {
    return OPTIONS.map((o) => {
      const pens = o.weeks / DOSES_PER_PEN;
      const monthly = [price(o.drug, o.dose, 0), price(o.drug, o.dose, 1)];
      const kg = baseKg ? baseKg * o.loss / 100 : null;
      return {
        ...o, monthly,
        total: monthly.map((m) => m == null ? null : m * pens),
        perKg: monthly.map((m) => (m == null || !kg) ? null : m * pens / kg),
        kg,
      };
    });
  }

  /* ---------- Tarjeta en Mi salud ---------- */

  let last = { entries: [], day: null };

  function render() {
    const card = $('#treatmentCard');
    if (!card) return;
    const data = last.day ? analyze(last.entries, last.day) : null;
    $('#treatmentEmpty').hidden = !!data;
    $('#treatmentBody').hidden = !data;
    renderPrices();
    if (!data) return;

    $('#tStart').textContent = 'Desde el ' + fmtDate(data.start) + ' · semana ' + data.weeks + ' · ' +
      data.applications.length + (data.applications.length === 1 ? ' aplicación' : ' aplicaciones');
    $('#tSpent').textContent = money(data.normal);
    $('#tSpentFc').textContent = money(data.farmacard);
    const plural = (n) => n + (n === 1 ? ' pluma' : ' plumas');
    $('#tPens').textContent = [
      data.boughtPens ? 'Compras registradas: ' + plural(data.boughtPens) + (data.paid ? ', pagaste ' + money(data.paid) : '') : '',
      data.missingPens ? plural(data.missingPens) + ' usadas sin compra registrada, estimadas con precios de referencia' : '',
      data.unpriced ? data.unpriced + ' sin precio cargado' : '',
    ].filter(Boolean).join(' · ') + '. 1 pluma = 4 aplicaciones.';
    $('#tPerKg').textContent = data.perKg ? money(data.perKg.normal) : '—';
    $('#tPerKgFc').textContent = data.perKg ? money(data.perKg.farmacard) : '—';
    $('#tPerKgNote').textContent = !data.baseline ? 'Registra tu peso para calcular el costo por kilo.'
      : data.perKg ? 'Bajaste ' + num.format(data.lost) + ' kg (' + num.format(data.pct) + ' %) desde ' +
        num.format(data.baseline.value) + ' kg el ' + fmtDate(data.baseline.date) + '. Se actualiza con cada pesaje.'
      : 'Todavía no hay kilos bajados desde el inicio para calcularlo.';

    const body = $('#tCompare');
    body.replaceChildren(...comparison(data.baseline?.value).map((o) => {
      const tr = el('tr');
      const name = el('th', o.name); name.scope = 'row';
      tr.append(name, el('td', money(o.monthly[0]) + ' / ' + money(o.monthly[1])),
        el('td', '−' + pct1.format(o.loss) + ' %' + (o.kg ? ' (≈ ' + num.format(o.kg) + ' kg)' : '')),
        el('td', o.perKg[0] == null ? '—' : money(o.perKg[0]) + ' / ' + money(o.perKg[1])));
      return tr;
    }));
  }

  function renderPrices() {
    const box = $('#tPrices');
    // La tabla se arma una vez: rehacerla al editar borraría lo que se está escribiendo.
    if (!box || box.childElementCount) return;
    $('#tPriceDate').value = prices.date || '';
    const rows = [];
    for (const drug of ['Wegovy', 'Mounjaro']) {
      for (const dose of Object.keys(prices[drug]).sort((a, b) => a - b)) {
        const tr = el('tr');
        const th = el('th', drug + ' ' + mg(dose)); th.scope = 'row';
        tr.append(th);
        prices[drug][dose].forEach((value, i) => {
          const td = el('td'), input = el('input');
          input.type = 'number'; input.min = '0'; input.step = '1'; input.inputMode = 'numeric';
          input.value = value ?? '';
          input.placeholder = 'sin dato';
          input.setAttribute('aria-label', drug + ' ' + mg(dose) + (i ? ' con Farmacard' : ' precio normal'));
          input.addEventListener('change', () => {
            const v = input.value === '' ? null : Math.max(0, Number(input.value));
            prices[drug][dose][i] = Number.isFinite(v) ? v : null;
            savePrices();
            render();
          });
          td.append(input); tr.append(td);
        });
        rows.push(tr);
      }
    }
    box.replaceChildren(...rows);
  }

  document.addEventListener('salud:refresh', (e) => {
    last = { entries: e.detail.entries, day: e.detail.selectedDay };
    render();
  });
  $('#tPriceDate')?.addEventListener('change', (e) => { prices.date = e.target.value; savePrices(); });
  $('#tPriceReset')?.addEventListener('click', () => {
    if (!confirm('¿Volver a los precios de Farmashop del 17/12/2026?')) return;
    prices = structuredClone(DEFAULT_PRICES);
    savePrices();
    $('#tPrices').replaceChildren();
    render();
  });

  /* ---------- Resumen para el control ---------- */

  const SVG = 'http://www.w3.org/2000/svg';
  function svgEl(tag, attrs, text) {
    const n = document.createElementNS(SVG, tag);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    if (text != null) n.textContent = text;
    return n;
  }

  // Curva de peso con líneas verticales en cada cambio de dosis.
  function weightChart(data) {
    const pts = data.weights.filter((w) => !data.baseline || w.date >= data.baseline.date);
    if (pts.length < 2) return el('p', 'Hace falta más de un pesaje para dibujar la curva.');
    const W = 640, H = 240, L = 46, R = 14, T = 16, B = 34;
    const t0 = parseKey(pts[0].date), t1 = parseKey(data.day);
    const span = Math.max(1, t1 - t0);
    let lo = Math.min(...pts.map((p) => p.value)), hi = Math.max(...pts.map((p) => p.value));
    lo = Math.floor(lo - 1); hi = Math.ceil(hi + 1);
    const x = (key) => L + (W - L - R) * (parseKey(key) - t0) / span;
    const y = (v) => T + (H - T - B) * (hi - v) / (hi - lo);
    const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, class: 'report-chart', role: 'img',
      'aria-label': 'Curva de peso desde ' + fmtDate(pts[0].date) + ' hasta ' + fmtDate(pts[pts.length - 1].date) });
    const step = (hi - lo) > 12 ? 4 : 2;
    for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) {
      svg.append(svgEl('line', { x1: L, x2: W - R, y1: y(v), y2: y(v), class: 'grid' }));
      svg.append(svgEl('text', { x: L - 6, y: y(v) + 4, 'text-anchor': 'end', class: 'tick' }, num.format(v)));
    }
    for (const r of data.runs) {
      if (r.from < pts[0].date) continue;
      const rx = x(r.from);
      svg.append(svgEl('line', { x1: rx, x2: rx, y1: T, y2: H - B, class: 'dose-line' }));
      svg.append(svgEl('text', { x: rx + 3, y: T + 10, class: 'dose-label' }, mg(r.dose)));
    }
    svg.append(svgEl('polyline', { points: pts.map((p) => `${x(p.date).toFixed(1)},${y(p.value).toFixed(1)}`).join(' '), class: 'curve' }));
    for (const p of pts) svg.append(svgEl('circle', { cx: x(p.date), cy: y(p.value), r: 3, class: 'dot' }));
    svg.append(svgEl('text', { x: L, y: H - 10, class: 'tick' }, fmtDate(pts[0].date)));
    svg.append(svgEl('text', { x: W - R, y: H - 10, 'text-anchor': 'end', class: 'tick' }, fmtDate(data.day)));
    return svg;
  }

  function table(head, rows) {
    const t = el('table');
    const tr = el('tr'); head.forEach((h) => tr.append(el('th', h)));
    const thead = el('thead'); thead.append(tr);
    const tbody = el('tbody');
    for (const r of rows) { const row = el('tr'); r.forEach((c) => row.append(el('td', c))); tbody.append(row); }
    t.append(thead, tbody);
    return t;
  }

  function buildReport() {
    const data = analyze(last.entries, last.day);
    const report = $('#treatmentReport');
    const page = el('div', null, 'report-page');
    const today = new Date().toLocaleDateString('sv');
    page.append(el('h1', 'Resumen de tratamiento con Wegovy (semaglutida)'),
      el('p', 'Generado el ' + fmtDate(today) + ' con Foco · datos registrados por la paciente en su teléfono.', 'report-meta'));
    if (!data) {
      page.append(el('p', 'No hay aplicaciones de Wegovy registradas.'));
      report.replaceChildren(page);
      return;
    }
    const bmi = (kg) => data.height ? num.format(kg / (data.height.value / 100) ** 2) : null;
    const facts = [
      ['Inicio del tratamiento', fmtDate(data.start) + ' (semana ' + data.weeks + ' al ' + fmtDate(data.day) + ')'],
      ['Aplicaciones registradas', String(data.applications.length)],
      ['Peso inicial', data.baseline ? num.format(data.baseline.value) + ' kg (' + fmtDate(data.baseline.date) + ')' + (bmi(data.baseline.value) ? ' · IMC ' + bmi(data.baseline.value) : '') : 'sin registro'],
      ['Peso actual', data.latest ? num.format(data.latest.value) + ' kg (' + fmtDate(data.latest.date) + ')' + (bmi(data.latest.value) ? ' · IMC ' + bmi(data.latest.value) : '') : 'sin registro'],
      ['Cambio de peso', data.baseline && data.latest ? (data.lost > 0 ? '−' : '+') + num.format(Math.abs(data.lost)) + ' kg (' + (data.lost > 0 ? '−' : '+') + num.format(Math.abs(data.pct)) + ' %)' : '—'],
    ];
    const dl = el('dl', null, 'report-facts');
    for (const [k, v] of facts) dl.append(el('dt', k), el('dd', v));

    page.append(el('h2', 'Evolución del peso'), dl, weightChart(data),
      el('p', 'Las líneas verticales marcan cada cambio de dosis.', 'report-note'));

    page.append(el('h2', 'Semanas en cada dosis'), table(['Dosis', 'Semanas (aplicaciones)', 'Desde', 'Hasta'],
      data.runs.map((r) => [mg(r.dose), String(r.count), fmtDate(r.from), fmtDate(r.to)])));

    const spending = table(['Plumas', 'Cantidad', 'Precio normal', 'Con Farmacard'], [
      ...data.bought.map((b) => ['Compra del ' + fmtDate(b.date) + (b.dose ? ' · ' + mg(b.dose) : '') + (b.real != null ? ' (importe pagado)' : ' (precio de referencia)') + (b.note ? ' · ' + b.note : ''),
        String(b.n), money(b.normal), money(b.farmacard)]),
      ...data.missing.map((m) => ['Wegovy ' + mg(m.dose) + ' sin compra registrada (estimado)', String(m.n), money(m.normal), money(m.farmacard)]),
      ['Total', String(data.totalPens), money(data.normal), money(data.farmacard)],
      ['Costo por kilo bajado', '', data.perKg ? money(data.perKg.normal) : '—', data.perKg ? money(data.perKg.farmacard) : '—']]);
    spending.classList.add('totals');
    page.append(el('h2', 'Gasto en medicación'), spending);
    page.append(el('p', 'Las compras registradas figuran con el importe efectivamente pagado (igual en ambas columnas). ' +
      'Las plumas usadas sin compra registrada se estiman a partir de las aplicaciones (1 pluma = 4 dosis semanales = 1 mes) ' +
      'con los precios de referencia. ' +
      'Precios de Farmashop Uruguay al ' + fmtDate(prices.date) + ', en pesos uruguayos.' +
      (data.unpriced ? ' ' + data.unpriced + ' pluma(s) sin precio disponible, no incluidas en el total.' : '') +
      (data.paid ? ' Total pagado según las compras registradas: ' + money(data.paid) + '.' : ''), 'report-note'));

    page.append(el('h2', 'Comparación de alternativas (dosis de mantenimiento)'), table(
      ['Opción', 'Costo mensual (normal / Farmacard)', 'Pérdida media en el ensayo', 'Costo por kg esperado*'],
      comparison(data.baseline?.value).map((o) => [o.name + ' (' + o.molecule + ')', money(o.monthly[0]) + ' / ' + money(o.monthly[1]),
        '−' + pct1.format(o.loss) + ' % a ' + o.weeks + ' semanas (' + o.trial + ')' + (o.kg ? ' ≈ ' + num.format(o.kg) + ' kg' : ''),
        o.perKg[0] == null ? '—' : money(o.perKg[0]) + ' / ' + money(o.perKg[1])])));
    page.append(el('p', '* Costo de ' + OPTIONS[0].weeks / DOSES_PER_PEN + ' (Wegovy) o ' + OPTIONS[1].weeks / DOSES_PER_PEN +
      ' (Mounjaro) plumas a precio de la dosis de mantenimiento, dividido por los kilos que representaría la pérdida media del ensayo ' +
      'sobre el peso inicial. No incluye la escalada de dosis. Las medias de los ensayos describen a las poblaciones estudiadas y no ' +
      'predicen el resultado individual. En el ensayo comparativo directo SURMOUNT-5 (72 semanas, dosis máxima tolerada), la ' +
      'tirzepatida logró −20,2 % y la semaglutida −13,7 %.', 'report-note'));

    const refs = el('ol', null, 'report-refs');
    for (const key of ['step1', 'surmount1', 'surmount5']) refs.append(el('li', REFS[key]));
    page.append(el('h2', 'Referencias'), refs);
    report.replaceChildren(page);
  }

  function openReport() {
    buildReport();
    document.body.classList.add('report-open');
    $('#treatmentReportBox').hidden = false;
    $('#treatmentReportBox').scrollTop = 0;
  }
  function closeReport() {
    document.body.classList.remove('report-open');
    $('#treatmentReportBox').hidden = true;
  }
  $('#tReportBtn')?.addEventListener('click', openReport);
  $('#tReportClose')?.addEventListener('click', closeReport);
  $('#tReportPrint')?.addEventListener('click', () => window.print());
  $('#tReportShare')?.addEventListener('click', async () => {
    // Comparte el resumen como página HTML (se abre en cualquier navegador o se imprime a PDF).
    const css = [...document.styleSheets].flatMap((s) => { try { return [...s.cssRules].map((r) => r.cssText); } catch { return []; } })
      .filter((t) => t.includes('report')).join('\n');
    const html = `<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">` +
      `<title>Resumen de tratamiento</title><style>body{margin:0;background:#fff}${css}</style>${$('#treatmentReport').outerHTML}</html>`;
    const file = new File([html], 'resumen-tratamiento-' + new Date().toLocaleDateString('sv') + '.html', { type: 'text/html' });
    try {
      if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], title: 'Resumen de tratamiento' });
      else {
        const a = el('a'); a.href = URL.createObjectURL(file); a.download = file.name; a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      }
    } catch { /* la persona canceló */ }
  });
})();
