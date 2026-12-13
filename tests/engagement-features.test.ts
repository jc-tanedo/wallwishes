import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_ENGAGEMENT_CONFIG,
  computeCollagePlacements,
  computeGoalProgress,
  computeMilestoneThresholds,
  detectCrossedMilestone,
  engagementConfigSchema,
  formatHashtag,
  normalizeEngagementConfig,
} from '@/lib/engagement';
import {
  DEFAULT_FIELDS_CONFIG,
  createSessionSchema,
  sessionBackupSchema,
} from '@/lib/types';

describe('Engagement config, hashtags, goal milestones, and collage layout', () => {
  it('provides safe defaults and validates engagementConfigSchema', () => {
    assert.equal(DEFAULT_ENGAGEMENT_CONFIG.keepsake_enabled, true);
    assert.equal(DEFAULT_ENGAGEMENT_CONFIG.goal_enabled, false);
    assert.equal(DEFAULT_ENGAGEMENT_CONFIG.goal_target, 100);
    assert.equal(DEFAULT_ENGAGEMENT_CONFIG.milestones_enabled, true);
    assert.equal(DEFAULT_ENGAGEMENT_CONFIG.wall_layout, 'grid');
    assert.equal(DEFAULT_ENGAGEMENT_CONFIG.show_message_ticker, false);

    assert.equal(engagementConfigSchema.safeParse(DEFAULT_ENGAGEMENT_CONFIG).success, true);
    assert.equal(
      engagementConfigSchema.safeParse({
        ...DEFAULT_ENGAGEMENT_CONFIG,
        goal_target: 5,
        wall_layout: 'collage',
      }).success,
      true
    );
    assert.equal(
      engagementConfigSchema.safeParse({
        ...DEFAULT_ENGAGEMENT_CONFIG,
        goal_target: 4,
      }).success,
      false
    );
    assert.equal(
      engagementConfigSchema.safeParse({
        ...DEFAULT_ENGAGEMENT_CONFIG,
        goal_target: 100_001,
      }).success,
      false
    );
    assert.equal(
      engagementConfigSchema.safeParse({
        ...DEFAULT_ENGAGEMENT_CONFIG,
        wall_layout: 'mosaic',
      }).success,
      false
    );

    assert.deepEqual(normalizeEngagementConfig(null), DEFAULT_ENGAGEMENT_CONFIG);
  });

  it('defaults old and new sessions to Classic and retains Corkboard independently of layout', () => {
    assert.equal(createSessionSchema.parse({}).engagement_config.wall_style, 'classic');
    assert.equal(normalizeEngagementConfig({ wall_layout: 'collage' }).wall_style, 'classic');
    const saved = engagementConfigSchema.parse({ wall_style: 'corkboard', wall_layout: 'collage' });
    assert.equal(normalizeEngagementConfig(saved).wall_style, 'corkboard');
    assert.equal(saved.wall_layout, 'collage');
    assert.equal(engagementConfigSchema.safeParse({ wall_style: 'unknown' }).success, false);
  });

  it('normalizes event hashtags consistently', () => {
    assert.equal(formatHashtag('Summit2026'), '#Summit2026');
    assert.equal(formatHashtag('##EarthDay'), '#EarthDay');
    assert.equal(formatHashtag('  '), '');
    assert.equal(formatHashtag('  #Green Future 2026  '), '#GreenFuture2026');
  });

  it('computes goal progress and detects milestone crossings accurately', () => {
    const config = normalizeEngagementConfig({
      goal_enabled: true,
      goal_target: 100,
      milestones_enabled: true,
    });

    assert.deepEqual(computeGoalProgress(50, config), {
      enabled: true,
      current: 50,
      target: 100,
      ratio: 0.5,
      percent: 50,
      reached: false,
    });
    assert.deepEqual(computeGoalProgress(130, config), {
      enabled: true,
      current: 130,
      target: 100,
      ratio: 1,
      percent: 100,
      reached: true,
    });

    assert.deepEqual(computeMilestoneThresholds(100), [25, 50, 75, 100]);

    assert.deepEqual(detectCrossedMilestone(24, 25, config), {
      count: 25,
      target: 100,
      percent: 25,
      isGoalReached: false,
    });
    assert.deepEqual(detectCrossedMilestone(99, 100, config), {
      count: 100,
      target: 100,
      percent: 100,
      isGoalReached: true,
    });
    assert.equal(detectCrossedMilestone(25, 26, config), null);
    assert.equal(
      detectCrossedMilestone(24, 25, { ...config, goal_enabled: false }),
      null
    );
    assert.equal(
      detectCrossedMilestone(24, 25, { ...config, milestones_enabled: false }),
      null
    );
  });

  it('generates deterministic bounded collage placements', () => {
    const a = computeCollagePlacements(['p1', 'p2', 'p3', 'p4'], 2, 2);
    const b = computeCollagePlacements(['p1', 'p2', 'p3', 'p4'], 2, 2);
    assert.deepEqual(a, b);
    assert.equal(a.length, 4);

    for (const item of a) {
      assert.ok(item.leftPercent >= 5 && item.leftPercent <= 95);
      assert.ok(item.topPercent >= 5 && item.topPercent <= 95);
      assert.ok(item.rotationDeg >= -7 && item.rotationDeg <= 7);
      assert.ok(item.scale >= 0.9 && item.scale <= 1.1);
    }
  });

  it('defaults engagement_config on createSessionSchema and keeps legacy backups valid', () => {
    const parsed = createSessionSchema.parse({});
    assert.deepEqual(parsed.engagement_config, DEFAULT_ENGAGEMENT_CONFIG);

    const legacyBackup = {
      format: 'wallwishes-session',
      version: 1,
      session: {
        title: 'Old Backup',
        fields_config: DEFAULT_FIELDS_CONFIG,
      },
      pledges: [
        {
          name: 'Guest',
          paths: ['M 0 0 L 10 10'],
          created_at: '2026-12-01T00:00:00.000Z',
          is_hidden: false,
        },
      ],
    };
    assert.equal(sessionBackupSchema.safeParse(legacyBackup).success, true);
  });
});
