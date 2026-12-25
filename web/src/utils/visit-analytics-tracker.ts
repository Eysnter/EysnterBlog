/**
 * Selected History API hook and keepalive/DNT approach adapted from Umami v3.5.1,
 * src/tracker/index.ts at 4ec811d74d063710dc8f1785b629e8f02fe2c92b.
 * MIT Copyright (c) 2022 Umami Software, Inc. <hello@umami.is>.
 * See docs/licenses/Umami-MIT.txt. No Umami identity, storage, remote script,
 * screen, language, title, full URL, events or error collection is reused.
 */
const PUBLIC_ROUTE = /^(?:\/$|\/[1-9]\d{0,5}\/$|\/posts\/article-[1-9]\d{0,9}\/$|\/(?:about|albums|anime|archive|categories|circle|compass|dashboard|devices|friends|games|moments|music|projects|series|skills|sponsors|tags|timeline)\/$)/;
const MAX_ENGAGEMENT_SECONDS = 1800;

export function analyticsPath(raw: string): string | null {
 const path = raw.split(/[?#]/, 1)[0];
 if (!path.startsWith("/") || path.includes("//") || path.includes("\\") || path.length > 160) return null;
 const normalized = path.endsWith("/") ? path : `${path}/`;
 return PUBLIC_ROUTE.test(normalized) ? normalized : null;
}

export function externalReferrer(value: string, ownHostname: string): string | undefined {
 try {
  const url = new URL(value);
  const host = url.hostname.toLowerCase();
  return ["https:", "http:"].includes(url.protocol) && host !== ownHostname.toLowerCase() &&
   !url.username && !url.password && host.length <= 253 && /^[a-z0-9.-]+$/.test(host) && host.includes(".")
   ? host : undefined;
 } catch {
  return undefined;
 }
}

export function privacyOptOut(dnt: unknown, gpc: unknown): boolean {
 return dnt === "1" || dnt === 1 || dnt === "yes" || gpc === true;
}

export function createVisitState(id: string, path: string) {
 let started: number | null = null;
 let elapsed = 0;
 let sent = 0;
 return {
  id, path,
  resume(now: number) { if (started === null) started = now; },
  pause(now: number) {
   if (started !== null) { elapsed += Math.max(0, now - started); started = null; }
  },
  flush(now: number, heartbeat = false) {
   const seconds = Math.min(MAX_ENGAGEMENT_SECONDS, Math.floor((elapsed + (started === null ? 0 : Math.max(0, now - started))) / 1000));
   if (seconds <= sent && !heartbeat) return null;
   sent = seconds;
   return seconds;
  },
 };
}

export function visitEventKeys(raw: unknown): string[] {
 if (!Array.isArray(raw)) return [];
 return [...new Set(raw.filter((key): key is string => typeof key === "string" && /^[a-z][a-z0-9_-]{0,39}$/.test(key)))].slice(0, 50);
}

const VITAL_LIMITS = { LCP: 120000, FCP: 120000, TTFB: 120000, INP: 60000, CLS: 10 } as const;
export function normalizeVital(key: string, value: unknown): number | null {
 if (!Object.hasOwn(VITAL_LIMITS, key) || typeof value !== "number" || !Number.isFinite(value) || value < 0 ||
     value > VITAL_LIMITS[key as keyof typeof VITAL_LIMITS]) return null;
 return Math.round(value * 1000000) / 1000000;
}

type Payload = { id: string; kind: "view" | "engagement"; path: string; referrer?: string; seconds?: number } |
 { id: string; kind: "event" | "vital"; viewId: string; key: string; value?: number };
type TrackerWindow = Window & { __eysnterVisitAnalytics?: boolean; doNotTrack?: string | number; navigator: Navigator & { globalPrivacyControl?: boolean; msDoNotTrack?: string | number } };
type TrackerDocument = Document & { prerendering?: boolean };

/**
 * A committed (visible) Swup page is the tracking boundary, not history mutation
 * or prefetch. History hooks only remember the URL signal; they never transmit.
 */
export function bindVisitAnalytics(window: TrackerWindow): void {
 const { document, history, navigator, location } = window;
 if (window.__eysnterVisitAnalytics || window.top !== window) return;
 window.__eysnterVisitAnalytics = true;
 const blocked = () => [navigator.doNotTrack, window.doNotTrack, navigator.msDoNotTrack]
  .some(value => privacyOptOut(value, navigator.globalPrivacyControl));
 const enabled = () => !blocked() &&
  !(document as TrackerDocument).prerendering &&
  !document.documentElement.hasAttribute("data-appearance-preview") &&
  !document.querySelector('meta[name="robots"][content*="noindex" i]') &&
  document.getElementById("swup-container")?.dataset.visitAnalytics === "true";
 const visible = () => document.visibilityState === "visible" && !(document as TrackerDocument).prerendering;
 let current: ReturnType<typeof createVisitState> | null = null;
 let pendingPath = analyticsPath(location.pathname);
 let committedPath = pendingPath;
 let firstView = true;
 let suspended = false;
 let hardNavigationEligible = true;
 let vitalStarted = false;
 const vitalSamples = new Map<string, { id: string; value: number }>();
 // Adapted from Umami's handlePathChanges() orig.apply/callback mechanism.
 const handlePush = () => { pendingPath = analyticsPath(location.pathname); };
 const hook = (_this: History, method: "pushState" | "replaceState", callback: typeof handlePush) => {
  const orig = _this[method];
  return (...args: Parameters<History["pushState"]>) => {
   const result = orig.apply(_this, args);
   callback();
   return result;
  };
 };
 history.pushState = hook(history, "pushState", handlePush);
 history.replaceState = hook(history, "replaceState", handlePush);
 window.addEventListener("popstate", handlePush);
 function send(payload: Payload) {
  if (blocked()) return;
  // No third-party destinations, credentials, referrer URL or cookies/storage.
  void window.fetch("/api/v1/visit-analytics/collect/", {
   method: "POST",
   headers: { "Content-Type": "application/json" },
   credentials: "omit",
   referrerPolicy: "no-referrer",
   keepalive: true,
   cache: "no-store",
   body: JSON.stringify(payload),
  }).catch(() => {});
 }
 function report(heartbeat = false) {
  if (!current) return;
  const seconds = current.flush(window.performance.now(), heartbeat);
  if (seconds !== null) send({ id: current.id, kind: "engagement", path: current.path, seconds });
 }
 function stop() {
  current?.pause(window.performance.now());
  report();
 }
 function startVitals(viewId: string) {
  if (vitalStarted || !hardNavigationEligible ||
      document.getElementById("swup-container")?.dataset.visitPerformance !== "true") return;
  vitalStarted = true;
  // Official Web Vitals standard module, local and Apache-2.0. Its callbacks
  // provide actual browser measurements; no DOM targets/attribution sent.
  void import("../vendor/web-vitals/web-vitals.mjs").then(({onCLS,onINP,onLCP,onFCP,onTTFB}) => {
   const valid = () => hardNavigationEligible && current?.id === viewId && enabled() &&
    document.getElementById("swup-container")?.dataset.visitPerformance === "true";
   if (!valid()) return;
   const callback = ({name,value}: {name:string;value:number}) => {
    if (!valid()) return;
    const numeric = normalizeVital(name,value);
    if (numeric === null) return;
    const previous = vitalSamples.get(name);
    if (previous?.value === numeric) return;
    const id = previous?.id || window.crypto.randomUUID();
    vitalSamples.set(name,{id,value:numeric});
    send({id,kind:"vital",viewId,key:name,value:numeric});
   };
   // Default reports final values rather than repeated intermediate updates.
   onCLS(callback); onINP(callback); onLCP(callback); onFCP(callback); onTTFB(callback);
  }).catch(() => {});
 }
 function activate() {
  if (!enabled() || !committedPath) {
   stop();
   current = null;
   return;
  }
  if (current && current.path !== committedPath) { stop(); current = null; }
  if (!visible() || suspended) return;
  if (current?.path === committedPath) {
   current.resume(window.performance.now());
   return;
  }
  if (typeof window.crypto?.randomUUID !== "function") return;
  const next = createVisitState(window.crypto.randomUUID(), committedPath);
  const referrer = firstView ? externalReferrer(document.referrer, location.hostname) : undefined;
  const initial = firstView;
  firstView = false;
  current = next;
  next.resume(window.performance.now());
  send({ id: next.id, kind: "view", path: next.path, ...(referrer ? { referrer } : {}) });
  if (initial) startVitals(next.id);
 }
 function commit() {
  // Only a completed navigation advances the committed path.
  pendingPath = analyticsPath(location.pathname);
  if (committedPath !== pendingPath) hardNavigationEligible = false;
  committedPath = pendingPath;
  activate();
 }
 // Commit only once the destination is displayed. Hash/query alone never
 // generates a second view even if Swup emits a redundant page:view event.
 document.addEventListener("swup:content:replace", () => { hardNavigationEligible = false; });
 document.addEventListener("swup:page:view", commit);
 document.addEventListener("click", (event) => {
  if (!event.isTrusted || !current || !enabled() || !visible() || suspended) return;
  const target = event.target;
  if (!(target instanceof Element)) return;
  const marked = target.closest("[data-visit-event]");
  const main = document.getElementById("swup-container");
  if (!marked || !main?.contains(marked) || marked.closest("form") || !marked.matches("button,a,[role=button]")) return;
  const key = marked.getAttribute("data-visit-event") || "";
  const allow = visitEventKeys((main.dataset.visitEventKeys || "").split(","));
  if (!allow.includes(key)) return;
  send({ id: window.crypto.randomUUID(), kind: "event", viewId: current.id, key });
 }, true);
 document.addEventListener("visibilitychange", () => {
  if (visible()) activate();
  else stop();
 });
 document.addEventListener("prerenderingchange", commit);
 window.addEventListener("pagehide", () => { suspended = true; stop(); });
 window.addEventListener("pageshow", (event) => { if (event.persisted) hardNavigationEligible = false; suspended = false; activate(); });
 window.setInterval(() => {
  if (!current) return;
  if (blocked()) { current = null; return; }
  if (visible() && !suspended) report(true);
 }, 15000);
 // Initial module loads after SSR HTML. Defer hidden/prerendered views until
 // actually visible. BFCache pageshow reuses the current per-view identity.
 if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", commit, { once: true });
 else commit();
}
