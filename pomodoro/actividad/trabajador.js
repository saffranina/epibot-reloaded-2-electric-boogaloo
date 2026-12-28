/* Web Worker: analiza el ZIP y guarda el lote sin congelar la pantalla.
   Mensajes que recibe: { tipo: 'analizar', archivo, opciones } · { tipo: 'guardar', lote } · { tipo: 'cancelar' }.
   No guarda nada hasta que la persona confirma. */
'use strict';
importScripts('zip.js', 'xml-salud.js', 'almacen-importado.js');

let analisis = null;
const senal = { cancelada: false };

self.onmessage = async ({ data }) => {
  try {
    if (data.tipo === 'cancelar') {
      senal.cancelada = true;
    } else if (data.tipo === 'analizar') {
      let previo = -1;
      analisis = await self.FocoXmlSalud.analizar(data.archivo, data.opciones, { alAvanzar: (p) => {
        const porcentaje = Math.floor(p * 100);
        if (porcentaje !== previo) self.postMessage({ tipo: 'avance', porcentaje: previo = porcentaje });
      } });
      const { muestras, resumen, descartadas, exportado } = analisis;
      self.postMessage({ tipo: 'resumen', resumen, descartadas, exportado, total: muestras.length, nuevas: await self.FocoImportado.contarNuevas(muestras) });
    } else if (data.tipo === 'guardar') {
      const lote = await self.FocoImportado.guardarLote({ ...data.lote, exportado: analisis.exportado }, analisis.muestras, senal,
        (p) => self.postMessage({ tipo: 'avance', porcentaje: Math.floor(p * 100) }));
      self.postMessage({ tipo: 'guardado', lote });
    }
  } catch (error) {
    self.postMessage(error?.name === 'AbortError' ? { tipo: 'cancelado' } : { tipo: 'error',
      texto: error?.name === 'QuotaExceededError' ? 'No hay espacio suficiente. No se importó nada.' : error?.message || 'No se pudo importar.' });
  }
};
