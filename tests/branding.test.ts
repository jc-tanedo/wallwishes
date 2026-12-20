import assert from 'node:assert/strict';
import test from 'node:test';
import { createSessionSchema, sessionPatchSchema, sessionBackupSchema } from '@/lib/types';
import { normalizeEngagementConfig, WALL_STYLES } from '@/lib/engagement';
import { normalizeKioskConfig, prepareSessionSettings } from '@/lib/session-config';
import { getWallStyle } from '@/lib/wall-styles';
import { applyWizardPreset } from '@/lib/wall-wizard';

const colors = { board_color: '#001122', card_color: '#222244', ink_color: '#EEEEDD', accent_color: '#FF8041' };
const kiosk = { background_color: '#334433', surface_color: '#335544', text_color: '#FFFFFF', accent_color: '#FFFF88',
  background_data_url: 'data:image/webp;base64,AAAA', heading: 'Guest lounge', welcome_text: 'Share your favorite moment', submit_label: 'Send it', logo_data_url: 'data:image/png;base64,AAAA' };

test('wall and kiosk branding survive creation, storage, presets and backup separately', () => {
  const session = createSessionSchema.parse({ title: 'Party', engagement_config: colors, kiosk_config: kiosk });
  const backup = sessionBackupSchema.parse({ format: 'wallwishes-session', version: 1, session, pledges: [] });
  const preset = applyWizardPreset(session, 'standard');
  for (const [key, value] of Object.entries(colors)) {
    assert.equal(Reflect.get(normalizeEngagementConfig(backup.session.engagement_config), key), value);
    assert.equal(Reflect.get(preset.engagement_config, key), value);
  }
  for (const [key, value] of Object.entries(kiosk)) {
    assert.equal(Reflect.get(normalizeKioskConfig(backup.session.kiosk_config), key), value);
    assert.equal(Reflect.get(preset.kiosk_config, key), value);
  }
  const patch = prepareSessionSettings(session, { ...session, engagement_config: { ...session.engagement_config, card_color: null } });
  assert.deepEqual(patch, { status: 'ready', patch: { engagement_config: { card_color: null } } });
});

test('rejects invalid custom colors, unsafe logos and overlong button labels', () => {
  assert.equal(sessionPatchSchema.safeParse({ kiosk_config: { background_data_url: 'https://example.com' } }).success, false);
  for (const invalid of ['red', '#ff', 'url(https://example.com)', '#123456"']) {
    assert.equal(sessionPatchSchema.safeParse({ engagement_config: { ink_color: invalid } }).success, false);
    assert.equal(sessionPatchSchema.safeParse({ kiosk_config: { background_color: invalid } }).success, false);
  }
  assert.equal(sessionPatchSchema.safeParse({ kiosk_config: { logo_data_url: 'data:text/html;base64,AAAA' } }).success, false);
  assert.equal(sessionPatchSchema.safeParse({ kiosk_config: { submit_label: 'A'.repeat(50) } }).success, false);
});

test('custom colors reach each themed SVG and live artwork without changing other sessions', () => {
  for (const style of WALL_STYLES) {
    if (style === 'classic') continue;
    const original = getWallStyle(style)!;
    const board = original.boardBackground;
    const themed = getWallStyle(style, colors)!;
    assert.ok(themed.boardSvg(900).includes(colors.board_color), style);
    assert.ok(themed.boardBackground.includes(encodeURIComponent(colors.board_color)), style);
    const card = themed.cardSvg('a', 1, 300, 250);
    assert.ok(card.includes(colors.card_color) && card.includes(colors.accent_color), style);
    assert.ok(themed.cardBackground('a').includes(encodeURIComponent(colors.card_color)));
    assert.equal(themed.nameColor, colors.ink_color);
    assert.equal(themed.inkColor, colors.ink_color);
    assert.equal(getWallStyle(style)!.boardBackground, board);
    assert.equal(getWallStyle(style, { card_color: null }), original);
  }
});

test('editing kiosk branding and resetting one wall color persist through a database backup', async t => {
  const { createTestSessionCore } = await import('@/lib/session-core');
  const core = await createTestSessionCore();
  t.after(() => core.close());
  const { session, adminToken } = await core.createSession(createSessionSchema.parse({
    title: 'Movie night', engagement_config: colors, kiosk_config: { ...kiosk, unlock_pin: '1234' },
  }));
  const admin = core.admin(session.id, { token: adminToken });
  await admin.updateSession({ kiosk_config: { heading: 'Foyer' }, engagement_config: { card_color: null } });
  const backup = await core.superAdmin.exportBackup(session.id);
  const restored = await core.superAdmin.importBackup(sessionBackupSchema.parse(backup));
  const live = await core.public.getSession(restored.session.id);
  assert.equal(live?.engagement_config.card_color, null);
  assert.equal(live?.engagement_config.ink_color, colors.ink_color);
  assert.equal(live?.kiosk_config.heading, 'Foyer');
  assert.equal(live?.kiosk_config.background_data_url, kiosk.background_data_url);
  assert.equal(live?.kiosk_config.logo_data_url, kiosk.logo_data_url);
  assert.equal(Object.hasOwn(live!.kiosk_config, 'unlock_pin'), false);
});

test('a session can save an event logo, kiosk logo and kiosk backdrop together', async () => {
  const { readRouteJson } = await import('@/lib/route-guard');
  const image = 'data:image/png;base64,' + 'A'.repeat(2_400_000);
  const request = new Request('http://localhost/api/sessions', {
    method: 'POST',
    body: JSON.stringify({ logo_data_url: image, kiosk_config: { logo_data_url: image, background_data_url: image } }),
  });
  const result = await readRouteJson(request, 'session');
  assert.equal(result.ok, true);
});

test('Classic entries and their spotlights keep ink readable on the selected surface', async () => {
  const { classicSurface, canFloat } = await import('@/lib/branding');
  const darkBoard = { board_color: '#000000', ink_color: '#FFFFFF' };
  assert.equal(classicSurface(darkBoard, true), '#000000');
  assert.equal(classicSurface({ board_color: '#203040' }, true), '#203040');
  assert.equal(classicSurface({ ink_color: '#FFFFFF' }, false), '#000000');
  assert.equal(classicSurface({ ...darkBoard, card_color: '#341212' }, true), '#341212');
  assert.equal(classicSurface({}, false), undefined);
  assert.equal(canFloat({ wall_style: 'gala' }), false);
  assert.equal(canFloat({ wall_style: 'classic', card_color: '#000000' }), false);
  assert.equal(canFloat({ wall_style: 'classic', card_color: null }), true);
});

test('kiosk previews show the selected rating accent and shield attract text over custom backgrounds', async () => {
  const { kioskPresentation } = await import('@/lib/branding');
  assert.deepEqual(kioskPresentation({}), { rating: undefined, panel: false });
  assert.deepEqual(kioskPresentation(kiosk), { rating: '#FFFF88', panel: true });
  assert.equal(kioskPresentation({ background_data_url: kiosk.background_data_url }).panel, true);
  assert.equal(kioskPresentation({ background_color: '#222222' }).panel, true);
});
