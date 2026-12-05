import { afterEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { NextRequest } from 'next/server';
import {
  createRateLimiter,
  getClientIp,
  MAX_AUTH_BODY_BYTES,
  MAX_PLEDGE_BODY_BYTES,
  readJsonWithLimit,
  resetAllRateLimiters,
} from '@/lib/rate-limit';
import { createPledgeSchema, MAX_TOTAL_SIGNATURE_CHARS } from '@/lib/types';
import { POST as authPost } from '@/app/api/dashboard/auth/route';
import { POST as pledgePost } from '@/app/api/sessions/[sessionId]/pledges/route';

const ENV_KEYS = [
  'WALLWISHES_DASHBOARD_PASSWORD',
  'WALLWISHES_SUPER_ADMIN_PASSWORD',
  'WALLWISHES_AUTH_RATE_LIMIT_MAX',
  'WALLWISHES_AUTH_RATE_LIMIT_WINDOW_SECONDS',
  'WALLWISHES_PLEDGE_RATE_LIMIT_MAX',
  'WALLWISHES_PLEDGE_RATE_LIMIT_WINDOW_SECONDS',
] as const;

const originalEnv = Object.fromEntries(ENV_KEYS.map((k) => [k, process.env[k]]));

afterEach(() => {
  resetAllRateLimiters();
  for (const key of ENV_KEYS) {
    if (originalEnv[key] === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = originalEnv[key];
    }
  }
});

describe('Rate limiter unit behavior', () => {
  it('allows up to limit, blocks excess with Retry-After, and resets after sliding window', () => {
    let now = 1_000_000;
    const limiter = createRateLimiter({ now: () => now });

    const r1 = limiter.consume('ip-a', 2, 10_000);
    assert.equal(r1.allowed, true);
    assert.equal(r1.remaining, 1);

    now += 2_000;
    const r2 = limiter.consume('ip-a', 2, 10_000);
    assert.equal(r2.allowed, true);
    assert.equal(r2.remaining, 0);

    const r3 = limiter.consume('ip-a', 2, 10_000);
    assert.equal(r3.allowed, false);
    assert.equal(r3.remaining, 0);
    assert.ok(r3.retryAfterSeconds >= 8);

    // Distinct key is unaffected
    const other = limiter.consume('ip-b', 2, 10_000);
    assert.equal(other.allowed, true);
    assert.equal(other.remaining, 1);

    // Advance past first timestamp expiry
    now += 8_001;
    const r4 = limiter.consume('ip-a', 2, 10_000);
    assert.equal(r4.allowed, true);
  });

  it('check does not consume until record is called, and reset clears entries', () => {
    let now = 10_000;
    const limiter = createRateLimiter({ now: () => now });

    assert.equal(limiter.check('ip-x', 2, 60_000).allowed, true);
    assert.equal(limiter.check('ip-x', 2, 60_000).allowed, true);
    assert.equal(limiter.check('ip-x', 2, 60_000).remaining, 2);

    limiter.record('ip-x', 60_000);
    limiter.record('ip-x', 60_000);
    const blocked = limiter.check('ip-x', 2, 60_000);
    assert.equal(blocked.allowed, false);
    assert.ok(blocked.retryAfterSeconds >= 1);

    limiter.reset('ip-x');
    assert.equal(limiter.check('ip-x', 2, 60_000).allowed, true);
  });

  it('disables limiting when limit <= 0 and bounds maxEntries', () => {
    let now = 1_000;
    const limiter = createRateLimiter({ now: () => now, maxEntries: 2 });

    assert.equal(limiter.consume('ip-1', 0, 10_000).allowed, true);
    assert.equal(limiter.consume('ip-1', 0, 10_000).allowed, true);

    limiter.consume('k1', 5, 10_000);
    now += 10;
    limiter.consume('k2', 5, 10_000);
    now += 10;
    limiter.consume('k3', 5, 10_000);

    // Oldest entry k1 was evicted so k1 has full quota again
    const k1Retry = limiter.check('k1', 5, 10_000);
    assert.equal(k1Retry.remaining, 5);
  });
});

describe('getClientIp and readJsonWithLimit', () => {
  it('extracts IP from x-real-ip, x-forwarded-for, or falls back to unknown', () => {
    const reqReal = new Request('http://localhost/test', {
      headers: { 'x-real-ip': ' 203.0.113.5 ', 'x-forwarded-for': '198.51.100.1, 10.0.0.1' },
    });
    assert.equal(getClientIp(reqReal), '203.0.113.5');

    const reqForwarded = new Request('http://localhost/test', {
      headers: { 'x-forwarded-for': ' 198.51.100.9 , 10.0.0.2 ' },
    });
    assert.equal(getClientIp(reqForwarded), '198.51.100.9');

    const reqNone = new Request('http://localhost/test');
    assert.equal(getClientIp(reqNone), 'unknown');
  });

  it('parses valid JSON, rejects oversized Content-Length, oversized streams, and malformed JSON', async () => {
    const valid = await readJsonWithLimit(
      new Request('http://localhost/test', {
        method: 'POST',
        body: JSON.stringify({ ok: true }),
      }),
      1024
    );
    assert.deepEqual(valid, { ok: true, data: { ok: true } });

    const byHeader = await readJsonWithLimit(
      new Request('http://localhost/test', {
        method: 'POST',
        headers: { 'content-length': '2048' },
        body: JSON.stringify({ small: true }),
      }),
      1024
    );
    assert.equal(byHeader.ok, false);
    if (!byHeader.ok) assert.equal(byHeader.status, 413);

    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new TextEncoder().encode('{"data":"' + 'a'.repeat(300) + '"}'));
        controller.close();
      },
    });
    const byStream = await readJsonWithLimit(
      new Request('http://localhost/test', {
        method: 'POST',
        body: stream,
        duplex: 'half',
      } as RequestInit & { duplex: 'half' }),
      128
    );
    assert.equal(byStream.ok, false);
    if (!byStream.ok) assert.equal(byStream.status, 413);

    const badJson = await readJsonWithLimit(
      new Request('http://localhost/test', {
        method: 'POST',
        body: '{not valid json',
      }),
      1024
    );
    assert.equal(badJson.ok, false);
    if (!badJson.ok) assert.equal(badJson.status, 400);
  });
});

