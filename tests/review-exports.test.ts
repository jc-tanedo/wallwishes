import { Resvg } from '@resvg/resvg-js';
import assert from 'node:assert/strict';
import test from 'node:test';
import JSZip from 'jszip';
import ExcelJS from 'exceljs';
import { createSessionSchema, toPublicSession, type PledgeRecord } from '@/lib/types';
import { generateCsv, generateExcel, generateWallPosterSvg, generateZipBundle, renderSvgToPng } from '@/lib/exports';
import { buildPledgeDownloadFilename, buildReviewSvg } from '@/lib/review-svg';
import { buildKeepsakeCardSvg } from '@/lib/keepsake';

const session = toPublicSession({
  ...createSessionSchema.parse({ submission_type: 'textarea', title: 'Review board', show_pledge_names: false }),
  id: 'reviews01', created_at: '2026-01-01T00:00:00.000Z', updated_at: '2026-01-01T00:00:00.000Z', archived_at: null, showcase_background: null,
});
const review: PledgeRecord = {
  id: 'review1', session_id: session.id, name: '<Hidden>', organization: null, email: null, phone: null,
  message: null, review_text: '<script>alert("bad")</script> — A wonderful experience!', rating: 5,
  signature_svg: '', signature_strokes: { width: 800, height: 320, viewBox: '0 0 800 320', paths: [] },
  is_hidden: false, moderation_status: 'approved', created_at: '2026-01-01T00:00:00.000Z',
};

test('review artwork escapes text and wraps text, rating, and long unbroken content', () => {
  const art = buildReviewSvg(`${review.review_text}\n${'r'.repeat(90)}`, 5, { width: 360, height: 640 });
  assert.match(art, /&lt;script&gt;/);
  assert.doesNotMatch(art, /<script>/);
  assert.equal(art.match(/<path\b/g)?.length, 5);
  assert.match(art, /rrr/);
});

test('review artwork fits every character of a 400-character review into a narrow, short tile', () => {
  const fullReview = `界🙂${'u'.repeat(397)}`;
  const art = buildReviewSvg(fullReview, 4, { width: 280, height: 210, compact: true });
  const renderedText = [...art.matchAll(/<text\b[^>]*>([\s\S]*?)<\/text>/g)]
    .map((match) => match[1])
    .join('');
  const decodedText = renderedText
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'").replace(/&amp;/g, '&');
  assert.equal(fullReview.length, 400);
  assert.equal(decodedText.replace(/★/g, ''), fullReview);
  assert.doesNotMatch(art, /…|\.\.\./);
});

test('review download filenames respect the public name-visibility setting', () => {
  assert.equal(buildPledgeDownloadFilename({ name: '<Hidden>', id: 'review12345', showName: false, kind: 'review', format: 'svg' }), 'review-review.svg');
  assert.equal(buildPledgeDownloadFilename({ name: 'A Guest', id: 'review12345', showName: true, kind: 'review', format: 'png' }), 'a-guest-review.png');
});

test('review artwork omits rating marks when no rating is supplied', () => {
  const art = buildReviewSvg('A review without a score', null, { width: 360, height: 180 });
  assert.doesNotMatch(art, /<path\b/);
  assert.match(art, /A review without a/);
  assert.match(art, />score</);
});

test('illustration CSV keeps its legacy columns and embedded signature SVG', () => {
  const legacy = {
    ...review,
    review_text: null,
    rating: null,
    signature_svg: '<svg viewBox="0 0 10 10"><path d="M 1 1 L 9 9"/></svg>',
    signature_strokes: { width: 10, height: 10, viewBox: '0 0 10 10', paths: ['M 1 1 L 9 9'] },
  };
  const csv = generateCsv([legacy]).toString('utf8');
  const header = csv.replace(/^\uFEFF/, '').split(/\r\n/)[0];
  assert.equal(header, 'Index,ID,Name,Organization,Email,Phone,Message,Status,Submitted At,Signature SVG File,Signature SVG');
  assert.match(csv, /signatures.*svg/);
  assert.match(csv, /<svg/);
});

test('illustration Excel keeps its legacy column layout and embedded signature', async () => {
  const legacy = {
    ...review,
    review_text: null,
    rating: null,
    signature_strokes: { width: 10, height: 10, viewBox: '0 0 10 10', paths: ['M 1 1 L 9 9'] },
  };
  const workbook = new ExcelJS.Workbook();
  const buffer = await generateExcel({ ...session, submission_type: 'illustration' }, [legacy], { embedSignatures: true });
  await workbook.xlsx.load(buffer as unknown as ExcelJS.Buffer);
  const sheet = workbook.getWorksheet('Pledges')!;
  assert.deepEqual(
    Array.from({ length: 9 }, (_, index) => sheet.getRow(1).getCell(index + 1).value),
    ['#', 'Name', 'Organization / Role', 'Email', 'Phone', 'Message', 'Status', 'Submitted At', 'Signature']
  );
  assert.equal(workbook.model.media.length, 1);
});

test('CSV and poster exports keep review text and ratings without blank signatures or hidden names', () => {
  const csv = generateCsv([review]).toString('utf8');
  assert.match(csv, /<script>alert\(""bad""\)<\/script>/);
  assert.match(csv, /,5/);
  assert.match(csv, /reviews\/svg/);
  assert.doesNotMatch(csv, /<svg[^>]*viewBox/);
  const poster = generateWallPosterSvg(session, [review], 'light');
  assert.match(poster, /&lt;script&gt;/);
  assert.match(poster, /5 out of 5 stars/);
  assert.doesNotMatch(poster, /&lt;Hidden&gt;/);
});

