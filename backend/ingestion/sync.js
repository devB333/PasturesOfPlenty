// One ingestion run: Extract (provider) -> Transform (normalize, dedupe) ->
// Load (repository). Knows nothing about schedules or the command line.

import { dedupeRecords, normalizeRecord } from './normalize.js';

/** Adds one to a tally object: count(tally, 'invalid_gtin'). */
function count(tally, key) {
  tally[key] = (tally[key] ?? 0) + 1;
}

/**
 * Runs the pipeline for a single provider. Never throws: a failure is
 * returned as `status: 'failed'` so one provider cannot break another.
 *
 * @param {object} provider  see providers/index.js for the interface
 * @param {{
 *   sink: { saveMany: (records: object[]) => Promise<{ inserted: number, updated: number }> },
 *   logger: object,
 *   now?: () => number,
 * }} deps
 * @returns {Promise<object>} a summary of the run
 */
export async function runProvider(provider, { sink, logger, now = Date.now }) {
  const log = logger.child(provider.name);
  const startedAt = now();

  const summary = {
    provider: provider.name,
    simulated: provider.simulated === true,
    status: 'ok',
    fetched: 0, // records the provider returned
    rejected: 0, // unusable records dropped by normalization
    duplicates: 0, // duplicate observations removed
    saved: 0, // records handed to the repository
    inserted: 0,
    updated: 0,
    partialFailures: 0, // parts of the fetch that failed (e.g. one search term)
    rejectionReasons: {},
    fieldIssues: {}, // fields blanked because their value was invalid
    error: null,
    durationMs: 0,
  };

  log.info('starting', { simulated: summary.simulated });

  try {
    // Extract
    const { records: raw, failures = [] } = await provider.fetchRecords({ logger: log });
    summary.fetched = raw.length;
    summary.partialFailures = failures.length;

    // Transform
    const normalized = [];
    for (const item of raw) {
      const result = normalizeRecord(item);
      if (!result.ok) {
        summary.rejected += 1;
        count(summary.rejectionReasons, result.reason);
        continue;
      }
      for (const issue of result.issues) count(summary.fieldIssues, issue);
      normalized.push(result.record);
    }

    const { records, duplicates } = dedupeRecords(normalized);
    summary.duplicates = duplicates;

    // Load
    const { inserted, updated } = await sink.saveMany(records);
    summary.saved = records.length;
    summary.inserted = inserted;
    summary.updated = updated;
  } catch (error) {
    summary.status = 'failed';
    summary.error = error.message;
  }

  summary.durationMs = now() - startedAt;

  if (summary.status === 'failed') {
    log.error('failed', { error: summary.error, durationMs: summary.durationMs });
  } else {
    const { provider: _name, simulated: _simulated, status: _status, error: _error, ...counts } = summary;
    log[summary.partialFailures > 0 ? 'warn' : 'info']('finished', counts);
  }

  return summary;
}

/**
 * Runs every provider in turn. Sequential on purpose: runs are infrequent,
 * and one at a time keeps the logs readable.
 *
 * @returns {Promise<{ ok: boolean, results: object[] }>} ok is false if any provider failed
 */
export async function runSync({ providers, sink, logger, now }) {
  const results = [];
  for (const provider of providers) {
    results.push(await runProvider(provider, { sink, logger, now }));
  }
  return { ok: results.every((result) => result.status === 'ok'), results };
}
