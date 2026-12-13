import express from 'express';
import helmet from 'helmet';
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import authRoutes from './routes/auth.js';
import apiRoutes from './routes/api.js';
import { requireAuth } from './auth.js';
import { HttpError } from './validation.js';

const dist = resolve(dirname(fileURLToPath(import.meta.url)), '../../client/dist');

export function createApp(db, { demoEnabled = process.env.ENABLE_DEMO !== 'false' } = {}) {
  const app = express();
  // Behind a hosting provider's proxy, set TRUST_PROXY=1 so rate limits see real client IPs.
  if (process.env.TRUST_PROXY) app.set('trust proxy', Number(process.env.TRUST_PROXY));
  app.use(helmet({
    contentSecurityPolicy: { directives: { 'upgrade-insecure-requests': null } },
    strictTransportSecurity: false, // enable at the HTTPS proxy in production
  }));
  app.use(express.json({ limit: '50kb' }));

  // CSRF defence in depth (cookie is already SameSite=Strict): browsers cannot
  // add this header cross-origin without a CORS preflight, which we never allow.
  app.use('/api', (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    if (!['GET', 'HEAD'].includes(req.method) && req.get('x-requested-with') !== 'spt') {
      throw new HttpError(403, 'Request blocked.');
    }
    req.body ??= {};
    next();
  });

  app.get('/api/health', (req, res) => res.json({ ok: true }));
  app.use('/api/auth', authRoutes(db, { demoEnabled }));
  app.use('/api', requireAuth(db), apiRoutes(db));
  app.use('/api', () => { throw new HttpError(404, 'Not found.'); });

  if (existsSync(dist)) {
    // Android packages verify site ownership through this file. Express skips
    // dot-folders by default, so it needs its own route.
    app.use('/.well-known', express.static(resolve(dist, '.well-known')));
    // Browsers must always re-check the worker and manifest so updates arrive.
    app.use(express.static(dist, {
      setHeaders: (res, file) => {
        if (/(sw\.js|manifest\.json|index\.html)$/.test(file)) res.set('Cache-Control', 'no-cache');
      },
    }));
    app.get('/{*path}', (req, res) => res.sendFile(resolve(dist, 'index.html')));
  }

  app.use((err, req, res, next) => {
    const status = err.status || 500;
    if (status >= 500) console.error(err);
    res.status(status).json({ error: status >= 500 ? 'Something went wrong on the server.' : err.message, fields: err.fields });
  });
  return app;
}
