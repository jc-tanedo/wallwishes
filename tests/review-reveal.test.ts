import assert from 'node:assert/strict';
import test from 'node:test';
import { buildReviewReveal, nextReviewScrollTop } from '@/lib/review-reveal';
import { REVIEW_ANIMATIONS, type ReviewAnimation } from '@/lib/review';

const reveal = (text: string, animation: ReviewAnimation = REVIEW_ANIMATIONS[0]) => buildReviewReveal(text, animation, 5);

test('all seven reveal plans preserve exact text, including whitespace and grapheme sequences', () => {
  const source = '  Well, that\'s lovely! 🎉\nA second line…  ';
  for (const animation of REVIEW_ANIMATIONS) {
    const plan = reveal(source, animation);
    assert.equal(plan.segments.map(({ text }) => text).join(''), source, animation);
    assert.ok(plan.segments.every(({ delay, duration }) => delay >= 0 && duration > 0));
  }
});

test('punctuation and closing quotes do not stagger text past the planned duration', () => {
  const source = 'Really!" Then?\' Yes…\u201d And, finally.';
  for (const animation of REVIEW_ANIMATIONS) {
    const plan = reveal(source, animation);
    const last = plan.segments.at(-1)!;
    assert.ok(last.delay + last.duration <= plan.duration, `${animation}: ${last.delay + last.duration} > ${plan.duration}`);
    assert.ok(plan.landingDelay >= last.delay + last.duration, animation);
    assert.ok(plan.attributionDelay >= plan.landingDelay, animation);
  }
});

test('400-character reviews are complete, bounded, and allocate time to readable text', () => {
  const source = 'An extraordinary experience that made every moment feel welcoming and memorable. '.repeat(5).slice(0, 400);
  for (const animation of REVIEW_ANIMATIONS) {
    const plan = reveal(source, animation);
    assert.equal(plan.segments.map(({ text }) => text).join(''), source, animation);
    assert.ok(plan.duration >= 15 && plan.duration <= 24, `${animation}: ${plan.duration}`);
    assert.ok(plan.segments.length <= 400, animation);
    const last = plan.segments.at(-1)!;
    assert.ok(last.delay + last.duration <= plan.duration, animation);
    assert.ok(plan.attributionDelay <= plan.duration, animation);
  }
});

test('long unbroken words remain intact while grouping limits independent motion chunks', () => {
  const source = `${'extraordinary'.repeat(24)}!  Good.`;
  for (const animation of REVIEW_ANIMATIONS) {
    const plan = reveal(source, animation);
    assert.equal(plan.segments.map(({ text }) => text).join(''), source, animation);
    if (animation !== 'typewriter') assert.ok(plan.segments.length < 80, `${animation}: ${plan.segments.length}`);
  }
});

test('spotlight duration remains the minimum and invalid values have a safe fallback', () => {
  assert.equal(buildReviewReveal('Hi.', 'living-typography', 12).duration, 12);
  assert.ok(buildReviewReveal('Hi.', 'living-typography', Number.NaN).duration >= 4.5);
});

test('kinetic emphasis targets individual words, and dense reviews can be read in overlapping pages', () => {
  const plan = reveal('I love this event!', 'kinetic');
  assert.ok(plan.segments.some(segment => segment.text.trim() === 'love'));
  assert.equal(nextReviewScrollTop(0, 300, 700), 240);
  assert.equal(nextReviewScrollTop(240, 300, 700), 400);
  assert.equal(nextReviewScrollTop(400, 300, 700), null);
  assert.equal(nextReviewScrollTop(0, 300, 290), null);
});
