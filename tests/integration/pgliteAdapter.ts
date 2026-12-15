import fs from 'node:fs/promises';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import type { QueryResult, QueryResultRow } from 'pg';
import type { DbAdapter, DbClient } from '../../backend/src/config/db.js';

export async function createTestPgAdapter(): Promise<{ adapter: DbAdapter; pg: PGlite }> {
  const pg = new PGlite();

  const rootDir = path.resolve(process.cwd());
  const m1 = await fs.readFile(path.join(rootDir, 'database', 'migrations', '001_initial_schema.sql'), 'utf8');
  const m3 = await fs.readFile(
    path.join(rootDir, 'database', 'migrations', '003_inventory_and_request_functions.sql'),
    'utf8'
  );
  const seed = await fs.readFile(path.join(rootDir, 'tests', 'integration', 'testFixtures.sql'), 'utf8');

  await pg.exec(m1);
  await pg.exec(m3);
  await pg.exec(seed);

  const wrapQuery = async <T extends QueryResultRow = QueryResultRow>(
    text: string,
    params?: unknown[]
  ): Promise<QueryResult<T>> => {
    const res = await pg.query<T>(text, params);
    return {
      rows: res.rows,
      rowCount: res.affectedRows ?? res.rows.length,
      command: '',
      oid: 0,
      fields: [],
    };
  };

  const adapter: DbAdapter = {
    query: wrapQuery,
    connect: async (): Promise<DbClient> => ({
      query: wrapQuery,
      release: () => undefined,
    }),
    end: async () => {
      await pg.close();
    },
  };

  return { adapter, pg };
}
