import crypto from 'node:crypto';
import type { Pool } from 'pg';
import { normalizeEngagementConfig, type EngagementConfig } from './engagement';
import { createPostgresPool, initializeSchema } from './postgres.mjs';
import { DEFAULT_PLEDGE_STATEMENT, normalizeKioskConfig, SESSION_NUMBER_SETTINGS, SESSION_SEED_COLOR, type KioskConfig } from './session-config';
import { buildSanitizedSignatureSvg, createEmptySignature } from './signature';
import {
  FIELDS_CONFIG_KEYS,
  normalizeFieldsConfig,
  resolveNewPledgeModeration,
  type FieldsConfig,
  type ModerationStatus,
  type PledgeRecord,
  type SessionBackup,
  type SessionCounts,
  type SessionAdmin,
  type SessionSummary,
  type ShowcaseBackground,
  type SignatureStrokeData,
  type ThemeMode,
} from './types';
import { DEFAULT_REVIEW_ANIMATION, isReviewAnimation, type SubmissionType, type ReviewAnimation } from './review';

interface Database {
  query<Row = Record<string, unknown>>(text: string, values?: unknown[]): Promise<{ rows: Row[] }>;
}

type WriteCredentials = { keyHash?: string; superAdmin?: boolean };

type Transaction = <T>(run: (db: Database) => Promise<T>, readOnly?: boolean) => Promise<T>;

const ID_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';
const VISIBLE_PLEDGE_SQL = "is_hidden = 0 AND moderation_status = 'approved'";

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
  show_pledge_names: boolean;
  require_moderation?: boolean;
  kiosk_config?: Partial<KioskConfig> | null;
  engagement_config?: Partial<EngagementConfig> | null;
  showcase_background: ShowcaseBackground | null;
  fields_config_json: string;
  submission_type?: string;
  review_animation?: string;
  created_at: string;
  updated_at: string;
  archived_at: string | null;
}

interface PledgeRow {
  seq?: string | number;
  id: string;
  session_id: string;
  name: string;
  organization: string | null;
  email: string | null;
  phone: string | null;
  message: string | null;
  review_text?: string | null;
  rating?: number | null;
  signature_svg: string;
  signature_strokes_json: string;
  is_hidden: number;
  moderation_status?: string;
  created_at: string;
}

function normalizeModerationStatus(raw?: string | null): ModerationStatus {
  if (raw === 'pending' || raw === 'rejected') return raw;
  return 'approved';
}

function safeParseFieldsConfig(json: string): FieldsConfig {
  try {
    return normalizeFieldsConfig(JSON.parse(json) as Partial<FieldsConfig>);
  } catch {
    return normalizeFieldsConfig(null);
  }
}

function mapSessionRow(row: SessionRow): SessionAdmin {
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
    show_pledge_names: row.show_pledge_names,
    require_moderation: Boolean(row.require_moderation),
    kiosk_config: normalizeKioskConfig(row.kiosk_config),
    engagement_config: normalizeEngagementConfig(row.engagement_config),
    showcase_background: row.showcase_background,
    fields_config: safeParseFieldsConfig(row.fields_config_json),
    submission_type: row.submission_type === 'textarea' ? 'textarea' : 'illustration',
    review_animation: isReviewAnimation(row.review_animation) ? row.review_animation : DEFAULT_REVIEW_ANIMATION,
    created_at: row.created_at,
    updated_at: row.updated_at,
    archived_at: row.archived_at,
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
    seq: row.seq == null ? undefined : String(row.seq),
    session_id: row.session_id,
    name: row.name,
    organization: row.organization,
    email: row.email,
    phone: row.phone,
    message: row.message,
    review_text: row.review_text ?? null,
    rating: row.rating == null ? null : Number(row.rating),
    signature_svg: row.signature_svg,
    signature_strokes: safeParseStrokes(row.signature_strokes_json),
    is_hidden: Number(row.is_hidden) === 1,
    moderation_status: normalizeModerationStatus(row.moderation_status),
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
  submission_type?: SubmissionType;
  review_animation?: ReviewAnimation;
  floating_signatures?: boolean;
  show_showcase_header?: boolean;
  show_pledge_names?: boolean;
  require_moderation?: boolean;
  kiosk_config?: KioskConfig;
  engagement_config?: EngagementConfig;
  showcase_background?: ShowcaseBackground | null;
  fields_config?: FieldsConfig;
}

