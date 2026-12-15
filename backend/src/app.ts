import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import morgan from 'morgan';
import { checkDbHealth } from './config/db.js';
import { env } from './config/env.js';
import { csrfProtection } from './middleware/csrf.middleware.js';
import { ForbiddenError } from './utils/errors.js';
import { errorHandler, notFoundHandler } from './middleware/error.middleware.js';
import { generalApiLimiter } from './middleware/rateLimit.middleware.js';
import apiRoutes from './routes/index.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || env.corsOriginList.includes(origin)) {
          callback(null, true);
          return;
        }
        callback(new ForbiddenError('Origin not allowed by CORS'));
      },
      credentials: true,
      methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'Idempotency-Key', 'X-Requested-With'],
    })
  );

  app.use(cookieParser());
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: false, limit: '1mb' }));

  if (env.NODE_ENV !== 'test') {
    app.use(morgan('combined'));
  }

  app.use('/api', generalApiLimiter);
  app.use('/api', csrfProtection);

  app.get('/api/health', async (_req, res) => {
    const db = await checkDbHealth();
    res.status(db.connected ? 200 : 503).json({
      service: 'life-link-api',
      status: db.connected ? 'ok' : 'degraded',
      database: db.connected ? 'connected' : 'disconnected',
      supabaseConfigured: env.isSupabaseConfigured,
      smtpConfigured: env.isSmtpConfigured,
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api', apiRoutes);
  app.use('/api', notFoundHandler);

  if (process.env.SERVE_STATIC === 'true') {
    const frontendDist = path.resolve(__dirname, '..', '..', 'frontend', 'dist');
    if (fs.existsSync(frontendDist)) {
      app.use(express.static(frontendDist));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(frontendDist, 'index.html'));
      });
    }
  }

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

const app = createApp();

export default app;
