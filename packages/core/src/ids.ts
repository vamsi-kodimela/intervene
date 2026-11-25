const ALPHABET = '0123456789abcdefghijklmnopqrstuvwxyz';

function randomBytes(n: number): Uint8Array {
  const out = new Uint8Array(n);
  const c = (globalThis as { crypto?: Crypto }).crypto;
  if (c && typeof c.getRandomValues === 'function') {
    c.getRandomValues(out);
  } else {
    for (let i = 0; i < n; i++) out[i] = Math.floor(Math.random() * 256);
  }
  return out;
}

/** `<prefix>` + `length` base-36 characters from a random source. */
export function uid(prefix: string, length = 8): string {
  const bytes = randomBytes(length);
  let s = prefix;
  for (let i = 0; i < length; i++) s += ALPHABET[(bytes[i] ?? 0) % 36];
  return s;
}

export const newRuleId = (): string => uid('rule_');
export const newScenarioId = (): string => uid('scn_');
export const newNetworkRuleId = (): string => uid('net_');
export const newLogId = (): string => uid('', 10);
