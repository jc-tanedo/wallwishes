import assert from 'node:assert/strict';
import test from 'node:test';
import { dirtySessionSettings, prepareSessionSettings, SESSION_NUMBER_SETTINGS, type SessionSettingsDraft } from '@/lib/session-config';
import {
  DEFAULT_ENGAGEMENT_CONFIG,
  DEFAULT_FIELDS_CONFIG,
  DEFAULT_KIOSK_CONFIG,
  createSessionSchema,
  sessionToSettingsDraft,
  updateSessionSchema,
  type SessionAdmin,
} from '@/lib/types';

function makeSettingsDraft(overrides: Partial<SessionSettingsDraft> = {}): SessionSettingsDraft {
  return {
    title: 'Town hall',
    subtitle: 'December',
    pledge_statement: 'Join us',
    logo_data_url: null,
    seed_color: '#123456',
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
    kiosk_config: DEFAULT_KIOSK_CONFIG,
    engagement_config: DEFAULT_ENGAGEMENT_CONFIG,
    fields_config: DEFAULT_FIELDS_CONFIG,
    ...overrides,
  };
}

test('create and update accept the same maximum durations shown in Admin Settings', () => {
  const values = { page_interval_seconds: 120, spotlight_seconds: 20, kiosk_reset_seconds: 60 };
  assert.deepEqual(updateSessionSchema.parse(values), values);
  for (const [field, value] of Object.entries(values)) {
    const key = field as keyof typeof values;
    assert.equal(SESSION_NUMBER_SETTINGS[key].max, value);
    assert.equal(createSessionSchema.parse(values)[key], value);
    assert.equal(updateSessionSchema.safeParse({ [key]: value + 1 }).success, false);
  }
});

test('sessionToSettingsDraft extracts settings fields, defaults configs, and excludes metadata', () => {
  const fullSession: SessionAdmin = {
    id: 'session-1',
    ...makeSettingsDraft(),
    kiosk_config: undefined as unknown as SessionAdmin['kiosk_config'],
    engagement_config: null as unknown as SessionAdmin['engagement_config'],
    fields_config: {
      organization: { enabled: false, required: false, label: 'Org' },
    } as unknown as SessionAdmin['fields_config'],
    showcase_background: {
      image_data_url: 'data:image/png;base64,AA==',
      opacity: 50,
      scale: 100,
      x: 0,
      y: 0,
      rotation: 0,
      fit: 'cover',
    },
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-02T00:00:00Z',
    archived_at: '2026-01-03T00:00:00Z',
  };
  const draft = sessionToSettingsDraft(fullSession);
  assert.deepEqual(draft, makeSettingsDraft({
    fields_config: {
      ...DEFAULT_FIELDS_CONFIG,
      organization: { enabled: false, required: false, label: 'Org' },
    },
  }));
  assert.equal('id' in draft, false);
  assert.equal('updated_at' in draft, false);
  assert.equal('archived_at' in draft, false);
  assert.equal('showcase_background' in draft, false);
});

test('settings preparation validates, normalizes and returns only the changed Session fields', () => {
  const original = makeSettingsDraft();
  assert.deepEqual(prepareSessionSettings(original, original), { status: 'unchanged' });
  assert.deepEqual(
    prepareSessionSettings(original, { ...original, subtitle: '  December  ', pledge_statement: '  Join us  ' }),
    { status: 'unchanged' }
  );

  const ready = prepareSessionSettings(original, {
    ...original, title: '  New title  ',
    kiosk_config: { ...original.kiosk_config, unlock_pin: ' 1234 ' },
  });
  assert.deepEqual(ready, {
    status: 'ready',
    patch: { title: 'New title', kiosk_config: { unlock_pin: '1234' } },
  });

  const withExcess = {
    ...original,
    title: '  Updated title  ',
    id: 'session-1',
    updated_at: '2026-02-01T00:00:00Z',
    archived_at: '2026-02-02T00:00:00Z',
  } as SessionSettingsDraft;
  assert.deepEqual(prepareSessionSettings(original, withExcess), {
    status: 'ready',
    patch: { title: 'Updated title' },
  });
});

test('settings preparation rejects invalid title and nested configuration', () => {
  const original = makeSettingsDraft({ subtitle: '', pledge_statement: '', seed_color: '#4A3B8C' });
  assert.deepEqual(prepareSessionSettings(original, { ...original, title: '  ' }), {
    status: 'invalid', message: 'Event title is required',
  });
  assert.deepEqual(prepareSessionSettings(original, {
    ...original, kiosk_config: { ...DEFAULT_KIOSK_CONFIG, unlock_pin: '12' },
  }), {
    status: 'invalid', message: 'Unlock PIN must be 4 to 8 digits (or empty for long-press unlock)',
  });
  assert.deepEqual(prepareSessionSettings(original, {
    ...original, engagement_config: { ...DEFAULT_ENGAGEMENT_CONFIG, goal_target: 0 },
  }), {
    status: 'invalid', message: 'Goal target must be at least 5',
  });
  assert.deepEqual(prepareSessionSettings(original, {
    ...original, engagement_config: { ...DEFAULT_ENGAGEMENT_CONFIG, keepsake_headline: '   ' },
  }), {
    status: 'invalid', message: 'Keepsake headline is required',
  });
});

test('settings save sends only fields edited since the loaded draft', () => {
  const original = {
    title: 'Town hall', subtitle: 'December',
    kiosk_config: { lock_enabled: true, unlock_pin: '1234' },
    engagement_config: { goal_enabled: true, goal_target: 10 },
  };
  const draft = { ...original, kiosk_config: { ...original.kiosk_config, lock_enabled: false } };
  const patch = dirtySessionSettings(original, draft);
  assert.deepEqual(patch, { kiosk_config: { lock_enabled: false } });
  assert.deepEqual(updateSessionSchema.parse(patch), patch);
});
