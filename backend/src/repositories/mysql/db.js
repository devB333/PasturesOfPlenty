// The one place a MySQL connection is opened. Every query the application
// runs goes through the object returned here.
//
// Values are always passed as `?` parameters and escaped by the driver; SQL
// text is never built from request data.

import mysql from 'mysql2/promise';
import { HttpError } from '../../utils/httpError.js';

// Failures that mean "the database cannot be reached or will not let us in",
// as opposed to a query that is wrong.
const UNAVAILABLE_CODES = new Set([
  'ECONNREFUSED',
  'ECONNRESET',
  'ETIMEDOUT',
  'ENOTFOUND',
  'EHOSTUNREACH',
  'PROTOCOL_CONNECTION_LOST',
  'ER_ACCESS_DENIED_ERROR',
  'ER_DBACCESS_DENIED_ERROR',
  'ER_BAD_DB_ERROR',
  'ER_CON_COUNT_ERROR',
]);

/** Connection failures become a 503 the app can explain; anything else is left as it is. */
function translate(err) {
  if (err instanceof HttpError || !UNAVAILABLE_CODES.has(err?.code)) return err;
  console.error(`[database] ${err.code}: ${err.message}`);
  return new HttpError(503, 'DATABASE_UNAVAILABLE', 'The database could not be reached.');
}

const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '::1']);

/**
 * @param {{ host: string, port: number, user: string, password: string, name: string, ssl?: boolean }} database
 */
export function createDb(database) {
  const pool = mysql.createPool({
    host: database.host,
    port: database.port,
    user: database.user,
    password: database.password,
    database: database.name,
    // MySQL 8.4 accounts use caching_sha2_password, which sends the password
    // safely only over TLS or with the server's public key. Fetching that key
    // over a plain connection is safe only when nobody can sit in between,
    // so it is allowed for a database on this machine and nowhere else. A
    // database on another host needs DB_SSL=true (certificate verified).
    ...(database.ssl ? { ssl: {} } : {}),
    allowPublicKeyRetrieval: !database.ssl && LOOPBACK_HOSTS.has(database.host),
    waitForConnections: true,
    connectionLimit: 5,
    // DECIMAL columns (prices, quantities) arrive as numbers, not strings.
    decimalNumbers: true,
    // DATETIME columns carry no time zone. They are read and written as UTC,
    // which is what CURRENT_TIMESTAMP produces on a MySQL server left at its
    // default (the official Docker image runs in UTC).
    timezone: 'Z',
  });

  async function run(executor, sql, params) {
    try {
      const [rows] = await executor.query(sql, params);
      return rows;
    } catch (err) {
      throw translate(err);
    }
  }

  return {
    /** Runs one statement and returns its rows (or, for a write, its result header). */
    query: (sql, params = []) => run(pool, sql, params),

    /**
     * Runs `work` inside a transaction: every statement it issues through the
     * `tx` it is given is committed together, or none is.
     *
     * @template T
     * @param {(tx: { query: (sql: string, params?: unknown[]) => Promise<any> }) => Promise<T>} work
     * @returns {Promise<T>}
     */
    async transaction(work) {
      let connection;
      try {
        connection = await pool.getConnection();
      } catch (err) {
        throw translate(err);
      }

      try {
        await connection.beginTransaction();
        const result = await work({ query: (sql, params = []) => run(connection, sql, params) });
        await connection.commit();
        return result;
      } catch (err) {
        await connection.rollback().catch(() => {});
        throw translate(err);
      } finally {
        connection.release();
      }
    },

    close: () => pool.end(),
  };
}

// Ids are opaque strings to the rest of the application. Here they are the
// tables' integer keys written as text.

const MAX_INT = 2147483647;

/**
 * The integer key for an application id, or null when the text is not one.
 * Checking first matters: MySQL would compare "12abc" to an INT column as 12.
 */
export function toKey(id) {
  if (typeof id !== 'string' || !/^[1-9]\d{0,9}$/.test(id)) return null;
  const key = Number(id);
  return key <= MAX_INT ? key : null;
}

export const toId = (key) => String(key);
