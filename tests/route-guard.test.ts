import assert from 'node:assert/strict';
import test from 'node:test';
import { POST } from '@/app/api/sessions/[sessionId]/verify-admin/route';

test('Organizer Key verification applies its configured byte cap and prevents caching errors', async (t) => {
  const old = process.env.WALLWISHES_AUTH_BODY_BYTES;
  process.env.WALLWISHES_AUTH_BODY_BYTES = '8';
  t.after(() => {
    if (old === undefined) delete process.env.WALLWISHES_AUTH_BODY_BYTES;
    else process.env.WALLWISHES_AUTH_BODY_BYTES = old;
  });
  const result = await POST(new Request('https://wall.test/api/sessions/session/verify-admin', {
    method: 'POST',
    body: '{"token":"1234567890"}',
  }), { params: Promise.resolve({ sessionId: 'session' }) });
  assert.equal(result.status, 413);
  assert.equal(result.headers.get('Cache-Control'), 'no-store');
});
