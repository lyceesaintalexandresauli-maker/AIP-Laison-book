# Repository Guidelines

## Project Structure

- `client/` contains the React 18 and Vite interface. Screens and shared UI live in `client/src/`; static assets and the service worker are in `client/public/`.
- `server/` contains the Express API in `server/src/` and Node's built-in test files in `server/test/`.
- `iap_liaison.sql` defines/imports the Supabase schema and data. `scripts/` holds database backup and restore helpers. `docker-compose.yml` and each app's Dockerfile support container deployment; see `DEPLOY.md` for deployment details.

## Build, Test, and Development

Run commands from the indicated app directory after `npm install`:

- `cd server; npm run dev` starts the API with Node watch mode on port 5000.
- `cd server; npm test` runs the Node test suite (`node --test`).
- `cd client; npm run dev` starts the Vite development server, usually on port 5173.
- `cd client; npm run build` creates the production bundle in `client/dist/`; `npm run preview` serves that bundle locally.
- From the repository root, `docker compose up -d --build` starts the app containers. The database is hosted in Supabase, not Compose.

## Style and Naming

Use JavaScript ES modules throughout. Match nearby code: two-space indentation, single-quoted strings, and semicolons. Use descriptive camelCase for functions and variables, PascalCase for React components, and `.test.js` for tests. Keep UI changes in `client/src/` and API logic in focused modules under `server/src/`; update both scoring implementations when changing mark calculations.

## Testing

Tests use `node:test` and `node:assert/strict`; add cases under `server/test/` named `*.test.js`. Cover normal and boundary cases for scoring, admin rules, and API behavior. Run `cd server; npm test` after server changes. For UI changes, also run `cd client; npm run build` to catch bundling errors. No separate coverage threshold or frontend test runner is configured.

## Commits and Pull Requests

The visible Git history has only a few short, informal subjects and no established convention. Use concise imperative subjects, for example `Fix certificate verification`. Pull requests should explain the user-visible or API change, list relevant checks, link related issues when available, and include screenshots for visual changes. Call out SQL/schema or environment changes explicitly.

## Configuration and Data Safety

Copy `server/.env.example` to `server/.env` for local secrets. Keep Supabase service keys, `JWT_SECRET`, admin credentials, and optional `SCHOOL_API_KEY` on the server; never expose them through `VITE_` variables or commit `.env` files. Use a non-default random JWT secret outside local development.
