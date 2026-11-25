/** Query-string keys whose values are replaced with [redacted] before a URL enters the log. */
export const SENSITIVE_QUERY_KEY = /token|key|secret|password|passwd|auth|session|signature|credential/i;

/** Header names whose values are masked in the log and excluded from exports. */
export const SECRET_HEADERS = new Set(['authorization', 'cookie', 'set-cookie', 'x-api-key', 'proxy-authorization', 'x-auth-token']);

export const REDACTED = '[redacted]';

export function redactUrl(url: string): string {
  const q = url.indexOf('?');
  if (q === -1) return url;
  const hash = url.indexOf('#', q);
  const query = url.slice(q + 1, hash === -1 ? undefined : hash);
  if (query === '') return url;
  const parts = query.split('&').map((pair) => {
    const eq = pair.indexOf('=');
    const key = eq === -1 ? pair : pair.slice(0, eq);
    if (eq !== -1 && SENSITIVE_QUERY_KEY.test(safeDecode(key))) return `${key}=${REDACTED}`;
    return pair;
  });
  return url.slice(0, q + 1) + parts.join('&') + (hash === -1 ? '' : url.slice(hash));
}

function safeDecode(s: string): string {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

export function redactHeaders(headers: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(headers)) out[k] = SECRET_HEADERS.has(k.toLowerCase()) ? REDACTED : v;
  return out;
}

export function isSecretHeader(name: string): boolean {
  return SECRET_HEADERS.has(name.trim().toLowerCase());
}

/** Cap a body for storage. Returns the (possibly cut) text and whether it was cut. */
export function capBody(text: string, maxBytes: number): { text: string; truncated: boolean } {
  // Approximate bytes by UTF-16 length * 1 for ASCII-heavy payloads; exact enough for a cap.
  if (text.length <= maxBytes) return { text, truncated: false };
  return { text: text.slice(0, maxBytes), truncated: true };
}
