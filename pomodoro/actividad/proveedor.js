/* ActivityProvider: de dónde salen los pasos. Todos los proveedores tienen la misma forma:
     origen                 'apple-salud' | 'simulado' | 'ninguno'
     estado()               'no-disponible' | 'por-conectar' | 'solicitado'
     conectar()             muestra el permiso de Salud (solo lectura de pasos)
     pasosDiarios(dias)     { origen, zona, leido, dias: [{ fecha, pasos|null, parcial }] }
   Solo se llaman cuando la persona toca «Conectar» o «Actualizar». */
(function (root, crear) {
  const enNode = typeof module !== 'undefined' && module.exports;
  const api = crear(enNode ? require('./calculos.js') : root.FocoCalculos);
  if (enNode) module.exports = api;
  else root.FocoProveedor = api;
})(typeof self !== 'undefined' ? self : this, (calculos) => {
  'use strict';

  const noDisponible = {
    origen: 'ninguno',
    estado: async () => 'no-disponible',
    conectar: async () => { throw new Error('Apple Salud no está disponible aquí'); },
    pasosDiarios: async () => { throw new Error('Apple Salud no está disponible aquí'); },
  };

  const crearNativo = (plugin) => ({
    origen: 'apple-salud',
    estado: async () => (await plugin.estado()).estado,
    conectar: () => plugin.conectar(),
    pasosDiarios: (dias) => plugin.pasosDiarios({ dias }),
  });

  // Datos inventados para probar la pantalla. `escenario`: '' | 'vacio' | 'error'.
  function crearSimulado(ahora = () => new Date(), escenario = '') {
    let conectado = false;
    const serie = [6200, 2800, 4100, null, 3500, 0, 5200];
    return {
      origen: 'simulado',
      estado: async () => (conectado ? 'solicitado' : 'por-conectar'),
      conectar: async () => { conectado = true; },
      pasosDiarios: async (n) => {
        if (escenario === 'error') throw new Error('Error simulado');
        const hoy = ahora().toLocaleDateString('sv');
        return { origen: 'simulado', zona: Intl.DateTimeFormat().resolvedOptions().timeZone, leido: ahora().toISOString(),
          dias: calculos.fechasEntre(calculos.sumarDias(hoy, 1 - n), hoy).map((fecha, i, todas) => ({
            fecha, pasos: escenario === 'vacio' ? null : serie[(serie.length - todas.length % serie.length + i) % serie.length], parcial: fecha === hoy })) };
      },
    };
  }

  function elegirProveedor(w) {
    const { protocol, hostname, search } = w.location;
    const escenario = new URLSearchParams(search).get('simulado');
    if (escenario && protocol === 'http:' && ['localhost', '127.0.0.1'].includes(hostname)) {
      return crearSimulado(undefined, escenario === '1' ? '' : escenario);
    }
    // El puente solo cuenta dentro de la app, con la página que viene en la app.
    const plugin = protocol === 'capacitor:' && w.Capacitor?.isNativePlatform?.() && w.Capacitor.Plugins?.FocoActividad;
    return plugin ? crearNativo(plugin) : noDisponible;
  }

  const MENSAJES = {
    'con-datos': 'Pasos actualizados.',
    'sin-muestras': 'Apple Salud no entregó pasos de estos días. Puede que no haya registros o que Foco no tenga acceso: Salud no indica cuál de las dos. Puedes revisarlo en la app Salud → tu foto → Apps → Foco.',
    'por-conectar': 'Primero toca «Conectar» para elegir si Foco puede leer tus pasos.',
    bloqueado: 'El iPhone estaba bloqueado y Salud no se pudo leer. Desbloquéalo y toca «Actualizar».',
    error: 'No se pudo leer Apple Salud. Tus datos anteriores siguen aquí. Inténtalo de nuevo.',
    'no-disponible': 'Apple Salud solo se puede leer desde la app de Foco para iPhone. Aquí puedes importar el archivo que exporta Salud.',
  };

  async function leer(proveedor, dias = 7) {
    try {
      const estado = await proveedor.estado();
      if (estado !== 'solicitado') return { resultado: estado };
      const lectura = await proveedor.pasosDiarios(dias);
      return { resultado: lectura.dias.some((d) => d.pasos !== null) ? 'con-datos' : 'sin-muestras', lectura };
    } catch (error) {
      return { resultado: error?.code === 'BLOQUEADO' ? 'bloqueado' : 'error' };
    }
  }

  return { elegirProveedor, crearSimulado, leer, MENSAJES };
});
