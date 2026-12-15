// Runs providers on their configured refresh schedules.

import nodeCron from 'node-cron';

/**
 * @param {{
 *   providers: object[],
 *   schedules: Record<string, string>,   // provider name -> cron expression
 *   runProvider: (provider: object) => Promise<unknown>,
 *   logger: object,
 *   cron?: { validate: Function, schedule: Function },  // replaceable for tests
 * }} options
 * @returns {{ start: () => void, stop: () => void }}
 */
export function createScheduler({ providers, schedules, runProvider, logger, cron = nodeCron }) {
  // Check every schedule up front so a typo fails at startup, not at 3 a.m.
  for (const provider of providers) {
    const expression = schedules[provider.name];
    if (!expression) throw new Error(`No schedule configured for provider "${provider.name}".`);
    if (!cron.validate(expression)) {
      throw new Error(`Invalid schedule "${expression}" for provider "${provider.name}": not a cron expression.`);
    }
  }

  let tasks = [];

  return {
    start() {
      if (tasks.length > 0) return;

      tasks = providers.map((provider) => {
        const expression = schedules[provider.name];
        logger.info('scheduled', { provider: provider.name, schedule: expression });

        return cron.schedule(
          expression,
          async () => {
            try {
              await runProvider(provider);
            } catch (error) {
              // runProvider reports its own failures; this guards the timer
              // against anything unexpected so future runs still happen.
              logger.error('scheduled run crashed', { provider: provider.name, error: error.message });
            }
          },
          // If a run is still going when the next one is due, skip the new
          // one rather than piling up overlapping runs.
          { name: provider.name, noOverlap: true },
        );
      });
    },

    stop() {
      for (const task of tasks) task.stop();
      tasks = [];
    },
  };
}
