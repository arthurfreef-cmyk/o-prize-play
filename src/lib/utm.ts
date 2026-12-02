const UTM_KEYS = ["utm_source", "utm_campaign", "utm_medium", "utm_content", "utm_term", "src", "sck"] as const;
const STORAGE_KEY = "verdao-attribution-v1";
const COOKIE_KEY = "verdao_attribution";
const MAX_VALUE_LENGTH = 500;
const COOKIE_MAX_AGE = 60 * 60 * 24 * 30;

export type TrackingParameters = Record<(typeof UTM_KEYS)[number], string | null>;

let memoryAttribution: TrackingParameters | null = null;

function emptyTrackingParameters(): TrackingParameters {
  return Object.fromEntries(UTM_KEYS.map((key) => [key, null])) as TrackingParameters;
}

function sanitize(value: unknown): string | null {
  return typeof value === "string" && value.trim()
    ? value.trim().slice(0, MAX_VALUE_LENGTH)
    : null;
}

function parseAttribution(raw: string | null): Partial<TrackingParameters> | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    return parsed as Partial<TrackingParameters>;
  } catch {
    return null;
  }
}

function readCookie(): Partial<TrackingParameters> | null {
  try {
    if (typeof document === "undefined") return null;
    const prefix = `${COOKIE_KEY}=`;
    const item = document.cookie.split(";").map((part) => part.trim()).find((part) => part.startsWith(prefix));
    return item ? parseAttribution(decodeURIComponent(item.slice(prefix.length))) : null;
  } catch {
    return null;
  }
}

function writeCookie(values: TrackingParameters): void {
  try {
    if (typeof document === "undefined") return;
    const secure = window.location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `${COOKIE_KEY}=${encodeURIComponent(JSON.stringify(values))}; Path=/; Max-Age=${COOKIE_MAX_AGE}; SameSite=Lax${secure}`;
  } catch {
    // Cookie persistence is best-effort.
  }
}

function readStoredAttribution(): Partial<TrackingParameters> | null {
  if (typeof window === "undefined") return null;
  // Merge both stores so a partial or stale localStorage value cannot hide
  // parameters that are still available in sessionStorage.
  let session: Partial<TrackingParameters> | null = null;
  let local: Partial<TrackingParameters> | null = null;
  try { session = parseAttribution(window.sessionStorage.getItem(STORAGE_KEY)); } catch { /* best-effort */ }
  try { local = parseAttribution(window.localStorage.getItem(STORAGE_KEY)); } catch { /* best-effort */ }
  return { ...(session ?? {}), ...(local ?? {}) };
}

function persist(values: TrackingParameters): void {
  const serialized = JSON.stringify(values);
  try { window.localStorage.setItem(STORAGE_KEY, serialized); } catch { /* best-effort */ }
  try { window.sessionStorage.setItem(STORAGE_KEY, serialized); } catch { /* best-effort */ }
  writeCookie(values);
}

export function captureTrackingParameters(): TrackingParameters {
  const values = emptyTrackingParameters();

  // Apply older persistent fallbacks first. The in-memory value is the
  // freshest captured attribution, and the current URL has final priority.
  const sources = [readStoredAttribution(), readCookie(), memoryAttribution];
  for (const source of sources) {
    if (!source) continue;
    for (const key of UTM_KEYS) {
      const value = sanitize(source[key]);
      if (value) values[key] = value;
    }
  }

  try {
    if (typeof window !== "undefined") {
      const query = new URLSearchParams(window.location.search);
      for (const key of UTM_KEYS) {
        const value = sanitize(query.get(key));
        if (value) values[key] = value;
      }
    }
  } catch {
    // A URL parsing issue must never interrupt checkout.
  }

  memoryAttribution = values;
  if (typeof window !== "undefined") persist(values);
  return { ...values };
}

export function getTrackingParameters(): TrackingParameters {
  return captureTrackingParameters();
}

export function withUtmParams(destination: string): string {
  const target = new URL(destination, window.location.origin);
  const values = getTrackingParameters();
  for (const key of UTM_KEYS) {
    const value = values[key];
    if (value) target.searchParams.set(key, value);
  }
  return `${target.pathname}${target.search}${target.hash}`;
}
