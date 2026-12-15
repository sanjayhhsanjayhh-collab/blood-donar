import { createApp } from './app.js';
import { getDbPool } from './config/db.js';
import { env } from './config/env.js';

const app = createApp();

const server = app.listen(env.PORT, () => {
  console.log(`LIFE LINK API listening on port ${env.PORT} (${env.NODE_ENV})`);
});

async function shutdown(signal: string) {
  console.log(`Received ${signal}, closing LIFE LINK API server...`);
  server.close(async () => {
    try {
      await getDbPool().end();
    } catch {
      // ignore if pool was never initialized
    }
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
