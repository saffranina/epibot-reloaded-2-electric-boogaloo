/* Mi salud comparte la pantalla de Foco. Cada registro tiene su propia clave
   para que dos pestañas puedan agregar entradas sin reemplazar el historial. */
(() => {
  'use strict';

  const prefix = 'foco.salud.v1.';
  const labels = { peso: 'Peso', wegovy: 'Wegovy', bienestar: 'Bienestar' };
  const dialog = $('#healthDialog');
  const editor = $('#healthEditor');
  const form = $('#healthForm');
  const dateField = $('#healthDate');
  const amount = $('#healthAmount');
  const note = $('#healthNote');
  const site = $('#healthSite');
  const filter = $('#healthFilter');
  const status = $('#healthStatus');
  const formError = $('#healthFormError');
  const number = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 12 });
  const decimalNumber = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 12, useGrouping: false });
  const shortDate = new Intl.DateTimeFormat('es-AR', { day: 'numeric', month: 'short', year: 'numeric' });
  const formatDate = (key) => shortDate.format(parseKey(key));
  let entries = [];
  let limit = 10;
  let kind = 'peso';
  let editing = null;

  function readEntries() {
    const result = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key?.startsWith(prefix)) continue;
      const raw = localStorage.getItem(key);
      if (raw === null) continue;
      const entry = JSON.parse(raw);
      result.push({ ...entry, key, raw });
    }
    return result.sort((a, b) =>
      b.date.localeCompare(a.date) || b.created - a.created || b.key.localeCompare(a.key)
    );
  }

  function drawTrend() {
    // Un punto por fecha. Si hay varios pesajes, se muestra el último de ese día.
    const days = new Map();
    for (const entry of entries) {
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
    if (entry.kind === 'peso') return 'Peso · ' + number.format(entry.value) + ' kg';
    if (entry.kind === 'wegovy') return 'Wegovy · ' + number.format(entry.value) + ' mg';
    return 'Bienestar';
  }

  function renderHistory() {
    const visible = entries.filter((entry) => !filter.value || entry.kind === filter.value);
    $('#healthEmpty').hidden = visible.length > 0;
    $('#healthEmpty').textContent = filter.value ? 'Todavía no hay registros de este tipo.' : 'Tus registros van a aparecer acá.';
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
      date.textContent = formatDate(entry.date) + (entry.site ? ' · ' + entry.site : '');
      info.append(title, date);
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

  function refresh(message = '') {
    try {
      entries = readEntries();
      const weight = entries.find((entry) => entry.kind === 'peso');
      const dose = entries.find((entry) => entry.kind === 'wegovy');
      $('#healthWeight').textContent = weight ? number.format(weight.value) : '—';
      $('#healthWeightDate').textContent = weight ? formatDate(weight.date) : 'Todavía no hay pesajes.';
      $('#healthDose').textContent = dose ? number.format(dose.value) + ' mg' : '—';
      $('#healthDoseDate').textContent = dose ? formatDate(dose.date) : 'Todavía no hay aplicaciones.';
      drawTrend();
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
    editing = entry;
    form.reset();
    formError.textContent = '';
    amount.setCustomValidity('');
    note.setCustomValidity('');
    const isWeight = kind === 'peso', isDose = kind === 'wegovy';
    $('#healthEditorTitle').textContent = (entry ? 'Editar ' : 'Registrar ') + (isDose ? 'aplicación de Wegovy' : kind);
    dateField.max = todayKey();
    dateField.value = entry?.date || dateField.max;
    $('#healthAmountRow').hidden = !(isWeight || isDose);
    $('#healthAmountLabel').textContent = isWeight ? 'Peso (kg)' : 'Dosis que te aplicaste (mg)';
    amount.required = isWeight || isDose;
    amount.value = entry?.value != null ? decimalNumber.format(entry.value) : '';
    $('#healthSiteRow').hidden = !isDose;
    site.value = entry?.site || '';
    note.required = kind === 'bienestar';
    $('#healthNoteLabel').textContent = note.required ? '¿Cómo te sentiste?' : 'Nota (opcional)';
    note.value = entry?.note || '';
    $('#healthDelete').hidden = !entry;
    editor.showModal();
  }

  function stillCurrent() {
    if (!editing || localStorage.getItem(editing.key) === editing.raw) return true;
    formError.textContent = 'El registro cambió en otra pestaña. Cerrá el formulario y volvé a abrirlo.';
    refresh();
    return false;
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const numeric = amount.value.trim();
    const value = kind === 'bienestar' ? null : Number(numeric.replace(',', '.'));
    if (value !== null && (!/^(?:\d+|\d*[.,]\d+)$/.test(numeric) || !Number.isFinite(value) || value <= 0)) {
      amount.setCustomValidity('Ingresá un número mayor que cero. Podés usar coma o punto.');
      amount.reportValidity();
      return;
    }
    if (note.required && !note.value.trim()) {
      note.setCustomValidity('Escribí cómo te sentiste.');
      note.reportValidity();
      return;
    }
    try {
      if (!stillCurrent()) return;
      const key = editing?.key || prefix + crypto.randomUUID();
      const entry = { kind, date: dateField.value, value, site: kind === 'wegovy' ? site.value : '',
        note: note.value.trim(), created: editing?.created ?? Date.now() };
      localStorage.setItem(key, JSON.stringify(entry));
    } catch {
      formError.textContent = 'No se pudo guardar. Revisá el espacio y los permisos de almacenamiento del navegador.';
      return;
    }
    editor.close();
    if (filter.value && filter.value !== kind) filter.value = '';
    refresh('Registro guardado.');
  });

  $('#healthDelete').addEventListener('click', () => {
    if (!editing || !window.confirm('¿Eliminar este registro de ' + labels[kind] + ' del ' + formatDate(editing.date) + '?')) return;
    try {
      if (!stillCurrent()) return;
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
    const rows = [['Fecha', 'Registro', 'Peso (kg)', 'Dosis aplicada (mg)', 'Lugar de aplicación', 'Nota']];
    for (const entry of [...entries].reverse()) {
      const decimal = entry.value == null ? '' : decimalNumber.format(entry.value);
      rows.push([entry.date, labels[entry.kind], entry.kind === 'peso' ? decimal : '',
        entry.kind === 'wegovy' ? decimal : '', entry.site, entry.note]);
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

  $('#healthBtn').addEventListener('click', () => {
    limit = 10;
    refresh();
    dialog.showModal();
  });
  $('#healthCancel').addEventListener('click', () => editor.close());
  for (const button of dialog.querySelectorAll('[data-health-kind]')) {
    button.addEventListener('click', () => openEditor(button.dataset.healthKind));
  }
  amount.addEventListener('input', () => amount.setCustomValidity(''));
  note.addEventListener('input', () => note.setCustomValidity(''));
  filter.addEventListener('change', () => { limit = 10; renderHistory(); });
  $('#healthMore').addEventListener('click', () => { limit += 10; renderHistory(); });
  window.addEventListener('storage', (event) => {
    if (dialog.open && (event.key === null || event.key.startsWith(prefix))) refresh();
  });
})();
