// Creates .env with a random secret on first run, so no secret is stored in Git.
const fs = require('fs');
const crypto = require('crypto');
if (!fs.existsSync('.env')) {
  fs.writeFileSync('.env', `SESSION_SECRET=${crypto.randomBytes(32).toString('hex')}\n`);
}
