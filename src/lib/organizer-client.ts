import type { PledgeRecord, SessionAdmin } from './types';
import { REVIEW_CLIENT_HEADER } from './review';
import { withBasePath } from './url';

export const CONFIRM_SESSION_HEADER = 'x-wallwishes-confirm-session';

export function confirmsSessionDeletion(sessionId: string, input: string | null) {
  return Boolean(sessionId) && input?.trim().toLowerCase() === sessionId.toLowerCase();
}

export class OrganizerRequestError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function ensureSuccess(response: Response) {
  if (response.ok) return response;
  const data = await response.json().catch(() => null);
  throw new OrganizerRequestError(response.status, data?.error ?? 'Organizer request failed');
}

export function createOrganizerClient(
  sessionId: string,
  key: string,
  transport = (path: string, init?: RequestInit) => fetch(withBasePath(path), init),
) {
  const path = `/api/sessions/${encodeURIComponent(sessionId)}`;
  const pledgePath = (id: string) => `/pledges/${encodeURIComponent(id)}`;

  async function request(tail: string, method = 'GET', body?: object, extraHeaders?: Record<string, string>) {
    const headers = new Headers({ [REVIEW_CLIENT_HEADER]: '1', ...extraHeaders });
    if (key) headers.set('x-admin-token', key);
    if (body) headers.set('Content-Type', 'application/json');
    const response = await transport(path + tail, { method, headers, body: body && JSON.stringify(body) });
    return ensureSuccess(response);
  }

  async function json<Data>(tail: string, method?: string, body?: object): Promise<Data> {
    return (await request(tail, method, body)).json() as Promise<Data>;
  }

  async function attachment(tail: string, fallbackName: string) {
    const response = await request(tail);
    const filename = response.headers.get('Content-Disposition')?.match(/filename="([^"]+)"/)?.[1];
    return { blob: await response.blob(), filename: filename ?? fallbackName };
  }

  const listPledges = () => json<{ pledges: PledgeRecord[] }>('/pledges?includeHidden=1');

  return {
    verify: () => json<{ session: SessionAdmin; authMethod: 'token' | 'super-admin' }>('/verify-admin', 'POST'),
    listPledges,
    async read() {
      const [{ session }, { pledges }] = await Promise.all([
        json<{ session: SessionAdmin }>('?scope=admin'),
        listPledges(),
      ]);
      return { session, pledges };
    },
    updateSession: (patch: Record<string, unknown>) => json<{ session: SessionAdmin }>('', 'PATCH', patch),
    updatePledge: (id: string, patch: Partial<Pick<PledgeRecord, 'is_hidden' | 'moderation_status' | 'name' | 'organization'>>) =>
      json<{ pledge: PledgeRecord }>(pledgePath(id), 'PATCH', patch),
    spotlight: (id: string) => request(pledgePath(id) + '/spotlight', 'POST'),
    deletePledge: (id: string) => request(pledgePath(id), 'DELETE'),
    async deleteSession(confirmation: string) {
      if (!confirmsSessionDeletion(sessionId, confirmation)) throw new Error('Enter the displayed Session ID to delete this event.');
      return request('', 'DELETE', undefined, { [CONFIRM_SESSION_HEADER]: sessionId });
    },
    export: (format: string, extra?: Record<string, string>) =>
      attachment(`/export?${new URLSearchParams({ format, ...extra })}`, `wallwishes-${sessionId}-${format}`),
    accessCard: (baseUrl?: string) =>
      attachment(
        `/export?${new URLSearchParams({ format: 'access-card', ...(baseUrl ? { baseUrl } : {}) })}`,
        `wallwishes-${sessionId}-access-card.png`
      ),
    artwork: (id: string) => attachment(pledgePath(id) + '/artwork?format=svg', `review-${id}.svg`),
    signature: (id: string) => attachment(pledgePath(id) + '/signature?format=svg', `signature-${id}.svg`),
  };
}
