const test = require('node:test');
const assert = require('node:assert/strict');
const { entender } = require('../pomodoro/actividad/relato.js');

// Forma corta: «sueno 5», «dolor Rodillas 6», «caminata 20», «?» si queda para completar.
const corto = (texto) => entender(texto).datos.map((d) => [d.tipo, d.zona, d.valor ?? '?', d.metros ? d.metros + 'm' : ''].filter((x) => x !== undefined && x !== '').join(' '));
const casos = (nombre, lista) => test(nombre, () => { for (const [texto, ...espera] of lista) assert.deepEqual([texto, ...corto(texto)], [texto, ...espera]); });

casos('el ejemplo de la propuesta, con puntos o dictado de corrido', [
  ['Dormí como cinco horas, me duelen las rodillas un seis y caminé veinte minutos. Me sentí cansada.', 'sueno 5', 'dolor Rodillas 6', 'caminata 20'],
  ['dormí cinco horas me duelen las rodillas un seis y caminé veinte minutos', 'sueno 5', 'dolor Rodillas 6', 'caminata 20'],
]);
casos('sueño', [
  ['Dormí seis horas y media', 'sueno 6.5'], ['dormí 7,5 horas', 'sueno 7.5'], ['Anoche dormí 5 hs', 'sueno 5'], ['dormí 6 horas y 30 minutos', 'sueno 6.5'],
  ['Dormí mal', 'sueno ?'], ['dormí entre cuatro y cinco horas', 'sueno ?'], ['dormí 4 o 5 horas', 'sueno ?'], ['No dormí nada', 'sueno ?'],
  ['Dormí de 23:00 a 6:30', 'sueno ?'], ['dormí una siesta de 1 hora'], ['tengo sueño'],
]);
casos('dolor: zonas, números y orden de las palabras', [
  ['Me duelen las rodillas un 6 y la lumbar un 4', 'dolor Rodillas 6', 'dolor Lumbar 4'],
  ['Me duelen las rodillas y la lumbar un 5', 'dolor Rodillas 5', 'dolor Lumbar 5'],
  ['Las rodillas me duelen un siete', 'dolor Rodillas 7'], ['Tengo un dolor de 6 en la rodilla derecha', 'dolor Rodilla derecha 6'],
  ['un 6 de dolor en la espalda baja', 'dolor Lumbar 6'], ['dolor de cabeza 3 de 10', 'dolor Cabeza 3'], ['Me duele la cadera 4 sobre 10', 'dolor Cadera 4'],
  ['Me duelen las dos rodillas un 5', 'dolor Rodillas 5'], ['me duele la cabeza y me duele la rodilla un 6', 'dolor Cabeza ?', 'dolor Rodilla 6'],
  ['Me duele la rodilla, un dolor de 6', 'dolor Rodilla 6'], ['Me duele el hombro izquierdo un 2', 'dolor Hombro izquierdo 2'], ['me duele todo un 7', 'dolor Todo el cuerpo 7'],
  ['Dolor 6 en una escala de 0 a 10', 'dolor 6'],
]);
casos('dolor: lo dudoso no se vuelve un número', [
  ['Me duele mucho', 'dolor ?'], ['Me duele mucho la rodilla', 'dolor Rodilla ?'], ['me duele la rodilla entre 5 y 6', 'dolor Rodilla ?'], ['me duele la rodilla 5 o 6', 'dolor Rodilla ?'],
  ['Me duele la rodilla hace 3 días', 'dolor Rodilla ?'], ['Me duele la rodilla un 15', 'dolor Rodilla ?'], ['me duele la rodilla desde las 8 de la mañana', 'dolor Rodilla ?'],
  ['No me duele tanto la rodilla', 'dolor Rodilla ?'], ['un 6 en las rodillas'], ['me duele la rodilla y tengo hambre 7', 'dolor Rodilla ?', 'hambre 7'],
]);
casos('dolor: negado es cero; ajeno o no mencionado, nada', [
  ['No me duele la rodilla', 'dolor Rodilla 0'], ['La rodilla no me duele', 'dolor Rodilla 0'], ['No me duele nada', 'dolor 0'], ['Hoy estoy sin dolor', 'dolor 0'],
  ['No me duele ni la rodilla ni la cadera', 'dolor Rodilla 0', 'dolor Cadera 0'], ['No tengo dolor de cabeza', 'dolor Cabeza 0'],
  ['No me duele la rodilla pero la lumbar me duele un 4', 'dolor Rodilla 0', 'dolor Lumbar 4'],
  ['A mi mamá le duele la rodilla un 8'], ['El dolor no me dejó pensar'], ['tuve dolor menstrual'], ['Fue un buen día'],
]);
casos('dolor: frases que fallaron al probarlo', [
  ['Me dolió la rodilla caminando 15 minutos', 'dolor Rodilla ?'], ['la rodilla derecha un 3 y la izquierda un 5', 'dolor Rodilla derecha 3', 'dolor Rodilla izquierda 5'],
  ['Me duele la rodilla derecha un 3 y la izquierda un 5', 'dolor Rodilla derecha 3', 'dolor Rodilla izquierda 5'], ['la espalda un 6 las rodillas un 4', 'dolor Espalda 6', 'dolor Rodillas 4'],
  ['No me duelen las rodillas, la cadera sí un 4', 'dolor Rodillas 0', 'dolor Cadera 4'], ['No me duele nada salvo la cabeza un 2', 'dolor Cabeza 2'],
  ['Me operaron la rodilla en 2019'], ['Fui a la derecha 5 cuadras'],
]);
casos('caminatas', [
  ['Caminé media hora', 'caminata 30'], ['caminé una hora y media', 'caminata 90'], ['Salí a caminar 15 minutos', 'caminata 15'], ['Hice una caminata de treinta y cinco minutos', 'caminata 35'],
  ['Caminé 20 minutos, 1,2 km', 'caminata 20 1200m'], ['Caminé dos kilómetros', 'caminata ? 2000m'], ['Caminé un rato', 'caminata ?'], ['caminé tres cuartos de hora', 'caminata 45'],
  ['Caminé 10 minutos y después de cenar caminé 15 minutos', 'caminata 10', 'caminata 15'], ['No caminé'], ['Caminé 3000 pasos'], ['Caminé 3.000 pasos'],
  ['Después de caminar 20 minutos me dolió la rodilla un 6', 'dolor Rodilla 6', 'caminata 20'], ['20 minutos caminando', 'caminata 20'],
]);
casos('agua, hambre y Bristol', [
  ['Tomé tres vasos de agua', 'agua 3'], ['tomé un vaso de agua', 'agua 1'], ['Tomé dos vasos de vino'], ['Tomé agua', 'agua ?'], ['tomé 2 litros de agua', 'agua ?'], ['no tomé agua'],
  ['Tengo hambre 7', 'hambre 7'], ['Hambre de 4', 'hambre 4'], ['No tengo hambre', 'hambre 0'], ['Tengo mucha hambre', 'hambre ?'], ['no tengo mucha hambre', 'hambre ?'],
  ['Bristol 4', 'bristol 4'], ['bristol tipo cuatro', 'bristol 4'], ['Bristol 9', 'bristol ?'], ['caca tipo 3', 'bristol 3'],
]);
casos('otros días y planes no se anotan como hoy', [
  ['Ayer caminé 20 minutos'], ['Caminé 20 minutos ayer'], ['Mañana voy a caminar 30 minutos'], ['Quiero dormir 8 horas'],
  ['Ayer me dolía la rodilla un 8, hoy me duele un 3', 'dolor 3'], ['Ayer caminé 20 minutos y hoy caminé 10 minutos', 'caminata 10'],
  ['Esta mañana caminé 10 minutos', 'caminata 10'], ['Después de la caminata de ayer me duele la rodilla un 5', 'dolor Rodilla 5'], ['Me duele la rodilla un 4, menos que ayer', 'dolor Rodilla 4'],
]);
test('avisos: otro día y dosis', () => {
  assert.match(entender('Ayer caminé 20 minutos').avisos.join(), /otro día/);
  assert.match(entender('Me apliqué Wegovy 0,5 mg').avisos.join(), /dosis/);
  assert.deepEqual(entender('Me apliqué Wegovy 0,5 mg').datos, []);
  assert.deepEqual(entender('').datos, []);
});
