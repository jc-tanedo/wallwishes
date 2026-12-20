import { DELETE as sessionDELETE } from '@/app/api/sessions/[sessionId]/route';
import { createOrganizerClient } from '@/lib/organizer-client';
import { PATCH as pledgePATCH } from '@/app/api/sessions/[sessionId]/pledges/[pledgeId]/route';
import { POST as spotlightPOST } from '@/app/api/sessions/[sessionId]/pledges/[pledgeId]/spotlight/route';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { describe, it } from 'node:test';
import {
  DASHBOARD_COOKIE,
  DASHBOARD_SESSION_SECONDS,
  DEFAULT_MOBILE_SESSION_SECONDS,
  extractBearerToken,
  getDashboardRole,
  getDashboardSession,
  getMobileDashboardSessionSeconds,
  requireDashboardSession,
  requireSuperAdmin,
  startDashboardSession,
  startDashboardSessionWithMeta,
  verifyDashboardToken,
} from '@/lib/dashboard-auth';
import { resetAllRateLimiters } from '@/lib/rate-limit';
import { createTestSessionCore, sessionCore } from '@/lib/session-core';
import { GET as authGET, POST as authPOST } from '@/app/api/dashboard/auth/route';
import {
  GET as dashboardSessionsGET,
  PATCH as dashboardSessionsPATCH,
  POST as dashboardSessionsPOST,
} from '@/app/api/dashboard/sessions/route';
import { GET as backupGET } from '@/app/api/dashboard/sessions/[sessionId]/backup/route';
import { POST as rotateTokenPOST } from '@/app/api/dashboard/sessions/[sessionId]/rotate-token/route';
import { POST as sessionsPOST } from '@/app/api/sessions/route';
import { GET as eventsGET } from '@/app/api/sessions/[sessionId]/events/route';
import { GET as healthGET } from '@/app/api/health/route';

const require = createRequire(import.meta.url);
const pkg = require('../package.json') as { version: string };

