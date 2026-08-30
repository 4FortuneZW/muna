/**
 * Rate limiter sederhana in-memory berbasis IP.
 */
export class RateLimiter {
  #hits = new Map();
  #windowMs;
  #maxHits;

  constructor({ windowMs = 60_000, maxHits = 100 } = {}) {
    this.#windowMs = windowMs;
    this.#maxHits = maxHits;
  }

  check(key) {
    const now = Date.now();
    const record = this.#hits.get(key) ?? [];
    const filtered = record.filter((t) => now - t < this.#windowMs);
    filtered.push(now);
    this.#hits.set(key, filtered);

    if (filtered.length > this.#maxHits) {
      return false;
    }
    return true;
  }
}
