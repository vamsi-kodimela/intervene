import { describe, expect, it } from 'vitest';
import { applyHeaderOps, escapeRegex, responseOpsFor, toDnrRules } from '../src/network.js';
import type { IntervenceState, NetworkRule } from '../src/types.js';

const net = (over: Partial<NetworkRule> = {}): NetworkRule => ({
  id: 'n1',
  name: '',
  enabled: true,
  method: 'ANY',
  urlPattern: 'api.test',
  isRegex: false,
  action: { type: 'headers', requestHeaders: [{ name: 'X-A', op: 'set', value: '1' }], responseHeaders: [] },
  ...over,
});

describe('applyHeaderOps', () => {
  it('first rule wins; append chains; remove deletes', () => {
    const out = applyHeaderOps(
      { 'Content-Type': 'text/html', 'X-Old': 'y' },
      [
        { name: 'content-type', op: 'set', value: 'application/json' },
        { name: 'Content-Type', op: 'set', value: 'ignored' },
        { name: 'x-add', op: 'append', value: 'a' },
        { name: 'x-add', op: 'append', value: 'b' },
        { name: 'x-add', op: 'set', value: 'ignored-after-append' },
        { name: 'X-Old', op: 'remove' },
      ],
    );
    expect(out).toEqual({ 'content-type': 'application/json', 'x-add': 'a, b' });
  });
});

describe('responseOpsFor', () => {
  it('only active header rules that match contribute', () => {
    const state: IntervenceState = {
      enabled: true,
      rules: [],
      scenarios: [{ id: 's', name: 's', enabled: false }],
      networkRules: [
        net({ id: 'a', action: { type: 'headers', requestHeaders: [], responseHeaders: [{ name: 'X-R', op: 'set', value: '1' }] } }),
        net({ id: 'b', scenarioId: 's', action: { type: 'headers', requestHeaders: [], responseHeaders: [{ name: 'X-Off', op: 'set', value: '1' }] } }),
        net({ id: 'c', urlPattern: 'other', action: { type: 'headers', requestHeaders: [], responseHeaders: [{ name: 'X-No', op: 'set', value: '1' }] } }),
        net({ id: 'd', action: { type: 'block' } }),
      ],
    };
    expect(responseOpsFor(state, 'GET', 'https://api.test/x').map((o) => o.name)).toEqual(['X-R']);
    expect(responseOpsFor({ ...state, enabled: false }, 'GET', 'https://api.test/x')).toEqual([]);
  });
});

describe('toDnrRules', () => {
  it('translates headers, redirect and block with priorities in list order', () => {
    const state: IntervenceState = {
      enabled: true,
      rules: [],
      networkRules: [
        net({ id: 'h', method: 'POST' }),
        net({ id: 'r', isRegex: true, urlPattern: '^https://api\\.test/(.*)$', action: { type: 'redirect', regexSubstitution: 'http://localhost:3000/\\1' } }),
        net({ id: 'b', urlPattern: 'ads.', action: { type: 'block' } }),
        net({ id: 'off', enabled: false }),
        net({ id: 'bad', action: { type: 'redirect', regexSubstitution: 'x' } }),
      ],
    };
    const { rules, errors } = toDnrRules(state);
    expect(rules.map((r) => r.networkRuleId)).toEqual(['h', 'r', 'b']);
    expect(rules.map((r) => r.rule.id)).toEqual([1, 2, 3]);
    expect(rules.map((r) => r.rule.priority)).toEqual([4, 3, 2]);
    expect(rules[0]?.rule.condition.requestMethods).toEqual(['post']);
    expect(rules[0]?.rule.condition.regexFilter).toBe('api\\.test');
    expect(rules[0]?.rule.action).toEqual({ type: 'modifyHeaders', requestHeaders: [{ header: 'X-A', operation: 'set', value: '1' }] });
    expect(rules[1]?.rule.action).toEqual({ type: 'redirect', redirect: { regexSubstitution: 'http://localhost:3000/\\1' } });
    expect(rules[2]?.rule.action).toEqual({ type: 'block' });
    expect(errors['bad']).toMatch(/regex/);
  });
  it('escapeRegex', () => {
    expect(escapeRegex('a.b?c')).toBe('a\\.b\\?c');
  });
});
