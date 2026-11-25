import { describe, expect, it } from 'vitest';
import { capBody, redactHeaders, redactUrl } from '../src/redact.js';

describe('redactUrl', () => {
  it('masks credential-looking query values and keeps the rest', () => {
    expect(redactUrl('https://x.test/a?id=1&access_token=abc&q=hi#frag')).toBe('https://x.test/a?id=1&access_token=[redacted]&q=hi#frag');
    expect(redactUrl('https://x.test/a?apiKey=1&Session=2&page=3')).toBe('https://x.test/a?apiKey=[redacted]&Session=[redacted]&page=3');
  });
  it('no query or empty query is unchanged', () => {
    expect(redactUrl('https://x.test/a')).toBe('https://x.test/a');
    expect(redactUrl('https://x.test/a?')).toBe('https://x.test/a?');
  });
});

describe('redactHeaders', () => {
  it('masks secret headers case-insensitively', () => {
    expect(redactHeaders({ Authorization: 'Bearer x', Accept: 'json', cookie: 'a=b' })).toEqual({ Authorization: '[redacted]', Accept: 'json', cookie: '[redacted]' });
  });
});

describe('capBody', () => {
  it('cuts and flags', () => {
    expect(capBody('abcdef', 3)).toEqual({ text: 'abc', truncated: true });
    expect(capBody('ab', 3)).toEqual({ text: 'ab', truncated: false });
  });
});
