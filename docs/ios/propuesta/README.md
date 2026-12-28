# Propuesta: hablar, días incompletos y estética de iPhone

Pedido de Deb por llamada, 28/12/2026. **Es una propuesta: nada de esto está en la app.** La maqueta usa datos inventados: [maqueta.png](maqueta.png).

## Orden de entregas

| Entrega | Qué trae | Dónde |
|---|---|---|
| 1 | Lo que ya está hecho, instalado en el iPhone y con los pasos comprobados | Mac |
| 2 | Interfaz nueva: Hoy, Tendencias, Foco y Yo, con los muñequitos actuales | nube |
| 3 | «Contar cómo estoy» con texto: ordena el relato en datos para revisar. Ya sirve con el micrófono del teclado | nube |
| 4 | Botón de micrófono propio | código en la nube, prueba en la Mac |

La cobertura de días (abajo) entra con la entrega 2, porque cambia cómo se muestran los números.

## 1. Hablar

1. Tocas «Contar cómo estoy» y hablas o escribes.
2. Foco muestra lo que dijiste y los datos que entendió.
3. Corriges o quitas, y recién ahí se guarda. El relato completo puede quedar en «Mi día».

- **Ordenar el texto:** reglas propias en español, dentro del teléfono, sin inteligencia artificial en la nube. Primero dolor por zona, sueño, caminata, agua, hambre y Bristol.
- **No adivina:** «me duele mucho» no se vuelve un número; queda para completar. «No me duele la rodilla» es 0, y lo que no se menciona queda sin registrar.
- **Las dosis** nunca se guardan solas: «me toca mañana» no es una aplicación.
- **Convertir la voz:** el reconocimiento de Apple, obligado a trabajar dentro del iPhone (`requiresOnDeviceRecognition`). Si ese iPhone no lo permite en español, no hay botón propio y queda el teclado. El audio no se guarda.
- **En la web** no habría botón propio: el reconocimiento del navegador puede enviar la voz a un servidor. El micrófono del teclado depende de los ajustes del iPhone, y también puede usar servidores de Apple.

## 2. Cuentas con días incompletos

Ya funciona: las medias usan solo días con datos, dicen cuántos son y nunca rellenan con cero. Se agregaría:

- **Cada dato por separado.** Un día sin sueño anotado sigue sirviendo para pasos y dolor.
- **¿Alcanza la información?** Con menos de 4 de 7 días se muestran los días, sin conclusión. El 4 es un punto de partida, no una regla médica.
- **Aviso de sesgo.** Los días sin ganas de anotar pueden ser los peores. Como los pasos llegan solos, Foco puede comparar los pasos de los días con y sin dolor registrado, y avisar si son distintos.
- **«Hoy no tengo ganas».** Un toque que deja constancia del día sin inventar datos.

## 3. Interfaz

- Helvética (elegida por Deb; ya puesta en la app actual), títulos grandes, listas agrupadas, barra inferior y hojas que suben desde abajo.
- Claro y oscuro, según el iPhone. Respeta el tamaño de letra elegido.
- Los muñequitos se quedan, con los mismos dibujos y en momentos que acompañan. El rojo sale de ellos.
- «Hoy» muestra poco: cómo estás, caminar y los registros del día. Peso, costos y laboratorio pasan a «Yo» y «Tendencias».
- Cambia la pantalla, no los datos guardados. Los textos quedan todos en «tú».
