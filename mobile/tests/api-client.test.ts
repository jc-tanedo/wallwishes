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
    if (url.endsWith('/api/sessions') && init?.method === 'POST') {
      return Response.json({ session: { id: 'created' }, adminToken: 'crt-key' }, { status: 201 });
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
  await client.createSession({ title: 'New Event' });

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
      'POST https://app.jczr.dev/wallwishes/api/sessions',
      'GET https://app.jczr.dev/wallwishes/api/sessions/gala/export?format=access-card&baseUrl=https%3A%2F%2Fapp.jczr.dev%2Fwallwishes',
    ]
  );

  // loginDashboard sends client: 'mobile'
  assert.deepEqual(JSON.parse(calls[0].body ?? '{}'), {
    password: 'secret-pw',
    client: 'mobile',
  });

  // Bearer header sent on all authenticated dashboard/session routes (calls 1..7)
  for (let i = 1; i <= 7; i++) {
    assert.equal(calls[i].headers.get('Authorization'), 'Bearer bearer-xyz');
  }

  // Organizer accessCard sends x-admin-token (and Bearer when signed in)
  assert.equal(calls[8].headers.get('x-admin-token'), 'org-key-123');
  assert.equal(calls[8].headers.get('Authorization'), 'Bearer bearer-xyz');

  // Super-admin without organizer key relies on Bearer
  token = 'super-admin-bearer';
  const superOrganizer = client.organizer('gala');
  await superOrganizer.accessCard('https://custom.example.com/ww');
  assert.equal(calls[9].headers.get('x-admin-token'), null);
  assert.equal(calls[9].headers.get('Authorization'), 'Bearer super-admin-bearer');
  assert.ok(calls[9].url.includes('baseUrl=https%3A%2F%2Fcustom.example.com%2Fww'));

  // 401 unauthenticated response from GET /api/dashboard/auth returns { authenticated: false }
  token = 'expired';
  const expiredStatus = await client.checkDashboardAuth();
  assert.equal(expiredStatus.authenticated, false);
  assert.equal(expiredStatus.configured, true);
});
