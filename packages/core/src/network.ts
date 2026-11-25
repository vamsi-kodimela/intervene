import { isEffectivelyEnabled, matchNetworkRule } from './match.js';
import type { HeaderOp, IntervenceState, NetworkRule } from './types.js';

export function activeNetworkRules(state: IntervenceState): NetworkRule[] {
  if (!state.enabled) return [];
  const scenarios = state.scenarios ?? [];
  return (state.networkRules ?? []).filter((r) => isEffectivelyEnabled(r, scenarios));
}

export function matchingNetworkRuleIds(state: IntervenceState, method: string, url: string): string[] {
  return activeNetworkRules(state)
    .filter((r) => matchNetworkRule(r, method, url))
    .map((r) => r.id);
}

/** Response-header ops that apply to a (possibly mocked) request, in priority order. */
export function responseOpsFor(state: IntervenceState, method: string, url: string): HeaderOp[] {
  return activeNetworkRules(state)
    .filter((r) => r.action.type === 'headers' && matchNetworkRule(r, method, url))
    .flatMap((r) => (r.action.type === 'headers' ? r.action.responseHeaders : []));
}

/**
 * Apply header ops to a header map with declarativeNetRequest precedence: the first rule to
 * touch a header wins; after an append only further appends apply.
 */
export function applyHeaderOps(headers: Record<string, string>, ops: HeaderOp[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(headers)) out[k.toLowerCase()] = v;
  const touched: Record<string, HeaderOp['op']> = {};
  for (const op of ops) {
    const name = op.name.trim().toLowerCase();
    if (name === '') continue;
    const prior = touched[name];
    if (prior === 'set' || prior === 'remove' || (prior === 'append' && op.op !== 'append')) continue;
    touched[name] = op.op;
    if (op.op === 'remove') delete out[name];
    else if (op.op === 'set') out[name] = op.value ?? '';
    else out[name] = out[name] ? `${out[name]}, ${op.value ?? ''}` : (op.value ?? '');
  }
  return out;
}

/* ------------------------------------------------------------------ DNR translation */

export const DNR_RESOURCE_TYPES = [
  'main_frame',
  'sub_frame',
  'stylesheet',
  'script',
  'image',
  'font',
  'object',
  'xmlhttprequest',
  'ping',
  'csp_report',
  'media',
  'websocket',
  'other',
] as const;

/** Structural copy of chrome.declarativeNetRequest.Rule so core stays free of browser types. */
export interface DnrRule {
  id: number;
  priority: number;
  condition: {
    regexFilter: string;
    isUrlFilterCaseSensitive: boolean;
    resourceTypes: string[];
    requestMethods?: string[];
  };
  action:
    | { type: 'modifyHeaders'; requestHeaders?: { header: string; operation: HeaderOp['op']; value?: string }[]; responseHeaders?: { header: string; operation: HeaderOp['op']; value?: string }[] }
    | { type: 'redirect'; redirect: { url?: string; regexSubstitution?: string } }
    | { type: 'block' };
}

export function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export interface DnrTranslation {
  rules: { networkRuleId: string; rule: DnrRule }[];
  errors: Record<string, string>;
}

export function toDnrRules(state: IntervenceState): DnrTranslation {
  const active = activeNetworkRules(state);
  const out: DnrTranslation = { rules: [], errors: {} };
  const n = active.length;
  active.forEach((r, index) => {
    const condition: DnrRule['condition'] = {
      regexFilter: r.isRegex ? r.urlPattern : escapeRegex(r.urlPattern),
      isUrlFilterCaseSensitive: true,
      resourceTypes: [...DNR_RESOURCE_TYPES],
    };
    if (r.method !== 'ANY') condition.requestMethods = [r.method.toLowerCase()];
    let action: DnrRule['action'];
    switch (r.action.type) {
      case 'block':
        action = { type: 'block' };
        break;
      case 'redirect': {
        if (r.action.regexSubstitution && !r.isRegex) {
          out.errors[r.id] = 'regexSubstitution needs a regex URL pattern';
          return;
        }
        const redirect: { url?: string; regexSubstitution?: string } = {};
        if (r.action.regexSubstitution) redirect.regexSubstitution = r.action.regexSubstitution;
        else if (r.action.url) redirect.url = r.action.url;
        action = { type: 'redirect', redirect };
        break;
      }
      case 'headers': {
        const toDnr = (ops: HeaderOp[]) => ops.map((o) => ({ header: o.name, operation: o.op, ...(o.op === 'remove' ? {} : { value: o.value ?? '' }) }));
        action = { type: 'modifyHeaders' };
        if (r.action.requestHeaders.length) action.requestHeaders = toDnr(r.action.requestHeaders);
        if (r.action.responseHeaders.length) action.responseHeaders = toDnr(r.action.responseHeaders);
        break;
      }
    }
    out.rules.push({ networkRuleId: r.id, rule: { id: out.rules.length + 1, priority: n - index, condition, action } });
  });
  return out;
}
