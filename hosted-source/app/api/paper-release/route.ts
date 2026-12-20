import { official2026Blocked } from "../../biology-practice/model.mjs";

export const dynamic = "force-dynamic";

export function GET() {
  return Response.json({ released: !official2026Blocked(new Date()) }, {
    headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
  });
}
