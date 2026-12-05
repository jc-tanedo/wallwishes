import assert from 'node:assert/strict';
import test from 'node:test';
import { POST } from '@/app/api/sessions/[sessionId]/verify-kiosk-pin/route';

test('PIN verification bounds request size and throttles attempts before reading the Session', async () => {
  const context = { params: Promise.resolve({ sessionId: 'session' }) };
  const submit = (body: string) => POST(new Request('https://wall.test/api/sessions/session/verify-kiosk-pin', {
    method: 'POST',
    headers: { 'x-real-ip': '192.0.2.10' },
    body,
  }), context);

  for (let attempt = 0; attempt < 5; attempt++) {
    assert.equal((await submit('x'.repeat(4097))).status, 413);
  }
  const blocked = await submit('{"pin":"1234"}');
  assert.equal(blocked.status, 429);
  assert.ok(blocked.headers.get('Retry-After'));
});
