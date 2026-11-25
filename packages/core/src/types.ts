/**
 * The Intervene data model. Every shape here is the normative contract shared by the page
 * (injected script), the service worker, the side panel, the MCP host and tests.
 *
 * Forward-only schema: every field added after 0.1 is optional with a documented default.
 */

export type HttpMethod = 'ANY' | 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' | 'HEAD' | 'OPTIONS';
export const HTTP_METHODS: readonly HttpMethod[] = ['ANY', 'GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'];

/** Page-level rule kinds (answered or altered inside the page). `kind` absent means 'fixed'. */
export type RuleKind = 'fixed' | 'modify' | 'sequence' | 'collection' | 'websocket';

export interface IntervenceState {
  /** Master switch. Off means nothing is mocked or modified; network rules are also suspended. */
  enabled: boolean;
  /** Priority order, index 0 = highest. */
  rules: Rule[];
  /** Named groups toggled together. Absent means []. */
  scenarios?: Scenario[];
  /** Network-layer rules (headers, redirect, block) applied via declarativeNetRequest. Absent means []. */
  networkRules?: NetworkRule[];
  /** User settings. Absent means DEFAULT_SETTINGS. */
  settings?: Settings;
}

export interface Settings {
  /** Capture request/response bodies into the log. Default true. */
  logBodies?: boolean;
  /** Per-body cap in bytes before truncation. Default 262144 (256 KB). */
  maxBodyBytes?: number;
  /** Maximum log entries kept. Default 2000. */
  maxLogEntries?: number;
  /** Hosts (exact hostname match) on which The Intervene never mocks or logs. Default []. */
  pausedHosts?: string[];
}

export const DEFAULT_SETTINGS: Required<Settings> = {
  logBodies: true,
  maxBodyBytes: 256 * 1024,
  maxLogEntries: 2000,
  pausedHosts: [],
};

export const DEFAULT_STATE: IntervenceState = { enabled: true, rules: [], scenarios: [] };

export interface Scenario {
  id: string; // 'scn_' + 8 base36
  name: string;
  enabled: boolean;
  description?: string;
}

/** Fields common to every page-level rule. */
export interface RuleBase {
  id: string; // 'rule_' + 8 base36 when generated
  name: string; // '' allowed; display defaults apply
  enabled: boolean;
  method: HttpMethod;
  /** Substring of the full URL, or a JS regex source when isRegex. Empty never matches. */
  urlPattern: string;
  isRegex: boolean;
  /** Owning scenario; absent means ungrouped. */
  scenarioId?: string;
  /** Extra matcher: request body must contain this substring. */
  bodyIncludes?: string;
  /** Extra matcher: GraphQL operationName must equal this. */
  graphqlOperation?: string;
  /** Delay before responding, in ms. Default 0. */
  delayMs: number;
  /** Optional free-text note (agents use it to explain intent). */
  description?: string;
}

export interface FixedRule extends RuleBase {
  kind?: 'fixed';
  status: number;
  /** Extra response headers (override the inferred content-type). */
  headers: Record<string, string>;
  /** Raw body, may contain {{templates}}. */
  body: string;
}

/** Pass the request through and alter the real response. */
export interface ModifyRule extends RuleBase {
  kind: 'modify';
  /** Override the real status when set. */
  status?: number;
  /** Set (string) or remove (null) response headers. */
  headers?: Record<string, string | null>;
  /** JSON patches applied to the parsed response body, in order. */
  patches: JsonPatch[];
  /** Replace the body entirely (templated). Applied before patches. */
  body?: string;
}

export type JsonPatch =
  | { op: 'set'; path: string; value: unknown } // dot path; creates intermediate objects
  | { op: 'remove'; path: string }
  | { op: 'merge'; path: string; value: Record<string, unknown> } // shallow merge into object at path
  | { op: 'append'; path: string; value: unknown }; // push onto array at path

export interface SequenceStep {
  status: number;
  body: string;
  delayMs?: number;
  headers?: Record<string, string>;
}

export interface SequenceRule extends RuleBase {
  kind: 'sequence';
  sequence: { steps: SequenceStep[]; loopLast: boolean };
}

export type CrudOp = 'list' | 'get' | 'create' | 'update' | 'delete';
export type RestEnvelope = 'array' | 'data' | 'items';

export interface CollectionConfig {
  mode: 'rest' | 'graphql';
  basePath?: string; // rest
  envelope?: RestEnvelope; // rest; absent means 'array'
  endpoint?: string; // graphql: URL substring; absent means '/graphql'
  ops?: Partial<Record<CrudOp, { name: string; field: string }>>; // graphql
  idField?: string; // absent means 'id'
  idPrefix?: string; // absent means ''
  seedItems: string; // JSON array as text
}

