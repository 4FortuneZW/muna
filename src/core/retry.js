/**
 * Retry dengan exponential backoff untuk operasi yang mungkin gagal sementara.
 */
export async function retry(fn, { attempts = 3, baseDelayMs = 500, maxDelayMs = 5000 } = {}) {
  let lastErr;
  for (let i = 0; i < attempts; i += 1) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      if (i >= attempts - 1) break;
      const delay = Math.min(baseDelayMs * 2 ** i, maxDelayMs);
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }
  throw lastErr;
}
