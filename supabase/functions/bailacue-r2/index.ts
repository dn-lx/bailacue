const jsonHeaders = { "Content-Type": "application/json", "Cache-Control": "no-store" };
const qualities = new Set(["360p", "720p", "1080p"]);
const corsHeaders = (origin: string) => ({
  "Access-Control-Allow-Origin": origin,
  "Access-Control-Allow-Methods": "GET, HEAD, POST, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Max-Age": "86400",
  "Vary": "Origin",
});
const allowedOrigin = (value: string) => {
  try {
    const url = new URL(value);
    return url.protocol === "https:" &&
      (url.hostname === "bailacue.netlify.app" ||
       url.hostname === "develop--bailacue.netlify.app" ||
       /^deploy-preview-\d+--bailacue\.netlify\.app$/.test(url.hostname)) ||
      (url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname) && url.port === "38221");
  } catch { return false; }
};
const encode = (value: string) => encodeURIComponent(value).replace(/[!'()*]/g, c =>
  "%" + c.charCodeAt(0).toString(16).toUpperCase());
const hex = (bytes: ArrayBuffer) => [...new Uint8Array(bytes)].map(b => b.toString(16).padStart(2, "0")).join("");
const encoder = new TextEncoder();
const digest = async (value: string) => hex(await crypto.subtle.digest("SHA-256", encoder.encode(value)));
async function hmac(key: Uint8Array, value: string) {
  const imported = await crypto.subtle.importKey("raw", key, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", imported, encoder.encode(value)));
}
async function presign(method: string, key: string, config: { account: string; bucket: string; accessKey: string; secretKey: string }, expires: number, contentType = "") {
  const host = `${config.account}.r2.cloudflarestorage.com`;
  const path = "/" + encode(config.bucket) + "/" + key.split("/").map(encode).join("/");
  const amzDate = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
  const scope = `${amzDate.slice(0, 8)}/auto/s3/aws4_request`;
  const query = [
    ["X-Amz-Algorithm", "AWS4-HMAC-SHA256"],
    ["X-Amz-Credential", `${config.accessKey}/${scope}`],
    ["X-Amz-Date", amzDate],
    ["X-Amz-Expires", String(expires)],
    ["X-Amz-SignedHeaders", contentType ? "content-type;host" : "host"],
  ].map(([n, v]) => [encode(n), encode(v)]).sort(([a, av], [b, bv]) =>
    a < b ? -1 : a > b ? 1 : av < bv ? -1 : av > bv ? 1 : 0)
    .map(([n, v]) => `${n}=${v}`).join("&");
  const signedHeaders = contentType ? "content-type;host" : "host";
  const headers = contentType ? `content-type:${contentType.trim()}\nhost:${host}\n` : `host:${host}\n`;
  const canonical = [method, path, query, headers, signedHeaders, "UNSIGNED-PAYLOAD"].join("\n");
  const stringToSign = ["AWS4-HMAC-SHA256", amzDate, scope, await digest(canonical)].join("\n");
  let signingKey = await hmac(encoder.encode("AWS4" + config.secretKey), amzDate.slice(0, 8));
  signingKey = await hmac(signingKey, "auto");
  signingKey = await hmac(signingKey, "s3");
  signingKey = await hmac(signingKey, "aws4_request");
  const signature = hex(await crypto.subtle.sign(
    "HMAC", await crypto.subtle.importKey("raw", signingKey, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]),
    encoder.encode(stringToSign),
  ));
  return `https://${host}${path}?${query}&X-Amz-Signature=${signature}`;
}
function r2Config() {
  const account = Deno.env.get("R2_ACCOUNT_ID") || "";
  const bucket = Deno.env.get("R2_BUCKET") || "";
  const accessKey = Deno.env.get("R2_ACCESS_KEY_ID") || "";
  const secretKey = Deno.env.get("R2_SECRET_ACCESS_KEY") || "";
  if (!/^[0-9a-f]{32}$/i.test(account) || !/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/.test(bucket) || !accessKey || !secretKey) return null;
  return { account, bucket, accessKey, secretKey };
}
const apiUrl = Deno.env.get("SUPABASE_URL") || "";
const publishableKeys = JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS") || "{}");
const anonKey = publishableKeys.default || Deno.env.get("SUPABASE_ANON_KEY") || "";
const noCache = { cache: "no-store" as RequestCache };
async function fetchRows(path: string, bearer = "") {
  const response = await fetch(apiUrl + path, { headers: {
    apikey: anonKey, ...(bearer ? { Authorization: bearer } : {}),
  }, ...noCache, signal: AbortSignal.timeout(6000) });
  if (!response.ok) throw new Error("Supabase lookup failed.");
  return await response.json();
}
async function isOwner(bearer: string) {
  if (!/^Bearer [A-Za-z0-9._~-]+$/.test(bearer)) return false;
  const response = await fetch(apiUrl + "/auth/v1/user", { headers: { apikey: anonKey, Authorization: bearer }, ...noCache });
  if (!response.ok) return false;
  const user = await response.json();
  if (!/^[0-9a-f-]{36}$/i.test(user?.id || "")) return false;
  const rows = await fetchRows("/rest/v1/bailacue_web_admins?select=user_id&user_id=eq." + encodeURIComponent(user.id), bearer);
  return Array.isArray(rows) && rows.some((row: { user_id: string }) => row.user_id === user.id);
}
async function readManifest() {
  const rows = await fetchRows("/rest/v1/bailacue_web_content?select=payload&key=eq." + encodeURIComponent("optimized:manifest"));
  return rows?.[0]?.payload || null;
}
async function knownSource(videoId: string) {
  const key = "drive:drive:" + videoId;
  const rows = await fetchRows("/rest/v1/bailacue_web_content?select=payload&key=eq." + encodeURIComponent(key));
  return rows?.[0]?.payload || null;
}
const response = (body: unknown, status: number, cors: Record<string, string>) =>
  new Response(JSON.stringify(body), { status, headers: { ...jsonHeaders, ...cors } });
Deno.serve(async request => {
  const origin = request.headers.get("Origin") || "";
  if (origin && !allowedOrigin(origin)) return new Response("Origin not allowed.", { status: 403 });
  const cors = origin ? corsHeaders(origin) : {};
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  const url = new URL(request.url);
  const action = url.pathname.endsWith("/upload") ? "upload" : url.pathname.endsWith("/media") ? "media" : "";
  if (!action) return response({ error: "Not found." }, 404, cors);
  const storage = r2Config();
  if (!storage) return response({ error: "R2 credentials are not configured." }, 503, cors);
  if (action === "media") {
    if (!["GET", "HEAD"].includes(request.method) || url.searchParams.size !== 1) return response({ error: "Not found." }, 404, cors);
    const key = url.searchParams.get("key") || "";
    if (!key || key.length > 1024) return response({ error: "Not found." }, 404, cors);
    try {
      const manifest = await readManifest();
      const entry = manifest?.entries?.find((item: any) => item?.renditions?.some((copy: any) => copy?.r2Key === key));
      if (!entry || !/^drive:[A-Za-z0-9_-]{10,100}$/.test(entry.sourceId || "")) return response({ error: "Not found." }, 404, cors);
      const location = await presign(request.method, key, storage, 60);
      return new Response(null, { status: 307, headers: { Location: location, "Cache-Control": "private, no-store", ...cors } });
    } catch { return response({ error: "Could not prepare R2 playback." }, 503, cors); }
  }
  if (request.method !== "POST" || request.headers.get("Content-Type")?.split(";")[0] !== "application/json") return response({ error: "Method not allowed." }, 405, cors);
  if (origin && new URL(origin).origin !== new URL(request.url).origin && !allowedOrigin(origin)) return response({ error: "Origin not allowed." }, 403, cors);
  const bearer = request.headers.get("Authorization") || "";
  try { if (!await isOwner(bearer)) return response({ error: "An authorized BailaCue administrator is required." }, 403, cors); }
  catch { return response({ error: "Administrator verification is unavailable." }, 503, cors); }
  const bodyText = await request.text();
  if (bodyText.length > 4096) return response({ error: "Request is too large." }, 413, cors);
  let body: any;
  try { body = JSON.parse(bodyText); } catch { return response({ error: "Invalid request." }, 400, cors); }
  const videoId = body?.videoId;
  if (!/^drive:[A-Za-z0-9_-]{10,100}$/.test(videoId || "") || !qualities.has(body?.quality) ||
      !Number.isSafeInteger(body?.size) || body.size < 1024 || body.size > 2 * 1024 * 1024 * 1024 ||
      typeof body?.filename !== "string" || !/^[A-Za-z0-9_.()-]{1,190}\.mp4$/i.test(body.filename)) {
    return response({ error: "Invalid video, quality, size, or MP4 filename." }, 400, cors);
  }
  try {
    const source = await knownSource(videoId.slice(6));
    if (!source || source.provider !== "drive" || source.id !== videoId || source.providerId !== videoId.slice(6) ||
        !["Salsa", "Bachata"].includes(source.dance)) return response({ error: "Select a published BailaCue original." }, 404, cors);
    const key = `v1/${source.dance.toLowerCase()}/${source.providerId}/${body.quality}/${body.filename}`;
    const uploadUrl = await presign("PUT", key, storage, 300, "video/mp4");
    const headUrl = await presign("HEAD", key, storage, 300);
    return response({ key, uploadUrl, headUrl }, 201, cors);
  } catch { return response({ error: "Could not confirm the original video or prepare its R2 upload." }, 503, cors); }
});
