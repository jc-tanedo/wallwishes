import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_ENGAGEMENT_CONFIG,
  WALL_STYLES,
  WALL_STYLE_OPTIONS,
  computeCollagePlacements,
  computeGoalProgress,
  computeMilestoneThresholds,
  detectCrossedMilestone,
  engagementConfigSchema,
  formatHashtag,
  getWallStyleOption,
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

  it('defaults old and new sessions to Classic and supports all themed wall styles independently of layout', () => {
    assert.deepEqual(WALL_STYLES, [
      'classic',
      'corkboard',
      'pegboard',
      'guestbook',
      'plaques',
      'gala',
      'blueprint',
    ]);
    assert.deepEqual(
      WALL_STYLE_OPTIONS.map((option) => option.value),
      [...WALL_STYLES]
    );
    for (const option of WALL_STYLE_OPTIONS) {
      assert.ok(option.label.trim().length > 0);
      assert.ok(option.animationLabel.trim().length > 0);
      for (const key of ['board', 'boardBorder', 'card', 'cardBorder', 'ink', 'accent'] as const) {
        assert.match(option.preview[key], /^#[0-9a-fA-F]{6}$/);
      }
    }
    const animationLabels = new Set(WALL_STYLE_OPTIONS.map((option) => option.animationLabel));
    assert.equal(animationLabels.size, WALL_STYLE_OPTIONS.length);
    assert.equal(getWallStyleOption('gala').label, 'Gala');
    assert.equal(getWallStyleOption('blueprint').animationLabel, 'Plotter scan');
    assert.equal(getWallStyleOption(undefined).value, 'classic');
    assert.equal(getWallStyleOption('unknown' as never).value, 'classic');

    assert.equal(createSessionSchema.parse({}).engagement_config.wall_style, 'classic');
    assert.equal(normalizeEngagementConfig({ wall_layout: 'collage' }).wall_style, 'classic');

    for (const wall_style of WALL_STYLES) {
      const saved = engagementConfigSchema.parse({ wall_style, wall_layout: 'collage' });
      assert.equal(normalizeEngagementConfig(saved).wall_style, wall_style);
      assert.equal(saved.wall_layout, 'collage');
    }

    assert.equal(engagementConfigSchema.safeParse({ wall_style: 'unknown' }).success, false);
    assert.equal(
      normalizeEngagementConfig({ wall_style: 'unknown' as never }).wall_style,
      'classic'
    );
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

it('keeps rotated collage cards apart after a deletion, including highlighted cards and resizes', () => {
  for (const [width, height] of [[1440, 760], [390, 790], [2400, 540], [1808, 250]]) {
    for (const [cols, rows] of [[2, 4], [3, 2], [8, 6], [2, 1]]) {
      const ids = Array.from({ length: cols * rows }, (_, i) => 'review-' + i);
      for (let removed = 0; removed < ids.length; removed++) {
        const remaining = ids.filter((_, i) => i !== removed).slice(0, rows === 4 ? 4 : ids.length);
        const placements = computeCollagePlacements(remaining, cols, rows, width / height);
        assert.equal(placements.length, remaining.length);
        const boxes = placements.map(p => {
          const angle = Math.abs(p.rotationDeg) * Math.PI / 180;
          const w = width * p.widthPercent / 100 * p.scale * 1.04;
          const h = height * p.heightPercent / 100 * p.scale * 1.04;
          const x = width * p.leftPercent / 100;
          const y = height * p.topPercent / 100;
          const dx = (w * Math.cos(angle) + h * Math.sin(angle)) / 2;
          const dy = (w * Math.sin(angle) + h * Math.cos(angle)) / 2;
          return { left: x - dx, right: x + dx, top: y - dy, bottom: y + dy };
        });
        for (const [i, a] of boxes.entries()) {
          assert.ok(a.left >= 0 && a.right <= width && a.top >= 0 && a.bottom <= height, 'card escaped the board');
          for (const b of boxes.slice(i + 1)) {
            assert.ok(a.right < b.left || b.right < a.left || a.bottom < b.top || b.bottom < a.top,
              'overlap at ' + width + 'x' + height + ' after deleting ' + ids[removed]);
          }
        }
      }
    }
  }
});
