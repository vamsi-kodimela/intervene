import { describe, expect, it } from 'vitest';
import { applyCommand, CommandError } from '../src/commands.js';
import type { Snapshot } from '../src/types.js';

let n = 0;
const deps = { uid: (p: string) => `${p}${++n}`, now: () => 1 };
const empty = (): Snapshot => ({ state: { enabled: true, rules: [], scenarios: [] }, collections: {} });

function run(snap: Snapshot, name: string, params: unknown = {}) {
  const out = applyCommand(snap, name, params, deps);
  return { out, snap: out.snapshot ?? snap };
}

describe('commands', () => {
  it('create_rule normalises, prepends and defaults the name', () => {
    const { out, snap } = run(empty(), 'create_rule', { method: 'get', urlPattern: '/a', body: '{}' });
    expect(snap.state.rules).toHaveLength(1);
    expect(out.result).toMatchObject({ method: 'GET', name: 'GET /a', status: 200, enabled: true });
    const second = run(snap, 'create_rule', { urlPattern: '/b' });
    expect(second.snap.state.rules[0]?.urlPattern).toBe('/b');
    const bottom = run(second.snap, 'create_rule', { urlPattern: '/c', position: 'bottom' });
    expect(bottom.snap.state.rules[2]?.urlPattern).toBe('/c');
  });

  it('create_rule rejects invalid input with INVALID_PARAMS', () => {
    expect(() => applyCommand(empty(), 'create_rule', { urlPattern: '' }, deps)).toThrowError(CommandError);
    expect(() => applyCommand(empty(), 'create_rule', { urlPattern: '/a', status: 999 }, deps)).toThrow(/status/);
    expect(() => applyCommand(empty(), 'create_rule', { urlPattern: '(', isRegex: true }, deps)).toThrow(/regular expression/);
    expect(() => applyCommand(empty(), 'create_rule', { urlPattern: '/a', scenarioId: 'nope' }, deps)).toThrow(/scenario/);
  });

  it('update_rule patches and NOT_FOUND on missing', () => {
    const { snap } = run(empty(), 'create_rule', { id: 'r', urlPattern: '/a' });
    const { out } = run(snap, 'update_rule', { id: 'r', patch: { status: 503, body: 'down' } });
    expect(out.result).toMatchObject({ id: 'r', status: 503, body: 'down', urlPattern: '/a' });
    expect(() => applyCommand(snap, 'update_rule', { id: 'x', patch: {} }, deps)).toThrow(/no rule/);
  });

  it('delete_rule drops collection data; delete_all_rules scoped by scenario', () => {
    let s = run(empty(), 'upsert_scenario', { id: 's', name: 'S' }).snap;
    s = run(s, 'create_rule', { id: 'c', kind: 'collection', scenarioId: 's', collection: { mode: 'rest', basePath: '/t', seedItems: '[]' } }).snap;
    s = run(s, 'create_rule', { id: 'f', urlPattern: '/f' }).snap;
    s = run(s, 'set_collection_data', { ruleId: 'c', items: [{ id: '1' }] }).snap;
    expect(s.collections['c']).toHaveLength(1);
    const scoped = run(s, 'delete_all_rules', { scenarioId: 's' });
    expect(scoped.out.result).toEqual({ deleted: 1 });
    expect(scoped.snap.state.rules.map((r) => r.id)).toEqual(['f']);
    expect(scoped.snap.collections['c']).toBeUndefined();
    const one = run(s, 'delete_rule', { id: 'c' });
    expect(one.out.result).toEqual({ deleted: true });
    expect(one.snap.collections['c']).toBeUndefined();
  });

  it('collection data get/set/reset and seed fallback', () => {
    let s = run(empty(), 'create_rule', { id: 'c', kind: 'collection', collection: { mode: 'rest', basePath: '/t', seedItems: '[{"id":"seed"}]' } }).snap;
    expect(run(s, 'get_collection_data', { ruleId: 'c' }).out.result).toEqual({ items: [{ id: 'seed' }], live: false });
    s = run(s, 'set_collection_data', { ruleId: 'c', items: [] }).snap;
    expect(run(s, 'get_collection_data', { ruleId: 'c' }).out.result).toEqual({ items: [], live: true });
    s = run(s, 'reset_collection_data', { ruleId: 'c' }).snap;
    expect(run(s, 'get_collection_data', { ruleId: 'c' }).out.result).toEqual({ items: [{ id: 'seed' }], live: false });
    expect(() => applyCommand(s, 'get_collection_data', { ruleId: 'zz' }, deps)).toThrow(/collection/);
  });

  it('changing a collection seed via update resets live data', () => {
    let s = run(empty(), 'create_rule', { id: 'c', kind: 'collection', collection: { mode: 'rest', basePath: '/t', seedItems: '[]' } }).snap;
    s = run(s, 'set_collection_data', { ruleId: 'c', items: [{ id: 'x' }] }).snap;
    s = run(s, 'update_rule', { id: 'c', patch: { collection: { mode: 'rest', basePath: '/t', seedItems: '[{"id":"y"}]' } } }).snap;
    expect(s.collections['c']).toBeUndefined();
  });

  it('scenarios: upsert, list counts, delete ungroup vs deleteMembers', () => {
    let s = run(empty(), 'upsert_scenario', { name: 'Empty state' }).snap;
    const scn = s.state.scenarios?.[0];
    expect(scn).toMatchObject({ name: 'Empty state', enabled: true });
    s = run(s, 'create_rule', { id: 'a', urlPattern: '/a', scenarioId: scn?.id }).snap;
    s = run(s, 'create_network_rule', { id: 'n', urlPattern: 'x', scenarioId: scn?.id, action: { type: 'block' } }).snap;
    expect(run(s, 'list_scenarios').out.result).toEqual([{ ...scn, rules: 1, networkRules: 1 }]);
    s = run(s, 'upsert_scenario', { id: scn?.id, enabled: false }).snap;
    expect(s.state.scenarios?.[0]?.enabled).toBe(false);
    expect(s.state.scenarios?.[0]?.name).toBe('Empty state');
    expect((run(s, 'list_rules').out.result as { active: boolean }[])[0]?.active).toBe(false);

    const ungroup = run(s, 'delete_scenario', { id: scn?.id });
    expect(ungroup.out.result).toEqual({ deleted: true, deletedRules: 0, deletedNetworkRules: 0 });
    expect(ungroup.snap.state.rules[0]?.scenarioId).toBeUndefined();
    expect(ungroup.snap.state.networkRules?.[0]?.scenarioId).toBeUndefined();

    const purge = run(s, 'delete_scenario', { id: scn?.id, deleteMembers: true });
    expect(purge.out.result).toEqual({ deleted: true, deletedRules: 1, deletedNetworkRules: 1 });
    expect(purge.snap.state.rules).toHaveLength(0);
    expect(purge.out.touchesNetwork).toBe(true);
  });

  it('network rules validate header ops', () => {
    expect(() => applyCommand(empty(), 'create_network_rule', { urlPattern: 'x', action: { type: 'headers', requestHeaders: [{ name: 'Bad Name', op: 'set', value: 'v' }] } }, deps)).toThrow(/valid header name/);
    expect(() => applyCommand(empty(), 'create_network_rule', { urlPattern: 'x', action: { type: 'headers', requestHeaders: [{ name: 'X', op: 'set', value: 'a\r\nb' }] } }, deps)).toThrow(/not allowed/);
    expect(() => applyCommand(empty(), 'create_network_rule', { urlPattern: 'x', action: { type: 'headers', requestHeaders: [] } }, deps)).toThrow(/at least one/);
    expect(() => applyCommand(empty(), 'create_network_rule', { urlPattern: 'x', action: { type: 'redirect' } }, deps)).toThrow(/redirect/);
    const { out } = run(empty(), 'create_network_rule', { urlPattern: 'x', requestHeaders: [{ name: 'X-Env', op: 'set', value: 'stage' }] });
    expect(out.result).toMatchObject({ name: 'X-Env @ x', action: { type: 'headers' } });
    expect(out.touchesNetwork).toBe(true);
  });

  it('export/import round-trip keeps absent keys absent', () => {
    let s = run(empty(), 'create_rule', { urlPattern: '/a' }).snap;
    delete s.state.scenarios;
    const exported = run(s, 'export_state').out.result as Snapshot;
    expect(exported.state.networkRules).toBeUndefined();
    const imported = run(empty(), 'import_state', exported).snap;
    expect(imported.state.networkRules).toBeUndefined();
    expect(imported.state.scenarios).toBeUndefined();
    expect(imported.state.rules).toHaveLength(1);
    // bare state is accepted too
    expect(run(empty(), 'import_state', exported.state).snap.state.rules).toHaveLength(1);
    expect(() => applyCommand(empty(), 'import_state', { state: {} }, deps)).toThrow(/rules/);
  });

  it('status and settings', () => {
    let s = run(empty(), 'create_rule', { urlPattern: '/a', enabled: false }).snap;
    s = run(s, 'create_rule', { urlPattern: '/b' }).snap;
    expect(run(s, 'status').out.result).toEqual({ enabled: true, counts: { rules: 2, rulesActive: 1, scenarios: 0, networkRules: 0 } });
    s = run(s, 'set_enabled', { enabled: false }).snap;
    expect((run(s, 'status').out.result as { counts: { rulesActive: number } }).counts.rulesActive).toBe(0);
    s = run(s, 'update_settings', { pausedHosts: ['bank.test'], maxBodyBytes: 10 }).snap;
    expect(run(s, 'get_settings').out.result).toEqual({ pausedHosts: ['bank.test'], maxBodyBytes: 10 });
  });

  it('unknown command', () => {
    expect(() => applyCommand(empty(), 'nope', {}, deps)).toThrow(/unknown command/);
  });
});
