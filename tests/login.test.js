const test = require('node:test');
const assert = require('node:assert');
const start = require('./helper');

test('invalid login returns 401 with a uniform message', async t => {
  const { server, call, signIn } = await start();
  t.after(() => server.close());
  await signIn('alice@test.com');
  const wrong = await call('/api/login', 'POST', { email: 'alice@test.com', password: 'wrong-password' });
  const unknown = await call('/api/login', 'POST', { email: 'nobody@test.com', password: 'wrong-password' });
  assert.strictEqual(wrong.status, 401);
  assert.strictEqual(unknown.status, 401);
  assert.deepStrictEqual(wrong.body, unknown.body);
});
