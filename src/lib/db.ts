import crypto from 'node:crypto';
import type { Pool } from 'pg';
import { createPostgresPool, initializeSchema } from './postgres.mjs';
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
  __wallwishesPool?: Promise<Pool>;
};

async function connectDb(): Promise<Pool> {
  const pool = createPostgresPool();
  try {
    await initializeSchema(pool);
    return pool;
  } catch (error) {
    await pool.end();
    throw error;
  }
}

function getPool(): Promise<Pool> {
  globalForDb.__wallwishesPool ??= connectDb().catch((error) => {
    globalForDb.__wallwishesPool = undefined;
    throw error;
  });
  return globalForDb.__wallwishesPool;
}

export async function pingDb(): Promise<boolean> {
  const db = await getPool();
  const { rows } = await db.query('SELECT 1 AS ok');
  return rows[0]?.ok === 1;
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
  floating_signatures: boolean;
  show_showcase_header: boolean;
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
    kiosk_reset_seconds: Number(row.kiosk_reset_seconds),
    grid_columns: Number(row.grid_columns),
    grid_rows: Number(row.grid_rows),
    page_interval_seconds: Number(row.page_interval_seconds),
    spotlight_seconds: Number(row.spotlight_seconds),
    floating_signatures: row.floating_signatures,
    show_showcase_header: row.show_showcase_header,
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
    is_hidden: Number(row.is_hidden) === 1,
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
  floating_signatures?: boolean;
  show_showcase_header?: boolean;
  fields_config?: FieldsConfig;
}

export async function createSession(input: CreateSessionInput): Promise<{
  session: SessionPublic;
  adminToken: string;
}> {
  const db = await getPool();
  const now = new Date().toISOString();

  let sessionId = generateSessionId();
  for (let i = 0; i < 6; i++) {
    const { rows: existing } = await db.query('SELECT id FROM sessions WHERE id = $1', [sessionId]);
    if (existing.length === 0) break;
    sessionId = generateSessionId();
  }

  const adminToken = crypto.randomBytes(16).toString('hex');
  const adminTokenHash = hashToken(adminToken);

  await db.query(
    `INSERT INTO sessions (
      id, admin_token_hash, title, subtitle, pledge_statement,
      logo_data_url, seed_color, default_theme, kiosk_reset_seconds,
      grid_columns, grid_rows, page_interval_seconds, spotlight_seconds,
      floating_signatures, show_showcase_header, fields_config_json, created_at, updated_at
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18)`,
    [
      sessionId,
      adminTokenHash,
      input.title,
      input.subtitle ?? '',
      input.pledge_statement ?? 'Every pledge leaves a lasting mark. Sign below to join the wall.',
      input.logo_data_url ?? null,
      input.seed_color ?? '#4A3B8C',
      input.default_theme ?? 'light',
      input.kiosk_reset_seconds ?? 5,
      input.grid_columns ?? 5,
      input.grid_rows ?? 3,
      input.page_interval_seconds ?? 10,
      input.spotlight_seconds ?? 5,
      input.floating_signatures ?? true,
      input.show_showcase_header ?? false,
      JSON.stringify(input.fields_config ?? DEFAULT_FIELDS_CONFIG),
      now,
      now,
    ]
  );

  const session = await getSession(sessionId);
  if (!session) {
    throw new Error('Failed to create session');
  }
  return { session, adminToken };
}

export async function getSession(sessionId: string): Promise<SessionPublic | null> {
  const db = await getPool();
  const { rows } = await db.query('SELECT * FROM sessions WHERE id = $1', [sessionId]);
  return rows[0] ? mapSessionRow(rows[0] as SessionRow) : null;
}

export async function getSessionCounts(sessionId: string): Promise<SessionCounts> {
  const db = await getPool();
  const { rows } = await db.query(
    `SELECT
        COUNT(*) AS total,
        SUM(CASE WHEN is_hidden = 0 THEN 1 ELSE 0 END) AS visible,
        SUM(CASE WHEN is_hidden = 1 THEN 1 ELSE 0 END) AS hidden
       FROM pledges
       WHERE session_id = $1`,
    [sessionId]
  );
  const row = rows[0];
  return {
    total: Number(row?.total ?? 0),
    visible: Number(row?.visible ?? 0),
    hidden: Number(row?.hidden ?? 0),
  };
}

export async function verifyAdminToken(
  sessionId: string,
  rawToken: string | null | undefined
): Promise<boolean> {
  if (!rawToken || typeof rawToken !== 'string') return false;
  const trimmed = rawToken.trim();
  if (!trimmed) return false;

  const db = await getPool();
  const { rows } = await db.query('SELECT admin_token_hash FROM sessions WHERE id = $1', [sessionId]);
  const stored = rows[0]?.admin_token_hash;
  if (typeof stored !== 'string') return false;

  const computedBuf = Buffer.from(hashToken(trimmed), 'hex');
  const storedBuf = Buffer.from(stored, 'hex');
  if (computedBuf.length !== storedBuf.length) return false;

  return crypto.timingSafeEqual(computedBuf, storedBuf);
}

