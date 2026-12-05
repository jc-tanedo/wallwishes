import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_KIOSK_CONFIG,
  isKioskLocked,
  kioskConfigSchema,
  normalizeKioskConfig,
  verifyKioskPin,
} from '@/lib/session-config';

describe('Kiosk lock mode and attract screen config', () => {
  it('provides safe defaults in DEFAULT_KIOSK_CONFIG', () => {
    assert.deepEqual(DEFAULT_KIOSK_CONFIG, {
      lock_enabled: false,
      unlock_pin: '',
      attract_enabled: false,
      attract_idle_seconds: 45,
      attract_headline: 'Tap to Sign the Pledge Wall',
      attract_subtext: 'Add your signature to the live event wall.',
    });
  });

  it('validates unlock_pin and attract_idle_seconds in kioskConfigSchema', () => {
    assert.equal(
      kioskConfigSchema.safeParse({ ...DEFAULT_KIOSK_CONFIG, unlock_pin: '' }).success,
      true
    );
    assert.equal(
      kioskConfigSchema.safeParse({ ...DEFAULT_KIOSK_CONFIG, unlock_pin: '2468' }).success,
      true
    );
    assert.equal(
      kioskConfigSchema.safeParse({ ...DEFAULT_KIOSK_CONFIG, unlock_pin: '12345678' }).success,
      true
    );

    assert.equal(
      kioskConfigSchema.safeParse({ ...DEFAULT_KIOSK_CONFIG, unlock_pin: '12' }).success,
      false
    );
    assert.equal(
      kioskConfigSchema.safeParse({ ...DEFAULT_KIOSK_CONFIG, unlock_pin: 'abcd' }).success,
      false
    );
    assert.equal(
      kioskConfigSchema.safeParse({ ...DEFAULT_KIOSK_CONFIG, unlock_pin: '123456789' }).success,
      false
    );

    assert.equal(
      kioskConfigSchema.safeParse({ ...DEFAULT_KIOSK_CONFIG, attract_idle_seconds: 15 }).success,
      true
    );
    assert.equal(
      kioskConfigSchema.safeParse({ ...DEFAULT_KIOSK_CONFIG, attract_idle_seconds: 300 }).success,
      true
    );
    assert.equal(
      kioskConfigSchema.safeParse({ ...DEFAULT_KIOSK_CONFIG, attract_idle_seconds: 10 }).success,
      false
    );
    assert.equal(
      kioskConfigSchema.safeParse({ ...DEFAULT_KIOSK_CONFIG, attract_idle_seconds: 301 }).success,
      false
    );
  });

  it('normalizes missing or partial kiosk configs safely', () => {
    assert.deepEqual(normalizeKioskConfig(null), DEFAULT_KIOSK_CONFIG);
    assert.deepEqual(normalizeKioskConfig(undefined), DEFAULT_KIOSK_CONFIG);
    assert.deepEqual(normalizeKioskConfig({ lock_enabled: true, unlock_pin: '4321' }), {
      ...DEFAULT_KIOSK_CONFIG,
      lock_enabled: true,
      unlock_pin: '4321',
    });
  });

  it('evaluates lock state and verifies PINs accurately', () => {
    const lockedWithPin = normalizeKioskConfig({ lock_enabled: true, unlock_pin: '2468' });
    assert.equal(isKioskLocked(lockedWithPin, false), true);
    assert.equal(isKioskLocked(lockedWithPin, true), false);
    assert.equal(isKioskLocked(DEFAULT_KIOSK_CONFIG, false), false);

    assert.equal(verifyKioskPin(lockedWithPin, '2468'), true);
    assert.equal(verifyKioskPin(lockedWithPin, ' 2468 '), true);
    assert.equal(verifyKioskPin(lockedWithPin, '0000'), false);
    assert.equal(verifyKioskPin(lockedWithPin, ''), false);

    const lockedNoPin = normalizeKioskConfig({ lock_enabled: true, unlock_pin: '' });
    assert.equal(verifyKioskPin(lockedNoPin, ''), true);
  });
});
