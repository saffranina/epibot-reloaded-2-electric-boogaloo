/* Cálculos de «Lo que ahora puedo hacer». Funciones puras: no leen ni guardan nada.
   Un día es { fecha: 'YYYY-MM-DD', pasos: número|null, parcial: booleano }.
   null significa «sin dato» y nunca se convierte en cero. */
(function (root, crear) {
  const api = crear();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FocoCalculos = api;
})(typeof self !== 'undefined' ? self : this, () => {
  'use strict';

  // Las fechas se cuentan en UTC para que el cambio de horario no corra un día.
  const aUTC = (fecha) => Date.parse(fecha + 'T00:00:00Z');
  const sumarDias = (fecha, n) => new Date(aUTC(fecha) + n * 86400000).toISOString().slice(0, 10);
  const diferenciaDias = (desde, hasta) => Math.round((aUTC(hasta) - aUTC(desde)) / 86400000);
  const fechasEntre = (desde, hasta) =>
    Array.from({ length: Math.max(0, diferenciaDias(desde, hasta) + 1) }, (_, i) => sumarDias(desde, i));

  const media = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
  function mediana(xs) {
    if (!xs.length) return null;
    const o = [...xs].sort((a, b) => a - b), m = o.length >> 1;
    return o.length % 2 ? o[m] : (o[m - 1] + o[m]) / 2;
  }

  const conDato = (d) => d.pasos !== null && d.pasos !== undefined;
  const valoresCompletos = (dias) => dias.filter((d) => conDato(d) && !d.parcial).map((d) => d.pasos);

  function resumirPasos(dias) {
    const xs = valoresCompletos(dias);
    const sinMaximo = [...xs].sort((a, b) => a - b).slice(0, -1);
    return {
      media: media(xs), mediana: mediana(xs), mediaSinMaximo: media(sinMaximo),
      observados: xs.length, diasPeriodo: dias.length,
      parciales: dias.filter((d) => conDato(d) && d.parcial).length,
      faltantes: dias.filter((d) => !conDato(d)).length,
    };
  }

  // `dias` es una lista de días seguidos. Hace falta una ventana completa en el
  // calendario; dentro de ella promedia solo los días observados.
  function promedioMovil(dias, ventana = 7) {
    return dias.map((d, i) => {
      const xs = i + 1 < ventana ? [] : valoresCompletos(dias.slice(i + 1 - ventana, i + 1));
      return { fecha: d.fecha, media: media(xs), observados: xs.length };
    });
  }

  // Dos períodos seguidos de igual duración que terminan ayer: hoy siempre es parcial.
  function periodos(hoy, duracion) {
    return {
      anterior: { desde: sumarDias(hoy, -2 * duracion), hasta: sumarDias(hoy, -duracion - 1) },
      actual: { desde: sumarDias(hoy, -duracion), hasta: sumarDias(hoy, -1) },
    };
  }

  function comparar(anterior, actual) {
    if (anterior.length !== actual.length) throw new Error('Los períodos deben tener la misma duración');
    const a = resumirPasos(anterior), b = resumirPasos(actual);
    return { anterior: a, actual: b, diferenciaMedia: a.media === null || b.media === null ? null : b.media - a.media };
  }

  // eventos: { fecha, zona, valor }. Para cada día y zona queda el valor más alto.
  function dolorPorDia(eventos) {
    const dias = new Map();
    for (const { fecha, zona, valor } of eventos) {
      const nombre = String(zona || '').trim(), clave = nombre.toLocaleLowerCase('es');
      if (!dias.has(fecha)) dias.set(fecha, new Map());
      const zonas = dias.get(fecha), previo = zonas.get(clave);
      if (previo) previo.valor = Math.max(previo.valor, valor);
      else zonas.set(clave, { zona: nombre, valor });
    }
    return new Map([...dias].map(([fecha, zonas]) => {
      const lista = [...zonas.values()].sort((a, b) => b.valor - a.valor);
      // «Sin dolor» (0 sin zona) no convive con un dolor anotado el mismo día.
      return [fecha, lista[0].valor > 0 ? lista.filter((z) => z.zona || z.valor > 0) : lista];
    }));
  }

  function resumirDolor(porDia, fechas) {
    const xs = fechas.filter((f) => porDia.has(f)).map((f) => Math.max(...porDia.get(f).map((z) => z.valor)));
    return { media: media(xs), observados: xs.length, diasPeriodo: fechas.length };
  }

  // El diario guarda las escalas como «Dolor (0–10)». También se acepta el nombre sin la escala.
  const medida = (entrada, nombre) => entrada.measures?.[nombre + ' (0–10)'] ?? entrada.measures?.[nombre];

  return { medida, sumarDias, diferenciaDias, fechasEntre, resumirPasos, promedioMovil, periodos, comparar, dolorPorDia, resumirDolor };
});
