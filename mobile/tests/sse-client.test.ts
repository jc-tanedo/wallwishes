import assert from 'node:assert/strict';
import test from 'node:test';
import { createAdminController } from '@wallwishes/live-session/admin';
import { createSessionSchema, type SSEEventPayload } from '@wallwishes/types';
import {
  createMobileSseTransport,
  parseSseFrames,
  type SseXhrLike,
} from '@/lib/sse-client';

class FakeSseXhr implements SseXhrLike {
  readyState = 0;
  status = 0;
  responseText = '';
  onreadystatechange: (() => void) | null = null;
  onprogress: (() => void) | null = null;
  onerror: (() => void) | null = null;
  onload: (() => void) | null = null;
  onabort: (() => void) | null = null;

  method = '';
  url = '';
  headers: Record<string, string> = {};
  sent = false;
  aborted = false;

  open(method: string, url: string) {
    this.method = method;
    this.url = url;
    this.readyState = 1;
  }

  setRequestHeader(name: string, value: string) {
    this.headers[name] = value;
  }

  send() {
    this.sent = true;
  }

  abort() {
    this.aborted = true;
    this.readyState = 4;
    this.onabort?.();
  }

  emitHeaders(status: number) {
    this.status = status;
    this.readyState = 2;
    this.onreadystatechange?.();
  }

  emitChunk(chunk: string) {
    this.readyState = 3;
    this.responseText += chunk;
    this.onprogress?.();
  }

  emitError() {
    this.readyState = 4;
    this.onerror?.();
  }

  emitEnd() {
    this.readyState = 4;
    this.onload?.();
  }
}

test('parseSseFrames handles partial chunks, comments, multi-line data, and event names', () => {
  const part1 = ': ping 12345\n\nevent: pledge:created\ndata: {"type":"pledge:created",';
  const r1 = parseSseFrames(part1);
  assert.equal(r1.frames.length, 0);

  const part2 = '"pledge":{"id":"p1"}}\n\ndata: line-one\ndata: line-two\n\n';
  const r2 = parseSseFrames(part2, r1.remainder);
  assert.equal(r2.remainder, '');
  assert.equal(r2.frames.length, 2);
  assert.deepEqual(r2.frames[0], {
    event: 'pledge:created',
    data: '{"type":"pledge:created","pledge":{"id":"p1"}}',
  });
  assert.deepEqual(r2.frames[1], {
    data: 'line-one\nline-two',
  });
});

test('createMobileSseTransport sends auth headers, emits events, retries with backoff, and stops on terminal events', () => {
  const xhrs: FakeSseXhr[] = [];
  const scheduled: Array<{ delayMs: number; fn: () => void; cancelled: boolean }> = [];

  const transport = createMobileSseTransport({
    baseUrl: 'https://app.jczr.dev/wallwishes',
    adminToken: 'org-secret',
    bearerToken: 'bearer-secret',
    createXhr: () => {
      const xhr = new FakeSseXhr();
      xhrs.push(xhr);
      return xhr;
    },
    initialRetryMs: 500,
    maxRetryMs: 4000,
    schedule: (delayMs, fn) => {
      const entry = { delayMs, fn, cancelled: false };
      scheduled.push(entry);
      return () => {
        entry.cancelled = true;
      };
    },
  });

  const events: SSEEventPayload[] = [];
  let opens = 0;
  let errors = 0;

  const stop = transport.subscribe('/api/sessions/gala/events?scope=admin', {
    open: () => {
      opens++;
    },
    error: () => {
      errors++;
    },
    event: (ev) => {
      events.push(ev);
    },
  });

  assert.equal(xhrs.length, 1);
  assert.equal(xhrs[0].url, 'https://app.jczr.dev/wallwishes/api/sessions/gala/events?scope=admin');
  assert.equal(xhrs[0].headers['x-admin-token'], 'org-secret');
  assert.equal(xhrs[0].headers['Authorization'], 'Bearer bearer-secret');

  xhrs[0].emitHeaders(200);
  assert.equal(opens, 1);

  xhrs[0].emitChunk(': ping 1\n\n');
  xhrs[0].emitChunk('event: connected\ndata: {"type":"connected","sessionId":"gala","timestamp":"2026-01-01T00:00:00Z"}\n\n');
  xhrs[0].emitChunk('event: pledge:created\ndata: {"type":"pledge:created","pledge":{"id":"p1"}}\n\n');
  assert.equal(events.length, 2);
  assert.equal(events[0].type, 'connected');
  assert.equal(events[1].type, 'pledge:created');

  // Disconnect triggers error + backoff retry
  xhrs[0].emitError();
  assert.equal(errors, 1);
  assert.equal(scheduled.length, 1);
  assert.equal(scheduled[0].delayMs, 500);

  scheduled[0].fn();
  assert.equal(xhrs.length, 2);

  // Second disconnect without opening increases backoff
  xhrs[1].emitError();
  assert.equal(errors, 2);
  assert.equal(scheduled.length, 2);
  assert.equal(scheduled[1].delayMs, 1000);

  scheduled[1].fn();
  assert.equal(xhrs.length, 3);
  xhrs[2].emitHeaders(200);
  assert.equal(opens, 2);

  // stream:revoked stops reconnecting permanently
  xhrs[2].emitChunk('event: stream:revoked\ndata: {"type":"stream:revoked","reason":"key-rotated"}\n\n');
  assert.equal(events[2].type, 'stream:revoked');
  assert.equal(xhrs[2].aborted, true);
  xhrs[2].emitEnd();
  assert.equal(scheduled.length, 2);

  stop();
});

