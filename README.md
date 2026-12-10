# Custom E-com

A self-hosted commerce platform built with Next.js 16, React 19, TypeScript, PostgreSQL, and Prisma 7. It includes a customer storefront and an admin console for products, orders, discounts, inventory, shipping, and store settings.

> **Demo:** Product screenshots and a recorded walkthrough are not available yet ([tracked here](https://github.com/Utkrsh2405/E-com/issues/7)). The app currently models one store; it is **not multi-tenant**. See the [roadmap](./ROADMAP.md).

## What is included

- Storefront catalog, collections, search, cart, checkout, customer accounts, and returns
- Admin catalog, orders, inventory, discounts, gift cards, customers, content, and reports
- Permission-based admin roles and audit logging
- Payment adapters for Razorpay, Stripe, Cashfree, and cash on delivery
- Courier adapters for Shiprocket and Delhivery
- Markets, currency-aware pricing, tax rules, and shipping rates
- A versioned REST API for products, orders, customers, and inventory

This repository currently has a **single global store configuration**. Markets and currencies do not provide tenant isolation. Integrations are configured in the admin console; local development can use cash on delivery without payment credentials.

## Tech stack

- Next.js 16 App Router, React 19, TypeScript
- PostgreSQL with Prisma 7
- NextAuth authentication and database-backed role permissions
- Tailwind CSS 4
- Node.js 20 or later

## Architecture

```mermaid
flowchart TD
  Browser[Storefront and Admin] --> Next[Next.js App Router]
  Next --> Auth[NextAuth and RBAC]
  Next --> Core[Commerce services]
  Core --> DB[(PostgreSQL via Prisma)]
  Core --> Payment[Payment adapter registry]
  Core --> Courier[Courier adapter registry]
  Core --> Storage[Media storage]
  Payment --> Providers[Razorpay, Stripe, Cashfree, COD]
  Courier --> Carriers[Shiprocket, Delhivery]
  Next --> Optional[Optional Upstash and Tinybird]
```

Payment and courier providers implement contracts in [payment types](./src/lib/payments/types.ts) and [courier types](./src/lib/couriers/types.ts), and are registered in their respective registries. See [integration notes](./docs/integrations.md).

## Quick Start

Requirements: Node.js 20+, npm, and Docker Compose.

### 1. Install and configure

```bash
git clone https://github.com/Utkrsh2405/E-com.git
cd E-com
npm ci
cp .env.example .env
```

Set `AUTH_SECRET` and `ENCRYPTION_KEY` in `.env` to unique random values. Generate both with `openssl rand -base64 32` (or `npm run deploy:check -- --generate`). Change `SEED_ADMIN_PASSWORD` before seeding; the example credentials are for local use only.

### 2. Start PostgreSQL and seed demo data

```bash
docker compose up -d postgres
npm run db:migrate
npm run seed
```

The repeatable seed creates built-in roles and permissions, the default India market and shipping/tax rules, a sample product collection and catalog, and the admin user configured by `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD`.

### 3. Start the app

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) and sign in at `/admin-login` with the seeded credentials. To use the first-run setup wizard instead, leave both seed admin variables empty and visit `/setup`. Configure payment providers with **test/sandbox** credentials under **Admin > Settings > Payments**; credentials are stored in the encrypted integration vault.

### Verify Quick Start

CI runs `npm run test:quick-start` after a clean install. To run it locally, create an empty
`ecom_quick_start` database on your local PostgreSQL server, set `DATABASE_URL` to that database,
and set the local `AUTH_SECRET` and `ENCRYPTION_KEY` as above. The smoke test applies committed
migrations, seeds twice with disposable credentials, checks the demo records, and waits for the
development server's health endpoint on port 3100. Recreate the disposable database before rerunning it.

## Deploy to Vercel

See [DEPLOY.md](./DEPLOY.md) for deployment steps and troubleshooting. A deployment needs a PostgreSQL connection, `AUTH_SECRET`, and `ENCRYPTION_KEY`; set `SETUP_TOKEN` to protect the first-run `/setup` wizard. Do not deploy the example admin credentials.

## Environment and optional services

`.env.example` documents the variables used by the app. PostgreSQL is the only required local service. Redis-backed shared analytics and rate limiting use optional Upstash REST credentials; development has an in-memory fallback. Tinybird and external media storage are optional.

For sandbox credentials, see [Razorpay Test Mode](https://razorpay.com/docs/payments/payments/test-card-upi-details/), [Stripe test mode](https://docs.stripe.com/testing), or [Cashfree sandbox](https://www.cashfree.com/docs/docs/api-reference/introduction). Use test credentials only.

## Development

```bash
npm run lint       # ESLint
npm run typecheck  # TypeScript
npm test           # Node.js test runner with tsx
npm run build      # Production build
```

See [CONTRIBUTING.md](./CONTRIBUTING.md) for workflow and PR guidance, [SECURITY.md](./SECURITY.md) for vulnerability reporting, and [docs/openapi.yaml](./docs/openapi.yaml) for the REST API specification.

## License

This project is licensed under the [MIT License](./LICENSE).
