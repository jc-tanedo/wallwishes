import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { selectApkAssetsToDelete } from '../scripts/prune-release-apks.mjs';

function makeRelease(
  tagName: string,
  options: {
    id?: number;
    draft?: boolean;
    published_at?: string | null;
    created_at?: string;
    assets?: Array<{ id: number; name: string }>;
  } = {}
) {
  return {
    id: options.id ?? 1,
    tag_name: tagName,
    draft: options.draft ?? false,
    published_at: options.published_at === undefined ? '2026-12-01T00:00:00Z' : options.published_at,
    created_at: options.created_at ?? '2026-12-01T00:00:00Z',
    assets: options.assets ?? [{ id: (options.id ?? 1) * 100, name: `wallwishes-${tagName}-android.apk` }],
  };
}

describe('Release APK retention selection', () => {
  it('keeps all APKs when 3 or fewer published releases contain an APK', () => {
    const releases = [
      makeRelease('v0.3.0', { id: 1, published_at: '2026-10-01T00:00:00Z' }),
      makeRelease('v0.4.0', { id: 2, published_at: '2026-11-01T00:00:00Z' }),
      makeRelease('v0.5.0', { id: 3, published_at: '2026-12-01T00:00:00Z' }),
      makeRelease('v0.5.1', { id: 4, published_at: '2026-12-02T00:00:00Z', assets: [] }),
    ];

    assert.deepEqual(selectApkAssetsToDelete(releases, { keep: 3 }), []);
  });

  it('sorts newest-first across published_at / created_at / id and deletes only older APKs', () => {
    const releases = [
      makeRelease('v0.1.0', {
        id: 1,
        published_at: null,
        created_at: '2026-08-01T00:00:00Z',
        assets: [
          { id: 10, name: 'wallwishes-v0.1.0-android.apk' },
          { id: 11, name: 'checksums.sha256' },
        ],
      }),
      makeRelease('v0.5.0', {
        id: 5,
        published_at: '2026-12-05T00:00:00Z',
        assets: [{ id: 50, name: 'wallwishes-v0.5.0-android.apk' }],
      }),
      makeRelease('v0.2.0', {
        id: 2,
        published_at: '2026-09-01T00:00:00Z',
        assets: [{ id: 20, name: 'wallwishes-v0.2.0-android.apk' }],
      }),
      makeRelease('v0.4.0', {
        id: 4,
        published_at: '2026-11-01T00:00:00Z',
        assets: [{ id: 40, name: 'wallwishes-v0.4.0-android.apk' }],
      }),
      makeRelease('v0.3.0', {
        id: 3,
        published_at: '2026-10-01T00:00:00Z',
        assets: [{ id: 30, name: 'wallwishes-v0.3.0-android.apk' }],
      }),
      makeRelease('v0.6.0-draft', {
        id: 6,
        draft: true,
        published_at: '2026-12-06T00:00:00Z',
        assets: [{ id: 60, name: 'wallwishes-v0.6.0-android.apk' }],
      }),
    ];

    const result = selectApkAssetsToDelete(releases, { keep: 3 });
    assert.deepEqual(result, [
      { releaseTag: 'v0.2.0', assetId: 20, assetName: 'wallwishes-v0.2.0-android.apk' },
      { releaseTag: 'v0.1.0', assetId: 10, assetName: 'wallwishes-v0.1.0-android.apk' },
    ]);
  });

  it('ignores non-APK assets and handles case-insensitive .APK and multiple APKs per release', () => {
    const releases = [
      makeRelease('v0.4.0', { id: 4, published_at: '2026-12-04T00:00:00Z' }),
      makeRelease('v0.3.0', { id: 3, published_at: '2026-12-03T00:00:00Z' }),
      makeRelease('v0.2.0', { id: 2, published_at: '2026-12-02T00:00:00Z' }),
      makeRelease('v0.1.0', {
        id: 1,
        published_at: '2026-12-01T00:00:00Z',
        assets: [
          { id: 101, name: 'source.zip' },
          { id: 102, name: 'wallwishes-universal.APK' },
          { id: 103, name: 'wallwishes-arm64.apk' },
          { id: 104, name: 'wallwishes.ipa' },
        ],
      }),
    ];

    const result = selectApkAssetsToDelete(releases, { keep: 3 });
    assert.deepEqual(result, [
      { releaseTag: 'v0.1.0', assetId: 102, assetName: 'wallwishes-universal.APK' },
      { releaseTag: 'v0.1.0', assetId: 103, assetName: 'wallwishes-arm64.apk' },
    ]);
  });

  it('protects protectedTag even when backfilling an older release while keeping total kept at keep', () => {
    const releases = [
      makeRelease('v0.5.0', { id: 5, published_at: '2026-12-05T00:00:00Z' }),
      makeRelease('v0.4.0', { id: 4, published_at: '2026-12-04T00:00:00Z' }),
      makeRelease('v0.3.0', { id: 3, published_at: '2026-12-03T00:00:00Z' }),
      makeRelease('v0.2.0', { id: 2, published_at: '2026-12-02T00:00:00Z' }),
    ];

    const result = selectApkAssetsToDelete(releases, { keep: 3, protectedTag: 'v0.2.0' });
    assert.deepEqual(result, [
      { releaseTag: 'v0.3.0', assetId: 300, assetName: 'wallwishes-v0.3.0-android.apk' },
    ]);
  });
});