export interface CollectionRule extends RuleBase {
  kind: 'collection';
  collection: CollectionConfig;
}

export interface WebSocketRule extends RuleBase {
  kind: 'websocket';
  websocket: {
    /** Frames the mock server sends right after open. */
    onConnect: string[];
    /** Reply rules: when an outgoing frame contains `match`, send each of `send`. */
    replies: { match: string; isRegex?: boolean; send: string[]; delayMs?: number }[];
    /** Close immediately with this code instead of accepting. */
    rejectWithCode?: number;
  };
}

export type Rule = FixedRule | ModifyRule | SequenceRule | CollectionRule | WebSocketRule;

export type HeaderOpKind = 'set' | 'append' | 'remove';
export interface HeaderOp {
  name: string;
  op: HeaderOpKind;
  value?: string;
}

export type NetworkAction =
  | { type: 'headers'; requestHeaders: HeaderOp[]; responseHeaders: HeaderOp[] }
  | { type: 'redirect'; url?: string; regexSubstitution?: string }
  | { type: 'block' };

export interface NetworkRule {
  id: string; // 'net_' + 8 base36
  name: string;
  enabled: boolean;
  method: HttpMethod;
  urlPattern: string; // substring, or RE2-compatible regex when isRegex
  isRegex: boolean;
  action: NetworkAction;
  scenarioId?: string;
}

/** Live collection rows. Absent key means the rule's seed applies. */
export type Item = Record<string, unknown>;
export type CollectionsMap = Record<string, Item[]>;

export type CollOp =
  | { type: 'create'; item: Item }
  | { type: 'update'; id: string; patch: Item }
  | { type: 'delete'; id: string }
  | { type: 'reset' };

/** Everything a command operates on. */
export interface Snapshot {
  state: IntervenceState;
  collections: CollectionsMap;
}

/* ------------------------------------------------------------------ request log */

export type LogSource = 'fetch' | 'xhr' | 'sse' | 'ws' | 'debugger';

export interface LogEntry {
  id: string;
  ts: number; // epoch ms, request start
  tabId?: number;
  pageUrl?: string;
  source: LogSource;
  method: string;
  url: string; // redacted (see redactUrl)
  status?: number;
  statusText?: string;
  durationMs?: number;
  /** Request was answered or altered by a rule. */
  mocked: boolean;
  /** 'mock' answered without network, 'modify' altered a real response. */
  mode?: 'mock' | 'modify';
  ruleId?: string;
  networkRuleIds?: string[];
  requestHeaders?: Record<string, string>;
  requestBody?: string;
  requestBodyTruncated?: boolean;
  responseHeaders?: Record<string, string>;
  responseBody?: string;
  responseBodyTruncated?: boolean;
  /** Network error message when the request failed without a response. */
  error?: string;
  /** For 'ws': frames captured on this connection. */
  frames?: WsFrame[];
}

export interface WsFrame {
  ts: number;
  dir: 'in' | 'out';
  data: string;
  truncated?: boolean;
}

/** What list_requests returns per row: everything but the bodies. */
export type LogSummary = Omit<LogEntry, 'requestBody' | 'responseBody' | 'frames'> & {
  requestBodyBytes?: number;
  responseBodyBytes?: number;
  frameCount?: number;
};

/* ------------------------------------------------------------------ engine */

export interface RequestInfo {
  method: string;
  url: string;
  headers: Record<string, string>;
  bodyText?: string;
}

/** A rule decided to answer the request without the network. */
export interface MockHit {
  mode: 'mock';
  ruleId: string;
  status: number;
  headers: Record<string, string>;
  body: string | null;
  delayMs: number;
  effects: Effect[];
}

/** A rule decided to alter the real response. */
export interface ModifyHit {
  mode: 'modify';
  ruleId: string;
  rule: ModifyRule;
  delayMs: number;
  effects: Effect[];
}

export type Hit = MockHit | ModifyHit;

export type Effect =
  | { type: 'seq-advance'; ruleId: string }
  | { type: 'coll-op'; ruleId: string; op: CollOp };

/** Host-environment services the pure engine needs. */
export interface EngineContext {
  getItems(ruleId: string): Item[] | undefined;
  getSeqCount(ruleId: string): number;
  genId(prefix: string): string;
  now(): number;
  random(): number;
}
