// Each test file gets its own in-memory database and a random port.
process.env.DB_FILE = ':memory:';
process.env.SESSION_SECRET = require('crypto').randomBytes(32).toString('hex');
const app = require('../server');

async function start() {
  const server = app.listen(0);
  await new Promise(r => server.once('listening', r));
  const base = `http://localhost:${server.address().port}`;
  const call = async (path, method = 'GET', body, cookie) => {
    const res = await fetch(base + path, {
      method,
      headers: { 'Content-Type': 'application/json', ...(cookie && { Cookie: cookie }) },
      body: body && JSON.stringify(body)
    });
    return { status: res.status, body: await res.json(), cookie: res.headers.get('set-cookie')?.split(';')[0] };
  };
  const signIn = async email => {
    const user = { name: 'Test', email, password: 'test-password-123' };
    await call('/api/register', 'POST', user);
    return (await call('/api/login', 'POST', user)).cookie;
  };
  return { server, call, signIn };
}
module.exports = start;