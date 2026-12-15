const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { Pool } = require('pg');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const TABLES = [
  'users',
  'products',
  'flavors',
  'coupons',
  'orders',
  'order_items',
  'reviews',
  'captchas',
  'password_resets',
  'access_logs',
];

function quoteIdentifier(identifier) {
  return `"${identifier.replace(/"/g, '""')}"`;
}

async function main() {
  const connectionString =
    process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('Set DATABASE_URL_UNPOOLED in backend/.env before migrating.');
  }

  const parsedUrl = new URL(connectionString);
  if (parsedUrl.hostname.includes('-pooler')) {
    throw new Error(
      'SQLite data transfer requires Neon DATABASE_URL_UNPOOLED (direct connection).',
    );
  }

  const sqlitePath =
    process.env.SQLITE_PATH || path.join(__dirname, '..', 'data', 'pingui.db');
  if (!fs.existsSync(sqlitePath)) {
    throw new Error(
      `SQLite database not found at ${sqlitePath}. Set SQLITE_PATH to the source backup.`,
    );
  }

  const source = new DatabaseSync(sqlitePath, { readOnly: true });
  const pool = new Pool({ connectionString, max: 1 });

  try {
    const schema = fs.readFileSync(
      path.join(__dirname, '..', 'src', 'database', 'schema.sql'),
      'utf8',
    );
    await pool.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version TEXT PRIMARY KEY,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await pool.query(schema);
    await pool.query(
      'INSERT INTO schema_migrations (version) VALUES ($1) ON CONFLICT (version) DO NOTHING',
      ['001_initial'],
    );

    const sourceTables = new Set(
      source
        .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
        .all()
        .map((row) => row.name),
    );
    const missingTables = TABLES.filter((table) => !sourceTables.has(table));
    if (missingTables.length > 0) {
      throw new Error(
        `SQLite source is missing expected tables: ${missingTables.join(', ')}`,
      );
    }

    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      for (const table of TABLES) {
        const existing = await client.query(
          `SELECT COUNT(*)::int AS count FROM ${quoteIdentifier(table)}`,
        );
        if (existing.rows[0].count !== 0) {
          throw new Error(
            `Destination table ${table} is not empty; refusing to merge or overwrite data.`,
          );
        }
      }

      const sourceCounts = new Map();
      for (const table of TABLES) {
        const sourceRows = source
          .prepare(
            `SELECT * FROM ${quoteIdentifier(table)} ORDER BY ${
              table === 'coupons' ? quoteIdentifier('code') : quoteIdentifier('id')
            }`,
          )
          .all();
        sourceCounts.set(table, sourceRows.length);

        if (sourceRows.length === 0) {
          continue;
        }

        const sourceColumns = source
          .prepare(`PRAGMA table_info(${quoteIdentifier(table)})`)
          .all()
          .map((column) => column.name);
        const postgresColumns = sourceColumns.map((column) =>
          quoteIdentifier(column.toLowerCase()),
        );
        const placeholders = sourceColumns.map((_, index) => `$${index + 1}`);
        const insertSql = `INSERT INTO ${quoteIdentifier(table)} (${postgresColumns.join(', ')}) VALUES (${placeholders.join(', ')})`;

        for (const row of sourceRows) {
          await client.query(
            insertSql,
            sourceColumns.map((column) => row[column]),
          );
        }

        if (sourceColumns.includes('id')) {
          const sequence = await client.query(
            "SELECT pg_get_serial_sequence($1, 'id') AS sequence",
            [table],
          );
          if (sequence.rows[0].sequence) {
            await client.query(
              `SELECT setval(
                 pg_get_serial_sequence($1, 'id'),
                 COALESCE(MAX(id), 1),
                 COUNT(*) > 0
               )
               FROM ${quoteIdentifier(table)}`,
              [table],
            );
          }
        }
      }

      for (const table of TABLES) {
        const result = await client.query(
          `SELECT COUNT(*)::int AS count FROM ${quoteIdentifier(table)}`,
        );
        const expected = sourceCounts.get(table);
        if (result.rows[0].count !== expected) {
          throw new Error(
            `Row-count verification failed for ${table}: expected ${expected}, found ${result.rows[0].count}.`,
          );
        }
      }

      await client.query('COMMIT');
      for (const table of TABLES) {
        console.log(`Transferred ${sourceCounts.get(table)} rows from ${table}`);
      }
      console.log('SQLite-to-PostgreSQL transfer and row-count checks passed.');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  } finally {
    source.close();
    await pool.end();
  }
}

main().catch((error) => {
  console.error(`SQLite-to-PostgreSQL transfer failed: ${error.message}`);
  process.exitCode = 1;
});
