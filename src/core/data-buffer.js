/**
 * Circular buffer untuk menyimpan data harga/timeframe per symbol.
 * Digunakan untuk chart generation dan analisa teknikal.
 */
export class DataBuffer {
  #buffers = new Map();
  #maxSize;
  #ttlMs;

  constructor({ maxSize = 1000, ttlMs = 3600_000 } = {}) {
    this.#maxSize = maxSize;
    this.#ttlMs = ttlMs;
  }

  add(symbol, data) {
    if (!symbol || !data) return;
    const buf = this.#buffers.get(symbol) ?? [];
    buf.push({ ...data, insertedAt: Date.now() });
    if (buf.length > this.#maxSize) buf.shift();
    this.#buffers.set(symbol, buf);
    this.#cleanup(symbol);
  }

  get(symbol, count = this.#maxSize) {
    const buf = this.#buffers.get(symbol) ?? [];
    return buf.slice(-count);
  }

  #cleanup(symbol) {
    const buf = this.#buffers.get(symbol);
    if (!buf) return;
    const cutoff = Date.now() - this.#ttlMs;
    for (let i = buf.length - 1; i >= 0; i -= 1) {
      if (buf[i].insertedAt < cutoff) buf.splice(i, 1);
    }
    if (buf.length === 0) this.#buffers.delete(symbol);
  }

  get symbols() {
    return Array.from(this.#buffers.keys());
  }
}