export type UpdateSessionInput = Partial<CreateSessionInput>;

export async function updateSession(
  sessionId: string,
  patch: UpdateSessionInput
): Promise<SessionPublic | null> {
  const existing = await getSession(sessionId);
  if (!existing) return null;

  const db = await getPool();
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
    floating_signatures: patch.floating_signatures ?? existing.floating_signatures,
    show_showcase_header: patch.show_showcase_header ?? existing.show_showcase_header,
    fields_config:
      patch.fields_config !== undefined ? patch.fields_config : existing.fields_config,
    updated_at: now,
  };

  await db.query(
    `UPDATE sessions SET
      title = $1,
      subtitle = $2,
      pledge_statement = $3,
      logo_data_url = $4,
      seed_color = $5,
      default_theme = $6,
      kiosk_reset_seconds = $7,
      grid_columns = $8,
      grid_rows = $9,
      page_interval_seconds = $10,
      spotlight_seconds = $11,
      floating_signatures = $12,
      show_showcase_header = $13,
      fields_config_json = $14,
      updated_at = $15
    WHERE id = $16`,
    [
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
      next.floating_signatures,
      next.show_showcase_header,
      JSON.stringify(next.fields_config),
      next.updated_at,
      sessionId,
    ]
  );

  return next;
}

export async function deleteSession(sessionId: string): Promise<boolean> {
  const db = await getPool();
  const { rowCount } = await db.query('DELETE FROM sessions WHERE id = $1', [sessionId]);
  return (rowCount ?? 0) > 0;
}

export async function listPledges(
  sessionId: string,
  options?: { includeHidden?: boolean }
): Promise<PledgeRecord[]> {
  const db = await getPool();
  const includeHidden = options?.includeHidden ?? false;
  const sql = includeHidden
    ? 'SELECT * FROM pledges WHERE session_id = $1 ORDER BY created_at ASC, seq ASC'
    : 'SELECT * FROM pledges WHERE session_id = $1 AND is_hidden = 0 ORDER BY created_at ASC, seq ASC';

  const { rows } = await db.query(sql, [sessionId]);
  return (rows as PledgeRow[]).map(mapPledgeRow);
}

export async function getPledge(
  sessionId: string,
  pledgeId: string
): Promise<PledgeRecord | null> {
  const db = await getPool();
  const { rows } = await db.query('SELECT * FROM pledges WHERE session_id = $1 AND id = $2', [
    sessionId,
    pledgeId,
  ]);
  return rows[0] ? mapPledgeRow(rows[0] as PledgeRow) : null;
}

export interface CreatePledgeInput {
  name?: string;
  organization?: string | null;
  email?: string | null;
  phone?: string | null;
  message?: string | null;
  paths: string[];
}

export async function createPledge(
  sessionId: string,
  input: CreatePledgeInput
): Promise<PledgeRecord> {
  const db = await getPool();
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const { svg, strokeData } = buildSanitizedSignatureSvg(input.paths, '#111827');

  await db.query(
    `INSERT INTO pledges (
      id, session_id, name, organization, email, phone, message,
      signature_svg, signature_strokes_json, is_hidden, created_at
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 0, $10)`,
    [
      id,
      sessionId,
      input.name?.trim() ?? '',
      input.organization?.trim() || null,
      input.email?.trim() || null,
      input.phone?.trim() || null,
      input.message?.trim() || null,
      svg,
      JSON.stringify(strokeData),
      now,
    ]
  );

  const created = await getPledge(sessionId, id);
  if (!created) {
    throw new Error('Failed to create pledge');
  }
  return created;
}

export async function updatePledge(
  sessionId: string,
  pledgeId: string,
  patch: { is_hidden?: boolean; name?: string; organization?: string | null }
): Promise<PledgeRecord | null> {
  const existing = await getPledge(sessionId, pledgeId);
  if (!existing) return null;

  const db = await getPool();
  const nextHidden =
    patch.is_hidden !== undefined ? (patch.is_hidden ? 1 : 0) : existing.is_hidden ? 1 : 0;
  const nextName = patch.name !== undefined ? patch.name.trim() : existing.name;
  const nextOrg =
    patch.organization !== undefined
      ? patch.organization?.trim() || null
      : existing.organization;

  await db.query(
    'UPDATE pledges SET is_hidden = $1, name = $2, organization = $3 WHERE session_id = $4 AND id = $5',
    [nextHidden, nextName, nextOrg, sessionId, pledgeId]
  );

  return getPledge(sessionId, pledgeId);
}

export async function deletePledge(sessionId: string, pledgeId: string): Promise<boolean> {
  const db = await getPool();
  const { rowCount } = await db.query('DELETE FROM pledges WHERE session_id = $1 AND id = $2', [
    sessionId,
    pledgeId,
  ]);
  return (rowCount ?? 0) > 0;
}
