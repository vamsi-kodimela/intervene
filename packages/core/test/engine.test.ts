import { describe, expect, it } from 'vitest';
import { applyModify, dispatch } from '../src/engine.js';
import type { EngineContext, IntervenceState, Rule } from '../src/types.js';

const ctx = (over: Partial<EngineContext> = {}): EngineContext => ({
  getItems: () => undefined,
  getSeqCount: () => 0,
  genId: (p) => `${p}gen`,
  now: () => 1_700_000_000_000,
  random: () => 0.5,
  ...over,
});

const base = { id: 'r1', name: '', enabled: true, method: 'ANY' as const, urlPattern: '/api', isRegex: false, delayMs: 0 };
const req = (over: Partial<{ method: string; url: string; bodyText: string }> = {}) => ({
  method: 'GET',
  url: 'https://x.test/api?id=9',
  headers: {},
  ...over,
});

describe('dispatch', () => {
  it('master switch off => passthrough', () => {
    const state: IntervenceState = { enabled: false, rules: [{ ...base, status: 200, headers: {}, body: '{}' }] };
    expect(dispatch(state, req(), ctx())).toBeNull();
  });

  it('fixed rule infers content-type and templates the body', () => {
    const state: IntervenceState = { enabled: true, rules: [{ ...base, status: 200, headers: {}, body: '{"id":"{{req.query.id}}"}' }] };
    const hit = dispatch(state, req(), ctx());
    expect(hit?.mode).toBe('mock');
    if (hit?.mode !== 'mock') throw new Error();
    expect(hit.body).toBe('{"id":"9"}');
    expect(hit.headers['content-type']).toBe('application/json');
  });

  it('rule headers override inferred content-type; 204 drops the body', () => {
    const state: IntervenceState = {
      enabled: true,
      rules: [{ ...base, status: 204, headers: { 'Content-Type': 'application/xml' }, body: '<x/>' }],
    };
    const hit = dispatch(state, req(), ctx());
    if (hit?.mode !== 'mock') throw new Error();
    expect(hit.body).toBeNull();
    expect(hit.headers['content-type']).toBe('application/xml');
  });

  it('first effectively enabled match wins; disabled scenario skipped', () => {
    const rules: Rule[] = [
      { ...base, id: 'a', scenarioId: 'off', status: 500, headers: {}, body: 'a' },
      { ...base, id: 'b', status: 201, headers: {}, body: 'b' },
    ];
    const state: IntervenceState = { enabled: true, rules, scenarios: [{ id: 'off', name: 'off', enabled: false }] };
    const hit = dispatch(state, req(), ctx());
    expect(hit?.ruleId).toBe('b');
  });

  it('sequence steps, exhaustion falls through, loopLast repeats', () => {
    const seq: Rule = {
      ...base,
      kind: 'sequence',
      sequence: { loopLast: false, steps: [{ status: 200, body: '{"n":{{seq.count}}}' }, { status: 202, body: 'two' }] },
    };
    const fallback: Rule = { ...base, id: 'fb', status: 418, headers: {}, body: 'tea' };
    const state: IntervenceState = { enabled: true, rules: [seq, fallback] };
    const h0 = dispatch(state, req(), ctx({ getSeqCount: () => 0 }));
    if (h0?.mode !== 'mock') throw new Error();
    expect(h0.body).toBe('{"n":1}');
    expect(h0.effects).toEqual([{ type: 'seq-advance', ruleId: 'r1' }]);
    const h1 = dispatch(state, req(), ctx({ getSeqCount: () => 1 }));
    expect(h1?.mode === 'mock' && h1.status).toBe(202);
    const h2 = dispatch(state, req(), ctx({ getSeqCount: () => 2 }));
    expect(h2?.ruleId).toBe('fb');
    if (seq.kind !== 'sequence') throw new Error();
    const looping: IntervenceState = { enabled: true, rules: [{ ...seq, sequence: { ...seq.sequence, loopLast: true } }] };
    const h3 = dispatch(looping, req(), ctx({ getSeqCount: () => 5 }));
    expect(h3?.mode === 'mock' && h3.status).toBe(202);
  });

  it('paused host => passthrough', () => {
    const state: IntervenceState = { enabled: true, rules: [{ ...base, status: 200, headers: {}, body: 'x' }], settings: { pausedHosts: ['x.test'] } };
    expect(dispatch(state, req(), ctx())).toBeNull();
  });

  it('modify rule returns a modify hit', () => {
    const state: IntervenceState = { enabled: true, rules: [{ ...base, kind: 'modify', patches: [] }] };
    expect(dispatch(state, req(), ctx())?.mode).toBe('modify');
  });

  it('REST collection: list, create, get, update, delete, not found', () => {
    const coll: Rule = {
      ...base,
      kind: 'collection',
      urlPattern: '/api/todos',
      collection: { mode: 'rest', basePath: '/api/todos', seedItems: '[{"id":"t1","title":"a"}]', idPrefix: 'todo_' },
    };
    const state: IntervenceState = { enabled: true, rules: [coll] };
    const list = dispatch(state, req({ url: 'https://x.test/api/todos' }), ctx());
    if (list?.mode !== 'mock') throw new Error();
    expect(JSON.parse(list.body as string)).toEqual([{ id: 't1', title: 'a' }]);

    const create = dispatch(state, req({ method: 'POST', url: 'https://x.test/api/todos', bodyText: '{"title":"b"}' }), ctx());
    if (create?.mode !== 'mock') throw new Error();
    expect(create.status).toBe(201);
    const created = JSON.parse(create.body as string);
    expect(created.id).toBe('todo_gen');
    expect(create.effects[0]).toMatchObject({ type: 'coll-op', op: { type: 'create' } });

    const get404 = dispatch(state, req({ url: 'https://x.test/api/todos/zzz' }), ctx());
    expect(get404?.mode === 'mock' && get404.status).toBe(404);

    const upd = dispatch(state, req({ method: 'PATCH', url: 'https://x.test/api/todos/t1', bodyText: '{"title":"z"}' }), ctx());
    if (upd?.mode !== 'mock') throw new Error();
    expect(JSON.parse(upd.body as string)).toEqual({ id: 't1', title: 'z' });

    const del = dispatch(state, req({ method: 'DELETE', url: 'https://x.test/api/todos/t1' }), ctx());
    if (del?.mode !== 'mock') throw new Error();
    expect(JSON.parse(del.body as string)).toEqual({ deleted: true, id: 't1' });

    // deeper paths are not collection ops
    expect(dispatch(state, req({ url: 'https://x.test/api/todos/t1/comments' }), ctx())).toBeNull();
    // live items override seed
    const live = dispatch(state, req({ url: 'https://x.test/api/todos' }), ctx({ getItems: () => [] }));
    expect(live?.mode === 'mock' && live.body).toBe('[]');
  });

  it('GraphQL collection', () => {
    const coll: Rule = {
      ...base,
      kind: 'collection',
      urlPattern: '/graphql',
      collection: {
        mode: 'graphql',
        ops: { list: { name: 'Todos', field: 'todos' }, update: { name: 'UpdateTodo', field: 'updateTodo' } },
        seedItems: '[{"id":"1"}]',
      },
    };
    const state: IntervenceState = { enabled: true, rules: [coll] };
    const list = dispatch(state, req({ method: 'POST', url: 'https://x.test/graphql', bodyText: '{"operationName":"Todos"}' }), ctx());
    if (list?.mode !== 'mock') throw new Error();
    expect(JSON.parse(list.body as string)).toEqual({ data: { todos: [{ id: '1' }] } });
    const upd = dispatch(state, req({ method: 'POST', url: 'https://x.test/graphql', bodyText: '{"operationName":"UpdateTodo","variables":{"id":"1","input":{"x":1}}}' }), ctx());
    if (upd?.mode !== 'mock') throw new Error();
    expect(JSON.parse(upd.body as string)).toEqual({ data: { updateTodo: { id: '1' } } });
  });
});

