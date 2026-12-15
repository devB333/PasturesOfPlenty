// Entry point: loads configuration, wires up repositories, starts listening.
import { createApp } from './app.js';
import { loadConfig } from './config.js';
import { createRepositories } from './repositories/index.js';

const config = loadConfig();
const repositories = createRepositories(config);

// With a database behind it, the server does not start until the database
// answers: a wrong password is reported here, once, not on every request.
try {
  await repositories.ready?.();
} catch (err) {
  console.error(`[backend] cannot use the ${repositories.kind} data source: ${err.message}`);
  await repositories.close?.().catch(() => {});
  process.exit(1);
}

const app = createApp({ config, repositories });

const server = app.listen(config.port, config.host);

server.on('listening', () => {
  console.log(
    `[backend] listening on http://${config.host}:${config.port} ` +
      `(env: ${config.nodeEnv}, data source: ${repositories.kind})`,
  );
});

server.on('error', (err) => {
  console.error(`[backend] failed to start: ${err.message}`);
  process.exit(1);
});

// Finish in-flight requests before exiting (Ctrl+C, container stop).
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    server.close(async () => {
      await repositories.close?.().catch(() => {});
      process.exit(0);
    });
  });
}