function withEnv(
  t: { after: (fn: () => void) => void },
  overrides: Record<string, string | undefined>
) {
  const previous = new Map<string, string | undefined>();
  for (const [key, value] of Object.entries(overrides)) {
    previous.set(key, process.env[key]);
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  t.after(() => {
    for (const [key, value] of previous.entries()) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
}

describe('Dashboard bearer auth & mobile TTL', () => {
  it('extracts Bearer tokens case-insensitively and rejects invalid headers', () => {
    assert.equal(extractBearerToken(null), null);
    assert.equal(extractBearerToken(undefined), null);
    assert.equal(extractBearerToken(''), null);
    assert.equal(extractBearerToken('Basic abc123'), null);
    assert.equal(extractBearerToken('Bearer   '), null);
    assert.equal(extractBearerToken('Bearer my-token-123'), 'my-token-123');
    assert.equal(extractBearerToken('  bearer   my-token-123  '), 'my-token-123');
  });

  it('resolves mobile session TTL with positive integer validation', (t) => {
    assert.equal(DEFAULT_MOBILE_SESSION_SECONDS, 7 * 24 * 60 * 60);

    withEnv(t, { WALLWISHES_MOBILE_SESSION_SECONDS: undefined });
    assert.equal(getMobileDashboardSessionSeconds(), DEFAULT_MOBILE_SESSION_SECONDS);

    process.env.WALLWISHES_MOBILE_SESSION_SECONDS = '3600';
    assert.equal(getMobileDashboardSessionSeconds(), 3600);

    for (const invalid of ['', '0', '-10', '12.5', 'abc', '9007199254740993']) {
      process.env.WALLWISHES_MOBILE_SESSION_SECONDS = invalid;
      assert.equal(getMobileDashboardSessionSeconds(), DEFAULT_MOBILE_SESSION_SECONDS);
    }
  });

  it('issues verifiable tokens that invalidate immediately on password rotation', (t) => {
    withEnv(t, {
      WALLWISHES_DASHBOARD_PASSWORD: 'org-secret',
      WALLWISHES_SUPER_ADMIN_PASSWORD: 'super-secret',
    });

    const orgMeta = startDashboardSessionWithMeta('org-secret', 3600);
    assert.ok(orgMeta);
    assert.equal(orgMeta.role, 'organizer');
    assert.equal(orgMeta.maxAge, 3600);
    assert.equal(startDashboardSession('bad'), null);

    const superMeta = startDashboardSessionWithMeta('super-secret', 7200);
    assert.ok(superMeta);
    assert.equal(superMeta.role, 'super-admin');
    assert.equal(superMeta.maxAge, 7200);

    const verified = verifyDashboardToken(superMeta.token);
    assert.ok(verified);
    assert.equal(verified.role, 'super-admin');
    assert.equal(new Date(verified.expiresAt * 1000).toISOString(), superMeta.expiresAt);

    process.env.WALLWISHES_SUPER_ADMIN_PASSWORD = 'rotated-super-secret';
    assert.equal(verifyDashboardToken(superMeta.token), null);
  });

  it('supports GET/POST /api/dashboard/auth for both web and mobile clients', async (t) => {
    resetAllRateLimiters();
    withEnv(t, {
      WALLWISHES_DASHBOARD_PASSWORD: undefined,
      WALLWISHES_SUPER_ADMIN_PASSWORD: undefined,
      WALLWISHES_MOBILE_SESSION_SECONDS: undefined,
    });

    const unconfiguredRes = await authGET(new Request('https://wall.test/api/dashboard/auth'));
    assert.equal(unconfiguredRes.status, 503);
    assert.equal(unconfiguredRes.headers.get('Cache-Control'), 'no-store');
    assert.deepEqual(await unconfiguredRes.json(), {
      authenticated: false,
      configured: false,
      error: 'Dashboard access has not been configured.',
    });

    process.env.WALLWISHES_DASHBOARD_PASSWORD = 'org-secret';
    process.env.WALLWISHES_SUPER_ADMIN_PASSWORD = 'super-secret';

    const unauthRes = await authGET(new Request('https://wall.test/api/dashboard/auth'));
    assert.equal(unauthRes.status, 401);
    assert.deepEqual(await unauthRes.json(), {
      authenticated: false,
      configured: true,
      error: 'Sign in to the dashboard first',
    });

    // Web login omits token in JSON and uses 12h cookie
    const webLoginRes = await authPOST(new Request('https://wall.test/api/dashboard/auth', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-real-ip': '198.51.100.10' },
      body: JSON.stringify({ password: 'org-secret', client: 'web' }),
    }) as never);
    assert.equal(webLoginRes.status, 200);
    const webJson = await webLoginRes.json() as Record<string, unknown>;
    assert.equal(webJson.ok, true);
    assert.equal(webJson.role, 'organizer');
    assert.equal('token' in webJson, false);
    assert.ok(typeof webJson.expiresAt === 'string');
    const webCookie = webLoginRes.headers.get('set-cookie') ?? '';
    assert.match(webCookie, new RegExp(`${DASHBOARD_COOKIE}=`));
    assert.match(webCookie, new RegExp(`Max-Age=${DASHBOARD_SESSION_SECONDS}`));

    // Mobile login returns token + 7d TTL
    const mobileLoginRes = await authPOST(new Request('https://wall.test/api/dashboard/auth', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-real-ip': '198.51.100.11' },
      body: JSON.stringify({ password: 'super-secret', client: 'mobile' }),
    }) as never);
    assert.equal(mobileLoginRes.status, 200);
    const mobileJson = await mobileLoginRes.json() as {
      ok: boolean;
      role: string;
      token?: string;
      expiresAt: string;
    };
    assert.equal(mobileJson.ok, true);
    assert.equal(mobileJson.role, 'super-admin');
    assert.ok(mobileJson.token);
    const mobileCookie = mobileLoginRes.headers.get('set-cookie') ?? '';
    assert.match(mobileCookie, new RegExp(`Max-Age=${DEFAULT_MOBILE_SESSION_SECONDS}`));

    // GET /api/dashboard/auth accepts Bearer token outside Next request store
    const bearerCheckRes = await authGET(new Request('https://wall.test/api/dashboard/auth', {
      headers: { Authorization: `bearer ${mobileJson.token}` },
    }));
    assert.equal(bearerCheckRes.status, 200);
    assert.deepEqual(await bearerCheckRes.json(), {
      authenticated: true,
      role: 'super-admin',
      expiresAt: mobileJson.expiresAt,
    });

    // Changing password immediately invalidates issued Bearer token
    process.env.WALLWISHES_SUPER_ADMIN_PASSWORD = 'new-super-secret';
    const invalidatedRes = await authGET(new Request('https://wall.test/api/dashboard/auth', {
      headers: { Authorization: `Bearer ${mobileJson.token}` },
    }));
    assert.equal(invalidatedRes.status, 401);
  });

  it('authorizes dashboard and session creation routes via Bearer token', async (t) => {
    withEnv(t, {
      WALLWISHES_DASHBOARD_PASSWORD: 'org-secret',
      WALLWISHES_SUPER_ADMIN_PASSWORD: 'super-secret',
    });

    const orgToken = startDashboardSessionWithMeta('org-secret')!.token;
    const superToken = startDashboardSessionWithMeta('super-secret')!.token;

    const orgReq = new Request('https://wall.test/api/sessions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${orgToken}` },
    });
    assert.equal(await getDashboardRole(orgReq), 'organizer');
    assert.equal((await getDashboardSession(orgReq))?.role, 'organizer');
    assert.equal(await requireDashboardSession(orgReq), null);
    assert.equal((await requireSuperAdmin(orgReq))?.status, 403);

    // Unauthenticated POST /api/sessions returns 401 before touching DB
    const unauthSessionsRes = await sessionsPOST(new Request('https://wall.test/api/sessions', { method: 'POST' }));
    assert.equal(unauthSessionsRes.status, 401);

    // Authenticated POST /api/sessions reaches payload validation (415, not 401)
    const authSessionsRes = await sessionsPOST(new Request('https://wall.test/api/sessions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${orgToken}`, 'content-type': 'text/plain' },
    }));
    assert.equal(authSessionsRes.status, 415);

    const superHeaders = { Authorization: `Bearer ${superToken}` };
    const orgHeaders = { Authorization: `Bearer ${orgToken}` };

    // Organizer token gets 403 on all super-admin routes
    assert.equal((await dashboardSessionsGET(new Request('https://wall.test/api/dashboard/sessions', { headers: orgHeaders }))).status, 403);
    assert.equal((await dashboardSessionsPATCH(new Request('https://wall.test/api/dashboard/sessions', { method: 'PATCH', headers: orgHeaders }))).status, 403);
    assert.equal((await dashboardSessionsPOST(new Request('https://wall.test/api/dashboard/sessions', { method: 'POST', headers: orgHeaders }))).status, 403);
    assert.equal((await backupGET(new Request('https://wall.test/api/dashboard/sessions/abc/backup', { headers: orgHeaders }), { params: Promise.resolve({ sessionId: 'abc' }) })).status, 403);
    assert.equal((await rotateTokenPOST(new Request('https://wall.test/api/dashboard/sessions/abc/rotate-token', { method: 'POST', headers: orgHeaders }), { params: Promise.resolve({ sessionId: 'abc' }) })).status, 403);

    // Super-admin Bearer token passes auth checks on super-admin routes (reaches body/content-type validation)
    const patchSuperRes = await dashboardSessionsPATCH(new Request('https://wall.test/api/dashboard/sessions', {
      method: 'PATCH',
      headers: { ...superHeaders, 'content-type': 'application/json' },
      body: JSON.stringify({ archived: true }), // missing sessionId -> 400
    }));
    assert.equal(patchSuperRes.status, 400);

    const postSuperRes = await dashboardSessionsPOST(new Request('https://wall.test/api/dashboard/sessions', {
      method: 'POST',
      headers: { ...superHeaders, 'content-type': 'text/plain' },
    }));
    assert.equal(postSuperRes.status, 415);
  });

  it('passes through non-Bearer Authorization headers to cookie auth while rejecting bad Bearer tokens', async (t) => {
    withEnv(t, { WALLWISHES_DASHBOARD_PASSWORD: 'org-secret' });
    const cookieToken = startDashboardSessionWithMeta('org-secret')!.token;

    const basicWithCookieReq = new Request('https://wall.test/api/dashboard/auth', {
      headers: {
        Authorization: 'Basic dXNlcjpwYXNz',
        Cookie: `${DASHBOARD_COOKIE}=${encodeURIComponent(cookieToken)}`,
      },
    });
    assert.equal(await getDashboardRole(basicWithCookieReq), 'organizer');
    const basicAuthRes = await authGET(basicWithCookieReq);
    assert.equal(basicAuthRes.status, 200);

    const badBearerWithCookieReq = new Request('https://wall.test/api/dashboard/auth', {
      headers: {
        Authorization: 'Bearer invalid-token',
        Cookie: `${DASHBOARD_COOKIE}=${encodeURIComponent(cookieToken)}`,
      },
    });
    assert.equal(await getDashboardRole(badBearerWithCookieReq), null);
    const badBearerRes = await authGET(badBearerWithCookieReq);
    assert.equal(badBearerRes.status, 401);
  });
});

