/* «Contar cómo estoy»: escribir o dictar, revisar lo que entendió relato.js y guardar.
   Nada se guarda hasta tocar «Guardar». Todo se escribe junto: si algo falla, no queda nada a medias. */
(() => {
  'use strict';

  const R = window.FocoRegistros, entender = window.FocoRelato.entender;
  const V2 = 'foco.salud.v2.';
  const nf = new Intl.NumberFormat('es-UY', { maximumFractionDigits: 2, useGrouping: false });
  const entero = (min, max) => (v) => Number.isInteger(v) && v >= min && v <= max;
  const TIPOS = {
    sueno: { nombre: 'Sueño', unidad: 'h', vale: (v) => v >= 0 && v <= 24, rango: 'de 0 a 24 horas' },
    dolor: { nombre: 'Dolor', unidad: 'de 10', vale: entero(0, 10), rango: 'de 0 a 10, sin decimales' },
    caminata: { nombre: 'Caminata', unidad: 'min', vale: (v) => v > 0 && v <= 1440, rango: 'en minutos' },
    agua: { nombre: 'Agua', unidad: 'vasos', vale: entero(1, 40), rango: 'en vasos enteros' },
    hambre: { nombre: 'Hambre física', unidad: 'de 10', vale: entero(0, 10), rango: 'de 0 a 10, sin decimales' },
    bristol: { nombre: 'Bristol', unidad: 'de 7', vale: entero(1, 7), rango: 'de 1 a 7' },
  };
  const dialogo = $('#relatoDialog'), texto = $('#relatoTexto'), error = $('#relatoError'), lista = $('#relatoDatos');
  let entradas = [], datos = null; // null: todavía se está escribiendo

  document.addEventListener('salud:refresh', (e) => { entradas = e.detail.entries; });
  const deHoy = (kind) => entradas.filter((e) => e.kind === kind && e.date === todayKey());

  function mostrarPaso() {
    const revisar = datos !== null;
    $('#relatoTitulo').textContent = revisar ? 'Revisa y guarda' : 'Contar cómo estoy';
    $('#relatoEscribir').hidden = revisar;
    $('#relatoRevisar').hidden = $('#relatoVolver').hidden = !revisar;
    error.textContent = '';
    actualizarBoton();
    dialogo.scrollTop = 0;
  }
  function actualizarBoton() {
    const boton = $('#relatoSeguir'), n = datos?.length;
    $('#relatoNada').hidden = !!n;
    boton.textContent = datos === null ? 'Revisar' : n ? 'Guardar ' + n + (n === 1 ? ' dato' : ' datos') : 'Guardar en «Mi día»';
    boton.disabled = datos !== null && !n && !$('#relatoDiario').checked;
  }

  // Aclara qué pasa con lo que ya estaba anotado hoy.
  function detalle(d) {
    if (d.tipo === 'sueno') { const [previo] = deHoy('sueno'); if (previo) return 'Reemplaza las ' + nf.format(previo.value) + ' h anotadas hoy'; }
    if (d.tipo === 'agua') { const ya = deHoy('agua').reduce((t, e) => t + e.value, 0); if (ya) return 'Se suma a ' + nf.format(ya) + ' de hoy'; }
    return d.metros ? nf.format(d.metros) + ' m' : '';
  }
  function fila(d) {
    const t = TIPOS[d.tipo], li = document.createElement('li'), info = document.createElement('div'), nota = document.createElement('small');
    const numero = document.createElement('input'), unidad = document.createElement('span'), quitar = document.createElement('button');
    info.append(t.nombre);
    if (d.tipo === 'dolor') {
      const zona = document.createElement('input');
      zona.value = d.zona; zona.placeholder = 'Zona (opcional)'; zona.maxLength = 60;
      zona.setAttribute('list', 'painZones'); zona.setAttribute('aria-label', 'Zona del dolor');
      zona.addEventListener('input', () => { d.zona = zona.value.trim(); });
      info.append(zona);
    }
    const marcar = () => {
      const falta = d.valor === null;
      nota.textContent = falta ? 'Falta completar' : detalle(d);
      nota.className = falta ? 'falta' : '';
      numero.classList.toggle('falta', falta);
    };
    info.append(nota);
    numero.className = 'numero'; numero.inputMode = 'decimal'; numero.maxLength = 6; numero.autocomplete = 'off';
    numero.value = d.valor === null ? '' : nf.format(d.valor);
    numero.setAttribute('aria-label', t.nombre + ', ' + t.rango);
    numero.addEventListener('input', () => {
      const v = numero.value.trim();
      d.valor = /^\d+(?:[.,]\d+)?$/.test(v) ? Number(v.replace(',', '.')) : null;
      error.textContent = '';
      marcar();
    });
    unidad.className = 'unidad'; unidad.textContent = t.unidad;
    quitar.type = 'button'; quitar.textContent = '✕'; quitar.setAttribute('aria-label', 'Quitar ' + t.nombre);
    quitar.addEventListener('click', () => { datos.splice(datos.indexOf(d), 1); li.remove(); error.textContent = ''; actualizarBoton(); });
    marcar();
    li.append(info, numero, unidad, quitar);
    return li;
  }

  function revisar() {
    if (!texto.value.trim()) { error.textContent = 'Cuenta algo primero.'; return; }
    const r = entender(texto.value);
    datos = r.datos.map((d) => ({ ...d }));
    $('#relatoDicho').textContent = texto.value.trim();
    lista.replaceChildren(...datos.map(fila));
    $('#relatoAvisos').replaceChildren(...r.avisos.map((a) => { const p = document.createElement('p'); p.textContent = a; return p; }));
    document.activeElement?.blur(); // baja el teclado para ver todo
    mostrarPaso();
  }

  function guardar() {
    for (const d of datos) {
      const t = TIPOS[d.tipo], nombre = t.nombre + (d.zona ? ' en ' + d.zona.toLocaleLowerCase('es') : '');
      if (d.valor === null) { error.textContent = nombre + ': falta el número. Complétalo o quítalo con ✕.'; return; }
      if (!t.vale(d.valor)) { error.textContent = nombre + ' va ' + t.rango + '.'; return; }
    }
    const fecha = todayKey(), hora = new Date().toTimeString().slice(0, 5), pares = [];
    const base = (kind) => ({ kind, date: fecha, value: null, site: '', time: hora, note: '', created: Date.now() });
    const nuevo = (registro) => pares.push([V2 + crypto.randomUUID(), JSON.stringify(registro)]);
    // Sueño y «Mi día» son uno por fecha: se corrige el que haya, sin perder el resto de sus datos.
    const delDia = (kind, cambios) => {
      const [previo] = deHoy(kind), { key, raw, ...antes } = previo || {};
      pares.push([key || V2 + kind + '.' + fecha, JSON.stringify({ ...base(kind), time: '', ...antes, ...cambios })]);
    };
    for (const d of datos) {
      if (d.tipo === 'sueno') delDia('sueno', { value: d.valor });
      else if (d.tipo === 'agua') nuevo({ ...base('agua'), value: d.valor });
      else if (d.tipo === 'dolor') nuevo({ ...base('movilidad'), measures: { 'Dolor (0–10)': String(d.valor), ...(d.zona && { 'Zona del dolor': d.zona }) } });
      else if (d.tipo === 'hambre') nuevo({ ...base('apetito'), measures: { 'Hambre física (0–10)': String(d.valor) } });
      else if (d.tipo === 'bristol') nuevo({ ...base('digestivo'), measures: { 'Escala de Bristol (1–7)': String(d.valor) } });
      else {
        // Misma validación y formato que «+ Caminata», pero se escribe con lo demás.
        R.guardarCaminata({ getItem: () => null, setItem: (k, v) => pares.push([k, v]) },
          { fecha, hora, minutos: d.valor, metros: d.metros ?? null, terreno: '', descansos: null, motivo: '', nota: '', dolor: { durante: null, despues: null, diaSiguiente: null } });
      }
    }
    if ($('#relatoDiario').checked) {
      const nota = [deHoy('diario')[0]?.note, texto.value.trim()].filter(Boolean).join('\n\n');
      if (nota.length > 5000) { error.textContent = '«Mi día» ya está lleno. Desmarca la opción para guardar solo los datos.'; return; }
      delDia('diario', { note: nota });
    }
    try { R.escribirTodo(localStorage, pares); } catch {
      error.textContent = 'No se pudo guardar. No se cambió nada; revisa el espacio del teléfono e inténtalo otra vez.';
      return;
    }
    const n = datos.length;
    texto.value = '';
    datos = null;
    dialogo.close();
    window.dispatchEvent(new StorageEvent('storage', { key: null })); // que Mi salud y Caminar vuelvan a leer
    const aviso = $('#healthStatus');
    aviso.textContent = n ? 'Guardado: ' + n + (n === 1 ? ' dato.' : ' datos.') : 'Guardado en «Mi día».';
    setTimeout(() => { aviso.textContent = ''; }, 4000);
  }

  $('#relatoBtn').addEventListener('click', () => { datos = null; $('#relatoDiario').checked = true; mostrarPaso(); dialogo.showModal(); });
  $('#relatoCerrar').addEventListener('click', () => dialogo.close()); // lo escrito queda por si vuelves
  $('#relatoVolver').addEventListener('click', () => { datos = null; mostrarPaso(); texto.focus(); });
  $('#relatoDiario').addEventListener('change', actualizarBoton);
  texto.addEventListener('input', () => { error.textContent = ''; });
  $('#relatoForm').addEventListener('submit', (e) => { e.preventDefault(); if (datos === null) revisar(); else guardar(); });
})();
