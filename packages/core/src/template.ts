/**
 * Minimal, safe templating for rule bodies. No code execution.
 *
 *   {{ req.method }}  {{ req.url }}  {{ req.path }}  {{ req.host }}
 *   {{ req.query.id }}            query-string parameter
 *   {{ req.header.x-request-id }} request header (case-insensitive)
 *   {{ req.body.user.name }}      JSON body path
 *   {{ req.body }}                raw body text
 *   {{ match.1 }}                 regex capture group of the URL pattern
 *   {{ res.status }} {{ res.body.items.0.id }}   (modify rules only)
 *   {{ now }} {{ now.iso }} {{ now.unix }}
 *   {{ random.uuid }} {{ random.int }} {{ random.int:1:100 }} {{ random.float }}
 *   {{ random.name }} {{ random.email }} {{ random.word }} {{ random.bool }}
 *   {{ seq.count }}               1-based hit count for sequence rules
 *
 * Unresolvable placeholders render as an empty string. Objects render as JSON.
 */

export interface TemplateScope {
  req: {
    method: string;
    url: string;
    headers: Record<string, string>;
    bodyText?: string;
  };
  res?: { status: number; headers: Record<string, string>; bodyText?: string };
  match?: string[];
  seqCount?: number;
  now: number;
  random: () => number;
}

const RE = /\{\{\s*([^{}]+?)\s*\}\}/g;

export function hasTemplate(text: string): boolean {
  return text.includes('{{');
}

export function renderTemplate(text: string, scope: TemplateScope): string {
  if (!hasTemplate(text)) return text;
  const cache = new Cache(scope);
  return text.replace(RE, (_m, expr: string) => stringify(resolve(expr.trim(), scope, cache)));
}

/** Resolve one expression (without braces) to its native value. */
export function resolveExpression(expr: string, scope: TemplateScope): unknown {
  return resolve(expr.trim(), scope, new Cache(scope));
}

function stringify(v: unknown): string {
  if (v === undefined || v === null) return '';
  if (typeof v === 'string') return v;
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  try {
    return JSON.stringify(v);
  } catch {
    return '';
  }
}

class Cache {
  private reqBody: unknown | undefined;
  private reqBodyParsed = false;
  private resBody: unknown | undefined;
  private resBodyParsed = false;
  private url: URL | null | undefined;
  constructor(private scope: TemplateScope) {}
  parsedReqBody(): unknown {
    if (!this.reqBodyParsed) {
      this.reqBodyParsed = true;
      this.reqBody = safeParse(this.scope.req.bodyText);
    }
    return this.reqBody;
  }
  parsedResBody(): unknown {
    if (!this.resBodyParsed) {
      this.resBodyParsed = true;
      this.resBody = safeParse(this.scope.res?.bodyText);
    }
    return this.resBody;
  }
  parsedUrl(): URL | null {
    if (this.url === undefined) {
      try {
        this.url = new URL(this.scope.req.url);
      } catch {
        this.url = null;
      }
    }
    return this.url;
  }
}

