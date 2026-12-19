import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { BACKUP_IMPORT_BATCH_SIZE, insertPledgesBatch } from '@/lib/db';
import { normalizeEngagementConfig } from '@/lib/engagement';
import {
  DEFAULT_FIELDS_CONFIG,
  MAX_BACKUP_PLEDGES,
  createSessionSchema,
  sessionBackupSchema,
  updateSessionSchema,
} from '@/lib/types';

function makeValidBackupPledge(idx: number) {
  return {
    name: `  Guest ${idx}  `,
    organization: idx % 2 === 0 ? `  Org ${idx}  ` : null,
    email: `guest${idx}@example.com`,
    phone: null,
    message: `  Note ${idx}  `,
    paths: [`M ${idx} 10 L ${idx + 20} 40`],
    created_at: `2026-12-05T10:0${idx}:00.000Z`,
    is_hidden: idx % 2 === 1,
  };
}

function makeBackupHeader() {
  return {
    format: 'wallwishes-session' as const,
    version: 1 as const,
    session: {
      title: 'Summit Backup',
      subtitle: '',
      pledge_statement: 'Join us',
      seed_color: '#4A3B8C',
      default_theme: 'light' as const,
      kiosk_reset_seconds: 5,
      grid_columns: 5,
      grid_rows: 3,
      page_interval_seconds: 10,
      spotlight_seconds: 5,
      floating_signatures: true,
      show_showcase_header: false,
      show_pledge_names: true,
      showcase_background: null,
      fields_config: DEFAULT_FIELDS_CONFIG,
    },
  };
}

