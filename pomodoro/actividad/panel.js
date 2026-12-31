/* Pantalla de pasos, dolor, caminatas, dosis e integraciones.
   Los registros de Mi salud llegan con el aviso "salud:refresh"; desde acá no se modifican. */
(() => {
  'use strict';

  const C = window.FocoCalculos, D = window.FocoDosis, R = window.FocoRegistros, B = window.FocoRespaldo, P = window.FocoProveedor, I = window.FocoImportado;
  const proveedor = P.elegirProveedor(window);
  const nativa = location.protocol === 'capacitor:';
  const nf = new Intl.NumberFormat('es-UY', { maximumFractionDigits: 0 });
  const nf1 = new Intl.NumberFormat('es-UY', { maximumFractionDigits: 1 });
  const fechaCorta = new Intl.DateTimeFormat('es-UY', { weekday: 'short', day: 'numeric', month: 'short' });
  const fechaHora = new Intl.DateTimeFormat('es-UY', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false });
  const ORIGEN = { 'apple-salud': 'Apple Salud', simulado: 'Datos simulados', archivo: 'Archivo de Salud', manual: 'A mano' };
  const VACIO = { pasos: [], distancia: new Map(), sueno: new Map(), menstruacion: new Map() };

  let entradas = [];
  let importado = VACIO;

  const dia = (f) => fechaCorta.format(parseKey(f));
  const n = (v, formato = nf) => (v === null ? '—' : formato.format(v));
  function crear(etiqueta, texto, clase) {
    const e = document.createElement(etiqueta);
    if (texto !== undefined) e.textContent = texto;
    if (clase) e.className = clase;
    return e;
  }
  const boton = (texto, alTocar, clase = 'link-btn') => {
    const b = crear('button', texto, clase);
    b.type = 'button';
    b.addEventListener('click', alTocar);
    return b;
  };

  /* ---------- Panel ---------- */

  function pasosDe(fechas) {
    const manual = entradas.filter((e) => e.kind === 'pasos' && Number.isFinite(e.value)).map((e) => ({ fecha: e.date, pasos: e.value }));
    return R.combinarPasos(fechas, todayKey(), { apple: R.leerPasos(localStorage), archivo: importado.pasos, manual });
  }
  const textoDolor = (zonas) => (!zonas ? 'Sin registrar' : zonas[0].valor === 0 && !zonas[0].zona ? 'Sin dolor'
    : zonas.map((z) => (z.zona || 'Sin zona') + ' ' + z.valor).join(' · '));

  function pintarDias(caminatas, dolor) {
    const hoy = todayKey(), dias = pasosDe(C.fechasEntre(C.sumarDias(hoy, -6), hoy)).reverse();
    window.FocoResumen.pintar({ entradas, importado, dias: [...dias].reverse(), dolorHoy: textoDolor(dolor.get(hoy)), pendiente: R.pendientesDiaSiguiente(caminatas, hoy)[0] });
    const [actual] = dias, titulo = $('#caminarHoy');
    if (actual.pasos === null) titulo.replaceChildren(crear('span', 'Hoy todavía no hay pasos registrados.', 'sin-dato'));
    else titulo.replaceChildren(crear('b', n(actual.pasos)), ' pasos hoy, hasta ahora');
    $('#caminarDias').replaceChildren(...dias.map((d) => {
      const tr = crear('tr'), th = crear('th', dia(d.fecha)), pasos = crear('td'), zonas = dolor.get(d.fecha);
      th.scope = 'row';
      if (d.parcial) th.append(crear('small', d.fecha === hoy ? 'Hoy · parcial' : 'Parcial'));
      if (d.pasos === null) pasos.append(crear('span', 'Sin datos', 'sin-dato'));
      else {
        pasos.append(crear('strong', n(d.pasos)));
        pasos.append(crear('small', ORIGEN[d.origen] + (d.actualizado ? ' · ' + fechaHora.format(new Date(d.actualizado)) : '')));
        for (const o of d.otros) pasos.append(crear('small', 'También ' + ORIGEN[o.origen].toLowerCase() + ': ' + n(o.pasos)));
      }
      if (importado.distancia.has(d.fecha)) pasos.append(crear('small', nf1.format(importado.distancia.get(d.fecha) / 1000) + ' km · Archivo de Salud'));
      tr.append(th, pasos, crear('td', textoDolor(zonas), zonas ? '' : 'sin-dato'));
      return tr;
    }));
    $('#caminarPendientes').replaceChildren(...R.pendientesDiaSiguiente(caminatas, hoy).slice(0, 2).map((c) => {
      const caja = crear('div', undefined, 'pendiente');
      caja.append(crear('span', '¿Cómo estuvo el dolor al día siguiente de tu caminata del ' + dia(c.fecha) + '?'), boton('Anotar', () => abrirCaminata(c), ''));
      return caja;
    }));
  }

  function pintarComparacion(dolor) {
    const duracion = Number($('#compararDuracion').value), p = C.periodos(todayKey(), duracion);
    const rangos = [p.anterior, p.actual], fechas = rangos.map((r) => C.fechasEntre(r.desde, r.hasta));
    const dias = fechas.map(pasosDe), r = C.comparar(...dias), res = [r.anterior, r.actual];
    // Para el promedio móvil hacen falta también los 6 días previos.
    const movil = rangos.map((x) => C.promedioMovil(pasosDe(C.fechasEntre(C.sumarDias(x.hasta, -6), x.hasta)), 7).at(-1));
    const dolores = fechas.map((f) => C.resumirDolor(dolor, f));
    const fila = (titulo, celdas) => { const tr = crear('tr'), th = crear('th', titulo); th.scope = 'row'; tr.append(th, ...celdas.map((c) => crear('td', c))); return tr; };
    const corto = (f) => parseKey(f).toLocaleDateString('es-UY', { day: 'numeric', month: 'short' });
    const cabeza = crear('tr');
    cabeza.append(crear('th', ''), ...rangos.map((x) => crear('th', corto(x.desde) + ' al ' + corto(x.hasta))));
    $('#compararTitulos').replaceChildren(cabeza);
    $('#compararFilas').replaceChildren(
      fila('Pasos por día (media)', res.map((x) => n(x.media))),
      fila('Mediana', res.map((x) => n(x.mediana))),
      fila('Media sin el día más alto', res.map((x) => n(x.mediaSinMaximo))),
      fila('Días completos con pasos', res.map((x) => x.observados + ' de ' + x.diasPeriodo)),
      fila('Días parciales (no cuentan)', res.map((x) => String(x.parciales))),
      fila('Promedio móvil de 7 días al final', movil.map((x) => (x.media === null ? '—' : n(x.media) + ' (' + x.observados + ' días)'))),
      fila('Dolor máximo del día (media)', dolores.map((x) => n(x.media, nf1))),
      fila('Días con dolor registrado', dolores.map((x) => x.observados + ' de ' + x.diasPeriodo)),
    );
    const fuentes = dias.map((ds) => [...new Set(ds.filter((d) => d.pasos !== null).map((d) => ORIGEN[d.origen]))].sort().join(' y '));
    const notas = [];
    if (r.diferenciaMedia !== null) notas.push('Diferencia de medias: ' + (r.diferenciaMedia > 0 ? '+' : r.diferenciaMedia < 0 ? '−' : '') + n(Math.abs(r.diferenciaMedia)) + ' pasos por día.');
    else notas.push('Falta al menos un día completo con pasos en cada período para comparar.');
    if (fuentes[0] && fuentes[1] && fuentes[0] !== fuentes[1]) notas.push('Los pasos vienen de fuentes distintas (' + fuentes.join(' / ') + '), así que la comparación es menos confiable.');
    notas.push('Los días sin datos no cuentan como cero. Describe lo registrado; no explica por qué cambió.');
    $('#compararNota').textContent = notas.join(' ');
  }

  function pintarCaminatas(caminatas) {
    const lista = $('#caminatasLista');
    if (!caminatas.length) { lista.replaceChildren(crear('li', 'Todavía no hay caminatas.', 'sin-dato')); return; }
    const momentos = [['durante', 'Durante'], ['despues', 'Después'], ['diaSiguiente', 'Día siguiente']];
    lista.replaceChildren(...caminatas.slice(0, 30).map((c) => {
      const li = crear('li'), info = crear('div');
      info.append(crear('strong', dia(c.fecha) + ' · ' + nf1.format(c.minutos) + ' min' + (c.metros ? ' · ' + nf.format(c.metros) + ' m' : '')));
      const extra = [c.terreno, c.descansos === null ? '' : c.descansos === 0 ? 'Sin descansos' : c.descansos + (c.descansos === 1 ? ' descanso' : ' descansos'), c.motivo && 'Paré por: ' + c.motivo.toLowerCase()].filter(Boolean).join(' · ');
      if (extra) info.append(crear('small', extra));
      for (const [k, t] of momentos) info.append(crear('small', t + ': ' + (c.dolor[k] === null ? 'sin registrar' : !c.dolor[k].length ? 'sin dolor' : textoDolor(c.dolor[k]))));
      if (c.nota) info.append(crear('small', c.nota));
      const editar = boton('Editar', () => abrirCaminata(c));
      editar.setAttribute('aria-label', 'Editar caminata del ' + dia(c.fecha));
      li.append(info, editar);
      return li;
    }));
  }

  function pintarDosis() {
    const meds = D.medicamentosConDosis(entradas), select = $('#dosisMed'), previo = select.value;
    select.replaceChildren(...meds.map((m) => new Option(m, m)));
    select.value = meds.includes(previo) ? previo : meds.includes('Wegovy') ? 'Wegovy' : meds[0] ?? '';
    $('#dosisMedRow').hidden = meds.length < 2;
    $('.dosis-tabla').hidden = !meds.length;
    if (!meds.length) { $('#dosisResumen').textContent = 'Registra una aplicación para ver esta tabla.'; return; }
    const filas = D.vistaDosis(entradas, { hasta: todayKey(), dias: 28, medicamento: select.value, importado }).reverse();
    const [hoy] = filas;
    $('#dosisResumen').textContent = hoy.diasDesde === null ? 'No hay aplicaciones registradas hasta hoy.'
      : (hoy.diasDesde === 0 ? 'Última dosis registrada: hoy' : 'Última dosis registrada: hace ' + hoy.diasDesde + (hoy.diasDesde === 1 ? ' día' : ' días'))
        + (hoy.ultimaDosis === null ? '.' : ', ' + new Intl.NumberFormat('es-UY').format(hoy.ultimaDosis) + ' mg.');
    $('#dosisFilas').replaceChildren(...filas.map((f) => {
      const tr = crear('tr'), th = crear('th', dia(f.fecha));
      th.scope = 'row';
      const esDosis = f.diasDesde === 0;
      tr.append(th, crear('td', n(f.diasDesde), esDosis ? 'dia-dosis' : ''), crear('td', f.dosis === null ? '—' : new Intl.NumberFormat('es-UY').format(f.dosis) + ' mg'),
        ...[f.hambre, f.foodNoise, f.urgencia, f.bristol?.join(', ') ?? null, f.colicos].map((v) => crear('td', v === null ? '—' : String(v))),
        crear('td', f.sueno === null ? '—' : nf1.format(f.sueno) + ' h'), crear('td', f.menstruacion ?? '—'));
      return tr;
    }));
  }

  function pintar() {
    const caminatas = R.leerCaminatas(localStorage), dolor = C.dolorPorDia(R.eventosDolor(entradas, caminatas));
    pintarDias(caminatas, dolor);
    pintarComparacion(dolor);
    pintarCaminatas(caminatas);
    pintarDosis();
    const hoy = todayKey();
    window.FocoEvolucion.pintar((n) => ({ entradas, dolor, dias: pasosDe(C.fechasEntre(C.sumarDias(hoy, 1 - n), hoy)) }));
  }

  async function cargarImportado() {
    try {
      const { muestras, lotes } = await I.leerDesde(C.sumarDias(todayKey(), -70));
      const datos = window.FocoXmlSalud.agregarPorDia(muestras, lotes.map((l) => l.exportado));
      const creado = lotes.map((l) => l.creado).sort().at(-1);
      importado = { ...datos, pasos: datos.pasos.map((d) => ({ ...d, origen: 'archivo', actualizado: creado })) };
    } catch {
      importado = VACIO; // sin IndexedDB (por ejemplo, modo privado) el resto sigue funcionando
    }
    pintar();
  }

  document.addEventListener('salud:refresh', (e) => { entradas = e.detail.entries; pintar(); });
  window.addEventListener('storage', (e) => { if (e.key === null || /^foco\.(actividad|movimiento)\./.test(e.key)) pintar(); });
  $('#compararDuracion').addEventListener('change', pintar);
  $('#dosisMed').addEventListener('change', pintarDosis);

  /* ---------- Caminata ---------- */

  const caminata = $('#caminataDialog');
  const MOMENTOS = [['durante', 'Dolor durante la caminata'], ['despues', 'Dolor después'], ['diaSiguiente', 'Dolor al día siguiente']];
  let editando = null;

  function filaZona(z = {}) {
    const fila = crear('div', undefined, 'dolor-zona'), zona = crear('input'), valor = crear('input');
    zona.setAttribute('list', 'painZones'); zona.placeholder = 'Zona (ej. Rodillas)'; zona.maxLength = 60; zona.value = z.zona || ''; zona.setAttribute('aria-label', 'Zona del dolor');
    valor.inputMode = 'numeric'; valor.maxLength = 2; valor.placeholder = '0–10'; valor.value = z.valor ?? ''; valor.setAttribute('aria-label', 'Dolor de 0 a 10');
    const quitar = boton('✕', () => fila.remove(), '');
    quitar.setAttribute('aria-label', 'Quitar zona');
    fila.append(zona, valor, quitar);
    return fila;
  }
  function momentoDolor(clave, titulo, lista) {
    const caja = crear('fieldset', undefined, 'dolor-momento'), estado = crear('select'), zonas = crear('div');
    caja.dataset.momento = clave;
    estado.setAttribute('aria-label', titulo);
    estado.append(new Option('Sin registrar', 'nada'), new Option('Sin dolor', 'no'), new Option('Con dolor', 'si'));
    estado.value = lista === null ? 'nada' : lista.length ? 'si' : 'no';
    const mas = boton('+ Otra zona', () => zonas.append(filaZona()));
    zonas.append(...(lista || []).map(filaZona));
    const ajustar = () => { zonas.hidden = mas.hidden = estado.value !== 'si'; if (estado.value === 'si' && !zonas.children.length) zonas.append(filaZona()); };
    estado.addEventListener('change', ajustar);
    ajustar();
    caja.append(crear('legend', titulo), estado, zonas, mas);
    return caja;
  }
  function ajustarDiaSiguiente() {
    // El día siguiente solo se puede anotar cuando ya llegó.
    caminata.querySelector('[data-momento="diaSiguiente"]').hidden = $('#caminataFecha').value >= todayKey();
  }
  function abrirCaminata(c = null) {
    editando = c;
    $('#caminataForm').reset();
    $('#caminataTitulo').textContent = c ? 'Editar caminata' : 'Registrar caminata';
    $('#caminataError').textContent = '';
    $('#caminataFecha').max = todayKey();
    $('#caminataFecha').value = c?.fecha || todayKey();
    $('#caminataHora').value = c ? c.hora || '' : new Date().toTimeString().slice(0, 5);
    const decimal = (v) => (v == null ? '' : String(v).replace('.', ','));
    $('#caminataMinutos').value = decimal(c?.minutos);
    $('#caminataMetros').value = decimal(c?.metros);
    $('#caminataDescansos').value = c?.descansos ?? '';
    for (const [id, v] of [['#caminataTerreno', c?.terreno], ['#caminataMotivo', c?.motivo]]) $(id).value = v || '';
    $('#caminataNota').value = c?.nota || '';
    $('#caminataDolor').replaceChildren(...MOMENTOS.map(([k, t]) => momentoDolor(k, t, c ? c.dolor[k] : null)));
    ajustarDiaSiguiente();
    $('#caminataEliminar').hidden = !c;
    caminata.showModal();
  }
  const numero = (texto) => (texto.trim() ? (/^\d+(?:[.,]\d+)?$/.test(texto.trim()) ? Number(texto.trim().replace(',', '.')) : NaN) : null);

  $('#caminataFecha').addEventListener('change', ajustarDiaSiguiente);
  $('#caminataNueva').addEventListener('click', () => abrirCaminata());
  $('#caminataCancelar').addEventListener('click', () => caminata.close());
  $('#caminataForm').addEventListener('input', () => { $('#caminataError').textContent = ''; });
  $('#caminataForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const dolor = Object.fromEntries([...caminata.querySelectorAll('.dolor-momento')].map((caja) => {
      const estado = caja.hidden ? 'nada' : caja.querySelector('select').value;
      return [caja.dataset.momento, estado === 'nada' ? null : estado === 'no' ? []
        : [...caja.querySelectorAll('.dolor-zona')].map((f) => { const [zona, valor] = f.querySelectorAll('input'); return { zona: zona.value, valor: numero(valor.value) }; })];
    }));
    try {
      if (Object.values(dolor).length !== 3) return;
      for (const caja of caminata.querySelectorAll('.dolor-momento')) {
        if (!caja.hidden && caja.querySelector('select').value === 'si' && !dolor[caja.dataset.momento].length) throw new Error('Agrega una zona, o elige «Sin dolor» o «Sin registrar».');
      }
      const fecha = $('#caminataFecha').value;
      if (fecha > todayKey()) throw new Error('La fecha no puede ser posterior a hoy.');
      R.guardarCaminata(localStorage, { fecha, hora: $('#caminataHora').value, minutos: numero($('#caminataMinutos').value), metros: numero($('#caminataMetros').value),
        terreno: $('#caminataTerreno').value, descansos: numero($('#caminataDescansos').value), motivo: $('#caminataMotivo').value, nota: $('#caminataNota').value, dolor }, editando?.id);
    } catch (error) {
      $('#caminataError').textContent = error.name === 'QuotaExceededError' ? 'No hay espacio para guardar en este dispositivo.' : error.message;
      return;
    }
    caminata.close();
    pintar();
    $('#caminarEstado').textContent = 'Caminata guardada.';
  });
  $('#caminataEliminar').addEventListener('click', () => {
    if (!editando || !confirm('¿Eliminar la caminata del ' + dia(editando.fecha) + '?')) return;
    R.borrarCaminata(localStorage, editando.id);
    caminata.close();
    pintar();
    $('#caminarEstado').textContent = 'Caminata eliminada.';
  });

  /* ---------- Apple Salud ---------- */

  const avisar = (texto) => { $('#saludEstado').textContent = texto; $('#caminarEstado').textContent = texto; };
  const ocupar = (si) => { for (const id of ['#saludConectar', '#saludActualizar', '#caminarActualizar']) $(id).disabled = si; };

  async function mostrarEstadoSalud() {
    const estado = await proveedor.estado().catch(() => 'error');
    $('#saludConectar').disabled = estado === 'no-disponible';
    $('#saludActualizar').disabled = $('#caminarActualizar').disabled = estado !== 'solicitado';
    $('#caminarActualizar').hidden = estado !== 'solicitado';
    $('#saludEstado').textContent = {
      'no-disponible': P.MENSAJES['no-disponible'], error: P.MENSAJES.error, 'por-conectar': 'Sin conectar.',
      solicitado: 'El permiso ya se pidió. Salud no le dice a Foco qué elegiste; si no aparecen pasos, revisa Salud → tu foto → Apps → Foco.',
    }[estado] + (proveedor.origen === 'simulado' ? ' (Modo de prueba con datos inventados.)' : '');
  }
  async function actualizar() {
    ocupar(true);
    avisar('Leyendo pasos…');
    const { resultado, lectura } = await P.leer(proveedor, 90);
    let texto = P.MENSAJES[resultado];
    if (resultado === 'con-datos') {
      try {
        const r = R.guardarLectura(localStorage, lectura);
        texto += ' ' + r.conDatos + (r.conDatos === 1 ? ' día' : ' días') + ' con pasos en los últimos 90.';
      } catch { texto = 'No se pudieron guardar los pasos. Tus datos anteriores siguen aquí.'; }
    }
    pintar();
    ocupar(false);
    await mostrarEstadoSalud();
    avisar(texto);
  }
  $('#saludConectar').addEventListener('click', async () => {
    ocupar(true);
    try { await proveedor.conectar(); } catch { ocupar(false); avisar('No se pudo abrir el permiso de Salud. Foco sigue funcionando sin él.'); return; }
    await actualizar();
  });
  $('#saludActualizar').addEventListener('click', actualizar);
  $('#caminarActualizar').addEventListener('click', actualizar);
  $('#importadosEliminar').addEventListener('click', async () => {
    if (!confirm('¿Eliminar los pasos leídos de Apple Salud y todo lo importado desde archivos? Lo que anotaste a mano no se toca.')) return;
    try {
      R.eliminarPasosImportados(localStorage);
      await I.eliminarTodo();
      avisar('Datos importados eliminados. Tus registros manuales siguen aquí.');
    } catch { avisar('No se pudieron eliminar todos los datos importados. Inténtalo de nuevo.'); }
    await cargarImportado();
    await pintarLotes();
  });

  const integraciones = $('#integracionesDialog');
  function abrirIntegraciones() {
    $('#settings').close();
    mostrarEstadoSalud();
    pintarLotes();
    integraciones.showModal();
  }
  $('#integracionesBtn').addEventListener('click', abrirIntegraciones);
  $('#caminarIntegraciones').addEventListener('click', abrirIntegraciones);

  /* ---------- Importar ZIP ---------- */

  const NOMBRES = { pasos: 'Pasos', distancia: 'Distancia a pie', sueno: 'Sueño', menstruacion: 'Menstruación' };
  let trabajador = null, etapa = null, eleccion = null;

  function mostrarEtapa(nueva, texto = '') {
    etapa = nueva;
    $('#importarForm').hidden = nueva !== null;
    $('#importarProgreso').hidden = nueva !== 'leyendo' && nueva !== 'guardando';
    $('#importarResumen').hidden = nueva !== 'resumen';
    $('#importarBarra').value = 0;
    $('#importarPaso').textContent = nueva === 'guardando' ? 'Guardando…' : 'Leyendo el archivo…';
    $('#importarEstado').textContent = texto;
    if (nueva === null) { trabajador?.terminate(); trabajador = null; }
  }
  function alRecibir({ data }) {
    if (data.tipo === 'avance') $('#importarBarra').value = data.porcentaje;
    else if (data.tipo === 'error') mostrarEtapa(null, data.texto);
    else if (data.tipo === 'cancelado') mostrarEtapa(null, 'Importación cancelada. No se guardó nada.');
    else if (data.tipo === 'resumen') {
      if (!data.total) { mostrarEtapa(null, 'No hay datos de esas categorías y fechas en el archivo.'); return; }
      if (!data.nuevas) { mostrarEtapa(null, 'Todo lo de este archivo ya estaba importado. No hay nada nuevo.'); return; }
      eleccion.categorias = Object.keys(data.resumen);
      const filas = Object.entries(data.resumen).map(([c, r]) => NOMBRES[c] + ': ' + nf.format(r.muestras) + ' muestras en ' + nf.format(r.dias) + (r.dias === 1 ? ' día' : ' días') + ', del ' + r.desde + ' al ' + r.hasta);
      if (data.total > data.nuevas) filas.push(nf.format(data.total - data.nuevas) + ' ya estaban y no se duplican.');
      if (data.descartadas) filas.push(nf.format(data.descartadas) + ' no se pudieron leer y se omiten.');
      if (data.resumen.pasos) filas.push('Si hay iPhone y Watch, cada día usa solo la fuente con más pasos. Puede diferir un poco de lo que muestra Salud.');
      $('#importarLista').replaceChildren(...filas.map((t) => crear('li', t)));
      mostrarEtapa('resumen');
    } else if (data.tipo === 'guardado') {
      mostrarEtapa(null, 'Importación lista: ' + nf.format(data.lote.nuevas) + ' muestras nuevas.');
      cargarImportado();
      pintarLotes();
    }
  }
  $('#importarHasta').value = $('#importarHasta').max = todayKey();
  $('#importarDesde').value = C.sumarDias(todayKey(), -365);
  $('#importarForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const [archivo] = $('#importarArchivo').files, categorias = [...$('#importarForm').querySelectorAll('[name="cat"]:checked')].map((c) => c.value);
    const desde = $('#importarDesde').value || '1900-01-01', hasta = $('#importarHasta').value || todayKey();
    const falta = !archivo ? 'Elige el archivo ZIP.' : !categorias.length ? 'Elige al menos una categoría.' : desde > hasta ? 'La fecha «desde» va antes que «hasta».' : '';
    if (falta) { $('#importarEstado').textContent = falta; return; }
    eleccion = { desde, hasta, categorias };
    trabajador = new Worker('actividad/trabajador.js');
    trabajador.onmessage = alRecibir;
    trabajador.onerror = () => mostrarEtapa(null, 'No se pudo leer el archivo. No se importó nada.');
    mostrarEtapa('leyendo');
    trabajador.postMessage({ tipo: 'analizar', archivo, opciones: eleccion });
  });
  $('#importarCancelar').addEventListener('click', () => {
    // Mientras lee no hay nada guardado. Mientras guarda, el trabajador deshace la transacción y avisa.
    if (etapa === 'guardando') trabajador.postMessage({ tipo: 'cancelar' });
    else mostrarEtapa(null, 'Importación cancelada. No se guardó nada.');
  });
  $('#importarDescartar').addEventListener('click', () => mostrarEtapa(null, 'No se importó nada.'));
  $('#importarConfirmar').addEventListener('click', () => {
    mostrarEtapa('guardando');
    trabajador.postMessage({ tipo: 'guardar', lote: { id: crypto.randomUUID(), creado: new Date().toISOString(), ...eleccion } });
  });

  async function pintarLotes() {
    const lotes = await I.listarLotes().catch(() => []);
    $('#lotesLista').replaceChildren(...lotes.map((l) => {
      const li = crear('li'), info = crear('div');
      info.append(crear('strong', 'Importado el ' + fechaHora.format(new Date(l.creado))),
        crear('small', l.categorias.map((c) => NOMBRES[c]).join(', ') + ' · ' + nf.format(l.muestras) + ' muestras'));
      li.append(info, boton('Deshacer', async () => {
        if (!confirm('¿Deshacer esta importación? Tus registros manuales no se tocan.')) return;
        try { await I.eliminarLote(l.id); $('#importarEstado').textContent = 'Importación deshecha.'; } catch { $('#importarEstado').textContent = 'No se pudo deshacer. No cambió nada.'; }
        await cargarImportado();
        await pintarLotes();
      }, 'link-btn danger'));
      return li;
    }));
  }

  /* ---------- Respaldo ---------- */

  // Entrega un archivo: menú Compartir donde se puede, descarga en el resto.
  async function entregar(blob, nombre) {
    const archivo = new File([blob], nombre, { type: blob.type });
    if (navigator.canShare?.({ files: [archivo] })) {
      try { await navigator.share({ files: [archivo] }); return 'listo'; } catch (error) { if (error?.name === 'AbortError') return 'cancelado'; }
    }
    if (nativa) return 'error';
    const a = crear('a');
    a.href = URL.createObjectURL(blob);
    a.download = nombre;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
    return 'listo';
  }
  const AVISO = 'foco.aviso';
  const respaldoEstado = $('#respaldoEstado');
  $('#respaldoCrear').addEventListener('click', async () => {
    const r = B.crear(localStorage, new Date().toISOString());
    if (!r.registros.length && !Object.keys(r.foco).some((k) => k !== 'tasks' || r.foco.tasks?.length)) { respaldoEstado.textContent = 'Todavía no hay registros para respaldar.'; return; }
    const res = await entregar(new Blob([JSON.stringify(r, null, 1)], { type: 'application/json' }), 'foco-respaldo-' + todayKey() + '.json');
    respaldoEstado.textContent = res === 'cancelado' ? 'Respaldo cancelado.' : res === 'error' ? 'No se pudo abrir el menú Compartir. Inténtalo de nuevo.'
      : 'Respaldo listo: ' + nf.format(r.registros.length) + ' registros de salud, tus pomodoros y tus tareas.' + (r.omitidos ? ' ' + r.omitidos + ' estaban dañados y van aparte en el archivo.' : '');
  });
  $('#respaldoElegir').addEventListener('click', () => $('#respaldoArchivo').click());
  async function restaurarArchivo(archivo) {
    try {
      if (archivo.size > 50e6) throw new Error('El archivo es demasiado grande para ser un respaldo de Foco.');
      const plan = B.planificar(localStorage, B.leer(await archivo.text()));
      const ya = plan.iguales + plan.distintos, f = plan.foco, partes = [];
      const sumar = (n, uno, varios) => { if (n) partes.push(nf.format(n) + ' ' + (n === 1 ? uno : varios)); };
      sumar(plan.nuevos.length, 'registro de salud', 'registros de salud');
      sumar(f.pomodoros, 'pomodoro', 'pomodoros'); sumar(f.tareas, 'tarea', 'tareas'); sumar(f.notas, 'nota', 'notas');
      if (f.ajustes) partes.push('tus ajustes');
      if (f.precios) partes.push('tus precios');
      const perdidos = plan.danados + f.invalidos;
      const aparte = perdidos ? ' ' + nf.format(perdidos) + (perdidos === 1 ? ' dato estaba dañado' : ' datos estaban dañados') + ' en el archivo y no pasa' + (perdidos === 1 ? '' : 'n') + '.' : '';
      if (!partes.length && !f.pares.length) { respaldoEstado.textContent = 'No falta nada: todo lo del respaldo ya está aquí.' + aparte; return; }
      const lista = partes.join(', ');
      if (!confirm('Se van a agregar: ' + (lista || 'la tarea en curso') + '.' + (ya ? ' ' + nf.format(ya) + ' registros ya existen y quedan como están.' : '') + aparte + ' ¿Continuar?')) { respaldoEstado.textContent = 'No se cambió nada.'; return; }
      B.restaurar(localStorage, plan);
      const listo = 'Se agregaron: ' + (lista || 'la tarea en curso') + '.' + aparte;
      if (f.pares.length) {
        // app.js tiene tareas y pomodoros en memoria: se recarga ya, antes de que los vuelva a escribir.
        try { sessionStorage.setItem(AVISO, listo); } catch { /* solo se pierde el aviso */ }
        location.reload();
        return;
      }
      respaldoEstado.textContent = listo;
      window.dispatchEvent(new StorageEvent('storage', { key: null })); // que Mi salud vuelva a leer
    } catch (error) {
      respaldoEstado.textContent = error.name === 'QuotaExceededError' ? 'No hay espacio suficiente. No se cambió nada.' : error.message;
    }
  }
  $('#respaldoArchivo').addEventListener('change', async (e) => {
    const [archivo] = e.target.files;
    if (archivo) await restaurarArchivo(archivo);
    e.target.value = '';
  });
  // Si el respaldo se elige en el selector del ZIP, se restaura igual.
  $('#importarArchivo').addEventListener('change', async (e) => {
    const [archivo] = e.target.files;
    if (!archivo || !/\.json$/i.test(archivo.name)) return;
    e.target.value = '';
    respaldoEstado.scrollIntoView({ block: 'center' });
    await restaurarArchivo(archivo);
  });

  /* ---------- Arranque ---------- */

  // Para el informe médico: pasos ya combinados (Apple Salud, archivo o a mano), dolor por día y caminatas.
  function paraInforme(desde, hasta) {
    const todas = R.leerCaminatas(localStorage);
    return { dias: pasosDe(C.fechasEntre(desde, hasta)), dolor: C.dolorPorDia(R.eventosDolor(entradas, todas)), origenes: ORIGEN,
      caminatas: todas.filter((c) => c.fecha >= desde && c.fecha <= hasta).reverse() };
  }
  window.FocoPanel = { nativa, entregar, paraInforme };
  if (nativa) {
    // Dentro de la app no aplican la instalación desde Safari ni las notificaciones web.
    for (const s of ['#installHint', '.notify-row', '.notify-hint']) document.querySelector(s).style.display = 'none';
  }
  mostrarEstadoSalud();
  cargarImportado();
  // En la app: si hay un respaldo en la carpeta de Foco, lo ofrece una sola vez, sin pasar por el selector.
  async function ofrecerRespaldo() {
    const VISTO = 'foco.respaldoVisto';
    try {
      const { nombre, texto } = await window.Capacitor.Plugins.FocoActividad.respaldo();
      if (!nombre) return;
      const marca = nombre + ':' + texto.length;
      if (localStorage.getItem(VISTO) === marca) return;
      localStorage.setItem(VISTO, marca);
      await restaurarArchivo(new File([texto], nombre, { type: 'application/json' }));
    } catch { /* queda el botón «Restaurar respaldo» */ }
  }
  if (nativa && !sessionStorage.getItem(AVISO)) window.addEventListener('load', () => setTimeout(ofrecerRespaldo, 600));
  const aviso = sessionStorage.getItem(AVISO);
  if (aviso) {
    sessionStorage.removeItem(AVISO);
    // Después de cargar todo: salud.js cierra las ventanas abiertas al arrancar.
    window.addEventListener('load', () => {
      abrirIntegraciones();
      respaldoEstado.textContent = aviso;
      respaldoEstado.scrollIntoView({ block: 'center' });
    });
  }
})();
