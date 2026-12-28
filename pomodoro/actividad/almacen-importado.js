/* Guarda las muestras importadas en IndexedDB (localStorage es chico para esto).
   Cada importación es un lote que se escribe en una sola transacción: entra entera o no entra.
   Una muestra que viene en dos archivos se guarda una vez y recuerda ambos lotes; al deshacer
   un lote solo se borra lo que ningún otro lote trajo. */
(function (root) {
  'use strict';

  const BASE = 'foco-importaciones';
  const pedir = (r) => new Promise((ok, mal) => { r.onsuccess = () => ok(r.result); r.onerror = () => mal(r.error); });
  const terminar = (tx) => new Promise((ok, mal) => {
    tx.oncomplete = () => ok();
    tx.onabort = () => mal(tx.error || Object.assign(new Error('Importación cancelada'), { name: 'AbortError' }));
  });

  function abrir() {
    const r = root.indexedDB.open(BASE, 1);
    r.onupgradeneeded = () => {
      const m = r.result.createObjectStore('muestras', { keyPath: 'huella' });
      m.createIndex('dia', 'dia');
      m.createIndex('lotes', 'lotes', { multiEntry: true });
      r.result.createObjectStore('lotes', { keyPath: 'id' });
    };
    return pedir(r).then((db) => { db.onversionchange = () => db.close(); return db; });
  }

  async function con(tiendas, modo, tarea) {
    const db = await abrir();
    try {
      const tx = db.transaction(tiendas, modo), fin = terminar(tx);
      fin.catch(() => {});
      let r;
      try { r = await tarea(tx); } catch (error) { try { tx.abort(); } catch { /* ya terminó */ } throw error; }
      await fin;
      return r;
    } finally {
      db.close();
    }
  }

  const contarNuevas = (muestras) => con(['muestras'], 'readonly', async (tx) => {
    const hay = new Set(await pedir(tx.objectStore('muestras').getAllKeys()));
    return muestras.reduce((n, m) => n + !hay.has(m.huella), 0);
  });

  // `senal.cancelada` se revisa durante la escritura; cancelar deshace la transacción completa.
  const guardarLote = (lote, muestras, senal = {}, alAvanzar = () => {}) => con(['muestras', 'lotes'], 'readwrite', async (tx) => {
    const tienda = tx.objectStore('muestras'), hay = new Set(await pedir(tienda.getAllKeys()));
    let nuevas = 0;
    for (let i = 0; i < muestras.length; i += 500) {
      if (senal.cancelada) throw Object.assign(new Error('Importación cancelada'), { name: 'AbortError' });
      let ultimo;
      for (const m of muestras.slice(i, i + 500)) {
        if (!hay.has(m.huella)) { nuevas++; ultimo = tienda.put({ ...m, lotes: [lote.id] }); continue; }
        const previa = await pedir(tienda.get(m.huella));
        ultimo = tienda.put({ ...previa, lotes: [...new Set([...previa.lotes, lote.id])] });
      }
      if (ultimo) await pedir(ultimo);
      alAvanzar(Math.min(1, (i + 500) / muestras.length));
    }
    const completo = { ...lote, muestras: muestras.length, nuevas };
    await pedir(tx.objectStore('lotes').put(completo));
    return completo;
  });

  const listarLotes = () => con(['lotes'], 'readonly', (tx) => pedir(tx.objectStore('lotes').getAll()))
    .then((l) => l.sort((a, b) => b.creado.localeCompare(a.creado)));

  const eliminarLote = (id) => con(['muestras', 'lotes'], 'readwrite', async (tx) => {
    const tienda = tx.objectStore('muestras');
    let borradas = 0;
    for (const m of await pedir(tienda.index('lotes').getAll(id))) {
      const lotes = m.lotes.filter((x) => x !== id);
      if (lotes.length) tienda.put({ ...m, lotes });
      else { tienda.delete(m.huella); borradas++; }
    }
    await pedir(tx.objectStore('lotes').delete(id));
    return borradas;
  });

  const eliminarTodo = () => con(['muestras', 'lotes'], 'readwrite', async (tx) => {
    tx.objectStore('muestras').clear();
    await pedir(tx.objectStore('lotes').clear());
  });

  const leerDesde = (dia) => con(['muestras', 'lotes'], 'readonly', async (tx) => {
    const muestras = pedir(tx.objectStore('muestras').index('dia').getAll(root.IDBKeyRange.lowerBound(dia)));
    const lotes = pedir(tx.objectStore('lotes').getAll());
    return { muestras: await muestras, lotes: await lotes };
  });

  root.FocoImportado = { contarNuevas, guardarLote, listarLotes, eliminarLote, eliminarTodo, leerDesde };
})(self);
