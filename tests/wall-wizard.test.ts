import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { WallWizardPreview } from '@/components/WallWizardPreview';
import {
  DEFAULT_ENGAGEMENT_CONFIG,
  DEFAULT_FIELDS_CONFIG,
  DEFAULT_KIOSK_CONFIG,
  FIELDS_CONFIG_KEYS,
} from '@/lib/types';
import { DEFAULT_PLEDGE_STATEMENT, SESSION_PRESETS } from '@/lib/session-config';
import { DEFAULT_REVIEW_PROMPT, DEFAULT_REVIEW_TITLE } from '../src/lib/review';
import {
  WALL_WIZARD_PRESET_CARDS,
  WALL_WIZARD_STEPS,
  WALL_WIZARD_STEP_META,
  buildWizardReviewSummary,
  applyWizardPreset,
  getNextWizardStep,
  getPreviousWizardStep,
  getWizardStepIndex,
  resolveEffectivePreviewMode,
  switchWizardSubmissionType,
  validateWizardStep,
  type WallWizardDraft,
  type WizardPreviewMode,
} from '@/lib/wall-wizard';

function makeDraft(overrides?: Partial<WallWizardDraft>): WallWizardDraft {
  return {
    submission_type: 'illustration',
    review_animation: 'living-typography',
    title: '',
    subtitle: '',
    pledge_statement: DEFAULT_PLEDGE_STATEMENT,
    logo_data_url: null,
    seed_color: '#4A3B8C',
    default_theme: 'light',
    floating_signatures: true,
    show_showcase_header: false,
    show_pledge_names: true,
    require_moderation: false,
    kiosk_config: { ...DEFAULT_KIOSK_CONFIG },
    engagement_config: { ...DEFAULT_ENGAGEMENT_CONFIG },
    fields_config: {
      name: { ...DEFAULT_FIELDS_CONFIG.name },
      organization: { ...DEFAULT_FIELDS_CONFIG.organization },
      email: { ...DEFAULT_FIELDS_CONFIG.email },
      phone: { ...DEFAULT_FIELDS_CONFIG.phone },
      message: { ...DEFAULT_FIELDS_CONFIG.message },
    },
    ...overrides,
  };
}

function renderPreview(draft: WallWizardDraft, previewMode: WizardPreviewMode) {
  return renderToStaticMarkup(createElement(WallWizardPreview, {
    draft, previewMode, onPreviewModeChange: () => {},
  }));
}

it('offers Replay only in the wall preview for both illustrations and reviews', () => {
  for (const draft of [makeDraft(), switchWizardSubmissionType(makeDraft(), 'textarea')]) {
    const replay = /<button[^>]*aria-label="Replay [^"]*"/;
    assert.ok(replay.test(renderPreview(draft, 'wall')), draft.submission_type);
    assert.ok(!replay.test(renderPreview(draft, 'kiosk')));
  }
});

it('idle preview preserves default, custom and deliberately blank kiosk subtitles', () => {
  for (const draft of [makeDraft(), switchWizardSubmissionType(makeDraft(), 'textarea')]) {
    const preview = (attract_subtext: string) => renderPreview({
      ...draft, kiosk_config: { ...draft.kiosk_config, attract_enabled: true, attract_subtext },
    }, 'attract');
    const subtitle = draft.kiosk_config.attract_subtext;
    assert.ok(preview(subtitle).includes(subtitle));
    assert.ok(preview('Come say hello').includes('Come say hello'));
    for (const blank of ['', '   ']) {
      const markup = preview(blank);
      assert.ok(markup.includes(draft.kiosk_config.attract_headline));
      assert.ok(!markup.includes(subtitle), draft.submission_type);
    }
  }
});

