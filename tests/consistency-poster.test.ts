import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import { generateColorScheme } from 'm3-expressive-react';
import { generateWallPosterPdf, generateWallPosterPng, generateWallPosterSvg, generateZipBundle } from '@/lib/exports';
import { getWallStyle } from '@/lib/wall-styles';
import {
  DEFAULT_ENGAGEMENT_CONFIG,
  DEFAULT_FIELDS_CONFIG,
  DEFAULT_KIOSK_CONFIG,
  type PledgeRecord,
  type SessionPublic,
} from '@/lib/types';

const TINY_PNG_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

function makeSession(overrides?: Partial<SessionPublic>): SessionPublic {
  return {
    id: 'sess1234',
    title: 'Annual Leadership Summit',
    subtitle: 'Innovation Day',
    pledge_statement: 'Together we build a greener future.',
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
    ...overrides,
  };
}

function makePledge(index: number, overrides?: Partial<PledgeRecord>): PledgeRecord {
  return {
    id: `pledge-${index}`,
    session_id: 'sess1234',
    name: `Signer ${index}`,
    organization: `Org ${index}`,
    email: null,
    phone: null,
    message: null,
    signature_svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100"><path d="M 10 10 L 80 60" fill="#111827" /></svg>',
    signature_strokes: {
      width: 200,
      height: 100,
      viewBox: '0 0 200 100',
      paths: ['M 10 10 L 80 60'],
    },
    is_hidden: false,
    moderation_status: 'approved',
    created_at: `2026-12-05T12:0${index}:00.000Z`,
    ...overrides,
  };
}

function extractSvgHeight(svg: string): number {
  const match = svg.match(/\bheight="(\d+)"/);
  assert.ok(match, 'Expected height attribute on root <svg>');
  return Number(match[1]);
}

