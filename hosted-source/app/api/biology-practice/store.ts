import { BIOLOGY_PRACTICE_SCHEMA, validateRecord } from "../../biology-practice/model.mjs";

type Stored = { entry_id: string; revision: number; schema_version: string; payload_json: string };
type Body = Record<string, unknown>;
const table = "biology_practice_revisions";
const latest = `SELECT entry_id, revision, schema_version, payload_json FROM ${table}
  WHERE user_id = ? AND entry_id = ? ORDER BY revision DESC LIMIT 1`;

export class JournalDataError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function readRow(row: Stored, now: string): Body {
  // An unrecognized, damaged or newer row must never be turned into a fresh record.
  if (row.schema_version === BIOLOGY_PRACTICE_SCHEMA) {
    try {
      const record = JSON.parse(row.payload_json);
      if (validateRecord(record, now).valid) return record;
    } catch { /* Preserve original bytes for recovery. */ }
  }
  throw new JournalDataError(409, "A saved record needs recovery or a newer version of Powerhouse. Its original is preserved.");
}

export async function readJournal(db: D1Database, userId: string, now: string) {
  const rows = await db.prepare(`SELECT r.entry_id, r.revision, r.schema_version, r.payload_json
    FROM ${table} r JOIN (
      SELECT entry_id, MAX(revision) AS revision FROM ${table} WHERE user_id = ? GROUP BY entry_id
    ) h ON r.entry_id = h.entry_id AND r.revision = h.revision WHERE r.user_id = ?
    ORDER BY r.saved_at DESC, r.entry_id`).bind(userId, userId).all<Stored>();
  const records = [];
  let preservedCount = 0;
  for (const row of rows.results) {
    try {
      records.push({ ...readRow(row, now), id: row.entry_id, revision: row.revision });
    } catch (error) {
      if (!(error instanceof JournalDataError)) throw error;
      preservedCount++;
    }
  }
  return { records, preservedCount };
}

export async function writeJournal(db: D1Database, userId: string, id: string, revision: number, record: Body, now: string) {
  const payload = JSON.stringify(record);
  const before = await db.prepare(latest).bind(userId, id).first<Stored>();
  if (before) readRow(before, now);
  // A lost acknowledgement may replay exactly the last accepted write.
  if (before && before.revision === revision + 1 && before.payload_json === payload) {
    return { id, revision: before.revision, record };
  }
  const conflict = () => new JournalDataError(409, "A newer revision exists. Your draft is still open. Review the saved version before editing it again.");
  if ((before?.revision ?? 0) !== revision) throw conflict();
  // Append under a single SQLite statement. An old tab can never update or delete the saved bytes.
  const added = await db.prepare(`INSERT INTO ${table} (user_id, entry_id, revision, schema_version, payload_json, saved_at)
    SELECT ?, ?, ?, ?, ?, ? WHERE COALESCE((SELECT MAX(revision) FROM ${table}
      WHERE user_id = ? AND entry_id = ?), 0) = ?
    ON CONFLICT(user_id, entry_id, revision) DO NOTHING RETURNING revision`)
    .bind(userId, id, revision + 1, BIOLOGY_PRACTICE_SCHEMA, payload, now, userId, id, revision)
    .first<{revision: number}>();
  if (!added) {
    const winner = await db.prepare(latest).bind(userId, id).first<Stored>();
    if (winner?.schema_version === BIOLOGY_PRACTICE_SCHEMA && winner.revision === revision + 1 && winner.payload_json === payload) {
      return { id, revision: winner.revision, record };
    }
    throw conflict();
  }
  return { id, revision: added.revision, record };
}
