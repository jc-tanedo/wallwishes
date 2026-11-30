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

const SESSION_ID_REGEX = /^[a-z0-9]{4,32}$/i;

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
