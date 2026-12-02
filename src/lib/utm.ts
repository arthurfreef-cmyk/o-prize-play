const UTM_KEYS = ["utm_source", "utm_campaign", "utm_medium", "utm_content", "utm_term"] as const;

/** Carries the ad's resolved UTM values through internal funnel navigation. */
export function withUtmParams(destination: string): string {
  const target = new URL(destination, window.location.origin);
  const current = new URLSearchParams(window.location.search);

  for (const key of UTM_KEYS) {
    const value = current.get(key);
    if (value !== null) target.searchParams.set(key, value);
  }

  return `${target.pathname}${target.search}${target.hash}`;
}
