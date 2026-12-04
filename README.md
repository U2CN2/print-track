# Print Job Tracker
Keep track of your 3D print jobs, privately, across several printers.

## Team
Adam [26170194]: all parts of the project.

## Features
- Register, sign in, sign out
- Add your printers
- Create, view, edit and delete your own print jobs
- Login rate limiting (extension): 5 failed attempts per 15 minutes

## Tech stack
HTML + fetch(), Node.js, Express, SQLite (better-sqlite3), express-session, bcrypt, express-rate-limit

## Setup
    npm install
    npm start
`.env` variables are listed in `.env.example`. Open port 3000. `npm start` creates `.env` with a random SESSION_SECRET if it is missing.

## API
| Method | Path | Auth | Purpose |
|---|---|---|---|
| POST | /api/register | No | Create an account |
| POST | /api/login | No | Start a session |
| POST | /api/logout | Yes | End the session |
| GET | /api/me | Yes | Signed-in user's name |
| GET | /api/printers | Yes | List own printers |
| POST | /api/printers | Yes | Add a printer |
| GET | /api/jobs | Yes | List own jobs |
| GET | /api/jobs/:id | Yes, owner only | Read a job |
| POST | /api/jobs | Yes | Create a job |
| PUT | /api/jobs/:id | Yes, owner only | Update a job |
| DELETE | /api/jobs/:id | Yes, owner only | Delete a job |

## Database schema
- users(id, name, email UNIQUE, password_hash)
- printers(id, owner_id -> users.id, name)
- jobs(id, owner_id -> users.id, title, printer_id -> printers.id, material, status)

## Security tests
    npm test

## Known limitations
- Sessions are kept in memory, so a restart signs everyone out
- No CSRF tokens (only the sameSite cookie), no HTTPS-only cookie, no password reset
- No pagination or search
- Printers cannot be renamed or deleted

## AI tools and sources
Claude (Anthropic) generated the initial code, tests and README.
