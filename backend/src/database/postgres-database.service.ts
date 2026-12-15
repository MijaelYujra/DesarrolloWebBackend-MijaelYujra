import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { Pool, PoolClient, QueryResult, QueryResultRow } from 'pg';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';

type QueryExecutor = Pool | PoolClient;

const POSTGRES_COLUMN_NAMES: Record<string, string> = {
  passwordhash: 'passwordHash',
  defaultaddress: 'defaultAddress',
  failedloginattempts: 'failedLoginAttempts',
  lockeduntil: 'lockedUntil',
  createdat: 'createdAt',
  imageurl: 'imageUrl',
  featuresjson: 'featuresJson',
  groupkey: 'groupKey',
  grouptitle: 'groupTitle',
  groupsubtitle: 'groupSubtitle',
  unitprice: 'unitPrice',
  discountpercent: 'discountPercent',
  minsubtotal: 'minSubtotal',
  ordercode: 'orderCode',
  userid: 'userId',
  customername: 'customerName',
  customeremail: 'customerEmail',
  customerphone: 'customerPhone',
  deliveryaddress: 'deliveryAddress',
  couponcode: 'couponCode',
  discountamount: 'discountAmount',
  deliveryfee: 'deliveryFee',
  estimatedminutes: 'estimatedMinutes',
  updatedat: 'updatedAt',
  orderid: 'orderId',
  productid: 'productId',
  productname: 'productName',
  selectedflavorsjson: 'selectedFlavorsJson',
  linetotal: 'lineTotal',
  authorname: 'authorName',
  verifiedpurchase: 'verifiedPurchase',
  useremail: 'userEmail',
  username: 'userName',
  useragent: 'userAgent',
  expiresat: 'expiresAt',
};

function toPostgresPlaceholders(sql: string): string {
  let index = 0;
  return sql.replace(/\?/g, () => `$${++index}`);
}

function mapPostgresRow<T>(row: QueryResultRow): T {
  const mapped: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(row)) {
    mapped[POSTGRES_COLUMN_NAMES[key] || key] =
      key === 'count' ? Number(value) : value;
  }
  return mapped as T;
}

@Injectable()
export class DatabaseService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(DatabaseService.name);
  private pool!: Pool;

  async onModuleInit(): Promise<void> {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) {
      throw new Error(
        'DATABASE_URL is required. Configure a PostgreSQL connection before starting the API.',
      );
    }

    this.pool = new Pool({
      connectionString,
      max: Number(process.env.DATABASE_POOL_MAX || 10),
      connectionTimeoutMillis: 10_000,
      idleTimeoutMillis: 30_000,
    });
    this.pool.on('error', (error: Error) => {
      this.logger.error('Unexpected error from an idle PostgreSQL client', error.stack);
    });

    await this.pool.query('SELECT 1');
    await this.runMigrations();
  }

  async onModuleDestroy(): Promise<void> {
    if (this.pool) {
      await this.pool.end();
    }
  }

  async query<T = Record<string, unknown>>(
    sql: string,
    values: readonly unknown[] = [],
    executor: QueryExecutor = this.pool,
  ): Promise<T[]> {
    const result = await executor.query(
      toPostgresPlaceholders(sql),
      [...values],
    );
    return result.rows.map((row) => mapPostgresRow<T>(row));
  }

  async queryOne<T = Record<string, unknown>>(
    sql: string,
    values: readonly unknown[] = [],
    executor: QueryExecutor = this.pool,
  ): Promise<T | undefined> {
    const rows = await this.query<T>(sql, values, executor);
    return rows[0];
  }

  async execute(
    sql: string,
    values: readonly unknown[] = [],
    executor: QueryExecutor = this.pool,
  ): Promise<QueryResult> {
    return executor.query(toPostgresPlaceholders(sql), [...values]);
  }

  async withTransaction<T>(
    work: (client: PoolClient) => Promise<T>,
  ): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const result = await work(client);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  private async runMigrations(): Promise<void> {
    const migrationPool = new Pool({
      connectionString:
        process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL,
      max: 1,
      connectionTimeoutMillis: 10_000,
    });

    try {
      await migrationPool.query(`
        CREATE TABLE IF NOT EXISTS schema_migrations (
          version TEXT PRIMARY KEY,
          applied_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
        )
      `);

      const migration = await migrationPool.query(
        'SELECT version FROM schema_migrations WHERE version = $1',
        ['001_initial'],
      );
      if (migration.rowCount) {
        return;
      }

      const schema = await fs.readFile(
        path.join(__dirname, 'schema.sql'),
        'utf8',
      );
      const client = await migrationPool.connect();
      try {
        await client.query('BEGIN');
        await client.query(schema);
        await client.query(
          'INSERT INTO schema_migrations (version) VALUES ($1) ON CONFLICT (version) DO NOTHING',
          ['001_initial'],
        );
        await client.query('COMMIT');
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      } finally {
        client.release();
      }
    } finally {
      await migrationPool.end();
    }
  }
}
