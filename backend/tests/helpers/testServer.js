import { createApp } from '../../src/app.js';
import { loadConfig } from '../../src/config.js';
import { createRepositories } from '../../src/repositories/index.js';

/**
 * Starts the real Express app on a free port chosen by the OS.
 * Returns the base URL and a function that shuts the server down.
 *
 * @param {Record<string, string>} [env] Extra environment values for the config.
 */
export async function startTestServer(env = {}) {
  const config = loadConfig({ NODE_ENV: 'test', PORT: '0', ...env });
  const app = createApp({ config, repositories: createRepositories() });

  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });

  return {
    baseUrl: `http://127.0.0.1:${server.address().port}`,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}
