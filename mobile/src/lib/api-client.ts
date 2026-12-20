import { kioskBrandingSchema, wallColorsSchema } from '@wallwishes/branding';
import { REVIEW_UPGRADE_MESSAGE } from '@wallwishes/review';
import { createOrganizerClient } from '@wallwishes/organizer-client';
import type { SessionAdmin, SessionBackup, SessionSummary } from '@wallwishes/types';
import { normalizeServerBaseUrl } from '@wallwishes/url';

export class ApiClientError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export interface DashboardLoginResult {
  ok: true;
  token: string;
  role: 'organizer' | 'super-admin';
  expiresAt?: string;
}

export interface DashboardAuthStatus {
  authenticated: boolean;
  configured?: boolean;
  role?: 'organizer' | 'super-admin' | null;
  expiresAt?: string;
  error?: string;
}

export interface InstanceApiAuth {
  bearerToken?: string | null;
  getBearerToken?: () => string | null | undefined | Promise<string | null | undefined>;
  fetchImpl?: typeof fetch;
}

function parseFilenameFromHeader(headerValue: string | null, fallback: string): string {
  const match = headerValue?.match(/filename="([^"]+)"/);
  return match?.[1] ?? fallback;
}

async function ensureOk(response: Response, fallbackMessage: string): Promise<Response> {
  if (response.ok) return response;
  const data = await response.json().catch(() => null);
  const message =
    data && typeof data === 'object' && 'error' in data && typeof data.error === 'string'
      ? data.error
      : fallbackMessage;
  throw new ApiClientError(response.status, message);
}