async function insertSession(db: Database, input: CreateSessionInput) {
  const now = new Date().toISOString();

  let sessionId = generateSessionId();
  for (let i = 0; i < 6; i++) {
    const { rows: existing } = await db.query('SELECT id FROM sessions WHERE id = $1', [sessionId]);
    if (existing.length === 0) break;
    sessionId = generateSessionId();
  }

  const adminToken = crypto.randomBytes(16).toString('hex');
  const adminTokenHash = hashToken(adminToken);

  const { rows } = await db.query<SessionRow>(
    `INSERT INTO sessions (
      id, admin_token_hash, title, subtitle, pledge_statement,
      logo_data_url, seed_color, default_theme, kiosk_reset_seconds,
      grid_columns, grid_rows, page_interval_seconds, spotlight_seconds,
      floating_signatures, show_showcase_header, show_pledge_names,
      require_moderation, kiosk_config, engagement_config, showcase_background, fields_config_json,
      submission_type, review_animation, created_at, updated_at
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23, $24, $25) RETURNING *`,
    [
      sessionId,
      adminTokenHash,
      input.title,
      input.subtitle ?? '',
      input.pledge_statement ?? DEFAULT_PLEDGE_STATEMENT,
      input.logo_data_url ?? null,
      input.seed_color ?? SESSION_SEED_COLOR,
      input.default_theme ?? 'light',
      input.kiosk_reset_seconds ?? SESSION_NUMBER_SETTINGS.kiosk_reset_seconds.default,
      input.grid_columns ?? SESSION_NUMBER_SETTINGS.grid_columns.default,
      input.grid_rows ?? SESSION_NUMBER_SETTINGS.grid_rows.default,
      input.page_interval_seconds ?? SESSION_NUMBER_SETTINGS.page_interval_seconds.default,
      input.spotlight_seconds ?? SESSION_NUMBER_SETTINGS.spotlight_seconds.default,
      input.floating_signatures ?? true,
      input.show_showcase_header ?? false,
      input.show_pledge_names ?? true,
      input.require_moderation ?? false,
      normalizeKioskConfig(input.kiosk_config),
      normalizeEngagementConfig(input.engagement_config),
      input.showcase_background ?? null,
      JSON.stringify(normalizeFieldsConfig(input.fields_config)),
      input.submission_type ?? 'illustration',
      input.review_animation ?? 'living-typography',
      now,
      now,
    ]
  );

  return { session: mapSessionRow(rows[0]), adminToken };
}

async function rotateSessionAdminTokenWith(
  db: SqlExecutor,
  sessionId: string
): Promise<{ session: SessionAdmin; adminToken: string } | null> {
  const adminToken = crypto.randomBytes(16).toString('hex');
  const adminTokenHash = hashToken(adminToken);
  const now = new Date().toISOString();

  const { rows } = (await db.query(
    'UPDATE sessions SET admin_token_hash = $2, updated_at = $3 WHERE id = $1 RETURNING *',
    [sessionId, adminTokenHash, now]
  )) as { rows: SessionRow[] };

  return rows[0] ? { session: mapSessionRow(rows[0]), adminToken } : null;
}

export type UpdateSessionInput = Partial<Omit<CreateSessionInput, 'kiosk_config' | 'engagement_config' | 'fields_config' | 'submission_type' | 'review_animation'>> & {
  archived?: boolean;
  kiosk_config?: Partial<KioskConfig>;
  engagement_config?: Partial<EngagementConfig>;
  fields_config?: { [Field in keyof FieldsConfig]?: Partial<FieldsConfig[Field]> };
};

export interface CreatePledgeInput {
  name?: string;
  organization?: string | null;
  email?: string | null;
  phone?: string | null;
  message?: string | null;
  review_text?: string | null;
  rating?: number | null;
  paths: string[];
}

export const BACKUP_IMPORT_BATCH_SIZE = 200;

export type BatchPledgeInput = CreatePledgeInput & {
  created_at: string;
  is_hidden: boolean;
  moderation_status?: ModerationStatus;
};