function safeParse(text: string | undefined): unknown {
  if (!text) return undefined;
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

function resolve(expr: string, scope: TemplateScope, cache: Cache): unknown {
  const [head, ...rest] = expr.split('.');
  switch (head) {
    case 'req':
      return resolveReq(rest, scope, cache);
    case 'res':
      return resolveRes(rest, scope, cache);
    case 'match': {
      const idx = Number(rest[0] ?? '0');
      return scope.match?.[idx];
    }
    case 'seq':
      return rest[0] === 'count' ? (scope.seqCount ?? 0) : undefined;
    case 'now':
      return resolveNow(rest[0], scope.now);
    case 'random':
      return resolveRandom(rest.join('.'), scope.random);
    default:
      return undefined;
  }
}

function resolveReq(path: string[], scope: TemplateScope, cache: Cache): unknown {
  const [key, ...rest] = path;
  const u = cache.parsedUrl();
  switch (key) {
    case 'method':
      return scope.req.method.toUpperCase();
    case 'url':
      return scope.req.url;
    case 'path':
      return u?.pathname;
    case 'host':
      return u?.host;
    case 'query':
      if (rest.length === 0) {
        const q: Record<string, string> = {};
        u?.searchParams.forEach((val, key) => {
          q[key] = val;
        });
        return q;
      }
      return u?.searchParams.get(rest.join('.')) ?? undefined;
    case 'header': {
      const name = rest.join('.').toLowerCase();
      const found = Object.entries(scope.req.headers).find(([k]) => k.toLowerCase() === name);
      return found?.[1];
    }
    case 'body':
      if (rest.length === 0) return scope.req.bodyText ?? '';
      return getPath(cache.parsedReqBody(), rest);
    default:
      return undefined;
  }
}

function resolveRes(path: string[], scope: TemplateScope, cache: Cache): unknown {
  if (!scope.res) return undefined;
  const [key, ...rest] = path;
  switch (key) {
    case 'status':
      return scope.res.status;
    case 'header': {
      const name = rest.join('.').toLowerCase();
      const found = Object.entries(scope.res.headers).find(([k]) => k.toLowerCase() === name);
      return found?.[1];
    }
    case 'body':
      if (rest.length === 0) return scope.res.bodyText ?? '';
      return getPath(cache.parsedResBody(), rest);
    default:
      return undefined;
  }
}

function resolveNow(fmt: string | undefined, now: number): unknown {
  switch (fmt) {
    case undefined:
    case 'ms':
      return now;
    case 'unix':
      return Math.floor(now / 1000);
    case 'iso':
      return new Date(now).toISOString();
    default:
      return undefined;
  }
}

const FIRST = ['Asha', 'Ravi', 'Mia', 'Noah', 'Priya', 'Liam', 'Zara', 'Omar', 'Lena', 'Kai'];
const LAST = ['Patel', 'Garcia', 'Kim', 'Okafor', 'Novak', 'Silva', 'Chen', 'Haddad', 'Berg', 'Rao'];
const WORDS = ['alpha', 'bravo', 'cedar', 'delta', 'ember', 'flint', 'grove', 'harbor', 'iris', 'juniper'];

function resolveRandom(spec: string, random: () => number): unknown {
  const [kind, ...args] = spec.split(':');
  const pick = <T>(arr: readonly T[]): T => arr[Math.floor(random() * arr.length)] as T;
  switch (kind) {
    case 'uuid': {
      const hex = '0123456789abcdef';
      let s = '';
      for (let i = 0; i < 36; i++) {
        if (i === 8 || i === 13 || i === 18 || i === 23) s += '-';
        else if (i === 14) s += '4';
        else if (i === 19) s += hex[8 + Math.floor(random() * 4)];
        else s += hex[Math.floor(random() * 16)];
      }
      return s;
    }
    case 'int': {
      const min = args[0] !== undefined ? Number(args[0]) : 0;
      const max = args[1] !== undefined ? Number(args[1]) : 1000;
      return Math.floor(random() * (max - min + 1)) + min;
    }
    case 'float': {
      const min = args[0] !== undefined ? Number(args[0]) : 0;
      const max = args[1] !== undefined ? Number(args[1]) : 1;
      return Math.round((random() * (max - min) + min) * 100) / 100;
    }
    case 'bool':
      return random() < 0.5;
    case 'name':
      return `${pick(FIRST)} ${pick(LAST)}`;
    case 'first':
      return pick(FIRST);
    case 'last':
      return pick(LAST);
    case 'email':
      return `${pick(FIRST).toLowerCase()}.${pick(LAST).toLowerCase()}@example.com`;
    case 'word':
      return pick(WORDS);
    default:
      return undefined;
  }
}

/** Dot-path lookup supporting array indices. */
export function getPath(root: unknown, path: string[]): unknown {
  let cur: unknown = root;
  for (const seg of path) {
    if (cur === null || cur === undefined) return undefined;
    if (Array.isArray(cur)) {
      const i = Number(seg);
      cur = Number.isInteger(i) ? cur[i] : undefined;
    } else if (typeof cur === 'object') {
      cur = (cur as Record<string, unknown>)[seg];
    } else {
      return undefined;
    }
  }
  return cur;
}
