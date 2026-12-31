/* Pestaña Resumen: lo de hoy, de un vistazo. Solo muestra; no guarda nada.
   panel.js la llama cada vez que cambian los registros. */
(() => {
  'use strict';

  const D = window.FocoDosis;
  const nf = new Intl.NumberFormat('es-UY', { maximumFractionDigits: 1 });
  const corta = new Intl.DateTimeFormat('es-UY', { day: 'numeric', month: 'short' });

  function saludar(hora) {
    const [texto, imagen] = hora >= 5 && hora < 12 ? ['Buen día', 'cafe'] : hora >= 12 && hora < 20 ? ['Buenas tardes', 'leen'] : ['Buenas noches', 'corazon'];
    $('#saludo').textContent = texto + ', Deb';
    $('#saludoImg').src = 'img/duo-' + imagen + '.webp';
  }

  // `dias`: los últimos 7, del más viejo a hoy. Lo que no se registró se dice; nunca se muestra como cero.
  function pintar({ entradas, dias, dolorHoy, pendiente, importado }) {
    const hoy = todayKey(), deHoy = (kind) => entradas.filter((e) => e.kind === kind && e.date === hoy);
    saludar(new Date().getHours());
    $('#saludoTexto').textContent = entradas.some((e) => e.date === hoy) ? 'Esto es lo que llevas hoy.' : '¿Cómo estás hoy?';
    const aviso = $('#resumenPendiente');
    aviso.hidden = !pendiente;
    aviso.textContent = pendiente ? '¿Cómo amaneciste después de la caminata del ' + corta.format(parseKey(pendiente.fecha)) + '?' : '';

    const pasos = dias.at(-1).pasos;
    $('#resumenPasos').textContent = pasos === null ? 'Sin datos' : nf.format(pasos);
    $('#resumenDolor').textContent = dolorHoy;

    const peso = entradas.find((e) => e.kind === 'peso'); // vienen de la más nueva a la más vieja
    $('#resumenPeso').textContent = peso ? nf.format(peso.value) + ' kg · ' + (peso.date === hoy ? 'hoy' : corta.format(parseKey(peso.date))) : 'Sin registrar';

    const meds = D.medicamentosConDosis(entradas), medicamento = meds.includes('Wegovy') ? 'Wegovy' : meds[0];
    const desde = medicamento ? D.vistaDosis(entradas, { hasta: hoy, dias: 1, medicamento, importado })[0].diasDesde : null;
    $('#resumenDosis').textContent = desde === null ? 'Sin registrar' : medicamento + ' · ' + (desde === 0 ? 'hoy' : desde === 1 ? 'ayer' : 'hace ' + desde + ' días');

    const [sueno] = deHoy('sueno'), agua = deHoy('agua').reduce((t, e) => t + e.value, 0);
    $('#resumenSueno').textContent = sueno ? nf.format(sueno.value) + ' h' : 'Sin registrar';
    $('#resumenAgua').textContent = !agua ? 'Sin registrar' : nf.format(agua) + (agua === 1 ? ' vaso' : ' vasos');
  }

  window.FocoResumen = { pintar };
})();
