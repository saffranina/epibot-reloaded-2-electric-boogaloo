/* Entiende un relato corto en español y lo convierte en datos para revisar. Son reglas propias:
   todo ocurre en el dispositivo y nada se guarda acá.
   No adivina: lo dudoso queda con valor null, para completar; lo que no se menciona no aparece. */
(function (root, crear) {
  const enNode = typeof module !== 'undefined' && module.exports;
  const api = crear();
  if (enNode) module.exports = api;
  else root.FocoRelato = api;
})(typeof self !== 'undefined' ? self : this, () => {
  'use strict';

  /* ---------- Números ---------- */

  const UNIDADES = ['cero', 'uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez', 'once', 'doce', 'trece', 'catorce', 'quince',
    'dieciseis', 'diecisiete', 'dieciocho', 'diecinueve', 'veinte', 'veintiuno', 'veintidos', 'veintitres', 'veinticuatro', 'veinticinco', 'veintiseis', 'veintisiete', 'veintiocho', 'veintinueve'];
  const DECENAS = { treinta: 30, cuarenta: 40, cincuenta: 50, sesenta: 60, setenta: 70, ochenta: 80, noventa: 90 };
  const palabras = (lista) => new RegExp('\\b(' + lista.join('|') + ')\\b', 'g');

  // Minúsculas, sin tildes y con los números en cifras. «#» marca un número que no se puede precisar.
  function normalizar(texto) {
    return texto.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/(\d)[.,](\d{3})\b/g, '$1$2').replace(/(\d),(\d)/g, '$1.$2')
      .replace(new RegExp('\\b(' + Object.keys(DECENAS).join('|') + ')(?: y (' + UNIDADES.slice(1, 10).join('|') + '|un))?\\b', 'g'),
        (_, d, u) => DECENAS[d] + (u ? (u === 'un' ? 1 : UNIDADES.indexOf(u)) : 0))
      .replace(palabras(UNIDADES), (p) => UNIDADES.indexOf(p))
      .replace(/\bciento (\d{1,2})\b/g, (_, r) => 100 + Number(r)).replace(/\bcien\b/g, '100')
      .replace(/\b(?:un )?par de (?=horas|vasos)/g, '2 ')
      .replace(/\b(?:3|tres) cuartos de hora\b/g, '0.75 horas').replace(/\b(?:un )?cuarto de hora\b/g, '0.25 horas')
      .replace(/\b(?:una )?hora y media\b/g, '1.5 horas').replace(/\bmedia hora\b/g, '0.5 horas')
      .replace(/\buna? (?=hora|vaso|minuto|kilometro)/g, '1 ').replace(/\bmedio vaso\b/g, '0.5 vasos')
      .replace(/\b(\d+) horas? y media\b/g, '$1.5 horas').replace(/\b(\d+) y media\b/g, '$1.5')
      .replace(/\b(\d+) horas? y cuarto\b/g, '$1.25 horas')
      .replace(/\b(\d+) horas? (?:y |con )?(\d+) min(?:utos)?\b/g, (_, h, m) => (Number(h) + m / 60).toFixed(2) + ' horas')
      .replace(/\b\d{1,2}:\d{2}\b/g, '#')
      .replace(/(?:en )?(?:una |la )?(?:escala )?\b(?:de|del) [01] al? 10\b/g, ' ')
      .replace(/\bentre \d+(?:\.\d+)? y \d+(?:\.\d+)?/g, '#').replace(/\b\d+(?:\.\d+)? ?(?:o|u|a|-) ?\d+(?:\.\d+)?\b/g, '#')
      .replace(/\b(\d+) (de dolor|de hambre)\b/g, (_, n, q) => q.slice(3) + ' ' + n);
  }
  const valor = (n) => (n === undefined || n === '#' ? null : Number(n));
  const N = '(#|\\d+(?:\\.\\d+)?(?![.\\d]*\\d))'; // el número entero: «15» nunca se lee como «1»

  /* ---------- ¿De qué día habla? ---------- */

  const TEMA = /\b(dormi|duelen?|dolio|dolieron|dolor|camine|caminata|vasos?|hambre|bristol)\b/;
  const OTRO_DIA = /\b(ayer|anteayer|semana pasada|el otro dia|el (?:lunes|martes|miercoles|jueves|viernes|sabado|domingo))\b/;
  const FUTURO = /\b(voy a|vamos a|quiero|quisiera|tengo que|deberia|me gustaria|pienso|espero|ojala|me toca)\b|(?<!\b(?:la|esta) )\bmanana\b/;

  // Deja solo lo que se dice de hoy. Lo de otros días y los planes se apartan.
  function soloHoy(texto) {
    let apartado = false;
    const frases = texto.replace(/\b(?:caminata|desde|que|como|lo) (?:de )?(?:ante)?ayer\b/g, (x) => x.split(' ')[0])
      .split(/(?<!\d)\.|\.(?!\d)|[;!?\n]+/).map((frase) => {
        let fuera = false;
        return frase.split(/,(?!\d)|(?=\bpero\b)|\by (?=(?:hoy|ayer|manana|me|no|camine|dormi|tome|bebi|tengo|tuve|voy|quiero)\b)/).map((parte) => {
          if (/\b(hoy|ahora|anoche|esta manana)\b/.test(parte)) fuera = false;
          const otro = OTRO_DIA.test(parte);
          if (otro || FUTURO.test(parte)) fuera = true;
          if (fuera && otro && TEMA.test(frase)) apartado = true;
          return fuera ? '' : parte;
        }).join(' , ');
      });
    return { frases, apartado };
  }

  /* ---------- Dolor ---------- */

  const ZONAS = [
    ['espalda baja|zona lumbar|lumbares|lumbar', 'Lumbar'], ['espalda alta', 'Espalda alta'], ['espalda', 'Espalda'], ['cintura', 'Cintura'],
    ['cervicales|cervical', 'Cervical'], ['cuello', 'Cuello'], ['cabeza', 'Cabeza'], ['caderas?', 'Cadera'], ['pecho', 'Pecho'],
    ['panza|estomago|abdomen|barriga', 'Abdomen'], ['todo el cuerpo|todo', 'Todo el cuerpo'],
    ...[['rodilla', 'Rodilla'], ['hombro', 'Hombro'], ['tobillo', 'Tobillo'], ['pierna', 'Pierna'], ['brazo', 'Brazo'], ['mano', 'Mano'], ['muneca', 'Muñeca'], ['codo', 'Codo'], ['pie', 'Pie']]
      .flatMap(([r, t]) => [[r + ' (?:derech[ao])', t + (/[ao]$/.test(r) && /^(rodilla|pierna|mano|muneca)$/.test(r) ? ' derecha' : ' derecho')],
        [r + ' (?:izquierd[ao])', t + (/^(rodilla|pierna|mano|muneca)$/.test(r) ? ' izquierda' : ' izquierdo')], [r + 's', t + 's'], [r, t]]),
    ['talones|talon', 'Talón'],
  ];
  const ZONA = ZONAS.map(([r]) => '(?:' + r + ')').join('|');
  const nombreZona = (t) => ZONAS.find(([r]) => new RegExp('^(?:' + r + ')$').test(t))[1];
  const UNIDAD = '(?: ?(?:de|sobre|/) ?10\\b)?(?! ?(?:min|hora|hs?\\b|vaso|dia|vez|veces|semana|mes|ano|cuadra|km|kilometro|metro|paso|pastilla|comprimido|mg|kg|kilo|am\\b|pm\\b|de la |' + ZONA + '))';
  const VERBO = '(?:duelen?|dolio|dolieron|dolia|dolian|molestan?|molesto|molestaba)';
  const FICHAS = new RegExp([
    '(?<ajeno>\\bles? ' + VERBO + '\\b)',
    '(?<menstrual>\\bdolor(?:es)? (?:menstrual(?:es)?|de (?:regla|ovarios?|menstruacion)))',
    '(?<vago>\\bcasi no (?:me )?' + VERBO + '|\\bno (?:me )?' + VERBO + ' (?:tanto|mucho|demasiado|casi)|\\bno (?:tengo|tuve|siento) (?:tanto|mucho|demasiado) dolor)',
    '(?<niega>\\bno (?:me )?(?:ha )?' + VERBO + '\\b|\\bno (?:tengo|tuve|hay|hubo|siento|senti) (?:nada de |ningun |mas )?(?:dolor|molestia)(?:es|s)?\\b|\\b(?:sin|cero|0|nada de|ningun) (?:dolor|molestia)(?:es|s)?\\b)',
    '(?<verbo>\\b' + VERBO + '\\b)',
    '(?<nombre>\\b(?:dolor|molestia)(?:es|s)?\\b)',
    '(?<corte>\\b(?:pero|aunque|excepto|salvo|menos|solo)\\b)',
    '(?<tema>\\b(?:dormi|sueno|camine|caminata|tome|bebi|hambre|bristol|wegovy|dosis)\\b)',
    '(?<zona>\\b(?:' + ZONA + ')\\b)',
    '\\b(?:la|el) (?<lado>izquierd[ao]|derech[ao])\\b',
    '(?<!\\bhace |\\ba las |\\d)(?<numero>#|\\b\\d+(?:\\.\\d+)?(?![.\\d]*\\d))' + UNIDAD,
  ].join('|'), 'g');
  const CON_DOLOR = /\b(?:tengo|tuve|siento|senti|con|mucho|bastante|algo de|un poco de|fuerte)(?: \w+)? ?$/;

  function leerDolor(frase) {
    const datos = [];
    let modo = null, espera = [], previas = [], dichas = false, suelto = null, nuevo = false, mencion = false, puente = false, base = '', fin = 0, ajeno = false;
    const anotar = (zona, v) => datos.push({ tipo: 'dolor', zona, valor: v !== null && Number.isInteger(v) && v <= 10 ? v : null });
    // Cierra lo pendiente: negado es 0; mencionado sin número queda para completar.
    const cerrar = () => {
      for (const z of espera) anotar(z, modo === 'no' ? 0 : null);
      if (!espera.length && !dichas && modo) {
        if (modo === 'no') anotar('', 0);
        else if (suelto !== null) anotar('', valor(suelto));
        else if (mencion) anotar('', null);
      }
      espera = []; suelto = null; dichas = false; nuevo = false; mencion = false; modo = null;
    };
    const abrir = (m) => {
      if (puente) { previas = espera; espera = []; modo = null; puente = false; } // «…pero la lumbar me duele…»
      cerrar(); modo = m; espera = previas; previas = [];
    };
    for (const f of frase.matchAll(FICHAS)) {
      const g = f.groups;
      if (g.ajeno || g.menstrual || g.tema) { cerrar(); previas = []; ajeno = !!g.ajeno; } // habla de otra persona o de otra cosa
      else if (g.vago) { abrir('si'); mencion = true; }
      else if (g.niega) { abrir('no'); nuevo = true; }
      else if (g.verbo) { abrir('si'); mencion = true; nuevo = true; }
      else if (g.nombre) {
        if (modo === 'si') { nuevo = true; continue; }
        abrir('si'); nuevo = true; mencion = CON_DOLOR.test(frase.slice(0, f.index));
      } else if (g.corte) { if (modo === 'no') { cerrar(); modo = 'si'; puente = true; } }
      else if (g.zona || (g.lado && base)) {
        // «la rodilla derecha un 3 y la izquierda un 5»
        const z = nombreZona(g.zona || base + ' ' + g.lado);
        base = /^(\w+) (?:derech|izquierd)/.exec(g.zona || base + ' ' + g.lado)?.[1] || '';
        if (!modo) { previas.push(z); fin = f.index + f[0].length; continue; }
        // «me duele la cabeza y un dolor de rodilla…»: la zona nueva no comparte número con la anterior.
        if (nuevo && espera.length) { if (dichas) for (const e of espera) anotar(e, modo === 'no' ? 0 : null); espera = []; }
        nuevo = false; dichas = true;
        if (suelto !== null) { anotar(z, valor(suelto)); suelto = null; } else espera.push(z);
      } else if (g.numero !== undefined) {
        if (!modo) {
          // Sin decir «duele», solo vale el número pegado a la zona: «la espalda un 6».
          if (previas.length && !ajeno && Number(g.numero) <= 10 && /^,? ?(?:(?:un|con|en|como|esta|sigue) ){0,3}$/.test(frase.slice(fin, f.index))) for (const z of previas) anotar(z, valor(g.numero));
          previas = [];
          continue;
        }
        if (!espera.length) { suelto = g.numero; if (modo === 'no') modo = 'si'; continue; }
        if (modo === 'no') { const ultima = espera.pop(); for (const z of espera) anotar(z, 0); anotar(ultima, valor(g.numero)); }
        else for (const z of espera) anotar(z, valor(g.numero));
        espera = []; dichas = true; puente = false;
      }
    }
    cerrar();
    return datos;
  }

  /* ---------- Lo demás ---------- */

  const HUECO = '((?:(?!\\b(?:duele|duelen|dolor|camine|caminata|dormi|tome|bebi|hambre|bristol|siesta)\\b)[^.]){0,28}?)';

  function leerSueno(f) {
    if (/\bsiesta\b/.test(f) && !/\bdormi\b(?! (?:una |la )?siesta)/.test(f)) return [];
    const m = f.match(new RegExp('\\b(no (?:pude )?)?(?:dormi|dormir|he dormido|descanse|sueno)\\b' + HUECO + '' + N + ' ?(?:horas?|hs?)\\b')) || f.match(new RegExp('()()' + N + ' ?(?:horas?|hs?) (?:de sueno|dormi)\\b'));
    if (m && !m[1]) { const v = valor(m[3]); return [{ tipo: 'sueno', valor: v !== null && v <= 24 ? v : null }]; }
    return /\b(dormi|pude dormir)\b/.test(f) ? [{ tipo: 'sueno', valor: null }] : [];
  }

  function leerCaminata(f) {
    const datos = [], minutos = (n, u) => { const v = valor(n); return v === null ? null : Math.round(/^h/.test(u) ? v * 60 : v); };
    const inicio = '(?:(?<!\\bno )(?:camine|anduve)|(?:sali|fui|despues) (?:a|de) caminar|caminata)\\b', tiempo = N + ' ?(minutos?|min|horas?|hs?)\\b';
    for (const trozo of f.split(new RegExp('(?=\\b' + inicio + ')'))) {
      const inverso = trozo.match(new RegExp(tiempo + ' (?:de )?(?:caminando|caminata)'));
      if (!new RegExp('^' + inicio).test(trozo) && !inverso) continue;
      if (new RegExp('^\\w+' + HUECO + N + ' pasos\\b').test(trozo)) continue; // los pasos no son una caminata con duración
      const m = trozo.match(new RegExp('^' + inicio + HUECO + tiempo)), d = trozo.match(new RegExp('^' + inicio + '[^.]{0,45}?' + N + ' ?(km|kilometros?|metros?)\\b'));
      const metros = d && valor(d[1]) !== null ? Math.round(valor(d[1]) * (/^k/.test(d[2]) ? 1000 : 1)) : null;
      if (m) datos.push({ tipo: 'caminata', valor: minutos(m[2], m[3]) || null, metros });
      else if (inverso) datos.push({ tipo: 'caminata', valor: minutos(inverso[1], inverso[2]) || null, metros });
      else if (/^(?:camine|anduve|sali|fui)/.test(trozo)) datos.push({ tipo: 'caminata', valor: null, metros });
    }
    return datos;
  }

  function leerAgua(f) {
    let total = null;
    for (const m of f.matchAll(new RegExp('(\\bno (?:\\w+ )?)?' + N + ' vasos?(?: (?!de\\b|con\\b)\\w+)?(?: (?:de|con) (\\w+))?', 'g'))) {
      if (m[1]) continue;
      const que = m[3] || (/vasos? (?:de|con) (\w+)/.exec(m[0]) || [])[1];
      if (que ? que !== 'agua' : !/\b(tome|bebi|agua|llevo)\b/.test(f)) continue;
      const v = valor(m[2]);
      if (!Number.isInteger(v) || v < 1) return [{ tipo: 'agua', valor: null }];
      total = (total || 0) + v;
    }
    if (total !== null) return [{ tipo: 'agua', valor: total }];
    return /(?<!\bno )\b(?:tome|bebi)(?: (?!no\b)[\w#.]+){0,4} agua\b/.test(f) && !/\bvasos? (?:de|con) (?!agua)/.test(f) ? [{ tipo: 'agua', valor: null }] : [];
  }

  function leerHambre(f) {
    if (/(?<!\bcasi )\bno (?:tengo|tuve|siento|senti) (?:nada de )?hambre\b|\b(?:sin|cero|0|nada de) hambre\b/.test(f)) return [{ tipo: 'hambre', valor: 0 }];
    const m = f.match(new RegExp('\\bhambre\\b((?:(?!\\b(?:duelen?|dolor|camine|dormi|tome|bebi|bristol)\\b)[^.,]){0,20}?)' + N + UNIDAD));
    if (m) { const v = valor(m[2]); return [{ tipo: 'hambre', valor: Number.isInteger(v) && v <= 10 ? v : null }]; }
    return /\b(?:tengo|tuve|mucha|poca|bastante|con|senti|siento)(?: \w+)? hambre\b/.test(f) ? [{ tipo: 'hambre', valor: null }] : [];
  }

  function leerBristol(f) {
    const m = f.match(new RegExp('\\bbristol\\b[^.\\d#]{0,20}' + N)) || f.match(new RegExp('\\b(?:caca|heces|deposicion|evacuacion)\\b[^.\\d#]{0,20}tipo ' + N));
    if (m) { const v = valor(m[1]); return [{ tipo: 'bristol', valor: Number.isInteger(v) && v >= 1 && v <= 7 ? v : null }]; }
    return /\bbristol\b/.test(f) ? [{ tipo: 'bristol', valor: null }] : [];
  }

  // Devuelve { datos: [{ tipo, valor, zona?, metros? }], avisos: [texto] }.
  function entender(texto) {
    const limpio = normalizar(texto), { frases, apartado } = soloHoy(limpio), avisos = [], unicos = new Map(), datos = [];
    for (const f of frases) {
      datos.push(...leerCaminata(f));
      for (const d of [...leerSueno(f), ...leerDolor(f), ...leerAgua(f), ...leerHambre(f), ...leerBristol(f)]) {
        // Si algo se dice dos veces, vale lo último que tenga número.
        const clave = d.tipo + '|' + (d.zona || '');
        if (!unicos.has(clave) || d.valor !== null) unicos.set(clave, d);
      }
    }
    // «Me duele mucho. Las rodillas un 6»: el dolor sin zona ni número sobra si ya hay otro.
    const dolores = [...unicos.values()].filter((d) => d.tipo === 'dolor');
    if (dolores.length > 1 && unicos.get('dolor|') && !unicos.get('dolor|').valor) unicos.delete('dolor|');
    const orden = ['sueno', 'dolor', 'caminata', 'agua', 'hambre', 'bristol'];
    const todos = [...unicos.values(), ...datos].sort((a, b) => orden.indexOf(a.tipo) - orden.indexOf(b.tipo));
    if (apartado) avisos.push('Lo que contaste de otro día no se anota aquí. Puedes agregarlo en Diario, con su fecha.');
    if (/\b(wegovy|ozempic|mounjaro|inyeccion|inyecte|pastillas?|comprimidos?|dosis|\d+ ?mg)\b/.test(limpio)) avisos.push('Las dosis no se guardan desde aquí. Anótalas en Peso → Medicación.');
    return { datos: todos, avisos };
  }

  /* ---------- De palabras a escala ---------- */

  // La tabla acordada con Deb. El orden importa: gana la primera que aparece.
  const GRADOS = [
    ['maximo', 10, /\b(muchisim[oa]s?|insoportable|terrible|tremend[oa]s?|horrible|fatal|no (?:doy|daba|aguanto|aguantaba|puedo|podia) mas|matando)\b/],
    ['apenas', 1, /\b(casi nada|casi no|casi sin|apenas)\b/],
    ['poco', 3, /\bno\b.{0,18}\b(much[oa]s?|muy|tant[oa]s?|tan|demasiad[oa])\b|\b(un poco|un poquito|poquit[oa]|leves?|ligeramente|poc[oa]s?)\b/],
    ['nada', 0, /\b(no|sin|nada|ni|ningun[oa]?|cero)\b/],
    ['mucho', 8, /\b(much[oa]s?|muy|fuertes?|intens[oa]s?|todo el dia|re|super|un monton)\b/],
    ['bastante', 7, /\bbastantes?\b/],
    ['moderado', 5, /\b(algo|mas o menos|moderad[oa]s?|regular|medio)\b/],
  ];
  const VALOR = Object.fromEntries(GRADOS.map(([n, v]) => [n, v]));
  const grado = (t) => GRADOS.find(([, , r]) => r.test(t.replace(/\b(?:pero )?nada grave\b/g, '')))?.[0] ?? null;

  // Cada estado va a una medida del diario. `inverso`: «bastante triste» es ánimo 3, no 7.
  const ESTADOS = {
    hambre: ['apetito', 'Hambre física'], pensarEnComida: ['apetito', 'Pensamientos sobre comida (food noise)'], antojos: ['apetito', 'Antojos'],
    nauseas: ['digestivo', 'Náuseas'], colicos: ['digestivo', 'Cólicos'], urgencia: ['digestivo', 'Urgencia'], reflujo: ['digestivo', 'Reflujo nocturno'], gases: ['digestivo', 'Distensión y gases'],
    somnolencia: ['cognicion', 'Somnolencia'], nieblaMental: ['cognicion', 'Niebla mental'],
    alegria: ['cognicion', 'Ánimo'], tristeza: ['cognicion', 'Ánimo', true], energia: ['cognicion', 'Energía física'], cansancio: ['cognicion', 'Energía física', true],
    concentracion: ['cognicion', 'Concentración'], desconcentracion: ['cognicion', 'Concentración', true], motivacion: ['cognicion', 'Motivación'], desgano: ['cognicion', 'Motivación', true],
  };
  // [estado, expresión, grado que ya trae la frase]. Lo que reconoce se quita antes de buscar el grado: el «sin» de «sin energía» no es «nada».
  const PISTAS = [
    ['cansancio', /\b(?:sin|no (?:tengo|tuve|tenia)|cero) (?:nada de |mucha )?(?:energias?|fuerzas?|pilas)\b/, 'mucho'], ['cansancio', /\bno (?:doy|daba) mas(?: del? (?:cansancio|sueno))?\b/, 'maximo'],
    ['cansancio', /\b(?:cansad[oa]|cansancio|fatigad[oa]|fatiga|sin aire)\b/], ['cansancio', /\b(?:agotad[oa]|exhaust[oa]|fundid[oa]|reventad[oa])\b/, 'mucho'],
    ['desgano', /\b(?:sin|no (?:tengo|tuve|tenia)|cero) (?:muchas )?(?:ganas|motivacion)\b(?! de comer)/, 'mucho'], ['desgano', /\b(?:desganad[oa]|desmotivad[oa]|apatic[oa])\b/, 'mucho'],
    ['desconcentracion', /\bno (?:me )?(?:pude|podia|puedo|logre|lograba)? ?(?:concentrar(?:me)?|concentre|concentraba)\b/, 'mucho'], ['desconcentracion', /\b(?:dispers[oa]|distraid[oa])\b/],
    ['nieblaMental', /\b(?:niebla mental|(?:cabeza|mente) (?:\w+ )?(?:nublada|embotada|confusa|en las nubes)|confundida|embotada)\b/],
    ['pensarEnComida', /\b(?:food noise|(?:pens\w+|obsesionada) (?:todo el (?:dia|tiempo) )?(?:en|con) (?:la )?comida)\b/], ['antojos', /\bantojos?\b/], ['hambre', /\bhambre\b/],
    ['nauseas', /\b(?:nauseas?|ganas de vomitar)\b/], ['colicos', /\b(?:colicos?|retorcijon(?:es)?)\b/], ['urgencia', /\b(?:urgencia|corriendo al bano)\b/],
    ['reflujo', /\b(?:reflujo|acidez)\b/], ['gases', /\b(?:gases|hinchad[oa]|hinchazon|distension)\b/], ['somnolencia', /\b(?:somnolient[oa]|somnolencia|(?:tengo|tuve|tenia|con) (?:\w+ )?sueno)\b/],
    ['tristeza', /\b(?:triste|tristeza|bajon|angustiad[oa]|angustia|deprimid[oa]|desanimad[oa]|llore|llorando)\b/], ['alegria', /\b(?:content[oa]|feliz|alegre|buen animo|buen humor)\b/],
    ['energia', /\b(?:energica|energias?|pilas)\b/], ['motivacion', /\b(?:motivad[oa]|motivacion)\b/], ['concentracion', /\b(?:concentrad[oa]|concentre|me pude concentrar)\b/],
  ];
  const AJENO = /\ba mi (?!me\b)\w+|\b(?:mi (?:mama|papa|madre|padre|hij[oa]|herman[oa]|pareja|novi[oa]|marido|espos[oa]|amig[oa]|jef[ea]|gat[oa]|perr[oa]|abuel[oa])|les? (?:duele|dolio))\b/;

  function convertir(estado, nivel) {
    const [kind, medida, inverso] = ESTADOS[estado], v = nivel ? VALOR[nivel] : null;
    // «No estuve triste» no dice cuánto ánimo hubo: no se deduce nada.
    if (v === 0 && kind === 'cognicion' && !['somnolencia', 'nieblaMental'].includes(estado)) return null;
    return { tipo: 'escala', kind, medida, valor: v === null ? null : inverso ? 10 - v : v };
  }

  // Lo que se entiende con números o por la tabla, más `dudas`: las frases que las reglas no entienden, para la IA del iPhone.
  function escalizar(texto) {
    const { datos, avisos } = entender(texto), { frases } = soloHoy(normalizar(texto)), dudas = [], hallados = new Map(), clausulas = [];
    const plano = [...texto].map((c) => c.normalize('NFD')[0].toLowerCase()).join('');
    const cita = (t) => { const c = t.trim(), i = plano.indexOf(c); return i < 0 ? c : [...texto].slice(i, i + c.length).join(''); };
    for (const f of frases) {
      if (AJENO.test(f)) continue;
      for (const c of f.split(/,|\by (?!media)|\bpero\b|\baunque\b|(?=\bni\b)/).map((x) => x.trim()).filter((x) => /[a-z]{2}/.test(x))) clausulas.push(c);
    }
    const anotar = (estado, nivel, c) => {
      if (estado === 'reflujo' && !/\bnoche\b/.test(c)) return; // el diario solo tiene reflujo nocturno
      const d = convertir(estado, nivel);
      if (!d) return;
      const previo = hallados.get(d.medida);
      // «Contenta a la mañana, triste a la noche»: dos valores distintos quedan para que ella elija.
      if (previo) { if (previo.valor !== d.valor) previo.valor = null; return; }
      hallados.set(d.medida, { ...d, estimado: true, cita: cita(c) });
    };
    for (const c of clausulas) {
      let resto = c, algo = false;
      for (const [estado, expresion, fijo] of PISTAS) {
        if (!expresion.test(resto)) continue;
        const sinPista = resto.replace(expresion, ' ');
        algo = true;
        // Con un número dicho («hambre 7») ya lo leyó `entender`.
        if (!/[#\d]/.test(c)) anotar(estado, estado === 'desconcentracion' && /\bnada\b/.test(sinPista) ? 'maximo' : fijo ? (grado(sinPista) === 'maximo' ? 'maximo' : fijo) : grado(sinPista), c);
        resto = sinPista;
      }
      if (!algo && !TEMA.test(c) && !/\bdorm|\bdespert/.test(c) && c.split(' ').length > 1) dudas.push(cita(c));
    }
    const sinNumero = new Set(datos.filter((d) => d.tipo === 'hambre').map(() => 'Hambre física'));
    const salida = datos.map((d) => {
      if (d.valor !== null || !['dolor', 'hambre'].includes(d.tipo)) return d;
      if (d.tipo === 'hambre') return { ...d, ...(hallados.get('Hambre física')?.valor != null && { valor: hallados.get('Hambre física').valor, estimado: true, cita: hallados.get('Hambre física').cita }) };
      const zona = d.zona && normalizar(d.zona).split(' ')[0], raiz = ZONAS.find(([, n]) => n === d.zona)?.[0];
      const c = clausulas.find((x) => (raiz ? new RegExp('\\b(?:' + raiz + ')\\b').test(x) || x.includes(zona) : /\b(?:duele|dolio|dolia|dolor)/.test(x)));
      const g = c && !/[#\d]/.test(c) ? grado(c) : null;
      return g ? { ...d, valor: VALOR[g], estimado: true, cita: cita(c) } : d;
    });
    for (const d of hallados.values()) if (!sinNumero.has(d.medida)) salida.push(d);
    return { datos: salida, avisos, dudas: dudas.slice(0, 12) };
  }

  // Lo que respondió la IA para una duda. El grado escrito manda; el de la IA solo se usa si no hay ninguna palabra.
  function deLaIA({ cita, medida, zona, nivel }) {
    const g = grado(normalizar(cita)) || (nivel in VALOR ? nivel : null);
    if (medida === 'dolor') return { tipo: 'dolor', zona: leerDolor('me duele ' + normalizar(zona || ''))[0]?.zona || '', valor: g ? VALOR[g] : null, estimado: true, ia: true, cita };
    if (!ESTADOS[medida] || (medida === 'reflujo' && !/\bnoche\b/i.test(cita))) return null;
    const d = convertir(medida, g);
    return d && { ...d, estimado: true, ia: true, cita };
  }

  return { entender, escalizar, deLaIA, normalizar };
});
