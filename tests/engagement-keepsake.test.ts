import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { renderSvgToPng } from '@/lib/exports';
import {
  KEEPSAKE_HEIGHT,
  KEEPSAKE_WIDTH,
  buildKeepsakeCardSvg,
} from '@/lib/keepsake';
import {
  DEFAULT_ENGAGEMENT_CONFIG,
  DEFAULT_FIELDS_CONFIG,
  DEFAULT_KIOSK_CONFIG,
  type PledgePublic,
  type SessionPublic,
} from '@/lib/types';

function makeSession(overrides?: Partial<SessionPublic>): SessionPublic {
  return {
    id: 'sess1234',
    title: 'Climate Pledge Summit & <Expo>',
    subtitle: 'Earth Action 2026',
    pledge_statement: 'One million greener choices together.',
    logo_data_url: null,
    seed_color: '#1B6B50',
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
    engagement_config: {
      ...DEFAULT_ENGAGEMENT_CONFIG,
      keepsake_enabled: true,
      keepsake_headline: 'Official Event Supporter',
      keepsake_hashtag: 'ClimatePledge26',
    },
    showcase_background: null,
    fields_config: DEFAULT_FIELDS_CONFIG,
    created_at: '2026-12-05T10:00:00.000Z',
    updated_at: '2026-12-05T14:00:00.000Z',
    archived_at: null,
    ...overrides,
  };
}

function makePledge(overrides?: Partial<PledgePublic>): PledgePublic {
  return {
    id: 'pledge-1',
    session_id: 'sess1234',
    name: 'Elena <Rostova>',
    organization: 'Green Grid Lab',
    message: 'Switching 100% of our offices to renewables!',
    signature_svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100"><path d="M 10 10 L 90 60" fill="#111827" /></svg>',
    signature_strokes: {
      width: 200,
      height: 100,
      viewBox: '0 0 200 100',
      paths: ['M 10 10 L 90 60'],
    },
    is_hidden: false,
    moderation_status: 'approved',
    created_at: '2026-12-05T14:30:00.000Z',
    ...overrides,
  };
}

describe('Digital Keepsake Card SVG and PNG rendering', () => {
  it('renders 1920x1080 16:9 ceremonial certificate SVG with escaped text and formatted date', () => {
    assert.equal(KEEPSAKE_WIDTH, 1920);
    assert.equal(KEEPSAKE_HEIGHT, 1080);
    assert.equal(KEEPSAKE_WIDTH / KEEPSAKE_HEIGHT, 16 / 9);

    const svg = buildKeepsakeCardSvg(makeSession(), makePledge(), 'light');

    assert.ok(svg.includes('width="1920" height="1080"'));
    assert.ok(svg.includes('viewBox="0 0 1920 1080"'));
    assert.ok(svg.includes('preserveAspectRatio="xMidYMid meet"'));
    assert.ok(svg.toUpperCase().includes('OFFICIAL EVENT SUPPORTER'));
    assert.ok(svg.includes('#ClimatePledge26'));
    assert.ok(svg.includes('<path d="M 10 10 L 90 60" fill="#111827" />'));
    assert.ok(svg.includes('Green Grid Lab'));
    assert.ok(svg.includes('Switching 100% of our offices to renewables!'));
    assert.ok(svg.includes('December 5, 2026'));
    // XML escaping check
    assert.ok(svg.includes('Climate Pledge Summit &amp; &lt;Expo&gt;'));
    assert.ok(svg.includes('ELENA &lt;ROSTOVA&gt;'));
  });

  it('omits signer name when show_pledge_names is false while keeping organization and message', () => {
    const svg = buildKeepsakeCardSvg(
      makeSession({ show_pledge_names: false }),
      makePledge({ name: 'Private Signer' }),
      'light'
    );
    assert.equal(svg.includes('PRIVATE SIGNER'), false);
    assert.equal(svg.includes('Private Signer'), false);
    assert.equal(svg.includes('Green Grid Lab'), true);
    assert.equal(svg.includes('Switching 100% of our offices to renewables!'), true);
  });

  it('rasterizes to exact 1920x1080 16:9 PNG across kiosk screen viewBoxes and light/dark themes', () => {
    const session = makeSession();
    const viewBoxes = ['0 0 320 200', '0 0 800 320', '0 0 3840 900'];

    for (const viewBox of viewBoxes) {
      const pledge = makePledge({
        signature_strokes: {
          width: 200,
          height: 100,
          viewBox,
          paths: ['M 10 10 L 90 60'],
        },
      });

      const lightSvg = buildKeepsakeCardSvg(session, pledge, 'light');
      const darkSvg = buildKeepsakeCardSvg(session, pledge, 'dark');

      assert.ok(lightSvg.includes('fill="#111827"'));
      assert.ok(darkSvg.includes('fill="#F5F3EE"'));
      assert.equal(darkSvg.includes('fill="#111827"'), false);

      for (const svg of [lightSvg, darkSvg]) {
        const png = renderSvgToPng(svg, KEEPSAKE_WIDTH);
        assert.deepEqual([...png.subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
        assert.equal(png.readUInt32BE(16), 1920);
        assert.equal(png.readUInt32BE(20), 1080);
      }
    }
  });

  it('embeds optional logo safely with XML-escaped href and maintains 1920x1080 PNG dimensions', () => {
    const logoSvg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><circle cx="20" cy="20" r="18" fill="#1B6B50"/></svg>';
    const rawLogoUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(logoSvg)}&marker=<test>`;
    const svg = buildKeepsakeCardSvg(
      makeSession({ logo_data_url: rawLogoUrl }),
      makePledge(),
      'light'
    );

    assert.ok(svg.includes('&amp;marker=&lt;test&gt;'));
    const png = renderSvgToPng(svg, KEEPSAKE_WIDTH);
    assert.deepEqual([...png.subarray(0, 4)], [0x89, 0x50, 0x4e, 0x47]);
    assert.equal(png.readUInt32BE(16), 1920);
    assert.equal(png.readUInt32BE(20), 1080);
  });
});
