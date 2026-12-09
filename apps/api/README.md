# BizBloom — API

The BizBloom backend: an Express 5 + TypeScript API with Prisma 6 on PostgreSQL, providing authentication (email + password, JWT), institutional workflows, and the financial subsystem (inventory, sales, expenses, reversals) for the BizBloom school entrepreneurship platform.

## Development

```bash
pnpm install
cp .env.example .env   # fill in DATABASE_URL and JWT_SECRET
pnpm exec prisma migrate deploy
pnpm db:seed           # demo accounts (see .env.example for DEMO_LOGIN_PANEL)
pnpm dev               # tsx watch on http://localhost:5000
```

## Scripts

- `pnpm dev` — dev server
- `pnpm build` — compile to `dist/`
- `pnpm test` — Vitest integration suite (requires a seeded database)
- `pnpm typecheck` — `tsc --noEmit`
- `pnpm db:seed` — idempotent demo seed

## Shared package

Zod schemas and types live in `@bizbloom/shared` (`packages/shared`).