export function createInstanceApiClient(rawBaseUrl: string, auth?: InstanceApiAuth) {
  const normalized = normalizeServerBaseUrl(rawBaseUrl);
  if (!normalized.ok) {
    throw new Error(normalized.error);
  }
  const baseUrl = normalized.baseUrl;
  const fetchImpl = auth?.fetchImpl ?? fetch;

  function resolveUrl(path: string): string {
    const cleanPath = path.startsWith('/') ? path : `/${path}`;
    return `${baseUrl}${cleanPath}`;
  }

  async function checkSessionSupport(input: Record<string, unknown>, reviewMessage = REVIEW_UPGRADE_MESSAGE) {
    const review = input.submission_type === 'textarea';
    const branded = [wallColorsSchema.safeParse(input.engagement_config).data,
      kioskBrandingSchema.safeParse(input.kiosk_config).data]
      .some(config => config && Object.values(config).some(Boolean));
    if (!review && !branded) return;

    const health = await transport('/api/health', { method: 'GET', cache: 'no-store' }, { includeBearer: false });
    if (!health.ok) throw new Error('Could not check server support for wall settings.');
    const { capabilities } = await health.json();
    if (review && capabilities?.reviewWalls !== true) throw new Error(reviewMessage);
    if (branded && capabilities?.branding !== true) {
      throw new Error('Upgrade the server to save custom wall and kiosk branding. No changes were made.');
    }
  }

  async function resolveBearerToken(): Promise<string | null> {
    const raw = auth?.getBearerToken ? await auth.getBearerToken() : auth?.bearerToken;
    const trimmed = raw?.trim();
    return trimmed ? trimmed : null;
  }

  async function transport(
    path: string,
    init?: RequestInit,
    options?: { includeBearer?: boolean }
  ): Promise<Response> {
    const headers = new Headers(init?.headers);
    if (options?.includeBearer !== false && !headers.has('Authorization')) {
      const bearer = await resolveBearerToken();
      if (bearer) {
        headers.set('Authorization', `Bearer ${bearer}`);
      }
    }
    return fetchImpl(resolveUrl(path), { ...init, headers });
  }

  async function requestJson<Data>(
    path: string,
    init: RequestInit | undefined,
    fallbackError: string,
    options?: { includeBearer?: boolean }
  ): Promise<Data> {
    const response = await transport(path, init, options);
    await ensureOk(response, fallbackError);
    return response.json() as Promise<Data>;
  }

  return {
    baseUrl,
    resolveUrl,

    request: (path: string, init?: RequestInit) => transport(path, init),

    loginDashboard(password: string) {
      return requestJson<DashboardLoginResult>(
        '/api/dashboard/auth',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ password, client: 'mobile' }),
        },
        'Could not sign in to dashboard',
        { includeBearer: false }
      );
    },

    async checkDashboardAuth(): Promise<DashboardAuthStatus> {
      const response = await transport('/api/dashboard/auth', { method: 'GET' });
      if (response.ok) {
        return response.json() as Promise<DashboardAuthStatus>;
      }
      if (response.status === 401 || response.status === 503) {
        const data = (await response.json().catch(() => null)) as Partial<DashboardAuthStatus> | null;
        if (data && typeof data === 'object' && typeof data.authenticated === 'boolean') {
          return {
            authenticated: data.authenticated,
            ...(typeof data.configured === 'boolean' ? { configured: data.configured } : {}),
            ...(data.role !== undefined ? { role: data.role } : {}),
            ...(typeof data.expiresAt === 'string' ? { expiresAt: data.expiresAt } : {}),
            ...(typeof data.error === 'string' ? { error: data.error } : {}),
          };
        }
      }
      await ensureOk(response, 'Could not check dashboard session');
      return { authenticated: false };
    },

    async logoutDashboard() {
      const response = await transport('/api/dashboard/auth', { method: 'DELETE' });
      await ensureOk(response, 'Could not sign out of dashboard');
    },

    listManagedSessions() {
      return requestJson<{ sessions: SessionSummary[] }>(
        '/api/dashboard/sessions',
        { method: 'GET' },
        'Could not load sessions'
      );
    },

    async createSession(input: Record<string, unknown>) {
      await checkSessionSupport(input);
      return requestJson<{ session: SessionAdmin; adminToken: string }>(
        '/api/sessions',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(input),
        },
        'Could not create session'
      );
    },

    setSessionArchived(sessionId: string, archived: boolean) {
      return requestJson<{ archived_at: string | null }>(
        '/api/dashboard/sessions',
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ sessionId, archived }),
        },
        'Could not update archive status'
      );
    },

    rotateOrganizerKey(sessionId: string) {
      return requestJson<{ session: SessionAdmin; adminToken: string }>(
        `/api/dashboard/sessions/${encodeURIComponent(sessionId)}/rotate-token`,
        { method: 'POST' },
        'Could not rotate organizer key'
      );
    },

    async exportSessionBackup(sessionId: string): Promise<{ blob: Blob; filename: string }> {
      const response = await transport(
        `/api/dashboard/sessions/${encodeURIComponent(sessionId)}/backup`,
        { method: 'GET' }
      );
      await ensureOk(response, 'Could not export session backup');
      const fallback = `wallwishes-${sessionId}-backup.json`;
      return {
        blob: await response.blob(),
        filename: parseFilenameFromHeader(response.headers.get('Content-Disposition'), fallback),
      };
    },

    async importSessionBackup(backup: SessionBackup | string) {
      const data: SessionBackup = typeof backup === 'string' ? JSON.parse(backup) : backup;
      await checkSessionSupport(data.session ?? {}, 'Upgrade the server to restore review walls. No wall was created.');
      return requestJson<{ session: SessionAdmin; adminToken: string }>(
        '/api/dashboard/sessions',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: typeof backup === 'string' ? backup : JSON.stringify(backup),
        },
        'Could not import session backup'
      );
    },

    organizer(sessionId: string, organizerKey = '') {
      const client = createOrganizerClient(sessionId, organizerKey, (path, init) =>
        transport(path, init)
      );

      return {
        ...client,
        async updateSession(patch: Record<string, unknown>) {
          await checkSessionSupport(patch);
          return client.updateSession(patch);
        },
        accessCard(cardBaseUrl: string = baseUrl): Promise<{ blob: Blob; filename: string }> {
          return client.accessCard(cardBaseUrl);
        },
      };
    },
  };
}