type SqlExecutor = {
  query: (text: string, values?: unknown[]) => Promise<unknown>;
};

interface InsertPledgeMetadata {
  created_at?: string;
  is_hidden?: boolean;
  moderation_status?: ModerationStatus;
}

function buildPledgeInsertValues(
  sessionId: string,
  input: CreatePledgeInput,
  metadata?: InsertPledgeMetadata
) {
  const id = crypto.randomUUID();
  const createdAt = metadata?.created_at ?? new Date().toISOString();
  const { svg, strokeData } = input.review_text?.trim()
    ? createEmptySignature()
    : buildSanitizedSignatureSvg(input.paths, '#111827');

  return [
    id,
    sessionId,
    input.name?.trim() ?? '',
    input.organization?.trim() || null,
    input.email?.trim() || null,
    input.phone?.trim() || null,
    input.message?.trim() || null,
    input.review_text?.trim() || null,
    input.rating ?? null,
    svg,
    JSON.stringify(strokeData),
    metadata?.is_hidden ? 1 : 0,
    createdAt,
    metadata?.moderation_status ?? 'approved',
  ];
}

async function insertPledge(
  db: Database,
  sessionId: string,
  input: CreatePledgeInput,
  metadata?: InsertPledgeMetadata
): Promise<PledgeRecord | null> {
  const values = buildPledgeInsertValues(sessionId, input, metadata);

  const { rows } = await db.query<PledgeRow>(
    `INSERT INTO pledges (
      id, session_id, name, organization, email, phone, message, review_text, rating,
      signature_svg, signature_strokes_json, is_hidden, created_at, moderation_status
    )
    SELECT $1, id, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14
      FROM sessions WHERE id = $2 AND archived_at IS NULL FOR SHARE
    RETURNING *`,
    values
  );

  return rows[0] ? mapPledgeRow(rows[0]) : null;
}

export async function insertPledgesBatch(
  db: SqlExecutor,
  sessionId: string,
  pledges: BatchPledgeInput[],
  batchSize = BACKUP_IMPORT_BATCH_SIZE
): Promise<void> {
  if (pledges.length === 0) return;

  const normalizedBatchSize = Math.max(1, Math.floor(batchSize));
  for (let start = 0; start < pledges.length; start += normalizedBatchSize) {
    const chunk = pledges.slice(start, start + normalizedBatchSize);
    const params: unknown[] = [];
    const valueTuples: string[] = [];

    for (const pledge of chunk) {
      const rowValues = buildPledgeInsertValues(sessionId, pledge, pledge);
      const offset = params.length;
      valueTuples.push(
        `(${rowValues.map((_, colIdx) => `$${offset + colIdx + 1}`).join(', ')})`
      );
      params.push(...rowValues);
    }

    const sql = `INSERT INTO pledges (
      id, session_id, name, organization, email, phone, message, review_text, rating,
      signature_svg, signature_strokes_json, is_hidden, created_at, moderation_status
    ) VALUES ${valueTuples.join(', ')}`;

    await db.query(sql, params);
  }
}

