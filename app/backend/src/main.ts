import 'dotenv/config';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join, resolve } from 'node:path';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module.js';
import { validationPipe } from './common/validation.js';

async function bootstrap() {
  if (!process.env.JWT_SECRET) throw new Error('JWT_SECRET is not set');
  const pfxPath = process.env.TLS_PFX_PATH;
  const host = process.env.HOST ?? '127.0.0.1';
  const port = Number(process.env.PORT ?? 3000);
  const redirectPort = Number(process.env.HTTP_REDIRECT_PORT ?? 0);
  if (redirectPort && !pfxPath) throw new Error('HTTP redirect requires TLS');

  const httpsOptions = pfxPath ? { pfx: readFileSync(pfxPath), passphrase: process.env.TLS_PFX_PASSPHRASE ?? '' } : undefined;
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { httpsOptions });
  app.setGlobalPrefix('api');
  app.useGlobalPipes(validationPipe());
  app.enableShutdownHooks();
  if (process.env.FRONTEND_DIST) {
    const dist = resolve(process.env.FRONTEND_DIST);
    app.useStaticAssets(dist);
    // BrowserRouter routes should resolve to index.html, while API misses stay JSON 404.
    app.use((req: import('express').Request, res: import('express').Response, next: import('express').NextFunction) => {
      if (req.method !== 'GET' || req.path === '/api' || req.path.startsWith('/api/') || !req.accepts('html')) return next();
      return res.sendFile(join(dist, 'index.html'));
    });
  }
  await app.listen(port, host);
  if (redirectPort) {
    const origin = new URL(process.env.HTTPS_ORIGIN ?? 'https://localhost:' + port);
    if (origin.protocol !== 'https:' || origin.username || origin.password) throw new Error('Invalid HTTPS_ORIGIN');
    const redirect = createServer((req, res) => {
      const target = new URL(req.url?.startsWith('/') ? req.url : '/', 'http://localhost');
      res.writeHead(301, { Location: origin.origin + target.pathname + target.search });
      res.end();
    });
    redirect.on('error', (error) => {
      console.error(error.message);
      void app.close().finally(() => { process.exitCode = 1; });
    }).listen(redirectPort, host);
    app.getHttpServer().once('close', () => redirect.close());
  }
}
await bootstrap();
