# Project Guide: TVET IAP Liaison Book

This guide provides a comprehensive overview of the TVET IAP Liaison Book project, a digital version of the Rwanda TVET Board Industrial Attachment Program liaison book.

## 1. Project Overview
The TVET IAP Liaison Book is a web application (React + Express + Supabase) designed to digitize the industrial attachment process for learners, teachers, and company supervisors in Rwanda.

- **Purpose**: Manage learner logbooks, evaluations, and certificates for the Industrial Attachment Program (IAP).
- **Key Technologies**:
  - **Frontend**: React 18, Vite, Service Workers (for offline support), Tailwind-like custom styles.
  - **Backend**: Node.js, Express.
  - **Database**: Supabase (PostgreSQL).
  - **Infrastructure**: Docker, Nginx, Caddy (optional for HTTPS).
- **Architecture**: Client-Server architecture with a centralized database. The client is a PWA that can function offline and sync data when a connection is restored.

## 2. Getting Started

### Prerequisites
- Node.js 18+
- npm or yarn
- Docker (optional, for containerized deployment)
- A Supabase account and project

### Installation

1. **Clone the repository**:
   ```bash
   git clone <repository-url>
   cd AIP-Laison-book
   ```

2. **Database Setup**:
   - Run the SQL script found in `iap_liaison.sql` in your Supabase SQL Editor to set up the schema and initial data.

3. **Backend Setup**:
   ```bash
   cd server
   cp .env.example .env
   # Edit .env with your Supabase credentials, JWT_SECRET, and ADMIN credentials
   npm install
   npm run dev # Starts server on http://localhost:5000
   ```

4. **Frontend Setup**:
   ```bash
   cd client
   npm install
   npm run dev # Starts Vite dev server on http://localhost:5173
   ```

### Running Tests
Tests are located in the `server/test/` directory and use Node's built-in test runner.
```bash
cd server
npm test
```

## 3. Project Structure

```
.
├── client/                 # React frontend (Vite)
│   ├── public/             # Static assets and service worker
│   └── src/                # UI components, state management, and business logic
│       ├── admin/          # Admin-specific components
│       ├── App.jsx         # Main routing and entry point
│       ├── scoring.js      # Frontend mark calculation (mirrors server logic)
│       └── rw.json         # Kinyarwanda translations
├── server/                 # Express backend
│   ├── src/                # API routes and controllers
│   │   ├── auth.js         # Authentication logic
│   │   ├── books.js        # Logbook CRUD operations
│   │   ├── scoring.js      # Server-side mark calculation
│   │   └── supabase.js     # Supabase client initialization
│   └── test/               # Node.js tests
├── scripts/                # Database backup and restore scripts
├── iap_liaison.sql         # Database schema and initial data
└── docker-compose.yml      # Docker orchestration
```

## 4. Development Workflow

### Coding Standards
- **JavaScript**: Use ES modules (import/export).
- **Style**: 2-space indentation, single-quoted strings, semicolons.
- **Components**: PascalCase for React components, camelCase for functions/variables.
- **Naming**: Files should have descriptive names; use `.test.js` for test files.

### Testing Approach
- Focus on business logic, specifically **scoring** (`scoring.js`) and **admin rules** (`adminRules.js`).
- Use `node:test` and `node:assert/strict` for backend testing.
- Manual verification for UI changes (offline mode, PWA behavior).

### Build and Deployment
- **Build**: `cd client; npm run build` generates a production bundle in `client/dist/`.
- **Deploy**: Use Docker for deployment. Refer to `DEPLOY.md` for detailed instructions on HTTPS, backups, and security.

### Contribution Guidelines
- Create focused commits with imperative subjects (e.g., `Fix certificate verification`).
- Ensure all tests pass before submitting a pull request.
- Update both frontend and backend `scoring.js` if mark calculations change.

## 5. Key Concepts

- **Book**: The digital logbook for a learner, containing weekly reports, evaluations, and final marks.
- **Roles**:
  - **Learner**: Fills the logbook.
  - **Teacher (School Supervisor)**: Oversees learners, issues certificates.
  - **Company Supervisor**: Conducts evaluations.
  - **Admin (RTB)**: National oversight, school/user management.
- **Offline Sync**: The client uses a service worker and local storage to allow learners to work without internet. Changes are synced when back online.
- **Audit Log**: Every sensitive action (logins, edits, certificate issuance) is tracked in the `audit_log` table.

## 6. Common Tasks

### Adding a New API Endpoint
1. Add the route logic in the relevant file in `server/src/` (e.g., `books.js`).
2. Register the route in `server/src/index.js`.
3. Add a corresponding method in `client/src/api.js`.

### Updating Translations
- Edit `client/src/rw.json` for Kinyarwanda or `client/src/i18n.js` for English strings.

### Modifying Scoring Rules
- **CRITICAL**: Update both `server/src/scoring.js` and `client/src/scoring.js` to ensure consistency between UI feedback and persisted data.

## 7. Troubleshooting

- **CORS Issues**: Ensure `CLIENT_ORIGIN` in `server/.env` matches your frontend URL.
- **Database Connection**: Verify your Supabase URL and Service Key in `server/.env`.
- **Service Worker**: If changes aren't appearing in the browser, try clearing the site data/unregistering the service worker in DevTools.

## 8. References
- [RTB Website](https://www.rtb.gov.rw/)
- [Supabase Documentation](https://supabase.com/docs)
- [React Documentation](https://react.dev/)
- [Express Documentation](https://expressjs.com/)
