import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_ENGAGEMENT_CONFIG,
  DEFAULT_FIELDS_CONFIG,
  DEFAULT_KIOSK_CONFIG,
  mergePledgePublicUpdate,
  toPublicPledge,
  type PledgePublic,
  type PledgeRecord,
  type SessionPublic,
} from '@/lib/types';
import { publishSessionEvent, subscribeSession } from '@/lib/events';

function makeFullPledge(overrides?: Partial<PledgeRecord>): PledgeRecord {
  return {
    id: 'pledge-1',
    session_id: 'sess1234',
    name: 'Jane Doe',
    organization: 'Acme Foundation',
    email: 'jane@example.com',
    phone: '+63 917 555 0192',
    message: 'Proud to support!',
    signature_svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100"><path d="M 10 10 L 50 50" fill="#111827" /></svg>',
    signature_strokes: {
      width: 200,
      height: 100,
      viewBox: '0 0 200 100',
      paths: ['M 10 10 L 50 50'],
    },
    is_hidden: false,
    moderation_status: 'approved',
    created_at: '2026-12-05T12:00:00.000Z',
    ...overrides,
  };
}

function makeSessionPublic(): SessionPublic {
  return {
    id: 'sess1234',
    title: 'Annual Summit',
    subtitle: 'Day 1',
    pledge_statement: 'Sign to commit',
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
    kiosk_config: { ...DEFAULT_KIOSK_CONFIG, has_unlock_pin: false },
    engagement_config: DEFAULT_ENGAGEMENT_CONFIG,
    showcase_background: null,
    fields_config: DEFAULT_FIELDS_CONFIG,
    created_at: '2026-12-05T10:00:00.000Z',
    updated_at: '2026-12-05T10:00:00.000Z',
    archived_at: null,
  };
}

describe('PII stripping helpers and SSE sanitization', () => {
  it('toPublicPledge strips email and phone while keeping display fields', () => {
    const full = makeFullPledge();
    const pub = toPublicPledge(full);

    assert.equal('email' in pub, false);
    assert.equal('phone' in pub, false);
    assert.equal(pub.id, full.id);
    assert.equal(pub.session_id, full.session_id);
    assert.equal(pub.name, full.name);
    assert.equal(pub.organization, full.organization);
    assert.equal(pub.message, full.message);
    assert.equal(pub.signature_svg, full.signature_svg);
    assert.deepEqual(pub.signature_strokes, full.signature_strokes);
    assert.equal(pub.is_hidden, full.is_hidden);
    assert.equal(pub.created_at, full.created_at);
  });

  it('mergePledgePublicUpdate updates public fields without wiping admin PII', () => {
    const existing = makeFullPledge();
    const publicUpdate: PledgePublic = {
      ...toPublicPledge(existing),
      is_hidden: true,
      name: 'Jane M. Doe',
      organization: 'Acme Corp',
      message: 'Updated note',
    };

    const merged = mergePledgePublicUpdate(existing, publicUpdate);
    assert.equal(merged.is_hidden, true);
    assert.equal(merged.name, 'Jane M. Doe');
    assert.equal(merged.organization, 'Acme Corp');
    assert.equal(merged.message, 'Updated note');
    assert.equal(merged.email, 'jane@example.com');
    assert.equal(merged.phone, '+63 917 555 0192');
  });

  it('publishSessionEvent strips email and phone on pledge events as defense in depth', () => {
    const sessionId = 'test-sse-pii';
    const received: unknown[] = [];
    const unsubscribe = subscribeSession(sessionId, (ev) => {
      received.push(ev);
    });

    try {
      const fullWithPii = makeFullPledge();
      const sessionObj = makeSessionPublic();

      publishSessionEvent(sessionId, {
        type: 'pledge:created',
        pledge: fullWithPii as unknown as PledgePublic,
      });
      publishSessionEvent(sessionId, {
        type: 'pledge:updated',
        pledge: { ...fullWithPii, is_hidden: true } as unknown as PledgePublic,
      });
      publishSessionEvent(sessionId, {
        type: 'pledge:spotlight',
        pledge: fullWithPii as unknown as PledgePublic,
      });
      publishSessionEvent(sessionId, {
        type: 'pledge:deleted',
        pledgeId: 'pledge-1',
      });
      publishSessionEvent(sessionId, {
        type: 'session:updated',
        session: sessionObj,
      });
    } finally {
      unsubscribe();
    }

    assert.equal(received.length, 5);

    for (const idx of [0, 1, 2]) {
      const ev = received[idx] as { type: string; pledge: Record<string, unknown> };
      assert.equal('email' in ev.pledge, false, `${ev.type} should not expose email`);
      assert.equal('phone' in ev.pledge, false, `${ev.type} should not expose phone`);
      assert.equal(ev.pledge.id, 'pledge-1');
      assert.equal(ev.pledge.name, 'Jane Doe');
      assert.equal(ev.pledge.organization, 'Acme Foundation');
      assert.equal(ev.pledge.message, 'Proud to support!');
      assert.ok(ev.pledge.signature_strokes);
    }

    assert.deepEqual(received[3], { type: 'pledge:deleted', pledgeId: 'pledge-1' });
    assert.deepEqual((received[4] as { type: string; session: SessionPublic }).session.title, 'Annual Summit');
  });
});
