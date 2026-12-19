import assert from 'node:assert/strict';
import test from 'node:test';
import { createPledgeSchema, createSessionSchema, sessionBackupSchema, sessionPatchSchema } from '@/lib/types';
import { buildReviewReveal } from '@/lib/review-reveal';
import { createEmptySignature } from '@/lib/signature';

test('new review walls choose review-specific defaults while legacy sessions stay illustrations', () => {
  assert.equal(createSessionSchema.parse({}).submission_type, 'illustration');
  assert.equal(createSessionSchema.parse({ submission_type: 'textarea' }).submission_type, 'textarea');
  const wall = createSessionSchema.parse({ submission_type: 'textarea' });
  assert.equal(wall.title, 'Community Review Wall');
  assert.equal(wall.pledge_statement, 'How was your experience? Share a review below.');
  assert.equal(wall.review_animation, 'living-typography');
  assert.equal(createSessionSchema.parse({ submission_type: 'textarea', title: 'Community Pledge Wall' }).title, 'Community Pledge Wall');
  assert.equal(createSessionSchema.parse({ submission_type: 'textarea', title: 'Custom title', pledge_statement: 'Custom review question' }).pledge_statement, 'Custom review question');
});

test('submission mode and reveal cannot be changed in session update payloads', () => {
  assert.equal(sessionPatchSchema.safeParse({ title: 'Renamed' }).success, true);
  assert.equal(sessionPatchSchema.safeParse({ submission_type: 'textarea' }).success, false);
  assert.equal(sessionPatchSchema.safeParse({ review_animation: 'typewriter' }).success, false);
});

test('a review must be nonempty, bounded, and separate from rating and illustration paths', () => {
  const review = createPledgeSchema.safeParse({ review_text: ' A review ', rating: 5 });
  assert.equal(review.success, true);
  if (review.success) assert.deepEqual(review.data.paths, []);
  assert.equal(createPledgeSchema.safeParse({ review_text: '   ' }).success, false);
  assert.equal(createPledgeSchema.safeParse({ review_text: 'a'.repeat(401) }).success, false);
  assert.equal(createPledgeSchema.safeParse({ review_text: 'A review', paths: ['M 1 1 L 2 2'] }).success, false);
  assert.equal(createPledgeSchema.safeParse({ rating: 5, paths: ['M 1 1 L 2 2'] }).success, false);
  assert.equal(createPledgeSchema.safeParse({ review_text: 'A review', rating: 6 }).success, false);
  assert.equal(createPledgeSchema.safeParse({ paths: ['M 1 1 L 2 2'] }).success, true);
  assert.equal(createPledgeSchema.safeParse({}).success, false);
});

test('review reveal preserves all words and scales spotlight time for longer copy', () => {
  const short = buildReviewReveal('Wonderful! Thanks for everything.', 'living-typography', 5);
  const longText = 'word '.repeat(76).trim();
  const long = buildReviewReveal(longText, 'living-typography', 5);
  assert.equal(short.segments.map(({ text }) => text).join(''), 'Wonderful! Thanks for everything.');
  assert.equal(long.segments.map(({ text }) => text).join(''), longText);
  assert.ok(long.duration > short.duration);
  assert.ok(long.duration <= 24);
  for (const animation of ['living-typography', 'typewriter', 'handwritten', 'kinetic', 'ink-bloom', 'sticky-note', 'constellation'] as const) {
    assert.equal(buildReviewReveal('A, review!', animation, 5).segments.map(({ text }) => text).join(''), 'A, review!');
  }
});

test('reviews have an explicit empty-ink representation for signature-only legacy viewers', () => {
  assert.deepEqual(createEmptySignature(), {
    svg: '',
    strokeData: { width: 800, height: 320, viewBox: '0 0 800 320', paths: [] },
  });
});

test('review and illustration backups must match their immutable wall mode', () => {
  const signature = ['M 1 1 L 2 2'];
  const backup = {
    format: 'wallwishes-session', version: 1,
    session: { title: 'Wall' },
    pledges: [{ name: 'A', paths: signature, created_at: '2026-12-19T10:00:00Z', is_hidden: false }],
  };
  assert.equal(sessionBackupSchema.safeParse(backup).success, true);
  assert.equal(sessionBackupSchema.safeParse({ ...backup, session: { title: 'Wall', submission_type: 'textarea' } }).success, false);
  assert.equal(sessionBackupSchema.safeParse({ ...backup, session: { title: 'Wall', submission_type: 'textarea' }, pledges: [{ ...backup.pledges[0], paths: [], review_text: 'Nice' }] }).success, true);
});

test('submission and backup validation reject XML-invalid reviews while allowing Unicode and line breaks', () => {
  for (const review_text of ['a\u0001b', 'a\u0000b', 'a\ufffeb', 'a\ud800b', '好\t🙂\nGreat']) {
    const valid = review_text.startsWith('好');
    assert.equal(createPledgeSchema.safeParse({ review_text }).success, valid);
    assert.equal(sessionBackupSchema.safeParse({
      format: 'wallwishes-session', version: 1, session: { title: 'Wall', submission_type: 'textarea' },
      pledges: [{ review_text, created_at: '2026-12-19T10:00:00Z', is_hidden: false }],
    }).success, valid);
  }
});
