/* «Contar cómo estoy»: escribir o dictar, revisar lo que entendió relato.js y guardar.
   Nada se guarda hasta tocar «Guardar». Todo se escribe junto: si algo falla, no queda nada a medias. */
(() => {
  'use strict';

  const R = window.FocoRegistros, L = window.FocoRelato;
  const puente = location.protocol === 'capacitor:' ? window.Capacitor?.Plugins?.FocoActividad : null;
  const V2 = 'foco.salud.v2.';
  const nf = new Intl.NumberFormat('es-UY', { maximumFractionDigits: 2, useGrouping: false });
  const entero = (min, max) => (v) => Number.isInteger(v) && v >= min && v <= max;
  const TIPOS = {
    sueno: { nombre: 'Sueño', unidad: 'h', vale: (v) => v >= 0 && v <= 24, rango: 'de 0 a 24 horas' },
    dolor: { nombre: 'Dolor', unidad: 'de 10', vale: entero(0, 10), rango: 'de 0 a 10, sin decimales' },
    caminata: { nombre: 'Caminata', unidad: 'min', vale: (v) => v > 0 && v <= 1440, rango: 'en minutos' },
    agua: { nombre: 'Agua', unidad: 'vasos', vale: entero(1, 40), rango: 'en vasos enteros' },
    hambre: { nombre: 'Hambre física', unidad: 'de 10', vale: entero(0, 10), rango: 'de 0 a 10, sin decimales' },
    escala: { unidad: 'de 10', vale: entero(0, 10), rango: 'de 0 a 10, sin decimales' },
    bristol: { nombre: 'Bristol', unidad: 'de 7', vale: entero(1, 7), rango: 'de 1 a 7' },
  };
  const dialogo = $('#relatoDialog'), texto = $('#relatoTexto'), error = $('#relatoError'), lista = $('#relatoDatos');
  let entradas = [], datos = null; // null: todavía se está escribiendo
  let fecha = todayKey(), desdeDiario = false, turno = 0;
  const nombreDe = (d) => d.medida || TIPOS[d.tipo].nombre;
  const claveDe = (d) => (d.tipo === 'hambre' ? 'Hambre física' : nombreDe(d)) + '|' + (d.zona || '').toLocaleLowerCase('es');

  document.addEventListener('salud:refresh', (e) => { entradas = e.detail.entries; });
  const deHoy = (kind) => entradas.filter((e) => e.kind === kind && e.date === fecha);

  function mostrarPaso() {
    const revisar = datos !== null;
    $('#relatoTitulo').textContent = revisar ? 'Revisa y guarda' : 'Contar cómo estoy';
    $('#relatoEscribir').hidden = revisar;
    $('#relatoRevisar').hidden = !revisar;
    $('#relatoVolver').hidden = !revisar || desdeDiario;
    document.querySelector('.relato-diario').hidden = desdeDiario;
    error.textContent = '';
    actualizarBoton();
    dialogo.scrollTop = 0;
  }
  function actualizarBoton() {
    const boton = $('#relatoSeguir'), n = datos?.length;
    $('#relatoNada').hidden = !!n;
    boton.textContent = datos === null ? 'Revisar' : n ? 'Guardar ' + n + (n === 1 ? ' dato' : ' datos') : 'Guardar en «Mi día»';
    boton.disabled = datos !== null && !n && (desdeDiario || !$('#relatoDiario').checked);
  }

  // Aclara qué pasa con lo que ya estaba anotado hoy.
  function detalle(d) {
    if (d.tipo === 'sueno') { const [previo] = deHoy('sueno'); if (previo) return 'Reemplaza las ' + nf.format(previo.value) + ' h anotadas hoy'; }
    if (d.tipo === 'agua') { const ya = deHoy('agua').reduce((t, e) => t + e.value, 0); if (ya) return 'Se suma a ' + nf.format(ya) + ' de hoy'; }
    const medida = d.tipo === 'dolor' ? 'Dolor (0–10)' : d.tipo === 'escala' || d.tipo === 'hambre' ? (d.medida || 'Hambre física') + ' (0–10)' : null;
    const previo = medida && entradas.find((e) => e.date === fecha && e.measures?.[medida] !== undefined && (d.tipo !== 'dolor' || (e.measures['Zona del dolor'] || '').toLocaleLowerCase('es') === (d.zona || '').toLocaleLowerCase('es')));
    if (previo) return 'Ese día ya anotaste ' + previo.measures[medida];
    return d.metros ? nf.format(d.metros) + ' m' : '';
  }
  function fila(d) {
    const t = TIPOS[d.tipo], li = document.createElement('li'), info = document.createElement('div'), nota = document.createElement('small');
    const numero = document.createElement('input'), unidad = document.createElement('span'), quitar = document.createElement('button');
    info.append(nombreDe(d));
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
    if (d.cita) { const c = document.createElement('small'); c.className = 'cita'; c.textContent = (d.ia ? 'IA' : 'Estimado') + ': «' + d.cita + '»'; info.append(c); }
    numero.className = 'numero'; numero.inputMode = 'decimal'; numero.maxLength = 6; numero.autocomplete = 'off';
    numero.value = d.valor === null ? '' : nf.format(d.valor);
    numero.setAttribute('aria-label', nombreDe(d) + ', ' + t.rango);
    numero.addEventListener('input', () => {
      const v = numero.value.trim();
      d.valor = /^\d+(?:[.,]\d+)?$/.test(v) ? Number(v.replace(',', '.')) : null;
      error.textContent = '';
      marcar();
    });
    unidad.className = 'unidad'; unidad.textContent = t.unidad;
    quitar.type = 'button'; quitar.textContent = '✕'; quitar.setAttribute('aria-label', 'Quitar ' + nombreDe(d));
    quitar.addEventListener('click', () => { datos.splice(datos.indexOf(d), 1); li.remove(); error.textContent = ''; actualizarBoton(); });
    marcar();
    li.append(info, numero, unidad, quitar);
    return li;
  }

  function revisar() {
    if (!texto.value.trim()) { error.textContent = 'Cuenta algo primero.'; return; }
    analizar(texto.value.trim());
  }

  function analizar(dicho) {
    const r = L.escalizar(dicho);
    // «Dormí pésimo» no pide las horas si ese día ya están anotadas.
    datos = r.datos.filter((d) => !(d.tipo === 'sueno' && d.valor === null && deHoy('sueno').length)).map((d) => ({ ...d }));
    $('#relatoDicho').textContent = dicho;
    lista.replaceChildren(...datos.map(fila));
    $('#relatoAvisos').replaceChildren(...r.avisos.map((a) => { const p = document.createElement('p'); p.textContent = a; return p; }));
    document.activeElement?.blur(); // baja el teclado para ver todo
    mostrarPaso();
    consultarIA(r.dudas);
    return r;
  }

  // Las frases que las reglas no entienden van, de a una, a la IA que corre dentro del iPhone. Lo que encuentra se suma a la lista.
  async function consultarIA(dudas) {
    const mio = ++turno, linea = $('#relatoIA'), decir = (t) => { linea.textContent = t; linea.hidden = !t; };
    decir('');
    if (!puente || !dudas.length) return 0;
    let nuevos = 0, fallos = 0;
    try {
      const { estado } = await puente.estadoIA();
      if (mio !== turno) return 0;
      if (estado !== 'disponible') {
        decir({ apagada: 'Para que entienda más frases, activa Apple Intelligence en Ajustes del iPhone.', descargando: 'La IA del iPhone todavía se está descargando. Por ahora leí lo que reconozco sin ella.' }[estado] || '');
        return 0;
      }
      for (const [i, cita] of dudas.entries()) {
        decir('La IA del iPhone está leyendo… ' + (i + 1) + ' de ' + dudas.length);
        const m = await puente.clasificar({ frase: cita }).catch(() => { fallos++; return null; });
        if (mio !== turno || datos === null) return nuevos;
        const d = m && L.deLaIA({ cita, ...m });
        if (!d || datos.some((x) => claveDe(x) === claveDe(d))) continue;
        datos.push(d);
        lista.append(fila(d));
        nuevos++;
        actualizarBoton();
      }
    } catch { /* sin IA queda lo que leyeron las reglas */ }
    if (mio === turno) decir(fallos ? 'La IA del iPhone no pudo leer ' + (fallos === 1 ? 'una frase' : fallos + ' frases') + '. Si falta algo, agrégalo desde + Registrar.' : '');
    return nuevos;
  }

  // Después de guardar «Mi día»: ofrece pasar a escalas lo que dice el texto nuevo, en la fecha de ese día.
  async function ofrecerDiario(dicho, dia) {
    if (!dicho.trim()) return;
    const r = L.escalizar(dicho);
    if (!r.datos.length && !(puente && r.dudas.length)) return;
    fecha = dia;
    desdeDiario = true;
    analizar(dicho.trim());
    dialogo.showModal();
  }
  window.FocoContar = { ofrecerDiario };

  function guardar() {
    for (const d of datos) {
      const t = TIPOS[d.tipo], nombre = nombreDe(d) + (d.zona ? ' en ' + d.zona.toLocaleLowerCase('es') : '');
      if (d.valor === null) { error.textContent = nombre + ': falta el número. Complétalo o quítalo con ✕.'; return; }
      if (!t.vale(d.valor)) { error.textContent = nombre + ' va ' + t.rango + '.'; return; }
    }
    const hora = fecha === todayKey() ? new Date().toTimeString().slice(0, 5) : '', pares = [], estimadas = new Map();
    // Lo que salió de palabras queda marcado, con la frase de donde vino.
    const marca = (d) => (d.estimado ? { estimado: true, note: 'Estimado del texto: «' + d.cita + '»' } : {});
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
      else if (d.tipo === 'dolor') nuevo({ ...base('movilidad'), ...marca(d), measures: { 'Dolor (0–10)': String(d.valor), ...(d.zona && { 'Zona del dolor': d.zona }) } });
      else if (d.tipo === 'hambre') nuevo({ ...base('apetito'), ...marca(d), measures: { 'Hambre física (0–10)': String(d.valor) } });
      else if (d.tipo === 'escala') {
        const e = estimadas.get(d.kind) || { ...base(d.kind), estimado: true, measures: {}, citas: [] };
        e.measures[d.medida + ' (0–10)'] = String(d.valor);
        if (!e.citas.includes(d.cita)) e.citas.push(d.cita);
        estimadas.set(d.kind, e);
      } else if (d.tipo === 'bristol') nuevo({ ...base('digestivo'), measures: { 'Escala de Bristol (1–7)': String(d.valor) } });
      else {
        // Misma validación y formato que «+ Caminata», pero se escribe con lo demás.
        R.guardarCaminata({ getItem: () => null, setItem: (k, v) => pares.push([k, v]) },
          { fecha, hora, minutos: d.valor, metros: d.metros ?? null, terreno: '', descansos: null, motivo: '', nota: '', dolor: { durante: null, despues: null, diaSiguiente: null } });
      }
    }
    for (const { citas, ...e } of estimadas.values()) nuevo({ ...e, note: 'Estimado del texto: ' + citas.map((x) => '«' + x + '»').join(', ') });
    if (!desdeDiario && $('#relatoDiario').checked) {
      const nota = [deHoy('diario')[0]?.note, texto.value.trim()].filter(Boolean).join('\n\n');
      if (nota.length > 5000) { error.textContent = '«Mi día» ya está lleno. Desmarca la opción para guardar solo los datos.'; return; }
      delDia('diario', { note: nota });
    }
    try { R.escribirTodo(localStorage, pares); } catch {
      error.textContent = 'No se pudo guardar. No se cambió nada; revisa el espacio del teléfono e inténtalo otra vez.';
      return;
    }
    const n = datos.length;
    if (!desdeDiario) texto.value = '';
    datos = null;
    dialogo.close();
    window.dispatchEvent(new StorageEvent('storage', { key: null })); // que Mi salud y Caminar vuelvan a leer
    const aviso = $('#healthStatus');
    aviso.textContent = n ? 'Guardado: ' + n + (n === 1 ? ' dato.' : ' datos.') : 'Guardado en «Mi día».';
    setTimeout(() => { aviso.textContent = ''; }, 4000);
  }

  dialogo.addEventListener('close', () => { turno++; });
  $('#relatoBtn').addEventListener('click', () => { datos = null; fecha = todayKey(); desdeDiario = false; $('#relatoDiario').checked = true; mostrarPaso(); dialogo.showModal(); });
  $('#relatoCerrar').addEventListener('click', () => dialogo.close()); // lo escrito queda por si vuelves
  $('#relatoVolver').addEventListener('click', () => { turno++; datos = null; mostrarPaso(); texto.focus(); });
  $('#relatoDiario').addEventListener('change', actualizarBoton);
  texto.addEventListener('input', () => { error.textContent = ''; });
  $('#relatoForm').addEventListener('submit', (e) => { e.preventDefault(); if (datos === null) revisar(); else guardar(); });
})();
