/* Exporta todo lo guardado en este dispositivo a un archivo JSON, para pasarlo a la app del iPhone.
   Solo lee: no cambia ni borra nada, y no envía nada a ningún servidor.
   Formato: el respaldo de Foco (actividad/respaldo.js) más «foco» (pomodoros, tareas, notas, ajustes
   y precios) y «danados» (registros de salud que no se pudieron leer, tal como estaban). */
(() => {
  'use strict';
  const FOCO = ['history', 'tasks', 'currentTask', 'notes', 'settings', 'foco.precios.v1'];
  const estado = document.querySelector('#exportarEstado');

  function reunir() {
    const respaldo = window.FocoRespaldo.crear(localStorage, new Date().toISOString());
    const incluidas = new Set(respaldo.registros.map((r) => r.clave));
    const foco = {}, danados = [];
    for (let i = 0; i < localStorage.length; i++) {
      const clave = localStorage.key(i), texto = localStorage.getItem(clave);
      if (FOCO.includes(clave)) {
        try { foco[clave] = JSON.parse(texto); } catch { danados.push({ clave, texto }); }
      } else if (/^foco\.(salud|movimiento)\./.test(clave) && !incluidas.has(clave)) danados.push({ clave, texto });
    }
    return { ...respaldo, foco, danados };
  }

  async function entregar(archivo) {
    if (navigator.canShare?.({ files: [archivo] })) {
      try { await navigator.share({ files: [archivo] }); return true; } catch (error) { if (error?.name === 'AbortError') return false; }
    }
    const enlace = document.createElement('a');
    enlace.href = URL.createObjectURL(archivo);
    enlace.download = archivo.name;
    document.body.append(enlace);
    enlace.click();
    enlace.remove();
    setTimeout(() => URL.revokeObjectURL(enlace.href), 30000);
    return true;
  }

  document.querySelector('#exportarTodo').addEventListener('click', async () => {
    try {
      const datos = reunir();
      const archivo = new File([JSON.stringify(datos, null, 1)], 'foco-respaldo-' + todayKey() + '.json', { type: 'application/json' });
      if (!await entregar(archivo)) { estado.textContent = 'Exportación cancelada.'; return; }
      const n = datos.registros.length;
      estado.textContent = 'Archivo listo con ' + n + (n === 1 ? ' registro' : ' registros') + ' de salud, tus tareas y tus pomodoros.'
        + (datos.danados.length ? ' ' + datos.danados.length + ' no se pudieron leer y van aparte en el archivo.' : '');
    } catch {
      estado.textContent = 'No se pudo crear el archivo. Tus datos siguen aquí, sin cambios.';
    }
  });
})();