describe('applyModify', () => {
  const rule = { ...base, kind: 'modify' as const, patches: [] as never[] };
  const real = { status: 200, statusText: 'OK', headers: { 'Content-Type': 'application/json', 'content-length': '20' }, bodyText: '{"items":[{"id":1}],"total":1}' };

  it('patches the JSON body and strips length/encoding', () => {
    const out = applyModify(
      { ...rule, patches: [{ op: 'set', path: 'total', value: 99 }, { op: 'append', path: 'items', value: { id: '{{req.query.id}}' } }, { op: 'remove', path: 'items.0' }] },
      req(),
      real,
      ctx(),
    );
    expect(JSON.parse(out.body)).toEqual({ items: [{ id: '9' }], total: 99 });
    expect(out.headers['content-length']).toBeUndefined();
    expect(out.headers['content-type']).toBe('application/json');
    expect(out.status).toBe(200);
  });

  it('whole-string placeholder keeps native type', () => {
    const out = applyModify({ ...rule, patches: [{ op: 'set', path: 'total', value: '{{res.body.items.0.id}}' }] }, req(), real, ctx());
    expect(JSON.parse(out.body).total).toBe(1);
  });

  it('status and header overrides, body replace', () => {
    const out = applyModify({ ...rule, status: 503, headers: { 'x-mock': 'yes', 'content-type': null }, body: '{"down":true}' }, req(), real, ctx());
    expect(out.status).toBe(503);
    expect(out.headers['x-mock']).toBe('yes');
    expect(out.headers['content-type']).toBeUndefined();
    expect(out.body).toBe('{"down":true}');
  });

  it('non-JSON body with patches is left as-is', () => {
    const out = applyModify({ ...rule, patches: [{ op: 'set', path: 'a', value: 1 }] }, req(), { ...real, bodyText: 'plain' }, ctx());
    expect(out.body).toBe('plain');
  });
});
