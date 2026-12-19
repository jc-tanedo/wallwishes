import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { createSessionStore, sessionStore } from './db';
import { applySchema } from './postgres.mjs';
import { createSessionEventBus, publishSessionEvent, subscribeSession, type SessionEventBus, type SessionListener } from './events';
import {
  createPledgeSchema, isVisiblePledge, shouldSpotlightOnModerationUpdate,
  toPublicPledge, toPublicSession,
} from './types';

type OrganizerCredentials = { token?: string | null; superAdmin?: boolean };
type StreamCredentials = { cookie?: string | null; token?: string | null; superAdmin?: boolean };
const STREAM_COOKIE_SECONDS = 12 * 60 * 60;

function equal(left: string, right: string) {
  const digest = (value: string) => createHash('sha256').update(value).digest();
  return timingSafeEqual(digest(left), digest(right));
}

function signStreamCookie(sessionId: string, expires: number, keyHash: string) {
  const signature = createHmac('sha256', keyHash)
    .update(`wallwishes-admin-stream/v1:${sessionId}:${expires}`).digest('base64url');
  return `${expires}.${signature}`;
}

function createCore(store: typeof sessionStore, events: SessionEventBus, close = async () => {}) {
  async function authorize(sessionId: string, credentials: OrganizerCredentials) {
    const access = await store.readSessionAccess(sessionId);
    if (!access) return { status: 'missing' as const };
    const token = credentials.token?.trim();
    if (token && equal(createHash('sha256').update(token).digest('hex'), access.keyHash)) {
      const expires = Math.floor(Date.now() / 1000) + STREAM_COOKIE_SECONDS;
      return {
        status: 'allowed' as const,
        session: access.session,
        authMethod: 'token' as const,
        streamCookie: signStreamCookie(sessionId, expires, access.keyHash),
      };
    }
    if (credentials.superAdmin) {
      return { status: 'allowed' as const, session: access.session, authMethod: 'super-admin' as const };
    }
    return { status: 'denied' as const };
  }

  async function resolveStreamAccess(sessionId: string, credentials: StreamCredentials) {
    const access = await store.readSessionAccess(sessionId);
    if (!access) return 'missing' as const;
    if (credentials.superAdmin) return 'super-admin' as const;
    const token = credentials.token?.trim();
    if (token && equal(createHash('sha256').update(token).digest('hex'), access.keyHash)) {
      return 'token' as const;
    }
    const cookie = credentials.cookie ?? '';
    const expires = Number(cookie.split('.')[0]);
    const allowed = Number.isSafeInteger(expires) && expires > Date.now() / 1000 &&
      equal(cookie, signStreamCookie(sessionId, expires, access.keyHash));
    return allowed ? 'cookie' as const : 'denied' as const;
  }

  async function verifyStreamAccess(sessionId: string, credentials: StreamCredentials) {
    const access = await resolveStreamAccess(sessionId, credentials);
    if (access === 'missing' || access === 'denied') return access;
    return 'allowed' as const;
  }

  return {
    createSession: store.createSession,
    public: {
      async getSession(sessionId: string) {
        const session = await store.getSession(sessionId);
        return session && toPublicSession(session);
      },
      getSessionCounts: store.getSessionCounts,
      async listPledges(sessionId: string) {
        const [session, pledges] = await Promise.all([store.getSession(sessionId), store.listPledges(sessionId)]);
        return pledges.map(pledge => toPublicPledge(pledge, session?.show_pledge_names ?? false));
      },
      async getKeepsake(sessionId: string, pledgeId: string) {
        const [session, pledge] = await Promise.all([store.getSession(sessionId), store.getPledge(sessionId, pledgeId)]);
        if (!session || !pledge) return { status: 'missing' as const };
        if (!session.engagement_config.keepsake_enabled) return { status: 'disabled' as const };
        if (!isVisiblePledge(pledge)) return { status: 'hidden' as const };
        return { status: 'available' as const, session: toPublicSession(session), pledge: toPublicPledge(pledge, session.show_pledge_names) };
      },
      async getVisiblePledge(sessionId: string, pledgeId: string) {
        const [session, pledge] = await Promise.all([store.getSession(sessionId), store.getPledge(sessionId, pledgeId)]);
        return session && pledge && isVisiblePledge(pledge) ? toPublicPledge(pledge, session.show_pledge_names) : null;
      },
      async submitPledge(sessionId: string, payload: unknown) {
        const parsed = createPledgeSchema.safeParse(payload);
        if (!parsed.success) return { status: 'invalid' as const, error: parsed.error.issues[0]?.message, issues: parsed.error.issues };
        const result = await store.submitPledge(sessionId, parsed.data);
        if (result.status !== 'created') return result;
        const pledge = toPublicPledge(result.pledge);
        events.publish(sessionId, { type: 'pledge:created', pledge }, undefined, result.showNames);
        return { status: 'created' as const, pledge: toPublicPledge(pledge, result.showNames) };
      },
      subscribe(sessionId: string, listener: SessionListener) {
        return events.subscribe(sessionId, (event, wasVisible, showNames) => {
          if (event.type === 'stream:revoked') return;
          if (event.type === 'pledge:deleted' && !wasVisible) return;
          if ('pledge' in event && !isVisiblePledge(event.pledge)) {
            if (event.type === 'pledge:updated' && wasVisible) {
              listener({ type: 'pledge:deleted', pledgeId: event.pledge.id });
            }
            return;
          }
          listener('pledge' in event ? { ...event, pledge: toPublicPledge(event.pledge, showNames ?? false) } : event);
        });
      },
      async verifyKioskPin(sessionId: string, attempt: string) {
        const session = await store.getSession(sessionId);
        if (!session) return null;
        const { unlock_pin: pin, lock_enabled: locked } = session.kiosk_config;
        return locked && Boolean(pin) && equal(pin, attempt.trim());
      },
    },
    admin(sessionId: string, credentials: OrganizerCredentials) {
      const keyHash = credentials.token?.trim()
        ? createHash('sha256').update(credentials.token.trim()).digest('hex')
        : undefined;
      const access = { keyHash, superAdmin: credentials.superAdmin };
      return {
        async getPledge(pledgeId: string) {
          if ((await authorize(sessionId, credentials)).status !== 'allowed') return null;
          return store.getPledge(sessionId, pledgeId);
        },
        async listPledges() {
          if ((await authorize(sessionId, credentials)).status !== 'allowed') return null;
          return store.listPledges(sessionId, { includeHidden: true });
        },
        async updateSession(patch: Parameters<typeof store.updateSession>[1]) {
          const updated = await store.updateSession(sessionId, patch, access);
          if (updated) events.publish(sessionId, { type: 'session:updated', session: toPublicSession(updated) });
          return updated;
        },
        async deleteSession() {
          const deleted = await store.deleteSession(sessionId, access);
          if (deleted) events.publish(sessionId, { type: 'session:deleted' });
          return deleted;
        },
        async updatePledge(pledgeId: string, patch: Parameters<typeof store.updatePledge>[2]) {
          const result = await store.updatePledge(sessionId, pledgeId, patch, access);
          if (!result) return null;
          const pledge = toPublicPledge(result.pledge);
          events.publish(sessionId, { type: 'pledge:updated', pledge }, isVisiblePledge(result.previous), result.showNames);
          if (shouldSpotlightOnModerationUpdate(result.previous, pledge)) {
            events.publish(sessionId, { type: 'pledge:spotlight', pledge }, undefined, result.showNames);
          }
          return result.pledge;
        },
        async deletePledge(pledgeId: string) {
          const pledge = await store.deletePledge(sessionId, pledgeId, access);
          if (!pledge) return false;
          events.publish(sessionId, { type: 'pledge:deleted', pledgeId }, isVisiblePledge(pledge));
          return true;
        },
        async spotlightPledge(pledgeId: string) {
          const authorization = await authorize(sessionId, credentials);
          if (authorization.status !== 'allowed') return false;
          const pledge = await store.getPledge(sessionId, pledgeId);
          if (!pledge || !isVisiblePledge(pledge)) return false;
          events.publish(sessionId, { type: 'pledge:spotlight', pledge: toPublicPledge(pledge) }, undefined, authorization.session.show_pledge_names);
          return true;
        },
        authorize: () => authorize(sessionId, credentials),
        async getSession() {
          const access = await authorize(sessionId, credentials);
          if (access.status !== 'allowed') return null;
          return { session: access.session, counts: await store.getSessionCounts(sessionId) };
        },
      };
    },
    verifyStreamAccess,
    async subscribeAdmin(sessionId: string, credentials: StreamCredentials, listener: SessionListener) {
      let activated = false;
      let revoked = false;
      let authMethod: 'super-admin' | 'token' | 'cookie' | null = null;
      const expires = Number(credentials.cookie?.split('.')[0]);
      const stop = events.subscribe(sessionId, (event) => {
        const isSuperAdmin = authMethod === 'super-admin' || Boolean(credentials.superAdmin);
        const cookieExpired =
          authMethod === 'cookie' && (!Number.isSafeInteger(expires) || expires <= Date.now() / 1000);
        if (!isSuperAdmin && (event.type === 'stream:revoked' || cookieExpired)) {
          revoked = true;
          if (activated) listener({ type: 'stream:revoked', reason: 'key-rotated' });
          stop();
          return;
        }
        if (activated && event.type !== 'stream:revoked') listener(event);
        if (event.type === 'session:deleted') stop();
      });
      const access = await resolveStreamAccess(sessionId, credentials).catch((error) => {
        stop();
        throw error;
      });
      if (access === 'missing' || access === 'denied') {
        stop();
        return access;
      }
      if (revoked && access !== 'super-admin') {
        stop();
        return 'denied' as const;
      }
      authMethod = access;
      activated = true;
      return stop;
    },
    superAdmin: {
      listSessions: store.listManagedSessions,
      exportBackup: store.exportSessionBackup,
      importBackup: store.importSessionBackup,
      async rotateOrganizerKey(sessionId: string) {
        const rotated = await store.rotateSessionAdminToken(sessionId);
        if (rotated) events.publish(sessionId, { type: 'stream:revoked', reason: 'key-rotated' });
        return rotated;
      },
    },
    ping: store.pingDb,
    close,
  };
}

export const sessionCore = createCore(sessionStore, { subscribe: subscribeSession, publish: publishSessionEvent });

export async function createTestSessionCore() {
  const { PGlite } = await import('@electric-sql/pglite');
  const db = await PGlite.create();
  try {
    await db.transaction(applySchema);
  } catch (error) {
    await db.close();
    throw error;
  }
  return createCore(createSessionStore(async () => db, (run) => db.transaction(run)), createSessionEventBus({ isPgConfigured: () => false }), () => db.close());
}
