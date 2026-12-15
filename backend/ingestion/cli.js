// Entry point for the ingestion process. Run through npm:
//
//   npm run ingest                         run every enabled provider once
//   npm run ingest -- simulated-inventory  run only the named provider(s)
//   npm run ingest -- --print              also print the resulting records as JSON
//   npm run ingest:schedule                keep running on the configured schedules
//   npm run ingest:schedule -- --run-now   same, but also run once immediately
//
// This file only wires things together (configuration, repositories,
// providers); the work happens in sync.js and scheduler.js.

import { loadIngestionConfig } from './config.js';
import { createLogger } from './logger.js';
import { createProviders } from './providers/index.js';
import { createScheduler } from './scheduler.js';
import { runProvider, runSync } from './sync.js';
import { createRepositories } from '../src/repositories/index.js';

const USAGE = 'Usage: node ingestion/cli.js <once|schedule> [provider ...] [--print] [--run-now]';

async function main(argv) {
  const [command, ...rest] = argv;
  const flags = new Set(rest.filter((arg) => arg.startsWith('--')));
  const requested = rest.filter((arg) => !arg.startsWith('--'));

  if (command !== 'once' && command !== 'schedule') {
    console.error(USAGE);
    return 2;
  }

  const config = loadIngestionConfig();
  const logger = createLogger({ level: config.logLevel });
  const repositories = createRepositories();
  const sink = repositories.ingestedRecords;

  let { providers, skipped } = await createProviders({ config, repositories, logger });

  if (requested.length > 0) {
    const known = new Set([...providers, ...skipped].map((entry) => entry.name));
    const unknown = requested.filter((name) => !known.has(name));
    if (unknown.length > 0) {
      console.error(`Not an enabled provider: ${unknown.join(', ')}. Enabled: ${[...known].join(', ') || '(none)'}.`);
      return 2;
    }
    providers = providers.filter((provider) => requested.includes(provider.name));
    skipped = skipped.filter((entry) => requested.includes(entry.name));
  }

  for (const { name, reason } of skipped) logger.warn('provider skipped', { provider: name, reason });

  if (providers.length === 0) {
    logger.error('no providers to run');
    return 1;
  }

  logger.info('data is held in memory only; nothing is persisted', { dataSource: repositories.kind });

  if (command === 'once') {
    const { ok } = await runSync({ providers, sink, logger });
    logger.info('run complete', { ok, recordsHeld: await sink.count() });
    if (flags.has('--print')) console.log(JSON.stringify(await sink.findAll(), null, 2));
    return ok ? 0 : 1;
  }

  // command === 'schedule'
  const scheduler = createScheduler({
    providers,
    schedules: config.schedules,
    runProvider: (provider) => runProvider(provider, { sink, logger }),
    logger,
  });
  scheduler.start();

  if (flags.has('--run-now')) await runSync({ providers, sink, logger });

  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.on(signal, () => {
      scheduler.stop();
      logger.info('stopped');
      process.exit(0);
    });
  }

  // The scheduled timers keep the process alive; there is no exit code yet.
  return null;
}

try {
  const exitCode = await main(process.argv.slice(2));
  if (exitCode !== null) process.exitCode = exitCode;
} catch (error) {
  // Configuration and startup errors: report plainly, without a stack trace.
  console.error(`Ingestion could not start: ${error.message}`);
  process.exitCode = 1;
}