describe('Wall creation wizard steps, validation, and review summary', () => {
  it('switches submission mode while converting only untouched defaults and preserving fields', () => {
    const fields = {
      ...makeDraft().fields_config,
      message: { enabled: true, required: true, label: 'Custom note' },
    };
    const starting = makeDraft({
      title: 'Community Pledge Wall',
      pledge_statement: DEFAULT_PLEDGE_STATEMENT,
      kiosk_config: {
        ...DEFAULT_KIOSK_CONFIG,
        attract_headline: 'Tap to Sign the Pledge Wall',
        attract_subtext: 'Custom attract copy',
      },
      engagement_config: {
        ...DEFAULT_ENGAGEMENT_CONFIG,
        goal_label: 'Custom goal',
        keepsake_headline: 'I signed the pledge wall!',
      },
      fields_config: fields,
    });

    const review = switchWizardSubmissionType(starting, 'textarea');
    assert.equal(review.submission_type, 'textarea');
    assert.equal(review.title, 'Community Review Wall');
    assert.equal(review.pledge_statement, DEFAULT_REVIEW_PROMPT);
    assert.equal(review.kiosk_config.attract_headline, 'Share Your Review');
    assert.equal(review.kiosk_config.attract_subtext, 'Custom attract copy');
    assert.equal(review.engagement_config.goal_label, 'Custom goal');
    assert.equal(review.engagement_config.keepsake_headline, 'I shared a review!');
    assert.deepEqual(review.fields_config, fields);

    const custom = switchWizardSubmissionType({
      ...review,
      title: 'My custom title',
      pledge_statement: 'My custom prompt',
      kiosk_config: { ...review.kiosk_config, attract_headline: 'My invitation' },
      engagement_config: {
        ...review.engagement_config,
        goal_label: 'My goal',
        keepsake_headline: 'My keepsake',
      },
    }, 'illustration');
    assert.equal(custom.title, 'My custom title');
    assert.equal(custom.pledge_statement, 'My custom prompt');
    assert.equal(custom.kiosk_config.attract_headline, 'My invitation');
    assert.equal(custom.engagement_config.goal_label, 'My goal');
    assert.equal(custom.engagement_config.keepsake_headline, 'My keepsake');
    assert.deepEqual(custom.fields_config, fields);
  });
  it('defines ordered wizard steps, preview defaults, and preset cards', () => {
    assert.deepEqual(WALL_WIZARD_STEPS, ['mode', 'basics', 'style', 'guests', 'review']);
    assert.deepEqual(
      WALL_WIZARD_STEP_META.map((s) => s.id),
      [...WALL_WIZARD_STEPS]
    );
    assert.deepEqual(
      WALL_WIZARD_STEP_META.map((s) => s.defaultPreview),
      ['wall', 'wall', 'wall', 'kiosk', 'wall']
    );
    for (const meta of WALL_WIZARD_STEP_META) {
      assert.ok(meta.shortLabel.trim().length > 0);
      assert.ok(meta.title.trim().length > 0);
      assert.ok(meta.description.trim().length > 0);
    }

    assert.equal(WALL_WIZARD_STEP_META[0].shortLabel, 'Mode');
    assert.deepEqual(WALL_WIZARD_STEP_META.map(step => step.index), [0, 1, 2, 3, 4]);
    assert.equal(getWizardStepIndex('basics'), 1);
    assert.equal(getWizardStepIndex('review'), 4);
    assert.equal(getPreviousWizardStep('mode'), null);
    assert.equal(getNextWizardStep('mode'), 'basics');
    assert.equal(getPreviousWizardStep('basics'), 'mode');
    assert.equal(getPreviousWizardStep('style'), 'basics');
    assert.equal(getNextWizardStep('basics'), 'style');
    assert.equal(getNextWizardStep('guests'), 'review');
    assert.equal(getNextWizardStep('review'), null);

    assert.deepEqual(FIELDS_CONFIG_KEYS, ['name', 'organization', 'email', 'phone', 'message']);
    assert.deepEqual(DEFAULT_FIELDS_CONFIG.name, {
      enabled: true,
      required: false,
      label: 'Full Name',
    });

    assert.equal(resolveEffectivePreviewMode('attract', true), 'attract');
    assert.equal(resolveEffectivePreviewMode('attract', false), 'kiosk');
    assert.equal(resolveEffectivePreviewMode('wall', false), 'wall');
    assert.equal(resolveEffectivePreviewMode('kiosk', true), 'kiosk');

    assert.deepEqual(
      WALL_WIZARD_PRESET_CARDS.map((p) => p.id),
      Object.keys(SESSION_PRESETS)
    );
    for (const card of WALL_WIZARD_PRESET_CARDS) {
      assert.ok(card.label.trim().length > 0);
      assert.ok(card.description.trim().length > 0);
    }
  });

  it('summarizes a review wall separately from its optional guest fields', () => {
    const draft = makeDraft({
      submission_type: 'textarea',
      review_animation: 'living-typography',
      fields_config: {
        ...makeDraft().fields_config,
        name: { enabled: false, required: false, label: 'Full Name' },
        message: { enabled: true, required: false, label: 'Extra note' },
      },
    });
    const mode = buildWizardReviewSummary(draft).find(section => section.step === 'mode');
    assert.match(mode!.items.join(' '), /Written review.*Living Typography/);
    const basics = buildWizardReviewSummary(draft).find(({ heading }) => heading === 'Event Basics');
    const kiosk = buildWizardReviewSummary(draft).find(({ heading }) => heading === 'Guest Kiosk');
    assert.ok(basics?.items.some((item) => item.includes(DEFAULT_REVIEW_TITLE)));
    assert.ok(basics?.items.some((item) => item.includes(DEFAULT_REVIEW_PROMPT)));
    assert.ok(kiosk?.items.some((item) => item.includes('Written review') && item.includes('Extra note')));
    assert.ok(!kiosk?.items.some((item) => item.includes('Signature')));
    const summary = buildWizardReviewSummary(draft).flatMap(section => section.items).join(' ');
    assert.doesNotMatch(summary, /signer|signature|floating ink/i);
  });

  it('validates step inputs and points errors back to the guests step', () => {
    const valid = makeDraft();
    for (const step of WALL_WIZARD_STEPS) {
      assert.deepEqual(validateWizardStep(step, valid), { ok: true });
    }

    const badPin = makeDraft({
      kiosk_config: { ...DEFAULT_KIOSK_CONFIG, lock_enabled: true, unlock_pin: '12' },
    });
    assert.equal(validateWizardStep('mode', badPin).ok, true);
    assert.equal(validateWizardStep('basics', badPin).ok, true);
    assert.equal(validateWizardStep('style', badPin).ok, true);
    const pinGuests = validateWizardStep('guests', badPin);
    assert.equal(pinGuests.ok, false);
    if (!pinGuests.ok) assert.equal(pinGuests.targetStep, 'guests');
    const pinReview = validateWizardStep('review', badPin);
    assert.equal(pinReview.ok, false);
    if (!pinReview.ok) assert.equal(pinReview.targetStep, 'guests');

    const badGoal = makeDraft({
      engagement_config: { ...DEFAULT_ENGAGEMENT_CONFIG, goal_enabled: true, goal_target: 2 },
    });
    const goalRes = validateWizardStep('guests', badGoal);
    assert.equal(goalRes.ok, false);
    if (!goalRes.ok) assert.equal(goalRes.targetStep, 'guests');

    const blankField = makeDraft({
      fields_config: {
        ...DEFAULT_FIELDS_CONFIG,
        organization: { enabled: true, required: false, label: '   ' },
      },
    });
    const fieldRes = validateWizardStep('review', blankField);
    assert.equal(fieldRes.ok, false);
    if (!fieldRes.ok) assert.equal(fieldRes.targetStep, 'guests');

    const blankName = makeDraft({
      fields_config: {
        ...makeDraft().fields_config,
        name: { enabled: true, required: false, label: '  ' },
      },
    });
    const blankNameRes = validateWizardStep('guests', blankName);
    assert.equal(blankNameRes.ok, false);
    if (!blankNameRes.ok) assert.equal(blankNameRes.targetStep, 'guests');

    const disabledBlankName = makeDraft({
      fields_config: {
        ...makeDraft().fields_config,
        name: { enabled: false, required: false, label: '  ' },
      },
    });
    assert.deepEqual(validateWizardStep('guests', disabledBlankName), { ok: true });
  });

  it('builds plain-English review cards reflecting classic, themed styles, intake, and safety', () => {
    const classicSummary = buildWizardReviewSummary(
      makeDraft({
        floating_signatures: false,
        title: '',
      })
    );
    assert.equal(classicSummary.length, 5);
    assert.deepEqual(
      classicSummary.map((c) => c.step),
      ['mode', 'basics', 'style', 'guests', 'guests']
    );
    assert.match(classicSummary[1].items.join(' '), /Community Pledge Wall/);
    assert.match(classicSummary[2].items.join(' '), /Classic/);
    assert.match(classicSummary[2].items.join(' '), /Paper cards/);

    const galaSummary = buildWizardReviewSummary(
      makeDraft({
        title: 'Annual Founders Gala',
        logo_data_url: 'data:image/png;base64,AAAA',
        default_theme: 'dark',
        require_moderation: true,
        kiosk_config: { ...DEFAULT_KIOSK_CONFIG, lock_enabled: true, unlock_pin: '4321' },
        engagement_config: {
          ...DEFAULT_ENGAGEMENT_CONFIG,
          wall_style: 'gala',
          wall_layout: 'collage',
          goal_enabled: true,
          goal_target: 250,
          show_message_ticker: true,
        },
        fields_config: {
          ...DEFAULT_FIELDS_CONFIG,
          organization: { enabled: true, required: false, label: 'Organization / Role' },
          message: { enabled: true, required: false, label: 'Personal Pledge Note' },
        },
      })
    );

    const basicsText = galaSummary[1].items.join(' ');
    const styleText = galaSummary[2].items.join(' ');
    const kioskText = galaSummary[3].items.join(' ');
    const safetyText = galaSummary[4].items.join(' ');

    assert.match(basicsText, /Annual Founders Gala/);
    assert.match(basicsText, /Custom logo uploaded/);
    assert.match(styleText, /Gala/);
    assert.match(styleText, /Gold sheen/);
    assert.match(styleText, /Collage/);
    assert.match(styleText, /Dark/);
    assert.match(kioskText, /Organization \/ Role/);
    assert.match(kioskText, /Personal Pledge Note/);
    assert.match(kioskText, /PIN lock/);
    assert.match(safetyText, /Pre-moderation/);
    assert.match(safetyText, /250/);
    assert.match(kioskText, /Full Name/);

    const noNameSummary = buildWizardReviewSummary(
      makeDraft({
        fields_config: {
          ...makeDraft().fields_config,
          name: { enabled: false, required: false, label: 'Full Name' },
          organization: { enabled: true, required: false, label: 'Organization / Role' },
          email: { enabled: false, required: false, label: 'Email Address' },
          phone: { enabled: false, required: false, label: 'Phone Number' },
          message: { enabled: false, required: false, label: 'Personal Pledge Note' },
        },
      })
    );
    assert.doesNotMatch(noNameSummary[3].items[0], /Full Name/);
    assert.match(noNameSummary[3].items[0], /Guest Form: Signature, Organization \/ Role/);

    const signatureOnlySummary = buildWizardReviewSummary(
      makeDraft({
        fields_config: {
          name: { enabled: false, required: false, label: 'Full Name' },
          organization: { enabled: false, required: false, label: 'Organization / Role' },
          email: { enabled: false, required: false, label: 'Email Address' },
          phone: { enabled: false, required: false, label: 'Phone Number' },
          message: { enabled: false, required: false, label: 'Personal Pledge Note' },
        },
      })
    );
    assert.equal(signatureOnlySummary[3].items[0], 'Guest Form: Signature only');
  });
});