export function createSessionStore(getPool: () => Promise<Database>, transaction: Transaction) {
  async function pingDb(): Promise<boolean> {
    const db = await getPool();
    const { rows } = await db.query('SELECT 1 AS ok');
    return rows[0]?.ok === 1;
  }

  async function createSession(input: CreateSessionInput) {
    return insertSession(await getPool(), input);
  }

  async function getSession(sessionId: string): Promise<SessionAdmin | null> {
    const db = await getPool();
    const { rows } = await db.query<SessionRow>('SELECT * FROM sessions WHERE id = $1', [sessionId]);
    return rows[0] ? mapSessionRow(rows[0]) : null;
  }

  async function readSessionAccess(sessionId: string) {
    const db = await getPool();
    const { rows: [row] } = await db.query<SessionRow>('SELECT * FROM sessions WHERE id = $1', [sessionId]);
    return row ? { session: mapSessionRow(row), keyHash: row.admin_token_hash } : null;
  }

  async function getSessionCounts(sessionId: string): Promise<SessionCounts> {
    const db = await getPool();
    const { rows } = await db.query(
      `SELECT
          COUNT(*) AS total,
          SUM(CASE WHEN ${VISIBLE_PLEDGE_SQL} THEN 1 ELSE 0 END) AS visible,
          SUM(CASE WHEN moderation_status = 'pending' THEN 1 ELSE 0 END) AS pending,
          SUM(CASE WHEN moderation_status != 'pending' AND is_hidden = 1 THEN 1 ELSE 0 END) AS hidden
         FROM pledges
         WHERE session_id = $1`,
      [sessionId]
    );
    const row = rows[0];
    return {
      total: Number(row?.total ?? 0),
      visible: Number(row?.visible ?? 0),
      pending: Number(row?.pending ?? 0),
      hidden: Number(row?.hidden ?? 0),
    };
  }

  async function verifyAdminToken(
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

  async function rotateSessionAdminToken(sessionId: string) {
    return rotateSessionAdminTokenWith(await getPool(), sessionId);
  }

  async function notifySessionChannel(channel: string, payload: string): Promise<void> {
    const db = await getPool();
    await db.query('SELECT pg_notify($1, $2)', [channel, payload]);
  }

  async function updateSession(
    sessionId: string,
    patch: UpdateSessionInput,
    credentials?: WriteCredentials
  ): Promise<SessionAdmin | null> {
    const db = await getPool();
    const now = new Date().toISOString();
    const updates = [
      ['title', patch.title],
      ['subtitle', patch.subtitle],
      ['pledge_statement', patch.pledge_statement],
      ['logo_data_url', patch.logo_data_url],
      ['seed_color', patch.seed_color],
      ['default_theme', patch.default_theme],
      ['kiosk_reset_seconds', patch.kiosk_reset_seconds],
      ['grid_columns', patch.grid_columns],
      ['grid_rows', patch.grid_rows],
      ['page_interval_seconds', patch.page_interval_seconds],
      ['spotlight_seconds', patch.spotlight_seconds],
      ['floating_signatures', patch.floating_signatures],
      ['show_showcase_header', patch.show_showcase_header],
      ['show_pledge_names', patch.show_pledge_names],
      ['require_moderation', patch.require_moderation],
      ['kiosk_config', patch.kiosk_config],
      ['engagement_config', patch.engagement_config],
      ['showcase_background', patch.showcase_background],
      ['fields_config_json', JSON.stringify(patch.fields_config)],
      ['archived_at', patch.archived === undefined ? undefined : patch.archived ? now : null],
      ['updated_at', now],
    ].filter(([, value]) => value !== undefined);

    const assignments = updates.map(([column], index) => {
      const parameter = '$' + (index + 2);
      if (column === 'kiosk_config' || column === 'engagement_config') {
        return `${column} = COALESCE(${column}, '{}'::jsonb) || ${parameter}::jsonb`;
      }
      if (column === 'fields_config_json') {
        const merged = FIELDS_CONFIG_KEYS.map((field) =>
          `'${field}', COALESCE(fields_config_json::jsonb->'${field}', '{}') || COALESCE(${parameter}::jsonb->'${field}', '{}')`
        );
        return `fields_config_json = jsonb_build_object(${merged.join(', ')})::text`;
      }
      return `${column} = ${parameter}`;
    });
    const allowed = updates.length + 2;
    const { rows } = await db.query<SessionRow>(
      `UPDATE sessions SET ${assignments.join(', ')} WHERE id = $1
       AND ($${allowed} OR admin_token_hash = $${allowed + 1}) RETURNING *`,
      [sessionId, ...updates.map(([, value]) => value), !credentials || Boolean(credentials.superAdmin), credentials?.keyHash ?? null]
    );
    return rows[0] ? mapSessionRow(rows[0]) : null;
  }

  async function deleteSession(sessionId: string, credentials?: WriteCredentials): Promise<boolean> {
    const db = await getPool();
    const { rows } = await db.query('DELETE FROM sessions WHERE id = $1 AND ($2 OR admin_token_hash = $3) RETURNING id', [sessionId, !credentials || Boolean(credentials.superAdmin), credentials?.keyHash ?? null]);
    return rows.length > 0;
  }

  async function listPledges(
    sessionId: string,
    options?: { includeHidden?: boolean }
  ): Promise<PledgeRecord[]> {
    const db = await getPool();
    const includeHidden = options?.includeHidden ?? false;
    const sql = includeHidden
      ? 'SELECT * FROM pledges WHERE session_id = $1 ORDER BY created_at ASC, seq ASC'
      : `SELECT * FROM pledges WHERE session_id = $1 AND ${VISIBLE_PLEDGE_SQL} ORDER BY created_at ASC, seq ASC`;

    const { rows } = await db.query<PledgeRow>(sql, [sessionId]);
    return rows.map(mapPledgeRow);
  }

  async function getPledge(
    sessionId: string,
    pledgeId: string
  ): Promise<PledgeRecord | null> {
    const db = await getPool();
    const { rows } = await db.query<PledgeRow>('SELECT * FROM pledges WHERE session_id = $1 AND id = $2', [
      sessionId,
      pledgeId,
    ]);
    return rows[0] ? mapPledgeRow(rows[0]) : null;
  }

  async function submitPledge(sessionId: string, input: CreatePledgeInput) {
    return transaction(async (db) => {
      const { rows: [row] } = await db.query<SessionRow>('SELECT * FROM sessions WHERE id = $1 FOR SHARE', [sessionId]);
      if (!row) return { status: 'missing' as const };
      if (row.archived_at) return { status: 'archived' as const };
      const sessionType = row.submission_type === 'textarea' ? 'textarea' : 'illustration';
      const review = Boolean(input.review_text?.trim());
      if ((sessionType === 'textarea') !== review) {
        return { status: 'invalid' as const, error: sessionType === 'textarea' ? 'This wall accepts written reviews only.' : 'This wall accepts illustrations only.', issues: undefined };
      }
      const fields = safeParseFieldsConfig(row.fields_config_json);
      const submission = { ...input };
      for (const field of FIELDS_CONFIG_KEYS) {
        const setting = fields[field];
        if (setting.enabled && setting.required && !input[field]?.trim()) {
          return { status: 'invalid' as const, error: `${setting.label} is required`, issues: undefined };
        }
        if (!setting.enabled) {
          if (field === 'name') submission.name = '';
          else submission[field] = null;
        }
      }
      const pledge = await insertPledge(db, sessionId, submission, resolveNewPledgeModeration(Boolean(row.require_moderation)));
      if (!pledge) return { status: 'archived' as const };
      return { status: 'created' as const, pledge, showNames: row.show_pledge_names };
    });
  }

  async function createPledge(
    sessionId: string,
    input: CreatePledgeInput,
    options?: { requireModeration?: boolean }
  ) {
    const moderation = resolveNewPledgeModeration(Boolean(options?.requireModeration));
    return insertPledge(await getPool(), sessionId, input, moderation);
  }

  async function updatePledge(
    sessionId: string,
    pledgeId: string,
    patch: {
      is_hidden?: boolean;
      moderation_status?: ModerationStatus;
      name?: string;
      organization?: string | null;
    },
    credentials?: WriteCredentials
  ) {
    const db = await getPool();
    const { rows: [row] } = await db.query<PledgeRow & { previous_hidden: number; previous_status: string; show_pledge_names: boolean }>(
      `WITH target AS (
        SELECT p.id, p.is_hidden, p.moderation_status, s.show_pledge_names FROM pledges p
        JOIN sessions s ON s.id = p.session_id
        WHERE p.session_id = $1 AND p.id = $2 AND ($8 OR s.admin_token_hash = $9)
        FOR SHARE OF s FOR UPDATE OF p
      )
      UPDATE pledges p SET
        is_hidden = COALESCE($3::int, CASE WHEN $4::text IS NULL THEN p.is_hidden WHEN $4 = 'approved' THEN 0 ELSE 1 END),
        moderation_status = COALESCE($4, CASE WHEN $3 = 0 THEN 'approved' ELSE p.moderation_status END),
        name = COALESCE($5, p.name),
        organization = CASE WHEN $6 THEN $7 ELSE p.organization END
      FROM target WHERE p.id = target.id
      RETURNING p.*, target.show_pledge_names, target.is_hidden AS previous_hidden, target.moderation_status AS previous_status`,
      [sessionId, pledgeId, patch.is_hidden === undefined ? null : Number(patch.is_hidden),
        patch.moderation_status ?? null, patch.name?.trim() ?? null, patch.organization !== undefined,
        patch.organization?.trim() || null, !credentials || Boolean(credentials.superAdmin), credentials?.keyHash ?? null]
    );
    return row ? {
      pledge: mapPledgeRow(row),
      showNames: row.show_pledge_names,
      previous: { is_hidden: Number(row.previous_hidden) === 1, moderation_status: normalizeModerationStatus(row.previous_status) },
    } : null;
  }

  async function deletePledge(sessionId: string, pledgeId: string, credentials?: WriteCredentials) {
    const db = await getPool();
    const { rows } = await db.query<PledgeRow>(
      `WITH authorized AS (
        SELECT id FROM sessions WHERE id = $1 AND ($3 OR admin_token_hash = $4) FOR SHARE
      )
      DELETE FROM pledges USING authorized WHERE session_id = authorized.id AND pledges.id = $2 RETURNING pledges.*`,
      [sessionId, pledgeId, !credentials || Boolean(credentials.superAdmin), credentials?.keyHash ?? null]
    );
    return rows[0] ? mapPledgeRow(rows[0]) : null;
  }

  async function listManagedSessions(): Promise<SessionSummary[]> {
    const db = await getPool();
    const { rows } = await db.query<Omit<SessionSummary, 'pledge_count'> & { pledge_count: string }>(
      `SELECT sessions.id, sessions.title, sessions.created_at, sessions.archived_at,
               COUNT(pledges.id) AS pledge_count
          FROM sessions LEFT JOIN pledges ON pledges.session_id = sessions.id
         GROUP BY sessions.id
         ORDER BY sessions.created_at DESC, sessions.id`
    );
    return rows.map((row) => ({ ...row, pledge_count: Number(row.pledge_count) }));
  }

  async function exportSessionBackup(sessionId: string) {
    return transaction(async (client) => {
      const { rows: [session] } = await client.query<SessionRow>('SELECT * FROM sessions WHERE id = $1', [sessionId]);
      const { rows } = await client.query<PledgeRow>(
        'SELECT * FROM pledges WHERE session_id = $1 ORDER BY created_at, seq',
        [sessionId]
      );
      if (!session) return null;

      return {
        format: 'wallwishes-session',
        // A v1-only reader would silently restore an empty review wall as an illustration wall.
        version: session.submission_type === 'textarea' ? 2 : 1,
        session: mapSessionRow(session),
        pledges: rows.map((row) => ({
          name: row.name,
          organization: row.organization,
          email: row.email,
          phone: row.phone,
          message: row.message,
          review_text: row.review_text ?? null,
          rating: row.rating == null ? null : Number(row.rating),
          paths: safeParseStrokes(row.signature_strokes_json).paths,
          is_hidden: row.is_hidden === 1,
          moderation_status: normalizeModerationStatus(row.moderation_status),
          created_at: row.created_at,
        })),
      } satisfies SessionBackup;
    }, true);
  }

  async function importSessionBackup(backup: SessionBackup) {
    return transaction(async (client) => {
      const created = await insertSession(client, backup.session);
      await insertPledgesBatch(client, created.session.id, backup.pledges);
      return created;
    });
  }

  return {
    readSessionAccess,
    submitPledge,
    pingDb,
    createSession,
    getSession,
    getSessionCounts,
    verifyAdminToken,
    rotateSessionAdminToken,
    notifySessionChannel,
    updateSession,
    deleteSession,
    listPledges,
    getPledge,
    createPledge,
    updatePledge,
    deletePledge,
    listManagedSessions,
    exportSessionBackup,
    importSessionBackup,
  };
}

export const sessionStore = createSessionStore(getPool, async (run, readOnly) => {
  const client = await (await getPool()).connect();
  try {
    await client.query(readOnly ? 'BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY' : 'BEGIN');
    const result = await run(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
});

export const {
  pingDb,
  createSession,
  getSession,
  getSessionCounts,
  verifyAdminToken,
  rotateSessionAdminToken,
  notifySessionChannel,
  updateSession,
  deleteSession,
  listPledges,
  getPledge,
  createPledge,
  updatePledge,
  deletePledge,
  listManagedSessions,
  exportSessionBackup,
  importSessionBackup,
} = sessionStore;
