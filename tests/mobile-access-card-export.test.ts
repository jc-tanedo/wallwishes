import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { generateSessionAccessCardPng, generateSessionAccessCardSvg } from '@/lib/exports';
import { createOrganizerClient } from '@/lib/organizer-client';
import { startDashboardSessionWithMeta } from '@/lib/dashboard-auth';
import { createTestSessionCore, sessionCore } from '@/lib/session-core';
import { BASE_PATH } from '@/lib/url';
import {
  DEFAULT_ENGAGEMENT_CONFIG,
  DEFAULT_FIELDS_CONFIG,
  DEFAULT_KIOSK_CONFIG,
  type SessionAdmin,
} from '@/lib/types';
import { GET as exportGET } from '@/app/api/sessions/[sessionId]/export/route';

function makeSession(overrides?: Partial<SessionAdmin>): SessionAdmin {
  return {
    id: 'card1234',
    title: 'Town & Gown <2026> "Summit"',
    subtitle: 'Keynote',
    pledge_statement: 'We pledge together.',
    logo_data_url: null,
    seed_color: '#4A3B8C',
    default_theme: 'light',
    kiosk_reset_seconds: 5,
    grid_columns: 5,
    grid_rows: 3,
    page_interval_seconds: 10,
    spotlight_seconds: 5,
    floating_signatures: true,
    show_showcase_header: false,
    show_pledge_names: true,
    require_moderation: false,
    kiosk_config: { ...DEFAULT_KIOSK_CONFIG },
    engagement_config: DEFAULT_ENGAGEMENT_CONFIG,
    showcase_background: null,
    fields_config: DEFAULT_FIELDS_CONFIG,
    created_at: '2026-12-06T00:00:00.000Z',
    updated_at: '2026-12-06T00:00:00.000Z',
    archived_at: null,
    ...overrides,
  };
}

