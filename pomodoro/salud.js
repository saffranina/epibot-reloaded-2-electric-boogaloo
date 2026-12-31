/* Mi salud comparte la pantalla de Foco. Cada registro tiene su propia clave
   para que dos pestañas puedan agregar entradas sin reemplazar el historial. */
(() => {
  'use strict';

  const legacyPrefix = 'foco.salud.v1.';
  const diaryPrefix = 'foco.salud.v2.';
  const healthKey = (key) => key?.startsWith(legacyPrefix) || key?.startsWith(diaryPrefix);
  const recordPrefix = (kind) => ['peso', 'wegovy', 'bienestar'].includes(kind) ? legacyPrefix : diaryPrefix;
  const types = {
    comida: { label: 'Comida', field: 'Energía (kcal, opcional)', unit: 'kcal', min: 0 },
    agua: { label: 'Agua', field: 'Cantidad de vasos', unit: 'vasos', singular: 'vaso', integer: true },
    cafe: { label: 'Café', field: 'Cantidad de cafés', unit: 'cafés', singular: 'café', integer: true },
    pasos: { label: 'Pasos', field: 'Pasos totales del día', unit: 'pasos', singular: 'paso', integer: true, min: 0, daily: true },
    sueno: { label: 'Sueño', field: 'Horas de sueño (ej. 7,5)', unit: 'h', min: 0, max: 24, daily: true },
    presion: { label: 'Presión arterial', field: 'Sistólica (mmHg)', integer: true },
    peso: { label: 'Peso', field: 'Peso (kg)', unit: 'kg' },
    altura: { label: 'Altura', field: 'Altura en cm (ej. 170)', unit: 'cm' },
    wegovy: { label: 'Wegovy', field: 'Dosis que te aplicaste (mg)', unit: 'mg' },
    bienestar: { label: 'Bienestar' },
    // Texto libre: cómo estuvo el día. Uno por fecha.
    diario: { label: 'Mi día', daily: true },
    // Marca que las comidas anotadas de ese día están completas (para promediar kcal solo en días completos).
    completo: { label: 'Comidas del día completas', daily: true },
    apetito: { label: 'Apetito' },
    digestivo: { label: 'Digestión' },
    movilidad: { label: 'Movilidad y dolor' },
    cognicion: { label: 'Cognición y ánimo' },
    ciclo: { label: 'Ciclo menstrual' },
    laboratorio: { label: 'Laboratorio' },
    evento: { label: 'Evento clínico' },
    compra: { label: 'Compra de medicación' },
    medicacion: { label: 'Medicación', field: 'Dosis registrada (mg)', unit: 'mg' },
    meta: { label: 'Meta personal' },
  };
  // Los campos son opcionales. Un cero explícito y una respuesta en blanco
  // tienen significados distintos en el diario.
  const scale = (label) => [label + ' (0–10)', 'number', 0, 10, 1];
  const count = (label) => [label, 'number', 0, null, 1];
  const measure = (label) => [label, 'number', 0, null, 'any'];
  const clinical = {
    meta: [['Indicador', ['Peso (kg)', 'Pasos diarios', 'Agua (vasos por día)', 'Sueño (h por día)', 'Distancia tolerada (m)']],
      measure('Valor objetivo'), ['Fecha objetivo (opcional)', 'date']],
    apetito: [...['Hambre física', 'Pensamientos sobre comida (food noise)', 'Antojos', 'Impulso de seguir comiendo',
      'Obligación percibida de comer',
      'Saciedad precoz', 'Disfrute de la comida', 'Náuseas'].map(scale),
      ['Motivo de la ingesta', ['Hambre', 'Placer sensorial', 'Costumbre', 'Aburrimiento', 'Estrés', 'Necesidad nutricional', 'Otro']]],
    digestivo: [['Escala de Bristol (1–7)', 'number', 1, 7, 1], count('Evacuaciones'), count('Vómitos'),
      ...['Urgencia', 'Cólicos', 'Distensión y gases', 'Reflujo nocturno', 'Náuseas'].map(scale),
      measure('Plenitud después de comer (min)'), ['Medicación utilizada']],
    movilidad: [measure('Tiempo caminando antes del dolor (min)'), measure('Distancia tolerada (m)'), scale('Dolor'), ['Zona del dolor']],
    cognicion: [...['Niebla mental', 'Somnolencia', 'Energía física', 'Motivación', 'Concentración', 'Ánimo', 'Función ejecutiva percibida'].map(scale),
      measure('Cafeína estimada (mg)')],
    ciclo: [['Sangrado', ['Ninguno', 'Manchado', 'Leve', 'Moderado', 'Abundante']], scale('Dolor menstrual')],
    laboratorio: [['Análisis'], ['Resultado'], ['Unidad'], ['Intervalo de referencia del laboratorio']],
    evento: [['Tipo de evento', ['Enfermedad', 'Estudio de imagen', 'Tratamiento', 'Consulta', 'Otro']], ['Descripción']],
    compra: [['Medicamento'], measure('Dosis de la pluma (mg)'), count('Cantidad de plumas'), measure('Importe pagado'), ['Moneda', ['UYU', 'ARS', 'EUR', 'USD']]],
    wegovy: [['Lote'], ['Vencimiento', 'date'], ['Próxima aplicación anotada', 'date'], count('Dosis restantes en la pluma'), ['Reacción observada'],
      scale('Intensidad de la reacción'), measure('Duración de la reacción (h)'), ['Medicación concomitante']],
    presion: [count('Frecuencia cardíaca (lpm)')],
  };

  function clinicalForm(kind, saved = {}) {
    const container = $('#clinicalFields');
    container.replaceChildren();
    for (const [label, type, min, max, step] of clinical[kind] || []) {
      const wrapper = document.createElement('label');
      const choices = Array.isArray(type);
      const field = document.createElement(choices ? 'select' : 'input');
      if (choices) {
        field.add(new Option('Sin anotar', ''));
        for (const choice of type) field.add(new Option(choice === 'UYU' ? 'UYU · Peso uruguayo' : choice, choice));
      } else {
        field.type = type || 'text';
        field.maxLength = 180;
        if (min != null) field.min = min;
        if (max != null) field.max = max;
        if (step != null) field.step = step;
      }
      field.dataset.measure = label;
      field.value = saved[label] ?? (label === 'Moneda' ? 'UYU' : '');
      if (kind === 'compra' && label === 'Medicamento') field.setAttribute('list', 'knownMeds');
      if (label === 'Zona del dolor') { field.setAttribute('list', 'painZones'); field.placeholder = 'Una zona por registro (ej. Lumbar)'; }
      wrapper.append(label, field);
      container.append(wrapper);
    }
  }

  const clinicalText = (entry) => Object.entries(entry.measures || {}).map(([key, value]) => key + ' · ' + value).join('\n');
  const dialog = $('#healthDialog');
  const editor = $('#healthEditor');
  const form = $('#healthForm');
  const dateField = $('#healthDate');
  const amount = $('#healthAmount');
  const note = $('#healthNote');
  const site = $('#healthSite');
  const meal = $('#healthMeal');
  const diastolic = $('#healthDiastolic');
  const timeField = $('#healthTime');
  const dayPicker = $('#healthDay');
  const filter = $('#healthFilter');
  const status = $('#healthStatus');
  const formError = $('#healthFormError');
  const number = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 12 });
  const decimalNumber = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 12, useGrouping: false });
  const bmiNumber = new Intl.NumberFormat('es-AR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const bmi = (kg, cm) => bmiNumber.format(kg / ((cm / 100) ** 2));
  const currentTime = () => new Date().toTimeString().slice(0, 5);
  const shortDate = new Intl.DateTimeFormat('es-AR', { day: 'numeric', month: 'short', year: 'numeric' });
  const formatDate = (key) => shortDate.format(parseKey(key));
  let entries = [];
  let limit = 10;
  let kind = 'peso';
  let editing = null;
  let selectedDay = todayKey();
  let allDates = false;
  let medicationView = false;
  let pantalla = 'resumen';
  let pesoVista = 'peso';
  let borrarAviso = 0;
  const strengths = new Map([['Wegovy',[0.25,0.5,1,1.7,2.4]], ['Esomeprazol',[20,40]], ['Enalapril',[2.5,5,10,20]]]);
  const isMed = (entry) => entry.kind === 'wegovy' || entry.kind === 'medicacion';
  const medName = (entry) => entry.kind === 'wegovy' ? 'Wegovy' : entry.drug;
  function knownMeds() {
    return [...new Set([...strengths.keys(), ...entries.filter(isMed).map(medName).filter(Boolean)])];
  }
  function medOptions(select, options, first) {
    select.replaceChildren(new Option(first, ''), ...options.map((n) => new Option(n, n)));
  }
  function doseOptions(value) {
    const name = $('#medName').value, select = $('#medDose');
    const previous = entries.filter((e) => isMed(e) && medName(e) === name && e.value > 0).map((e) => e.value);
    const doses = [...new Set([...(strengths.get(name) || []), ...previous, ...(value > 0 ? [value] : [])])].sort((a,b) => a-b);
    select.replaceChildren(new Option('Elegí los mg', ''), ...doses.map(n => new Option(number.format(n) + ' mg', String(n))), new Option('Otra dosis…', 'other'));
    select.value = value > 0 ? String(value) : '';
  }
  function syncMedication(resetClinical) {
    const drug = $('#medName').value, action = $('#medEvent').value;
    const injection = drug === 'Wegovy' && action === 'Toma o aplicación';
    const suspended = action === 'Suspensión';
    const customDose = !suspended && $('#medDose').value === 'other';
    kind = injection ? 'wegovy' : 'medicacion';
    $('#medOtherRow').hidden = drug !== 'other';
    $('#medOther').required = drug === 'other';
    $('#medDoseRow').hidden = suspended;
    $('#medDose').required = !suspended;
    $('#healthAmountRow').hidden = !customDose;
    $('#healthAmountLabel').textContent = 'Otra dosis (mg)';
    amount.required = customDose;
    if (!customDose) amount.value = suspended ? '' : $('#medDose').value;
    $('#healthSiteRow').hidden = !injection;
    if (resetClinical) clinicalForm(kind, editing?.measures);
  }
  $('#medName').addEventListener('change', () => { doseOptions(null); syncMedication(true); });
  $('#medEvent').addEventListener('change', () => syncMedication(true));
  $('#medDose').addEventListener('change', () => { amount.value = ''; amount.setCustomValidity(''); syncMedication(false); });

  function readEntries() {
    const result = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!healthKey(key)) continue;
      const raw = localStorage.getItem(key);
      if (raw === null) continue;
      const entry = JSON.parse(raw);
      result.push({ ...entry, key, raw });
    }
    return result.sort((a, b) =>
      b.date.localeCompare(a.date) || (b.time || '').localeCompare(a.time || '') ||
      b.created - a.created || b.key.localeCompare(a.key)
    );
  }

  function drawTrend(throughDay) {
    // Un punto por fecha. Si hay varios pesajes, se muestra el último de ese día.
    const days = new Map();
    for (const entry of throughDay) {
      if (entry.kind === 'peso' && !days.has(entry.date)) days.set(entry.date, entry);
    }
    const points = [...days.values()].reverse();
    const trend = $('#healthTrend');
    trend.hidden = points.length < 2;
    if (trend.hidden) return;

    const first = points[0], last = points[points.length - 1];
    const start = Date.parse(first.date), end = Date.parse(last.date);
    let low = first.value, high = first.value;
    for (const entry of points) {
      low = Math.min(low, entry.value);
      high = Math.max(high, entry.value);
    }
    const coords = points.map(({ date, value }) => {
      const x = 6 + 348 * (Date.parse(date) - start) / (end - start);
      const y = high === low ? 39 : 66 - 54 * (value - low) / (high - low);
      return [x.toFixed(1), y.toFixed(1)].join(',');
    });
    trend.querySelector('polyline').setAttribute('points', coords.join(' '));
    $('#healthFrom').textContent = formatDate(first.date) + ' · ' + number.format(first.value) + ' kg';
    $('#healthTo').textContent = formatDate(last.date) + ' · ' + number.format(last.value) + ' kg';
    $('#healthTrendTitle').textContent = 'Evolución del peso. Mínimo ' + number.format(low) +
      ' kg, máximo ' + number.format(high) + ' kg. Los pesajes están en el historial.';
  }

  // Marcador de cuánto bajó (o subió) el peso desde el primer pesaje, y avance hacia la meta.
  function drawWeightLoss(throughDay, goal) {
    const weights = throughDay.filter((entry) => entry.kind === 'peso');
    const box = $('#weightLoss');
    box.hidden = weights.length < 2;
    if (box.hidden) return;
    const latest = weights[0], first = weights[weights.length - 1];
    const diff = first.value - latest.value;
    const kg = number.format(Math.round(Math.abs(diff) * 10) / 10);
    const pct = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 1 }).format(Math.abs(diff) / first.value * 100);
    box.classList.toggle('up', diff < 0);
    // Total en kilos bien visible: "−3 kg" (o "+1 kg" si subió).
    $('#lossKg').textContent = (diff > 0 ? '−' : diff < 0 ? '+' : '') + kg + ' kg';
    $('#lossText').textContent = diff > 0 ? 'bajados en total · ' + pct + ' %' : diff < 0 ? 'desde el inicio' : 'sin cambios';
    $('#lossSince').textContent = 'De ' + number.format(first.value) + ' kg (' + formatDate(first.date) + ') a ' +
      number.format(latest.value) + ' kg en tu último pesaje';

    // Barra hacia la meta: desde el peso que tenías al fijarla hasta el objetivo.
    const target = Number(goal?.measures?.['Valor objetivo']);
    const start = (weights.find((entry) => entry.date <= goal?.date) || first).value;
    const goalBox = $('#lossGoal');
    goalBox.hidden = !(target > 0 && target < start);
    if (goalBox.hidden) return;
    const done = Math.min(1, Math.max(0, (start - latest.value) / (start - target)));
    const percent = Math.round(done * 100);
    const bar = $('#lossBar');
    bar.querySelector('i').style.width = percent + '%';
    bar.setAttribute('aria-valuenow', percent);
    bar.setAttribute('aria-label', 'Avance hacia la meta de ' + number.format(target) + ' kg');
    const left = Math.max(0, latest.value - target);
    $('#lossGoalText').textContent = done >= 1 ? '¡Llegaste a tu meta de ' + number.format(target) + ' kg! 💛'
      : percent + ' % del camino a ' + number.format(target) + ' kg · faltan ' + number.format(Math.round(left * 10) / 10) + ' kg';
  }

  function entryTitle(entry) {
    if (isMed(entry)) return [medName(entry), entry.action || 'Aplicación', entry.value != null ? number.format(entry.value) + ' mg' : '', entry.frequency].filter(Boolean).join(' · ');
    const type = types[entry.kind];
    const label = entry.meal || (entry.kind === 'comida' && !entry.note && !entry.ingredients?.length ? 'Energía' : type.label);
    if (entry.kind === 'presion') return label + ' · ' + entry.value + '/' + entry.diastolic + ' mmHg';
    if (entry.value == null) return label;
    const unit = entry.value === 1 && type.singular ? type.singular : type.unit;
    return label + ' · ' + number.format(entry.value) + ' ' + unit;
  }

  function renderHistory() {
    const visible = entries.filter((entry) =>
      (allDates || entry.date === selectedDay) && (!filter.value || entry.kind === filter.value) &&
      (!medicationView || (isMed(entry) && (!$('#medFilter').value || medName(entry) === $('#medFilter').value)))
    );
    $('#healthEmpty').hidden = visible.length > 0;
    $('#healthEmpty').textContent = filter.value ? 'No hay registros de este tipo.' :
      allDates ? 'Todavía no hay registros.' : 'Todavía no hay registros para este día.';
    $('#healthMore').hidden = visible.length <= limit;
    const list = $('#healthList');
    list.replaceChildren();
    for (const entry of visible.slice(0, limit)) {
      const row = document.createElement('li');
      row.className = 'health-entry';
      const info = document.createElement('div');
      const title = document.createElement('strong');
      title.textContent = entryTitle(entry);
      const date = document.createElement('time');
      date.dateTime = entry.date;
      date.textContent = [formatDate(entry.date), entry.time, entry.site].filter(Boolean).join(' · ');
      info.append(title, date);
      if (entry.ingredients?.length) {
        const details = document.createElement('details');
        const summary = document.createElement('summary');
        summary.textContent = 'Ver ingredientes (' + entry.ingredients.length + ')';
        const ingredients = document.createElement('ul');
        for (const part of entry.ingredients) {
          const item = document.createElement('li');
          item.textContent = mealCalculator.describe(part);
          ingredients.append(item);
        }
        details.append(summary, ingredients);
        info.append(details);
      }
      if (entry.note || entry.measures) {
        const detail = document.createElement('p');
        detail.textContent = [entry.note, clinicalText(entry)].filter(Boolean).join('\n');
        info.append(detail);
      }
      const edit = document.createElement('button');
      edit.type = 'button';
      edit.className = 'link-btn';
      edit.textContent = 'Editar';
      edit.setAttribute('aria-label', 'Editar ' + title.textContent + ' del ' + formatDate(entry.date));
      edit.addEventListener('click', () => openEditor(entry.kind, entry));
      row.append(info, edit);
      list.append(row);
    }
  }

  function renderDay() {
    const throughDay = entries.filter((entry) => entry.date <= selectedDay);
    const daily = throughDay.filter((entry) => entry.date === selectedDay);
    const food = daily.filter((entry) => entry.kind === 'comida');
    const meals = food.filter((entry) => entry.meal || entry.note || entry.ingredients?.length);
    const counted = food.filter((entry) => entry.value != null);
    const sum = (items) => items.reduce((total, entry) => total + entry.value, 0);
    $('#healthKcal').textContent = counted.length ? number.format(sum(counted)) : '—';
    const missing = meals.filter((entry) => entry.value == null).length;
    $('#healthMeals').textContent = meals.length
      ? meals.length + (meals.length === 1 ? ' comida' : ' comidas') + (missing ? ' · ' + missing + ' sin kcal' : '')
      : counted.length ? 'Kcal anotadas sin detalle de comida.' : 'Todavía no hay comidas.';
    for (const [kind, selector] of [['agua', '#healthWater'], ['cafe', '#healthCoffee']]) {
      const total = sum(daily.filter((entry) => entry.kind === kind));
      $(selector).textContent = number.format(total);
      $(selector + 'Unit').textContent = total === 1 ? types[kind].singular : types[kind].unit;
    }
    for (const [kind, selector] of [['pasos', '#healthSteps'], ['sueno', '#healthSleep']]) {
      const total = daily.find((entry) => entry.kind === kind);
      $(selector).textContent = total ? number.format(total.value) : '—';
      const action = dialog.querySelector('.health-counters [data-health-kind="' + kind + '"]');
      action.textContent = (total ? 'Editar ' : 'Cargar ') + (kind === 'pasos' ? 'pasos' : 'horas');
      if (kind === 'pasos') $('#healthStepsUnit').textContent = total?.value === 1 ? 'paso' : 'pasos';
    }
    const complete = daily.find((entry) => entry.kind === 'completo');
    $('#healthComplete').setAttribute('aria-pressed', String(!!complete));
    $('#healthComplete').textContent = complete ? '✓ Día completo: registré todo lo que comí' : 'Registré todo lo que comí hoy';
    const journal = daily.find((entry) => entry.kind === 'diario');
    $('#healthJournal').textContent = journal ? journal.note : 'Todavía no escribiste cómo fue este día.';
    $('#healthJournal').classList.toggle('empty', !journal);
    $('#healthJournal').classList.toggle('clipped', $('#healthJournal').scrollHeight > $('#healthJournal').clientHeight + 1);
    $('#healthJournalBtn').textContent = journal ? 'Editar' : 'Escribir';
    const pressure = daily.find((entry) => entry.kind === 'presion');
    $('#healthPressure').textContent = pressure ? 'Última presión del día · ' + pressure.value + '/' +
      pressure.diastolic + ' mmHg' + (pressure.time ? ' · ' + pressure.time : '') : '';
    const weight = throughDay.find((entry) => entry.kind === 'peso');
    if (!$('#basalCard').open || $('#basalWeight').dataset.day !== selectedDay) {
      $('#basalWeight').value = weight?.value ?? '';
      $('#basalWeight').dataset.day = selectedDay;
      renderBasal();
    }
    const latestGoals = new Map();
    for (const entry of throughDay) {
      if (entry.kind === 'meta' && !latestGoals.has(entry.measures?.Indicador)) latestGoals.set(entry.measures.Indicador, entry);
    }
    const distance = throughDay.find(e => e.kind === 'movilidad' && e.measures?.['Distancia tolerada (m)'] != null);
    const water = daily.filter(e => e.kind === 'agua');
    const observed = {
      'Peso (kg)': weight?.value, 'Distancia tolerada (m)': distance?.measures['Distancia tolerada (m)'],
      'Pasos diarios': daily.find(e => e.kind === 'pasos')?.value, 'Sueño (h por día)': daily.find(e => e.kind === 'sueno')?.value,
      'Agua (vasos por día)': water.length ? water.reduce((n,e) => n + e.value, 0) : null,
    };
    const goalSummary = $('#goalSummary');
    goalSummary.replaceChildren();
    if (!latestGoals.size) goalSummary.textContent = 'Elegí qué querés seguir y fijá tu propio objetivo.';
    for (const [metric, entry] of latestGoals) {
      const row = document.createElement('p'), deadline = entry.measures['Fecha objetivo (opcional)'];
      const observedDate = metric === 'Peso (kg)' ? weight?.date : metric === 'Distancia tolerada (m)' ? distance?.date : selectedDay;
      row.textContent = metric + ' · Meta ' + number.format(Number(entry.measures['Valor objetivo'])) +
        (deadline ? ' para el ' + formatDate(deadline) : '') + (observed[metric] == null ? ' · Sin medición' :
        ' · Registrado ' + number.format(Number(observed[metric])) + ' el ' + formatDate(observedDate));
      goalSummary.append(row);
    }
    const height = throughDay.find((entry) => entry.kind === 'altura');
    const summary = $('#medSummary'), selected = summary.value || 'Wegovy';
    summary.replaceChildren(...knownMeds().map(n => new Option(n,n)));
    summary.value = selected;
    const dose = throughDay.find((entry) => isMed(entry) && medName(entry) === selected);
    $('#healthWeight').textContent = weight ? number.format(weight.value) : '—';
    $('#healthWeightDate').textContent = weight ? formatDate(weight.date) : 'Todavía no hay pesajes.';
    $('#healthBmi').textContent = weight && height ? bmi(weight.value, height.value) : '—';
    $('#healthHeight').textContent = height ? 'Altura · ' + number.format(height.value) + ' cm' : 'Cargar altura';
    $('#healthDose').textContent = dose?.value != null ? number.format(dose.value) + ' mg' : '—';
    $('#healthDoseDate').textContent = dose ? formatDate(dose.date) + ' · ' + (dose.action || 'Aplicación') : 'Todavía no hay registros.';
    if (dose?.measures?.['Próxima aplicación anotada']) $('#healthDoseDate').textContent += ' · Próxima anotada: ' + formatDate(dose.measures['Próxima aplicación anotada']);
    const costs = new Map();
    for (const item of throughDay.filter((entry) => entry.kind === 'compra')) {
      const currency = item.measures?.Moneda, price = item.measures?.['Importe pagado'];
      if (!currency || price == null) continue;
      const sums = costs.get(currency) || { month: 0, total: 0 };
      sums.total += Number(price);
      if (item.date.slice(0, 7) === selectedDay.slice(0, 7)) sums.month += Number(price);
      costs.set(currency, sums);
    }
    $('#healthCosts').textContent = [...costs].map(([currency, sums]) => 'Gasto en medicación (' + currency + ') · Mes ' + number.format(sums.month) + ' · Acumulado ' + number.format(sums.total)).join(' / ');
    drawTrend(throughDay);
    drawWeightLoss(throughDay, latestGoals.get('Peso (kg)'));
  }

  function refresh(message = '') {
    try {
      entries = readEntries();
      $('#knownMeds').replaceChildren(...knownMeds().map(n => new Option(n,n)));
      $('#pesoPanel').hidden = pesoVista !== 'peso';
      $('#medPanel').hidden = pesoVista !== 'medicacion';
      $('#labPanel').hidden = pesoVista !== 'laboratorio';
      // Una sola lista de registros: va en Diario o, con la medicación, en Peso.
      (medicationView ? $('#medPanel') : $('#pDiario')).append(document.querySelector('.health-history'));
      filter.hidden = medicationView;
      const medFilter = $('#medFilter'), prior = medFilter.value;
      medOptions(medFilter, knownMeds(), 'Todos'); medFilter.value = knownMeds().includes(prior) ? prior : '';
      for (const [id, v] of [['#pesoTab', 'peso'], ['#medTab', 'medicacion'], ['#labTab', 'laboratorio']]) $(id).setAttribute('aria-pressed', String(pesoVista === v));
      $('#healthDaily').hidden = allDates;
      $('#healthHistoryBtn').setAttribute('aria-pressed', String(allDates && !medicationView));
      $('#healthDiaryBtn').setAttribute('aria-pressed', String(!allDates));
      $('#healthListTitle').textContent = medicationView ? 'Historial de medicación' : allDates ? 'Todos los registros' : 'Registros del día';
      dayPicker.value = selectedDay;
      dayPicker.max = todayKey();
      $('#healthNext').disabled = selectedDay >= dayPicker.max;
      renderDay();
      renderHistory();
      // Avisar a tratamiento.js (costo-beneficio) que hay datos nuevos.
      document.dispatchEvent(new CustomEvent('salud:refresh', { detail: { entries, selectedDay, allDates,
        // Mismo texto que el historial, para el anexo del resumen.
        describe: (entry) => [entryTitle(entry), entry.site, entry.note, clinicalText(entry).replace(/\n/g, ' · '),
          (entry.ingredients || []).map(mealCalculator.describe).join(', ')].filter(Boolean).join(' · '),
        label: (kind) => types[kind]?.label || kind } }));
      renderSeries();
      $('#healthExport').disabled = !entries.length;
      status.textContent = message;
      clearTimeout(borrarAviso);
      if (message) borrarAviso = setTimeout(() => { status.textContent = ''; }, 4000);
    } catch {
      $('#healthExport').disabled = true;
      status.textContent = 'No se pudo leer el historial de este navegador.';
    }
  }

  function openEditor(type, entry = null) {
    kind = type;
    const spec = types[kind];
    if (!entry && spec.daily) entry = entries.find((item) => item.date === selectedDay && item.kind === kind);
    editing = entry || null;
    form.reset();
    formError.textContent = '';
    amount.setCustomValidity('');
    note.setCustomValidity('');
    diastolic.setCustomValidity('');
    const isDose = kind === 'wegovy', isMeal = kind === 'comida';
    $('#healthEditorTitle').textContent = (entry ? 'Editar ' : 'Registrar ') +
      (isDose ? 'aplicación de Wegovy' : spec.label.toLowerCase());
    dateField.max = todayKey();
    dateField.value = entry?.date || selectedDay;
    dateField.readOnly = !!spec.daily;
    $('#healthTimeRow').hidden = !!spec.daily;
    timeField.value = entry ? (entry.time || '') : (selectedDay === todayKey() ? currentTime() : '');
    $('#healthMealRow').hidden = !isMeal;
    meal.value = entry?.meal || '';
    $('#healthDiastolicRow').hidden = kind !== 'presion';
    diastolic.required = kind === 'presion';
    diastolic.value = entry?.diastolic ?? '';
    $('#healthAmountRow').hidden = !spec.field;
    $('#healthAmountLabel').textContent = spec.field || '';
    amount.required = !!spec.field && !isMeal;
    amount.inputMode = spec.integer ? 'numeric' : 'decimal';
    amount.maxLength = kind === 'presion' ? 3 : 12;
    amount.value = entry?.value != null ? decimalNumber.format(entry.value) : '';
    mealCalculator.reset(isMeal, entry?.ingredients);
    $('#healthSiteRow').hidden = !isDose;
    site.value = entry?.site || '';
    const journal = kind === 'diario';
    note.required = kind === 'bienestar' || journal;
    $('#healthNoteLabel').textContent = isMeal ? '¿Qué comiste? (opcional)' : journal ? '¿Cómo estuvo tu día? Cuéntalo con tus palabras.'
      : note.required ? '¿Cómo te sentiste?' : 'Nota (opcional)';
    note.rows = journal ? 10 : 3;
    note.maxLength = journal ? 5000 : 1000;
    note.placeholder = journal ? 'Qué hiciste, cómo te sentiste, cómo comiste y dormiste, qué te costó, qué salió bien…' : '';
    note.value = entry?.note || '';
    clinicalForm(kind, entry?.measures);
    const med = kind === 'medicacion' || isDose;
    $('#medFields').hidden = !med;
    for (const field of $('#medFields').querySelectorAll('input,select')) field.disabled = !med;
    if (med) {
      $('#healthEditorTitle').textContent = entry ? 'Editar registro de medicación' : 'Registrar medicación';
      const select = $('#medName');
      medOptions(select, knownMeds(), 'Elegí un medicamento');
      select.add(new Option('Otro medicamento…','other'));
      select.required = true;
      select.value = entry ? medName(entry) : medicationView ? $('#medFilter').value : '';
      $('#medEvent').value = entry?.action || 'Toma o aplicación';
      $('#medFrequency').value = entry?.frequency || '';
      doseOptions(entry?.value);
      syncMedication(false);
      if (!entry && medicationView) dateField.value = todayKey();
    }
    $('#healthDelete').hidden = !entry;
    editor.showModal();
  }

  function stillCurrent(key) {
    if (localStorage.getItem(key) === (editing?.raw ?? null)) return true;
    formError.textContent = 'El registro cambió en otra pestaña. Cerrá el formulario y volvé a abrirlo.';
    refresh();
    return false;
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const spec = types[kind];
    const numeric = amount.value.trim();
    const measures = Object.fromEntries([...form.querySelectorAll('[data-measure]')]
      .filter((field) => field.value.trim()).map((field) => [field.dataset.measure, field.value.trim()]));
    const med = !$('#medFields').hidden;
    let drug = $('#medName').value;
    if (med && drug === 'other') {
      drug = $('#medOther').value.trim();
      if (!drug) { formError.textContent = 'Escribí el nombre del medicamento.'; return; }
      drug = knownMeds().find(n => n.toLocaleLowerCase() === drug.toLocaleLowerCase()) || drug;
      if (drug === 'Wegovy' && $('#medEvent').value === 'Toma o aplicación') kind = 'wegovy';
    }
    if (clinical[kind] && !spec.field && !Object.keys(measures).length && !note.value.trim()) {
      formError.textContent = 'Completá una medición o escribí una nota.';
      return;
    }
    if (kind === 'meta' && (!measures.Indicador || !(Number(measures['Valor objetivo']) > 0) ||
      (measures['Fecha objetivo (opcional)'] && measures['Fecha objetivo (opcional)'] < dateField.value))) {
      formError.textContent = 'Elegí un indicador y un objetivo positivo. La fecha objetivo debe ser igual o posterior al registro.';
      return;
    }
    if (kind === 'compra' && (!measures.Moneda || measures['Importe pagado'] == null)) {
      formError.textContent = 'Anotá el importe y la moneda para sumar esta compra.';
      return;
    }
    const value = numeric && spec.field ? Number(numeric.replace(',', '.')) : null;
    if (value !== null) {
      const pattern = spec.integer ? /^\d+$/ : /^(?:\d+|\d*[.,]\d+)$/;
      const tooSmall = spec.min === 0 ? value < 0 : value <= 0;
      if (!pattern.test(numeric) || !Number.isFinite(value) || tooSmall || value > (spec.max ?? Infinity)) {
        const range = spec.max ? 'entre 0 y ' + spec.max : spec.min === 0 ? 'de cero o más' : 'mayor que cero';
        amount.setCustomValidity('Ingresá un número ' + (spec.integer ? 'entero ' : '') + range + '.');
        amount.reportValidity();
        return;
      }
    }
    if (kind === 'presion' && !/^[1-9]\d{0,2}$/.test(diastolic.value.trim())) {
      diastolic.setCustomValidity('Ingresá la presión diastólica como un entero positivo.');
      diastolic.reportValidity();
      return;
    }
    if (kind === 'comida' && !meal.value && !note.value.trim() && value === null) {
      formError.textContent = 'Elegí una comida, describí lo que comiste o anotá las kcal.';
      return;
    }
    if (note.required && !note.value.trim()) {
      note.setCustomValidity('Escribí cómo te sentiste.');
      note.reportValidity();
      return;
    }
    try {
      const key = editing?.key || recordPrefix(kind) + (spec.daily ? kind + '.' + dateField.value : crypto.randomUUID());
      if (!stillCurrent(key)) return;
      const entry = { kind, date: dateField.value, value, site: kind === 'wegovy' ? site.value : '',
        time: spec.daily ? '' : timeField.value, note: note.value.trim(), created: editing?.created ?? Date.now() };
      if (kind === 'comida') {
        entry.meal = meal.value;
        if (mealCalculator.ingredients.length) entry.ingredients = mealCalculator.ingredients;
      }
      if (kind === 'presion') entry.diastolic = Number(diastolic.value);
      if (med) {
        entry.drug = drug;
        entry.action = $('#medEvent').value;
        entry.frequency = $('#medFrequency').value.trim();
      }
      if (Object.keys(measures).length) entry.measures = measures;
      localStorage.setItem(key, JSON.stringify(entry));
    } catch {
      formError.textContent = 'No se pudo guardar. Revisá el espacio y los permisos de almacenamiento del navegador.';
      return;
    }
    editor.close();
    if (medicationView && $('#medFilter').value && $('#medFilter').value !== drug) $('#medFilter').value = '';
    if (pantalla === 'diario' && !allDates) selectedDay = dateField.value;
    if (filter.value && filter.value !== kind) filter.value = '';
    refresh('Registro guardado.');
    // Solo se ofrece leer lo que se agregó, para no repetir lo ya anotado.
    if (kind === 'diario') {
      const nuevoTexto = note.value.trim(), previo = editing?.note || '';
      if (nuevoTexto !== previo) window.FocoContar?.ofrecerDiario(previo && nuevoTexto.startsWith(previo) ? nuevoTexto.slice(previo.length) : nuevoTexto, dateField.value);
    }
  });

  $('#healthDelete').addEventListener('click', () => {
    if (!editing || !window.confirm('¿Eliminar este registro de ' + types[kind].label + ' del ' + formatDate(editing.date) + '?')) return;
    try {
      if (!stillCurrent(editing.key)) return;
      localStorage.removeItem(editing.key);
    } catch {
      formError.textContent = 'No se pudo eliminar el registro. Volvé a intentarlo.';
      return;
    }
    editor.close();
    refresh('Registro eliminado.');
  });

  function csvCell(value) {
    let text = String(value);
    // Mantiene las notas como texto al abrir el CSV en una planilla.
    if (/^\s*[=+@-]/.test(text) || /^[\t\r\n]/.test(text)) text = "'" + text;
    return '"' + text.replaceAll('"', '""') + '"';
  }

  $('#healthExport').addEventListener('click', () => {
    informes.close();
    refresh();
    if ($('#healthExport').disabled) return;
    const rows = [['Fecha', 'Registro', 'Peso (kg)', 'Dosis aplicada (mg)', 'Lugar de aplicación', 'Nota',
      'Hora', 'Comida', 'kcal', 'Vasos de agua', 'Cafés', 'Pasos del día', 'Sueño (h)', 'Sistólica (mmHg)',
      'Diastólica (mmHg)', 'Altura (cm)', 'IMC (kg/m²)', 'Ingredientes de la comida', 'Detalle clínico',
      'Medicamento', 'Evento de medicación', 'Dosis anotada (mg)', 'Frecuencia anotada']];
    const heights = new Map();
    for (const item of entries) {
      if (item.kind === 'altura' && !heights.has(item.date)) heights.set(item.date, item.value);
    }
    let height;
    for (const entry of [...entries].reverse()) {
      height = heights.get(entry.date) ?? height;
      const decimal = entry.value == null ? '' : decimalNumber.format(entry.value);
      const forKind = (kind) => entry.kind === kind ? decimal : '';
      rows.push([entry.date, types[entry.kind].label, forKind('peso'), forKind('wegovy'), entry.site || '', entry.note,
        entry.time || '', entry.meal || '', forKind('comida'), forKind('agua'), forKind('cafe'), forKind('pasos'),
        forKind('sueno'), forKind('presion'), entry.diastolic ?? '',
        entry.kind === 'peso' && height ? decimalNumber.format(height) : forKind('altura'),
        entry.kind === 'peso' && height ? bmi(entry.value, height) : '',
        (entry.ingredients || []).map(mealCalculator.describe).join(' · '), clinicalText(entry),
        isMed(entry) ? medName(entry) : '', isMed(entry) ? entry.action || 'Aplicación' : '',
        isMed(entry) ? decimal : '', entry.frequency || '']);
    }
    const csv = rows.map((row) => row.map(csvCell).join(';')).join('\r\n');
    const blob = new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' });
    // La app del iPhone no puede descargar archivos: usa el menú Compartir.
    if (window.FocoPanel?.nativa) { window.FocoPanel.entregar(blob, 'foco-mi-salud-' + todayKey() + '.csv'); return; }
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'foco-mi-salud-' + todayKey() + '.csv';
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  });

  function showDay(date) {
    if (!date || date > todayKey()) { dayPicker.value = selectedDay; return; }
    selectedDay = date;
    limit = 10;
    refresh();
  }

  function showView(history, meds = false) {
    medicationView = meds;
    allDates = history;
    filter.value = '';
    limit = 10;
    refresh();
  }

  for (const [value, spec] of Object.entries(types)) filter.add(new Option(spec.label, value));
  for (const kind of Object.keys(clinical).filter((key) => !types[key].field && !['meta', 'laboratorio', 'compra', 'evento'].includes(key))) {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.healthKind = kind;
    button.textContent = '+ ' + types[kind].label;
    dialog.querySelector('.health-add .health-kinds').append(button);
  }
  /* Pestañas. La dirección dice cuál se ve: #diario, #peso-medicacion… «#salud» es la dirección anterior. */
  const PANTALLAS = { resumen: 'Resumen', diario: 'Diario', caminar: 'Caminar', peso: 'Peso', foco: 'Foco' };
  const larga = new Intl.DateTimeFormat('es-AR', { weekday: 'long', day: 'numeric', month: 'long' });
  function navigate() {
    const [pedida, vista] = location.hash.slice(1).split('-');
    pantalla = PANTALLAS[pedida] ? pedida : pedida === 'salud' ? 'diario' : 'resumen';
    for (const modal of document.querySelectorAll('dialog[open]')) modal.close();
    $('#focusPage').hidden = pantalla !== 'foco';
    dialog.hidden = pantalla === 'foco';
    for (const id of ['resumen', 'diario', 'caminar', 'peso']) $('#p' + id[0].toUpperCase() + id.slice(1)).hidden = id !== pantalla;
    for (const enlace of document.querySelectorAll('#pestanas a')) {
      if (enlace.hash === '#' + pantalla) enlace.setAttribute('aria-current', 'page');
      else enlace.removeAttribute('aria-current');
    }
    $('#healthHeading').textContent = PANTALLAS[pantalla];
    $('#pantallaFecha').textContent = larga.format(new Date());
    selectedDay = todayKey();
    if (pantalla === 'peso') showPeso(vista);
    else showView(false);
    const heading = document.querySelector('main:not([hidden]) h1');
    heading.tabIndex = -1;
    heading.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }
  function showPeso(vista) {
    pesoVista = ['medicacion', 'laboratorio'].includes(vista) ? vista : 'peso';
    showView(pesoVista === 'medicacion', pesoVista === 'medicacion');
  }
  window.addEventListener('hashchange', navigate);
  navigate();
  function renderSeries() {
    const series = new Map();
    const doses = new Set();
    function add(label, date, value) {
      if (!series.has(label)) series.set(label, new Map());
      const days = series.get(label);
      const aggregate = days.get(date) || { sum: 0, count: 0 };
      aggregate.sum += value;
      aggregate.count++;
      days.set(date, aggregate);
    }
    for (const entry of entries) {
      if (entry.kind === 'wegovy') doses.add(entry.date);
      if (['peso','pasos','sueno','presion'].includes(entry.kind)) {
        const label = entry.kind === 'presion' ? 'Presión sistólica (mmHg)' : types[entry.kind].field;
        add(label, entry.date, entry.value);
        if (entry.kind === 'presion') add('Presión diastólica (mmHg)', entry.date, entry.diastolic);
      }
      for (const [label, type] of (entry.kind === 'meta' ? [] : clinical[entry.kind] || [])) {
        const raw = entry.measures?.[label];
        if (type === 'number' && raw != null && raw !== '' && Number.isFinite(Number(raw))) {
          const currency = entry.kind === 'compra' ? ' (' + entry.measures.Moneda + ')' : '';
          add(types[entry.kind].label + ' · ' + label + currency, entry.date, Number(raw));
        }
      }
      if (entry.kind === 'laboratorio' && entry.measures?.['Análisis'] && entry.measures?.['Unidad']) {
        const raw = entry.measures.Resultado || '';
        if (/^-?\d+(?:[,.]\d+)?$/.test(raw)) add(entry.measures['Análisis'] + ' (' + entry.measures['Unidad'] + ')', entry.date, Number(raw.replace(',', '.')));
      }
    }
    const select = $('#clinicalMetric'), previous = select.value;
    select.replaceChildren(...[...series.keys()].sort().map((key) => new Option(key, key)));
    if (series.has(previous)) select.value = previous;
    const days = [...(series.get(select.value) || [])].sort(([a],[b]) => a.localeCompare(b));
    const cut = Date.parse($('#compareDate').value);
    const comparison = $('#compareResult');
    comparison.textContent = '';
    if (Number.isFinite(cut)) {
      const groups = [[], []];
      for (const [day, {sum, count}] of days) {
        const offset = (Date.parse(day) - cut) / 86400000;
        if (offset >= -14 && offset < 14) groups[Number(offset >= 0)].push(sum / count);
      }
      const avg = values => values.reduce((s,v) => s + v, 0) / values.length;
      comparison.textContent = groups.map((g,i) => (i ? 'Desde esa fecha' : 'Antes') + ' · ' +
        (g.length ? 'media ' + number.format(+avg(g).toFixed(2)) : 'sin registros') + ' (' + g.length + '/14 días)').join(' | ') +
        (groups.every(g => g.length) ? ' · Diferencia de medias ' + number.format(+(avg(groups[1])-avg(groups[0])).toFixed(2)) : '') +
        '. Comparación descriptiva de los días observados.';
    }
    const rows = $('#clinicalSeries');
    rows.replaceChildren();
    const points = [], injections = [...doses].sort();
    const changes = entries.filter(e => isMed(e) && e.action && e.action !== 'Toma o aplicación').reverse();
    let nextChange = 0;
    let doseIndex = -1;
    for (const [day, {sum, count}] of days) {
      const value = sum / count, t = Date.parse(day);
      while (injections[doseIndex + 1] && injections[doseIndex + 1] <= day) doseIndex++;
      const row = rows.insertRow();
      for (const cell of [formatDate(day), number.format(+value.toFixed(2)), doseIndex < 0 ? '—' : (t - Date.parse(injections[doseIndex])) / 86400000]) row.insertCell().textContent = cell;
      const notes = [];
      while (nextChange < changes.length && changes[nextChange].date <= day) {
        const change = changes[nextChange++];
        notes.push(formatDate(change.date) + ' · ' + entryTitle(change));
      }
      row.insertCell().textContent = notes.join(' / ') || '—';
      points.push([t, value]);
    }
    const plot = $('#clinicalPlot');
    plot.style.display = points.length > 1 ? 'block' : 'none';
    if (points.length > 1) {
      const values = points.map((p) => p[1]), low = Math.min(...values), high = Math.max(...values);
      const start = points[0][0], end = points[points.length-1][0];
      plot.firstElementChild.setAttribute('points', points.map(([t,v]) => [6 + 328*(t-start)/(end-start), high === low ? 43 : 80-74*(v-low)/(high-low)].join(',')).join(' '));
    }
    $('#clinicalSummary').textContent = days.length ? 'Promedio por fecha registrada. Los días se cuentan desde la última fecha de aplicación de Wegovy anotada.' : 'Agregá una medición para ver su evolución.';
  }
  $('#clinicalMetric').addEventListener('change', renderSeries);
  $('#compareDate').addEventListener('change', renderSeries);
  function renderBasal() {
    const sex = $('#basalSex').value, age = $('#basalAge').valueAsNumber, kg = $('#basalWeight').valueAsNumber;
    const out = $('#basalResult');
    if (!sex || !Number.isInteger(age) || age < 18 || !(kg > 0) || !$('#basalWeight').validity.valid) {
      out.textContent = 'Completá los tres campos para ver la estimación.';
      return;
    }
    const equations = sex === 'f' ? [[14.818,486.6],[8.126,845.6],[9.082,658.5]] :
      [[15.057,692.2],[11.472,873.1],[11.711,587.7]];
    const [slope, intercept] = equations[age < 30 ? 0 : age < 60 ? 1 : 2];
    out.textContent = 'Metabolismo basal estimado · ' + number.format(Math.round(slope * kg + intercept)) + ' kcal/día';
  }
  $('#basalForm').addEventListener('input', renderBasal);
  $('#basalForm').addEventListener('submit', e => e.preventDefault());
  $('#clinicalPrint').addEventListener('click', async () => {
    informes.close();
    const report = $('#clinicalReport'), title = document.createElement('h1');
    title.textContent = 'Historial de salud';
    report.replaceChildren(title);
    for (const entry of entries) {
      const p = document.createElement('p');
      p.textContent = [formatDate(entry.date), entry.time, entryTitle(entry), entry.site, entry.note, clinicalText(entry),
        (entry.ingredients || []).map(mealCalculator.describe).join(', ')].filter(Boolean).join(' · ');
      report.append(p);
    }
    // PDF generado en la app: en el iPhone, la app instalada no puede imprimir.
    try {
      await window.FocoPDF.share(report, 'historial-salud-' + todayKey() + '.pdf', 'Historial de salud');
    } catch {
      status.textContent = 'No se pudo generar el PDF. Cierra y vuelve a abrir la app, e inténtalo de nuevo.';
    } finally {
      report.replaceChildren();
    }
  });
  $('#healthDiaryBtn').addEventListener('click', () => showView(false));
  for (const [id, v] of [['#pesoTab', 'peso'], ['#medTab', 'medicacion'], ['#labTab', 'laboratorio']]) $(id).addEventListener('click', () => showPeso(v));
  $('#ajustesBtn').addEventListener('click', () => $('#settingsBtn').click());
  const registrar = $('#registrarDialog'), informes = $('#informesDialog');
  $('#informesBtn').addEventListener('click', () => informes.showModal());
  $('#informeMedico').addEventListener('click', () => { informes.close(); $('#tReportBtn').click(); });
  $('#registrarBtn').addEventListener('click', () => registrar.showModal());
  $('#registrarCaminata').addEventListener('click', () => { registrar.close(); $('#caminataNueva').click(); });
  $('#medSummary').addEventListener('change', renderDay);
  $('#medFilter').addEventListener('change', () => { limit = 10; renderHistory(); });
  $('#healthHistoryBtn').addEventListener('click', () => showView(true));
  dayPicker.addEventListener('change', () => showDay(dayPicker.value));
  $('#healthPrev').addEventListener('click', () => showDay(dayKey(addDays(parseKey(selectedDay), -1))));
  $('#healthNext').addEventListener('click', () => showDay(dayKey(addDays(parseKey(selectedDay), 1))));
  $('#healthToday').addEventListener('click', () => showDay(todayKey()));
  // Marcar o desmarcar el día como completo (todas las comidas anotadas).
  $('#healthComplete').addEventListener('click', () => {
    const existing = entries.find((entry) => entry.kind === 'completo' && entry.date === selectedDay);
    try {
      if (existing) localStorage.removeItem(existing.key);
      else localStorage.setItem(diaryPrefix + crypto.randomUUID(), JSON.stringify({ kind: 'completo', date: selectedDay, created: Date.now() }));
      refresh(existing ? 'El día ya no está marcado como completo.' : 'Día marcado como completo: sus kcal cuentan para el promedio.');
    } catch {
      status.textContent = 'No se pudo guardar el registro en este navegador.';
    }
  });
  for (const button of document.querySelectorAll('[data-health-quick]')) {
    button.addEventListener('click', () => {
      registrar.close();
      const kind = button.dataset.healthQuick;
      const entry = { kind, date: selectedDay, value: 1, time: selectedDay === todayKey() ? currentTime() : '',
        note: '', site: '', created: Date.now() };
      try {
        localStorage.setItem(diaryPrefix + crypto.randomUUID(), JSON.stringify(entry));
        filter.value = '';
        refresh(types[kind].label + ' · Registro guardado.');
      } catch {
        status.textContent = 'No se pudo guardar el registro en este navegador.';
      }
    });
  }
  $('#healthCancel').addEventListener('click', () => editor.close());
  for (const button of document.querySelectorAll('[data-health-kind]')) {
    button.addEventListener('click', () => { registrar.close(); openEditor(button.dataset.healthKind); });
  }
  amount.addEventListener('input', () => amount.setCustomValidity(''));
  note.addEventListener('input', () => note.setCustomValidity(''));
  diastolic.addEventListener('input', () => diastolic.setCustomValidity(''));
  form.addEventListener('input', () => { formError.textContent = ''; });
  filter.addEventListener('change', () => { limit = 10; renderHistory(); });
  $('#healthMore').addEventListener('click', () => { limit += 10; renderHistory(); });
  window.addEventListener('storage', (event) => {
    if (event.key === null || healthKey(event.key)) refresh();
  });
})();
