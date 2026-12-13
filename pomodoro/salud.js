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
  };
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

  function entryTitle(entry) {
    const type = types[entry.kind];
    const label = entry.meal || (entry.kind === 'comida' && !entry.note && !entry.ingredients?.length ? 'Energía' : type.label);
    if (entry.kind === 'presion') return label + ' · ' + entry.value + '/' + entry.diastolic + ' mmHg';
    if (entry.value == null) return label;
    const unit = entry.value === 1 && type.singular ? type.singular : type.unit;
    return label + ' · ' + number.format(entry.value) + ' ' + unit;
  }

  function renderHistory() {
    const visible = entries.filter((entry) =>
      (allDates || entry.date === selectedDay) && (!filter.value || entry.kind === filter.value)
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
      if (entry.note) {
        const detail = document.createElement('p');
        detail.textContent = entry.note;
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
      const action = dialog.querySelector('[data-health-kind="' + kind + '"]');
      action.textContent = (total ? 'Editar ' : 'Cargar ') + (kind === 'pasos' ? 'pasos' : 'horas');
      if (kind === 'pasos') $('#healthStepsUnit').textContent = total?.value === 1 ? 'paso' : 'pasos';
    }
    const pressure = daily.find((entry) => entry.kind === 'presion');
    $('#healthPressure').textContent = pressure ? 'Última presión del día · ' + pressure.value + '/' +
      pressure.diastolic + ' mmHg' + (pressure.time ? ' · ' + pressure.time : '') : '';
    const weight = throughDay.find((entry) => entry.kind === 'peso');
    const height = throughDay.find((entry) => entry.kind === 'altura');
    const dose = throughDay.find((entry) => entry.kind === 'wegovy');
    $('#healthWeight').textContent = weight ? number.format(weight.value) : '—';
    $('#healthWeightDate').textContent = weight ? formatDate(weight.date) : 'Todavía no hay pesajes.';
    $('#healthBmi').textContent = weight && height ? bmi(weight.value, height.value) : '—';
    $('#healthHeight').textContent = height ? 'Altura · ' + number.format(height.value) + ' cm' : 'Cargar altura';
    $('#healthDose').textContent = dose ? number.format(dose.value) + ' mg' : '—';
    $('#healthDoseDate').textContent = dose ? formatDate(dose.date) : 'Todavía no hay aplicaciones.';
    drawTrend(throughDay);
  }

  function refresh(message = '') {
    try {
      entries = readEntries();
      $('#healthDaily').hidden = allDates;
      $('#healthHistoryBtn').setAttribute('aria-pressed', String(allDates));
      $('#healthDiaryBtn').setAttribute('aria-pressed', String(!allDates));
      $('#healthListTitle').textContent = allDates ? 'Todos los registros' : 'Registros del día';
      dayPicker.value = selectedDay;
      dayPicker.max = todayKey();
      $('#healthNext').disabled = selectedDay >= dayPicker.max;
      if (!allDates) renderDay();
      renderHistory();
      $('#healthExport').disabled = !entries.length;
      status.textContent = message;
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
    note.required = kind === 'bienestar';
    $('#healthNoteLabel').textContent = isMeal ? '¿Qué comiste? (opcional)' : note.required ? '¿Cómo te sentiste?' : 'Nota (opcional)';
    note.value = entry?.note || '';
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
      localStorage.setItem(key, JSON.stringify(entry));
    } catch {
      formError.textContent = 'No se pudo guardar. Revisá el espacio y los permisos de almacenamiento del navegador.';
      return;
    }
    editor.close();
    if (!allDates) selectedDay = dateField.value;
    if (filter.value && filter.value !== kind) filter.value = '';
    refresh('Registro guardado.');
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
    refresh();
    if ($('#healthExport').disabled) return;
    const rows = [['Fecha', 'Registro', 'Peso (kg)', 'Dosis aplicada (mg)', 'Lugar de aplicación', 'Nota',
      'Hora', 'Comida', 'kcal', 'Vasos de agua', 'Cafés', 'Pasos del día', 'Sueño (h)', 'Sistólica (mmHg)',
      'Diastólica (mmHg)', 'Altura (cm)', 'IMC (kg/m²)', 'Ingredientes de la comida']];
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
        (entry.ingredients || []).map(mealCalculator.describe).join(' · ')]);
    }
    const csv = rows.map((row) => row.map(csvCell).join(';')).join('\r\n');
    const url = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }));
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

  function showView(history) {
    allDates = history;
    filter.value = '';
    limit = 10;
    refresh();
  }

  for (const [value, spec] of Object.entries(types)) filter.add(new Option(spec.label, value));
  $('#healthBtn').addEventListener('click', () => {
    selectedDay = todayKey();
    showView(false);
    dialog.showModal();
  });
  $('#healthDiaryBtn').addEventListener('click', () => showView(false));
  $('#healthHistoryBtn').addEventListener('click', () => showView(true));
  dayPicker.addEventListener('change', () => showDay(dayPicker.value));
  $('#healthPrev').addEventListener('click', () => showDay(dayKey(addDays(parseKey(selectedDay), -1))));
  $('#healthNext').addEventListener('click', () => showDay(dayKey(addDays(parseKey(selectedDay), 1))));
  $('#healthToday').addEventListener('click', () => showDay(todayKey()));
  for (const button of dialog.querySelectorAll('[data-health-quick]')) {
    button.addEventListener('click', () => {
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
  for (const button of dialog.querySelectorAll('[data-health-kind]')) {
    button.addEventListener('click', () => openEditor(button.dataset.healthKind));
  }
  amount.addEventListener('input', () => amount.setCustomValidity(''));
  note.addEventListener('input', () => note.setCustomValidity(''));
  diastolic.addEventListener('input', () => diastolic.setCustomValidity(''));
  form.addEventListener('input', () => { formError.textContent = ''; });
  filter.addEventListener('change', () => { limit = 10; renderHistory(); });
  $('#healthMore').addEventListener('click', () => { limit += 10; renderHistory(); });
  window.addEventListener('storage', (event) => {
    if (dialog.open && (event.key === null || healthKey(event.key))) refresh();
  });
})();
