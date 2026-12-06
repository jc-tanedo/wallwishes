import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULT_SERVER_URL } from '@wallwishes/url';
import {
  createMemoryKeyValueStore,
  createMemorySecretStore,
  sanitizeSecureStoreKey,
} from '@/lib/storage-adapters';
import { createServerRegistry, probeServerHealth } from '@/lib/server-registry';
import { createWallCache } from '@/lib/wall-cache';
import { createSessionSchema, toPublicSession } from '@wallwishes/types';

function makePublicSession(id: string, title = 'Event Wall') {
  return toPublicSession({
    ...createSessionSchema.parse({ title }),
    id,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
    archived_at: null,
    showcase_background: null,
  });
}

test('sanitizeSecureStoreKey emits only [A-Za-z0-9._-] without collisions', () => {
  const k1 = sanitizeSecureStoreKey('wallwishes.bearer.https://app.jczr.dev/wallwishes');
  const k2 = sanitizeSecureStoreKey('wallwishes.bearer.https://app.jczr.dev/wallwishes2');
  const k3 = sanitizeSecureStoreKey('wallwishes.orgkey.http://192.168.1.10:3000/sub.abc123');
  assert.match(k1, /^[A-Za-z0-9._-]+$/);
  assert.match(k2, /^[A-Za-z0-9._-]+$/);
  assert.match(k3, /^[A-Za-z0-9._-]+$/);
  assert.notEqual(k1, k2);
  assert.notEqual(k1, k3);
});

test('probeServerHealth classifies ready, upgrade-required, invalid-server, and unreachable', async () => {
  const ready = await probeServerHealth('https://app.jczr.dev/wallwishes/', {
    fetchImpl: async (input) => {
      assert.equal(String(input), 'https://app.jczr.dev/wallwishes/api/health');
      return Response.json({
        ok: true,
        database: 'postgres',
        version: '0.5.0',
        mobileApiVersion: 1,
        capabilities: {
          bearerDashboardAuth: true,
          headerAdminSse: true,
          accessCardExport: true,
        },
      });
    },
  });
  assert.equal(ready.status, 'ready');
  assert.equal(ready.baseUrl, 'https://app.jczr.dev/wallwishes');
  assert.equal(ready.version, '0.5.0');
  assert.equal(ready.mobileApiVersion, 1);
  assert.equal(ready.capabilities?.bearerDashboardAuth, true);

  const v041 = await probeServerHealth('https://legacy.example.com', {
    fetchImpl: async () => Response.json({ ok: true, database: 'postgres' }),
  });
  assert.equal(v041.status, 'upgrade-required');

  const oldMobileApi = await probeServerHealth('https://old.example.com', {
    fetchImpl: async () =>
      Response.json({
        ok: true,
        database: 'postgres',
        service: 'wallwishes',
        mobileApiVersion: 0,
      }),
  });
  assert.equal(oldMobileApi.status, 'upgrade-required');

  const nonWallWishesJson = await probeServerHealth('https://other.example.com', {
    fetchImpl: async () => Response.json({ status: 'healthy', service: 'unrelated-app' }),
  });
  assert.equal(nonWallWishesJson.status, 'invalid-server');

  const htmlResponse = await probeServerHealth('https://html.example.com', {
    fetchImpl: async () =>
      new Response('<!doctype html><html><body>Not Found</body></html>', {
        status: 200,
        headers: { 'Content-Type': 'text/html' },
      }),
  });
  assert.equal(htmlResponse.status, 'invalid-server');

  const unreachable = await probeServerHealth('http://192.168.1.40:3000', {
    fetchImpl: async () => {
      throw new TypeError('Network request failed');
    },
  });
  assert.equal(unreachable.status, 'unreachable');
  assert.equal(unreachable.isPlainHttp, true);
  assert.equal(unreachable.isPrivateNetwork, true);
});

