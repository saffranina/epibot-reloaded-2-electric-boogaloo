/* Estimaciones por ingrediente. Los valores de referencia se guardan con la
   comida para que los registros sigan siendo reproducibles al editarse. */
const mealCalculator = (() => {
  'use strict';

  // Kcal por 100 g de porción comestible. Ministerio de Salud, SARA 2,
  // tablas de macronutrientes 1–10. https://iah.salud.gob.ar/doc/720.pdf
  const foods = [
    ['Aceite de girasol', 900], ['Aceite de oliva', 900], ['Arándanos', 54],
    ['Arroz blanco crudo', 339], ['Arroz blanco hervido', 126],
    ['Arroz integral crudo', 350], ['Arroz integral hervido', 116],
    ['Atún en lata al natural', 86], ['Atún en lata en aceite', 190],
    ['Avena arrollada cruda', 357], ['Banana', 92],
    ['Carne vacuna magra al horno o parrilla', 198],
    ['Fideos secos antes de cocinar', 352], ['Fideos secos ya hervidos', 148],
    ['Frutilla', 31], ['Harina de trigo cruda', 329], ['Huevo de gallina hervido', 156],
    ['Leche entera fluida sin fortificar', 58], ['Lentejas crudas', 301], ['Lentejas hervidas', 88],
    ['Manzana con piel', 48], ['Naranja', 43], ['Palta', 190], ['Pan blanco lactal', 244],
    ['Pan francés sin grasa agregada', 268], ['Papa cruda', 79], ['Papa hervida', 81],
    ['Pechuga de pollo sin piel al horno o parrilla', 151], ['Pechuga de pollo sin piel cruda', 114],
    ['Pera', 55], ['Queso crema entero', 245], ['Queso cremoso', 310],
    ['Tomates cherry crudos', 23], ['Yogur entero natural', 62],
    ['Zanahoria cruda', 43], ['Zanahoria hervida', 26], ['Zapallo hervido', 28],
  ];

  const panel = $('#mealCalculator');
  const dialog = $('#ingredientDialog');
  const form = $('#ingredientForm');
  const source = $('#ingredientSource');
  const food = $('#ingredientFood');
  const unit = $('#ingredientUnit');
  const name = $('#ingredientName');
  const base = $('#ingredientBase');
  const energy = $('#ingredientKcal');
  const qty = $('#ingredientQty');
  const mealAmount = $('#healthAmount');
  const addButton = $('#ingredientAdd');
  const display = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 1 });
  const decimal = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 12, useGrouping: false });
  let parts = [];
  let editIndex = -1;
  let manualAmount = '';

  function calories(part) {
    return part.kcal * part.qty / part.base;
  }

  function quantityText(part) {
    const suffix = part.unit === 'portion' ? (part.qty === 1 ? 'porción' : 'porciones') : part.unit;
    return decimal.format(part.qty) + ' ' + suffix;
  }

  function describe(part) {
    return part.name + ' (' + quantityText(part) + ', ' + display.format(calories(part)) + ' kcal)';
  }

  function renderParts() {
    const list = $('#mealParts');
    list.replaceChildren();
    parts.forEach((part, index) => {
      const item = document.createElement('li');
      const detail = document.createElement('div');
      const subtitle = document.createElement('small');
      subtitle.textContent = quantityText(part) + ' · ' + display.format(calories(part)) + ' kcal';
      detail.append(part.name, subtitle);
      const edit = document.createElement('button');
      edit.type = 'button';
      edit.className = 'link-btn';
      edit.textContent = 'Editar';
      edit.setAttribute('aria-label', 'Editar ingrediente ' + part.name);
      edit.addEventListener('click', () => openPart(index));
      item.append(detail, edit);
      list.append(item);
    });
    const calculated = parts.length > 0;
    mealAmount.readOnly = calculated;
    mealAmount.setCustomValidity('');
    $('#healthAmountLabel').textContent = calculated ? 'Total estimado de la comida (kcal)' : 'Energía (kcal, opcional)';
    // Redondear solo después de sumar todos los aportes.
    const total = parts.reduce((sum, part) => sum + calories(part), 0);
    mealAmount.value = calculated ? decimal.format(Math.round(total * 10) / 10) : manualAmount;
    addButton.textContent = calculated ? '+ Otro ingrediente' : 'Calcular con ingredientes';
  }

  function reset(isMeal, savedParts) {
    panel.hidden = !isMeal;
    parts = Array.isArray(savedParts) ? savedParts.slice() : [];
    manualAmount = parts.length ? '' : mealAmount.value;
    mealAmount.readOnly = false;
    if (isMeal) renderParts();
  }

  function syncFields() {
    const custom = source.value === 'label';
    const portions = unit.value === 'portion';
    $('#catalogFields').hidden = custom;
    food.disabled = custom;
    $('#labelFields').hidden = !custom;
    $('#labelFields').disabled = !custom;
    $('#ingredientBaseRow').hidden = portions;
    base.disabled = portions;
    $('#ingredientBaseLabel').textContent = 'Tamaño de la porción de la etiqueta (' + unit.value + ')';
    $('#ingredientKcalLabel').textContent = 'Kcal por porción de la etiqueta';
    $('#ingredientQtyLabel').textContent = custom && portions ? 'Porciones que consumiste' :
      'Cantidad que consumiste (' + (custom ? unit.value : 'g') + ')';
  }

  function openPart(index) {
    editIndex = index;
    const part = parts[index];
    form.reset();
    for (const field of [qty, name, base, energy]) field.setCustomValidity('');
    const items = foods.slice();
    if (part?.source === 'sara' && !items.some(([n, k]) => n === part.name && k === part.kcal)) {
      items.push([part.name, part.kcal]);
    }
    food.replaceChildren(new Option('Elegí un alimento', ''));
    for (const [label, kcal] of items) {
      const option = new Option(label, label);
      option.dataset.kcal = String(kcal);
      food.add(option);
      if (part?.source === 'sara' && label === part.name && kcal === part.kcal) option.selected = true;
    }
    source.value = part?.source || 'sara';
    unit.value = part?.unit || 'portion';
    if (part?.source === 'label') {
      name.value = part.name;
      base.value = decimal.format(part.base);
      energy.value = decimal.format(part.kcal);
    }
    qty.value = part ? decimal.format(part.qty) : '';
    if (!parts.length) manualAmount = mealAmount.value;
    $('#ingredientTitle').textContent = part ? 'Editar ingrediente' : 'Agregar ingrediente';
    $('#ingredientApply').textContent = part ? 'Aplicar cambio' : 'Agregar';
    $('#ingredientRemove').hidden = !part;
    $('#ingredientReplaces').hidden = !!parts.length || !manualAmount.trim();
    syncFields();
    preview();
    dialog.showModal();
  }

  function readDecimal(field, allowZero, report) {
    const raw = field.value.trim();
    const value = Number(raw.replace(',', '.'));
    if (/^(?:\d+|\d*[.,]\d+)$/.test(raw) && Number.isFinite(value) && (allowZero || value > 0)) return value;
    if (report) {
      field.setCustomValidity(allowZero ? 'Ingresá las kcal de la etiqueta, en números.' : 'Ingresá una cantidad mayor que cero.');
      field.reportValidity();
    }
    return null;
  }

  function readPart(report) {
    const custom = source.value === 'label';
    const part = { source: source.value, name: custom ? name.value.trim() : food.value,
      unit: custom ? unit.value : 'g', base: 100, kcal: 0, qty: 0 };
    if (!part.name) {
      if (report && custom) {
        name.setCustomValidity('Escribí el nombre del producto.');
        name.reportValidity();
      }
      return null;
    }
    if (custom) {
      part.base = part.unit === 'portion' ? 1 : readDecimal(base, false, report);
      if (part.base === null) return null;
      part.kcal = readDecimal(energy, true, report);
      if (part.kcal === null) return null;
    } else {
      part.kcal = Number(food.selectedOptions[0].dataset.kcal);
    }
    part.qty = readDecimal(qty, false, report);
    if (part.qty === null) return null;
    if (calories(part) > Number.MAX_SAFE_INTEGER / 10) {
      if (report) {
        qty.setCustomValidity('Revisá la cantidad y el tamaño de la porción.');
        qty.reportValidity();
      }
      return null;
    }
    return part;
  }

  function preview() {
    const reference = food.selectedOptions[0]?.dataset.kcal;
    $('#ingredientReference').textContent = reference == null ? 'Valores por 100 g de parte comestible.' :
      reference + ' kcal por 100 g de parte comestible.';
    const part = readPart(false);
    $('#ingredientPreview').textContent = part ? display.format(calories(part)) + ' kcal' : '—';
  }

  addButton.addEventListener('click', () => openPart(-1));
  $('#ingredientCancel').addEventListener('click', () => dialog.close());
  $('#ingredientRemove').addEventListener('click', () => {
    parts.splice(editIndex, 1);
    renderParts();
    dialog.close();
    addButton.focus();
  });
  form.addEventListener('input', (event) => {
    for (const field of [qty, name, base, energy]) field.setCustomValidity('');
    if (event.target === unit || event.target === source) syncFields();
    preview();
  });
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const part = readPart(true);
    if (!part) return;
    if (editIndex < 0) parts.push(part);
    else parts[editIndex] = part;
    renderParts();
    dialog.close();
    addButton.focus();
  });

  return { reset, describe, get ingredients() { return parts; } };
})();