test('review keepsake uses its review artwork and does not repeat a separate note', () => {
  const art = buildKeepsakeCardSvg(session, { ...review, message: 'Private note, not the review' });
  assert.match(art, /&lt;script&gt;/);
  assert.doesNotMatch(art, /Private note, not the review/);
  assert.doesNotMatch(art, /M 10 10 L 90 60/);
  assert.match(art, /OFFICIAL DIGITAL REVIEW/);
});

test('ZIP bundle includes rendered review SVG and PNG assets plus review data', async () => {
  const bundle = await generateZipBundle(session, [review]);
  const zip = await JSZip.loadAsync(bundle);
  assert.ok(zip.file('reviews/svg/001_hidden_review.svg'));
  assert.ok(Object.keys(zip.files).every(name => !name.includes('signature')));
  assert.ok(zip.file('reviews/png/001_hidden_review.png'));
  const csv = await zip.file('reviews.csv')!.async('string');
  assert.match(csv, /<script>/);
  const reviewPng = await zip.file('reviews/png/001_hidden_review.png')!.async('nodebuffer');
  assert.deepEqual([...reviewPng.subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const xlsx = new ExcelJS.Workbook();
  await xlsx.xlsx.load(await zip.file('reviews-with-art.xlsx')!.async('nodebuffer') as unknown as ExcelJS.Buffer);
  const sheet = xlsx.getWorksheet('Reviews')!;
  assert.equal(sheet.getRow(1).getCell(7).value, 'Review');
  assert.equal(sheet.getRow(1).getCell(8).value, 'Rating');
  assert.equal(sheet.getRow(2).getCell(7).value, review.review_text);
  assert.equal(sheet.getRow(2).getCell(8).value, 5);
  assert.equal(xlsx.model.media.length, 1);
  const manifest = await zip.file('session-info.json')!.async('string');
  assert.match(manifest, /"review_text": "<script>/);
  assert.match(manifest, /"rating": 5/);
});

test('legacy reviews with control characters remain exportable as artwork', async () => {
  const bundle = await generateZipBundle(session, [{ ...review, review_text: 'Great\u0001visit' }]);
  const zip = await JSZip.loadAsync(bundle);
  assert.match(await zip.file('reviews/svg/001_hidden_review.svg')!.async('string'), /Great.visit/u);
});

test('dense multiline reviews keep every line inside the artwork', () => {
  const text = 'a\n'.repeat(199) + 'z';
  for (const [width, height] of [[800, 320], [280, 100]]) {
    const svg = buildReviewSvg(text, 4, { width, height });
    const lines = [...svg.matchAll(/<text x="[^"]+" y="([^"]+)"[^>]*>([^<]*)<\/text>/g)];
    assert.ok(lines.every(([, y]) => Number(y) > 0 && Number(y) < height));
    assert.equal(lines.map(([, , line]) => line).join('').replace(/[\s★]/g, ''), 'a'.repeat(199) + 'z');
  }
});

test('PNG renders distinct non-Latin reviews using bundled fallback fonts', () => {
  const png = (text: string) => renderSvgToPng(buildReviewSvg(text, 4), 400);
  for (const [a, b] of [['非常满意', '服务很差'], ['あ', 'か'], ['한', '글'], ['ب', 'ج'], ['🙂', '😢']]) {
    assert.ok(!png(a).equals(png(b)), `Missing glyphs for ${a} and ${b}`);
  }
});

test('review CSV identifies the artwork column even before the first review', () => {
  for (const entries of [[], [review]]) {
    const header = generateCsv(entries, session).toString('utf8').split('\r\n')[0];
    assert.match(header, /Review SVG File,Review,Rating$/);
    assert.doesNotMatch(header, /Signature/);
  }
});

test('wide characters stay within the actual rendered review bounds', () => {
  for (const [width, height] of [[960, 480], [800, 320], [280, 100]]) {
    for (const text of ['W'.repeat(37), 'M'.repeat(400), 'WOW WOW WOW WOW WOW WOW WOW WOW', 'D'.repeat(90), 'm'.repeat(250)]) {
      const svg = buildReviewSvg(text, 4, { width, height });
      const renderer = new Resvg(svg, {
        font: { fontFiles: ['assets/fonts/Roboto-Bold.ttf'], loadSystemFonts: false, defaultFontFamily: 'Roboto' },
      });
      const box = renderer.getBBox()!;
      assert.ok(box.x >= 0 && box.x + box.width <= width, `${text.slice(0, 5)} spans ${box.x} to ${box.x + box.width} in ${width}px`);
      assert.ok(box.y >= 0 && box.y + box.height <= height);
    }
  }
});

test('one empty signature cannot change the illustration archive or break its file references', async () => {
  const blank = { ...review, review_text: null, rating: null };
  const signed = {
    ...blank, id: 'signed',
    signature_strokes: { ...blank.signature_strokes, paths: ['M 1 1 L 9 9'] },
  };
  const archive = await generateZipBundle({ ...session, submission_type: 'illustration' }, [blank, signed]);
  const zip = await JSZip.loadAsync(archive);
  const csv = await zip.file('pledges.csv')!.async('string');
  assert.match(csv, /Signature SVG File,Signature SVG/);
  assert.match(csv, /M 1 1 L 9 9/);
  const info = JSON.parse(await zip.file('session-info.json')!.async('string'));
  for (const row of info.pledges) {
    assert.ok(zip.file(row.svg_file));
    assert.ok(zip.file(row.png_file));
  }
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(await zip.file('pledges-with-signatures.xlsx')!.async('nodebuffer') as unknown as ExcelJS.Buffer);
  assert.equal(workbook.getWorksheet('Pledges')?.getCell('I1').value, 'Signature');
});
