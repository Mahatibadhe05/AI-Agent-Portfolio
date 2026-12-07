import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type {
  AppNotification,
  AppSettings,
  EvaluationRunSummary,
  ResearchBrief,
} from '../src/types/verifica';

export const dbPath = path.resolve(
  process.cwd(),
  process.env.VERIFICA_DB_PATH || './data/verifica.db'
);

fs.mkdirSync(path.dirname(dbPath), { recursive: true });

export const db = new DatabaseSync(dbPath);
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

db.exec(`
  CREATE TABLE IF NOT EXISTS briefs (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    topic TEXT NOT NULL,
    category TEXT NOT NULL,
    geographic_scope TEXT NOT NULL,
    time_period TEXT NOT NULL,
    generated_at TEXT NOT NULL,
    elapsed_seconds INTEGER NOT NULL DEFAULT 0,
    is_demo INTEGER NOT NULL DEFAULT 0,
    completion_status TEXT NOT NULL,
    source_count INTEGER NOT NULL DEFAULT 0,
    claims_analysed INTEGER NOT NULL DEFAULT 0,
    claims_verified INTEGER NOT NULL DEFAULT 0,
    needs_review INTEGER NOT NULL DEFAULT 0,
    unsupported INTEGER NOT NULL DEFAULT 0,
    payload_json TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS evaluation_runs (
    id TEXT PRIMARY KEY,
    mode TEXT NOT NULL,
    executed_at TEXT NOT NULL,
    duration_ms INTEGER NOT NULL,
    total_cases INTEGER NOT NULL,
    passed_cases INTEGER NOT NULL,
    payload_json TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value_json TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS notifications (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    type TEXT NOT NULL,
    created_at TEXT NOT NULL,
    read INTEGER NOT NULL DEFAULT 0,
    brief_id TEXT
  );
`);

export const DEFAULT_SETTINGS: AppSettings = {
  defaultCategory: 'Market Research',
  defaultGeography: 'India',
  defaultTimePeriod: 'Last 5 years',
  strictCitationMode: true,
  showDemoBanner: true,
  excludeUnsupportedFromBrief: true,
  exportIncludeLimitations: true,
};

export function saveBrief(brief: ResearchBrief): void {
  const stmt = db.prepare(`
    INSERT OR REPLACE INTO briefs (
      id, title, topic, category, geographic_scope, time_period,
      generated_at, elapsed_seconds, is_demo, completion_status,
      source_count, claims_analysed, claims_verified, needs_review,
      unsupported, payload_json, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  stmt.run(
    brief.id,
    brief.title,
    brief.topic,
    brief.category,
    brief.geographicScope,
    brief.timePeriod,
    brief.generatedAt,
    brief.elapsedSeconds,
    brief.isDemo ? 1 : 0,
    brief.completionStatus,
    brief.metrics.sourcesRetrieved,
    brief.metrics.claimsAnalysed,
    brief.metrics.claimsVerified,
    brief.metrics.needsReview,
    brief.metrics.unsupported,
    JSON.stringify(brief),
    new Date().toISOString()
  );
}

export function listLiveBriefs(): ResearchBrief[] {
  const rows = db
    .prepare(
      `SELECT payload_json FROM briefs WHERE is_demo = 0 ORDER BY created_at DESC`
    )
    .all() as Array<{ payload_json: string }>;

  return rows
    .map((r) => {
      try {
        return JSON.parse(r.payload_json) as ResearchBrief;
      } catch {
        return null;
      }
    })
    .filter((b): b is ResearchBrief => b !== null);
}

export function getBriefById(id: string): ResearchBrief | null {
  const row = db
    .prepare(`SELECT payload_json FROM briefs WHERE id = ?`)
    .get(id) as { payload_json: string } | undefined;

  if (!row) return null;
  try {
    return JSON.parse(row.payload_json) as ResearchBrief;
  } catch {
    return null;
  }
}

export function deleteBriefById(id: string): boolean {
  const result = db.prepare(`DELETE FROM briefs WHERE id = ?`).run(id);
  return Number(result.changes) > 0;
}

export function saveEvaluationRun(run: EvaluationRunSummary): void {
  db.prepare(`
    INSERT OR REPLACE INTO evaluation_runs (
      id, mode, executed_at, duration_ms, total_cases, passed_cases, payload_json
    ) VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    run.runId,
    run.mode,
    run.executedAt,
    run.durationMs,
    run.totalCases,
    run.passedCases,
    JSON.stringify(run)
  );
}

export function getLatestEvaluationRun(): EvaluationRunSummary | null {
  const row = db
    .prepare(
      `SELECT payload_json FROM evaluation_runs ORDER BY executed_at DESC LIMIT 1`
    )
    .get() as { payload_json: string } | undefined;

  if (!row) return null;
  try {
    return JSON.parse(row.payload_json) as EvaluationRunSummary;
  } catch {
    return null;
  }
}

export function listEvaluationRuns(): EvaluationRunSummary[] {
  const rows = db
    .prepare(
      `SELECT payload_json FROM evaluation_runs ORDER BY executed_at DESC LIMIT 10`
    )
    .all() as Array<{ payload_json: string }>;

  return rows
    .map((r) => {
      try {
        return JSON.parse(r.payload_json) as EvaluationRunSummary;
      } catch {
        return null;
      }
    })
    .filter((r): r is EvaluationRunSummary => r !== null);
}

export function getSettings(): AppSettings {
  const row = db
    .prepare(`SELECT value_json FROM settings WHERE key = 'app_settings'`)
    .get() as { value_json: string } | undefined;

  if (!row) return DEFAULT_SETTINGS;
  try {
    return { ...DEFAULT_SETTINGS, ...JSON.parse(row.value_json) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function updateSettings(next: Partial<AppSettings>): AppSettings {
  const merged = { ...getSettings(), ...next };
  db.prepare(`
    INSERT OR REPLACE INTO settings (key, value_json) VALUES ('app_settings', ?)
  `).run(JSON.stringify(merged));
  return merged;
}

export function addNotification(
  notif: Omit<AppNotification, 'id' | 'createdAt' | 'read'>
): AppNotification {
  const item: AppNotification = {
    id: `NTF-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    createdAt: new Date().toISOString(),
    read: false,
    ...notif,
  };
  db.prepare(`
    INSERT INTO notifications (id, title, message, type, created_at, read, brief_id)
    VALUES (?, ?, ?, ?, ?, 0, ?)
  `).run(
    item.id,
    item.title,
    item.message,
    item.type,
    item.createdAt,
    item.briefId ?? null
  );
  return item;
}

export function listNotifications(): AppNotification[] {
  const rows = db
    .prepare(
      `SELECT id, title, message, type, created_at, read, brief_id FROM notifications ORDER BY created_at DESC LIMIT 20`
    )
    .all() as Array<{
    id: string;
    title: string;
    message: string;
    type: AppNotification['type'];
    created_at: string;
    read: number;
    brief_id: string | null;
  }>;

  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    message: r.message,
    type: r.type,
    createdAt: r.created_at,
    read: r.read === 1,
    briefId: r.brief_id ?? undefined,
  }));
}

export function markAllNotificationsRead(): void {
  db.prepare(`UPDATE notifications SET read = 1 WHERE read = 0`).run();
}
