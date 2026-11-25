import { parseSeedItems } from './collection.js';
import { CommandError, invalid, normalizeNetworkRule, normalizeRule, normalizeScenario, normalizeSettings, normalizeState } from './normalize.js';
import type { CollectionsMap, IntervenceState, Item, NetworkRule, Rule, Scenario, Snapshot } from './types.js';

export { CommandError };

export interface CommandDeps {
  uid(prefix: string): string;
  now(): number;
}

export interface CommandOutcome {
  /** New snapshot to persist; absent when the command was read-only. */
  snapshot?: Snapshot;
  result: unknown;
  /** The command may have changed which network rules are active; the caller re-syncs DNR. */
  touchesNetwork?: boolean;
}

export const COMMAND_NAMES = [
  'status',
  'set_enabled',
  'list_rules',
  'get_rule',
  'create_rule',
  'update_rule',
  'delete_rule',
  'delete_all_rules',
  'list_scenarios',
  'upsert_scenario',
  'delete_scenario',
  'list_network_rules',
  'create_network_rule',
  'update_network_rule',
  'delete_network_rule',
  'get_collection_data',
  'set_collection_data',
  'reset_collection_data',
  'get_settings',
  'update_settings',
  'export_state',
  'import_state',
] as const;
export type CommandName = (typeof COMMAND_NAMES)[number];

type Rec = Record<string, unknown>;
const isRec = (v: unknown): v is Rec => typeof v === 'object' && v !== null && !Array.isArray(v);
const params = (p: unknown): Rec => (isRec(p) ? p : {});
const requireId = (p: Rec): string => {
  if (typeof p['id'] !== 'string' || p['id'] === '') throw invalid('id is required');
  return p['id'];
};

const NETWORK_TOUCHING: ReadonlySet<CommandName> = new Set([
  'set_enabled',
  'upsert_scenario',
  'delete_scenario',
  'create_network_rule',
  'update_network_rule',
  'delete_network_rule',
  'import_state',
]);

/**
 * Pure command layer: (snapshot, name, params) -> outcome. The caller runs it inside the
 * serialised write queue against a fresh snapshot and persists the returned snapshot.
 */
