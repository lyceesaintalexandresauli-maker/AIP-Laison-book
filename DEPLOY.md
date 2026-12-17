# Putting the system online

## 1. Supabase and application server
Create a Supabase project, then run `iap_liaison.sql` in its SQL Editor to install the PostgreSQL schema and import the supplied data. To upgrade an existing installation, back up the project and run `server/migrations/001_academic_ia.sql` followed by `supabase/migrations/20261216140000_create_teacher_weekly_reports.sql` in the Supabase SQL Editor. These additive migrations preserve the legacy tables and rows, including `books.data` JSON and existing certificates. Keep the Supabase secret key server-side; never put it in a `VITE_` variable or expose it in the browser.

For the API and web app, use a small Linux server with Docker installed.
```
git clone <your repo> iap && cd iap
cp .env.example .env && nano .env      # Supabase URL/secret key, JWT_SECRET, admin credentials, CLIENT_ORIGIN=https://your-domain
docker compose up -d --build
```
The API creates an administrator from `ADMIN_EMAIL` and `ADMIN_PASSWORD` only when the database has no admin. Set a unique `JWT_SECRET` (for example, generate one with `openssl rand -hex 48`). The API refuses to start if the production admin password is the example value.

If the frontend is hosted separately from the API, set `VITE_API_URL` to the public API base URL, including `/api` (for example, `https://api.example.rw/api`), before building the client. Set the API server's `CLIENT_ORIGIN` to the frontend's exact HTTPS origin (for example, `https://aip-laison-book.net`) so browser requests pass CORS checks. Leave `VITE_API_URL` empty when using the included Docker/Nginx setup or the local Vite proxy.

## 2. HTTPS (required)
Passwords and learners' data must never travel over plain HTTP. Easiest: put Caddy in front, it gets certificates by itself.
```
# /etc/caddy/Caddyfile
iap.example.rw {
  reverse_proxy localhost:80
}
```
Then set `WEB_PORT=8080` in `.env` and `reverse_proxy localhost:8080`, and `CLIENT_ORIGIN=https://iap.example.rw`.
Offline mode (service worker) only works over HTTPS.

## 3. Backups
Supabase project backups and point-in-time recovery are managed from the Supabase dashboard, subject to your project plan. The optional helper scripts use `pg_dump` / `pg_restore`; install PostgreSQL client tools and set `SUPABASE_DB_URL` in the root `.env` to the project's PostgreSQL connection string before scheduling them.
```
crontab -e
0 2 * * * cd /path/to/iap && ./scripts/backup.sh >> backups/backup.log 2>&1
```
Copy `backups/` to a second machine or storage regularly. Test a restore (`./scripts/restore.sh <file>`) on a spare server before you need it.

## 4. Before real learners use it
- [ ] HTTPS working; Supabase secret key is only configured on the API server
- [ ] Admin password changed after first login; only 1-2 people know it
- [ ] Backups run and a restore has been tested
- [ ] Reviewed the Kinyarwanda text with school staff / a teacher
- [ ] School administrators confirmed the marking weights and certificate wording
- [ ] Pilot in 1-3 schools for at least one full IAP period
- [ ] Privacy: the system holds names, phones and emails of learners (many under 18). Rwanda's data-protection law (Law N° 058/2021) applies. Confirm with a legal adviser or the National Cyber Security Authority: the legal basis and consent of parents/guardians, how long data is kept, and whether data may be hosted outside Rwanda (transfer abroad is restricted). Hosting inside Rwanda is the safest choice.
- [ ] Decide who may see which data and write it in a short policy for schools

## 5. Updating
```
git pull && docker compose up -d --build
```
Database schema changes must be applied to Supabase separately. Take a backup first.

### Troubleshooting PGRST205

`PGRST205` means PostgREST cannot find a requested table in the schemas exposed to the API. Confirm in Supabase **SQL Editor** that the relevant migration ran successfully, then run `NOTIFY pgrst, 'reload schema';` or restart/reload the Supabase API. Existing installations need both `server/migrations/001_academic_ia.sql` and `supabase/migrations/20261216140000_create_teacher_weekly_reports.sql`. If the 205 response is for `public.teacher_reports`, the teacher-report migration has not been applied or the project has not reloaded its schema cache.

## 6. Giving school systems access
Set `SCHOOL_API_KEY` in `.env`. A school system can call `GET https://your-domain/api/integration/summary` with header `x-api-key: <key>` and get school totals as JSON (no personal data).
