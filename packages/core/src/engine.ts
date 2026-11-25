import { collectionHit } from './collection.js';
import { isEffectivelyEnabled, isPausedHost, matchRule, urlCaptures } from './match.js';
import { applyPatches } from './patch.js';
import { nextStep } from './sequence.js';
import { renderTemplate, resolveExpression, type TemplateScope } from './template.js';
import type { EngineContext, Hit, IntervenceState, ModifyHit, ModifyRule, MockHit, RequestInfo, Rule } from './types.js';

export function parsesAsJson(text: string): boolean {
  try {
    JSON.parse(text);
    return true;
  } catch {
    return false;
  }
}

export function contentTypeFor(body: string | null): Record<string, string> {
  return { 'content-type': body !== null && parsesAsJson(body) ? 'application/json' : 'text/plain' };
}

export function nullableBody(body: string, status: number): string | null {
  return body === '' || status === 204 || status === 304 ? null : body;
}

function scopeFor(req: RequestInfo, rule: Rule, ctx: EngineContext, seqCount?: number): TemplateScope {
  const scope: TemplateScope = {
    req: { method: req.method, url: req.url, headers: req.headers },
    match: urlCaptures(rule.urlPattern, rule.isRegex, req.url),
    now: ctx.now(),
    random: ctx.random,
  };
  if (req.bodyText !== undefined) scope.req.bodyText = req.bodyText;
  if (seqCount !== undefined) scope.seqCount = seqCount;
  return scope;
}

/**
 * Decide what to do with a request. Returns null for passthrough. Pure: effects are returned,
 * not applied. First effectively enabled matching rule wins; exhausted sequences fall through.
 */
export function dispatch(state: IntervenceState, req: RequestInfo, ctx: EngineContext): Hit | null {
  if (!state.enabled) return null;
  if (isPausedHost(state, req.url)) return null;
  const scenarios = state.scenarios ?? [];
  for (const rule of state.rules) {
    if (!isEffectivelyEnabled(rule, scenarios)) continue;
    const kind = rule.kind ?? 'fixed';
    if (kind === 'websocket') continue; // handled by the WebSocket patch
    if (kind === 'collection') {
      if (rule.kind !== 'collection') continue;
      const hit = collectionHit(rule, req.method, req.url, req.bodyText, ctx);
      if (hit) return hit;
      continue;
    }
    if (!matchRule(rule, req.method, req.url, req.bodyText)) continue;
    if (rule.kind === 'sequence') {
      const count = ctx.getSeqCount(rule.id);
      const step = nextStep(rule.sequence, count);
      if (!step) continue;
      const scope = scopeFor(req, rule, ctx, count + 1);
      const body = nullableBody(renderTemplate(step.body, scope), step.status);
      const hit: MockHit = {
        mode: 'mock',
        ruleId: rule.id,
        status: step.status,
        headers: { ...contentTypeFor(body), ...(step.headers ?? {}) },
        body,
        delayMs: step.delayMs ?? rule.delayMs,
        effects: [{ type: 'seq-advance', ruleId: rule.id }],
      };
      return hit;
    }
    if (rule.kind === 'modify') {
      const hit: ModifyHit = { mode: 'modify', ruleId: rule.id, rule, delayMs: rule.delayMs, effects: [] };
      return hit;
    }
    if (rule.kind !== undefined && rule.kind !== 'fixed') continue;
    // fixed
    const scope = scopeFor(req, rule, ctx);
    const body = nullableBody(renderTemplate(rule.body, scope), rule.status);
    const hit: MockHit = {
      mode: 'mock',
      ruleId: rule.id,
      status: rule.status,
      headers: { ...contentTypeFor(body), ...lowerKeys(rule.headers) },
      body,
      delayMs: rule.delayMs,
      effects: [],
    };
    return hit;
  }
  return null;
}

export interface RealResponse {
  status: number;
  statusText: string;
  headers: Record<string, string>;
  bodyText: string;
}

export interface ModifiedResponse {
  status: number;
  headers: Record<string, string>;
  body: string;
}

/** Apply a modify rule to a real response. Pure. */
export function applyModify(rule: ModifyRule, req: RequestInfo, real: RealResponse, ctx: EngineContext): ModifiedResponse {
  const scope = scopeFor(req, rule, ctx);
  scope.res = { status: real.status, headers: real.headers, bodyText: real.bodyText };
  let bodyText = real.bodyText;
  if (rule.body !== undefined) bodyText = renderTemplate(rule.body, scope);
  if (rule.patches.length > 0) {
    let parsed: unknown;
    let ok = true;
    try {
      parsed = JSON.parse(bodyText);
    } catch {
      ok = false;
    }
    if (ok) {
      const patched = applyPatches(parsed, rule.patches.map((p) => renderPatch(p, scope)));
      bodyText = patched === undefined ? '' : JSON.stringify(patched);
    }
  }
  const headers = lowerKeys(real.headers);
  for (const [k, v] of Object.entries(rule.headers ?? {})) {
    const key = k.toLowerCase();
    if (v === null) delete headers[key];
    else headers[key] = renderTemplate(v, scope);
  }
  // A changed body invalidates the original length and encoding.
  delete headers['content-length'];
  delete headers['content-encoding'];
  return { status: rule.status ?? real.status, headers, body: bodyText };
}

function renderPatch<T extends { op: string; path: string; value?: unknown }>(p: T, scope: TemplateScope): T {
  if (!('value' in p)) return p;
  return { ...p, value: renderValue(p.value, scope) };
}

function renderValue(v: unknown, scope: TemplateScope): unknown {
  if (typeof v === 'string') {
    // A placeholder that is the whole string keeps the native type of what it resolves to.
    const whole = /^\{\{\s*([^{}]+?)\s*\}\}$/.exec(v.trim());
    if (whole) return resolveExpression(whole[1] as string, scope);
    return renderTemplate(v, scope);
  }
  if (Array.isArray(v)) return v.map((x) => renderValue(x, scope));
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, renderValue(x, scope)]));
  return v;
}

export function lowerKeys(h: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(h)) out[k.toLowerCase()] = v;
  return out;
}
