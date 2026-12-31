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
    const used = [...needed];
    const latestDose = String(applications[applications.length - 1].value);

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
      // Así se sabe qué dosis pagó, para compararla con el precio de lista.
      const covered = [];
      for (let i = 0; i < n; i++) {
        const at = dose && needed.lastIndexOf(dose) >= 0 ? needed.lastIndexOf(dose) : needed.length - 1;
        covered.push(at >= 0 ? needed.splice(at, 1)[0] : (dose || latestDose));
      }
      const ref = (which) => {
        const values = covered.map((d) => price('Wegovy', d, which));
        return values.some((v) => v == null) ? null : values.reduce((a, b) => a + b, 0);
      };
      const list = ref(0), listFc = ref(1);
      return { date: e.date, n, dose, real, list, listFc, normal: real ?? list, farmacard: real ?? listFc, note: e.note || '' };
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

    // Costo estimado: todas las plumas usadas a precio de lista (normal y Farmacard).
    const listAll = (which) => {
      const values = used.map((d) => price('Wegovy', d, which));
      return { total: values.reduce((a, v) => a + (v ?? 0), 0), unpriced: values.filter((v) => v == null).length };
    };
    const estimate = { normal: listAll(0).total, farmacard: listAll(1).total, unpriced: listAll(0).unpriced, pens: used.length };
    // Costo real: lo pagado en compras registradas, y cuánto valían a precio de lista.
    const withReal = bought.filter((b) => b.real != null && b.list != null);
    const realList = withReal.reduce((a, b) => a + b.list, 0);
    const realPaidComparable = withReal.reduce((a, b) => a + b.real, 0);
    const discount = realList > 0 ? 1 - realPaidComparable / realList : null; // fracción ahorrada frente al precio normal
    const realPens = bought.filter((b) => b.real != null).reduce((a, b) => a + b.n, 0);

    // Ritmo: recta de mínimos cuadrados sobre los pesajes (kg por semana). Con menos de 2 semanas y 3 pesajes
    // no se calcula: al principio la bajada es más rápida (en parte agua) y el número engaña.
    const series = weights.filter((w) => !baseline || w.date >= baseline.date);
    const slope = (pts) => {
      const xs = pts.map((w) => daysBetween(pts[0].date, w.date)), ys = pts.map((w) => w.value);
      const mx = xs.reduce((a, b) => a + b, 0) / xs.length, my = ys.reduce((a, b) => a + b, 0) / ys.length;
      const sxy = xs.reduce((a, x, i) => a + (x - mx) * (ys[i] - my), 0), sxx = xs.reduce((a, x) => a + (x - mx) ** 2, 0);
      return sxx ? sxy / sxx * 7 : null;
    };
    const spanDays = series.length ? daysBetween(series[0].date, series[series.length - 1].date) : 0;
    const rate = series.length >= 3 && spanDays >= 14 ? slope(series) : null;
    // Para estimar la fecha de la meta: solo con 8 semanas de pesajes, y con el ritmo de las últimas 8 semanas.
    const recentSeries = series.filter((w) => series.length && daysBetween(w.date, series[series.length - 1].date) <= 56);
    const goalRate = spanDays >= 56 && recentSeries.length >= 3 ? slope(recentSeries) : null;

    // Proyecciones con la dosis actual.
    const monthly = { normal: price('Wegovy', latestDose, 0), farmacard: price('Wegovy', latestDose, 1) };
    monthly.real = discount != null && monthly.normal != null ? monthly.normal * (1 - discount) : null;
    const costFor = (pens) => ({
      normal: monthly.normal == null ? null : pens * monthly.normal,
      farmacard: monthly.farmacard == null ? null : pens * monthly.farmacard,
      real: monthly.real == null ? null : pens * monthly.real,
    });
    // Para plazos largos: seguir la escalada habitual (una pluma por dosis) hasta 2,4 mg y quedarse ahí.
    // Si una dosis no tiene precio cargado, se usa el de la dosis siguiente (y se avisa).
    const ladder = ['0.25', '0.5', '1', '1.7', '2.4'];
    const lastRun = runs[runs.length - 1];
    const ladderAt = ladder.indexOf(latestDose);
    let substituted = false;
    const pathCost = (pens) => {
      if (ladderAt < 0) return { ...costFor(pens), path: false };
      const first = lastRun.count >= DOSES_PER_PEN ? ladderAt + 1 : ladderAt;
      const sum = { normal: 0, farmacard: 0 };
      for (let i = 0; i < pens; i++) {
        let k = Math.min(first + i, ladder.length - 1);
        while (k < ladder.length - 1 && price('Wegovy', ladder[k], 0) == null) { k++; substituted = true; }
        sum.normal += price('Wegovy', ladder[k], 0) ?? 0;
        sum.farmacard += price('Wegovy', ladder[k], 1) ?? 0;
      }
      return { normal: sum.normal, farmacard: sum.farmacard, real: discount != null ? sum.normal * (1 - discount) : null, path: first < ladder.length - 1 };
    };
    const goalEntry = upTo.filter((e) => e.kind === 'meta' && e.measures?.Indicador === 'Peso (kg)')
      .sort((a, b) => b.date.localeCompare(a.date) || (b.created || 0) - (a.created || 0))[0];
    const goal = Number(goalEntry?.measures?.['Valor objetivo']) || null;
    const weeksSoFar = daysBetween(start, day) / 7;
    let toGoal = null;
    if (goal && latest && latest.value > goal) {
      if (goalRate < 0) {
        const weeksLeft = (latest.value - goal) / -goalRate;
        const date = new Date(parseKey(latest.date)); date.setDate(date.getDate() + Math.round(weeksLeft * 7));
        const pens = Math.ceil(weeksLeft / DOSES_PER_PEN);
        // Más allá de la semana 68 no se estima: no hay datos que respalden un ritmo sostenido tanto tiempo.
        toGoal = weeksSoFar + weeksLeft > 68 ? { goal, beyond: true }
          : { goal, weeks: weeksLeft, date: date.toLocaleDateString('sv'), pens, cost: pathCost(pens) };
      } else toGoal = { goal, pending: true };
    }
    // Semana 68: escenario del ensayo (si respondiera como la media de STEP 1), no una extrapolación del ritmo propio.
    let atWeek68 = null;
    if (baseline && weeksSoFar < 68) {
      const kg = baseline.value * (1 - 0.149);
      atWeek68 = { kg, pct: 14.9, pens: Math.ceil((68 - weeksSoFar) / DOSES_PER_PEN) };
      atWeek68.cost = pathCost(atWeek68.pens);
    }

    return {
      estimate, discount, realPens, realList, realPaidComparable, rate, monthly, latestDose, toGoal, atWeek68, costFor, substituted,
      day, start, applications, weights, baseline, latest, height, lost, runs, bought, missing, boughtPens, missingPens, totalPens,
      normal, farmacard, unpriced, paid,
      pct: baseline && lost ? lost / baseline.value * 100 : 0,
      weeks: Math.floor(daysBetween(start, day) / 7) + 1,
      days: daysBetween(start, day) + 1,
      perKg: lost > 0.1 ? {
        normal: normal / lost, farmacard: farmacard / lost,
        listNormal: estimate.normal / lost, listFc: estimate.farmacard / lost,
      } : null,
      perWeek: { normal: normal / Math.max(1, applications.length), farmacard: farmacard / Math.max(1, applications.length) },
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

  // "10 días (2.ª semana)" al principio; "22 semanas (152 días)" después.
  const durationText = (days) => days < 28
    ? days + (days === 1 ? ' día' : ' días') + ' (' + Math.ceil(days / 7) + '.ª semana)'
    : Math.floor(days / 7) + ' semanas (' + days + ' días)';

  /* ---------- Indicadores y proyecciones (tarjeta y resumen) ---------- */

  const pctWhole = (fraction) => Math.round(fraction * 100) + ' %';
  const signedKg = (kg) => (kg > 0 ? '−' : '+') + num.format(Math.abs(kg)) + ' kg';

  function indicatorRows(d) {
    const rows = [];
    if (d.baseline && d.latest) rows.push(['Kilos bajados', signedKg(d.lost) + ' (' + num.format(Math.abs(d.pct)) + ' %) desde ' + num.format(d.baseline.value) + ' kg el ' + fmtDate(d.baseline.date)]);
    const num2 = new Intl.NumberFormat('es-UY', { maximumFractionDigits: 2 });
    if (d.rate == null && d.baseline) rows.push(['Ritmo', 'Se calcula con al menos 3 pesajes en 2 semanas']);
    if (d.rate != null) rows.push(['Ritmo (recta de tus pesajes)', (d.rate < 0 ? '−' : '+') + num2.format(Math.abs(d.rate)) + ' kg por semana (≈ ' + (d.rate < 0 ? '−' : '+') + num.format(Math.abs(d.rate) * 52 / 12) + ' kg por mes)']);
    if (d.perKg) {
      rows.push(['Costo por kilo con tu gasto real', money(d.perKg.normal) + (d.missingPens ? ' (' + money(d.perKg.farmacard) + ' si lo no registrado fue con Farmacard)' : '')]);
      rows.push(['Costo por kilo a precio de lista', money(d.perKg.listNormal) + ' normal · ' + money(d.perKg.listFc) + ' Farmacard']);
    }
    rows.push(['Costo por semana de tratamiento', money(d.perWeek.normal) + (d.missingPens ? ' (' + money(d.perWeek.farmacard) + ' con Farmacard en lo no registrado)' : '')]);
    if (d.discount != null) rows.push(['Ahorro en tus compras', money(d.realList - d.realPaidComparable) + ' frente al precio normal (' + pctWhole(d.discount) + ' de descuento promedio)']);
    rows.push(['Compras registradas', d.realPens + ' de ' + d.estimate.pens + ' plumas usadas']);
    return rows;
  }

  function projectionRows(d) {
    const fmt = (c) => [money(c.normal), money(c.farmacard), c.real == null ? '—' : money(c.real)];
    const rows = [['Próximo mes (1 pluma de ' + mg(d.latestDose) + ')', ...fmt(d.costFor(1))]];
    if (d.toGoal?.cost) rows.push(['Hasta tu meta de ' + num.format(d.toGoal.goal) + ' kg (≈ ' + Math.ceil(d.toGoal.weeks) + ' semanas, ' + d.toGoal.pens + ' plumas, ~' + fmtDate(d.toGoal.date) + ')', ...fmt(d.toGoal.cost)]);
    if (d.atWeek68) rows.push(['Hasta la semana 68 (duración de STEP 1, ' + d.atWeek68.pens + ' plumas' +
      (d.atWeek68.cost.path ? ', subiendo la dosis hasta 2,4 mg' : '') + ')', ...fmt(d.atWeek68.cost)]);
    return rows;
  }

  function projectionNote(d) {
    const parts = [];
    if (d.atWeek68) parts.push('Semana 68: si tu respuesta fuera como la media de STEP 1 (−14,9 %), pesarías ≈ ' + num.format(d.atWeek68.kg) +
      ' kg. Es un escenario del ensayo, no una extrapolación de tu ritmo.');
    if (d.toGoal?.pending) parts.push('La fecha para tu meta se estima cuando haya al menos 8 semanas de pesajes con tendencia de bajada.');
    if (d.toGoal?.beyond) parts.push('Al ritmo de las últimas 8 semanas, tu meta quedaría más allá de la semana 68, así que no se estima una fecha.');
    if (d.discount == null) parts.push('"Con tu descuento" se calcula cuando haya compras registradas con importe pagado.');
    else parts.push('"Con tu descuento" aplica el descuento promedio de tus compras registradas; una oferta puntual puede no repetirse.');
    parts.push('La bajada suele ser más rápida al principio y enlentecerse después. "Próximo mes" usa la dosis actual; los plazos largos siguen la escalada habitual (una pluma por dosis) hasta 2,4 mg.' +
      (d.substituted ? ' Las dosis sin precio cargado se estiman con el precio de la dosis siguiente.' : ''));
    return parts.join(' ');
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

    $('#tStart').textContent = 'Desde el ' + fmtDate(data.start) + ' · ' + durationText(data.days) + ' · ' +
      data.applications.length + (data.applications.length === 1 ? ' aplicación' : ' aplicaciones');
    const pl = (n) => n + (n === 1 ? ' pluma' : ' plumas');
    $('#tReal').textContent = data.realPens ? money(data.paid) : '—';
    $('#tRealSub').textContent = data.realPens
      ? pl(data.realPens) + ' con compra registrada' + (data.discount != null ? ' · ' + pctWhole(data.discount) + ' menos que el precio normal' : '')
      : 'Registra tus compras con el importe pagado.';
    $('#tEst').textContent = money(data.estimate.normal);
    $('#tEstFc').textContent = money(data.estimate.farmacard);
    $('#tEstSub').textContent = pl(data.estimate.pens) + ' usadas (4 aplicaciones = 1 pluma)' +
      (data.estimate.unpriced ? ' · ' + data.estimate.unpriced + ' sin precio cargado' : '');
    $('#tMixed').textContent = data.missingPens && data.realPens
      ? 'Gasto total probable: lo pagado + ' + pl(data.missingPens) + ' sin compra registrada = ' + money(data.normal) +
        ' (o ' + money(data.farmacard) + ' si esas fueron con Farmacard).'
      : '';
    $('#tIndicators').replaceChildren(...indicatorRows(data).map(([k, v]) => {
      const tr = el('tr'), th = el('th', k); th.scope = 'row';
      tr.append(th, el('td', v));
      return tr;
    }));
    // En el teléfono, cada proyección en su propio bloque: título y los tres montos debajo.
    const heads = ['Lista', 'Farmacard', data.discount != null ? 'Con tu descuento (' + pctWhole(data.discount) + ')' : 'Con tu descuento'];
    $('#tProjections').replaceChildren(...projectionRows(data).map(([k, ...vals]) => {
      const li = el('li');
      const grid = el('div', null, 't-proj-vals');
      vals.forEach((v, i) => { const cell = el('div'); cell.append(el('small', heads[i]), el('b', v)); grid.append(cell); });
      li.append(el('strong', k), grid);
      return li;
    }));
    $('#tProjNote').textContent = projectionNote(data);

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
    last = { entries: e.detail.entries, day: e.detail.selectedDay, describe: e.detail.describe, label: e.detail.label };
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

  /* ---------- Resumen de los datos de salud registrados ---------- */

  const avg = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
  const fmtN = (v, d = 1) => new Intl.NumberFormat('es-UY', { maximumFractionDigits: d }).format(v);

  // Una fila por dato: días con registro, promedio en todo el período y en las últimas 4 semanas,
  // rango y último valor. Los días sin registro no cuentan (no se rellenan con ceros).
  function healthSummary(entries, from, to) {
    const inRange = entries.filter((e) => e.date >= from && e.date <= to);
    const recentFrom = (() => { const d = parseKey(to); d.setDate(d.getDate() - 27); return d.toLocaleDateString('sv'); })();
    const series = new Map(); // nombre -> [{date, value}]
    const add = (name, date, value) => {
      if (value == null || value === '' || !Number.isFinite(Number(value))) return;
      if (!series.has(name)) series.set(name, []);
      series.get(name).push({ date, value: Number(value) });
    };
    // Totales por día para lo que se suma en el día.
    const daily = (kind, name) => {
      const byDay = new Map();
      for (const e of inRange.filter((x) => x.kind === kind && x.value != null)) byDay.set(e.date, (byDay.get(e.date) || 0) + Number(e.value));
      for (const [date, v] of byDay) add(name, date, v);
    };
    // kcal: solo días completos (marcados así, o con desayuno, almuerzo y cena anotados). Un día con un solo
    // desayuno no es un "promedio de ingesta diaria".
    const foodDays = new Map();
    for (const e of inRange.filter((x) => x.kind === 'comida')) {
      const dayInfo = foodDays.get(e.date) || { kcal: 0, counted: 0, meals: new Set() };
      if (e.value != null) { dayInfo.kcal += Number(e.value); dayInfo.counted++; }
      if (e.meal) dayInfo.meals.add(e.meal);
      foodDays.set(e.date, dayInfo);
    }
    const marked = new Set(inRange.filter((x) => x.kind === 'completo').map((x) => x.date));
    let partialFoodDays = 0;
    for (const [date, info] of foodDays) {
      const full = marked.has(date) || ['Desayuno', 'Almuerzo', 'Cena'].every((m) => info.meals.has(m));
      if (full && info.counted) add('Energía (kcal por día, solo días completos)', date, info.kcal);
      else partialFoodDays++;
    }
    daily('agua', 'Agua (vasos por día)');
    daily('cafe', 'Café (tazas por día)');
    for (const e of inRange) {
      if (e.kind === 'pasos') add('Pasos por día', e.date, e.value);
      if (e.kind === 'sueno') add('Sueño (h)', e.date, e.value);
      if (e.kind === 'presion') { add('Presión sistólica (mmHg)', e.date, e.value); add('Presión diastólica (mmHg)', e.date, e.diastolic); }
      // Escalas y medidas de los registros clínicos (apetito, digestión, ánimo, dolor, reacciones…).
      for (const [key, value] of Object.entries(e.measures || {})) {
        if (['Lote', 'Importe pagado', 'Valor objetivo', 'Cantidad de plumas', 'Dosis de la pluma (mg)', 'Dosis restantes en la pluma', 'Resultado'].includes(key)) continue;
        if (typeof value === 'number' || (/^\d+([.,]\d+)?$/.test(String(value)))) {
          // El dolor y la movilidad se separan por zona: no se promedian lumbar y rodillas juntas.
          const zone = e.kind === 'movilidad' && e.measures?.['Zona del dolor']
            ? ' (' + String(e.measures['Zona del dolor']).trim().replace(/^./, (c) => c.toUpperCase()) + ')' : '';
          add((last.label ? last.label(e.kind) : e.kind) + zone + ': ' + key, e.date, String(value).replace(',', '.'));
        }
      }
    }
    const stats = new Map();
    const rows = [...series].map(([name, pts]) => {
      pts.sort((a, b) => a.date.localeCompare(b.date));
      const recent = pts.filter((p) => p.date >= recentFrom).map((p) => p.value);
      const values = pts.map((p) => p.value);
      const lastPt = pts[pts.length - 1];
      stats.set(name, { days: new Set(pts.map((p) => p.date)).size, avg: avg(values), recent: recent.length ? avg(recent) : null,
        min: Math.min(...values), max: Math.max(...values), last: lastPt, n: pts.length });
      return [name, String(new Set(pts.map((p) => p.date)).size), fmtN(avg(values)), recent.length ? fmtN(avg(recent)) : '—',
        fmtN(Math.min(...values)) + ' – ' + fmtN(Math.max(...values)), fmtN(lastPt.value) + ' (' + fmtDate(lastPt.date) + ')'];
    });

    // Lo que no es número: laboratorio, eventos clínicos y otra medicación.
    const labs = inRange.filter((e) => e.kind === 'laboratorio').map((e) => [fmtDate(e.date),
      [e.measures?.['Análisis'], [e.measures?.Resultado, e.measures?.Unidad].filter(Boolean).join(' '),
        e.measures?.['Intervalo de referencia del laboratorio'] ? 'ref. ' + e.measures['Intervalo de referencia del laboratorio'] : ''].filter(Boolean).join(' · ')]);
    const events = inRange.filter((e) => e.kind === 'evento').map((e) => [fmtDate(e.date),
      [e.measures?.['Tipo de evento'], e.measures?.['Descripción'], e.note].filter(Boolean).join(' · ')]);
    const meds = inRange.filter((e) => e.kind === 'medicacion').map((e) => [fmtDate(e.date),
      [e.drug, e.action, e.value != null ? fmtN(e.value, 2) + ' mg' : '', e.frequency].filter(Boolean).join(' · ')]);
    const reactions = inRange.filter((e) => e.kind === 'wegovy' && e.measures?.['Reacción observada']).map((e) => [fmtDate(e.date),
      [mg(e.value), e.measures['Reacción observada'], e.measures['Intensidad de la reacción (0–10)'] != null ? 'intensidad ' + e.measures['Intensidad de la reacción (0–10)'] + '/10' : ''].filter(Boolean).join(' · ')]);
    const journal = inRange.filter((e) => e.kind === 'diario' && e.note).sort((a, b) => a.date.localeCompare(b.date))
      .map((e) => [fmtDate(e.date), e.note]);
    return { rows, stats, labs, events, meds, reactions, journal, partialFoodDays, count: inRange.length, recentFrom };
  }

  /* ---------- Resumen narrativo (para leer sin tablas) ---------- */

  function narrative(d, h, activity) {
    const paragraphs = [];
    const list = (items) => items.length <= 1 ? items.join('') : items.slice(0, -1).join(', ') + ' y ' + items[items.length - 1];
    const weeksWord = (n) => n + (n === 1 ? ' semana' : ' semanas');
    const stat = (re) => [...h.stats].find(([name]) => re.test(name))?.[1];
    // Promedio con su unidad y, si cambió, el de las últimas 4 semanas al final: "6.050 pasos por día (6.800 en las últimas 4 semanas)".
    const both = (st, digits = 1, unit = '') => fmtN(st.avg, digits) + unit +
      (st.recent != null && Math.abs(st.recent - st.avg) >= 0.05 * Math.max(1, Math.abs(st.avg))
        ? ' (' + fmtN(st.recent, digits) + ' en las últimas 4 semanas)' : '');
    const bmi = (kg) => d.height ? ', IMC ' + num.format(kg / (d.height.value / 100) ** 2) : '';

    // Tratamiento y escalada.
    const steps = d.runs.map((r, i) => i === d.runs.length - 1
      ? mg(r.dose) + ' desde el ' + fmtDate(r.from) + ' (' + r.count + (r.count === 1 ? ' aplicación' : ' aplicaciones') + ' hasta ahora)'
      : mg(r.dose) + ' durante ' + weeksWord(r.count));
    const gap = d.weeks - d.applications.length;
    paragraphs.push('Inició Wegovy (semaglutida) el ' + fmtDate(d.start) + ' y al ' + fmtDate(d.day) + ' lleva ' + durationText(d.days) +
      ' de tratamiento, con ' + d.applications.length + (d.applications.length === 1 ? ' aplicación registrada' : ' aplicaciones registradas') +
      '. Dosis: ' + list(steps) + '.' +
      (gap > 0 ? ' No hay aplicación registrada en ' + weeksWord(gap) + ' del período.' : ''));

    // Peso.
    if (d.baseline && d.latest && d.latest !== d.baseline) {
      let text = 'El peso pasó de ' + num.format(d.baseline.value) + ' kg (' + fmtDate(d.baseline.date) + bmi(d.baseline.value) + ') a ' +
        num.format(d.latest.value) + ' kg (' + fmtDate(d.latest.date) + bmi(d.latest.value) + '): ' +
        (d.lost > 0 ? 'bajó ' : 'subió ') + num.format(Math.abs(d.lost)) + ' kg, un ' + num.format(Math.abs(d.pct)) + ' % ' + (d.lost > 0 ? 'menos' : 'más') + '.';
      if (d.rate != null) text += ' El ritmo promedio fue de ' + new Intl.NumberFormat('es-UY', { maximumFractionDigits: 2 }).format(Math.abs(d.rate)) +
        ' kg por semana' + (d.rate < 0 ? ' de bajada' : ' de suba') + '.';
      text += ' Como referencia, en el ensayo STEP 1 la pérdida media con 2,4 mg fue de 14,9 % a las 68 semanas.';
      if (d.rate == null) text += ' Todavía no hay pesajes suficientes (al menos 3 en 2 semanas) para calcular un ritmo.';
      if (d.toGoal?.cost) text += ' Al ritmo de las últimas 8 semanas, llegaría a su meta de ' + num.format(d.toGoal.goal) + ' kg hacia ' +
        new Intl.DateTimeFormat('es-UY', { month: 'long', year: 'numeric' }).format(parseKey(d.toGoal.date)) + ' (estimación orientativa).';
      paragraphs.push(text);
    } else {
      paragraphs.push('No hay pesajes suficientes en el período para describir la evolución del peso.');
    }

    // Tolerancia: reacciones y escalas digestivas o de apetito.
    const tol = [];
    if (h.reactions.length) tol.push('Registró ' + h.reactions.length + (h.reactions.length === 1 ? ' reacción' : ' reacciones') +
      ' después de aplicaciones: ' + list(h.reactions.map(([date, detail]) => detail + ' (' + date + ')')) + '.');
    const scales = [[/Náuseas/, 'náuseas'], [/Vómitos/, 'vómitos por día con registro'], [/Hambre física/, 'hambre física'],
      [/food noise/, 'pensamientos sobre comida'], [/Antojos/, 'antojos'], [/Obligación percibida/, 'obligación percibida de comer'],
      [/Cólicos/, 'cólicos']];
    const scaleText = scales.map(([re, label]) => {
      const st = stat(re);
      return st ? label + ' ' + both(st, 1, /Vómitos/.test(re.source) ? '' : '/10') : null;
    }).filter(Boolean);
    if (scaleText.length) tol.push('En las escalas que anotó (promedio de los días con registro): ' + list(scaleText) + '.');
    // Tolerancia digestiva: el último valor importa más que el promedio.
    const digest = [];
    const reflux = stat(/Reflujo/);
    if (reflux) digest.push('reflujo nocturno ' + fmtN(reflux.last.value) + '/10 en el último registro (' + fmtDate(reflux.last.date) +
      '; promedio ' + fmtN(reflux.avg) + '/10)');
    const bristol = stat(/Bristol/);
    if (bristol) {
      const v = bristol.last.value;
      const meaning = v <= 2 ? 'heces duras, compatible con estreñimiento' : v <= 4 ? 'dentro de lo habitual' : v === 5 ? 'heces blandas' : 'heces líquidas';
      digest.push('escala de Bristol ' + fmtN(v, 0) + ' en el último registro (' + fmtDate(bristol.last.date) + ', ' + meaning + ')' +
        (bristol.n > 1 ? '; rango ' + fmtN(bristol.min, 0) + ' a ' + fmtN(bristol.max, 0) : ''));
    }
    if (digest.length) tol.push('Tolerancia digestiva: ' + list(digest) + '.');
    paragraphs.push(tol.length ? tol.join(' ') : 'No registró reacciones ni síntomas digestivos en este período.');

    // Hábitos y signos.
    const habits = [];
    const kcal = stat(/^Energía \(kcal/), water = stat(/^Agua/), sleep = stat(/^Sueño/), stepsSt = stat(/^Pasos/);
    if (kcal) habits.push('una ingesta de ' + both(kcal, 0, ' kcal por día') + ' en ' + kcal.days + (kcal.days === 1 ? ' día completo' : ' días completos') +
      (h.partialFoodDays ? ' (' + h.partialFoodDays + (h.partialFoodDays === 1 ? ' día' : ' días') + ' con comidas parciales no se promedian)' : ''));

    if (water) habits.push(both(water, 1, ' vasos de agua por día'));
    if (sleep) habits.push(both(sleep, 1, ' horas de sueño'));
    if (stepsSt) habits.push(both(stepsSt, 0, ' pasos por día'));
    const sys = stat(/sistólica/), dia = stat(/diastólica/), hr = stat(/Frecuencia cardíaca/);
    let signs = '';
    if (sys && dia) signs = ' Presión arterial promedio ' + fmtN(sys.avg, 0) + '/' + fmtN(dia.avg, 0) + ' mmHg en ' + sys.n +
      (sys.n === 1 ? ' medición' : ' mediciones') + '; la última, ' + fmtN(sys.last.value, 0) + '/' + fmtN(dia.last.value, 0) + ' mmHg el ' + fmtDate(sys.last.date) + '.';
    if (hr) signs += ' Frecuencia cardíaca promedio ' + fmtN(hr.avg, 0) + ' lpm.';
    const partialOnly = !kcal && h.partialFoodDays
      ? ' Anotó comidas en ' + h.partialFoodDays + (h.partialFoodDays === 1 ? ' día' : ' días') +
        ', pero ninguno está completo (marcado así o con desayuno, almuerzo y cena), así que no se calcula una ingesta diaria.' : '';
    if (habits.length || signs || partialOnly) paragraphs.push(((habits.length ? 'En promedio registró ' + list(habits) + '.' : '') + partialOnly + signs).trim());

    // Dolor y caminatas.
    if (activity) paragraphs.push(activity);

    // Otra información clínica.
    const other = [];
    if (h.meds.length) other.push('Otra medicación: ' + list(h.meds.map(([date, detail]) => detail + ' (' + date + ')')) + '.');
    if (h.labs.length) other.push('Laboratorio: ' + list(h.labs.map(([date, detail]) => detail + ' (' + date + ')')) + '.');
    if (h.events.length) other.push('Eventos: ' + list(h.events.map(([date, detail]) => detail + ' (' + date + ')')) + '.');
    if (h.journal.length) other.push('Escribió ' + h.journal.length + (h.journal.length === 1 ? ' resumen' : ' resúmenes') +
      ' de cómo fue su día, con sus propias palabras; están en la sección "Mi día".');
    if (other.length) paragraphs.push(other.join(' '));

    // Costo.
    let cost = d.realPens
      ? 'Pagó ' + money(d.paid) + ' por ' + d.realPens + (d.realPens === 1 ? ' pluma' : ' plumas') + ' con compra registrada' +
        (d.discount != null ? ' (' + pctWhole(d.discount) + ' menos que el precio normal)' : '') + '. '
      : 'No hay compras registradas con importe. ';
    cost += 'Sumando a precio de lista las plumas usadas sin compra registrada, el gasto total estimado es de ' + money(d.normal) + '.';
    if (d.perKg) cost += ' Eso equivale a ' + money(d.perKg.normal) + ' por kilo bajado.';
    if (d.monthly.normal != null) cost += ' Con la dosis actual (' + mg(d.latestDose) + '), un mes de tratamiento cuesta ' + money(d.monthly.normal) +
      ' a precio normal o ' + money(d.monthly.farmacard) + ' con Farmacard.';
    paragraphs.push(cost);
    return paragraphs;
  }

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

  /* ---------- Pasos, dolor, sueño y caminatas ---------- */

  // Un valor por día en todo el período. Los días sin registro quedan vacíos.
  function dailyChart(serie, data) {
    const W = 640, H = 168, L = 46, R = 14, T = 16, B = 26, n = serie.dias.length, slot = (W - L - R) / n;
    const values = [...serie.puntos.values()], top = serie.dominio ? serie.dominio[1] : Math.max(1, ...values);
    // Escala con marcas redondas que incluye el valor más alto.
    const raw = top / 4, mag = 10 ** Math.floor(Math.log10(raw)), tick = serie.dominio ? 2 : [1, 2, 2.5, 5, 10].map((k) => k * mag).find((k) => k >= raw);
    const hi = Math.ceil(top / tick) * tick;
    const x = (i) => L + slot * (i + 0.5), y = (v) => T + (H - T - B) * (1 - v / hi);
    const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, class: 'report-chart', role: 'img', 'aria-label': serie.nombre + ' por día, del ' + fmtDate(serie.dias[0]) + ' al ' + fmtDate(serie.dias[n - 1]) });
    for (let v = 0; v <= hi + 1e-9; v += tick) {
      svg.append(svgEl('line', { x1: L, x2: W - R, y1: y(v), y2: y(v), class: 'grid' }));
      svg.append(svgEl('text', { x: L - 6, y: y(v) + 4, 'text-anchor': 'end', class: 'tick' }, fmtN(v)));
    }
    const at = serie.dias.map((f, i) => [f, i, serie.puntos.get(f)]).filter(([, , v]) => v !== undefined);
    if (serie.tipo === 'barras') {
      const w = Math.max(0.8, Math.min(22, slot * 0.72));
      for (const [, i, v] of at) if (v > 0) svg.append(svgEl('rect', { x: (x(i) - w / 2).toFixed(1), y: y(v).toFixed(1), width: w.toFixed(1), height: (y(0) - y(v)).toFixed(1), class: 'bar' }));
    } else {
      if (at.length > 1) svg.append(svgEl('polyline', { points: at.map(([, i, v]) => x(i).toFixed(1) + ',' + y(v).toFixed(1)).join(' '), class: 'curve' }));
      for (const [, i, v] of at) svg.append(svgEl('circle', { cx: x(i).toFixed(1), cy: y(v).toFixed(1), r: 3, class: 'dot' }));
    }
    for (const r of data.runs) {
      const i = serie.dias.indexOf(r.from);
      if (i < 0) continue;
      svg.append(svgEl('line', { x1: L + slot * i, x2: L + slot * i, y1: T, y2: H - B, class: 'dose-line' }), svgEl('text', { x: L + slot * i + 3, y: T - 4, class: 'dose-label' }, mg(r.dose)));
    }
    svg.append(svgEl('text', { x: L, y: H - 8, class: 'tick' }, fmtDate(serie.dias[0])), svgEl('text', { x: W - R, y: H - 8, 'text-anchor': 'end', class: 'tick' }, fmtDate(serie.dias[n - 1])));
    return svg;
  }

  // Reúne lo que muestra la app en Caminar y Resumen, para el período del tratamiento.
  function activityData(data) {
    const act = window.FocoPanel?.paraInforme?.(data.start, data.day);
    if (!act || !window.FocoEvolucion) return null;
    const series = Object.fromEntries(window.FocoEvolucion.reunir({ entradas: last.entries, dias: act.dias, dolor: act.dolor }).map((s) => [s.id, s]));
    const zones = new Map();
    for (const f of series.dolor.puntos.keys()) for (const z of act.dolor.get(f)) if (z.zona) zones.set(z.zona, [...(zones.get(z.zona) || []), z.valor]);
    return { ...act, series, zones: [...zones].sort((a, b) => b[1].length - a[1].length) };
  }
  // El resumen de salud usa los mismos pasos que se ven en la app; hoy, que está incompleto, no cuenta.
  const withSteps = (entries, act) => (!act ? entries : [...entries.filter((e) => e.kind !== 'pasos'),
    ...act.dias.filter((d) => d.pasos !== null && !d.parcial).map((d) => ({ kind: 'pasos', date: d.fecha, value: d.pasos }))]);

  const dayCount = (n) => n + (n === 1 ? ' día' : ' días');
  const painText = (list) => (!list.length ? 'sin dolor' : list.map((z) => z.zona + ' ' + z.valor).join(', '));
  function activityNarrative(act) {
    if (!act) return null;
    const out = [], { dolor } = act.series, walks = act.caminatas;
    if (dolor.puntos.size) {
      const xs = [...dolor.puntos.values()], zero = xs.filter((v) => v === 0).length;
      out.push('Registró su dolor en ' + dayCount(xs.length) + ': el máximo del día promedió ' + fmtN(avg(xs)) + '/10 (rango ' + fmtN(Math.min(...xs)) + ' a ' + fmtN(Math.max(...xs)) + ')' +
        (zero ? ', con ' + dayCount(zero) + ' sin dolor' : '') + '.' +
        (act.zones.length ? ' Por zona: ' + act.zones.slice(0, 4).map(([z, v]) => z.toLowerCase() + ' ' + fmtN(avg(v)) + '/10 (' + dayCount(v.length) + ')').join(', ') + '.' : ''));
    }
    if (walks.length) {
      const minutes = walks.reduce((t, w) => t + w.minutos, 0), stopped = walks.filter((w) => w.motivo === 'Dolor').length;
      out.push('Anotó ' + walks.length + (walks.length === 1 ? ' caminata' : ' caminatas') + ', de ' + fmtN(minutes / walks.length, 0) + ' minutos en promedio' +
        (stopped ? '; en ' + stopped + ' paró por dolor' : '') + '.');
    }
    return out.length ? out.join(' ') : null;
  }
  function activitySections(act, data) {
    if (!act) return [];
    const out = [], { pasos, dolor, sueno } = act.series;
    const charts = [
      [pasos, 'Pasos por día', () => {
        const from = new Map();
        for (const d of act.dias) if (d.pasos !== null) from.set(act.origenes[d.origen], (from.get(act.origenes[d.origen]) || 0) + 1);
        return (pasos.media === null ? 'Solo hay datos de hoy, que está incompleto.' : 'Media de ' + fmtN(pasos.media, 0) + ' pasos en ' + dayCount(pasos.contados) + ' completos.') +
          ' Origen: ' + [...from].map(([o, n]) => o + ' (' + dayCount(n) + ')').join(', ') + '.';
      }],
      [dolor, 'Dolor máximo del día (0 a 10)', () => 'Media de ' + fmtN(dolor.media) + '/10 en ' + dayCount(dolor.contados) + ' con registro. Incluye lo anotado en el diario y en las caminatas.'],
      [sueno, 'Sueño (horas)', () => 'Media de ' + fmtN(sueno.media) + ' h en ' + dayCount(sueno.contados) + ' con registro.'],
    ].filter(([s]) => s.puntos.size);
    if (charts.length) {
      out.push(el('h2', 'Evolución de pasos, dolor y sueño'), el('p', 'Los espacios vacíos son días sin registro, no ceros. Las líneas verticales marcan cada cambio de dosis. Las gráficas describen lo registrado; no indican causas.', 'report-note'));
      for (const [serie, titleText, note] of charts) out.push(el('h3', titleText), dailyChart(serie, data), el('p', note(), 'report-note'));
    }
    if (act.caminatas.length) {
      out.push(el('h2', 'Caminatas (' + act.caminatas.length + ')'), table(['Fecha', 'Duración', 'Dolor', 'Notas'],
        act.caminatas.map((w) => [fmtDate(w.fecha), fmtN(w.minutos) + ' min' + (w.metros ? ', ' + fmtN(w.metros, 0) + ' m' : ''),
          [['Durante', w.dolor.durante], ['Después', w.dolor.despues], ['Al día siguiente', w.dolor.diaSiguiente]].filter(([, l]) => l !== null).map(([t, l]) => t + ': ' + painText(l)).join('. ') || 'Sin registrar',
          [w.motivo && 'Paró por: ' + w.motivo.toLowerCase(), w.terreno, w.nota].filter(Boolean).join(' · ') || '—'])));
    }
    return out;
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
      ['Inicio del tratamiento', fmtDate(data.start) + ' (' + durationText(data.days) + ' al ' + fmtDate(data.day) + ')'],
      ['Aplicaciones registradas', String(data.applications.length)],
      ['Peso inicial', data.baseline ? num.format(data.baseline.value) + ' kg (' + fmtDate(data.baseline.date) + ')' + (bmi(data.baseline.value) ? ' · IMC ' + bmi(data.baseline.value) : '') : 'sin registro'],
      ['Peso actual', data.latest ? num.format(data.latest.value) + ' kg (' + fmtDate(data.latest.date) + ')' + (bmi(data.latest.value) ? ' · IMC ' + bmi(data.latest.value) : '') : 'sin registro'],
      ['Cambio de peso', data.baseline && data.latest ? (data.lost > 0 ? '−' : '+') + num.format(Math.abs(data.lost)) + ' kg (' + (data.lost > 0 ? '−' : '+') + num.format(Math.abs(data.pct)) + ' %)' : '—'],
    ];
    const dl = el('dl', null, 'report-facts');
    for (const [k, v] of facts) dl.append(el('dt', k), el('dd', v));

    // Lo primero que se lee: un resumen en prosa. Las tablas quedan como respaldo.
    const act = activityData(data);
    const health = healthSummary(withSteps(last.entries, act), data.start, data.day);
    health.count = last.entries.filter((e) => e.date >= data.start && e.date <= data.day).length + (act?.caminatas.length || 0);
    page.append(el('h2', 'Resumen'), ...narrative(data, health, activityNarrative(act)).map((t) => el('p', t, 'report-prose')),
      el('p', 'Datos registrados por la paciente en la app; los días sin registro no se cuentan. El detalle está en las tablas que siguen.', 'report-note'));

    page.append(el('h2', 'Evolución del peso'), dl, weightChart(data),
      el('p', 'Las líneas verticales marcan cada cambio de dosis.', 'report-note'), ...activitySections(act, data));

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

    const realVsList = table(['Gasto', 'Precio normal', 'Con Farmacard'], [
      ['Costo real: compras registradas (' + data.realPens + ' plumas)', data.realPens ? money(data.paid) : '—', data.realPens ? money(data.paid) : '—'],
      ['Costo estimado a precio de lista (' + data.estimate.pens + ' plumas usadas)', money(data.estimate.normal), money(data.estimate.farmacard)],
    ]);
    page.append(el('h2', 'Costo real y costo estimado'), realVsList);
    const ind = table(['Indicador', 'Valor'], indicatorRows(data));
    page.append(el('h2', 'Indicadores'), ind);
    const proj = table(['Proyección con la dosis actual', 'Lista', 'Farmacard', data.discount != null ? 'Con tu descuento (' + pctWhole(data.discount) + ')' : 'Con tu descuento'], projectionRows(data));
    page.append(el('h2', 'Proyecciones'), proj, el('p', projectionNote(data), 'report-note'));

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

    // Datos de salud registrados en el mismo período (desde el inicio del tratamiento).
    page.append(el('h2', 'Resumen de mis registros de salud'),
      el('p', 'Del ' + fmtDate(data.start) + ' al ' + fmtDate(data.day) + ' · ' + health.count + ' registros. Los promedios usan solo los días con registro; "últimas 4 semanas" desde el ' + fmtDate(health.recentFrom) + '.', 'report-note'));
    const estimated = last.entries.filter((e) => e.estimado && e.date >= data.start && e.date <= data.day).length;
    if (estimated) page.append(el('p', estimated + (estimated === 1 ? ' registro tiene valores estimados' : ' registros tienen valores estimados') + ' por la app a partir de palabras de su diario (por ejemplo, «mucho» = 8) y revisados por ella; no son números que haya dicho. En el anexo figuran como «Estimado del texto».', 'report-note'));
    if (health.rows.length) page.append(table(['Dato', 'Días con registro', 'Promedio', 'Últimas 4 semanas', 'Rango', 'Último'], health.rows));
    else page.append(el('p', 'No hay mediciones numéricas registradas en este período.', 'report-note'));
    for (const [titleText, rows] of [['Reacciones anotadas en las aplicaciones', health.reactions], ['Otra medicación', health.meds],
      ['Laboratorio', health.labs], ['Eventos clínicos', health.events]]) {
      if (rows.length) page.append(el('h3', titleText), table(['Fecha', 'Detalle'], rows));
    }

    // Sus propias palabras sobre cada día.
    if (health.journal.length) page.append(el('h2', 'Mi día: cómo fueron los días, en sus palabras'),
      table(['Fecha', 'Texto'], health.journal));

    const refs = el('ol', null, 'report-refs');
    for (const key of ['step1', 'surmount1', 'surmount5']) refs.append(el('li', REFS[key]));
    page.append(el('h2', 'Referencias'), refs);

    // Anexo: todos los registros del período, tal como se anotaron.
    if (last.describe) {
      const raw = last.entries.filter((e) => e.date >= data.start && e.date <= data.day && e.kind !== 'diario')
        .sort((a, b) => a.date.localeCompare(b.date) || (a.time || '').localeCompare(b.time || ''));
      page.append(el('h2', 'Anexo: registros completos del período (' + raw.length + ')'),
        table(['Fecha', 'Hora', 'Registro'], raw.map((e) => [fmtDate(e.date), e.time || '', last.describe(e)])));
    }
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
  $('#tReportPrint')?.addEventListener('click', async () => {
    const button = $('#tReportPrint'), label = button.textContent;
    button.disabled = true;
    button.textContent = 'Generando…';
    try {
      await window.FocoPDF.share($('#treatmentReport'), 'resumen-tratamiento-' + new Date().toLocaleDateString('sv') + '.pdf',
        'Resumen de tratamiento con Wegovy');
    } catch {
      alert('No se pudo generar el PDF. Cierra y vuelve a abrir la app, e inténtalo de nuevo.');
    } finally {
      button.disabled = false;
      button.textContent = label;
    }
  });
})();
