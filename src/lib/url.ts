const rawBasePath = (process.env.NEXT_PUBLIC_BASE_PATH || '').trim();

export const BASE_PATH =
  rawBasePath && rawBasePath !== '/'
    ? '/' + rawBasePath.replace(/^\/+|\/+$/g, '')
    : '';

export function withBasePath(path: string): string {
  const normalized = path.startsWith('/') ? path : `/${path}`;
  if (!BASE_PATH) {
    return normalized;
  }
  if (normalized === BASE_PATH || normalized.startsWith(`${BASE_PATH}/`)) {
    return normalized;
  }
  return `${BASE_PATH}${normalized}`;
}

export function buildPublicUrl(origin: string, path: string): string {
  const cleanOrigin = origin.replace(/\/+$/, '');
  return `${cleanOrigin}${withBasePath(path)}`;
}

export interface ParsedSessionInput {
  sessionId: string;
  adminToken?: string;
}

export const DEFAULT_SERVER_URL = 'https://app.jczr.dev/wallwishes';

export type NormalizedServerUrlResult =
  | { ok: true; baseUrl: string; isPlainHttp: boolean; isPrivateNetwork: boolean }
  | { ok: false; error: string };

export interface ParsedAdminTarget {
  baseUrl?: string;
  sessionId: string;
  adminToken?: string;
}

const SESSION_ID_REGEX = /^[a-z0-9]{4,32}$/i;
const EXPLICIT_SCHEME_REGEX = /^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//;
const NON_HTTP_SCHEME_PREFIX_REGEX = /^(javascript|data|vbscript|file|mailto|tel|about|blob):/i;

function isPrivateNetworkHostname(rawHostname: string): boolean {
  const hostname = rawHostname.toLowerCase();
  if (hostname === 'localhost' || hostname === '[::1]' || hostname === '::1' || hostname.endsWith('.local')) {
    return true;
  }
  const ipv4Match = hostname.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!ipv4Match) return false;
  const [a, b] = [Number(ipv4Match[1]), Number(ipv4Match[2])];
  if (a === 127 || a === 10) return true;
  if (a === 192 && b === 168) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  return false;
}

export function normalizeServerBaseUrl(rawUrl: string): NormalizedServerUrlResult {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { ok: false, error: 'Enter a server URL.' };
  }
  if (trimmed.startsWith('/') || NON_HTTP_SCHEME_PREFIX_REGEX.test(trimmed)) {
    return { ok: false, error: 'Server URL must use http:// or https://.' };
  }

  let candidate = trimmed;
  if (!EXPLICIT_SCHEME_REGEX.test(trimmed)) {
    let probe: URL;
    try {
      probe = new URL(`https://${trimmed}`);
    } catch {
      return { ok: false, error: 'Enter a valid server URL.' };
    }
    const scheme = isPrivateNetworkHostname(probe.hostname) ? 'http://' : 'https://';
    candidate = `${scheme}${trimmed}`;
  }

  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    return { ok: false, error: 'Enter a valid server URL.' };
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { ok: false, error: 'Server URL must use http:// or https://.' };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, error: 'Server URL cannot include embedded credentials.' };
  }
  if (!parsed.hostname || parsed.hostname.startsWith('.') || parsed.hostname.includes('..')) {
    return { ok: false, error: 'Enter a valid server host.' };
  }

  const pathname = parsed.pathname.replace(/\/+$/, '');
  return {
    ok: true,
    baseUrl: `${parsed.origin}${pathname}`,
    isPlainHttp: parsed.protocol === 'http:',
    isPrivateNetwork: isPrivateNetworkHostname(parsed.hostname),
  };
}

function buildAdminTarget(sessionId: string, adminToken?: string | null, baseUrl?: string): ParsedAdminTarget {
  const token = adminToken?.trim();
  return {
    ...(baseUrl ? { baseUrl } : {}),
    sessionId: sessionId.toLowerCase(),
    ...(token ? { adminToken: token } : {}),
  };
}