describe('Backup pledge limit and batched DB import', () => {
  it('restores all wall styles from backups and uses Classic for legacy backups', () => {
    const header = makeBackupHeader();
    const backup = { ...header, pledges: [makeValidBackupPledge(0)] };
    const legacy = sessionBackupSchema.parse(backup);
    assert.equal(normalizeEngagementConfig(legacy.session.engagement_config).wall_style, 'classic');
    for (const wall_style of ['corkboard', 'pegboard', 'guestbook', 'plaques', 'gala', 'blueprint'] as const) {
      const restored = sessionBackupSchema.parse({
        ...backup, session: { ...header.session, engagement_config: { wall_style } },
      });
      assert.equal(normalizeEngagementConfig(restored.session.engagement_config).wall_style, wall_style);
    }
  });

  it('enforces MAX_BACKUP_PLEDGES on sessionBackupSchema', () => {
    assert.equal(MAX_BACKUP_PLEDGES, 10_000);
    assert.equal(BACKUP_IMPORT_BATCH_SIZE, 200);

    const validResult = sessionBackupSchema.safeParse({
      ...makeBackupHeader(),
      pledges: [makeValidBackupPledge(0)],
    });
    assert.equal(validResult.success, true);

    const dummyPledge = makeValidBackupPledge(0);
    const oversizedPledges = Array.from({ length: MAX_BACKUP_PLEDGES + 1 }, () => dummyPledge);
    const rejected = sessionBackupSchema.safeParse({
      ...makeBackupHeader(),
      pledges: oversizedPledges,
    });
    assert.equal(rejected.success, false);
    if (!rejected.success) {
      assert.match(rejected.error.issues[0]?.message ?? '', /10,000/);
    }
  });

  it('insertPledgesBatch executes 0 queries when pledges array is empty', async () => {
    const calls: Array<{ sql: string; params: unknown[] | undefined }> = [];
    const fakeDb = {
      async query(sql: string, params?: unknown[]) {
        calls.push({ sql, params });
        return { rows: [] };
      },
    };

    await insertPledgesBatch(fakeDb, 'sess1234', [], 2);
    assert.equal(calls.length, 0);
  });

  it('insertPledgesBatch batches multi-row INSERTs, preserves order, trims strings, and embeds SVGs', async () => {
    const calls: Array<{ sql: string; params: unknown[] | undefined }> = [];
    const fakeDb = {
      async query(sql: string, params?: unknown[]) {
        calls.push({ sql, params });
        return { rows: [] };
      },
    };

    const fivePledges = Array.from({ length: 5 }, (_, idx) => makeValidBackupPledge(idx));
    await insertPledgesBatch(fakeDb, 'sess1234', fivePledges, 2);

    assert.equal(calls.length, 3);
    assert.equal(calls[0].params?.length, 28);
    assert.equal(calls[1].params?.length, 28);
    assert.equal(calls[2].params?.length, 14);

    for (const call of calls) {
      assert.match(call.sql, /^INSERT INTO pledges\b/);
    }

    // Check first row params: [id, session_id, name, org, email, phone, msg, review, rating, svg, strokesJson, is_hidden, created_at, status]
    const firstRow = calls[0].params!;
    assert.equal(firstRow[1], 'sess1234');
    assert.equal(firstRow[2], 'Guest 0');
    assert.equal(firstRow[3], 'Org 0');
    assert.equal(firstRow[4], 'guest0@example.com');
    assert.equal(firstRow[5], null);
    assert.equal(firstRow[6], 'Note 0');
    assert.equal(firstRow[7], null);
    assert.equal(firstRow[8], null);
    assert.match(String(firstRow[9]), /<svg /);
    assert.doesNotThrow(() => JSON.parse(String(firstRow[10])));
    assert.equal(firstRow[11], 0);
    assert.equal(firstRow[12], '2026-12-05T10:00:00.000Z');
    assert.equal(firstRow[13], 'approved');

    // Second row (index 1) has is_hidden=true -> 1
    assert.equal(firstRow[16], 'Guest 1');
    assert.equal(firstRow[25], 1);
    assert.equal(firstRow[26], '2026-12-05T10:01:00.000Z');
    assert.equal(firstRow[27], 'approved');

    // Third batch contains fifth pledge (index 4)
    const lastRow = calls[2].params!;
    assert.equal(lastRow[2], 'Guest 4');
    assert.equal(lastRow[12], '2026-12-05T10:04:00.000Z');
    assert.equal(lastRow[13], 'approved');
  });

  it('insertPledgesBatch throws before executing SQL when signature paths are invalid', async () => {
    const calls: Array<{ sql: string; params: unknown[] | undefined }> = [];
    const fakeDb = {
      async query(sql: string, params?: unknown[]) {
        calls.push({ sql, params });
        return { rows: [] };
      },
    };

    const badPledge = {
      ...makeValidBackupPledge(0),
      paths: ['<script>alert(1)</script>'],
    };

    await assert.rejects(
      () => insertPledgesBatch(fakeDb, 'sess1234', [badPledge], 2),
      /invalid SVG path characters/i
    );
    assert.equal(calls.length, 0);
  });

  it('fills default fields_config.name for legacy 4-key payloads while keeping partial updates free of injected defaults', () => {
    const legacyFields = {
      organization: { enabled: true, required: false, label: 'Organization / Role' },
      email: { enabled: false, required: false, label: 'Email Address' },
      phone: { enabled: false, required: false, label: 'Phone Number' },
      message: { enabled: false, required: false, label: 'Personal Pledge Note' },
    };

    assert.deepEqual(DEFAULT_FIELDS_CONFIG.name, {
      enabled: true,
      required: false,
      label: 'Full Name',
    });

    const parsedCreate = createSessionSchema.parse({
      title: 'Legacy Client Session',
      fields_config: legacyFields,
    });
    assert.deepEqual(parsedCreate.fields_config.name, DEFAULT_FIELDS_CONFIG.name);

    const parsedBackup = sessionBackupSchema.parse({
      ...makeBackupHeader(),
      session: {
        ...makeBackupHeader().session,
        fields_config: legacyFields,
      },
      pledges: [makeValidBackupPledge(0)],
    });
    assert.deepEqual(parsedBackup.session.fields_config?.name, DEFAULT_FIELDS_CONFIG.name);

    const parsedPatch = updateSessionSchema.parse({
      fields_config: { email: { enabled: true } },
    });
    assert.ok(parsedPatch.fields_config);
    assert.equal('name' in parsedPatch.fields_config, false);
  });
});
