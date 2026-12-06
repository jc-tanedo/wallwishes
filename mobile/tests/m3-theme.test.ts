import assert from 'node:assert/strict';
import test from 'node:test';
import { buildM3Palette, DEFAULT_M3_SEED_COLOR } from '@/lib/m3-theme';

const REQUIRED_ROLES = [
  'primary',
  'onPrimary',
  'primaryContainer',
  'onPrimaryContainer',
  'secondary',
  'secondaryContainer',
  'onSecondaryContainer',
  'tertiary',
  'surface',
  'surfaceContainerLowest',
  'surfaceContainerLow',
  'surfaceContainer',
  'surfaceContainerHigh',
  'onSurface',
  'onSurfaceVariant',
  'outline',
  'outlineVariant',
  'error',
  'errorContainer',
  'onError',
  'onErrorContainer',
] as const;

const HEX_COLOR_RE = /^#[0-9a-f]{6}$/i;

test('buildM3Palette generates valid Material 3 hex colors for light and dark modes', () => {
  const light = buildM3Palette('#1B6B50', 'light');
  const dark = buildM3Palette('#1B6B50', 'dark');

  for (const role of REQUIRED_ROLES) {
    assert.match(light[role], HEX_COLOR_RE, `light.${role} should be #rrggbb`);
    assert.match(dark[role], HEX_COLOR_RE, `dark.${role} should be #rrggbb`);
  }

  assert.notEqual(light.surface, dark.surface);
  assert.notEqual(light.onSurface, dark.onSurface);
  assert.equal(light.seedColor, '#1B6B50');
  assert.equal(light.mode, 'light');
  assert.equal(dark.mode, 'dark');
});

test('buildM3Palette safely falls back to #4A3B8C on malformed seed input', () => {
  const baseline = buildM3Palette(DEFAULT_M3_SEED_COLOR, 'light');

  for (const malformed of ['', 'not-a-hex', '#123', 'rgb(1,2,3)', '#ZZZZZZ']) {
    const palette = buildM3Palette(malformed, 'light');
    assert.equal(palette.seedColor, '#4A3B8C');
    assert.deepEqual(palette, baseline);
  }
});
