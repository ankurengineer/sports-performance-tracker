import { createApp } from './app.js';
import { openDatabase } from './db.js';

const port = Number(process.env.PORT) || 4000;
const host = process.env.HOST || '127.0.0.1';
createApp(openDatabase()).listen(port, host, (err) => {
  if (err) throw err;
  console.log(`API listening on http://localhost:${port}`);
});
