import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { renderSvgToPng } from '@/lib/exports';
import { buildKeepsakeCardSvg } from '@/lib/keepsake';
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
  it('renders branded 1080x1350 SVG with hashtag, signature, name, organization, and message', () => {
    const svg = buildKeepsakeCardSvg(makeSession(), makePledge(), 'light');

    assert.ok(svg.includes('width="1080" height="1350"'));
    assert.ok(svg.includes('Official Event Supporter'));
    assert.ok(svg.includes('#ClimatePledge26'));
    assert.ok(svg.includes('<path d="M 10 10 L 90 60" fill="#111827" />'));
    assert.ok(svg.includes('Green Grid Lab'));
    assert.ok(svg.includes('Switching 100% of our offices to renewables!'));
    // XML escaping check
    assert.ok(svg.includes('Climate Pledge Summit &amp; &lt;Expo&gt;'));
    assert.ok(svg.includes('ELENA &lt;ROSTOVA&gt;'));
  });

  it('omits signer name when show_pledge_names is false', () => {
    const svg = buildKeepsakeCardSvg(
      makeSession({ show_pledge_names: false }),
      makePledge({ name: 'Private Signer' }),
      'light'
    );
    assert.equal(svg.includes('PRIVATE SIGNER'), false);
    assert.equal(svg.includes('Private Signer'), false);
    assert.equal(svg.includes('Green Grid Lab'), true);
  });

  it('rasterizes cleanly to 1080px PNG in both light and dark modes', () => {
    const session = makeSession();
    const pledge = makePledge();

    const lightPng = renderSvgToPng(buildKeepsakeCardSvg(session, pledge, 'light'), 1080);
    const darkPng = renderSvgToPng(buildKeepsakeCardSvg(session, pledge, 'dark'), 1080);

    assert.deepEqual([...lightPng.subarray(0, 4)], [0x89, 0x50, 0x4e, 0x47]);
    assert.deepEqual([...darkPng.subarray(0, 4)], [0x89, 0x50, 0x4e, 0x47]);
  });
});
