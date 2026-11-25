import type { HttpMethod, IntervenceState, NetworkRule, Rule, Scenario } from './types.js';
import { HTTP_METHODS } from './types.js';

export function normalizeMethod(input: unknown): HttpMethod {
  if (typeof input !== 'string') return 'ANY';
  const upper = input.toUpperCase() as HttpMethod;
  return HTTP_METHODS.includes(upper) ? upper : 'ANY';
}

export function matchMethod(ruleMethod: HttpMethod, method: string): boolean {
  return ruleMethod === 'ANY' || ruleMethod === method.toUpperCase();
}

/**
 * Substring (case-sensitive, against the full URL including query) or JS regex.
 * Empty pattern never matches; an invalid regex never matches (fail open to the network).
 */
export function matchUrl(pattern: string, isRegex: boolean, url: string): boolean {
  if (pattern.trim() === '') return false;
  if (isRegex) {
    try {
      return new RegExp(pattern).test(url);
    } catch {
      return false;
    }
  }
  return url.includes(pattern);
}

/** Capture groups of a regex rule, or [] for substring rules. Index 0 is the whole match. */
export function urlCaptures(pattern: string, isRegex: boolean, url: string): string[] {
  if (!isRegex || pattern.trim() === '') return [];
  try {
    const m = new RegExp(pattern).exec(url);
    return m ? Array.from(m, (g) => g ?? '') : [];
  } catch {
    return [];
  }
}

export function parseGraphqlOperation(bodyText: string | undefined): string | undefined {
  if (!bodyText) return undefined;
  let parsed: unknown;
  try {
    parsed = JSON.parse(bodyText);
  } catch {
    return undefined;
  }
  if (!parsed || typeof parsed !== 'object') return undefined;
  const p = parsed as { operationName?: unknown; query?: unknown };
  if (typeof p.operationName === 'string' && p.operationName !== '') return p.operationName;
  if (typeof p.query === 'string') {
    const m = /(query|mutation|subscription)\s+(\w+)/.exec(p.query);
    return m?.[2];
  }
  return undefined;
}

/** Rule on AND owning scenario on. An unknown scenario id fails open (treated as ungrouped). */
export function isEffectivelyEnabled(rule: { enabled: boolean; scenarioId?: string }, scenarios: Scenario[]): boolean {
  if (!rule.enabled) return false;
  if (!rule.scenarioId) return true;
  const scn = scenarios.find((s) => s.id === rule.scenarioId);
  return scn ? scn.enabled : true;
}

/** Method + URL + optional body matchers. Collection rules match by their own config (see collection.ts). */
export function matchRule(rule: Rule, method: string, url: string, bodyText: string | undefined): boolean {
  if (!matchMethod(rule.method, method)) return false;
  if (rule.bodyIncludes && !(bodyText ?? '').includes(rule.bodyIncludes)) return false;
  if (rule.graphqlOperation && parseGraphqlOperation(bodyText) !== rule.graphqlOperation) return false;
  return matchUrl(rule.urlPattern, rule.isRegex, url);
}

export function matchNetworkRule(rule: NetworkRule, method: string, url: string): boolean {
  return rule.enabled && matchMethod(rule.method, method) && matchUrl(rule.urlPattern, rule.isRegex, url);
}

/**
 * Whether the page must read request bodies at all. Performance heuristic: true when any
 * enabled rule inspects the body (bodyIncludes, graphqlOperation, collection).
 */
export function needsBody(state: IntervenceState): boolean {
  return state.rules.some(
    (r) => r.enabled && (Boolean(r.bodyIncludes) || Boolean(r.graphqlOperation) || r.kind === 'collection'),
  );
}

export function hostOf(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return '';
  }
}

export function isPausedHost(state: IntervenceState, url: string): boolean {
  const paused = state.settings?.pausedHosts ?? [];
  if (paused.length === 0) return false;
  const host = hostOf(url);
  return paused.includes(host);
}
