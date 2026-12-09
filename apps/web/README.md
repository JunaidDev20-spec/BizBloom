# BizBloom — Web App

The BizBloom web client: a React 19 + TypeScript + Vite application providing the login experience, admin, teacher and student dashboards for the BizBloom school entrepreneurship platform.

## Development

```bash
pnpm install
pnpm dev        # Vite dev server on http://localhost:5173
```

The dev server proxies API calls to the backend at `http://localhost:5000` (override with `VITE_API_URL`).

## Scripts

- `pnpm dev` — start the dev server
- `pnpm build` — production build to `dist/`
- `pnpm test` — run the Vitest + Testing Library suite
- `pnpm exec tsc -b` — typecheck

## Authentication

Users sign in with their school email address and password. In development, a Testing section below the login form offers demo-account autofill (served by the API only when `DEMO_LOGIN_PANEL=true` and the server is not in production mode).
