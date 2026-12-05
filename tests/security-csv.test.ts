import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { escapeCsvCell, generateCsv } from '@/lib/exports';
import type { PledgeRecord } from '@/lib/types';

describe('CSV formula injection protection', () => {
  it('neutralizes formula prefixes while preserving quotes/comma escaping', () => {
    assert.equal(escapeCsvCell('=1+1'), "'=1+1");
    assert.equal(escapeCsvCell('@SUM(1+1)'), "'@SUM(1+1)");
    assert.equal(escapeCsvCell('\t=CMD()'), "'\t=CMD()");
    assert.equal(escapeCsvCell('\r=1+1'), '"\'\r=1+1"');
    assert.equal(escapeCsvCell(' =1+1'), "' =1+1");
    assert.equal(escapeCsvCell("\t=CMD|' /C calc'!A0"), "'\t=CMD|' /C calc'!A0");
    assert.equal(escapeCsvCell("+cmd|' /C calc'!A0"), "'+cmd|' /C calc'!A0");
    assert.equal(escapeCsvCell('+1+1'), "'+1+1");
    assert.equal(escapeCsvCell("-2+3+cmd|' /C calc'!A0"), "'-2+3+cmd|' /C calc'!A0");
    assert.equal(
      escapeCsvCell('=HYPERLINK("http://evil.com","Click")'),
      `"'=HYPERLINK(""http://evil.com"",""Click"")"`
    );
    // Multiline smuggling after signed digit must still be neutralized
    assert.equal(escapeCsvCell('+1\n=CMD()'), `"'+1\n=CMD()"`);
  });

  it('preserves international phone numbers, plain numbers, and ordinary text untouched', () => {
    assert.equal(escapeCsvCell('Jane Doe'), 'Jane Doe');
    assert.equal(escapeCsvCell('Acme Corp'), 'Acme Corp');
    assert.equal(escapeCsvCell('Excited to pledge!'), 'Excited to pledge!');
    assert.equal(escapeCsvCell('+63 917 555 0192'), '+63 917 555 0192');
    assert.equal(escapeCsvCell('+1 (555) 123-4567'), '+1 (555) 123-4567');
    assert.equal(escapeCsvCell('+44-20-7946-0958'), '+44-20-7946-0958');
    assert.equal(escapeCsvCell('-42.5'), '-42.5');
  });

  it('generateCsv emits UTF-8 BOM, sanitizes dangerous attendee fields, and preserves valid phone & SVG', () => {
    const pledge: PledgeRecord = {
      id: 'abcdef12-3456-7890-abcd-ef1234567890',
      session_id: 'sess0001',
      name: '=cmd|calc',
      organization: '+1+2',
      email: 'guest@example.com',
      phone: '+63 917 555 0192',
      message: '@SUM(A1:A2)',
      signature_svg: '<svg></svg>',
      signature_strokes: {
        width: 200,
        height: 100,
        viewBox: '0 0 200 100',
        paths: ['M 10 10 L 50 50'],
      },
      is_hidden: false,
      moderation_status: 'approved',
      created_at: '2026-12-05T12:00:00.000Z',
    };

    const csv = generateCsv([pledge]).toString('utf8');
    assert.ok(csv.startsWith('\uFEFF'), 'Expected UTF-8 BOM');
    assert.ok(csv.includes("'=cmd|calc"), 'Expected name formula neutralized');
    assert.ok(csv.includes("'+1+2"), 'Expected organization formula neutralized');
    assert.ok(csv.includes("'@SUM(A1:A2)"), 'Expected message formula neutralized');
    assert.ok(csv.includes('+63 917 555 0192'), 'Expected international phone preserved');
    assert.ok(!csv.includes("'+63 917 555 0192"), 'Did not expect quote prefix on phone');
    assert.ok(csv.includes('<svg '), 'Expected standalone signature SVG column intact');
  });
});
