import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  DEFAULT_ENGAGEMENT_CONFIG,
  DEFAULT_FIELDS_CONFIG,
  DEFAULT_KIOSK_CONFIG,
  FIELDS_CONFIG_KEYS,
} from '@/lib/types';
import { DEFAULT_PLEDGE_STATEMENT, SESSION_PRESETS } from '@/lib/session-config';
import {
  WALL_WIZARD_PRESET_CARDS,
  WALL_WIZARD_STEPS,
  WALL_WIZARD_STEP_META,
  buildWizardReviewSummary,
  getNextWizardStep,
  getPreviousWizardStep,
  getWizardStepIndex,
  resolveEffectivePreviewMode,
  validateWizardStep,
  type WallWizardDraft,
} from '@/lib/wall-wizard';

function makeDraft(overrides?: Partial<WallWizardDraft>): WallWizardDraft {
  return {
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

describe('Wall creation wizard steps, validation, and review summary', () => {
  it('defines ordered wizard steps, preview defaults, and preset cards', () => {
    assert.deepEqual(WALL_WIZARD_STEPS, ['basics', 'style', 'guests', 'review']);
    assert.deepEqual(
      WALL_WIZARD_STEP_META.map((s) => s.id),
      [...WALL_WIZARD_STEPS]
    );
    assert.deepEqual(
      WALL_WIZARD_STEP_META.map((s) => s.defaultPreview),
      ['wall', 'wall', 'kiosk', 'wall']
    );
    for (const meta of WALL_WIZARD_STEP_META) {
      assert.ok(meta.shortLabel.trim().length > 0);
      assert.ok(meta.title.trim().length > 0);
      assert.ok(meta.description.trim().length > 0);
    }

    assert.equal(getWizardStepIndex('basics'), 0);
    assert.equal(getWizardStepIndex('review'), 3);
    assert.equal(getPreviousWizardStep('basics'), null);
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

  it('validates step inputs and points errors back to the guests step', () => {
    const valid = makeDraft();
    for (const step of WALL_WIZARD_STEPS) {
      assert.deepEqual(validateWizardStep(step, valid), { ok: true });
    }

    const badPin = makeDraft({
      kiosk_config: { ...DEFAULT_KIOSK_CONFIG, lock_enabled: true, unlock_pin: '12' },
    });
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
    assert.equal(classicSummary.length, 4);
    assert.deepEqual(
      classicSummary.map((c) => c.step),
      ['basics', 'style', 'guests', 'guests']
    );
    assert.match(classicSummary[0].items.join(' '), /Community Pledge Wall/);
    assert.match(classicSummary[1].items.join(' '), /Classic/);
    assert.match(classicSummary[1].items.join(' '), /Paper cards/);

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

    const basicsText = galaSummary[0].items.join(' ');
    const styleText = galaSummary[1].items.join(' ');
    const kioskText = galaSummary[2].items.join(' ');
    const safetyText = galaSummary[3].items.join(' ');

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
    assert.doesNotMatch(noNameSummary[2].items[0], /Full Name/);
    assert.match(noNameSummary[2].items[0], /Guest Form: Signature, Organization \/ Role/);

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
    assert.equal(signatureOnlySummary[2].items[0], 'Guest Form: Signature only');
  });
});
