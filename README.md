# TVET IAP Liaison Book (React + Express + Supabase)

Digital version of a school's Industrial Attachment Program liaison book (2025).

```
client/    React (Vite) app, Kinyarwanda and English, works offline
server/    Express API connected to Supabase Postgres
scripts/   PostgreSQL backup and restore helpers
docker-compose.yml   app containers (Supabase is hosted separately)
DEPLOY.md  putting it online, security and privacy checklist
```

## What it does
| Who | Can |
|---|---|
| **Learner** | Edit their profile and self-evaluation; view competencies, other book sections, marks and the certificate |
| **Teacher** (school supervisor) | Open books for learners at their registered school; edit competencies, school visits, final interview marks and theory marks |
| **Company supervisor** | Open books that name their email; edit company profile fields and company evaluations |
| **School administrator** | Manage the school, approve teachers, see reports, **download Excel**, see the activity log |
| **Anyone** | Scan the certificate QR code to check it is genuine (no login) |

Other features: Kinyarwanda/English, works with no internet (saves on the device, uploads later), automatic marks, printable pages.

## Quick start (development)
Needs Node.js 18+ and a Supabase project.

1. Run `iap_liaison.sql` in the Supabase SQL Editor to create the schema and import the included data.
2. Configure and start the API and frontend:
```
cd server && cp .env.example .env     # set Supabase URL/key, JWT_SECRET, and admin credentials
npm install && npm run dev            # http://localhost:5000
cd client && npm install && npm run dev   # http://localhost:5173
```
The server key must stay in the server environment and must never be exposed as a `VITE_` variable. On a fresh database, the API creates the initial administrator from `ADMIN_EMAIL` and `ADMIN_PASSWORD`; when importing existing users, their accounts are preserved.

Log in with the configured school administrator. Lycée Saint Alexandre Sauli de Muhura is the only school included by default.
Teachers must be approved by the admin before they can log in.

**Schools:** the sign-up form lets people choose from the configured school list. New school creation during registration is disabled by default; the administrator can manage the list in the Schools tab.

## Quick start (app containers with Docker)
```
cp .env.example .env     # set Supabase URL/key, JWT_SECRET and admin credentials
docker compose up -d --build     # open http://localhost
```
The Compose stack does not run a database container; it connects to the configured Supabase project.

## Tests
```
cd server && npm test
```
Covers role-based book-field permissions and marking rules (evaluation /100, workplace /50, report /30, theory /20).

## How it is organised
- Each learner's book is stored as JSON in `books.data`. For reports, the server also keeps `days_recorded`, `hours`, `eval_score` and `final_mark` as columns, recalculated on every save (`server/src/scoring.js`, same rules as `client/src/scoring.js`).
- Editing sends only the changed fields (PATCH), so concurrent edits do not overwrite each other. The API also rejects fields a user's role cannot edit.
- Teachers see learners of their own school. Company access is limited to books assigned to their email. Learners can edit profile and self-evaluation fields but cannot edit competencies or other sections.
- Company supervisors cannot change the email used to assign their access. Every login, edit by a supervisor, approval, certificate and export is written to `audit_log`.

## API
| Method | Path | Who |
|---|---|---|
| POST | /api/auth/register, /api/auth/login | anyone (rate limited) |
| GET | /api/schools | anyone (for the sign-up form) |
| GET, PUT, PATCH | /api/books/me | learner (GET own book; writes own profile and self-evaluation fields only) |
| GET | /api/books/me/certificate, /api/books/:id/certificate | learner / authorized teacher or company supervisor |
| GET | /api/books | teacher, company |
| GET, PATCH | /api/books/:id | teacher (learners in own school), company (books assigned to their email); PATCH fields are role-limited |
| GET | /api/verify/:code | public |
| GET, POST | /api/admin/stats, schools, teachers/pending, teachers/:id/approve | admin |
| GET | /api/admin/reports, /reports/export.xlsx, /reports/audit | admin |
| GET | /api/integration/summary | School systems, header `x-api-key` (only if SCHOOL_API_KEY is set) |

## Known limits
- The marking weights follow the 2025 school IAP handbook. The PDF lists 15 points for some groups that have four 0-5 statements (=20); we scale each group to its stated points. School administrators should confirm.
- Kinyarwanda text was written without an official glossary. Ask school staff to review `client/src/rw.json` (one line per phrase).
- No district-level admin role yet: the admin sees everything and can filter by district.
- Not yet load-tested; run a pilot in 1-3 schools first.

## Admin panel (school administrator)
Log in as the admin (ADMIN_EMAIL / ADMIN_PASSWORD). Tabs:
- **Overview**: what needs attention (pending teachers, unverified schools, failed logins), totals, system state.
- **Users**: search/filter, add, edit, approve, disable/enable, reset password (one-time temporary password shown once), delete. The last admin cannot be removed or disabled.
- **Schools**: add, import ("Name; District"), edit, verify, merge duplicates, delete (blocked if it has users).
- **Learners**, **Certificates** (withdraw/restore; a withdrawn QR shows "not valid"), **Reports** (district filter, Excel), **Activity** (filters, CSV).
- **Settings**: open/close registration, allow/forbid new typed schools, maintenance mode (only admins can use the system), announcement banner.
Disabled users are logged out within ~10 seconds. API: `/api/admin/*`, public `GET /api/settings`.
"# AIP-Laison-book" 
