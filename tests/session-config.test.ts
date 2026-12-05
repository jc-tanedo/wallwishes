import assert from 'node:assert/strict';
import test from 'node:test';
import { dirtySessionSettings, SESSION_NUMBER_SETTINGS } from '@/lib/session-config';
import { createSessionSchema, updateSessionSchema } from '@/lib/types';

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
