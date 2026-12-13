# Anonymous

A single private inbox for Aathif. React, TypeScript, Tailwind and Lucide run in the browser. Express serves the static build, manages authentication and connects to Supabase. Use Node 24 and npm from the project root.

## Try it locally

```sh
npm ci
npm run demo
```

Open [the public form](http://localhost:3187) and [admin login](http://localhost:3187/admin/login) in separate tabs. The terminal prints a temporary password for demo@example.test. The local server uses loopback only. Messages and settings persist in .local-inbox/messages.sqlite until manually deleted. Keep this file private and back it up securely while the server is stopped. The generated login password changes on restart unless DEMO_PASSWORD is set in .env. Local messages do not automatically transfer to Supabase. Email recovery needs Supabase. Never expose demo mode through a tunnel.

## Connect Supabase

1. Create a dedicated Supabase project. In the SQL editor, run [001_inbox.sql](supabase/migrations/001_inbox.sql) once as the database owner. Keep the Data API enabled for public schema and the maximum response size at least 500 rows. The migration adds only the settings table to the [Realtime publication](https://supabase.com/docs/guides/realtime/postgres-changes). The inbox itself stays out of it.
2. Under Authentication disable public sign-ups, anonymous sign-ins and unused providers. Keep email and password enabled. In Users, manually create and confirm Aathif's account using a verified email and a unique password of at least 12 characters. Copy the user's UUID. Only that UUID is accepted by Express. Do not add other accounts.
3. Copy `.env.example` to `.env` (PowerShell `Copy-Item .env.example .env`). Set SUPABASE_URL to your project URL, SUPABASE_SECRET_KEY to the server-side sb_secret_ key, and ADMIN_USER_ID to that UUID. Keep the key in server secrets. Never prefix it with VITE_, include it in client code or commit it. Leave ORIGIN as http://localhost:3187 for local testing. Use exactly that browser origin with no trailing slash in the variable.
4. Set Authentication Site URL to the same origin. Configure SMTP for your deployment and set the [Reset password template](https://supabase.com/docs/guides/auth/auth-email-templates) to include the following link. It passes the token hash in a fragment to the React form. Express verifies it on submission. Disable email link rewriting. Use a separate Supabase project for development.

```html
<a href="{{ .SiteURL }}/admin/reset#token={{ .TokenHash }}">Reset your password</a>
```

5. Run `npm run dev`. This builds the client and watches the server. Run `npm run build` again after changing frontend files. Visit /admin/login and test Forgot password with the administrator email. Reset links are single-use. Sessions expire after at most 50 minutes and never outlive the initial Supabase token.

## Vercel deployment

Apply [002_vercel.sql](supabase/migrations/002_vercel.sql) once after 001. This adds server-only session digests and temporary rate counters keyed by a one-way digest. Expired entries are removed on the next rate-limited request. No raw IP address is stored in these tables.

Import the private GitHub repo in Vercel as Vite with Node 24. Set SUPABASE_URL, SUPABASE_SECRET_KEY (sensitive), and ADMIN_USER_ID in Production only. The function defaults to the Vercel production domain. Set ORIGIN explicitly for a custom domain. Use HTTPS with no trailing slash. Do not set PORT or DEMO_PASSWORD. Configure the reset email and Site URL above. Test /api/status, /admin/login, a submission in another window and logout on the production domain before sharing.

Vercel uses api/index.ts, database-backed sessions and five-second refreshes while the dashboard is visible. A password change through this site revokes all its sessions. After an external account change, revoke sessions by deleting rows from admin_sessions. Local SQLite messages are separate. Keep the project private and do not upload local database files. The following single-server notes apply only to traditional Node hosting.

## Single-server deployment

Use one continuously running Node 24 web service that supports streaming responses and outbound WebSockets. From a clean checkout install with `npm ci --include=dev`, build with `npm run build` and start with `npm start`. Keep server/, shared.ts, package files, runtime dependencies and dist/ together. Only dist/ is public. The host can supply PORT.

- Set NODE_ENV=production, ORIGIN to your exact public HTTPS origin and the three Supabase variables as server secrets. Update Supabase Site URL. Use a trusted HTTPS reverse proxy and block direct public access to the Node port. Only set TRUST_PROXY_HOPS=1 for one trusted proxy that overwrites forwarding headers. Match the actual trusted topology. Disable caching on /api and buffering on /api/events.
- Disable request body, IP, cookie and query logging in the proxy, host and monitoring tools. Check provider retention and backup policies before inviting senders. A deletion removes the live row, while provider backups can have separate lifetimes.
- Verify /api/status, submit a sample message from a signed-out browser and confirm it appears in the private dashboard in another window. Test password reset, logout, blocked phrases, pause, restore and deletion. Check that anonymous requests to /api/inbox return 401 and that the Supabase anon key cannot read either table.
- Sessions and rate limits live in process memory and reset on restart. Before running multiple instances use shared session and rate limit stores with expiration and coordinate revocation. The UI fetches the private inbox in database batches and filters in memory. Add server-side search, counts and pagination before handling large volumes.

## Data and controls

- Public writes use a fresh random UUID per submission for retry protection. No sender profile or identity column is created. The server processes network addresses transiently in rate limit buckets. The app accepts up to 1,000 whitespace-separated words and 32,000 UTF-16 units. User content renders as text.
- Submission limits are six per minute and forty per hour per network address. Login and reset share six attempts per fifteen minutes. Recovery allows three requests in fifteen minutes. A honeypot, repeated-character and link checks, a small threat list and configurable case-insensitive phrases run before storage. These rules can miss abuse or block benign text. Review the phrase list over time. Report and delete increments a private counter and permanently removes the live message. No external report is sent.
- Direct database access is denied to anon and authenticated clients. The service role is privileged. Express validates the administrator UUID at sign-in, then requires an opaque HttpOnly SameSite cookie on private routes. Changing the password through this app clears its sessions. Restart the service to invalidate sessions after an out-of-band account change.
- The database records UTC timestamps. A trigger preserves created_at and updates read_at. The UI uses Asia/Colombo, including the date filter and today count. The dashboard inbox excludes archived items. All Messages and statistics include them.
- New inserts update a revision in settings. Supabase Realtime signals Express, which streams refresh events only to authorized sessions. A minute refresh covers missed events. Notifications appear in the open dashboard. Theme and notification preferences are stored in the browser. QR codes are generated locally and sharing opens WhatsApp with the public URL only.

## Tests

```sh
npm test
npm run build
npm run test:browser
```

The first command uses Supertest and PGlite with simulated Supabase roles. Browser tests start an isolated local server on port 3637 and use installed Edge by default. Set BROWSER_CHANNEL to chrome, firefox or webkit to change engines. Install Playwright builds with `npx playwright install firefox webkit` as needed. The suite checks phone, tablet, landscape and desktop widths, live updates, Unicode, plain-text rendering, management actions, settings and logout. It writes screenshots to test-results/. It does not contact hosted Supabase, test mail delivery or emulate physical devices.
