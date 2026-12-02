const UTM_KEYS = ["utm_source", "utm_campaign", "utm_medium", "utm_content", "utm_term", "src", "sck"] as const;
const STORAGE_KEY = "verdao-attribution-v1";

export type TrackingParameters = Record<(typeof UTM_KEYS)[number], string | null>;

function emptyTrackingParameters(): TrackingParameters {
  return Object.fromEntries(UTM_KEYS.map((key) => [key, null])) as TrackingParameters;
}

export function captureTrackingParameters(): TrackingParameters {
  const values = emptyTrackingParameters();
  try {
    const saved = JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? "null") as Partial<TrackingParameters> | null;
    for (const key of UTM_KEYS) {
      const value = saved?.[key];
      if (typeof value === "string" && value) values[key] = value;
    }
    const query = new URLSearchParams(window.location.search);
    let changed = false;
    for (const key of UTM_KEYS) {
      const value = query.get(key);
      if (value !== null && value.trim()) {
        values[key] = value.trim().slice(0, 500);
        changed = true;
      }
    }
    if (changed || !saved) sessionStorage.setItem(STORAGE_KEY, JSON.stringify(values));
  } catch {
    // Attribution must never interrupt checkout.
  }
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
