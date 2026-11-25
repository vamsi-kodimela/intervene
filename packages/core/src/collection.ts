import { parseGraphqlOperation } from './match.js';
import type { CollOp, CollectionConfig, CollectionRule, CrudOp, Effect, EngineContext, Item, MockHit } from './types.js';

export function parseSeedItems(cfg: CollectionConfig): Item[] {
  try {
    const parsed: unknown = JSON.parse(cfg.seedItems);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((x): x is Item => typeof x === 'object' && x !== null && !Array.isArray(x));
  } catch {
    return [];
  }
}

export interface ResolvedOp {
  op: CrudOp;
  id?: string;
  input?: Item;
}

export function resolveCollectionOp(cfg: CollectionConfig, method: string, url: string, bodyText: string | undefined): ResolvedOp | null {
  const M = method.toUpperCase();
  if (cfg.mode === 'graphql') {
    if (M !== 'POST' || !url.includes(cfg.endpoint ?? '/graphql')) return null;
    const opName = parseGraphqlOperation(bodyText);
    if (!opName) return null;
    const entry = Object.entries(cfg.ops ?? {}).find(([, v]) => v?.name === opName) as [CrudOp, { name: string; field: string }] | undefined;
    if (!entry) return null;
    const vars = variablesOf(bodyText);
    const out: ResolvedOp = { op: entry[0] };
    if (typeof vars.id === 'string') out.id = vars.id;
    if (isItem(vars.input)) out.input = vars.input;
    return out;
  }
  // REST
  const base = (cfg.basePath ?? '').replace(/\/+$/, '');
  if (base === '') return null;
  let pathname: string;
  try {
    pathname = new URL(url, 'http://placeholder').pathname;
  } catch {
    return null;
  }
  if (pathname === base) {
    if (M === 'GET') return { op: 'list' };
    if (M === 'POST') return { op: 'create', input: jsonObject(bodyText) };
    return null;
  }
  if (pathname.startsWith(base + '/')) {
    const tail = pathname.slice(base.length + 1);
    if (tail === '' || tail.includes('/')) return null;
    const id = decodeURIComponent(tail);
    if (M === 'GET') return { op: 'get', id };
    if (M === 'PUT' || M === 'PATCH') return { op: 'update', id, input: jsonObject(bodyText) };
    if (M === 'DELETE') return { op: 'delete', id };
  }
  return null;
}

function variablesOf(bodyText: string | undefined): Record<string, unknown> {
  try {
    const parsed = JSON.parse(bodyText ?? '') as { variables?: unknown };
    return isItem(parsed.variables) ? parsed.variables : {};
  } catch {
    return {};
  }
}

function jsonObject(bodyText: string | undefined): Item {
  try {
    const parsed: unknown = JSON.parse(bodyText ?? '');
    return isItem(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function isItem(v: unknown): v is Item {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

export interface CollectionResult {
  items?: Item[];
  item?: Item | null;
}

export function collectionHit(rule: CollectionRule, method: string, url: string, bodyText: string | undefined, ctx: EngineContext): MockHit | null {
  const cfg = rule.collection;
  const resolved = resolveCollectionOp(cfg, method, url, bodyText);
  if (!resolved) return null;
  const idField = cfg.idField ?? 'id';
  const items = ctx.getItems(rule.id) ?? parseSeedItems(cfg);
  const effects: Effect[] = [];
  const result: CollectionResult = {};
  const byId = (id: string | undefined) => items.find((it) => String(it[idField]) === id);

  switch (resolved.op) {
    case 'list':
      result.items = items;
      break;
    case 'get':
      result.item = byId(resolved.id) ?? null;
      break;
    case 'create': {
      const item: Item = { ...(resolved.input ?? {}) };
      const idv = item[idField];
      if (idv === undefined || idv === null || idv === '') item[idField] = ctx.genId(cfg.idPrefix ?? '');
      if (item['created_at'] === undefined) item['created_at'] = Math.floor(ctx.now() / 1000);
      effects.push({ type: 'coll-op', ruleId: rule.id, op: { type: 'create', item } });
      result.item = item;
      break;
    }
    case 'update': {
      const existing = byId(resolved.id);
      if (existing && resolved.id !== undefined) {
        effects.push({ type: 'coll-op', ruleId: rule.id, op: { type: 'update', id: resolved.id, patch: resolved.input ?? {} } });
        result.item = { ...existing, ...(resolved.input ?? {}) };
      } else {
        result.item = null;
      }
      break;
    }
    case 'delete': {
      const existing = byId(resolved.id);
      if (existing && resolved.id !== undefined) effects.push({ type: 'coll-op', ruleId: rule.id, op: { type: 'delete', id: resolved.id } });
      result.item = existing ?? null;
      break;
    }
  }
  const response = buildCollectionResponse(cfg, resolved.op, result, resolved.id);
  return {
    mode: 'mock',
    ruleId: rule.id,
    status: response.status,
    headers: { 'content-type': 'application/json' },
    body: response.body,
    delayMs: rule.delayMs,
    effects,
  };
}

export function buildCollectionResponse(cfg: CollectionConfig, op: CrudOp, result: CollectionResult, id: string | undefined): { status: number; body: string } {
  if (cfg.mode === 'graphql') {
    const field = cfg.ops?.[op]?.field ?? op;
    let payload: unknown;
    switch (op) {
      case 'list':
        payload = result.items ?? [];
        break;
      case 'get':
      case 'create':
        payload = result.item ?? null;
        break;
      case 'update':
        payload = result.item ? { id: result.item[cfg.idField ?? 'id'] ?? id } : null;
        break;
      case 'delete':
        payload = { success: result.item !== null && result.item !== undefined };
        break;
    }
    return { status: 200, body: JSON.stringify({ data: { [field]: payload } }) };
  }
  const envelope = cfg.envelope ?? 'array';
  const notFound = result.item === null && (op === 'get' || op === 'update' || op === 'delete');
  if (notFound) {
    const body = envelope === 'data' ? { success: false, error: 'not found' } : { error: { code: 'NOT_FOUND', message: `No item with id ${id ?? ''}` } };
    return { status: 404, body: JSON.stringify(body) };
  }
  switch (op) {
    case 'list': {
      const items = result.items ?? [];
      if (envelope === 'data') return { status: 200, body: JSON.stringify({ success: true, data: items }) };
      if (envelope === 'items') return { status: 200, body: JSON.stringify({ items, count: items.length }) };
      return { status: 200, body: JSON.stringify(items) };
    }
    case 'delete': {
      const body = envelope === 'data' ? { success: true, data: { deleted: true, id } } : { deleted: true, id };
      return { status: 200, body: JSON.stringify(body) };
    }
    default: {
      const item = result.item ?? null;
      const body = envelope === 'data' ? { success: true, data: item } : item;
      return { status: op === 'create' ? 201 : 200, body: JSON.stringify(body) };
    }
  }
}

/** Last-write-wins application of an op to stored rows. `reset` is handled by the caller (delete the key). */
export function applyCollOp(items: Item[], op: CollOp, idField: string): Item[] {
  switch (op.type) {
    case 'create':
      return [...items, op.item];
    case 'update':
      return items.map((it) => (String(it[idField]) === op.id ? { ...it, ...op.patch } : it));
    case 'delete':
      return items.filter((it) => String(it[idField]) !== op.id);
    case 'reset':
      return items;
  }
}