describe('Poster SVG and PNG consistency with showcase settings', () => {
  it('prints only visible pledges on pinned notes in both Corkboard layouts', async () => {
    const pledges = [makePledge(1), makePledge(2), makePledge(3, { is_hidden: true })];
    assert.doesNotMatch(generateWallPosterSvg(makeSession(), pledges, 'light'), /corkboard/);
    for (const wall_layout of ['grid', 'collage'] as const) {
      const session = makeSession({
        engagement_config: { ...DEFAULT_ENGAGEMENT_CONFIG, wall_layout, wall_style: 'corkboard' },
        show_pledge_names: false,
        floating_signatures: wall_layout === 'grid',
      });
      const svg = generateWallPosterSvg(session, pledges, 'dark');
      assert.match(svg, /id="corkboard"/);
      assert.equal(svg.match(/class="pinned-note"/g)?.length, 2);
      assert.match(svg, /Org 2/);
      assert.doesNotMatch(svg, /SIGNER|Org 3/);
      assert.ok(generateWallPosterPng(session, pledges, 'dark').length > 1000);
      assert.ok((await generateWallPosterPdf(session, pledges, 'light')).length > 1000);
    }
  });

  it('prints only visible pledges on themed cards across all new wall styles and layouts', async () => {
    const pledges = [makePledge(1), makePledge(2), makePledge(3, { is_hidden: true })];
    const newStyles = ['pegboard', 'guestbook', 'plaques', 'gala', 'blueprint'] as const;

    for (const wall_style of newStyles) {
      const styleSpec = getWallStyle(wall_style)!;
      for (const wall_layout of ['grid', 'collage'] as const) {
        const session = makeSession({
          engagement_config: { ...DEFAULT_ENGAGEMENT_CONFIG, wall_layout, wall_style },
          show_pledge_names: false,
          floating_signatures: wall_layout === 'grid',
        });
        const svg = generateWallPosterSvg(session, pledges, 'dark');
        assert.match(svg, new RegExp(`id="${wall_style}"`));
        assert.equal(
          svg.match(new RegExp(`class="wall-card wall-card-${wall_style}"`, 'g'))?.length,
          2,
          `Expected 2 cards for ${wall_style} (${wall_layout})`
        );
        assert.equal(
          svg.includes(`fill="${styleSpec.inkColor}"`),
          true,
          `Expected signature inkColor ${styleSpec.inkColor} for ${wall_style}`
        );
        assert.match(svg, /Org 2/);
        assert.doesNotMatch(svg, /SIGNER|Org 3/);

        const png = generateWallPosterPng(session, pledges, 'dark');
        assert.deepEqual([...png.subarray(0, 4)], [0x89, 0x50, 0x4e, 0x47]);

        const pdf = await generateWallPosterPdf(session, pledges, 'light');
        assert.equal(pdf.subarray(0, 5).toString(), '%PDF-');
      }
    }
  });

  it('respects show_showcase_header when toggled off vs on', () => {
    const pledges = [makePledge(1), makePledge(2)];
    const withoutHeader = generateWallPosterSvg(
      makeSession({ show_showcase_header: false }),
      pledges,
      'light'
    );
    const withHeader = generateWallPosterSvg(
      makeSession({ show_showcase_header: true }),
      pledges,
      'light'
    );

    assert.equal(withoutHeader.includes('id="headerGrad"'), false);
    assert.equal(withoutHeader.includes('Annual Leadership Summit'), false);
    assert.ok(extractSvgHeight(withoutHeader) < extractSvgHeight(withHeader));

    assert.equal(withHeader.includes('id="headerGrad"'), true);
    assert.equal(withHeader.includes('Annual Leadership Summit'), true);
    assert.equal(withHeader.includes('Innovation Day'), true);
    assert.equal(withHeader.includes('2 Pledges'), true);
  });

  it('respects floating_signatures in dark mode vs boxed paper cards', () => {
    const pledges = [makePledge(1)];
    const darkScheme = generateColorScheme({
      seedColor: '#4A3B8C',
      mode: 'dark',
      variant: 'expressive',
    });

    const floatingDark = generateWallPosterSvg(
      makeSession({ floating_signatures: true, show_showcase_header: false }),
      pledges,
      'dark'
    );
    assert.equal(floatingDark.includes('fill="#FFFFFF"'), false);
    assert.equal(floatingDark.includes('fill="#111827"'), false);
    assert.equal(floatingDark.includes(`<path d="M 10 10 L 80 60" fill="${darkScheme['on-surface']}" />`), true);

    const boxedDark = generateWallPosterSvg(
      makeSession({ floating_signatures: false, show_showcase_header: false }),
      pledges,
      'dark'
    );
    assert.equal(boxedDark.includes('fill="#FFFFFF"'), true);
    assert.equal(boxedDark.includes('<path d="M 10 10 L 80 60" fill="#111827" />'), true);
  });

  it('respects show_pledge_names while keeping organization visible', () => {
    const pledges = [makePledge(1, { name: 'Secret Guest', organization: 'Climate Action Group' })];

    const hiddenNames = generateWallPosterSvg(
      makeSession({ show_pledge_names: false }),
      pledges,
      'light'
    );
    assert.equal(hiddenNames.includes('SECRET GUEST'), false);
    assert.equal(hiddenNames.includes('Secret Guest'), false);
    assert.equal(hiddenNames.includes('Climate Action Group'), true);

    const shownNames = generateWallPosterSvg(
      makeSession({ show_pledge_names: true }),
      pledges,
      'light'
    );
    assert.equal(shownNames.includes('SECRET GUEST'), true);
    assert.equal(shownNames.includes('Climate Action Group'), true);
  });

  it('renders showcase_background transforms and rasterizes to PNG cleanly', () => {
    const pledges = [makePledge(1)];
    const sessionContain = makeSession({
      showcase_background: {
        image_data_url: TINY_PNG_DATA_URL,
        opacity: 40,
        x: 10,
        y: -5,
        rotation: 15,
        scale: 120,
        fit: 'contain',
      },
    });

    const svgContain = generateWallPosterSvg(sessionContain, pledges, 'dark');
    assert.equal(svgContain.includes('<clipPath id="posterBgClip">'), true);
    assert.equal(svgContain.includes('opacity="0.400"'), true);
    assert.equal(svgContain.includes('preserveAspectRatio="xMidYMid meet"'), true);
    assert.equal(svgContain.includes('rotate(15)'), true);
    assert.equal(svgContain.includes('scale(1.2000)'), true);
    assert.equal(svgContain.includes(TINY_PNG_DATA_URL), true);

    const svgCover = generateWallPosterSvg(
      makeSession({
        showcase_background: {
          image_data_url: TINY_PNG_DATA_URL,
          opacity: 50,
          x: 0,
          y: 0,
          rotation: 0,
          scale: 100,
          fit: 'cover',
        },
      }),
      pledges,
      'light'
    );
    assert.equal(svgCover.includes('preserveAspectRatio="xMidYMid slice"'), true);

    const png = generateWallPosterPng(sessionContain, pledges, 'dark');
    assert.ok(Buffer.isBuffer(png));
    assert.deepEqual([...png.subarray(0, 4)], [0x89, 0x50, 0x4e, 0x47]);
  });

  it('dynamically sizes columns like the live showcase unless fixedCols is given', () => {
    const pledges = [makePledge(1), makePledge(2)];
    const boxedSession = makeSession({
      grid_columns: 5,
      grid_rows: 3,
      floating_signatures: false,
      show_showcase_header: false,
    });

    const dynamicSvg = generateWallPosterSvg(boxedSession, pledges, 'light');
    // 2 columns across 1920px with padX=56, gapX=28 => cellWidth = (1920 - 112 - 28) / 2 = 890.0
    assert.equal(dynamicSvg.includes('width="890.0"'), true);

    const fixedColsSvg = generateWallPosterSvg(boxedSession, pledges, 'light', { fixedCols: 5 });
    // 5 columns across 1920px => cellWidth = (1920 - 112 - 112) / 5 = 339.2
    assert.equal(fixedColsSvg.includes('width="339.2"'), true);
  });
});

