# Custom E-Com

A self-hosted online store built with Next.js 16, Prisma 7 and PostgreSQL.
It has a storefront, cart and checkout, an admin panel (products, orders, customers, discounts, SEO, blog),
role-based staff access, email and payment integrations, analytics, and scheduled jobs.
Sign-in supports password, email code and Google/Facebook.
Everything is configured from the admin panel after the first-run `/setup`.

## Deploy to Vercel in 10 minutes

Full details and troubleshooting: [DEPLOY.md](./DEPLOY.md).

1. **Push to GitHub.** In the project folder run:
   ```
   git init
   git add .
   git commit -m "Initial commit"
   git branch -M main
   git remote add origin https://github.com/YOU/YOUR-REPO.git
   git push -u origin main
   ```
   (`.gitignore` already keeps secrets and `.env` files out.)
2. **Create a free database** at [neon.tech](https://neon.tech) (or Vercel Postgres / Supabase). Copy the *pooled* connection string (`DATABASE_URL`) and the *direct* one (`DIRECT_URL`).
3. **Import on Vercel** (vercel.com/new, pick your repo) and add these environment variables:

   | Variable | Where to get it |
   |---|---|
   | `DATABASE_URL` | Neon pooled connection string |
   | `DIRECT_URL` | Neon direct connection string (used for migrations) |
   | `AUTH_SECRET` | `npm run deploy:check -- --generate` |
   | `ENCRYPTION_KEY` | same command (32 bytes, base64) |
   | `CRON_SECRET` | same command |
   | `SETUP_TOKEN` | same command (you type it on `/setup`) |

4. **Add storage:** Vercel project > Storage > Create > Blob > Connect. This injects `BLOB_READ_WRITE_TOKEN`.
5. **Deploy.** Migrations run automatically during the build.
6. **Open `https://your-site/setup`**, enter the `SETUP_TOKEN` and create your admin account.
7. **Optional:** Upstash Redis (shared rate limits), email provider, payment keys, custom domain, Google login (`AUTH_GOOGLE_ID` / `AUTH_GOOGLE_SECRET`).

Deploy button (replace the repository URL):

```
[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2FYOU%2FYOUR-REPO&env=DATABASE_URL,DIRECT_URL,AUTH_SECRET,ENCRYPTION_KEY,CRON_SECRET,SETUP_TOKEN&envDescription=See%20DEPLOY.md%20for%20where%20to%20get%20each%20value)
```

## Local development

```
npm install
copy .env.example .env      # Windows (macOS/Linux: cp .env.example .env). Fill in DATABASE_URL, AUTH_SECRET, ENCRYPTION_KEY
npm run db:migrate          # create tables
npm run db:seed             # roles, permissions and your first admin (SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD)
npm run dev                 # http://localhost:3000
npm run deploy:check        # verify your settings
npm run typecheck           # tsc --noEmit
npm run clean               # delete .next, tsbuildinfo, node_modules/.cache (refuses if port 3000 is busy; --force overrides)
npm run dev:fresh           # clean, then dev
npm run dev:turbo-cache-status  # size of .next/dev/cache, warns above 1 GB
```

### If the dev server feels slow on Windows

- Exclude the project folder and `.next` from Windows Defender real-time scanning.
- Keep the project outside OneDrive / Downloads-sync folders.
- Run `npm run dev:fresh` when `.next` exceeds 1 GB.
- Use Node LTS.
- Close extra dev servers (only one `next dev` per project).
