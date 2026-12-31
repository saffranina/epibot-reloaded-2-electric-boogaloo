const test = require('node:test');
const assert = require('node:assert/strict');
const { escalizar, deLaIA } = require('../pomodoro/actividad/relato.js');

const corto = (t) => escalizar(t).datos.map((d) => [d.medida || d.tipo, d.zona, d.valor ?? '?', d.estimado ? '~' : ''].filter((x) => x !== undefined && x !== '').join(' '));
const casos = (nombre, lista) => test(nombre, () => { for (const [t, ...e] of lista) assert.deepEqual([t, ...corto(t).sort()], [t, ...e.sort()]); });

casos('de palabras a escala, con la tabla acordada', [
  ['Me duele mucho la espalda, casi no tuve hambre y estuve bastante triste.', 'dolor Espalda 8 ~', 'hambre 1 ~', 'Ánimo 3 ~'],
  ['Estuve muy contenta y con mucha energía, aunque me dolían un poco las rodillas', 'Ánimo 8 ~', 'Energía física 8 ~', 'dolor Rodillas 3 ~'],
  ['Tuve muchísimas náuseas', 'Náuseas 10 ~'], ['Algo hinchada', 'Distensión y gases 5 ~'], ['cólicos fuertes', 'Cólicos 8 ~'], ['Me duele un poco la rodilla derecha', 'dolor Rodilla derecha 3 ~'], ['Casi no me duele la rodilla', 'dolor Rodilla 1 ~'],
]);
casos('el sentido: cansada baja la energía, no la sube', [
  ['Estoy muy cansada', 'Energía física 2 ~'], ['Estoy un poco cansada', 'Energía física 7 ~'], ['Sin energía', 'Energía física 2 ~'], ['Estoy agotada, no doy más', 'Energía física ?~'.replace('?~', '? ~')],
  ['No me pude concentrar en nada', 'Concentración 0 ~'], ['Sin ganas de nada', 'Motivación 2 ~'], ['Qué bajón tremendo', 'Ánimo 0 ~'],
]);
casos('negar no inventa lo contrario', [
  ['No tuve náuseas ni cólicos', 'Náuseas 0 ~', 'Cólicos 0 ~'], ['No estuve triste'], ['No estoy muy cansada', 'Energía física 7 ~'], ['No me duele tanto la rodilla', 'dolor Rodilla 3 ~'],
]);
casos('sin palabra de grado queda para completar', [['Me duele la cadera', 'dolor Cadera ?'], ['Estuve triste', 'Ánimo ? ~'], ['Tuve antojos', 'Antojos ? ~']]);
casos('lo dicho con números manda y no queda como estimado', [['Me duelen las rodillas un 6 y tengo mucha hambre', 'dolor Rodillas 6', 'hambre 8 ~'], ['Hambre 7', 'hambre 7'], ['me duele la rodilla entre 5 y 6', 'dolor Rodilla ?']]);
casos('otros días, otras personas y planes no entran', [
  ['Ayer estuve muy triste'], ['A mi mamá le duele mucho la rodilla'], ['Mi hermana está muy cansada'], ['Mañana quiero estar menos triste'], ['Ayer me dolía muchísimo la lumbar pero hoy apenas'], ['Fui al súper y vi una película con Ana'],
]);
test('acidez de día no se guarda como reflujo nocturno', () => { assert.deepEqual(corto('Mucha acidez'), []); assert.deepEqual(corto('Mucha acidez a la noche'), ['Reflujo nocturno 8 ~']); });
test('valores distintos en el día quedan para elegir', () => assert.deepEqual(corto('Muy contenta a la mañana y muy triste a la noche'), ['Ánimo ? ~']));
test('la cita sale del texto original', () => assert.equal(escalizar('Hoy: Bastánte Triste.').datos[0].cita, 'Hoy: Bastánte Triste'));
test('a la IA solo van las frases que las reglas no entienden, de hoy y propias', () => {
  assert.deepEqual(escalizar('La rodilla me está matando. Estoy muy cansada. Ayer me quería morir. A mi mamá la operaron.').dudas, ['La rodilla me está matando']);
});
test('la respuesta de la IA: el grado escrito manda, y el sentido lo pone la app', () => {
  assert.deepEqual([deLaIA({ cita: 'La rodilla me está matando', medida: 'dolor', zona: 'rodilla', nivel: 'poco' })].map((d) => [d.zona, d.valor])[0], ['Rodilla', 10]);
  assert.equal(deLaIA({ cita: 'ando por el piso', medida: 'tristeza', zona: '', nivel: 'mucho' }).valor, 2);
  assert.equal(deLaIA({ cita: 'fui al cine', medida: 'ninguna', zona: '', nivel: 'nada' }), null);
});
