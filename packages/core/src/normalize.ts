import { newNetworkRuleId, newRuleId, newScenarioId } from './ids.js';
import { normalizeMethod } from './match.js';
import type {
  CollectionConfig,
  CollectionRule,
  FixedRule,
  HeaderOp,
  IntervenceState,
  JsonPatch,
  ModifyRule,
  NetworkAction,
  NetworkRule,
  Rule,
  Scenario,
  SequenceRule,
  SequenceStep,
  Settings,
  WebSocketRule,
} from './types.js';
import { DEFAULT_SETTINGS } from './types.js';

export class CommandError extends Error {
  constructor(
    public code: 'INVALID_PARAMS' | 'NOT_FOUND' | 'INTERNAL',
    message: string,
  ) {
    super(message);
    this.name = 'CommandError';
  }
}

export const invalid = (msg: string): CommandError => new CommandError('INVALID_PARAMS', msg);

type Rec = Record<string, unknown>;
const isRec = (v: unknown): v is Rec => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown, d = ''): string => (typeof v === 'string' ? v : d);
const optStr = (v: unknown): string | undefined => (typeof v === 'string' && v !== '' ? v : undefined);
const num = (v: unknown, d: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const bool = (v: unknown, d: boolean): boolean => (typeof v === 'boolean' ? v : d);

function strMap(v: unknown): Record<string, string> {
  if (!isRec(v)) return {};
  const out: Record<string, string> = {};
  for (const [k, x] of Object.entries(v)) if (typeof x === 'string') out[k] = x;
  return out;
}

function assertStatus(status: number, where: string): void {
  if (!Number.isInteger(status) || status < 100 || status > 599) throw invalid(`${where}: status must be an integer between 100 and 599`);
}

function assertPattern(rule: { urlPattern: string; isRegex: boolean }, where: string): void {
  if (rule.urlPattern.trim() === '') throw invalid(`${where}: urlPattern is required`);
  if (rule.isRegex) {
    try {
      new RegExp(rule.urlPattern);
    } catch {
      throw invalid(`${where}: urlPattern is not a valid regular expression`);
    }
  }
}

/** Turn an untyped record into a complete Rule. Throws CommandError on invalid input. */
export function normalizeRule(input: unknown, uid: () => string = newRuleId): Rule {
  if (!isRec(input)) throw invalid('rule must be an object');
  const kind = input['kind'];
  const base = {
    id: optStr(input['id']) ?? uid(),
    name: str(input['name']),
    enabled: input['enabled'] !== false,
    method: normalizeMethod(input['method']),
    urlPattern: str(input['urlPattern']),
    isRegex: input['isRegex'] === true,
    delayMs: Math.max(0, num(input['delayMs'], 0)),
  };
  const opt = {
    ...(optStr(input['scenarioId']) ? { scenarioId: optStr(input['scenarioId']) as string } : {}),
    ...(optStr(input['bodyIncludes']) ? { bodyIncludes: optStr(input['bodyIncludes']) as string } : {}),
    ...(optStr(input['graphqlOperation']) ? { graphqlOperation: optStr(input['graphqlOperation']) as string } : {}),
    ...(optStr(input['description']) ? { description: optStr(input['description']) as string } : {}),
  };

  switch (kind) {
    case undefined:
    case 'fixed': {
      assertPattern(base, 'fixed rule');
      const status = num(input['status'], 200);
      assertStatus(status, 'fixed rule');
      const rule: FixedRule = { ...base, ...opt, status, headers: strMap(input['headers']), body: str(input['body']) };
      if (rule.name === '') rule.name = `${rule.method} ${rule.urlPattern}`;
      return rule;
    }
    case 'modify': {
      assertPattern(base, 'modify rule');
      const patches = normalizePatches(input['patches']);
      const rule: ModifyRule = { ...base, ...opt, kind: 'modify', patches };
      if (input['status'] !== undefined) {
        const status = num(input['status'], NaN);
        assertStatus(status, 'modify rule');
        rule.status = status;
      }
      if (isRec(input['headers'])) {
        const h: Record<string, string | null> = {};
        for (const [k, v] of Object.entries(input['headers'])) if (typeof v === 'string' || v === null) h[k] = v;
        rule.headers = h;
      }
      if (typeof input['body'] === 'string') rule.body = input['body'];
      if (rule.name === '') rule.name = `Modify ${rule.method} ${rule.urlPattern}`;
      return rule;
    }
    case 'sequence': {
      assertPattern(base, 'sequence rule');
      const seq = input['sequence'];
      if (!isRec(seq) || !Array.isArray(seq['steps'])) throw invalid('sequence rule: sequence.steps must be an array');
      const steps: SequenceStep[] = seq['steps'].map((s: unknown, i: number) => {
        if (!isRec(s)) throw invalid(`sequence rule: step ${i} must be an object`);
        const status = num(s['status'], 200);
        assertStatus(status, `sequence rule step ${i}`);
        const step: SequenceStep = { status, body: str(s['body']) };
        if (typeof s['delayMs'] === 'number') step.delayMs = Math.max(0, s['delayMs']);
        if (isRec(s['headers'])) step.headers = strMap(s['headers']);
        return step;
      });
      if (steps.length === 0) throw invalid('sequence rule: at least one step is required');
      const rule: SequenceRule = { ...base, ...opt, kind: 'sequence', sequence: { steps, loopLast: bool(seq['loopLast'], true) } };
      if (rule.name === '') rule.name = `Sequence ${rule.urlPattern}`;
      return rule;
    }
    case 'collection': {
      const c = input['collection'];
      if (!isRec(c)) throw invalid('collection rule: collection config is required');
      if (c['mode'] !== 'rest' && c['mode'] !== 'graphql') throw invalid('collection rule: collection.mode must be rest or graphql');
      const cfg: CollectionConfig = { mode: c['mode'], seedItems: typeof c['seedItems'] === 'string' ? c['seedItems'] : JSON.stringify(Array.isArray(c['seedItems']) ? c['seedItems'] : []) };
      try {
        if (!Array.isArray(JSON.parse(cfg.seedItems))) throw new Error();
      } catch {
        throw invalid('collection rule: seedItems must be a JSON array');
      }
      if (cfg.mode === 'rest') {
        const basePath = str(c['basePath']);
        if (!basePath.startsWith('/')) throw invalid('collection rule: basePath must start with /');
        cfg.basePath = basePath;
        if (c['envelope'] === 'array' || c['envelope'] === 'data' || c['envelope'] === 'items') cfg.envelope = c['envelope'];
      } else {
        if (optStr(c['endpoint'])) cfg.endpoint = c['endpoint'] as string;
        if (isRec(c['ops'])) {
          const ops: CollectionConfig['ops'] = {};
          for (const [k, v] of Object.entries(c['ops'])) {
            if ((k === 'list' || k === 'get' || k === 'create' || k === 'update' || k === 'delete') && isRec(v) && typeof v['name'] === 'string') {
              ops[k] = { name: v['name'], field: str(v['field'], k) };
            }
          }
          cfg.ops = ops;
        }
        if (!cfg.ops || Object.keys(cfg.ops).length === 0) throw invalid('collection rule: graphql mode needs at least one operation in collection.ops');
      }
      if (optStr(c['idField'])) cfg.idField = c['idField'] as string;
      if (typeof c['idPrefix'] === 'string') cfg.idPrefix = c['idPrefix'];
      const rule: CollectionRule = {
        ...base,
        kind: 'collection',
        collection: cfg,
        urlPattern: cfg.mode === 'rest' ? (cfg.basePath as string) : (cfg.endpoint ?? '/graphql'),
        method: 'ANY',
        ...(opt.scenarioId ? { scenarioId: opt.scenarioId } : {}),
        ...(opt.description ? { description: opt.description } : {}),
      };
      if (rule.name === '') rule.name = `Collection ${cfg.basePath ?? cfg.endpoint ?? ''}`.trim();
      return rule;
    }
    case 'websocket': {
      assertPattern(base, 'websocket rule');
      const w = isRec(input['websocket']) ? input['websocket'] : {};
      const onConnect = Array.isArray(w['onConnect']) ? w['onConnect'].filter((x): x is string => typeof x === 'string') : [];
      const replies = Array.isArray(w['replies'])
        ? w['replies'].flatMap((r: unknown) => {
            if (!isRec(r) || typeof r['match'] !== 'string') return [];
            const send = Array.isArray(r['send']) ? r['send'].filter((x): x is string => typeof x === 'string') : [];
            const reply: WebSocketRule['websocket']['replies'][number] = { match: r['match'], send };
            if (r['isRegex'] === true) reply.isRegex = true;
            if (typeof r['delayMs'] === 'number') reply.delayMs = Math.max(0, r['delayMs']);
            return [reply];
          })
        : [];
      const rule: WebSocketRule = { ...base, ...opt, kind: 'websocket', websocket: { onConnect, replies } };
      if (typeof w['rejectWithCode'] === 'number') rule.websocket.rejectWithCode = w['rejectWithCode'];
      if (rule.name === '') rule.name = `WebSocket ${rule.urlPattern}`;
      return rule;
    }
    default:
      throw invalid(`unknown rule kind ${String(kind)}`);
  }
}

export function normalizePatches(input: unknown): JsonPatch[] {
  if (input === undefined) return [];
  if (!Array.isArray(input)) throw invalid('patches must be an array');
  return input.map((p: unknown, i: number): JsonPatch => {
    if (!isRec(p) || typeof p['path'] !== 'string') throw invalid(`patch ${i}: path is required`);
    const path = p['path'];
    switch (p['op']) {
      case 'set':
        return { op: 'set', path, value: p['value'] };
      case 'remove':
        return { op: 'remove', path };
      case 'merge':
        if (!isRec(p['value'])) throw invalid(`patch ${i}: merge value must be an object`);
        return { op: 'merge', path, value: p['value'] };
      case 'append':
        return { op: 'append', path, value: p['value'] };
      default:
        throw invalid(`patch ${i}: op must be set, remove, merge or append`);
    }
  });
}

export function normalizeScenario(input: unknown, existing?: Scenario, uid: () => string = newScenarioId): Scenario {
  if (!isRec(input)) throw invalid('scenario must be an object');
  const name = str(input['name'], existing?.name ?? '').trim();
  if (name === '') throw invalid('scenario: name is required');
  const scn: Scenario = {
    id: optStr(input['id']) ?? existing?.id ?? uid(),
    name,
    enabled: typeof input['enabled'] === 'boolean' ? input['enabled'] : (existing?.enabled ?? true),
  };
  const d = optStr(input['description']) ?? existing?.description;
  if (d) scn.description = d;
  return scn;
}

/* ------------------------------------------------------------------ network rules */

const TOKEN = /^[!#$%&'*+\-.^_`|~0-9A-Za-z]+$/;
const FIELD_VALUE = /^[\t\x20-\x7e\x80-\xff]*$/;

export function normalizeHeaderOps(input: unknown, where: string): HeaderOp[] {
  if (input === undefined) return [];
  if (!Array.isArray(input)) throw invalid(`${where} must be an array`);
  return input.map((o: unknown, i: number): HeaderOp => {
    if (!isRec(o)) throw invalid(`${where}[${i}] must be an object`);
    const name = str(o['name']).trim();
    if (name === '') throw invalid(`${where}[${i}]: every header op needs a header name`);
    if (!TOKEN.test(name)) throw invalid(`${where}[${i}]: "${name}" is not a valid header name`);
    const op = o['op'];
    if (op !== 'set' && op !== 'append' && op !== 'remove') throw invalid(`${where}[${i}]: op must be set, append or remove`);
    if (op === 'remove') return { name, op };
    const value = o['value'];
    if (typeof value !== 'string' || value === '') throw invalid(`${where}[${i}]: ${op} ${name} needs a value`);
    if (!FIELD_VALUE.test(value)) throw invalid(`${where}[${i}]: header value contains characters that are not allowed`);
    return { name, op, value };
  });
}

export function normalizeNetworkRule(input: unknown, uid: () => string = newNetworkRuleId): NetworkRule {
  if (!isRec(input)) throw invalid('network rule must be an object');
  const rule: NetworkRule = {
    id: optStr(input['id']) ?? uid(),
    name: str(input['name']),
    enabled: input['enabled'] !== false,
    method: normalizeMethod(input['method']),
    urlPattern: str(input['urlPattern']),
    isRegex: input['isRegex'] === true,
    action: normalizeNetworkAction(input['action'] ?? input),
  };
  assertPattern(rule, 'network rule');
  if (optStr(input['scenarioId'])) rule.scenarioId = input['scenarioId'] as string;
  if (rule.name === '') rule.name = defaultNetworkRuleName(rule);
  return rule;
}

function normalizeNetworkAction(a: unknown): NetworkAction {
  if (!isRec(a)) throw invalid('network rule: action is required');
  const type = a['type'] ?? (a['requestHeaders'] !== undefined || a['responseHeaders'] !== undefined ? 'headers' : undefined);
  switch (type) {
    case 'headers': {
      const requestHeaders = normalizeHeaderOps(a['requestHeaders'], 'requestHeaders');
      const responseHeaders = normalizeHeaderOps(a['responseHeaders'], 'responseHeaders');
      if (requestHeaders.length + responseHeaders.length === 0) throw invalid('network rule: a headers action needs at least one request or response header op');
      return { type: 'headers', requestHeaders, responseHeaders };
    }
    case 'redirect': {
      const url = optStr(a['url']);
      const sub = optStr(a['regexSubstitution']);
      if (!url && !sub) throw invalid('network rule: a redirect action needs url or regexSubstitution');
      if (url) {
        try {
          new URL(url);
        } catch {
          throw invalid('network rule: redirect url must be an absolute URL');
        }
      }
      return { type: 'redirect', ...(url ? { url } : {}), ...(sub ? { regexSubstitution: sub } : {}) };
    }
    case 'block':
      return { type: 'block' };
    default:
      throw invalid('network rule: action.type must be headers, redirect or block');
  }
}

export function defaultNetworkRuleName(rule: NetworkRule): string {
  const a = rule.action;
  if (a.type === 'block') return `Block ${rule.urlPattern}`;
  if (a.type === 'redirect') return `Redirect ${rule.urlPattern}`;
  const names = [...a.requestHeaders, ...a.responseHeaders].map((o) => o.name);
  const shown = names.slice(0, 2).join(', ') + (names.length > 2 ? ', …' : '');
  return `${shown} @ ${rule.urlPattern}`;
}

/* ------------------------------------------------------------------ settings / state */

export function normalizeSettings(input: unknown): Settings {
  if (!isRec(input)) return {};
  const out: Settings = {};
  if (typeof input['logBodies'] === 'boolean') out.logBodies = input['logBodies'];
  if (typeof input['maxBodyBytes'] === 'number' && input['maxBodyBytes'] > 0) out.maxBodyBytes = Math.floor(input['maxBodyBytes']);
  if (typeof input['maxLogEntries'] === 'number' && input['maxLogEntries'] > 0) out.maxLogEntries = Math.floor(input['maxLogEntries']);
  if (Array.isArray(input['pausedHosts'])) out.pausedHosts = input['pausedHosts'].filter((h): h is string => typeof h === 'string' && h !== '');
  return out;
}

export function effectiveSettings(state: IntervenceState): Required<Settings> {
  return { ...DEFAULT_SETTINGS, ...(state.settings ?? {}) };
}

/** Normalise a whole state (import). Keys absent in the source stay absent (forward-only round-trip). */
export function normalizeState(input: unknown): IntervenceState {
  if (!isRec(input) || !Array.isArray(input['rules'])) throw invalid('state.rules must be an array');
  const state: IntervenceState = {
    enabled: input['enabled'] !== false,
    rules: input['rules'].map((r) => normalizeRule(r)),
  };
  if (Array.isArray(input['scenarios'])) {
    state.scenarios = input['scenarios'].flatMap((s: unknown) => (isRec(s) && typeof s['id'] === 'string' && typeof s['name'] === 'string' ? [normalizeScenario(s)] : []));
  }
  if (Array.isArray(input['networkRules'])) state.networkRules = input['networkRules'].map((r) => normalizeNetworkRule(r));
  if (isRec(input['settings'])) state.settings = normalizeSettings(input['settings']);
  return state;
}
