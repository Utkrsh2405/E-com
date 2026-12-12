# Deploying to Vercel

## How the build works
`npm install` runs `prisma generate` (postinstall). Vercel then runs `vercel-build`:
`prisma generate && node scripts/migrate-deploy.mjs && next build`. Migrations are applied automatically on every deploy.
If no database URL is set, migrations are skipped with a warning (the build still runs).

## Environment variables
| Variable | Required | Notes |
|---|---|---|
| `DATABASE_URL` | yes | Pooled Postgres URL, used at runtime (also reads `POSTGRES_PRISMA_URL` / `POSTGRES_URL`) |
| `DIRECT_URL` | recommended | Non-pooled URL for migrations (also `DATABASE_URL_UNPOOLED` / `POSTGRES_URL_NON_POOLING`). Falls back to `DATABASE_URL` |

**Using Vercel's Neon integration (Storage > Neon > Connect)?** Leave the "Custom Environment Variable Prefix" box EMPTY.
It then injects `DATABASE_URL` (pooled) and `DATABASE_URL_UNPOOLED` / `POSTGRES_URL_NON_POOLING` (direct) automatically,
so you do not need to add `DATABASE_URL` or `DIRECT_URL` by hand. A prefix such as `STORAGE` renames them and the app will not find them.
| `AUTH_SECRET` | yes | Random string |
| `ENCRYPTION_KEY` | yes | 32 random bytes, base64. Do not change after saving integration keys |
| `CRON_SECRET` | recommended | Vercel sends it as `Authorization: Bearer` to cron routes. Without it cron returns 503 |
| `SETUP_TOKEN` | recommended | Protects `/setup` |
| `BLOB_READ_WRITE_TOKEN` | optional* | Injected by Vercel Blob. *Or use `S3_BUCKET`, `S3_REGION`, `S3_ENDPOINT`, `S3_PUBLIC_URL`, or `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` |
| `NEXT_PUBLIC_SITE_URL` | no | Defaults to `VERCEL_PROJECT_PRODUCTION_URL`, then `VERCEL_URL`. Set it when you add a custom domain |
| `UPSTASH_REDIS_REST_URL` / `_TOKEN` | no | Or `KV_REST_API_URL` / `KV_REST_API_TOKEN` (Vercel KV/Upstash integration). Shared rate limits |
| `AUTH_GOOGLE_ID` / `AUTH_GOOGLE_SECRET` | no | Google login |

Generate secrets: `npm run deploy:check -- --generate`. Check everything (incl. DB connection): `npm run deploy:check`.
Auth.js trusts the host automatically on Vercel (`VERCEL` is set); elsewhere set `AUTH_TRUST_HOST=true`.

## Cron jobs
`vercel.json` schedules `/api/cron/expire-orders` (daily 03:00 UTC) and `/api/cron/abandoned` (daily 04:00 UTC).
These daily defaults work on the free **Hobby** plan (Hobby rejects anything more frequent than once a day).
On a **Pro** plan you can run them more often for faster stock release and abandoned-cart emails, e.g.
`*/15 * * * *` for expire-orders and `0 * * * *` for abandoned.

## Build environment
Every variable above must be enabled for **Production**, **Preview** and the **Build** step in Vercel
(Project > Settings > Environment Variables). The database connection is lazy, so a missing `DATABASE_URL`
no longer crashes the build, but migrations are skipped and pages that read the database will fail at runtime.

## Database notes
Serverless instances each hold a small pool (max 5). Use the provider's pooled URL for `DATABASE_URL`.
Seed an admin from the CLI if you prefer: `npm run db:seed:prod` (uses `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD`).

## Troubleshooting
- **Build fails on migrate:** check `DIRECT_URL` (must be non-pooled) and that the DB is reachable; run `npm run deploy:check` locally.
- **"File storage is not set up":** open Admin > Settings > Storage and enter your bucket details (or add Vercel Blob / `S3_*` variables and redeploy).
- **Login redirect loops:** set `AUTH_SECRET`, and `NEXT_PUBLIC_SITE_URL` to your exact https domain; redeploy.
- **Cron returns 503/401:** set `CRON_SECRET` and redeploy.
- **Uploads vanish:** the Vercel filesystem is read-only/ephemeral; use Blob or S3.

## File storage (bucket)

Easiest: Admin > Settings > Storage. Pick a provider (Amazon S3, Cloudflare R2, Supabase, DigitalOcean Spaces, Backblaze B2, MinIO, Cloudinary, or a Vercel Blob token), enter the bucket (or cloud name), keys and optional public URL / folder prefix, press **Test connection**, then **Save**. Keys are encrypted at rest (same vault key as integrations) and never shown again. Saved settings override environment variables; remove them to fall back to `BLOB_READ_WRITE_TOKEN`, `S3_*` (`S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_ENDPOINT`, `S3_REGION`, `S3_PUBLIC_URL`, `S3_PATH_PREFIX`, `S3_FORCE_PATH_STYLE`), or `CLOUDINARY_*` (`CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, `CLOUDINARY_FOLDER`). Changes apply within about 30 seconds on every server instance.

Cloudinary uploads/deletes are signed server-side with your API key + secret (no SDK; HMAC-SHA1 over Cloudinary's documented param string), so nothing needs to be public except the resulting `res.cloudinary.com/<cloud_name>/image/upload/...` delivery URLs.