test('server registry starts at default server and stores secrets strictly in SecretStore', async () => {
  const secretStore = createMemorySecretStore();
  const keyValueStore = createMemoryKeyValueStore();
  const wallCache = createWallCache(keyValueStore);
  const registry = createServerRegistry({ secretStore, keyValueStore, wallCache });

  assert.equal(await registry.getActiveServerUrl(), DEFAULT_SERVER_URL);
  const initialServers = await registry.listServers();
  assert.equal(initialServers[0]?.baseUrl, DEFAULT_SERVER_URL);

  const bearerSecret = 'super-admin-bearer-secret-999';
  const organizerSecret = 'org-key-secret-abc';
  await registry.setBearerToken(DEFAULT_SERVER_URL, bearerSecret, 'super-admin');
  await registry.saveWall(DEFAULT_SERVER_URL, {
    sessionId: 'gala2026',
    title: 'Annual Gala',
    seedColor: '#4A3B8C',
    adminToken: organizerSecret,
  });

  assert.equal(await registry.getBearerToken(DEFAULT_SERVER_URL), bearerSecret);
  assert.equal(await registry.getOrganizerKey(DEFAULT_SERVER_URL, 'gala2026'), organizerSecret);

  const kvSerialized = JSON.stringify(keyValueStore.snapshot());
  assert.equal(kvSerialized.includes(bearerSecret), false);
  assert.equal(kvSerialized.includes(organizerSecret), false);

  const secretSerialized = JSON.stringify(secretStore.snapshot());
  assert.equal(secretSerialized.includes(bearerSecret), true);
  assert.equal(secretSerialized.includes(organizerSecret), true);
});

test('saved walls are scoped per baseUrl and signOutInstance / forgetWall isolate cleanly', async () => {
  const secretStore = createMemorySecretStore();
  const keyValueStore = createMemoryKeyValueStore();
  const wallCache = createWallCache(keyValueStore);
  const registry = createServerRegistry({ secretStore, keyValueStore, wallCache });

  const serverA = 'https://app.jczr.dev/wallwishes';
  const serverB = 'http://192.168.1.50:3000';

  await registry.setBearerToken(serverA, 'bearer-a', 'organizer');
  await registry.setBearerToken(serverB, 'bearer-b', 'super-admin');

  await registry.saveWall(serverA, {
    sessionId: 'wall-1',
    title: 'Server A Wall 1',
    seedColor: '#4A3B8C',
    adminToken: 'key-a-1',
  });
  await registry.saveWall(serverA, {
    sessionId: 'wall-2',
    title: 'Server A Wall 2',
    seedColor: '#1B6B50',
    adminToken: 'key-a-2',
  });
  await registry.saveWall(serverB, {
    sessionId: 'wall-1',
    title: 'Server B Wall 1',
    seedColor: '#9B2C4A',
    adminToken: 'key-b-1',
  });

  await wallCache.save(serverA, 'wall-1', { session: makePublicSession('wall-1', 'A1'), pledges: [] });
  await wallCache.save(serverA, 'wall-2', { session: makePublicSession('wall-2', 'A2'), pledges: [] });
  await wallCache.save(serverB, 'wall-1', { session: makePublicSession('wall-1', 'B1'), pledges: [] });

  assert.equal((await registry.listSavedWalls(serverA)).length, 2);
  assert.equal((await registry.listSavedWalls(serverB)).length, 1);

  // Forget a single wall on server A
  await registry.forgetWall(serverA, 'wall-1');
  assert.equal(await registry.getOrganizerKey(serverA, 'wall-1'), null);
  assert.equal(await wallCache.load(serverA, 'wall-1'), null);
  assert.equal(await registry.getOrganizerKey(serverA, 'wall-2'), 'key-a-2');
  assert.notEqual(await wallCache.load(serverA, 'wall-2'), null);
  assert.equal(await registry.getBearerToken(serverA), 'bearer-a');

  // Sign out server A completely; server B must remain untouched
  await registry.signOutInstance(serverA);
  assert.equal(await registry.getBearerToken(serverA), null);
  assert.equal(await registry.getOrganizerKey(serverA, 'wall-2'), null);
  assert.equal(await wallCache.load(serverA, 'wall-2'), null);
  assert.deepEqual(await registry.listSavedWalls(serverA), []);

  assert.equal(await registry.getBearerToken(serverB), 'bearer-b');
  assert.equal(await registry.getOrganizerKey(serverB, 'wall-1'), 'key-b-1');
  assert.equal((await registry.listSavedWalls(serverB)).length, 1);
  assert.equal((await wallCache.load(serverB, 'wall-1'))?.session.title, 'B1');
});