it('applying a preset keeps review labels and custom wording while changing the event settings', () => {
  const review = switchWizardSubmissionType(makeDraft(), 'textarea');
  const keynote = applyWizardPreset(review, 'keynote');
  assert.equal(keynote.kiosk_config.attract_enabled, true);
  assert.equal(keynote.require_moderation, true);
  assert.equal(keynote.kiosk_config.attract_headline, 'Share Your Review');
  assert.equal(keynote.kiosk_config.attract_subtext, 'Add your review to the live event wall.');
  assert.equal(keynote.engagement_config.goal_label, 'Reviews');
  assert.equal(keynote.engagement_config.keepsake_headline, 'I shared a review!');
  const custom = applyWizardPreset({
    ...review,
    kiosk_config: { ...review.kiosk_config, attract_headline: 'Welcome', attract_subtext: 'Tell us more' },
    engagement_config: { ...review.engagement_config, goal_label: 'Feedback', keepsake_headline: 'My story' },
  }, 'goal');
  assert.equal(custom.engagement_config.goal_enabled, true);
  assert.equal(custom.kiosk_config.attract_headline, 'Welcome');
  assert.equal(custom.kiosk_config.attract_subtext, 'Tell us more');
  assert.equal(custom.engagement_config.goal_label, 'Feedback');
  assert.equal(custom.engagement_config.keepsake_headline, 'My story');
  assert.equal(applyWizardPreset(makeDraft(), 'keynote').kiosk_config.attract_headline, 'Tap to Sign the Pledge Wall');
});