describe('Signature payload size cap and route enforcement', () => {
  it('enforces MAX_TOTAL_SIGNATURE_CHARS on createPledgeSchema', () => {
    assert.equal(MAX_TOTAL_SIGNATURE_CHARS, 750_000);

    const okResult = createPledgeSchema.safeParse({
      name: 'Alice',
      paths: Array.from({ length: 10 }, () => 'M 0 0 ' + 'L 1 1 '.repeat(500)),
    });
    assert.equal(okResult.success, true);

    const hugePaths = Array.from({ length: 10 }, () => 'M 0 0 ' + 'x'.repeat(79_990));
    const tooLarge = createPledgeSchema.safeParse({
      name: 'Alice',
      paths: hugePaths,
    });
    assert.equal(tooLarge.success, false);
  });

  it('rate-limits failed auth attempts and resets on successful login', async () => {
    process.env.WALLWISHES_DASHBOARD_PASSWORD = 'correct-password';
    process.env.WALLWISHES_AUTH_RATE_LIMIT_MAX = '3';
    process.env.WALLWISHES_AUTH_RATE_LIMIT_WINDOW_SECONDS = '60';

    const makeAuthReq = (body: unknown, ip: string) =>
      new NextRequest('http://localhost/api/dashboard/auth', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-real-ip': ip,
        },
        body: JSON.stringify(body),
      });

    for (let i = 0; i < 3; i++) {
      const res = await authPost(makeAuthReq({ password: 'wrong' }, '10.0.0.1'));
      assert.equal(res.status, 401);
    }

    const blocked = await authPost(makeAuthReq({ password: 'correct-password' }, '10.0.0.1'));
    assert.equal(blocked.status, 429);
    assert.ok(blocked.headers.get('Retry-After'));
    const blockedJson = (await blocked.json()) as { error?: string };
    assert.ok(blockedJson.error);

    // Oversized body guard
    const tooBig = await authPost(
      makeAuthReq({ password: 'a'.repeat(MAX_AUTH_BODY_BYTES + 100) }, '10.0.0.3')
    );
    assert.equal(tooBig.status, 413);

    // Successful login resets failure counter for ip 10.0.0.2
    assert.equal((await authPost(makeAuthReq({ password: 'wrong' }, '10.0.0.2'))).status, 401);
    assert.equal((await authPost(makeAuthReq({ password: 'wrong' }, '10.0.0.2'))).status, 401);
    const okRes = await authPost(makeAuthReq({ password: 'correct-password' }, '10.0.0.2'));
    assert.equal(okRes.status, 200);
    assert.ok(okRes.headers.get('set-cookie'));

    // Counter was reset so 3 more failures are tolerated before 429
    for (let i = 0; i < 3; i++) {
      assert.equal((await authPost(makeAuthReq({ password: 'wrong' }, '10.0.0.2'))).status, 401);
    }
    assert.equal((await authPost(makeAuthReq({ password: 'wrong' }, '10.0.0.2'))).status, 429);
  });

  it('enforces pledge rate limiting and body size cap before touching Postgres', async () => {
    process.env.WALLWISHES_PLEDGE_RATE_LIMIT_MAX = '2';
    process.env.WALLWISHES_PLEDGE_RATE_LIMIT_WINDOW_SECONDS = '60';

    const hugePayload = JSON.stringify({
      name: 'Tester',
      paths: ['M 0 0 ' + 'L 1 1 '.repeat(Math.ceil(MAX_PLEDGE_BODY_BYTES / 5))],
    });

    const makePledgeReq = (body: string, ip: string) =>
      new Request('http://localhost/api/sessions/test1234/pledges', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-real-ip': ip,
        },
        body,
      });

    const ctx = { params: Promise.resolve({ sessionId: 'test1234' }) };

    const first = await pledgePost(makePledgeReq(hugePayload, '192.0.2.10'), ctx);
    assert.equal(first.status, 413);

    const second = await pledgePost(makePledgeReq(hugePayload, '192.0.2.10'), ctx);
    assert.equal(second.status, 413);

    const third = await pledgePost(makePledgeReq(JSON.stringify({ name: 'ok', paths: ['M 0 0'] }), '192.0.2.10'), ctx);
    assert.equal(third.status, 429);
    assert.ok(third.headers.get('Retry-After'));
    const json = (await third.json()) as { error?: string };
    assert.ok(json.error);
  });
});