describe('Session Access Card SVG & PNG generation', () => {
  it('generates XML-escaped SVG with 3 QR cards and exact baseUrl links', async () => {
    const svg = await generateSessionAccessCardSvg(
      makeSession(),
      'tok_123&abc',
      'https://app.jczr.dev/wallwishes/'
    );

    assert.match(svg, /width="1320"\s+height="760"/);
    assert.ok(svg.includes('#4A3B8C'));
    assert.ok(svg.includes('Town &amp; Gown &lt;2026&gt; &quot;Summit&quot;'));
    assert.ok(svg.includes('Session ID: card1234'));
    assert.ok(svg.includes('Pledge Kiosk'));
    assert.ok(svg.includes('Big Screen Showcase'));
    assert.ok(svg.includes('Organizer Admin'));
    assert.ok(svg.includes('SHAREABLE WITH EVENT GUESTS'));
    assert.ok(svg.includes('KEEP PRIVATE'));
    assert.ok(
      svg.includes('Admin URL: https://app.jczr.dev/wallwishes/s/card1234/admin?token=tok_123%26abc')
    );
    const qrMatches = svg.match(/href="data:image\/png;base64,/g) ?? [];
    assert.equal(qrMatches.length, 3);
  });

  it('rasterizes the access card SVG into a valid 1320x760 PNG buffer', async () => {
    const png = await generateSessionAccessCardPng(
      makeSession(),
      'abcdef0123456789abcdef0123456789',
      'https://walls.example.com'
    );
    assert.ok(Buffer.isBuffer(png));
    assert.deepEqual([...png.subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    assert.ok(png.length > 5000);
  });
});

describe('GET /api/sessions/[sessionId]/export?format=access-card & organizer client', () => {
  it('requires an organizer token, validates baseUrl, and returns downloadable PNG', async (t) => {
    const core = await createTestSessionCore();
    t.after(() => core.close());

    const origAdmin = sessionCore.admin;
    t.after(() => {
      sessionCore.admin = origAdmin;
    });
    sessionCore.admin = core.admin;

    const prevSuper = process.env.WALLWISHES_SUPER_ADMIN_PASSWORD;
    process.env.WALLWISHES_SUPER_ADMIN_PASSWORD = 'super-secret';
    t.after(() => {
      if (prevSuper === undefined) delete process.env.WALLWISHES_SUPER_ADMIN_PASSWORD;
      else process.env.WALLWISHES_SUPER_ADMIN_PASSWORD = prevSuper;
    });

    const superToken = startDashboardSessionWithMeta('super-secret')!.token;
    const { session, adminToken } = await core.createSession({ title: 'Access Card Event' });

    // Super-admin without organizer key gets 400
    const superOnlyRes = await exportGET(
      new Request(`https://wall.test/api/sessions/${session.id}/export?format=access-card`, {
        headers: { Authorization: `Bearer ${superToken}` },
      }),
      { params: Promise.resolve({ sessionId: session.id }) }
    );
    assert.equal(superOnlyRes.status, 400);
    assert.deepEqual(await superOnlyRes.json(), {
      error: 'Organizer key required to generate an access card. Reset the admin key in Sessions to create a new one.',
    });

    // Invalid baseUrl gets 400
    const badBaseRes = await exportGET(
      new Request(
        `https://wall.test/api/sessions/${session.id}/export?format=access-card&baseUrl=${encodeURIComponent('javascript:alert(1)')}`,
        { headers: { 'x-admin-token': adminToken } }
      ),
      { params: Promise.resolve({ sessionId: session.id }) }
    );
    assert.equal(badBaseRes.status, 400);

    // Valid token + explicit baseUrl returns PNG attachment
    const validRes = await exportGET(
      new Request(
        `https://wall.test/api/sessions/${session.id}/export?format=access-card&baseUrl=${encodeURIComponent('https://app.jczr.dev/wallwishes')}`,
        { headers: { 'x-admin-token': adminToken } }
      ),
      { params: Promise.resolve({ sessionId: session.id }) }
    );
    assert.equal(validRes.status, 200);
    assert.equal(validRes.headers.get('Content-Type'), 'image/png');
    assert.equal(
      validRes.headers.get('Content-Disposition'),
      `attachment; filename="wallwishes-${session.id}-access-card.png"`
    );
    assert.equal(validRes.headers.get('Cache-Control'), 'no-store');
    const bytes = new Uint8Array(await validRes.arrayBuffer());
    assert.deepEqual([...bytes.slice(0, 4)], [0x89, 0x50, 0x4e, 0x47]);

    // Omitted baseUrl falls back to forwarded proto + host + BASE_PATH
    const fallbackRes = await exportGET(
      new Request(`http://internal:3000/api/sessions/${session.id}/export?format=access-card&token=${adminToken}`, {
        headers: {
          'x-forwarded-proto': 'https',
          host: 'events.example.org',
        },
      }),
      { params: Promise.resolve({ sessionId: session.id }) }
    );
    assert.equal(fallbackRes.status, 200);
    assert.equal(fallbackRes.headers.get('Content-Type'), 'image/png');
    assert.ok(typeof BASE_PATH === 'string');
  });

  it('adds accessCard helper to createOrganizerClient', async () => {
    const calls: Array<{ path: string; init?: RequestInit }> = [];
    const client = createOrganizerClient('sess9999', 'org-key', async (path, init) => {
      calls.push({ path, init });
      return new Response(new Uint8Array([0x89, 0x50, 0x4e, 0x47]), {
        headers: { 'Content-Type': 'image/png' },
      });
    });

    const resDefault = await client.accessCard();
    assert.equal(resDefault.filename, 'wallwishes-sess9999-access-card.png');

    const resCustom = await client.accessCard('https://app.jczr.dev/wallwishes');
    assert.equal(resCustom.filename, 'wallwishes-sess9999-access-card.png');

    assert.deepEqual(calls.map((c) => c.path), [
      '/api/sessions/sess9999/export?format=access-card',
      '/api/sessions/sess9999/export?format=access-card&baseUrl=https%3A%2F%2Fapp.jczr.dev%2Fwallwishes',
    ]);
    assert.equal(new Headers(calls[0].init?.headers).get('x-admin-token'), 'org-key');
  });
});
