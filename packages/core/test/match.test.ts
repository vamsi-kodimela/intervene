import { describe, expect, it } from 'vitest';
import { isEffectivelyEnabled, matchRule, matchUrl, needsBody, parseGraphqlOperation, urlCaptures } from '../src/match.js';
import type { FixedRule, IntervenceState } from '../src/types.js';

const fixed = (over: Partial<FixedRule> = {}): FixedRule => ({
  id: 'rule_1',
  name: '',
  enabled: true,
  method: 'ANY',
  urlPattern: '/api/users',
  isRegex: false,
  delayMs: 0,
  status: 200,
  headers: {},
  body: '',
  ...over,
});

describe('matchUrl', () => {
  it('substring is case-sensitive against the full URL', () => {
    expect(matchUrl('/api/users', false, 'https://x.test/api/users?a=1')).toBe(true);
    expect(matchUrl('/API/users', false, 'https://x.test/api/users')).toBe(false);
    expect(matchUrl('a=1', false, 'https://x.test/api/users?a=1')).toBe(true);
  });
  it('empty pattern never matches', () => {
    expect(matchUrl('', false, 'https://x.test/')).toBe(false);
    expect(matchUrl('   ', true, 'https://x.test/')).toBe(false);
  });
  it('invalid regex never matches', () => {
    expect(matchUrl('(', true, 'https://x.test/(')).toBe(false);
  });
  it('regex with lookahead works', () => {
    expect(matchUrl('/users(?!/\\d)', true, 'https://x.test/users')).toBe(true);
    expect(matchUrl('/users(?!/\\d)', true, 'https://x.test/users/1')).toBe(false);
  });
});

describe('urlCaptures', () => {
  it('returns groups for regex rules', () => {
    expect(urlCaptures('/users/(\\d+)', true, 'https://x.test/users/42')).toEqual(['/users/42', '42']);
  });
  it('empty for substring rules', () => {
    expect(urlCaptures('/users', false, 'https://x.test/users')).toEqual([]);
  });
});

describe('parseGraphqlOperation', () => {
  it('reads operationName', () => {
    expect(parseGraphqlOperation(JSON.stringify({ operationName: 'ListUsers', query: 'query X {}' }))).toBe('ListUsers');
  });
  it('falls back to the query text', () => {
    expect(parseGraphqlOperation(JSON.stringify({ query: 'mutation CreateUser($i: I) { x }' }))).toBe('CreateUser');
  });
  it('undefined on junk', () => {
    expect(parseGraphqlOperation('not json')).toBeUndefined();
    expect(parseGraphqlOperation('')).toBeUndefined();
  });
});

describe('matchRule', () => {
  it('method and body matchers', () => {
    const r = fixed({ method: 'POST', bodyIncludes: '"kind":"a"' });
    expect(matchRule(r, 'post', 'https://x/api/users', '{"kind":"a"}')).toBe(true);
    expect(matchRule(r, 'GET', 'https://x/api/users', '{"kind":"a"}')).toBe(false);
    expect(matchRule(r, 'POST', 'https://x/api/users', '{"kind":"b"}')).toBe(false);
  });
  it('graphql operation matcher', () => {
    const r = fixed({ urlPattern: '/graphql', graphqlOperation: 'Me' });
    expect(matchRule(r, 'POST', 'https://x/graphql', '{"operationName":"Me"}')).toBe(true);
    expect(matchRule(r, 'POST', 'https://x/graphql', '{"operationName":"You"}')).toBe(false);
  });
});

describe('isEffectivelyEnabled', () => {
  it('scenario gating and fail-open on unknown scenario', () => {
    const scenarios = [{ id: 's1', name: 'a', enabled: false }];
    expect(isEffectivelyEnabled({ enabled: true, scenarioId: 's1' }, scenarios)).toBe(false);
    expect(isEffectivelyEnabled({ enabled: true, scenarioId: 'nope' }, scenarios)).toBe(true);
    expect(isEffectivelyEnabled({ enabled: true }, scenarios)).toBe(true);
    expect(isEffectivelyEnabled({ enabled: false }, scenarios)).toBe(false);
  });
});

describe('needsBody', () => {
  it('true only when an enabled rule inspects the body', () => {
    const s = (rules: FixedRule[]): IntervenceState => ({ enabled: true, rules });
    expect(needsBody(s([fixed()]))).toBe(false);
    expect(needsBody(s([fixed({ bodyIncludes: 'x' })]))).toBe(true);
    expect(needsBody(s([fixed({ bodyIncludes: 'x', enabled: false })]))).toBe(false);
  });
});
