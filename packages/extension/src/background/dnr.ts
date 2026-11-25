import { toDnrRules, type DnrRule, type IntervenceState } from '@intervene/core';
import type { NetworkSyncStatus } from '../shared/messages.js';
import { writeNetworkSync } from './storage.js';

/**
 * Mirror active network rules into declarativeNetRequest session rules: one atomic swap, falling
 * back to one rule at a time so a rule Chrome refuses fails alone. Verdicts land in session
 * storage for the side panel and `list_network_rules`.
 */
export async function syncNetworkRules(state: IntervenceState): Promise<NetworkSyncStatus> {
  const dnr = chrome.declarativeNetRequest;
  if (!dnr) {
    console.warn('[intervene] declarativeNetRequest unavailable');
    return { applied: [], errors: {} };
  }
  const current = await dnr.getSessionRules();
  const removeRuleIds = current.map((r) => r.id);
  const { rules, errors } = toDnrRules(state);

  const candidates: { networkRuleId: string; rule: chrome.declarativeNetRequest.Rule }[] = [];
  for (const { networkRuleId, rule } of rules) {
    const verdict = await dnr.isRegexSupported({ regex: rule.condition.regexFilter, isCaseSensitive: true });
    if (!verdict.isSupported) {
      errors[networkRuleId] = `Chrome cannot use this URL pattern (${verdict.reason ?? 'unsupported regex'})`;
      continue;
    }
    candidates.push({ networkRuleId, rule: toChromeRule(rule) });
  }

  const applied: string[] = [];
  try {
    await dnr.updateSessionRules({ removeRuleIds, addRules: candidates.map((c) => c.rule) });
    applied.push(...candidates.map((c) => c.networkRuleId));
  } catch {
    await dnr.updateSessionRules({ removeRuleIds });
    for (const c of candidates) {
      try {
        await dnr.updateSessionRules({ addRules: [c.rule] });
        applied.push(c.networkRuleId);
      } catch (err) {
        errors[c.networkRuleId] = err instanceof Error ? err.message : String(err);
      }
    }
  }
  const status = { applied, errors };
  await writeNetworkSync(status);
  return status;
}

function toChromeRule(rule: DnrRule): chrome.declarativeNetRequest.Rule {
  const condition: chrome.declarativeNetRequest.RuleCondition = {
    regexFilter: rule.condition.regexFilter,
    isUrlFilterCaseSensitive: rule.condition.isUrlFilterCaseSensitive,
    resourceTypes: rule.condition.resourceTypes as chrome.declarativeNetRequest.ResourceType[],
  };
  if (rule.condition.requestMethods) condition.requestMethods = rule.condition.requestMethods as chrome.declarativeNetRequest.RequestMethod[];
  let action: chrome.declarativeNetRequest.RuleAction;
  switch (rule.action.type) {
    case 'block':
      action = { type: 'block' as chrome.declarativeNetRequest.RuleActionType };
      break;
    case 'redirect':
      action = { type: 'redirect' as chrome.declarativeNetRequest.RuleActionType, redirect: rule.action.redirect };
      break;
    case 'modifyHeaders': {
      action = { type: 'modifyHeaders' as chrome.declarativeNetRequest.RuleActionType };
      const map = (ops: NonNullable<typeof rule.action.requestHeaders>) =>
        ops.map((o) => ({ header: o.header, operation: o.operation as chrome.declarativeNetRequest.HeaderOperation, ...(o.value !== undefined ? { value: o.value } : {}) }));
      if (rule.action.requestHeaders) action.requestHeaders = map(rule.action.requestHeaders);
      if (rule.action.responseHeaders) action.responseHeaders = map(rule.action.responseHeaders);
      break;
    }
  }
  return { id: rule.id, priority: rule.priority, condition, action };
}