export function parseAdminQrOrLink(rawInput: string): ParsedAdminTarget | null {
  const trimmed = rawInput.trim();
  if (!trimmed) return null;

  if (SESSION_ID_REGEX.test(trimmed)) {
    return { sessionId: trimmed.toLowerCase() };
  }

  if (NON_HTTP_SCHEME_PREFIX_REGEX.test(trimmed)) {
    return null;
  }

  if (/^wallwishes:\/\//i.test(trimmed)) {
    let parsed: URL;
    try {
      parsed = new URL(trimmed);
    } catch {
      return null;
    }

    const rawServer = parsed.searchParams.get('server')?.trim();
    const serverResult = rawServer ? normalizeServerBaseUrl(rawServer) : null;
    const baseUrl = serverResult?.ok ? serverResult.baseUrl : undefined;
    const token = parsed.searchParams.get('token');
    const host = parsed.hostname.toLowerCase();
    const segments = parsed.pathname.split('/').filter(Boolean);

    if (host === 'open' || (!host && segments[0]?.toLowerCase() === 'open')) {
      const sid = parsed.searchParams.get('sessionId')?.trim();
      if (!sid || !SESSION_ID_REGEX.test(sid)) return null;
      return buildAdminTarget(sid, token, baseUrl);
    }

    if (host === 's') {
      const sid = segments[0];
      if (!sid || !SESSION_ID_REGEX.test(sid)) return null;
      return buildAdminTarget(sid, token, baseUrl);
    }

    if (!host) {
      const sIndex = segments.lastIndexOf('s');
      const sid = sIndex !== -1 ? segments[sIndex + 1] : undefined;
      if (!sid || !SESSION_ID_REGEX.test(sid)) return null;
      return buildAdminTarget(sid, token, baseUrl);
    }

    return null;
  }

  if (trimmed.startsWith('/')) {
    let parsed: URL;
    try {
      parsed = new URL(`https://placeholder.local${trimmed}`);
    } catch {
      return null;
    }
    const segments = parsed.pathname.split('/').filter(Boolean);
    const sIndex = segments.lastIndexOf('s');
    const sid = sIndex !== -1 ? segments[sIndex + 1] : undefined;
    if (!sid || !SESSION_ID_REGEX.test(sid)) return null;
    return buildAdminTarget(sid, parsed.searchParams.get('token'));
  }

  if (EXPLICIT_SCHEME_REGEX.test(trimmed) && !/^https?:\/\//i.test(trimmed)) {
    return null;
  }

  const hasScheme = /^https?:\/\//i.test(trimmed);
  let parsed: URL;
  try {
    parsed = new URL(hasScheme ? trimmed : `https://${trimmed}`);
  } catch {
    return null;
  }
  if (parsed.username || parsed.password) return null;

  const segments = parsed.pathname.split('/').filter(Boolean);
  const sIndex = segments.lastIndexOf('s');
  const sid = sIndex !== -1 ? segments[sIndex + 1] : undefined;
  if (!sid || !SESSION_ID_REGEX.test(sid)) return null;

  const prefixPath = sIndex > 0 ? `/${segments.slice(0, sIndex).join('/')}` : '';
  const rawBase = hasScheme ? `${parsed.origin}${prefixPath}` : `${parsed.host}${prefixPath}`;
  const normalizedBase = normalizeServerBaseUrl(rawBase);
  if (!normalizedBase.ok) return null;

  return buildAdminTarget(sid, parsed.searchParams.get('token'), normalizedBase.baseUrl);
}

export function parseSessionInput(rawInput: string): ParsedSessionInput | null {
  const trimmed = rawInput.trim();
  if (!trimmed) return null;

  if (SESSION_ID_REGEX.test(trimmed)) {
    return { sessionId: trimmed.toLowerCase() };
  }

  let parsedUrl: URL | null = null;
  try {
    parsedUrl = new URL(trimmed);
  } catch {
    try {
      parsedUrl = new URL(trimmed.startsWith('/') ? `https://placeholder.local${trimmed}` : `https://${trimmed}`);
    } catch {
      parsedUrl = null;
    }
  }

  if (!parsedUrl) return null;

  const segments = parsedUrl.pathname.split('/').filter(Boolean);
  const sIndex = segments.lastIndexOf('s');
  let sessionId: string | undefined;

  if (sIndex !== -1 && segments[sIndex + 1] && SESSION_ID_REGEX.test(segments[sIndex + 1])) {
    sessionId = segments[sIndex + 1].toLowerCase();
  } else if (segments.length === 1 && SESSION_ID_REGEX.test(segments[0])) {
    sessionId = segments[0].toLowerCase();
  }

  if (!sessionId) return null;

  const tokenParam = parsedUrl.searchParams.get('token')?.trim();
  return {
    sessionId,
    adminToken: tokenParam || undefined,
  };
}
