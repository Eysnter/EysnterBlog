import { isIP } from "node:net";

const MAX_BODY_BYTES = 2048;
const COLLECT_PATH = "/api/v1/visit-analytics/collect";
const LOOPBACK = new Set(["127.0.0.1", "::1"]);
const LOCAL_ORIGINS = new Set(["http://127.0.0.1:13471", "http://localhost:13471"]);
const RESPONSE_HEADERS = { "Cache-Control": "private, no-store, max-age=0", "X-Content-Type-Options": "nosniff" };
type Env = Readonly<Record<string, string | undefined>>;
const ip = (value: string) => {
 const normalized = value.startsWith("::ffff:") && isIP(value.slice(7)) === 4 ? value.slice(7) : value;
 return isIP(normalized) && !normalized.includes("%") ? normalized : "";
};
const response = (status: number) => new Response(null, { status, headers: RESPONSE_HEADERS });

/** Forwarded addresses are accepted only from an exact configured transport peer. */
export function analyticsIngress(request: Request, peer: string, env: Env): { origin: string; address: string } | null {
 const origin = request.headers.get("origin") || "";
 const host = request.headers.get("host") || "";
 const url = new URL(request.url);
 const address = ip(peer);
 if (!address || request.method !== "POST" || url.search || url.hash || ![COLLECT_PATH, COLLECT_PATH + "/"].includes(url.pathname) ||
     request.headers.get("sec-fetch-site") !== "same-origin" || ["authorization", "cookie", "forwarded", "x-forwarded-host"].some(name => request.headers.has(name))) return null;
 const configuredOrigin = env.BLOG_PUBLIC_ORIGIN;
 if (!configuredOrigin) {
  if (!LOOPBACK.has(address) || !LOCAL_ORIGINS.has(origin) ||
      !LOCAL_ORIGINS.has(url.origin) || host !== new URL(origin).host || request.headers.has("x-forwarded-for") || request.headers.has("x-forwarded-proto")) return null;
  return { origin, address };
 }
 let expected: URL;
 try { expected = new URL(configuredOrigin); } catch { return null; }
 const trusted = new Set([...LOOPBACK, ...(env.BLOG_ANALYTICS_PROXY_PEERS || "").split(",").map(v => ip(v.trim())).filter(Boolean)]);
 const forwardedAddress = ip(request.headers.get("x-forwarded-for") || "");
 if (expected.protocol !== "https:" || expected.origin !== configuredOrigin || expected.username || expected.password ||
     origin !== expected.origin || host !== expected.host || !trusted.has(address) ||
     request.headers.get("x-forwarded-proto") !== "https" || !forwardedAddress || LOOPBACK.has(forwardedAddress)) return null;
 return { origin, address: forwardedAddress };
}

const uuid=(value:unknown)=>typeof value==="string"&&/^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i.test(value);
const keysOnly=(packet:Record<string,unknown>,keys:string[])=>Object.keys(packet).every(key=>keys.includes(key));
export function validAnalyticsPacket(packet:unknown):boolean {
 if (!packet || typeof packet!=="object" || Array.isArray(packet)) return false;
 const body=packet as Record<string,unknown>;
 if (!uuid(body.id)) return false;
 if (body.kind==="event") return keysOnly(body,["id","kind","viewId","key"])&&uuid(body.viewId)&&typeof body.key==="string"&&/^[a-z][a-z0-9_-]{0,39}$/.test(body.key);
 if (body.kind==="vital") return keysOnly(body,["id","kind","viewId","key","value"])&&uuid(body.viewId)&&typeof body.key==="string"&&["LCP","CLS","INP","FCP","TTFB"].includes(body.key)&&typeof body.value==="number"&&Number.isFinite(body.value)&&body.value>=0&&body.value<=(body.key==="CLS"?10:body.key==="INP"?60000:120000);
 return keysOnly(body,["id","kind","path","referrer","seconds"])&&["view","engagement"].includes(String(body.kind))&&typeof body.path==="string"&&
  body.path.startsWith("/")&&body.path.length<=180&&!/[?#\\\x00-\x20]/.test(body.path)&&
  (body.referrer===undefined||(typeof body.referrer==="string"&&body.referrer.length<=253&&/^[a-z\d.-]+$/i.test(body.referrer)))&&
  (body.seconds===undefined||(typeof body.seconds==="number"&&Number.isFinite(body.seconds)&&body.seconds>=0&&body.seconds<=7200));
}
/** Limit streamed bodies before parsing, and forward no browser credentials or referrer URL. */
export async function forwardAnalytics(request: Request, peer: string, env: Env, send: typeof fetch = fetch): Promise<Response> {
 const ingress = analyticsIngress(request, peer, env);
 if (!ingress) return response(403);
 if (request.headers.get("dnt") === "1" || request.headers.get("sec-gpc") === "1") return response(204);
 if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get("content-type") || "")) return response(415);
 if (Number(request.headers.get("content-length") || 0) > MAX_BODY_BYTES) return response(413);
 const reader = request.body?.getReader();
 if (!reader) return response(400);
 const data = new Uint8Array(MAX_BODY_BYTES); let offset = 0;
 let body: Record<string, unknown>;
 try {
  while (true) {
   const { done, value } = await reader.read(); if (done) break;
   if (offset + value.length > MAX_BODY_BYTES) { void reader.cancel(); return response(413); }
   data.set(value, offset); offset += value.length;
  }
  body = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(data.subarray(0, offset)));
 } catch { return response(400); }
 if (!validAnalyticsPacket(body)) return response(400);
 const userAgent = (request.headers.get("user-agent") || "").slice(0, 512);
 try {
  const endpoint = new URL(COLLECT_PATH, env.BLOG_API_ORIGIN || "http://127.0.0.1:18001");
  const upstream = await send(endpoint.toString(), { method: "POST", redirect: "error", cache: "no-store", credentials: "omit",
   headers: { "Content-Type": "application/json", "Origin": ingress.origin, "Sec-Fetch-Site": "same-origin", "X-Forwarded-For": ingress.address, "User-Agent": userAgent },
   body: JSON.stringify(body), signal: AbortSignal.timeout(5000) });
  // Do not relay upstream headers or error details; no cookies, CORS or log content ever reach clients.
  if (upstream.body) void upstream.body.cancel();
  return response(upstream.ok ? 204 : [400,403,415,422,429].includes(upstream.status) ? upstream.status : 503);
 } catch { return response(503); }
}
