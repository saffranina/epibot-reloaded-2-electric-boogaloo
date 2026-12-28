// localStorage de mentira para las pruebas; `cupo` limita cuántas claves acepta.
class Almacen {
  constructor(datos = {}, cupo = Infinity) { this.m = new Map(Object.entries(datos)); this.cupo = cupo; }
  get length() { return this.m.size; }
  key(i) { return [...this.m.keys()][i] ?? null; }
  getItem(k) { return this.m.get(k) ?? null; }
  setItem(k, v) {
    if (!this.m.has(k) && this.m.size >= this.cupo) throw new Error('QuotaExceededError');
    this.m.set(k, String(v));
  }
  removeItem(k) { this.m.delete(k); }
  copia() { return Object.fromEntries(this.m); }
}
module.exports = { Almacen };
