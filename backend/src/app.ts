import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import hpp from 'hpp';
import { pinoHttp } from 'pino-http';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { isDatabaseHealthy } from './config/database.js';
import { Errors } from './utils/errors.js';
import { generalApiLimiter } from './middleware/rateLimit.js';
import { csrfOriginGuard } from './middleware/csrf.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import authRoutes from './routes/authRoutes.js';
import formRoutes from './routes/formRoutes.js';
import locationRoutes from './routes/locationRoutes.js';
import submissionRoutes from './routes/submissionRoutes.js';
import publicRoutes from './routes/publicRoutes.js';
import googleRoutes from './routes/googleRoutes.js';
import dashboardRoutes from './routes/dashboardRoutes.js';
import paymentRoutes from './routes/paymentRoutes.js';
import whatsappRoutes from './routes/whatsappRoutes.js';
import webhookRoutes from './routes/webhookRoutes.js';
import accessRoutes from './routes/accessRoutes.js';
import adminRoutes from './routes/adminRoutes.js';
import offerRoutes from './routes/offerRoutes.js';
import logRoutes from './routes/logRoutes.js';
import externalLogRoutes from './routes/externalLogRoutes.js';

export function createApp() {
  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  if (env.isProduction) {
    app.use((req, res, next) => {
      if (req.headers['x-forwarded-proto'] && req.headers['x-forwarded-proto'] !== 'https') {
        return res.redirect(301, `https://${req.headers.host}${req.originalUrl}`);
      }
      next();
    });
  }

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
          fontSrc: ["'self'", 'https://fonts.gstatic.com'],
          imgSrc: ["'self'", 'data:', 'blob:'],
          connectSrc: ["'self'"],
          frameAncestors: ["'none'"],
        },
      },
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    }),
  );

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin) return callback(null, true);
        if (env.allowedOrigins.includes(origin)) {
          return callback(null, true);
        }
        return callback(Errors.forbidden('Origin not allowed by CORS'));
      },
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: [
        'Content-Type',
        'Authorization',
        'X-Business-Id',
        'X-Idempotency-Key',
        'X-Requested-With',
      ],
    }),
  );

  app.use(compression());
  app.use(
    express.json({
      limit: '512kb',
      verify: (req, _res, buf) => {
        if ((req as express.Request).originalUrl?.startsWith('/api/webhooks/')) {
          (req as express.Request & { rawBody?: Buffer }).rawBody = buf;
        }
      },
    }),
  );
  app.use(express.urlencoded({ extended: false, limit: '256kb' }));
  app.use(cookieParser(env.COOKIE_SECRET));
  app.use(hpp());

  if (!env.isTest) {
    app.use(
      pinoHttp({
        logger,
        autoLogging: {
          ignore: (req) =>
            req.url === '/api/health' || req.url === '/health' || req.url === '/api/ping',
        },
      }),
    );
  }

  // Google Search Console ownership verification for backend domain
  app.get('/googled5563c82563058b6.html', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).type('text/html; charset=utf-8').send('google-site-verification: googled5563c82563058b6.html');
  });

  // Lightweight unthrottled health & uptime endpoints for Render / UptimeRobot
  app.get(['/api/ping', '/health'], (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).json({
      status: 'ok',
      service: 'qrflow-api',
      uptimeSeconds: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/api/health', async (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const dbOk = await isDatabaseHealthy();
    if (dbOk) {
      return res.json({
        status: 'ok',
        service: 'qrflow-api',
        database: 'mongodb-connected',
        uptimeSeconds: Math.floor(process.uptime()),
        timestamp: new Date().toISOString(),
      });
    }
    return res.status(503).json({
      status: 'degraded',
      service: 'qrflow-api',
      database: 'unavailable',
    });
  });

  app.use('/api', generalApiLimiter);
  app.use(csrfOriginGuard);

  app.use('/api/auth', authRoutes);
  app.use('/api/forms', formRoutes);
  app.use('/api/locations', locationRoutes);
  app.use('/api/submissions', submissionRoutes);
  app.use('/api/public', publicRoutes);
  app.use('/api/integrations', googleRoutes);
  app.use('/api/dashboard', dashboardRoutes);
  app.use('/api/payments', paymentRoutes);
  app.use('/api/whatsapp', whatsappRoutes);
  app.use('/api/webhooks', webhookRoutes);
  app.use('/api/access', accessRoutes);
  app.use('/api/admin', adminRoutes);
  app.use('/api/offers', offerRoutes);
  app.use('/api/logs', logRoutes);
  app.use('/api/external-logs', externalLogRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
