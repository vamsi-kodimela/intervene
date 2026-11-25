import { describe, expect, it } from 'vitest';
import { renderTemplate, type TemplateScope } from '../src/template.js';

const scope = (over: Partial<TemplateScope> = {}): TemplateScope => ({
  req: {
    method: 'post',
    url: 'https://api.test/v1/users/42?page=2&q=hi',
    headers: { 'X-Request-Id': 'abc' },
    bodyText: JSON.stringify({ user: { name: 'Asha', tags: ['a', 'b'] } }),
  },
  match: ['/users/42', '42'],
  now: 1_700_000_000_000,
  random: () => 0.5,
  ...over,
});

describe('renderTemplate', () => {
  it('leaves plain text alone', () => {
    expect(renderTemplate('{"a":1}', scope())).toBe('{"a":1}');
  });
  it('request fields', () => {
    expect(renderTemplate('{{req.method}} {{req.path}} {{req.host}}', scope())).toBe('POST /v1/users/42 api.test');
    expect(renderTemplate('{{ req.query.page }}|{{req.query.missing}}', scope())).toBe('2|');
    expect(renderTemplate('{{req.header.x-request-id}}', scope())).toBe('abc');
  });
  it('body paths and raw body', () => {
    expect(renderTemplate('{{req.body.user.name}} {{req.body.user.tags.1}}', scope())).toBe('Asha b');
    expect(renderTemplate('{{req.body.user.tags}}', scope())).toBe('["a","b"]');
    expect(renderTemplate('{{req.body}}', scope())).toBe(scope().req.bodyText);
  });
  it('regex captures', () => {
    expect(renderTemplate('{"id":"{{match.1}}"}', scope())).toBe('{"id":"42"}');
  });
  it('response scope for modify rules', () => {
    const s = scope({ res: { status: 200, headers: {}, bodyText: '{"items":[{"id":7}]}' } });
    expect(renderTemplate('{{res.status}} {{res.body.items.0.id}}', s)).toBe('200 7');
  });
  it('time and random helpers are deterministic under a fixed random', () => {
    expect(renderTemplate('{{now.unix}}', scope())).toBe('1700000000');
    expect(renderTemplate('{{now.iso}}', scope())).toBe('2023-11-14T22:13:20.000Z');
    expect(renderTemplate('{{random.int:1:10}}', scope())).toBe('6');
    expect(renderTemplate('{{random.uuid}}', scope())).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(renderTemplate('{{random.email}}', scope())).toMatch(/@example\.com$/);
  });
  it('unknown placeholders render empty', () => {
    expect(renderTemplate('[{{nope.x}}]', scope())).toBe('[]');
  });
});
