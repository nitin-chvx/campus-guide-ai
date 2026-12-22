# Campus Guide-AI Backend Starter

This is the first backend layer for the Campus Guide-AI project.

## Stack

- Node.js
- Express
- PostgreSQL / Neon
- `pg`
- CORS
- dotenv

## Setup

From this folder:

```bash
npm install
```

Copy `.env.example` to `.env` and put your Neon connection string in `DATABASE_URL`.

Then run the SQL in `schema.sql` inside the Neon SQL Editor.

Start locally:

```bash
npm run dev
```

Health check:

```text
http://localhost:5000/api/health
```

Buildings:

```text
http://localhost:5000/api/buildings
```

## Browser class reminders

Schedule entries are stored in each browser's local storage. Background reminders require a server-side copy because a service worker cannot read the page's local storage after the site is closed. When a browser enables reminders, its timetable is synced to the notification tables using a random browser-specific bearer key. The server stores only a hash of that key and encrypts the push subscription with AES-256-GCM. This isolates browser installations; it does not provide a signed-in user account or cross-device sync.

Before enabling reminders in production:

1. Apply `migrations/001_browser_notifications.sql`, then `migrations/002_notification_claims_and_rate_limits.sql`, to the existing Neon database. Both migrations are additive and do not alter campus tables.
2. Generate one VAPID key pair with `npx web-push generate-vapid-keys`. Keep the private key on the backend only. Set `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, and a real `VAPID_SUBJECT` contact URI on the Render web service.
3. Generate a 32-byte encryption key and base64 encode it for `PUSH_ENCRYPTION_KEY`. Set it on the Render web service. Keep a secure backup: changing it makes existing encrypted subscriptions unreadable.
4. Set `VITE_VAPID_PUBLIC_KEY` in Vercel to the same VAPID public key and redeploy the frontend. Keep the existing `VITE_API_URL` setting.
5. Generate a random `CRON_SECRET` with at least 32 characters (for example, `node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"`) and set it only in the Render backend environment. Do not place the real value in this repository or Vercel.
6. In cron-job.org, create an HTTP job that runs every minute using method `POST` and URL `https://<your-render-service>/api/notifications/cron`. Add the header `Authorization: Bearer <your-CRON_SECRET>`. Leave the request body empty. The endpoint responds `200` with run counts, `401` for missing or invalid authorization, `409` if another run is active, and `503`/`500` for unavailable or failed runs.

The endpoint reuses `runReminders()` and takes a PostgreSQL advisory lock, so concurrent requests across backend instances or the standalone worker cannot process reminders at the same time. The standalone `npm run reminders` command remains available for manual use.

The worker checks in each browser's IANA time zone. It atomically claims each reminder using the unique browser/class-occurrence/reminder key, records `sent` only after the push service accepts it, retries transient failures with bounded backoff, and removes subscriptions reported as expired. A worker crash after the push service accepts a message but before PostgreSQL records `sent` remains an unavoidable ambiguity; a stale claim is retried after five minutes and may deliver that reminder twice. Browser permission must be granted separately on each browser/device.

In development, set the same variables locally in the root Vite environment and backend `.env`. Use HTTPS, except that localhost is allowed for development. Never put the VAPID private key or encryption key in Vite variables or source control.

## Important

Do not add fake campus coordinates or unverified locations. The frontend can only consume verified campus records.

## Infrastructure directory (local development only)

The additive room directory migration is `migrations/003_infrastructure_directory.sql`. Apply it to a disposable local/test PostgreSQL database only after reviewing the SQL. Do not apply it to the live Neon database without explicit approval. It creates `campus_blocks` and `rooms` and does not alter existing building rows.

The workbook's 349 numbered `Final Sheet` rows and source provenance are prepared in `data/infrastructure-2026-11-15.json`. `Sheet1` summary values are intentionally excluded. With a disposable local/test `DATABASE_URL` and the migration already applied, set `ENABLE_LOCAL_INFRASTRUCTURE_IMPORT=true` and run `npm run import:infrastructure` from this backend folder. The importer refuses production mode and Neon hosts. It links a block to a visible verified building only on a unique exact-name or exact-name-plus-"Block" match; other blocks remain independent. It is transactional and safe to rerun without duplicating room rows.

The unrestricted room search and room detail endpoints are mounted at `/api/rooms` and `/api/rooms/:roomId` in every environment so the frontend can search all imported room records independently of building verification. Block browsing endpoints (`/api/blocks`, `/api/blocks/:blockId/floors`, and `/api/blocks/:blockId/floors/:floor/rooms`) and room retrieval through `/api/chat` remain development only. Room search requires the additive infrastructure migration and imported room records.

To use directory search in a local backend session, set the opt-in flag before starting it (PowerShell: `$env:ENABLE_DEVELOPMENT_ROOM_DIRECTORY="true"`; macOS/Linux: `ENABLE_DEVELOPMENT_ROOM_DIRECTORY=true npm run dev`). The flag is ignored when `NODE_ENV=production`. Do not set it on a deployed service until student authentication and authorization are implemented.
