const pool = require('../db/pool');

/**
 * BaseRepository
 * ──────────────
 * Every repository extends this. It owns the connection pool and exposes
 * three primitives:
 *
 *   query(sql, params)          — single query, auto-releases connection
 *   queryOne(sql, params)       — like query but returns first row or null
 *   transaction(fn)             — runs fn(client) inside BEGIN/COMMIT/ROLLBACK
 *
 * Nothing else belongs here. No business logic, no validation.
 */
class BaseRepository {
  constructor() {
    this.pool = pool;
  }

  /**
   * Run a query and return all rows.
   * @param {string} sql
   * @param {any[]}  params
   * @returns {Promise<object[]>}
   */
  async query(sql, params = []) {
    const { rows } = await this.pool.query(sql, params);
    return rows;
  }

  /**
   * Run a query and return the first row, or null if no rows matched.
   * @param {string} sql
   * @param {any[]}  params
   * @returns {Promise<object|null>}
   */
  async queryOne(sql, params = []) {
    const { rows } = await this.pool.query(sql, params);
    return rows[0] ?? null;
  }

  /**
   * Run multiple queries inside a single transaction.
   * Automatically commits on success, rolls back on any error.
   *
   * Usage:
   *   const result = await this.transaction(async (client) => {
   *     const row = await client.query('INSERT ...', [...]);
   *     await client.query('UPDATE ...', [...]);
   *     return row.rows[0];
   *   });
   *
   * @param {(client: import('pg').PoolClient) => Promise<T>} fn
   * @returns {Promise<T>}
   */
  async transaction(fn) {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const result = await fn(client);
      await client.query('COMMIT');
      return result;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }
}

module.exports = BaseRepository;