import 'dotenv/config';
import { createApp } from './app.js';
import { loadConfig } from './config.js';
import { openDatabase } from './database.js';

const config = loadConfig();
const database = openDatabase(config.databasePath);
const server = createApp(config, database).listen(config.port, () => {
  console.log(JSON.stringify({ event: 'server_started', port: config.port }));
});
server.requestTimeout = 30_000;
server.headersTimeout = 10_000;

let stopping = false;
function shutdown(signal: string) {
  if (stopping) return;
  stopping = true;
  console.log(JSON.stringify({ event: 'server_stopping', signal }));
  const timeout = setTimeout(() => {
    server.closeAllConnections();
    process.exit(1);
  }, 15_000);
  timeout.unref();
  server.close(error => {
    clearTimeout(timeout);
    database.close();
    process.exitCode = error ? 1 : 0;
  });
}
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
server.on('error', error => {
  console.error(JSON.stringify({ event: 'server_error', message: error.message }));
  database.close();
  process.exitCode = 1;
});
