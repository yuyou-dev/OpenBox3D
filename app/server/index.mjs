import { startService } from './service.mjs';

try {
  const {status, close} = await startService();
  process.once('exit', close);
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.once(signal, close);
  console.log('OpenBox3D ' + status.version + ' · ' + status.url);
} catch (error) {
  console.error(error.code === 'EADDRINUSE' ? 'Port busy. Unset OPENBOX3D_PORT to choose a free port.' : error.message);
  process.exitCode = 1;
}
