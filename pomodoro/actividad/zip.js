/* Lector mínimo de ZIP: ubica un archivo y lo descomprime por partes, sin extraer nada al disco.
   Solo acepta ZIP comunes (sin cifrar, hasta 4 GB) y revisa tamaño y suma de control. */
(function (root, crear) {
  const api = crear();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FocoZip = api;
})(typeof self !== 'undefined' ? self : this, () => {
  'use strict';

  const LIMITES = { entradas: 20000, bytes: 2e9, niveles: 12, indice: 32e6 };
  const noZip = () => new Error('Este archivo no es un ZIP válido o está incompleto.');
  const danado = () => new Error('El ZIP está dañado. Vuelve a exportarlo desde Salud. No se importó nada.');

  const TABLA = Uint32Array.from({ length: 256 }, (_, n) => {
    for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
    return n >>> 0;
  });
  function crc32(crc, bytes) {
    let c = ~crc;
    for (let i = 0; i < bytes.length; i++) c = TABLA[(c ^ bytes[i]) & 255] ^ (c >>> 8);
    return ~c >>> 0;
  }

  const vista = async (blob, desde, hasta) => new DataView(await blob.slice(desde, hasta).arrayBuffer());

  function rutaSegura(nombre, niveles) {
    if (!nombre || /[\\\0]/.test(nombre) || nombre.startsWith('/') || /^[a-z]:/i.test(nombre)) return false;
    const partes = nombre.split('/');
    return partes.length <= niveles && !partes.includes('..');
  }

  async function listar(blob, limites = {}) {
    const lim = { ...LIMITES, ...limites };
    if (blob.size < 22) throw noZip();
    const base = Math.max(0, blob.size - 65557), cola = await vista(blob, base, blob.size);
    let fin = cola.byteLength - 22;
    while (fin >= 0 && !(cola.getUint32(fin, true) === 0x06054b50 && fin + 22 + cola.getUint16(fin + 20, true) === cola.byteLength)) fin--;
    if (fin < 0) throw noZip();
    const cantidad = cola.getUint16(fin + 10, true), largo = cola.getUint32(fin + 12, true), inicio = cola.getUint32(fin + 16, true);
    if (cantidad === 0xffff || largo === 0xffffffff || inicio === 0xffffffff) throw new Error('El ZIP es demasiado grande para leerlo aquí.');
    if (cantidad > lim.entradas || largo > lim.indice) throw new Error('El ZIP tiene demasiados archivos.');
    if (inicio + largo > base + fin) throw noZip();

    const dir = await vista(blob, inicio, inicio + largo), entradas = [];
    for (let p = 0, i = 0; i < cantidad; i++) {
      if (p + 46 > largo || dir.getUint32(p, true) !== 0x02014b50) throw noZip();
      const n = dir.getUint16(p + 28, true), siguiente = p + 46 + n + dir.getUint16(p + 30, true) + dir.getUint16(p + 32, true);
      if (siguiente > largo) throw noZip();
      const nombre = new TextDecoder().decode(new Uint8Array(dir.buffer, p + 46, n));
      if (!rutaSegura(nombre, lim.niveles)) throw new Error('El ZIP contiene una ruta no segura. No se importó nada.');
      entradas.push({ nombre, cifrado: !!(dir.getUint16(p + 8, true) & 1), metodo: dir.getUint16(p + 10, true), crc: dir.getUint32(p + 16, true),
        comprimido: dir.getUint32(p + 20, true), tamano: dir.getUint32(p + 24, true), posicion: dir.getUint32(p + 42, true) });
      p = siguiente;
    }
    return entradas;
  }

  // Entrega los bytes de una entrada por partes. Falla si no coinciden el tamaño o la suma de control.
  async function* leer(blob, entrada, limites = {}) {
    const lim = { ...LIMITES, ...limites };
    if (entrada.cifrado) throw new Error('El ZIP tiene contraseña. Usa el archivo tal como lo exporta Salud.');
    if (entrada.metodo !== 0 && entrada.metodo !== 8) throw noZip();
    if (entrada.tamano > lim.bytes) throw new Error('El archivo es demasiado grande para importarlo aquí.');
    if (entrada.posicion + 30 > blob.size) throw noZip();
    const h = await vista(blob, entrada.posicion, entrada.posicion + 30);
    if (h.getUint32(0, true) !== 0x04034b50) throw danado();
    const inicio = entrada.posicion + 30 + h.getUint16(26, true) + h.getUint16(28, true);
    if (inicio + entrada.comprimido > blob.size) throw noZip();
    let flujo = blob.slice(inicio, inicio + entrada.comprimido).stream();
    if (entrada.metodo === 8) {
      let descompresor;
      try { descompresor = new DecompressionStream('deflate-raw'); } catch { throw new Error('Este navegador no puede abrir el ZIP. Hace falta iOS 16.4 o superior.'); }
      flujo = flujo.pipeThrough(descompresor);
    }
    const lector = flujo.getReader();
    let total = 0, crc = 0;
    try {
      for (;;) {
        let parte;
        try { parte = await lector.read(); } catch { throw danado(); }
        if (parte.done) break;
        total += parte.value.length;
        if (total > entrada.tamano) throw danado();
        crc = crc32(crc, parte.value);
        yield parte.value;
      }
      if (total !== entrada.tamano || crc !== entrada.crc) throw danado();
    } finally {
      lector.cancel().catch(() => {});
    }
  }

  return { listar, leer };
});