it('renders all visible signatures in the Collage layout in SVG and PDF', async () => {
  const session = makeSession({
    engagement_config: { ...DEFAULT_ENGAGEMENT_CONFIG, wall_layout: 'collage' },
  });
  const pledges = [makePledge(1), makePledge(2), makePledge(3, { moderation_status: 'pending' })];
  const svg = generateWallPosterSvg(session, pledges, 'light');
  assert.match(svg, /rotate\(-?\d+(?:\.\d+)?\)/);
  assert.match(svg, /SIGNER 2/);
  assert.doesNotMatch(svg, /SIGNER 3/);
  const pdf = await generateWallPosterPdf(session, pledges, 'light');
  assert.equal(pdf.subarray(0, 5).toString(), '%PDF-');
});

it('reports pending Pledges separately in bundle metadata', async () => {
  const zip = await JSZip.loadAsync(await generateZipBundle(makeSession(), [
    makePledge(1),
    makePledge(2, { moderation_status: 'pending', is_hidden: true }),
    makePledge(3, { moderation_status: 'rejected', is_hidden: true }),
    makePledge(4, { is_hidden: true }),
  ]));
  const info = JSON.parse(await zip.file('session-info.json')!.async('string'));
  assert.deepEqual(info.counts, { total: 4, visible: 1, pending: 1, hidden: 2 });
});

it('Session Export identifies downloadable output and rejects unknown formats', async () => {
  const { buildSessionExport } = await import('@/lib/exports');
  const session = makeSession();
  const csv = await buildSessionExport(session, [makePledge(1)], 'csv', 'light');
  assert.equal(csv?.filename, 'annual-leadership-summit-sess1234-pledges.csv');
  assert.equal(csv?.contentType, 'text/csv; charset=utf-8');
  assert.match(csv!.data.toString(), /Signer 1/);
  assert.equal(await buildSessionExport(session, [], 'invalid', 'light'), null);
});

it('renders organizer colors on Classic and framed review posters', () => {
  for (const wall_style of ['classic', 'gala'] as const) {
    const session = makeSession({ submission_type: 'textarea', engagement_config: { ...DEFAULT_ENGAGEMENT_CONFIG,
      wall_style, board_color: '#101222', card_color: '#272344', ink_color: '#FDFEFE', accent_color: '#FBA821' } });
    const poster = generateWallPosterSvg(session, [makePledge(1, { review_text: 'Beautiful!', rating: 5 })], 'light');
    for (const hex of ['#101222', '#272344', '#FDFEFE', '#FBA821']) assert.ok(poster.includes(hex), hex);
  }
});
