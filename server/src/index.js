
import { createApp } from './app.js';
import { openDatabase, initializeDatabase } from './db.js';

const port = Number(process.env.PORT) || 4000;
const host = process.env.HOST || '0.0.0.0';

async function startServer() {
  const db = openDatabase();

  try {
    await initializeDatabase(db);

    const app = createApp(db);

    const server = app.listen(port, host, () => {
      console.log(`API listening on ${host}:${port}`);
    });

    const shutdown = async () => {
      console.log('Shutting down server...');
      server.close(async () => {
        await db.end();
        process.exit(0);
      });
    };

    process.on('SIGTERM', shutdown);
    process.on('SIGINT', shutdown);
  } catch (err) {
    console.error('Server startup failed:', err);
    await db.end();
    process.exit(1);
  }
}

startServer();
