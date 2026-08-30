/**
 * Circuit breaker sederhana untuk melindungi dependency eksternal.
 * State: CLOSED (normal), OPEN (terbuka setelah threshold gagal), HALF_OPEN (uji recovery).
 */
export class CircuitBreaker {
  #failureThreshold;
  #successThreshold;
  #resetTimeoutMs;
  #failureCount = 0;
  #successCount = 0;
  #state = 'CLOSED';
  #openedAt = null;

  constructor({ failureThreshold = 5, successThreshold = 2, resetTimeoutMs = 30_000 } = {}) {
    this.#failureThreshold = failureThreshold;
    this.#successThreshold = successThreshold;
    this.#resetTimeoutMs = resetTimeoutMs;
  }

  get state() {
    if (this.#state === 'OPEN' && this.#shouldTryReset()) {
      this.#state = 'HALF_OPEN';
    }
    return this.#state;
  }

  async execute(fn) {
    if (this.state === 'OPEN') {
      throw new Error('Circuit breaker OPEN: permintaan diblokir sementara.');
    }

    try {
      const result = await fn();
      this.#onSuccess();
      return result;
    } catch (err) {
      this.#onFailure();
      throw err;
    }
  }

  #onSuccess() {
    this.#failureCount = 0;
    this.#successCount += 1;
    if (this.#state === 'HALF_OPEN' && this.#successCount >= this.#successThreshold) {
      this.#state = 'CLOSED';
      this.#successCount = 0;
    }
  }

  #onFailure() {
    this.#failureCount += 1;
    this.#successCount = 0;
    if (this.#failureCount >= this.#failureThreshold) {
      this.#state = 'OPEN';
      this.#openedAt = Date.now();
    }
  }

  #shouldTryReset() {
    return Date.now() - this.#openedAt >= this.#resetTimeoutMs;
  }
}
