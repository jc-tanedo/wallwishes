import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { formatPledgeStatus, generateCsv } from '@/lib/exports';
import {
  DEFAULT_FIELDS_CONFIG,
  createSessionSchema,
  resolveNewPledgeModeration,
  sessionBackupSchema,
  shouldSpotlightOnModerationUpdate,
  updatePledgeSchema,
  type PledgeRecord,
} from '@/lib/types';

function makePledge(overrides?: Partial<PledgeRecord>): PledgeRecord {
  return {
    id: 'pledge-1',
    session_id: 'sess1234',
    name: 'Jane Doe',
    organization: 'Acme',
    email: null,
    phone: null,
    message: null,
    signature_svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100"><path d="M 0 0 L 10 10" fill="#111827" /></svg>',
    signature_strokes: {
      width: 200,
      height: 100,
      viewBox: '0 0 200 100',
      paths: ['M 0 0 L 10 10'],
    },
    is_hidden: false,
    moderation_status: 'approved',
    created_at: '2026-12-05T14:00:00.000Z',
    ...overrides,
  };
}

describe('Pre-moderation workflow, schemas, and status formatting', () => {
  it('defaults require_moderation to false on createSessionSchema and resolves new pledge moderation', () => {
    const parsed = createSessionSchema.parse({});
    assert.equal(parsed.require_moderation, false);

    assert.deepEqual(resolveNewPledgeModeration(false), {
      is_hidden: false,
      moderation_status: 'approved',
    });
    assert.deepEqual(resolveNewPledgeModeration(true), {
      is_hidden: true,
      moderation_status: 'pending',
    });
  });

  it('spotlights only when transitioning pending -> approved and visible', () => {
    assert.equal(
      shouldSpotlightOnModerationUpdate(
        { moderation_status: 'pending', is_hidden: true },
        { moderation_status: 'approved', is_hidden: false }
      ),
      true
    );

    assert.equal(
      shouldSpotlightOnModerationUpdate(
        { moderation_status: 'approved', is_hidden: true },
        { moderation_status: 'approved', is_hidden: false }
      ),
      false
    );

    assert.equal(
      shouldSpotlightOnModerationUpdate(
        { moderation_status: 'pending', is_hidden: true },
        { moderation_status: 'rejected', is_hidden: true }
      ),
      false
    );

    assert.equal(
      shouldSpotlightOnModerationUpdate(
        { moderation_status: 'pending', is_hidden: true },
        { moderation_status: 'approved', is_hidden: true }
      ),
      false
    );
  });

  it('validates updatePledgeSchema moderation_status and backwards-compatible backups', () => {
    assert.equal(updatePledgeSchema.safeParse({ moderation_status: 'approved' }).success, true);
    assert.equal(updatePledgeSchema.safeParse({ moderation_status: 'pending' }).success, true);
    assert.equal(updatePledgeSchema.safeParse({ moderation_status: 'rejected' }).success, true);
    assert.equal(updatePledgeSchema.safeParse({ moderation_status: 'invalid' }).success, false);

    const legacyBackup = {
      format: 'wallwishes-session',
      version: 1,
      session: {
        title: 'Legacy Summit',
        fields_config: DEFAULT_FIELDS_CONFIG,
      },
      pledges: [
        {
          name: 'Guest',
          paths: ['M 0 0 L 10 10'],
          created_at: '2026-12-01T00:00:00.000Z',
          is_hidden: false,
        },
      ],
    };
    assert.equal(sessionBackupSchema.safeParse(legacyBackup).success, true);

    const modernBackup = {
      format: 'wallwishes-session',
      version: 1,
      session: {
        title: 'Modern Summit',
        require_moderation: true,
        kiosk_config: {
          lock_enabled: true,
          unlock_pin: '2468',
          attract_enabled: true,
          attract_idle_seconds: 30,
          attract_headline: 'Tap to Sign',
          attract_subtext: 'Welcome',
        },
        fields_config: DEFAULT_FIELDS_CONFIG,
      },
      pledges: [
        {
          name: 'Pending Guest',
          paths: ['M 0 0 L 10 10'],
          created_at: '2026-12-05T14:00:00.000Z',
          is_hidden: true,
          moderation_status: 'pending',
        },
      ],
    };
    assert.equal(sessionBackupSchema.safeParse(modernBackup).success, true);
  });

  it('formats Pending, Rejected, Hidden, and Visible statuses accurately in CSV exports', () => {
    assert.equal(formatPledgeStatus({ moderation_status: 'pending', is_hidden: true }), 'Pending');
    assert.equal(formatPledgeStatus({ moderation_status: 'rejected', is_hidden: true }), 'Rejected');
    assert.equal(formatPledgeStatus({ moderation_status: 'approved', is_hidden: true }), 'Hidden');
    assert.equal(formatPledgeStatus({ moderation_status: 'approved', is_hidden: false }), 'Visible');

    const csv = generateCsv([
      makePledge({ id: 'p1', name: 'Pending User', moderation_status: 'pending', is_hidden: true }),
      makePledge({ id: 'p2', name: 'Rejected User', moderation_status: 'rejected', is_hidden: true }),
    ]).toString('utf8');

    assert.ok(csv.includes(',Pending,'));
    assert.ok(csv.includes(',Rejected,'));
  });
});
