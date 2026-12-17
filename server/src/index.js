import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { initializeSupabase, rows } from './db.js';
import { supabase } from './supabase.js';
import admin from './admin.js';
import reports, { integration } from './reports.js';
import verify from './verify.js';
import { getSettings } from './settings.js';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import auth from './auth.js';
import books from './books.js';
import academic from './academic.js';
import {iaAdmin,iaUser} from './ia.js';
import {logbookAdmin,logbookParticipant} from './logbooks.js';
import {assessmentAdmin,assessmentParticipant} from './assessments.js';
import {adminTeacherReportRouter,teacherReportRouter} from './teacherReports.js';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { checkSupabaseConnection } from './supabase.js';
// First run: create server/.env (from .env.example) and generate a private JWT_SECRET automatically.
const js = process.env.JWT_SECRET;
if (!js || js.startsWith('replace-with')) {
  if (process.env.NODE_ENV === 'production') { console.error('\nSet JWT_SECRET in the environment.\n'); process.exit(1) }
  const envPath = fileURLToPath(new URL('../.env', import.meta.url));
  const examplePath = fileURLToPath(new URL('../.env.example', import.meta.url));
  const secret = crypto.randomBytes(48).toString('hex');
  let txt = fs.existsSync(envPath) ? fs.readFileSync(envPath, 'utf8') : (fs.existsSync(examplePath) ? fs.readFileSync(examplePath, 'utf8') : '');
  txt = /^JWT_SECRET=.*$/m.test(txt) ? txt.replace(/^JWT_SECRET=.*$/m, 'JWT_SECRET=' + secret) : txt + (txt && !txt.endsWith('\n') ? '\n' : '') + 'JWT_SECRET=' + secret + '\n';
  fs.writeFileSync(envPath, txt);
  process.env.JWT_SECRET = secret;
  console.log('Generated a private JWT_SECRET and saved it in server/.env');
}
const app = express();
let dbReady = false;
app.set('trust proxy', process.env.TRUST_PROXY ? (process.env.TRUST_PROXY === 'true' ? 1 : Number(process.env.TRUST_PROXY) || process.env.TRUST_PROXY) : 1);
app.use(helmet());
const origins = (process.env.CLIENT_ORIGIN || 'http://localhost:5173').split(',').map(x => x.trim().replace(/\/+$/, '')).filter(Boolean);
app.use(cors({ origin: origins }));
const limit = (windowMin, max) => rateLimit({ windowMs: windowMin * 60000, limit: max, standardHeaders: true, legacyHeaders: false, message: { error: 'Too many requests. Please wait a few minutes and try again.' } });
app.use('/api', limit(1, 300));
app.use('/api/auth/login', limit(15, 20));
app.use('/api/auth/register', limit(60, 20));
app.use('/api/verify', limit(1, 30));
app.use(express.json({ limit: '1mb' }));
app.get('/api/health', async (q, s) => {
  let supabase = { configured: false, connected: false };
  try { supabase = await checkSupabaseConnection() } catch (e) { supabase = { configured: true, connected: false, error: e.message } }
  s.json({ ok: true, database: dbReady, supabase });
});
app.use('/api', (req, res, next) => dbReady ? next() : res.status(503).json({ error: 'Supabase is not connected. Check SUPABASE_URL and SUPABASE_SECRET_KEY in the server environment.' }));
app.get('/api/schools', async (q, s) => {
  const schools = await rows(supabase.from('schools').select('id,name,district').eq('verified', true).order('name'));
  s.json({ schools });
});
app.get('/api/settings', async (q, s) => { const c = await getSettings(); s.json({ announcement: c.announcement, registration_open: c.registration_open === '1', maintenance: c.maintenance === '1' }) });
app.use('/api/auth', auth);
app.use('/api/admin/reports', reports);
app.use('/api/admin/reports/teacher-reports', adminTeacherReportRouter);
app.use('/api/admin/academic', academic);
app.use('/api/admin/ia', iaAdmin);
app.use('/api/ia', iaUser);
app.use('/api/admin/logbooks', logbookAdmin);
app.use('/api/logbooks', logbookParticipant);
app.use('/api/admin/assessments', assessmentAdmin);
app.use('/api/assessments', assessmentParticipant);
app.use('/api/teacher-reports',teacherReportRouter);
app.use('/api/admin', admin);
app.use('/api/verify', verify);
app.use('/api/integration', integration);
app.use('/api/books', books);
app.use((err, req, res, next) => {
  console.error(err);
  if (err?.code === 'PGRST205') {
    const missing = /Could not find the table ['`]([^'`]+)['`]/i.exec(err.message||'')?.[1];
    return res.status(503).json({
      error: missing
        ? `Database migration required: ${missing} is not available. Apply the Supabase migrations and reload the schema.`
        : 'Database migration required: a Supabase table is not available in the API schema cache. Apply the migrations and reload the schema.',
      code: 'PGRST205'
    });
  }
  res.status(500).json({ error: 'Server error: ' + (err.code || err.message) });
});
const port = process.env.PORT || 5000;
app.listen(port, () => console.log('API running on port ' + port));
(async function connect() {
  try {
    const status = await checkSupabaseConnection();
    if (!status.configured) throw new Error('Set SUPABASE_URL and SUPABASE_SECRET_KEY in the server environment.');
    await initializeSupabase();
    dbReady = true; console.log('Supabase connected.');
  }
  catch (e) {
    if (e.code === 'WEAK_ADMIN_PASSWORD') { console.error('\n' + e.message + '\n'); process.exit(1) }
    console.error('Supabase connection failed: ' + (e.code || e.message) + ' Retrying in 5 s...');
    setTimeout(connect, 5000);
  }
})();
