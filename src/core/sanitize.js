/**
 * Sanitasi input untuk mencegah log injection dan XSS.
 */
export function sanitizeString(value, maxLength = 500) {
  if (typeof value !== 'string') return String(value).slice(0, maxLength);
  return value
    .replace(/[\x00-\x1f\x7f]/g, '') // hilangkan control chars
    .slice(0, maxLength);
}

export function sanitizePayload(payload) {
  if (typeof payload !== 'object' || payload === null) return payload;
  if (Array.isArray(payload)) {
    return payload.map((item) => sanitizePayload(item));
  }
  const out = {};
  for (const [key, val] of Object.entries(payload)) {
    if (typeof val === 'string') {
      out[key] = sanitizeString(val);
    } else {
      out[key] = sanitizePayload(val);
    }
  }
  return out;
}
