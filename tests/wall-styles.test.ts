import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { WALL_STYLES } from '@/lib/engagement';
import { getWallStyle, getWallStyleAnimation, getWallStyleCardPresentation } from '@/lib/wall-styles';

function hexLuminance(hex: string): number {
  const clean = hex.replace('#', '');
  const r = Number.parseInt(clean.slice(0, 2), 16) / 255;
  const g = Number.parseInt(clean.slice(2, 4), 16) / 255;
  const b = Number.parseInt(clean.slice(4, 6), 16) / 255;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

describe('Wall style registry, SVG safety, and animations', () => {
  const themedStyles = WALL_STYLES.filter((s) => s !== 'classic');

  it('returns null for classic and complete specs for every themed style', () => {
    assert.equal(getWallStyle('classic'), null);
    assert.equal(getWallStyle(undefined), null);

    for (const style of themedStyles) {
      const spec = getWallStyle(style);
      assert.ok(spec, `Expected style spec for ${style}`);
      assert.equal(spec.id, style);
      assert.ok(spec.label.length > 0);
      assert.ok(spec.boardBackground.startsWith('url("data:image/svg+xml,'));
      assert.ok(spec.cardBackground('pledge-1').startsWith('url("data:image/svg+xml,'));
      assert.ok(typeof spec.tilt('pledge-1') === 'number');
      assert.ok(spec.inkColor.startsWith('#'));
      assert.ok(spec.nameColor.startsWith('#'));
      assert.ok(spec.subTextColor.startsWith('#'));
      assert.ok(spec.footerColor.startsWith('#'));
      assert.ok(spec.boardTextColor.startsWith('#'));
      assert.ok(spec.boardSubTextColor.startsWith('#'));
      assert.ok(spec.poster.maxCardWidth > 0);
    }
  });

  it('keeps the review area inside the artwork for each themed wall', () => {
    for (const style of themedStyles) {
      const { left, top, right, bottom } = getWallStyle(style)!.reviewFrame;
      assert.ok(left >= 0 && right <= 300 && right - left >= 190, style);
      assert.ok(top >= 0 && bottom <= 250 && bottom - top >= 135, style);
      if (style === 'gala') {
        // The gold corner ornaments reach x=32/268 and y=32/218 in the SVG.
        assert.ok(left > 32 && right < 268 && top > 32 && bottom < 218);
      }
      if (style === 'plaques') assert.ok(top > 74);
      if (style === 'pegboard') assert.ok(top > 64);
      if (style === 'guestbook') assert.ok(right < 239);
    }
  });

  it('composes shared card presentation while preserving style-specific values', () => {
    const corkboard = getWallStyle('corkboard')!;
    assert.deepEqual(getWallStyleCardPresentation(corkboard, 'pledge-1', false), {
      background: corkboard.cardBackground('pledge-1'),
      tilt: corkboard.tilt('pledge-1'),
      inkColor: corkboard.inkColor,
      nameColor: corkboard.nameColor,
      subTextColor: corkboard.subTextColor,
      filter: corkboard.cardFilter,
      sigPadding: corkboard.sigPadding,
      labelPadding: corkboard.labelPadding,
    });
    const highlighted = getWallStyleCardPresentation(corkboard, 'pledge-1', true);
    assert.equal(highlighted.filter, corkboard.highlightFilter);
    assert.notEqual(highlighted.filter, corkboard.cardFilter);
    const gala = getWallStyleCardPresentation(getWallStyle('gala')!, 'pledge-1', false);
    assert.notEqual(gala.inkColor, corkboard.inkColor);
    assert.notEqual(gala.background, corkboard.cardBackground('pledge-1'));
  });

  it('defers and memoizes card background generation until background is read', () => {
    const corkboard = getWallStyle('corkboard')!;
    let backgroundCalls = 0;
    const spiedSpec = {
      ...corkboard,
      cardBackground(pledgeId: string) {
        backgroundCalls += 1;
        return corkboard.cardBackground(pledgeId);
      },
    };
    const presentation = getWallStyleCardPresentation(spiedSpec, 'pledge-1', false);
    void presentation.tilt;
    void presentation.inkColor;
    void presentation.nameColor;
    void presentation.subTextColor;
    void presentation.filter;
    void presentation.sigPadding;
    void presentation.labelPadding;
    assert.equal(backgroundCalls, 0);

    const first = presentation.background;
    assert.equal(backgroundCalls, 1);
    const second = presentation.background;
    assert.equal(second, first);
    assert.equal(backgroundCalls, 1);
  });

  it('produces valid board and card SVGs without XSS interpolation or duplicate defs IDs', () => {
    for (const style of themedStyles) {
      const spec = getWallStyle(style)!;
      const board = spec.boardSvg(1080, 0).trim();
      assert.ok(board.startsWith('<svg '), `${style} boardSvg should start with <svg`);
      assert.ok(board.endsWith('</svg>'), `${style} boardSvg should end with </svg>`);
      assert.match(board, new RegExp(`id="${style}"`));

      const taintedCard = spec.cardSvg('<script>alert(1)</script>', 0, 300, 250);
      assert.equal(taintedCard.includes('<script'), false, `${style} cardSvg leaked <script`);
      assert.equal(taintedCard.includes('alert(1)'), false, `${style} cardSvg leaked user text`);

      if (style === 'corkboard') {
        assert.match(taintedCard, /class="pinned-note"/);
      } else {
        assert.match(taintedCard, new RegExp(`class="wall-card wall-card-${style}"`));
      }

      const combinedCards =
        spec.cardSvg('pledge-1', 0, 300, 250) + '\n' + spec.cardSvg('pledge-2', 1, 300, 250);
      const ids = [...combinedCards.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]);
      assert.equal(
        new Set(ids).size,
        ids.length,
        `${style} produced duplicate SVG IDs across multiple cards: ${ids.join(', ')}`
      );
    }
  });

  it('uses light ink on dark-board styles and dark ink on light-card styles', () => {
    for (const darkStyle of ['gala', 'blueprint'] as const) {
      const spec = getWallStyle(darkStyle)!;
      assert.ok(hexLuminance(spec.inkColor) > 0.5, `${darkStyle} inkColor should be light`);
      assert.ok(hexLuminance(spec.footerColor) > 0.5, `${darkStyle} footerColor should be light`);
    }
    for (const lightStyle of ['corkboard', 'pegboard', 'guestbook', 'plaques'] as const) {
      const spec = getWallStyle(lightStyle)!;
      assert.ok(hexLuminance(spec.inkColor) < 0.25, `${lightStyle} inkColor should be dark`);
    }
  });

  it('provides distinct showcase animations and respects reducedMotion across all styles', () => {
    const pegAnim = getWallStyleAnimation('pegboard', false);
    assert.equal(pegAnim.transformOrigin, '50% 8%');
    assert.ok(Array.isArray(pegAnim.spotlightEnter.animate.rotate));
    assert.ok(Array.isArray(pegAnim.cardHighlight(1.5).rotate));

    const plaqueAnim = getWallStyleAnimation('plaques', false);
    assert.equal(plaqueAnim.transformOrigin, '50% 6%');
    assert.equal(plaqueAnim.signatureAnimation, 'calligraphy');
    assert.equal(plaqueAnim.ambientSway, true);
    assert.ok(Array.isArray(plaqueAnim.spotlightEnter.animate.rotate));
    assert.ok(Array.isArray(plaqueAnim.cardHighlight(-1.2).rotate));

    const guestbookAnim = getWallStyleAnimation('guestbook', false);
    assert.equal(guestbookAnim.signatureAnimation, 'calligraphy');

    const galaAnim = getWallStyleAnimation('gala', false);
    assert.equal(galaAnim.signatureAnimation, 'foil');
    assert.equal(galaAnim.overlayEffect, 'gold-sheen');

    const blueprintAnim = getWallStyleAnimation('blueprint', false);
    assert.equal(blueprintAnim.signatureAnimation, 'plotter');
    assert.equal(blueprintAnim.overlayEffect, 'blueprint-scan');

    for (const style of WALL_STYLES) {
      const reduced = getWallStyleAnimation(style, true);
      assert.equal(reduced.ambientSway, false, `${style} reducedMotion must disable ambientSway`);
      assert.equal(reduced.overlayEffect, 'none', `${style} reducedMotion must disable overlayEffect`);
      assert.equal(reduced.spotlightEnter.initial.x, undefined);
      assert.equal(reduced.spotlightEnter.initial.y, undefined);
      assert.equal(reduced.spotlightEnter.initial.rotate, undefined);
      assert.equal(reduced.spotlightEnter.animate.x, undefined);
      assert.equal(reduced.spotlightEnter.animate.y, undefined);
      assert.equal(reduced.spotlightEnter.animate.rotate, undefined);
      const hi = reduced.cardHighlight(2);
      assert.equal(hi.x, undefined);
      assert.equal(hi.y, undefined);
      assert.equal(Array.isArray(hi.rotate), false);
      assert.equal(Array.isArray(hi.scale), false);
    }
  });
});
