import { effectiveSettings, type RequestInfo } from '@intervene/core';
import {
  absoluteUrl,
  applyEffects,
  applyModify,
  bodyToText,
  decide,
  finishLog,
  headersToRecord,
  isEventStream,
  isTextLike,
  mockHeaders,
  nativeFetch,
  sleep,
  startLog,
  wantRequestBody,
} from './common.js';
import { engineContext, getState } from './state.js';

interface Described {
  info: RequestInfo;
  /** Reads the body without consuming the caller's request. Resolves undefined when not possible. */
  readBody: () => Promise<string | undefined>;
}

function describe(input: RequestInfo | URL | string | Request, init?: RequestInit): Described {
  if (input instanceof Request) {
    const info: RequestInfo = {
      method: (init?.method ?? input.method).toUpperCase(),
      url: input.url,
      headers: headersToRecord(init?.headers ? new Headers(init.headers) : input.headers),
    };
    const readBody = async () => {
      if (!wantRequestBody(info.method)) return undefined;
      if (init?.body !== undefined && init.body !== null) return init.body instanceof ReadableStream ? '[stream]' : bodyToText(init.body);
      if (input.bodyUsed) return undefined;
      try {
        return await input.clone().text();
      } catch {
        return undefined;
      }
    };
    return { info, readBody };
  }
  const url = absoluteUrl(input instanceof URL ? input.href : String(input));
  const info: RequestInfo = {
    method: (init?.method ?? 'GET').toUpperCase(),
    url,
    headers: headersToRecord(init?.headers ? new Headers(init.headers) : undefined),
  };
  const readBody = async () => {
    if (!wantRequestBody(info.method)) return undefined;
    const b = init?.body;
    if (b === undefined || b === null) return undefined;
    if (b instanceof ReadableStream) return '[stream]';
    if (typeof Blob !== 'undefined' && b instanceof Blob && isTextLike(b.type, '')) {
      try {
        return await b.text();
      } catch {
        return '[blob]';
      }
    }
    return bodyToText(b);
  };
  return { info, readBody };
}

async function readResponseText(res: Response, maxBytes: number): Promise<{ text: string | null; truncated: boolean }> {
  const ct = res.headers.get('content-type') ?? undefined;
  if (res.body === null) return { text: null, truncated: false };
  if (isEventStream(ct)) return { text: '[event-stream]', truncated: false };
  if (!isTextLike(ct, res.url)) return { text: `[binary ${ct ?? 'unknown'}]`, truncated: false };
  const len = Number(res.headers.get('content-length') ?? '0');
  if (len > maxBytes * 8) return { text: `[${len} bytes, not captured]`, truncated: true };
  try {
    const text = await res.clone().text();
    return { text, truncated: false };
  } catch {
    return { text: null, truncated: false };
  }
}

export function installFetch(): void {
  const patched: typeof fetch = async function intervenedFetch(input, init) {
    const { info, readBody } = describe(input as Request | string | URL, init);
    const settings = effectiveSettings(getState());
    const body = await readBody();
    if (body !== undefined) info.bodyText = body;
    const draft = startLog('fetch', info);
    const { hit, networkRuleIds } = await decide(info);

    if (hit?.mode === 'mock') {
      applyEffects(hit);
      await sleep(hit.delayMs);
      const headers = mockHeaders(info, hit.headers);
      finishLog(draft, { status: hit.status, responseHeaders: headers, responseBody: hit.body, hit, networkRuleIds });
      return new Response(hit.body, { status: hit.status, statusText: statusTextFor(hit.status), headers });
    }

    let res: Response;
    try {
      res = await nativeFetch(input as RequestInfo extends never ? never : Request | string | URL, init);
    } catch (err) {
      finishLog(draft, { error: err instanceof Error ? err.message : String(err), networkRuleIds });
      throw err;
    }

    if (hit?.mode === 'modify') {
      const ct = res.headers.get('content-type') ?? undefined;
      if (!isEventStream(ct)) {
        const realText = await res.clone().text();
        const realHeaders = headersToRecord(res.headers);
        const modified = applyModify(hit.rule, info, { status: res.status, statusText: res.statusText, headers: realHeaders, bodyText: realText }, engineContext);
        await sleep(hit.delayMs);
        const headers = mockHeaders(info, modified.headers);
        finishLog(draft, { status: modified.status, responseHeaders: headers, responseBody: modified.body, hit, networkRuleIds });
        return new Response(modified.body === '' ? null : modified.body, { status: modified.status, statusText: statusTextFor(modified.status), headers });
      }
    }

    const ct = res.headers.get('content-type') ?? undefined;
    const source = isEventStream(ct) ? 'sse' : 'fetch';
    if (settings.logBodies) {
      void readResponseText(res, settings.maxBodyBytes).then(({ text, truncated }) => {
        finishLog(draft, { status: res.status, statusText: res.statusText, responseHeaders: headersToRecord(res.headers), responseBody: text, responseBodyTruncated: truncated, networkRuleIds, source });
      });
    } else {
      finishLog(draft, { status: res.status, statusText: res.statusText, responseHeaders: headersToRecord(res.headers), networkRuleIds, source });
    }
    return res;
  };
  Object.defineProperty(patched, 'name', { value: 'fetch' });
  window.fetch = patched;
}

const STATUS_TEXT: Record<number, string> = {
  200: 'OK',
  201: 'Created',
  202: 'Accepted',
  204: 'No Content',
  301: 'Moved Permanently',
  302: 'Found',
  304: 'Not Modified',
  400: 'Bad Request',
  401: 'Unauthorized',
  403: 'Forbidden',
  404: 'Not Found',
  409: 'Conflict',
  422: 'Unprocessable Entity',
  429: 'Too Many Requests',
  500: 'Internal Server Error',
  502: 'Bad Gateway',
  503: 'Service Unavailable',
  504: 'Gateway Timeout',
};

export function statusTextFor(status: number): string {
  return STATUS_TEXT[status] ?? '';
}
