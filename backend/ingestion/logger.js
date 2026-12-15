// Small leveled logger for the ingestion pipeline. One line per event:
//
//   2026-12-15T03:00:00.000Z INFO  [sync:open-food-facts] finished {"saved":12}

const LEVELS = { debug: 10, info: 20, warn: 30, error: 40, silent: 100 };

/**
 * @param {{
 *   level?: 'debug' | 'info' | 'warn' | 'error' | 'silent',
 *   name?: string,
 *   write?: (line: string) => void,   // replaceable so tests can capture output
 * }} [options]
 */
export function createLogger({ level = 'info', name = 'ingestion', write = console.log } = {}) {
  if (!(level in LEVELS)) {
    throw new Error(`Invalid log level "${level}": expected one of ${Object.keys(LEVELS).join(', ')}.`);
  }
  const threshold = LEVELS[level];

  function log(levelName, message, context) {
    if (LEVELS[levelName] < threshold) return;
    const details = context && Object.keys(context).length > 0 ? ` ${JSON.stringify(context)}` : '';
    write(`${new Date().toISOString()} ${levelName.toUpperCase().padEnd(5)} [${name}] ${message}${details}`);
  }

  return {
    debug: (message, context) => log('debug', message, context),
    info: (message, context) => log('info', message, context),
    warn: (message, context) => log('warn', message, context),
    error: (message, context) => log('error', message, context),
    /** A logger with the same level and output whose name is `parent:suffix`. */
    child: (suffix) => createLogger({ level, name: `${name}:${suffix}`, write }),
  };
}
