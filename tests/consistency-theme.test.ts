import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { getSessionThemeStorageKey, resolveSessionTheme } from '@/lib/live-session/theme';

describe('Session-scoped showcase and kiosk theme resolution', () => {
  it('generates distinct storage keys per sessionId', () => {
    const keyA = getSessionThemeStorageKey('sessA');
    const keyB = getSessionThemeStorageKey('sessB');
    assert.notEqual(keyA, keyB);
    assert.ok(keyA.includes('sessA'));
    assert.ok(keyB.includes('sessB'));
  });

  it('uses defaultTheme on initial load when no local override exists', () => {
    assert.deepEqual(
      resolveSessionTheme({
        defaultTheme: 'light',
        previousDefaultTheme: null,
        storedOverride: null,
      }),
      { nextMode: 'light', clearOverride: false }
    );

    assert.deepEqual(
      resolveSessionTheme({
        defaultTheme: 'dark',
        previousDefaultTheme: null,
        storedOverride: null,
      }),
      { nextMode: 'dark', clearOverride: false }
    );
  });

  it('respects a local session override on initial reload', () => {
    assert.deepEqual(
      resolveSessionTheme({
        defaultTheme: 'light',
        previousDefaultTheme: null,
        storedOverride: 'dark',
      }),
      { nextMode: 'dark', clearOverride: false }
    );
  });

  it('preserves local override during periodic resync or settings save when default_theme did not change', () => {
    assert.deepEqual(
      resolveSessionTheme({
        defaultTheme: 'light',
        previousDefaultTheme: 'light',
        storedOverride: 'dark',
      }),
      { nextMode: 'dark', clearOverride: false }
    );
  });

  it('applies updated default_theme and clears override when admin switches default_theme live', () => {
    assert.deepEqual(
      resolveSessionTheme({
        defaultTheme: 'dark',
        previousDefaultTheme: 'light',
        storedOverride: 'light',
      }),
      { nextMode: 'dark', clearOverride: true }
    );
  });
});
