import { DatabaseSync } from 'node:sqlite';
import { createPostgresPool, initializeSchema } from '../src/lib/postgres.mjs';

function quoteIdentifier(identifier) {
  return '"' + identifier.replaceAll('"', '""') + '"';
}

async function copyTable(sqlite, client, table) {
  const source = sqlite.prepare(`SELECT * FROM ${table} ORDER BY rowid`);
  const columns = sqlite.prepare(`PRAGMA table_info(${table})`).all().map(({ name }) => name);
  const placeholders = columns.map((_, index) => `$${index + 1}`).join(', ');
  const insert = `INSERT INTO ${table} (${columns.map(quoteIdentifier).join(', ')}) VALUES (${placeholders})`;

  let count = 0;
  for (const row of source.iterate()) {
    await client.query(insert, columns.map((column) => row[column]));
    count++;
  }
  return count;
}

async function migrate(sourcePath) {
  const pool = createPostgresPool();
  try {
    const sqlite = new DatabaseSync(sourcePath, { readOnly: true });
    try {
      sqlite.exec('BEGIN');
      await initializeSchema(pool);
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await client.query('LOCK TABLE sessions, pledges IN SHARE ROW EXCLUSIVE MODE');
        const { rows: [target] } = await client.query(
          'SELECT EXISTS (SELECT 1 FROM sessions UNION ALL SELECT 1 FROM pledges) AS has_data'
        );
        if (target.has_data) {
          throw new Error('The PostgreSQL target must be empty before importing SQLite data');
        }

        const sessions = await copyTable(sqlite, client, 'sessions');
        const pledges = await copyTable(sqlite, client, 'pledges');
        await client.query('COMMIT');
        console.log(`Imported ${sessions} sessions and ${pledges} pledges.`);
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      } finally {
        client.release();
      }
    } finally {
      sqlite.close();
    }
  } finally {
    await pool.end();
  }
}

const [sourcePath] = process.argv.slice(2);
if (!sourcePath) {
  console.error('Usage: node scripts/migrate-sqlite.mjs path/to/wallwishes.sqlite');
  process.exitCode = 1;
} else {
  try {
    await migrate(sourcePath);
  } catch (error) {
    console.error('SQLite import failed:', error.message);
    process.exitCode = 1;
  }
}