describe('Health endpoint capabilities', () => {
  it('returns version, mobileApiVersion, capabilities, and no-store header', async (t) => {
    const origPing = sessionCore.ping;
    t.after(() => {
      sessionCore.ping = origPing;
    });

    sessionCore.ping = async () => true;
    const okRes = await healthGET();
    assert.equal(okRes.status, 200);
    assert.equal(okRes.headers.get('Cache-Control'), 'no-store');
    assert.deepEqual(await okRes.json(), {
      ok: true,
      database: 'postgres',
      version: pkg.version,
      mobileApiVersion: 1,
      capabilities: {
        bearerDashboardAuth: true,
        headerAdminSse: true,
        accessCardExport: true,
        reviewWalls: true,
        branding: true,
      },
    });

    sessionCore.ping = async () => {
      throw new Error('pg unavailable');
    };
    const errRes = await healthGET();
    assert.equal(errRes.status, 500);
    assert.equal(errRes.headers.get('Cache-Control'), 'no-store');
    assert.deepEqual(await errRes.json(), {
      ok: false,
      database: 'postgres',
      version: pkg.version,
      mobileApiVersion: 1,
      capabilities: {
        bearerDashboardAuth: true,
        headerAdminSse: true,
        accessCardExport: true,
        reviewWalls: true,
        branding: true,
      },
    });
  });
});

