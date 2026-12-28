/* Datos SINTÉTICOS: imita la forma de una exportación de Apple Salud. Nada viene de una persona. */
const zlib = require('node:zlib');

const DTD = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE HealthData [
<!-- HealthKit Export Version: 14 (it's synthetic > data) -->
<!ELEMENT HealthData (ExportDate,Me,(Record|Correlation|Workout|ActivitySummary)*)>
<!ATTLIST HealthData
  locale CDATA #REQUIRED
>
<!ELEMENT Record ((MetadataEntry|HeartRateVariabilityMetadataList)*)>
<!ATTLIST Record
  type          CDATA #REQUIRED
  unit          CDATA #IMPLIED
>
]>
`;
const fecha = (ms, zona = -180) => {
  const s = new Date(ms + zona * 60000).toISOString();
  const a = Math.abs(zona), d = (n) => String(n).padStart(2, '0');
  return `${s.slice(0, 10)} ${s.slice(11, 19)} ${zona < 0 ? '-' : '+'}${d(Math.floor(a / 60))}${d(a % 60)}`;
};
const registro = ({ tipo = 'HKQuantityTypeIdentifierStepCount', fuente = 'iPhone sintético', unidad = 'count', inicio, fin = inicio + 60000, valor, zona, cierre = '/>' }) =>
  ` <Record type="${tipo}" sourceName="${fuente}" sourceVersion="19.1" device="&lt;&lt;HKDevice: 0x1&gt;, name:iPhone&gt;"${unidad ? ` unit="${unidad}"` : ''} creationDate="${fecha(fin, zona)}" startDate="${fecha(inicio, zona)}" endDate="${fecha(fin, zona)}" value="${valor}"${cierre}\n`;
const documento = (cuerpo, { exportado = Date.UTC(2026, 0, 20, 15), zona } = {}) =>
  `${DTD}<HealthData locale="es_UY">\n <ExportDate value="${fecha(exportado, zona)}"/>\n <Me HKCharacteristicTypeIdentifierBiologicalSex="HKBiologicalSexNotSet"/>\n${cuerpo}</HealthData>\n`;

// entradas: [{ nombre, datos, metodo?, crc?, tamano?, bandera? }]
function zip(entradas) {
  const locales = [], central = [];
  let pos = 0;
  for (const e of entradas) {
    const datos = Buffer.from(e.datos ?? ''), nombre = Buffer.from(e.nombre);
    const metodo = e.metodo ?? 8, comp = metodo === 8 ? zlib.deflateRawSync(datos) : datos;
    const crc = e.crc ?? zlib.crc32(datos), tamano = e.tamano ?? datos.length;
    const h = Buffer.alloc(30);
    h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(e.bandera ?? 0, 6); h.writeUInt16LE(metodo, 8);
    h.writeUInt32LE(crc, 14); h.writeUInt32LE(comp.length, 18); h.writeUInt32LE(tamano, 22); h.writeUInt16LE(nombre.length, 26);
    const c = Buffer.alloc(46);
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(e.bandera ?? 0, 8); c.writeUInt16LE(metodo, 10);
    c.writeUInt32LE(crc, 16); c.writeUInt32LE(comp.length, 20); c.writeUInt32LE(tamano, 24); c.writeUInt16LE(nombre.length, 28); c.writeUInt32LE(pos, 42);
    locales.push(h, nombre, comp); central.push(c, nombre);
    pos += 30 + nombre.length + comp.length;
  }
  const dir = Buffer.concat(central), fin = Buffer.alloc(22);
  fin.writeUInt32LE(0x06054b50, 0); fin.writeUInt16LE(entradas.length, 8); fin.writeUInt16LE(entradas.length, 10);
  fin.writeUInt32LE(dir.length, 12); fin.writeUInt32LE(pos, 16);
  return Buffer.concat([...locales, dir, fin]);
}
const exportacion = (xml, nombre = 'exportar.xml') => zip([
  { nombre: 'apple_health_export/export_cda.xml', datos: '<ClinicalDocument/>' },
  { nombre: 'apple_health_export/' + nombre, datos: xml },
]);

// Exportación grande: ~69 MB de XML que comprimen a unos pocos MB, como el caso de referencia.
function exportacionGrande(bytes = 69e6) {
  let semilla = 7;
  const azar = (n) => { semilla = (semilla * 1103515245 + 12345) & 0x7fffffff; return semilla % n; };
  const partes = [];
  let total = 0, t = Date.UTC(2023, 0, 1, 12), pasos = 0;
  while (total < bytes) {
    t += 60000 * (1 + azar(9));
    const esPaso = azar(3) === 0;
    if (esPaso) pasos++;
    const r = esPaso ? registro({ inicio: t, valor: 10 + azar(90) })
      : registro({ tipo: 'HKQuantityTypeIdentifierHeartRate', unidad: 'count/min', fuente: 'Reloj sintético', inicio: t, valor: 60 + azar(60) });
    partes.push(r);
    total += r.length;
  }
  return { xml: documento(partes.join(''), { exportado: t }), pasos };
}
module.exports = { fecha, registro, documento, zip, exportacion, exportacionGrande };
