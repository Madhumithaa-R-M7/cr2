import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { env } from './config/env.js';
import { mongoSanitizeMiddleware } from './utils/sanitize.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import healthRoutes from './routes/healthRoutes.js';
import authRoutes from './routes/authRoutes.js';
import matchRoutes from './routes/matchRoutes.js';
import adminRoutes from './routes/adminRoutes.js';

export function createApp({ wsServer = null, simulator = null } = {}) {
  const app = express();

  app.locals.wsServer = wsServer;
  app.locals.simulator = simulator;

  app.set('trust proxy', 1);

  // Security headers
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );

  // Strict CORS with configurable CLIENT_URL
  app.use(
    cors({
      origin(origin, callback) {
        // Allow server-to-server requests / curl / Postman (no Origin header)
        if (!origin) return callback(null, true);
        const normalized = origin.replace(/\/+$/, '');
        if (
          env.CLIENT_ORIGINS.includes('*') ||
          env.CLIENT_ORIGINS.includes(normalized) ||
          (env.NODE_ENV !== 'production' && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(normalized))
        ) {
          return callback(null, true);
        }
        return callback(new Error(`CORS policy blocked origin: ${origin}`));
      },
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization'],
    })
  );

  // Body parsing with size limits
  app.use(express.json({ limit: '100kb' }));
  app.use(express.urlencoded({ extended: false, limit: '100kb' }));

  // Strip MongoDB operators ($gt, $ne, etc.)
  app.use(mongoSanitizeMiddleware);

  // Root info
  app.get('/', (_req, res) => {
    res.json({
      name: 'Krikbuzz Live API',
      tagline: 'Every Ball. Every Fan. Every Moment.',
      health: '/api/health',
      ws: '/ws?matchId=demo&since=0',
    });
  });

  // API routes
  app.use('/api/health', healthRoutes);
  app.use('/api/auth', authRoutes);
  app.use('/api/matches', matchRoutes);
  app.use('/api/admin', adminRoutes);

  // 404 & global error handler
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
