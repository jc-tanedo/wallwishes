import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { HELP_ARTICLES, HELP_CATEGORIES, filterHelpArticles } from '@/lib/help-docs';

describe('In-app help documentation and wiki catalog', () => {
  it('contains all required usage and limitation articles with structured content', () => {
    const requiredIds = [
      'getting-started',
      'moderation',
      'kiosk-safety',
      'offline-queue',
      'engagement',
      'showcase',
      'exports-recovery',
      'mobile-companion',
      'limits-security',
    ];

    const ids = new Set(HELP_ARTICLES.map((a) => a.id));
    for (const id of requiredIds) {
      assert.equal(ids.has(id), true, `Missing required help article: ${id}`);
    }

    assert.ok(HELP_CATEGORIES.length >= 4);

    for (const article of HELP_ARTICLES) {
      assert.ok(article.title.trim().length > 0);
      assert.ok(article.summary.trim().length > 0);
      assert.ok(article.sections.length > 0);
      for (const section of article.sections) {
        assert.ok(section.heading.trim().length > 0);
        assert.ok(section.bullets.length > 0);
      }
    }

    const combinedText = JSON.stringify(HELP_ARTICLES).toLowerCase();
    assert.ok(combinedText.includes('rate limit'));
    assert.ok(combinedText.includes('indexeddb') || combinedText.includes('browser'));
    assert.ok(combinedText.includes('pin'));
  });

  it('filters help articles by search query and category case-insensitively', () => {
    const offlineMatches = filterHelpArticles('OFFLINE');
    assert.ok(offlineMatches.some((a) => a.id === 'offline-queue'));

    const safetyOnly = filterHelpArticles('', 'safety');
    assert.ok(safetyOnly.length >= 2);
    assert.ok(safetyOnly.every((a) => a.category === 'safety'));

    const keywordMatch = filterHelpArticles('nat');
    assert.ok(keywordMatch.some((a) => a.id === 'limits-security'));

    assert.ok(filterHelpArticles('keepsake').some((a) => a.id === 'engagement'));
    assert.ok(filterHelpArticles('collage').some((a) => a.id === 'engagement'));
    assert.ok(filterHelpArticles('milestone').some((a) => a.id === 'engagement'));

    const mobileArticle = HELP_ARTICLES.find((a) => a.id === 'mobile-companion');
    assert.equal(mobileArticle?.category, 'operations');
    assert.ok(filterHelpArticles('mobile').some((a) => a.id === 'mobile-companion'));
    assert.ok(filterHelpArticles('self-hosted').some((a) => a.id === 'mobile-companion'));
    assert.ok(filterHelpArticles('app.jczr.dev').some((a) => a.id === 'mobile-companion'));

    assert.equal(filterHelpArticles('nonexistent-xyz-term-999').length, 0);
  });
});
