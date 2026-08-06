import express from 'express';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import {
  createSessionStore,
  handleChat,
  MODE_META,
  OPTION_MENU,
  SYSTEM_PROMPT,
} from './jarvis.js';

dotenv.config({ path: path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../.env') });

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const store = createSessionStore();
// Default 5173 so Cursor VM preview tunnels hit the full app (UI + API)
const PORT = Number(process.env.PORT || 5173);

app.use(cors());
app.use(express.json({ limit: '1mb' }));

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    name: 'JARVIS',
    hasApiKey: Boolean(process.env.OPENAI_API_KEY || process.env.JARVIS_API_KEY),
  });
});

app.get('/api/meta', (_req, res) => {
  res.json({
    modes: Object.values(MODE_META),
    options: OPTION_MENU,
    commands: [
      '/schnell',
      '/standard',
      '/tief',
      '/elite',
      '/lehrer',
      '/kritik',
      '/brain',
      '/code',
      '/stimme',
      '/text',
      '/status',
      '/opt',
      '/plan',
      '/eli5',
      '/pro',
      '/entscheide',
      '/vergleich',
      '/reset-modus',
    ],
    promptChars: SYSTEM_PROMPT.length,
  });
});

app.post('/api/chat', async (req, res) => {
  try {
    const {
      message,
      sessionId = 'default',
      apiKey,
      baseURL,
      model,
      mode,
    } = req.body || {};

    if (!message || typeof message !== 'string') {
      return res.status(400).json({ error: 'message required' });
    }

    const session = store.get(String(sessionId));
    if (mode && MODE_META[String(mode).toLowerCase()]) {
      session.mode = String(mode).toLowerCase();
    }

    const result = await handleChat({
      session,
      message,
      apiKey,
      baseURL,
      model,
    });

    res.json({
      ...result,
      sessionId: session.id,
      historyLength: session.history.length,
    });
  } catch (err) {
    console.error('[jarvis]', err);
    res.status(500).json({
      error: err.message || 'Internal error',
      hint: 'Prüfe API-Key / Base-URL oder nutze den Offline-Demo-Modus ohne Key.',
    });
  }
});

app.post('/api/reset', (req, res) => {
  const sessionId = String(req.body?.sessionId || 'default');
  const session = store.reset(sessionId);
  res.json({ ok: true, sessionId: session.id, mode: session.mode });
});

// Serve built client in production
const clientDist = path.resolve(__dirname, '../client/dist');
app.use(express.static(clientDist));
app.get(/^(?!\/api).*/, (req, res, next) => {
  const index = path.join(clientDist, 'index.html');
  res.sendFile(index, (err) => (err ? next() : undefined));
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`\n  JARVIS online → http://localhost:${PORT}`);
  console.log(`  API health   → http://localhost:${PORT}/api/health`);
  console.log(
    `  Engine       → ${
      process.env.OPENAI_API_KEY || process.env.JARVIS_API_KEY ? 'LLM' : 'Offline-Demo'
    }\n`
  );
});
