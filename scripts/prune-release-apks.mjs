import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

/**
 * @typedef {{ id: number; name: string }} ReleaseAsset
 * @typedef {{
 *   id: number;
 *   tag_name: string;
 *   draft?: boolean;
 *   published_at?: string | null;
 *   created_at?: string;
 *   assets?: ReleaseAsset[];
 * }} GitHubRelease
 * @typedef {{ releaseTag: string; assetId: number; assetName: string }} ApkDeletionCandidate
 */

/**
 * @param {string | null | undefined} iso
 * @returns {number}
 */
function parseTimestamp(iso) {
  if (!iso) return 0;
  const parsed = Date.parse(iso);
  return Number.isFinite(parsed) ? parsed : 0;
}

/**
 * @param {ReleaseAsset} asset
 * @returns {boolean}
 */
function isApkAsset(asset) {
  return typeof asset?.name === 'string' && asset.name.toLowerCase().endsWith('.apk');
}

/**
 * Selects `.apk` assets to prune so at most `keep` published releases retain APKs.
 *
 * @param {GitHubRelease[]} releases
 * @param {{ keep?: number; protectedTag?: string }} [options]
 * @returns {ApkDeletionCandidate[]}
 */
export function selectApkAssetsToDelete(releases, options = {}) {
  const rawKeep = options.keep ?? 3;
  const keep = Number.isInteger(rawKeep) && rawKeep > 0 ? rawKeep : 3;
  const protectedTag = options.protectedTag?.trim() || undefined;

  const withApks = releases
    .filter((release) => !release.draft && (release.assets ?? []).some(isApkAsset))
    .slice()
    .sort((left, right) => {
      const leftTs = parseTimestamp(left.published_at) || parseTimestamp(left.created_at);
      const rightTs = parseTimestamp(right.published_at) || parseTimestamp(right.created_at);
      if (rightTs !== leftTs) return rightTs - leftTs;
      return (right.id ?? 0) - (left.id ?? 0);
    });

  /** @type {Set<number>} */
  const keptReleaseIds = new Set();

  if (protectedTag) {
    const protectedRelease = withApks.find((release) => release.tag_name === protectedTag);
    if (protectedRelease) {
      keptReleaseIds.add(protectedRelease.id);
    }
  }

  for (const release of withApks) {
    if (keptReleaseIds.size >= keep) break;
    keptReleaseIds.add(release.id);
  }

  /** @type {ApkDeletionCandidate[]} */
  const toDelete = [];
  for (const release of withApks) {
    if (keptReleaseIds.has(release.id)) continue;
    for (const asset of release.assets ?? []) {
      if (!isApkAsset(asset)) continue;
      toDelete.push({
        releaseTag: release.tag_name,
        assetId: asset.id,
        assetName: asset.name,
      });
    }
  }

  return toDelete;
}

function main() {
  const repo = process.env.GH_REPO?.trim();
  if (!repo) {
    throw new Error('GH_REPO environment variable is required');
  }

  const rawKeep = process.env.KEEP_APK_RELEASES?.trim();
  const parsedKeep = rawKeep ? Number.parseInt(rawKeep, 10) : 3;
  const keep = Number.isSafeInteger(parsedKeep) && parsedKeep > 0 ? parsedKeep : 3;
  const protectedTag = process.env.RELEASE_TAG?.trim() || undefined;
  const dryRun = process.argv.includes('--dry-run');

  const rawJson = execFileSync(
    'gh',
    ['api', '--paginate', '--slurp', `repos/${repo}/releases?per_page=100`],
    { encoding: 'utf8' }
  );
  /** @type {unknown} */
  const parsed = JSON.parse(rawJson);
  const releases = /** @type {GitHubRelease[]} */ (
    Array.isArray(parsed) ? parsed.flat() : []
  );

  const candidates = selectApkAssetsToDelete(releases, { keep, protectedTag });
  if (candidates.length === 0) {
    console.log(`No older release APKs to prune (keeping up to ${keep}).`);
    return;
  }

  for (const item of candidates) {
    console.log(
      `${dryRun ? '[dry-run] Would delete' : 'Deleting'} ${item.assetName} (asset ${item.assetId}) from ${item.releaseTag}`
    );
    if (!dryRun) {
      execFileSync('gh', ['api', '-X', 'DELETE', `repos/${repo}/releases/assets/${item.assetId}`], {
        stdio: 'inherit',
      });
    }
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  main();
}
