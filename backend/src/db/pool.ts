import { Pool, type PoolClient } from 'pg';

const isVitest = process.env.VITEST === 'true';
const databaseUrl = isVitest
  ? process.env.TEST_DATABASE_URL
  : process.env.DATABASE_URL;

export const pool = new Pool({
  connectionString: databaseUrl,
  ssl: databaseUrl?.includes('supabase.com')
    ? { rejectUnauthorized: false }
    : undefined,
});

export function hasDatabaseUrl(): boolean {
  return typeof databaseUrl === 'string' && databaseUrl.trim().length > 0;
}

export async function withTransaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}
