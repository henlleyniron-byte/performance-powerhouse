import { env } from "cloudflare:workers";
import { validateRecord } from "../../biology-practice/model.mjs";
import { readBoundedJson, validateJsonWrite } from "../request-security";
import { ownerKey, privateReply, privateRequest } from "./access-policy";
import { JournalDataError, readJournal, writeJournal } from "./store";

export const dynamic = "force-dynamic";
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

async function access(request: Request) {
  return privateRequest(request) ? ownerKey(request.headers) : null;
}
function failure(error: unknown) {
  return error instanceof JournalDataError
    ? privateReply({ error: error.message }, error.status)
    : privateReply({ error: "Private storage is temporarily unavailable. Keep your draft open and retry." }, 503);
}
export async function GET(request: Request) {
  const userId = await access(request);
  if (!userId) return privateReply({ error: "Private view unavailable." }, 403);
  const now = new Date().toISOString();
  try {
    return privateReply({ ...await readJournal(env.DB, userId, now), now });
  } catch (error) { return failure(error); }
}

export async function POST(request: Request) {
  const userId = await access(request);
  if (!userId) return privateReply({ error: "Private view unavailable." }, 403);
  const status = validateJsonWrite(request);
  if (status) return privateReply({ error: "Use the private Powerhouse form." }, status);
  const body = await readBoundedJson(request, 512 * 1024);
  if (body.status !== 200) return privateReply({ error: body.status === 413 ? "This record is too large to save." : "Unreadable request." }, body.status);
  const item = body.value as { id?: unknown; revision?: unknown; record?: unknown } | null;
  if (!item || typeof item !== "object" || Array.isArray(item) || Object.keys(item).some(key => !["id", "revision", "record"].includes(key))
    || typeof item.id !== "string" || !uuid.test(item.id) || typeof item.revision !== "number" || !Number.isSafeInteger(item.revision)
    || item.revision < 0 || item.revision >= Number.MAX_SAFE_INTEGER) {
    return privateReply({ error: "The record identifier or version is invalid." }, 400);
  }
  const now = new Date().toISOString();
  const validation = validateRecord(item.record, now);
  if (!validation.valid) return privateReply({ error: "Review the marked fields.", errors: validation.errors }, 422);
  try {
    const saved = await writeJournal(env.DB, userId, item.id, item.revision, item.record as Record<string, unknown>, now);
    return privateReply({ ...saved, now });
  } catch (error) { return failure(error); }
}
