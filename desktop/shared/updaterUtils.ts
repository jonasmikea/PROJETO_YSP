import type { AppUpdateInfo } from './types';

export interface GitHubReleaseAsset {
  name: string;
  size: number;
  browser_download_url: string;
  digest?: string | null;
}

export function verifySha256Hex(actualHex: string, expectedDigest?: string | null): boolean {
  if (!expectedDigest) return true;
  const trimmed = expectedDigest.trim().toLowerCase();
  const expectedHex = trimmed.startsWith('sha256:') ? trimmed.slice(7) : trimmed;
  if (!/^[a-f0-9]{64}$/.test(expectedHex)) return false;
  return actualHex.trim().toLowerCase() === expectedHex;
}

export interface GitHubReleaseRecord {
  tag_name: string;
  name?: string;
  body?: string;
  draft?: boolean;
  prerelease?: boolean;
  published_at?: string;
  html_url?: string;
  assets?: GitHubReleaseAsset[];
}

export const DESKTOP_TAG_PREFIX = 'ysp-desktop-v';

export function normalizeSemver(raw: string): [number, number, number] | null {
  const cleaned = raw
    .trim()
    .replace(/^ysp-(?:desktop|android)-v/i, '')
    .replace(/^v/i, '')
    .split(/[-+]/)[0];
  const match = /^(\d+)(?:\.(\d+))?(?:\.(\d+))?$/.exec(cleaned);
  if (!match) return null;
  return [
    Number(match[1] ?? 0),
    Number(match[2] ?? 0),
    Number(match[3] ?? 0)
  ];
}

export function compareSemver(a: string, b: string): number {
  const pa = normalizeSemver(a);
  const pb = normalizeSemver(b);
  if (!pa || !pb) return 0;
  for (let i = 0; i < 3; i++) {
    if (pa[i] !== pb[i]) return pa[i] > pb[i] ? 1 : -1;
  }
  return 0;
}

export function formatSemver(raw: string): string {
  const parsed = normalizeSemver(raw);
  return parsed ? `${parsed[0]}.${parsed[1]}.${parsed[2]}` : raw;
}

function pickWindowsAsset(
  assets: GitHubReleaseAsset[],
  isPortable: boolean
): GitHubReleaseAsset | null {
  const exeAssets = assets.filter((a) => a.name.toLowerCase().endsWith('.exe'));
  if (exeAssets.length === 0) return null;

  if (isPortable) {
    return (
      exeAssets.find((a) => /portable/i.test(a.name)) ??
      exeAssets.find((a) => /setup/i.test(a.name)) ??
      exeAssets[0]
    );
  }
  return (
    exeAssets.find((a) => /setup/i.test(a.name)) ??
    exeAssets.find((a) => /portable/i.test(a.name)) ??
    exeAssets[0]
  );
}

export function selectDesktopRelease(
  releases: GitHubReleaseRecord[],
  currentVersion: string,
  isPortable: boolean
): AppUpdateInfo | null {
  let best: { release: GitHubReleaseRecord; version: string; asset: GitHubReleaseAsset } | null = null;

  for (const rel of releases) {
    if (rel.draft || rel.prerelease) continue;
    if (!rel.tag_name || !rel.tag_name.toLowerCase().startsWith(DESKTOP_TAG_PREFIX)) continue;

    const version = formatSemver(rel.tag_name);
    if (!normalizeSemver(version)) continue;

    const asset = pickWindowsAsset(rel.assets ?? [], isPortable);
    if (!asset) continue;

    if (!best || compareSemver(version, best.version) > 0) {
      best = { release: rel, version, asset };
    }
  }

  if (!best) return null;
  if (compareSemver(best.version, currentVersion) <= 0) return null;

  return {
    currentVersion: formatSemver(currentVersion),
    latestVersion: best.version,
    tagName: best.release.tag_name,
    releaseName: best.release.name?.trim() || `YSP Windows v${best.version}`,
    notes: best.release.body?.trim() || '',
    downloadUrl: best.asset.browser_download_url,
    fileName: best.asset.name,
    fileSizeBytes: best.asset.size || 0,
    sha256Digest: typeof best.asset.digest === 'string' && best.asset.digest.trim() ? best.asset.digest.trim() : undefined,
    isPortable,
    publishedAt: best.release.published_at || '',
    releasePageUrl:
      best.release.html_url ||
      `https://github.com/jonasmikea/Projetos_DEV_JM/releases/tag/${best.release.tag_name}`
  };
}
