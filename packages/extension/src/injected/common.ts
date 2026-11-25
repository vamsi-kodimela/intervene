import {
  applyHeaderOps,
  applyModify,
  capBody,
  dispatch,
  effectiveSettings,
  matchingNetworkRuleIds,
  newLogId,
  redactHeaders,
  redactUrl,
  responseOpsFor,
  type Hit,
  type LogEntry,
  type LogSource,
  type RequestInfo,
} from '@intervene/core';
import { PAGE_SOURCE } from '../shared/messages.js';
import { advanceSequence, applyCollectionOp, engineContext, getState, post, whenReady } from './state.js';

export const nativeFetch: typeof fetch = window.fetch.bind(window);
export const NativeXHR = window.XMLHttpRequest;
export const NativeWebSocket = window.WebSocket;

export function absoluteUrl(input: string): string {
  try {
    return new URL(input, document.baseURI).href;
  } catch {
    return input;
  }
}

export function headersToRecord(h: Headers | Record<string, string> | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!h) return out;
  if (h instanceof Headers) {
    h.forEach((v, k) => {
      out[k] = v;
    });
    return out;
  }
  for (const [k, v] of Object.entries(h)) out[k] = v;
  return out;
}

export function sleep(ms: number): Promise<void> {
  return ms > 0 ? new Promise((r) => setTimeout(r, ms)) : Promise.resolve();
}

export interface Decision {
  hit: Hit | null;
  /** Response-header ops from network rules that also apply to a mocked answer. */
  networkRuleIds: string[];
}

/** Wait for state (hold rule) and evaluate the rules for a request. */
export async function decide(req: RequestInfo): Promise<Decision> {
  await whenReady();
  const state = getState();
  const hit = dispatch(state, req, engineContext);
  return { hit, networkRuleIds: matchingNetworkRuleIds(state, req.method, req.url) };
}

export function applyEffects(hit: Hit): void {
  for (const e of hit.effects) {
    if (e.type === 'seq-advance') advanceSequence(e.ruleId);
    else if (e.type === 'coll-op') applyCollectionOp(e.ruleId, e.op);
  }
}

/** Response headers for a mocked answer, with network header rules applied like Chrome would. */
export function mockHeaders(req: RequestInfo, headers: Record<string, string>): Record<string, string> {
  const ops = responseOpsFor(getState(), req.method, req.url);
  return ops.length ? applyHeaderOps(headers, ops) : headers;
}

export { applyModify };

/* ------------------------------------------------------------------ logging */

const BINARY_TYPES = /^(image|audio|video|font)\/|octet-stream|protobuf|zip|pdf|wasm/i;

export function isTextLike(contentType: string | undefined, url: string): boolean {
  if (contentType) return !BINARY_TYPES.test(contentType);
  return !/\.(png|jpe?g|gif|webp|svg|ico|woff2?|ttf|mp[34]|webm|pdf|wasm|zip)(\?|$)/i.test(url);
}

export function isEventStream(contentType: string | undefined): boolean {
  return /text\/event-stream/i.test(contentType ?? '');
}

export interface LogDraft {
  id: string;
  ts: number;
  source: LogSource;
  req: RequestInfo;
}

export function startLog(source: LogSource, req: RequestInfo): LogDraft {
  return { id: newLogId(), ts: Date.now(), source, req };
}

export interface LogOutcome {
  status?: number;
  statusText?: string;
  responseHeaders?: Record<string, string>;
  responseBody?: string | null;
  responseBodyTruncated?: boolean;
  error?: string;
  hit?: Hit | null;
  networkRuleIds?: string[];
  source?: LogSource;
}

export function finishLog(draft: LogDraft, out: LogOutcome): void {
  const state = getState();
  const settings = effectiveSettings(state);
  const entry: LogEntry = {
    id: draft.id,
    ts: draft.ts,
    source: out.source ?? draft.source,
    method: draft.req.method.toUpperCase(),
    url: redactUrl(draft.req.url),
    durationMs: Date.now() - draft.ts,
    mocked: Boolean(out.hit),
    requestHeaders: redactHeaders(draft.req.headers),
  };
  if (out.hit) {
    entry.mode = out.hit.mode;
    entry.ruleId = out.hit.ruleId;
  }
  if (out.networkRuleIds && out.networkRuleIds.length) entry.networkRuleIds = out.networkRuleIds;
  if (out.status !== undefined) entry.status = out.status;
  if (out.statusText) entry.statusText = out.statusText;
  if (out.responseHeaders) entry.responseHeaders = redactHeaders(out.responseHeaders);
  if (out.error) entry.error = out.error;
  if (settings.logBodies) {
    if (draft.req.bodyText !== undefined) {
      const c = capBody(draft.req.bodyText, settings.maxBodyBytes);
      entry.requestBody = c.text;
      if (c.truncated) entry.requestBodyTruncated = true;
    }
    if (out.responseBody !== undefined && out.responseBody !== null) {
      const c = capBody(out.responseBody, settings.maxBodyBytes);
      entry.responseBody = c.text;
      if (c.truncated || out.responseBodyTruncated) entry.responseBodyTruncated = true;
    }
  }
  post({ source: PAGE_SOURCE, t: 'log', entry });
}

/** Whether to read a request body at all for this request (rules or logging need it). */
export function wantRequestBody(method: string): boolean {
  const m = method.toUpperCase();
  return m !== 'GET' && m !== 'HEAD';
}

export function bodyToText(body: unknown): string | undefined {
  if (body === null || body === undefined) return undefined;
  if (typeof body === 'string') return body;
  if (body instanceof URLSearchParams) return body.toString();
  if (typeof FormData !== 'undefined' && body instanceof FormData) {
    const parts: string[] = [];
    body.forEach((v, k) => parts.push(`${k}=${typeof v === 'string' ? v : `[file ${v.name}]`}`));
    return parts.join('&');
  }
  if (body instanceof ArrayBuffer || ArrayBuffer.isView(body)) {
    try {
      const view = body instanceof ArrayBuffer ? new Uint8Array(body) : new Uint8Array(body.buffer, body.byteOffset, body.byteLength);
      return new TextDecoder().decode(view);
    } catch {
      return '[binary]';
    }
  }
  if (typeof Blob !== 'undefined' && body instanceof Blob) return `[blob ${body.type || 'unknown'} ${body.size}B]`;
  return undefined;
}
