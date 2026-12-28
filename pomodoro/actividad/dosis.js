/* Vista de dosis: una fila por día con lo que está registrado.
   Solo describe. No supone aplicaciones, no calcula concentraciones y no saca conclusiones. */
(function (root, crear) {
  const enNode = typeof module !== 'undefined' && module.exports;
  const api = crear(enNode ? require('./calculos.js') : root.FocoCalculos);
  if (enNode) module.exports = api;
  else root.FocoDosis = api;
})(typeof self !== 'undefined' ? self : this, (calculos) => {
  'use strict';

  const { fechasEntre, sumarDias, diferenciaDias, medida: leerMedida } = calculos;
  const APLICACION = 'Toma o aplicación';
  const nombre = (e) => (e.kind === 'wegovy' ? 'Wegovy' : e.drug);
  // Los registros antiguos de Wegovy no tienen acción y siempre fueron aplicaciones.
  const esAplicacion = (e) => (e.kind === 'wegovy' || e.kind === 'medicacion') && (e.action || (e.kind === 'wegovy' ? APLICACION : '')) === APLICACION;
  const SANGRADO = ['Ninguno', 'Manchado', 'Leve', 'Moderado', 'Abundante'];

  const medicamentosConDosis = (entradas) => [...new Set(entradas.filter(esAplicacion).map(nombre).filter(Boolean))];

  function vistaDosis(entradas, { hasta, dias, medicamento, importado = {} }) {
    const dosis = entradas.filter((e) => esAplicacion(e) && nombre(e) === medicamento && e.date <= hasta)
      .sort((a, b) => a.date.localeCompare(b.date) || (a.time || '').localeCompare(b.time || '') || a.created - b.created);
    const porDia = new Map();
    for (const e of entradas) {
      if (!porDia.has(e.date)) porDia.set(e.date, []);
      porDia.get(e.date).push(e);
    }
    return fechasEntre(sumarDias(hasta, 1 - dias), hasta).map((fecha) => {
      const delDia = porDia.get(fecha) || [];
      const valores = (kind, medida) => delDia.filter((e) => e.kind === kind)
        .map((e) => leerMedida(e, medida)).filter((v) => v !== undefined && v !== '' && Number.isFinite(Number(v))).map(Number);
      const maximo = (kind, medida) => { const xs = valores(kind, medida); return xs.length ? Math.max(...xs) : null; };
      const ultima = dosis.filter((e) => e.date <= fecha).at(-1);
      const hoy = dosis.filter((e) => e.date === fecha).at(-1);
      const bristol = valores('digestivo', 'Escala de Bristol (1–7)').sort((a, b) => a - b);
      const sangrado = delDia.filter((e) => e.kind === 'ciclo').map((e) => e.measures?.Sangrado).filter(Boolean)
        .sort((a, b) => SANGRADO.indexOf(b) - SANGRADO.indexOf(a))[0];
      return {
        fecha,
        diasDesde: ultima ? diferenciaDias(ultima.date, fecha) : null,
        dosis: hoy?.value ?? null, ultimaDosis: ultima?.value ?? null,
        hambre: maximo('apetito', 'Hambre física'),
        foodNoise: maximo('apetito', 'Pensamientos sobre comida (food noise)'),
        urgencia: maximo('digestivo', 'Urgencia'),
        bristol: bristol.length ? bristol : null,
        colicos: maximo('digestivo', 'Cólicos'),
        sueno: delDia.find((e) => e.kind === 'sueno')?.value ?? importado.sueno?.get(fecha) ?? null,
        menstruacion: sangrado ?? importado.menstruacion?.get(fecha) ?? null,
      };
    });
  }

  return { vistaDosis, medicamentosConDosis };
});
