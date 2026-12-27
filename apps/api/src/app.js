import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { config } from './config.js';
import { query } from './db.js';
import authRoutes from './routes/auth.js';
import learningRoutes from './routes/learning.js';
import examsRoutes from './routes/exams.js';
import tutorRoutes from './routes/tutor.js';
import adminRoutes from './routes/admin.js';
import materialsRoutes from './routes/materials.js';

export const app = express();
app.disable('x-powered-by');
// Render terminates TLS at its proxy and forwards the original client IP.
// Trust the single platform proxy so express-rate-limit can safely read X-Forwarded-For.
app.set('trust proxy', 1);
app.use(helmet());
app.use(cors({ origin: config.webOrigin.split(',').map(value => value.trim()), credentials: false }));
app.use(express.json({ limit: '32kb' }));
app.use('/api', rateLimit({ windowMs: 15 * 60 * 1000, limit: 300, standardHeaders: 'draft-7', legacyHeaders: false }));
app.get('/api/health', async (_req, res) => {
  try {
    await query('SELECT 1');
    return res.json({ status: 'ok', service: 'ethioprep-api', database: 'connected', timestamp: new Date().toISOString() });
  } catch (error) {
    console.error('Health check database failure:', error.message);
    return res.status(503).json({ status: 'error', service: 'ethioprep-api', database: 'unavailable', timestamp: new Date().toISOString() });
  }
});
app.use('/api/auth', rateLimit({ windowMs: 15 * 60 * 1000, limit: 20 }), authRoutes);
app.use('/api/learning', learningRoutes);
app.use('/api/exams', examsRoutes);
app.use('/api/tutor', rateLimit({ windowMs: 60 * 1000, limit: 12, standardHeaders: 'draft-7', legacyHeaders: false }), tutorRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/materials', materialsRoutes);
app.use((_req, res) => res.status(404).json({ error: 'Route not found.' }));
app.use((error, _req, res, _next) => {
  console.error(error);
  const status = error.status || 500;
  res.status(status).json({ error: status >= 500 ? 'An unexpected server error occurred.' : error.message });
});