it('previews wall colors independently from kiosk artwork, text and actions', () => {
  const logo = 'data:image/png;base64,AAAA';
  const background = 'data:image/jpeg;base64,BBBB';
  const draft = makeDraft({
    submission_type: 'textarea',
    kiosk_config: { ...DEFAULT_KIOSK_CONFIG, logo_data_url: logo, background_data_url: background, attract_enabled: true,
      heading: 'Cinema kiosk', welcome_text: 'Tell your story', submit_label: 'Send it', background_color: '#AABBCC',
      surface_color: '#FAFAFA', text_color: '#234567', accent_color: '#667788' },
    engagement_config: { ...DEFAULT_ENGAGEMENT_CONFIG, board_color: '#001122', card_color: '#222244', ink_color: '#EEEEDD', accent_color: '#FF8041' },
  });
  const wall = renderPreview(draft, 'wall');
  for (const value of ['#001122', '#222244', '#EEEEDD', '#FF8041']) assert.ok(wall.includes(value), value);
  for (const value of [logo, background, 'Cinema kiosk', 'Send it']) assert.ok(!wall.includes(value), value);
  for (const mode of ['kiosk', 'attract'] as const) {
    const preview = renderPreview(draft, mode);
    for (const value of [logo, background, 'Cinema kiosk', 'Tell your story', '#AABBCC', '#234567', '#667788']) assert.ok(preview.includes(value), value);
  }
  assert.ok(renderPreview(draft, 'kiosk').includes('Send it'));
});

it('summarizes a custom Classic card even when the previous preference was floating ink', () => {
  const draft = makeDraft({ engagement_config: { ...DEFAULT_ENGAGEMENT_CONFIG, card_color: '#FFFFFF' } });
  const style = buildWizardReviewSummary(draft).find(row => row.step === 'style')!;
  assert.match(style.items.join(' '), /Paper cards/);
});

it('keeps floating signatures legible on a custom dark Classic board', () => {
  const draft = makeDraft({ engagement_config: { ...DEFAULT_ENGAGEMENT_CONFIG, board_color: '#050505' } });
  assert.match(renderPreview(draft, 'wall'), /stroke="#FFFFFF" stroke-width="2.3"/);
});

it('counts reviews in the review wall preview header and pledges in illustration mode', () => {
  const draft = makeDraft({ show_showcase_header: true });
  assert.match(renderPreview(draft, 'wall'), /4 Pledges/);
  const review = switchWizardSubmissionType(draft, 'textarea');
  assert.ok(renderPreview(review, 'wall').includes('4 Reviews'));
});
