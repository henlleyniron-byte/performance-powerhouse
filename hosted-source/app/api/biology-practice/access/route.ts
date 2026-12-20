import { ownerKey, privateReply, privateRequest } from "../access-policy";

export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  const allowed = privateRequest(request) && Boolean(await ownerKey(request.headers));
  // This discovery endpoint never opens the database.
  return privateReply({ allowed }, allowed ? 200 : 403);
}