test('createMobileSseTransport stops reconnecting on session:deleted and unsubscribe', () => {
  const xhrs: FakeSseXhr[] = [];
  const scheduled: Array<{ delayMs: number; fn: () => void; cancelled: boolean }> = [];

  const transport = createMobileSseTransport({
    baseUrl: 'https://app.jczr.dev/wallwishes',
    createXhr: () => {
      const xhr = new FakeSseXhr();
      xhrs.push(xhr);
      return xhr;
    },
    schedule: (delayMs, fn) => {
      const entry = { delayMs, fn, cancelled: false };
      scheduled.push(entry);
      return () => {
        entry.cancelled = true;
      };
    },
  });

  const events: SSEEventPayload[] = [];
  const stop1 = transport.subscribe('/api/sessions/a/events', {
    open: () => {},
    error: () => {},
    event: (ev) => events.push(ev),
  });
  xhrs[0].emitHeaders(200);
  xhrs[0].emitChunk('event: session:deleted\ndata: {"type":"session:deleted"}\n\n');
  assert.equal(events[0].type, 'session:deleted');
  xhrs[0].emitEnd();
  assert.equal(scheduled.length, 0);
  stop1();

  const stop2 = transport.subscribe('/api/sessions/b/events', {
    open: () => {},
    error: () => {},
    event: () => {},
  });
  xhrs[1].emitError();
  assert.equal(scheduled.length, 1);
  stop2();
  assert.equal(scheduled[0].cancelled, true);
});

test('createMobileSseTransport integrates with createAdminController and drives connectionStatus', async () => {
  const xhrs: FakeSseXhr[] = [];
  const sampleSession = {
    ...createSessionSchema.parse({ title: 'Live Admin Test' }),
    id: 'gala',
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
    archived_at: null,
    showcase_background: null,
  };

  const transport = createMobileSseTransport({
    baseUrl: 'https://app.jczr.dev/wallwishes',
    adminToken: 'org-key',
    fetchImpl: async (input) => {
      const url = String(input);
      if (url.includes('/pledges?includeHidden=1')) {
        return Response.json({ pledges: [] });
      }
      return Response.json({ session: sampleSession });
    },
    createXhr: () => {
      const xhr = new FakeSseXhr();
      xhrs.push(xhr);
      return xhr;
    },
    schedule: () => () => {},
  });

  const controller = createAdminController('gala', 'org-key', {
    transport,
    storage: { getTheme: () => null, setTheme: () => {} },
    clock: { now: () => 0, schedule: () => () => {} },
  });

  const stop = controller.start();
  assert.equal(controller.getSnapshot().connectionStatus, 'connecting');

  xhrs[0].emitHeaders(200);
  assert.equal(controller.getSnapshot().connectionStatus, 'live');
  await new Promise<void>((resolve) => setImmediate(resolve));
  assert.equal(controller.getSnapshot().data?.session.title, 'Live Admin Test');

  xhrs[0].emitError();
  assert.equal(controller.getSnapshot().connectionStatus, 'reconnecting');

  xhrs[0].emitChunk('event: stream:revoked\ndata: {"type":"stream:revoked","reason":"key-rotated"}\n\n');
  stop();
});
