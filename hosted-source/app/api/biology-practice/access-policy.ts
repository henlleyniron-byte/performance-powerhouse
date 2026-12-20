// Public source disables journal access. A deployment needs a trusted identity gateway
// and an owner allowlist configured privately on the server.
const OWNER_EMAIL_DIGEST: string = "";

export async function ownerKey(headers: Pick<Headers, "get">): Promise<string | null> {
  const id = headers.get("oai-authenticated-user-id")?.trim();
  const email = headers.get("oai-authenticated-user-email")?.trim().toLowerCase();
  if (!id || !email) return null;
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(email));
  const digest = Array.from(new Uint8Array(bytes), (value) => value.toString(16).padStart(2, "0")).join("");
  return digest === OWNER_EMAIL_DIGEST ? id : null;
}

export function privateRequest(request: Request): boolean {
  const url = new URL(request.url);
  if (url.searchParams.getAll("share").includes("1")) return false;
  if (request.headers.get("x-powerhouse-view") !== "biology-practice") return false;
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return false;
  const referrer = request.headers.get("referer");
  if (!referrer) return true;
  try {
    const from = new URL(referrer);
    return from.origin === url.origin && !from.searchParams.getAll("share").includes("1");
  } catch {
    return false;
  }
}

export function privateReply(body: unknown, status = 200) {
  return Response.json(body, {
    status,
    headers: {
      "Cache-Control": "private, no-store, max-age=0",
      "Referrer-Policy": "no-referrer",
      "X-Content-Type-Options": "nosniff",
      "X-Robots-Tag": "noindex, nofollow, noarchive",
      Vary: "Cookie, oai-authenticated-user-id, oai-authenticated-user-email",
    },
  });
}