export function applyCommand(snapshot: Snapshot, name: string, rawParams: unknown, deps: CommandDeps): CommandOutcome {
  const p = params(rawParams);
  const { state, collections } = snapshot;
  const scenarios = state.scenarios ?? [];
  const networkRules = state.networkRules ?? [];
  const touchesNetwork = NETWORK_TOUCHING.has(name as CommandName);
  const withState = (next: IntervenceState, result: unknown, nextCollections: CollectionsMap = collections): CommandOutcome => ({
    snapshot: { state: next, collections: nextCollections },
    result,
    touchesNetwork,
  });

  switch (name as CommandName) {
    case 'status':
      return {
        result: {
          enabled: state.enabled,
          counts: {
            rules: state.rules.length,
            rulesActive: state.enabled ? state.rules.filter((r) => effectivelyOn(r, scenarios)).length : 0,
            scenarios: scenarios.length,
            networkRules: networkRules.length,
          },
        },
      };

    case 'set_enabled': {
      if (typeof p['enabled'] !== 'boolean') throw invalid('enabled must be a boolean');
      return withState({ ...state, enabled: p['enabled'] }, { enabled: p['enabled'] });
    }

    case 'list_rules': {
      const scenarioId = typeof p['scenarioId'] === 'string' ? p['scenarioId'] : undefined;
      const rules = scenarioId ? state.rules.filter((r) => r.scenarioId === scenarioId) : state.rules;
      return { result: rules.map((r) => ({ ...r, active: state.enabled && effectivelyOn(r, scenarios) })) };
    }

    case 'get_rule': {
      const id = requireId(p);
      const rule = state.rules.find((r) => r.id === id);
      if (!rule) throw new CommandError('NOT_FOUND', `no rule with id ${id}`);
      return { result: rule };
    }

    case 'create_rule': {
      const rule = normalizeRule(p, () => deps.uid('rule_'));
      if (rule.scenarioId && !scenarios.some((s) => s.id === rule.scenarioId)) throw new CommandError('NOT_FOUND', `no scenario with id ${rule.scenarioId}`);
      const position = p['position'] === 'bottom' ? 'bottom' : 'top';
      const rules = position === 'top' ? [rule, ...state.rules] : [...state.rules, rule];
      return withState({ ...state, rules }, rule);
    }

    case 'update_rule': {
      const id = requireId(p);
      const idx = state.rules.findIndex((r) => r.id === id);
      if (idx === -1) throw new CommandError('NOT_FOUND', `no rule with id ${id}`);
      const existing = state.rules[idx] as Rule;
      const patch = isRec(p['patch']) ? p['patch'] : {};
      const merged: Rec = { ...existing, ...patch, id };
      // Switching kind drops the old kind's payload.
      if (patch['kind'] !== undefined && patch['kind'] !== (existing.kind ?? 'fixed')) {
        for (const k of ['sequence', 'collection', 'websocket', 'patches']) if (!(k in patch)) delete merged[k];
      }
      const rule = normalizeRule(merged);
      if (rule.scenarioId && !scenarios.some((s) => s.id === rule.scenarioId)) throw new CommandError('NOT_FOUND', `no scenario with id ${rule.scenarioId}`);
      const rules = state.rules.slice();
      rules[idx] = rule;
      // Saving a collection with a new seed resets its live data.
      let nextCollections = collections;
      if (rule.kind === 'collection' && existing.kind === 'collection' && existing.collection.seedItems !== rule.collection.seedItems) {
        nextCollections = { ...collections };
        delete nextCollections[id];
      }
      return withState({ ...state, rules }, rule, nextCollections);
    }

    case 'delete_rule': {
      const id = requireId(p);
      const exists = state.rules.some((r) => r.id === id);
      const nextCollections = { ...collections };
      delete nextCollections[id];
      return withState({ ...state, rules: state.rules.filter((r) => r.id !== id) }, { deleted: exists }, nextCollections);
    }

    case 'delete_all_rules': {
      const scenarioId = typeof p['scenarioId'] === 'string' ? p['scenarioId'] : undefined;
      const victims = scenarioId ? state.rules.filter((r) => r.scenarioId === scenarioId) : state.rules;
      const victimIds = new Set(victims.map((r) => r.id));
      const nextCollections: CollectionsMap = {};
      for (const [k, v] of Object.entries(collections)) if (!victimIds.has(k)) nextCollections[k] = v;
      return withState({ ...state, rules: state.rules.filter((r) => !victimIds.has(r.id)) }, { deleted: victims.length }, nextCollections);
    }

    case 'list_scenarios':
      return {
        result: scenarios.map((s) => ({
          ...s,
          rules: state.rules.filter((r) => r.scenarioId === s.id).length,
          networkRules: networkRules.filter((r) => r.scenarioId === s.id).length,
        })),
      };

    case 'upsert_scenario': {
      const existing = typeof p['id'] === 'string' ? scenarios.find((s) => s.id === p['id']) : undefined;
      const scn = normalizeScenario(p, existing, () => deps.uid('scn_'));
      const next = existing ? scenarios.map((s) => (s.id === scn.id ? scn : s)) : [...scenarios, scn];
      return withState({ ...state, scenarios: next }, scn);
    }

    case 'delete_scenario': {
      const id = requireId(p);
      const exists = scenarios.some((s) => s.id === id);
      if (!exists) return { result: { deleted: false, deletedRules: 0, deletedNetworkRules: 0 }, touchesNetwork };
      const deleteMembers = p['deleteMembers'] === true;
      let rules: Rule[];
      let net: NetworkRule[];
      const nextCollections = { ...collections };
      let deletedRules = 0;
      let deletedNetworkRules = 0;
      if (deleteMembers) {
        rules = state.rules.filter((r) => {
          if (r.scenarioId !== id) return true;
          deletedRules++;
          delete nextCollections[r.id];
          return false;
        });
        net = networkRules.filter((r) => {
          if (r.scenarioId !== id) return true;
          deletedNetworkRules++;
          return false;
        });
      } else {
        rules = state.rules.map((r) => (r.scenarioId === id ? stripScenario(r) : r));
        net = networkRules.map((r) => (r.scenarioId === id ? stripScenario(r) : r));
      }
      const next: IntervenceState = { ...state, rules, scenarios: scenarios.filter((s) => s.id !== id) };
      if (state.networkRules !== undefined) next.networkRules = net;
      return withState(next, { deleted: true, deletedRules, deletedNetworkRules }, nextCollections);
    }

    case 'list_network_rules': {
      const scenarioId = typeof p['scenarioId'] === 'string' ? p['scenarioId'] : undefined;
      const rules = scenarioId ? networkRules.filter((r) => r.scenarioId === scenarioId) : networkRules;
      return { result: rules.map((r) => ({ ...r, active: state.enabled && effectivelyOn(r, scenarios) })) };
    }

    case 'create_network_rule': {
      const rule = normalizeNetworkRule(p, () => deps.uid('net_'));
      if (rule.scenarioId && !scenarios.some((s) => s.id === rule.scenarioId)) throw new CommandError('NOT_FOUND', `no scenario with id ${rule.scenarioId}`);
      return withState({ ...state, networkRules: [rule, ...networkRules] }, rule);
    }

    case 'update_network_rule': {
      const id = requireId(p);
      const idx = networkRules.findIndex((r) => r.id === id);
      if (idx === -1) throw new CommandError('NOT_FOUND', `no network rule with id ${id}`);
      const patch = isRec(p['patch']) ? p['patch'] : {};
      const rule = normalizeNetworkRule({ ...networkRules[idx], ...patch, id });
      const next = networkRules.slice();
      next[idx] = rule;
      return withState({ ...state, networkRules: next }, rule);
    }

    case 'delete_network_rule': {
      const id = requireId(p);
      const exists = networkRules.some((r) => r.id === id);
      return withState({ ...state, networkRules: networkRules.filter((r) => r.id !== id) }, { deleted: exists });
    }

    case 'get_collection_data': {
      const rule = findCollection(state, p);
      const stored = collections[rule.id];
      return { result: { items: stored ?? parseSeedItems(rule.collection), live: stored !== undefined } };
    }

    case 'set_collection_data': {
      const rule = findCollection(state, p);
      const items = p['items'];
      if (!Array.isArray(items) || !items.every(isRec)) throw invalid('items must be an array of objects');
      return withState(state, { count: items.length }, { ...collections, [rule.id]: items as Item[] });
    }

    case 'reset_collection_data': {
      const rule = findCollection(state, p);
      const next = { ...collections };
      delete next[rule.id];
      return withState(state, { reset: true }, next);
    }

    case 'get_settings':
      return { result: state.settings ?? {} };

    case 'update_settings': {
      const patch = normalizeSettings(p['patch'] ?? p);
      return withState({ ...state, settings: { ...(state.settings ?? {}), ...patch } }, { ...(state.settings ?? {}), ...patch });
    }

    case 'export_state':
      return { result: { state, collections } };

    case 'import_state': {
      const src = isRec(p['state']) ? p['state'] : p;
      const next = normalizeState(src);
      const coll = isRec(p['collections']) ? (p['collections'] as CollectionsMap) : {};
      return withState(next, {
        imported: {
          rules: next.rules.length,
          scenarios: next.scenarios?.length ?? 0,
          networkRules: next.networkRules?.length ?? 0,
          collections: Object.keys(coll).length,
        },
      }, coll);
    }

    default:
      throw invalid(`unknown command ${name}`);
  }
}

function effectivelyOn(rule: { enabled: boolean; scenarioId?: string }, scenarios: Scenario[]): boolean {
  if (!rule.enabled) return false;
  if (!rule.scenarioId) return true;
  const s = scenarios.find((x) => x.id === rule.scenarioId);
  return s ? s.enabled : true;
}

function stripScenario<T extends { scenarioId?: string }>(r: T): T {
  const { scenarioId: _dropped, ...rest } = r;
  return rest as T;
}

function findCollection(state: IntervenceState, p: Rec) {
  const id = typeof p['ruleId'] === 'string' ? p['ruleId'] : requireId(p);
  const rule = state.rules.find((r) => r.id === id);
  if (!rule || rule.kind !== 'collection') throw new CommandError('NOT_FOUND', `no collection rule with id ${id}`);
  return rule;
}
