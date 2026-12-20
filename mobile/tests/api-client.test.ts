import assert from 'node:assert/strict';
import test from 'node:test';
import { createInstanceApiClient } from '@/lib/api-client';
import type { SessionBackup } from '@wallwishes/types';

interface RecordedCall {
  url: string;
  method: string;
  headers: Headers;
  body: string | null;
}

test('createInstanceApiClient prefixes subpath URLs and sends mobile auth + Bearer headers across endpoints', async () => {
  const calls: RecordedCall[] = [];
  let token: string | null = 'bearer-xyz';

  const fetchImpl: typeof fetch = async (input, init) => {
    const url = String(input);
    const headers = new Headers(init?.headers);
    const body = typeof init?.body === 'string' ? init.body : null;
    calls.push({ url, method: init?.method ?? 'GET', headers, body });

    if (url.endsWith('/api/dashboard/auth') && init?.method === 'POST') {
      return Response.json({ ok: true, token: 'new-bearer', role: 'super-admin' });
    }
    if (url.endsWith('/api/dashboard/auth')) {
      const authHeader = headers.get('Authorization');
      if (authHeader === 'Bearer expired') {
        return Response.json(
          { authenticated: false, configured: true, error: 'Sign in to the dashboard first' },
          { status: 401 }
        );
      }
      return Response.json({ authenticated: true, role: 'super-admin' });
    }
    if (url.endsWith('/api/dashboard/sessions') && (init?.method ?? 'GET') === 'GET') {
      return Response.json({ sessions: [] });
    }
    if (url.endsWith('/api/dashboard/sessions') && init?.method === 'PATCH') {
      return Response.json({ archived_at: '2026-03-01T00:00:00Z' });
    }
    if (url.endsWith('/rotate-token')) {
      return Response.json({ session: { id: 'gala' }, adminToken: 'rotated-key' });
    }
    if (url.endsWith('/backup')) {
      return new Response(JSON.stringify({ format: 'wallwishes-session', version: 1 }), {
        status: 200,
        headers: {
          'Content-Type': 'application/json',
          'Content-Disposition': 'attachment; filename="wallwishes-gala-backup.json"',
        },
      });
    }
    if (url.endsWith('/api/dashboard/sessions') && init?.method === 'POST') {
      return Response.json({ session: { id: 'imported' }, adminToken: 'imp-key' }, { status: 201 });
    }
    if (url.endsWith('/api/health')) {
      assert.equal(headers.has('Authorization'), false);
      return Response.json({ ok: true, capabilities: { reviewWalls: true } });
    }
    if (url.endsWith('/api/sessions') && init?.method === 'POST') {
      return Response.json({ session: { id: 'created', submission_type: 'textarea' }, adminToken: 'crt-key' }, { status: 201 });
    }
    if (url.includes('/export?format=access-card')) {
      return new Response(new Uint8Array([137, 80, 78, 71]), {
        status: 200,
        headers: {
          'Content-Type': 'image/png',
          'Content-Disposition': 'attachment; filename="wallwishes-gala-access-card.png"',
        },
      });
    }
    return Response.json({ error: 'Unexpected test route' }, { status: 500 });
  };

  const client = createInstanceApiClient('https://app.jczr.dev/wallwishes/', {
    getBearerToken: () => token,
    fetchImpl,
  });

  await client.loginDashboard('secret-pw');
  await client.checkDashboardAuth();
  await client.listManagedSessions();
  await client.setSessionArchived('gala', true);
  await client.rotateOrganizerKey('gala');
  const backupDownload = await client.exportSessionBackup('gala');
  assert.equal(backupDownload.filename, 'wallwishes-gala-backup.json');

  const backupPayload: SessionBackup = {
    format: 'wallwishes-session',
    version: 1,
    session: { title: 'Restored Event' },
    pledges: [],
  };
  await client.importSessionBackup(backupPayload);
  const newSessionPayload = {
    title: 'Review Night',
    submission_type: 'textarea' as const,
    review_animation: 'typewriter' as const,
    pledge_statement: 'What moved you tonight?',
    fields_config: { name: { enabled: true, required: true, label: 'Your name' } },
  };
  await client.createSession(newSessionPayload);

  const organizer = client.organizer('gala', 'org-key-123');
  const card = await organizer.accessCard();
  assert.equal(card.filename, 'wallwishes-gala-access-card.png');

  assert.deepEqual(
    calls.map((c) => `${c.method} ${c.url}`),
    [
      'POST https://app.jczr.dev/wallwishes/api/dashboard/auth',
      'GET https://app.jczr.dev/wallwishes/api/dashboard/auth',
      'GET https://app.jczr.dev/wallwishes/api/dashboard/sessions',
      'PATCH https://app.jczr.dev/wallwishes/api/dashboard/sessions',
      'POST https://app.jczr.dev/wallwishes/api/dashboard/sessions/gala/rotate-token',
      'GET https://app.jczr.dev/wallwishes/api/dashboard/sessions/gala/backup',
      'POST https://app.jczr.dev/wallwishes/api/dashboard/sessions',
      'GET https://app.jczr.dev/wallwishes/api/health',
      'POST https://app.jczr.dev/wallwishes/api/sessions',
      'GET https://app.jczr.dev/wallwishes/api/sessions/gala/export?format=access-card&baseUrl=https%3A%2F%2Fapp.jczr.dev%2Fwallwishes',
    ]
  );

  assert.deepEqual(JSON.parse(calls[8].body ?? '{}'), newSessionPayload);

  // loginDashboard sends client: 'mobile'
  assert.deepEqual(JSON.parse(calls[0].body ?? '{}'), {
    password: 'secret-pw',
    client: 'mobile',
  });

  // Bearer header sent on all authenticated dashboard/session routes except the public health endpoint
  for (const i of [1, 2, 3, 4, 5, 6, 8]) {
    assert.equal(calls[i].headers.get('Authorization'), 'Bearer bearer-xyz');
  }

  // Organizer accessCard sends x-admin-token (and Bearer when signed in)
  assert.equal(calls[9].headers.get('x-admin-token'), 'org-key-123');
  assert.equal(calls[9].headers.get('Authorization'), 'Bearer bearer-xyz');

  // Super-admin without organizer key relies on Bearer
  token = 'super-admin-bearer';
  const superOrganizer = client.organizer('gala');
  await superOrganizer.accessCard('https://custom.example.com/ww');
  assert.equal(calls[10].headers.get('x-admin-token'), null);
  assert.equal(calls[10].headers.get('Authorization'), 'Bearer super-admin-bearer');
  assert.ok(calls[10].url.includes('baseUrl=https%3A%2F%2Fcustom.example.com%2Fww'));

  // 401 unauthenticated response from GET /api/dashboard/auth returns { authenticated: false }
  token = 'expired';
  const expiredStatus = await client.checkDashboardAuth();
  assert.equal(expiredStatus.authenticated, false);
  assert.equal(expiredStatus.configured, true);
});

