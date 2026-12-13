import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import cors from 'cors';
import { Server as SocketServer } from 'socket.io';
import { initDatabase, getDbMode } from './config/db.js';
import { seedIfEmpty, backfillServiceImages } from './seed.js';
import authRoutes from './routes/auth.js';
import serviceRoutes from './routes/services.js';
import billRoutes from './routes/bills.js';
import customerRoutes from './routes/customers.js';
import staffRoutes from './routes/staff.js';
import expenseRoutes from './routes/expenses.js';
import inventoryRoutes from './routes/inventory.js';
import analyticsRoutes from './routes/analytics.js';
import adminRoutes from './routes/admin.js';
import appointmentRoutes from './routes/appointments.js';
import voucherRoutes from './routes/vouchers.js';
import { db } from './config/db.js';

const PORT = Number(process.env.PORT) || 5600;

const app = express();
const server = http.createServer(app);
const io = new SocketServer(server, {
  cors: { origin: '*', methods: ['GET', 'POST', 'PUT', 'DELETE'] },
});

app.set('io', io);

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const UPLOADS_DIR = process.env.VERCEL
  ? '/tmp/glowandgo-uploads'
  : path.resolve(__dirname, '../uploads');
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

app.use(cors({ origin: '*' }));
app.use(express.json({ limit: '15mb' }));
app.use('/uploads', express.static(UPLOADS_DIR));

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', studio: 'GLOW & GO STUDIO', dbMode: getDbMode(), time: new Date().toISOString() });
});

app.use('/api/auth', authRoutes);
app.use('/api/services', serviceRoutes);
app.use('/api/bills', billRoutes);
app.use('/api/customers', customerRoutes);
app.use('/api/staff', staffRoutes);
app.use('/api/expenses', expenseRoutes);
app.use('/api/inventory', inventoryRoutes);
app.use('/api/analytics', analyticsRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/appointments', appointmentRoutes);
app.use('/api/vouchers', voucherRoutes);

// Single-Port Production Mode: serve client/dist when built
const CLIENT_DIST = path.resolve(__dirname, '../../client/dist');
if (fs.existsSync(CLIENT_DIST)) {
  app.use(express.static(CLIENT_DIST));
  app.get(/^\/(?!api|uploads|socket\.io).*/, (req, res) => {
    res.sendFile(path.join(CLIENT_DIST, 'index.html'));
  });
}

const BACKUPS_DIR = process.env.VERCEL
  ? '/tmp/glowandgo-backups'
  : path.resolve(__dirname, '../backups');
async function runDailyBackupSnapshot() {
  try {
    if (!fs.existsSync(BACKUPS_DIR)) {
      fs.mkdirSync(BACKUPS_DIR, { recursive: true });
    }
    const today = new Date().toISOString().slice(0, 10);
    const outFile = path.join(BACKUPS_DIR, `glowandgo-backup-${today}.json`);
    const snapshot = await db.exportAll();
    if (Array.isArray(snapshot.users)) {
      snapshot.users = snapshot.users.map(({ passwordHash, ...rest }) => rest);
    }
    fs.writeFileSync(outFile, JSON.stringify({ backedUpAt: new Date().toISOString(), data: snapshot }, null, 2), 'utf8');
  } catch (err) {
    console.warn('[Backup] Daily snapshot skipped:', err.message);
  }
}

io.on('connection', (socket) => {
  socket.emit('studio:connected', { message: 'Connected to Glow & Go Studio live stream' });
});

let initPromise = null;
export function ensureInitialized() {
  if (!initPromise) {
    initPromise = (async () => {
      await initDatabase();
      await seedIfEmpty();
      await backfillServiceImages();
    })();
  }
  return initPromise;
}

if (!process.env.VERCEL) {
  ensureInitialized()
    .then(async () => {
      await runDailyBackupSnapshot();
      setInterval(runDailyBackupSnapshot, 24 * 60 * 60 * 1000).unref();
      server.on('error', (err) => {
        if (err.code === 'EADDRINUSE') {
          console.error(`[API] Port ${PORT} is already in use. Close the existing server or set PORT in server/.env.`);
          process.exit(1);
        }
        throw err;
      });
      server.listen(PORT, () => {
        console.log(`[API] Glow & Go Studio Server running on http://localhost:${PORT}`);
      });
    })
    .catch((err) => {
      console.error('[Fatal]', err);
      process.exit(1);
    });
}

export default app;
