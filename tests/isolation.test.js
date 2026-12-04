const test = require('node:test');
const assert = require('node:assert');
const start = require('./helper');

test("user B cannot see, edit or delete user A's job", async t => {
  const { server, call, signIn } = await start();
  t.after(() => server.close());
  const a = await signIn('alice@test.com');
  const b = await signIn('bob@test.com');
  const printer = (await call('/api/printers', 'POST', { name: 'Ender 3' }, a)).body.id;
  const job = { title: 'Gear', printer_id: printer, material: 'PLA', status: 'queued' };
  const { body } = await call('/api/jobs', 'POST', job, a);
  const url = `/api/jobs/${body.id}`;
  assert.deepStrictEqual((await call('/api/jobs', 'GET', null, b)).body, []);
  assert.strictEqual((await call(url, 'GET', null, b)).status, 404);
  assert.strictEqual((await call(url, 'PUT', { ...job, title: 'Hacked' }, b)).status, 404);
  assert.strictEqual((await call(url, 'DELETE', null, b)).status, 404);
  assert.strictEqual((await call('/api/jobs', 'POST', job, b)).status, 404);
  assert.strictEqual((await call(url, 'GET', null, a)).body.title, 'Gear');
});
