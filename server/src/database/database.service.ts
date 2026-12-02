import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Pool, PoolClient, QueryResult, QueryResultRow } from 'pg';
import { TASKS_TABLE_STATEMENTS } from './tasks.schema';

@Injectable()
export class DatabaseService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(DatabaseService.name);
  private pool: Pool | null = null;
  private available = false;

  get isAvailable(): boolean {
    return this.available && this.pool !== null;
  }

  async onModuleInit(): Promise<void> {
    const connectionString =
      process.env.DATABASE_URL ||
      'postgresql://lemon:lemon_dev_password@192.168.1.100:5444/lemon_tasks_db';
    try {
      this.pool = new Pool({ connectionString, max: 12, idleTimeoutMillis: 30_000 });
      await this.pool.query('SELECT 1');

      await this.withTransaction(async (client) => {
        for (const stmt of TASKS_TABLE_STATEMENTS) {
          await client.query(stmt);
        }
      });

      this.available = true;
      this.logger.log('PostgreSQL connected; lemon-tasks schema verified.');
    } catch (err) {
      this.available = false;
      this.logger.warn(
        `PostgreSQL unavailable (${err instanceof Error ? err.message : String(err)}); running in-memory store.`,
      );
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (this.pool) {
      await this.pool.end().catch(() => {});
      this.pool = null;
      this.available = false;
    }
  }

  async query<T extends QueryResultRow = any>(
    sql: string,
    params: unknown[] = [],
  ): Promise<QueryResult<T>> {
    return this.withTransaction((client) => client.query<T>(sql, params));
  }

  async withTransaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
    if (!this.pool) {
      throw new Error('Database pool is not initialized');
    }
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const result = await fn(client);
      await client.query('COMMIT');
      return result;
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      throw err;
    } finally {
      client.release();
    }
  }
}
