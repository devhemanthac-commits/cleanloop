import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { secureHeaders } from 'hono/secure-headers';
import { ZodError } from 'zod';
import { HttpError, loadSessionUser } from './lib/auth';
import { randomId } from './lib/crypto';
import { sessionRoutes } from './routes/session';
import { profileRoutes } from './routes/profile';
import { membershipRoutes } from './routes/membership';
import { mediaRoutes } from './routes/media';
import { reportRoutes } from './routes/reports';
import { teamRoutes } from './routes/teams';
import { assignmentRoutes } from './routes/assignments';
import { innovationRoutes } from './routes/innovations';
import { mapRoutes } from './routes/map';
import { sponsorshipRoutes, volunteerRoutes } from './routes/sponsorships';
import { contactRoutes, notificationRoutes } from './routes/notifications';
import { studentRoutes } from './routes/student';
import { facultyRoutes } from './routes/faculty';
import { adminRoutes } from './routes/admin';
import type { AppVariables, Env } from './types';

export function createApp() {
  const app = new Hono<{ Bindings: Env; Variables: AppVariables }>();

  app.use('*', async (c, next) => {
    c.set('requestId', randomId('req'));
    await next();
  });

  app.use(
    '*',
    secureHeaders({
      contentSecurityPolicy: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", 'https://maps.googleapis.com'],
        connectSrc: ["'self'", 'https://maps.googleapis.com', 'https://*.googleapis.com'],
        styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
        fontSrc: ["'self'", 'https://fonts.gstatic.com'],
        imgSrc: [
          "'self'",
          'data:',
          'blob:',
          'https://tile.openstreetmap.org',
          'https://maps.googleapis.com',
          'https://maps.gstatic.com',
          'https://*.gstatic.com',
          'https://*.googleapis.com',
        ],
      },
      xFrameOptions: 'DENY',
      referrerPolicy: 'strict-origin-when-cross-origin',
    })
  );

  app.use('/api/*', async (c, next) => {
    const allowedList = (c.env.ALLOWED_ORIGINS || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const corsMiddleware = cors({
      origin: (origin) => (allowedList.includes(origin) ? origin : ''),
      credentials: true,
      allowMethods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
      allowHeaders: ['Content-Type', 'X-CleanLoop-CSRF'],
    });
    return corsMiddleware(c, next);
  });

  // Strict Origin validation for browser state-changing requests (CSRF defense)
  app.use('/api/*', async (c, next) => {
    const method = c.req.method.toUpperCase();
    if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
      const origin = c.req.header('origin');
      if (origin) {
        const allowedList = (c.env.ALLOWED_ORIGINS || '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
        if (!allowedList.includes(origin)) {
          throw new HttpError(403, 'CSRF_ORIGIN_MISMATCH', 'Cross-origin mutation denied.');
        }
      }
    }
    await next();
  });

  app.use('/api/*', async (c, next) => {
    const user = await loadSessionUser(c);
    c.set('user', user);
    await next();
  });

  app.get('/api/health', (c) => {
    return c.json({
      ok: true,
      service: 'cleanloop-v2-api',
      environment: c.env.ENVIRONMENT || 'unknown',
    });
  });

  app.route('/api/session', sessionRoutes);
  app.route('/api/profile', profileRoutes);
  app.route('/api/membership', membershipRoutes);
  app.route('/api/media', mediaRoutes);
  app.route('/api/reports', reportRoutes);
  app.route('/api/teams', teamRoutes);
  app.route('/api/assignments', assignmentRoutes);
  app.route('/api/cleanup', assignmentRoutes);
  app.route('/api/innovations', innovationRoutes);
  app.route('/api', mapRoutes);
  app.route('/api/sponsorships', sponsorshipRoutes);
  app.route('/api/volunteer-requests', volunteerRoutes);
  app.route('/api/notifications', notificationRoutes);
  app.route('/api/contact', contactRoutes);
  app.route('/api/student', studentRoutes);
  app.route('/api/faculty', facultyRoutes);
  app.route('/api/admin', adminRoutes);

  app.onError((err, c) => {
    const requestId = c.get('requestId') || 'unknown';
    if (err instanceof HttpError) {
      return c.json(
        {
          error: err.code,
          message: err.message,
          requestId,
        },
        err.statusCode as 400 | 401 | 403 | 404 | 409 | 429 | 500 | 503
      );
    }

    if (err instanceof ZodError) {
      return c.json(
        {
          error: 'VALIDATION_ERROR',
          message: err.issues[0]?.message || 'Invalid request payload.',
          issues: err.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
          requestId,
        },
        400
      );
    }

    console.error(`[${requestId}] Unhandled error:`, err);
    return c.json(
      {
        error: 'INTERNAL_ERROR',
        message: 'An unexpected server error occurred.',
        requestId,
      },
      500
    );
  });

  return app;
}

const app = createApp();
export default app;