describe('Admin SSE token auth & key rotation revocation', () => {
  it('supports header token streams and revokes immediately on key rotation', async (t) => {
    const core = await createTestSessionCore();
    t.after(() => core.close());

    const { session, adminToken } = await core.createSession({ title: 'Mobile SSE' });
    assert.equal(await core.verifyStreamAccess(session.id, { token: adminToken }), 'allowed');
    assert.equal(await core.verifyStreamAccess(session.id, { token: 'wrong-key' }), 'denied');

    const events: unknown[] = [];
    // Pass empty cookie string alongside valid token to ensure missing/empty cookie does not expire token streams
    const stop = await core.subscribeAdmin(
      session.id,
      { token: adminToken, cookie: '' },
      (ev) => events.push(ev)
    );
    assert.equal(typeof stop, 'function');
    if (typeof stop === 'function') t.after(stop);

    const created = await core.public.submitPledge(session.id, {
      name: 'Ada',
      paths: ['M 0 0 L 20 20'],
    });
    assert.equal(created.status, 'created');
    assert.equal(events.length, 1);

    const rotated = await core.superAdmin.rotateOrganizerKey(session.id);
    assert.ok(rotated);
    assert.deepEqual(events.at(-1), { type: 'stream:revoked', reason: 'key-rotated' });

    // Further events do not reach the revoked listener, and old token fails stream verification
    await core.public.submitPledge(session.id, { name: 'Bob', paths: ['M 0 0 L 10 10'] });
    assert.equal(events.length, 2);
    assert.equal(await core.verifyStreamAccess(session.id, { token: adminToken }), 'denied');
    assert.equal(await core.verifyStreamAccess(session.id, { token: rotated.adminToken }), 'allowed');
  });

  it('events route accepts x-admin-token header and super-admin Bearer, rejecting query tokens', async (t) => {
    const core = await createTestSessionCore();
    t.after(() => core.close());

    const origSubscribeAdmin = sessionCore.subscribeAdmin;
    t.after(() => {
      sessionCore.subscribeAdmin = origSubscribeAdmin;
    });
    sessionCore.subscribeAdmin = core.subscribeAdmin;

    withEnv(t, { WALLWISHES_SUPER_ADMIN_PASSWORD: 'super-secret' });
    const superToken = startDashboardSessionWithMeta('super-secret')!.token;
    const { session, adminToken } = await core.createSession({ title: 'SSE Route' });

    // Query token alone is rejected
    const queryRes = await eventsGET(
      new Request(`https://wall.test/api/sessions/${session.id}/events?scope=admin&token=${adminToken}`),
      { params: Promise.resolve({ sessionId: session.id }) }
    );
    assert.equal(queryRes.status, 401);

    // Header x-admin-token succeeds and emits connected event
    const ac1 = new AbortController();
    const headerRes = await eventsGET(
      new Request(`https://wall.test/api/sessions/${session.id}/events?scope=admin`, {
        headers: { 'x-admin-token': adminToken },
        signal: ac1.signal,
      }),
      { params: Promise.resolve({ sessionId: session.id }) }
    );
    assert.equal(headerRes.status, 200);
    const reader1 = headerRes.body!.getReader();
    const firstChunk = new TextDecoder().decode((await reader1.read()).value);
    assert.match(firstChunk, /event: connected/);
    ac1.abort();

    // Super-admin Bearer token succeeds
    const ac2 = new AbortController();
    const superRes = await eventsGET(
      new Request(`https://wall.test/api/sessions/${session.id}/events?scope=admin`, {
        headers: { Authorization: `Bearer ${superToken}` },
        signal: ac2.signal,
      }),
      { params: Promise.resolve({ sessionId: session.id }) }
    );
    assert.equal(superRes.status, 200);
    ac2.abort();
  });
});

