const UTM_KEYS = ["utm_source", "utm_campaign", "utm_medium", "utm_content", "utm_term", "src", "sck"] as const;
const STORAGE_KEY = "verdao-attribution-v1";
const MAX_VALUE_LENGTH = 500;

export type TrackingParameters = Record<(typeof UTM_KEYS)[number], string | null>;

function emptyTrackingParameters(): TrackingParameters {
  return Object.fromEntries(UTM_KEYS.map((key) => [key, null])) as TrackingParameters;
}

function readSavedTrackingParameters(): Partial<TrackingParameters> | null {
  // Storage is best-effort only: privacy settings or browser restrictions must
  // never prevent us from reading UTMs from the current URL.
  try {
    if (typeof window === "undefined") return null;
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    return parsed as Partial<TrackingParameters>;
  } catch {
    return null;
  }
}

function persistTrackingParameters(values: TrackingParameters): void {
  try {
    if (typeof window !== "undefined") {
      window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(values));
    }
  } catch {
    // Persistence is optional; the current checkout still receives URL UTMs.
  }
}

export function captureTrackingParameters(): TrackingParameters {
  const values = emptyTrackingParameters();

  // Restore previously captured attribution first, when available.
  const saved = readSavedTrackingParameters();
  if (saved) {
    for (const key of UTM_KEYS) {
      const value = saved[key];
      if (typeof value === "string" && value.trim()) {
        values[key] = value.trim().slice(0, MAX_VALUE_LENGTH);
      }
    }
  }

  // Current URL always wins over stored values. Keep this independent from
  // sessionStorage so a storage exception cannot discard campaign parameters.
  try {
    if (typeof window !== "undefined") {
      const query = new URLSearchParams(window.location.search);
      for (const key of UTM_KEYS) {
        const value = query.get(key);
        if (value !== null && value.trim()) {
          values[key] = value.trim().slice(0, MAX_VALUE_LENGTH);
        }
      }
    }
  } catch {
    // A malformed/unavailable URL must not interrupt checkout.
  }

  persistTrackingParameters(values);
  return values;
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
