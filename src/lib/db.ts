import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { buildSanitizedSignatureSvg } from './signature';
import {
  DEFAULT_FIELDS_CONFIG,
  type FieldsConfig,
  type PledgeRecord,
  type SessionCounts,
  type SessionPublic,
  type SignatureStrokeData,
  type ThemeMode,
} from './types';

const ID_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';

const globalForDb = globalThis as typeof globalThis & {
  __wallwishesDb?: DatabaseSync;
};

function getDbPath(): string {
  const dataDir = process.env.DATA_DIR
    ? path.resolve(process.env.DATA_DIR)
    : path.join(process.cwd(), 'data');
  fs.mkdirSync(dataDir, { recursive: true });
  return path.join(dataDir, 'wallwishes.sqlite');
}

function initSchema(db: DatabaseSync): void {
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    PRAGMA busy_timeout = 5000;

    CREATE TABLE IF NOT EXISTS sessions (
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
    );

    CREATE TABLE IF NOT EXISTS pledges (
      id TEXT PRIMARY KEY,
      session_id TEXT NOT NULL,
      name TEXT NOT NULL,
      organization TEXT,
      email TEXT,
      phone TEXT,
      message TEXT,
      signature_svg TEXT NOT NULL,
      signature_strokes_json TEXT NOT NULL,
      is_hidden INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_pledges_session_created
      ON pledges(session_id, created_at ASC);
  `);
}

export function getDb(): DatabaseSync {
  if (!globalForDb.__wallwishesDb) {
    const db = new DatabaseSync(getDbPath());
    initSchema(db);
    globalForDb.__wallwishesDb = db;
  }
  return globalForDb.__wallwishesDb;
}

function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function generateSessionId(length = 8): string {
  let out = '';
  for (let i = 0; i < length; i++) {
    out += ID_ALPHABET[crypto.randomInt(0, ID_ALPHABET.length)];
  }
  return out;
}

interface SessionRow {
  id: string;
  admin_token_hash: string;
  title: string;
  subtitle: string;
  pledge_statement: string;
  logo_data_url: string | null;
  seed_color: string;
  default_theme: string;
  kiosk_reset_seconds: number;
  grid_columns: number;
  grid_rows: number;
  page_interval_seconds: number;
  spotlight_seconds: number;
  fields_config_json: string;
  created_at: string;
  updated_at: string;
}

interface PledgeRow {
  id: string;
  session_id: string;
  name: string;
  organization: string | null;
  email: string | null;
  phone: string | null;
  message: string | null;
  signature_svg: string;
  signature_strokes_json: string;
  is_hidden: number;
  created_at: string;
}

function safeParseFieldsConfig(json: string): FieldsConfig {
  try {
    const parsed = JSON.parse(json) as Partial<FieldsConfig>;
    return {
      organization: { ...DEFAULT_FIELDS_CONFIG.organization, ...parsed.organization },
      email: { ...DEFAULT_FIELDS_CONFIG.email, ...parsed.email },
      phone: { ...DEFAULT_FIELDS_CONFIG.phone, ...parsed.phone },
      message: { ...DEFAULT_FIELDS_CONFIG.message, ...parsed.message },
    };
  } catch {
    return DEFAULT_FIELDS_CONFIG;
  }
}

function mapSessionRow(row: SessionRow): SessionPublic {
  return {
    id: row.id,
    title: row.title,
    subtitle: row.subtitle,
    pledge_statement: row.pledge_statement,
    logo_data_url: row.logo_data_url,
    seed_color: row.seed_color,
    default_theme: row.default_theme === 'dark' ? 'dark' : 'light',
    kiosk_reset_seconds: row.kiosk_reset_seconds,
    grid_columns: row.grid_columns,
    grid_rows: row.grid_rows,
    page_interval_seconds: row.page_interval_seconds,
    spotlight_seconds: row.spotlight_seconds,
    fields_config: safeParseFieldsConfig(row.fields_config_json),
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

function safeParseStrokes(json: string): SignatureStrokeData {
  try {
    return JSON.parse(json) as SignatureStrokeData;
  } catch {
    return { width: 800, height: 320, viewBox: '0 0 800 320', paths: [] };
  }
}

function mapPledgeRow(row: PledgeRow): PledgeRecord {
  return {
    id: row.id,
    session_id: row.session_id,
    name: row.name,
    organization: row.organization,
    email: row.email,
    phone: row.phone,
    message: row.message,
    signature_svg: row.signature_svg,
    signature_strokes: safeParseStrokes(row.signature_strokes_json),
    is_hidden: row.is_hidden === 1,
    created_at: row.created_at,
  };
}

export interface CreateSessionInput {
  title: string;
  subtitle?: string;
  pledge_statement?: string;
  logo_data_url?: string | null;
  seed_color?: string;
  default_theme?: ThemeMode;
  kiosk_reset_seconds?: number;
  grid_columns?: number;
  grid_rows?: number;
  page_interval_seconds?: number;
  spotlight_seconds?: number;
  fields_config?: FieldsConfig;
}

export function createSession(input: CreateSessionInput): {
  session: SessionPublic;
  adminToken: string;
} {
  const db = getDb();
  const now = new Date().toISOString();

  let sessionId = generateSessionId();
  const checkStmt = db.prepare('SELECT id FROM sessions WHERE id = ?');
  for (let i = 0; i < 6; i++) {
    if (!checkStmt.get(sessionId)) break;
    sessionId = generateSessionId();
  }

  const adminToken = crypto.randomBytes(16).toString('hex');
  const adminTokenHash = hashToken(adminToken);

  const stmt = db.prepare(`
    INSERT INTO sessions (
      id, admin_token_hash, title, subtitle, pledge_statement,
      logo_data_url, seed_color, default_theme, kiosk_reset_seconds,
      grid_columns, grid_rows, page_interval_seconds, spotlight_seconds,
      fields_config_json, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  stmt.run(
    sessionId,
    adminTokenHash,
    input.title,
    input.subtitle ?? '',
    input.pledge_statement ?? 'Together, we commit to making a lasting positive impact.',
    input.logo_data_url ?? null,
    input.seed_color ?? '#4A3B8C',
    input.default_theme ?? 'light',
    input.kiosk_reset_seconds ?? 5,
    input.grid_columns ?? 5,
    input.grid_rows ?? 3,
    input.page_interval_seconds ?? 10,
    input.spotlight_seconds ?? 5,
    JSON.stringify(input.fields_config ?? DEFAULT_FIELDS_CONFIG),
    now,
    now
  );

  const session = getSession(sessionId);
  if (!session) {
    throw new Error('Failed to create session');
  }
  return { session, adminToken };
}

export function getSession(sessionId: string): SessionPublic | null {
  const db = getDb();
  const row = db
    .prepare('SELECT * FROM sessions WHERE id = ?')
    .get(sessionId) as SessionRow | undefined;
  return row ? mapSessionRow(row) : null;
}

export function getSessionCounts(sessionId: string): SessionCounts {
  const db = getDb();
  const row = db
    .prepare(
      `SELECT
        COUNT(*) AS total,
        SUM(CASE WHEN is_hidden = 0 THEN 1 ELSE 0 END) AS visible,
        SUM(CASE WHEN is_hidden = 1 THEN 1 ELSE 0 END) AS hidden
       FROM pledges
       WHERE session_id = ?`
    )
    .get(sessionId) as { total: number; visible: number | null; hidden: number | null } | undefined;

  return {
    total: Number(row?.total ?? 0),
    visible: Number(row?.visible ?? 0),
    hidden: Number(row?.hidden ?? 0),
  };
}

export function verifyAdminToken(
  sessionId: string,
  rawToken: string | null | undefined
): boolean {
  if (!rawToken || typeof rawToken !== 'string') return false;
  const trimmed = rawToken.trim();
  if (!trimmed) return false;

  const db = getDb();
  const row = db
    .prepare('SELECT admin_token_hash FROM sessions WHERE id = ?')
    .get(sessionId) as { admin_token_hash: string } | undefined;

  if (!row) return false;

  const computedBuf = Buffer.from(hashToken(trimmed), 'hex');
  const storedBuf = Buffer.from(row.admin_token_hash, 'hex');
  if (computedBuf.length !== storedBuf.length) return false;

  return crypto.timingSafeEqual(computedBuf, storedBuf);
}

export type UpdateSessionInput = Partial<CreateSessionInput>;

export function updateSession(
  sessionId: string,
  patch: UpdateSessionInput
): SessionPublic | null {
  const existing = getSession(sessionId);
  if (!existing) return null;

  const db = getDb();
  const now = new Date().toISOString();

  const next: SessionPublic = {
    ...existing,
    title: patch.title !== undefined ? patch.title : existing.title,
    subtitle: patch.subtitle !== undefined ? patch.subtitle : existing.subtitle,
    pledge_statement:
      patch.pledge_statement !== undefined ? patch.pledge_statement : existing.pledge_statement,
    logo_data_url:
      patch.logo_data_url !== undefined ? patch.logo_data_url : existing.logo_data_url,
    seed_color: patch.seed_color !== undefined ? patch.seed_color : existing.seed_color,
    default_theme:
      patch.default_theme !== undefined ? patch.default_theme : existing.default_theme,
    kiosk_reset_seconds:
      patch.kiosk_reset_seconds !== undefined
        ? patch.kiosk_reset_seconds
        : existing.kiosk_reset_seconds,
    grid_columns:
      patch.grid_columns !== undefined ? patch.grid_columns : existing.grid_columns,
    grid_rows: patch.grid_rows !== undefined ? patch.grid_rows : existing.grid_rows,
    page_interval_seconds:
      patch.page_interval_seconds !== undefined
        ? patch.page_interval_seconds
        : existing.page_interval_seconds,
    spotlight_seconds:
      patch.spotlight_seconds !== undefined
        ? patch.spotlight_seconds
        : existing.spotlight_seconds,
    fields_config:
      patch.fields_config !== undefined ? patch.fields_config : existing.fields_config,
    updated_at: now,
  };

  db.prepare(`
    UPDATE sessions SET
      title = ?,
      subtitle = ?,
      pledge_statement = ?,
      logo_data_url = ?,
      seed_color = ?,
      default_theme = ?,
      kiosk_reset_seconds = ?,
      grid_columns = ?,
      grid_rows = ?,
      page_interval_seconds = ?,
      spotlight_seconds = ?,
      fields_config_json = ?,
      updated_at = ?
    WHERE id = ?
  `).run(
    next.title,
    next.subtitle,
    next.pledge_statement,
    next.logo_data_url,
    next.seed_color,
    next.default_theme,
    next.kiosk_reset_seconds,
    next.grid_columns,
    next.grid_rows,
    next.page_interval_seconds,
    next.spotlight_seconds,
    JSON.stringify(next.fields_config),
    next.updated_at,
    sessionId
  );

  return next;
}

export function deleteSession(sessionId: string): boolean {
  const db = getDb();
  const result = db.prepare('DELETE FROM sessions WHERE id = ?').run(sessionId);
  return Number(result.changes) > 0;
}

export function listPledges(
  sessionId: string,
  options?: { includeHidden?: boolean }
): PledgeRecord[] {
  const db = getDb();
  const includeHidden = options?.includeHidden ?? false;
  const sql = includeHidden
    ? 'SELECT * FROM pledges WHERE session_id = ? ORDER BY created_at ASC, rowid ASC'
    : 'SELECT * FROM pledges WHERE session_id = ? AND is_hidden = 0 ORDER BY created_at ASC, rowid ASC';

  const rows = db.prepare(sql).all(sessionId) as unknown as PledgeRow[];
  return rows.map(mapPledgeRow);
}

export function getPledge(sessionId: string, pledgeId: string): PledgeRecord | null {
  const db = getDb();
  const row = db
    .prepare('SELECT * FROM pledges WHERE session_id = ? AND id = ?')
    .get(sessionId, pledgeId) as PledgeRow | undefined;
  return row ? mapPledgeRow(row) : null;
}

export interface CreatePledgeInput {
  name: string;
  organization?: string | null;
  email?: string | null;
  phone?: string | null;
  message?: string | null;
  paths: string[];
}

export function createPledge(
  sessionId: string,
  input: CreatePledgeInput
): PledgeRecord {
  const db = getDb();
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const { svg, strokeData } = buildSanitizedSignatureSvg(input.paths, '#111827');

  db.prepare(`
    INSERT INTO pledges (
      id, session_id, name, organization, email, phone, message,
      signature_svg, signature_strokes_json, is_hidden, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
  `).run(
    id,
    sessionId,
    input.name.trim(),
    input.organization?.trim() || null,
    input.email?.trim() || null,
    input.phone?.trim() || null,
    input.message?.trim() || null,
    svg,
    JSON.stringify(strokeData),
    now
  );

  const created = getPledge(sessionId, id);
  if (!created) {
    throw new Error('Failed to create pledge');
  }
  return created;
}

export function updatePledge(
  sessionId: string,
  pledgeId: string,
  patch: { is_hidden?: boolean; name?: string; organization?: string | null }
): PledgeRecord | null {
  const existing = getPledge(sessionId, pledgeId);
  if (!existing) return null;

  const db = getDb();
  const nextHidden =
    patch.is_hidden !== undefined ? (patch.is_hidden ? 1 : 0) : existing.is_hidden ? 1 : 0;
  const nextName = patch.name !== undefined ? patch.name.trim() : existing.name;
  const nextOrg =
    patch.organization !== undefined
      ? patch.organization?.trim() || null
      : existing.organization;

  db.prepare(
    'UPDATE pledges SET is_hidden = ?, name = ?, organization = ? WHERE session_id = ? AND id = ?'
  ).run(nextHidden, nextName, nextOrg, sessionId, pledgeId);

  return getPledge(sessionId, pledgeId);
}

export function deletePledge(sessionId: string, pledgeId: string): boolean {
  const db = getDb();
  const result = db
    .prepare('DELETE FROM pledges WHERE session_id = ? AND id = ?')
    .run(sessionId, pledgeId);
  return Number(result.changes) > 0;
}
