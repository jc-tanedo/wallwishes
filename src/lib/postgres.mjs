import pg from 'pg';

const SESSIONS_COLUMNS = `
  id TEXT PRIMARY KEY,
  admin_token_hash TEXT NOT NULL,
  title TEXT NOT NULL,
  subtitle TEXT NOT NULL DEFAULT '',
  pledge_statement TEXT NOT NULL DEFAULT '',
  logo_data_url TEXT,
  seed_color TEXT NOT NULL DEFAULT '#4A3B8C',
  default_theme TEXT NOT NULL DEFAULT 'light',
  kiosk_reset_seconds INTEGER NOT NULL DEFAULT 5,
  grid_columns INTEGER NOT NULL DEFAULT 5,
  grid_rows INTEGER NOT NULL DEFAULT 3,
  page_interval_seconds INTEGER NOT NULL DEFAULT 10,
  spotlight_seconds INTEGER NOT NULL DEFAULT 5,
  fields_config_json TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
`;

const PLEDGES_COLUMNS = `
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  organization TEXT,
  email TEXT,
  phone TEXT,
  message TEXT,
  signature_svg TEXT NOT NULL,
  signature_strokes_json TEXT NOT NULL,
  is_hidden INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
`;

export function createPostgresPool() {
  const connectionString = process.env.DATABASE_URL?.trim() || undefined;
  if (!connectionString && !process.env.PGHOST?.trim()) {
    throw new Error('Set DATABASE_URL or PGHOST to connect to PostgreSQL');
  }

  const pool = new pg.Pool({
    connectionString,
    connectionTimeoutMillis: 5000,
    max: Number(process.env.PG_POOL_MAX || 10),
  });
  pool.on('error', (error) => console.error('Idle PostgreSQL connection failed', error));
  return pool;
}

/** @param {import('pg').Pool} pool */
export async function initializeSchema(pool) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(727274)');
    await client.query('CREATE TABLE IF NOT EXISTS sessions (' + SESSIONS_COLUMNS + ')');
    await client.query(`ALTER TABLE sessions
      ADD COLUMN IF NOT EXISTS floating_signatures BOOLEAN NOT NULL DEFAULT TRUE,
      ADD COLUMN IF NOT EXISTS show_showcase_header BOOLEAN NOT NULL DEFAULT FALSE,
      ADD COLUMN IF NOT EXISTS showcase_background JSONB,
      ADD COLUMN IF NOT EXISTS show_pledge_names BOOLEAN NOT NULL DEFAULT TRUE,
      ADD COLUMN IF NOT EXISTS archived_at TEXT`);
    await client.query('CREATE TABLE IF NOT EXISTS pledges (' + PLEDGES_COLUMNS + ', seq BIGSERIAL)');
    await client.query(
      'CREATE INDEX IF NOT EXISTS idx_pledges_session_order ON pledges(session_id, created_at, seq)'
    );
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}
