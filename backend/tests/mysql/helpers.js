// Support for the tests that run against a real MySQL server.
//
// They run only when TEST_DB_USER is set, and only against a database whose
// name ends in "_test", because they DROP AND RECREATE every table the
// application uses. Point them at a throwaway database, never at the real one.
//
//   TEST_DB_HOST      default 127.0.0.1
//   TEST_DB_PORT      default 3306
//   TEST_DB_USER      required
//   TEST_DB_PASSWORD  default empty
//   TEST_DB_NAME      default grocery_test; must end in _test
//
// The tables are created from schema.sql at the repository root.

import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { TABLES } from '../../src/repositories/mysql/index.js';

const SCHEMA_PATH = fileURLToPath(new URL('../../../schema.sql', import.meta.url));

function readSettings(env) {
  if (!env.TEST_DB_USER) return { skip: 'TEST_DB_USER is not set' };
  if (!existsSync(SCHEMA_PATH)) return { skip: 'schema.sql was not found at the repository root' };

  const name = env.TEST_DB_NAME ?? 'grocery_test';
  if (!name.endsWith('_test')) return { skip: `TEST_DB_NAME "${name}" does not end in _test` };

  return {
    skip: false,
    database: {
      host: env.TEST_DB_HOST ?? '127.0.0.1',
      port: Number(env.TEST_DB_PORT ?? '3306'),
      user: env.TEST_DB_USER,
      password: env.TEST_DB_PASSWORD ?? '',
      name,
    },
  };
}

/** `{ skip: reason }` when the database tests cannot run, else `{ skip: false, database }`. */
export const testSettings = readSettings(process.env);

/** Drops the application's tables and recreates them, empty, from schema.sql. */
export async function resetSchema(db) {
  const statements = readFileSync(SCHEMA_PATH, 'utf8')
    .split('\n')
    .filter((line) => !line.trim().startsWith('--'))
    .join('\n')
    .split(/;\s*(?:\n|$)/)
    .map((statement) => statement.trim())
    .filter(Boolean);

  await db.transaction(async (tx) => {
    await tx.query('SET FOREIGN_KEY_CHECKS = 0');
    for (const table of TABLES) await tx.query(`DROP TABLE IF EXISTS \`${table}\``);
    for (const statement of statements) await tx.query(statement);
    await tx.query('SET FOREIGN_KEY_CHECKS = 1');
  });
}
