import { serve } from '@hono/node-server';
import { app } from './http/app';
import { migrate } from './db/migrations';
import { config } from './config';
import { startQueue } from './workflow/queue';

migrate();
startQueue();

const server = serve(
  {
    fetch: app.fetch,
    port: config.port,
    hostname: config.host,
  },
  (info) => {
    console.log('');
    console.log('  FPE · Full Process Engineer');
    console.log('  API      http://' + config.host + ':' + info.port);
    console.log('  Data     ' + config.dataDir);
    console.log('  Mode     local-first / single-operator');
    console.log('');
  },
);

function shutdown(signal: string) {
  console.log('\n[server] ' + signal + ' received, shutting down.');
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 3000);
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