test('older servers can still create illustrations but never receive a review creation POST', async () => {
  const calls: string[] = [];
  const client = createInstanceApiClient('https://example.test/ww', {
    fetchImpl: async (url, init) => {
      calls.push(String(url));
      return init?.method === 'POST'
        ? Response.json({ session: { id: 'legacy' }, adminToken: 'example' })
        : Response.json({ ok: true, mobileApiVersion: 1, capabilities: { accessCardExport: true } });
    },
  });
  await assert.rejects(client.createSession({ submission_type: 'textarea' }), /upgrade.*server/i);
  assert.deepEqual(calls, ['https://example.test/ww/api/health']);
  assert.equal((await client.createSession({ submission_type: 'illustration' })).session.id, 'legacy');
  assert.equal(calls.length, 2);
});

test('review imports check server support before sending either parsed or raw backups', async () => {
  let supported = false;
  const posts: SessionBackup[] = [];
  const client = createInstanceApiClient('https://example.test/ww', {
    fetchImpl: async (url, init) => {
      if (String(url).endsWith('/api/health')) {
        return Response.json({ capabilities: { reviewWalls: supported } });
      }
      posts.push(JSON.parse(String(init?.body)));
      return Response.json({ session: { id: 'restored' } });
    },
  });
  const backup: SessionBackup = {
    format: 'wallwishes-session', version: 1,
    session: { title: 'Review', submission_type: 'textarea' }, pledges: [],
  };
  await assert.rejects(client.importSessionBackup(backup), /upgrade.*server/i);
  await assert.rejects(client.importSessionBackup(JSON.stringify(backup)), /upgrade.*server/i);
  assert.equal(posts.length, 0);
  supported = true;
  await client.importSessionBackup({ ...backup, version: 2 });
  assert.deepEqual(posts, [{ ...backup, version: 2 }]);
});

test('branding is never silently discarded on create, settings save or backup import', async () => {
  let branding = false;
  const writes: string[] = [];
  const client = createInstanceApiClient('https://example.test/ww', {
    fetchImpl: async (url, init) => {
      if (String(url).endsWith('/api/health')) {
        return Response.json({ capabilities: { reviewWalls: true, branding } });
      }
      writes.push(init?.method ?? 'GET');
      return Response.json({ session: { id: 'cinema' } });
    },
  });
  const organizer = client.organizer('cinema');
  const session = { title: 'Preview', engagement_config: { card_color: '#334455' } };
  const backup = JSON.stringify({ format: 'wallwishes-session', version: 1, session, pledges: [] });
  const kiosk = { kiosk_config: { heading: 'Foyer' } };
  await assert.rejects(client.createSession(session), /upgrade.*server.*branding/i);
  await assert.rejects(organizer.updateSession(kiosk), /upgrade.*server.*branding/i);
  await assert.rejects(client.importSessionBackup(backup), /upgrade.*server.*branding/i);
  assert.deepEqual(writes, []);
  await organizer.updateSession({ kiosk_config: { attract_enabled: true } });
  await client.createSession({ engagement_config: { card_color: null } });
  branding = true;
  await client.createSession({ ...session, submission_type: 'textarea' });
  await organizer.updateSession(kiosk);
  await client.importSessionBackup(backup);
  assert.deepEqual(writes, ['PATCH', 'POST', 'POST', 'PATCH', 'POST']);
});