it('legacy organizers can moderate illustrations but cannot publish unseen reviews', async (t) => {
  const core = await createTestSessionCore();
  t.after(() => core.close());
  t.mock.method(sessionCore, 'admin', core.admin);
  for (const submission_type of ['illustration', 'textarea'] as const) {
    const { session, adminToken } = await core.createSession({ title: 'Moderated', submission_type, require_moderation: true });
    const data = submission_type === 'textarea' ? { review_text: 'Wonderful' } : { paths: ['M 1 1 L 2 2'] };
    const result = await core.public.submitPledge(session.id, { name: 'Guest', ...data });
    assert.equal(result.status, 'created');
    const id = result.pledge.id;
    const context = { params: Promise.resolve({ sessionId: session.id, pledgeId: id }) };
    const send = async (path: string, init?: RequestInit) => {
      const request = new Request('https://wall.test' + path, init);
      return path.endsWith('/spotlight') ? spotlightPOST(request, context) : pledgePATCH(request, context);
    };
    const legacy = createOrganizerClient(session.id, adminToken, (path, init) => {
      const headers = { 'x-admin-token': adminToken, 'content-type': 'application/json' };
      return send(path, { ...init, headers });
    });
    const approve = { moderation_status: 'approved' } as const;
    if (submission_type === 'illustration') {
      await legacy.updatePledge(id, approve);
      await legacy.spotlight(id);
    } else {
      await assert.rejects(legacy.updatePledge(id, approve), /upgrade/i);
      await assert.rejects(legacy.updatePledge(id, { is_hidden: false }), /upgrade/i);
      assert.deepEqual(await core.public.listPledges(session.id), []);
      const current = createOrganizerClient(session.id, adminToken, send);
      await current.updatePledge(id, approve);
      await assert.rejects(legacy.spotlight(id), /upgrade/i);
      await current.spotlight(id);
    }
    assert.equal((await core.public.listPledges(session.id)).length, 1);
  }
});

it('rejects unconfirmed event deletion and preserves the event and submissions until confirmed', async (t) => {
  const core = await createTestSessionCore();
  t.after(() => core.close());
  t.mock.method(sessionCore, 'admin', core.admin);
  const { session, adminToken } = await core.createSession({ title: 'Town hall', submission_type: 'textarea' });
  await core.public.submitPledge(session.id, { name: 'Guest', review_text: 'Wonderful' });
  const context = { params: Promise.resolve({ sessionId: session.id }) };
  const send = (path: string, init?: RequestInit) =>
    sessionDELETE(new Request('https://wall.test' + path, init), context);
  for (const typed of [null, 'otherevt']) {
    const headers = new Headers({ 'x-admin-token': adminToken });
    if (typed) headers.set('x-wallwishes-confirm-session', typed);
    const response = await send('/api/sessions/' + session.id, { method: 'DELETE', headers });
    assert.equal(response.status, 400);
    assert.match((await response.json()).error, /session ID/i);
    assert.equal((await core.public.listPledges(session.id)).length, 1);
  }
  const client = createOrganizerClient(session.id, adminToken, send);
  assert.equal((await client.deleteSession(session.id)).status, 200);
  assert.equal(await core.public.getSession(session.id), null);
});
