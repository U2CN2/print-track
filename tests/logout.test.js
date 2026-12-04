const test = require('node:test');
const assert = require('node:assert');
const start = require('./helper');

test('old session cookie stops working after logout', async t => {
  const { server, call, signIn } = await start();
  t.after(() => server.close());
  const cookie = await signIn('alice@test.com');
  assert.strictEqual((await call('/api/jobs', 'GET', null, cookie)).status, 200);
  assert.strictEqual((await call('/api/logout', 'POST', null, cookie)).status, 200);
  assert.strictEqual((await call('/api/jobs', 'GET', null, cookie)).status, 401);
});
