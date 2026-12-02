import { canTrack } from "@/lib/consent";

export const META_PIXEL_ID = "1120115957504526";
export const UTMIFY_PIXEL_ID = "6b09f45990c4a123be8c8064";

export type MetaEventName = "Lead" | "InitiateCheckout" | "AddPaymentInfo" | "Purchase";

type Fbq = ((...args: unknown[]) => void) & {
  callMethod?: (...args: unknown[]) => void;
  queue?: unknown[];
  push?: Fbq;
  loaded?: boolean;
  version?: string;
};

type TrackingWindow = Window & {
  fbq?: Fbq;
  _fbq?: Fbq;
  pixelId?: string;
};

export interface MetaEventOptions {
  eventId: string;
  amountCents?: number;
  contentName?: string;
}

let metaInitialized = false;
let utmifyRequested = false;
let utmifyUtmsRequested = false;

function trackingWindow(): TrackingWindow {
  return window as TrackingWindow;
}

function installMetaPixel(): Fbq {
  const target = trackingWindow();
  let fbq = target.fbq;

  if (!fbq) {
    const queued: Fbq = (...args: unknown[]) => {
      if (queued.callMethod) queued.callMethod.apply(queued, args);
      else queued.queue?.push(args);
    };
    queued.queue = [];
    queued.push = queued;
    queued.loaded = true;
    queued.version = "2.0";
    target.fbq = queued;
    target._fbq = queued;
    fbq = queued;
  }

  if (!document.querySelector('script[src="https://connect.facebook.net/en_US/fbevents.js"]')) {
    const script = document.createElement("script");
    script.async = true;
    script.src = "https://connect.facebook.net/en_US/fbevents.js";
    document.head.appendChild(script);
  }

  if (!metaInitialized) {
    fbq("init", META_PIXEL_ID, {}, { agent: "lovable" });
    metaInitialized = true;
  }

  return fbq;
}

function loadUtmifyPixel(): void {
  const target = trackingWindow();
  target.pixelId = UTMIFY_PIXEL_ID;
  if (utmifyRequested || document.querySelector('script[src="https://cdn.utmify.com.br/scripts/pixel/pixel.js"]')) return;

  utmifyRequested = true;
  const script = document.createElement("script");
  script.async = true;
  script.defer = true;
  script.src = "https://cdn.utmify.com.br/scripts/pixel/pixel.js";
  script.dataset["utmify"] = "true";
  script.addEventListener("error", () => { utmifyRequested = false; }, { once: true });
  document.head.appendChild(script);
}

/** Loads the UTM parameters helper supplied by UTMify without its obfuscated bootstrap. */
function loadUtmifyUtms(): void {
  const src = "https://cdn.utmify.com.br/scripts/utms/latest.js";
  if (utmifyUtmsRequested || document.querySelector(`script[src="${src}"]`)) return;

  utmifyUtmsRequested = true;
  const script = document.createElement("script");
  script.async = true;
  script.defer = true;
  script.src = src;
  // UTMify recommends these flags for sales platforms outside its native checkout integrations.
  // Fruitfy orders are sent separately through the server API, so the helper should preserve
  // the incoming URL parameters without rewriting xcod/sck or subids.
  script.setAttribute("data-utmify-prevent-xcod-sck", "");
  script.setAttribute("data-utmify-prevent-subids", "");
  script.addEventListener("error", () => { utmifyUtmsRequested = false; }, { once: true });
  document.head.appendChild(script);
}

/**
 * UTMify owns PageView/ViewContent and forwards them to the linked Meta pixel.
 * Initializing Meta here without another PageView prevents duplicate page events.
 */
export async function initializeTracking(): Promise<boolean> {
  try {
    if (!(await canTrack("advertising"))) return false;
    installMetaPixel();
    loadUtmifyPixel();
    loadUtmifyUtms();
    return true;
  } catch {
    return false;
  }
}

/** Sends only non-PII event parameters; the stable event ID suppresses repeated reports. */
export async function trackMetaEvent(name: MetaEventName, options: MetaEventOptions): Promise<boolean> {
  try {
    if (!(await canTrack("advertising"))) return false;
    const fbq = installMetaPixel();
    const parameters: Record<string, string | number> = { content_type: "product" };
    if (options.contentName) parameters["content_name"] = options.contentName;
    if (options.amountCents !== undefined) {
      parameters["value"] = options.amountCents / 100;
      parameters["currency"] = "BRL";
    }
    fbq("track", name, parameters, { eventID: options.eventId });
    return true;
  } catch {
    return false;
  }
}

type UtmifyEventName = Extract<MetaEventName, "Lead" | "InitiateCheckout">;

type StoredUtmifyLead = {
  _id?: unknown;
  pixelId?: unknown;
  metaPixelIds?: unknown;
  leadTextMatch?: unknown;
};

function storedUtmifyLead(): StoredUtmifyLead | null {
  try {
    const stored = JSON.parse(localStorage.getItem("lead") ?? "null") as StoredUtmifyLead | null;
    return stored?.pixelId === UTMIFY_PIXEL_ID ? stored : null;
  } catch {
    return null;
  }
}

function readUtmifyLead(): { pixelId: string; userAgent: string; parameters: string; _id?: string; metaPixelIds?: string[] } {
  const lead: { pixelId: string; userAgent: string; parameters: string; _id?: string; metaPixelIds?: string[] } = {
    pixelId: UTMIFY_PIXEL_ID,
    userAgent: navigator.userAgent,
    parameters: window.location.search,
  };
  const stored = storedUtmifyLead();
  if (!stored) return lead;
  if (typeof stored._id === "string" && stored._id) lead._id = stored._id;
  if (Array.isArray(stored.metaPixelIds)) {
    lead.metaPixelIds = stored.metaPixelIds.filter((id): id is string => typeof id === "string");
  }
  return lead;
}

export function createFunnelEventId(): string {
  return crypto.randomUUID().replaceAll("-", "").slice(0, 24);
}

/** Uses UTMify's public pixel endpoint, with no customer identity in the manual payload. */
export async function trackUtmifyEvent(name: UtmifyEventName, eventId: string): Promise<boolean> {
  try {
    // UTMify rejects Lead unless its corresponding rule is enabled in the account.
    if (name === "Lead" && typeof storedUtmifyLead()?.leadTextMatch !== "string") return false;
    if (!(await canTrack("advertising"))) return false;
    const response = await fetch("https://tracking.utmify.com.br/tracking/v1/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        type: name,
        lead: readUtmifyLead(),
        event: { sourceUrl: window.location.href, pageTitle: document.title },
        tikTokPageInfo: null,
        eventId,
      }),
      keepalive: true,
    });
    return response.ok;
  } catch {
    return false;
  }
}

/** One funnel action reaches Meta and UTMify with the same event ID for deduplication. */
export async function trackFunnelEvent(name: UtmifyEventName, options: MetaEventOptions): Promise<boolean> {
  const [metaSent, utmifySent] = await Promise.all([
    trackMetaEvent(name, options),
    trackUtmifyEvent(name, options.eventId),
  ]);
  return metaSent || utmifySent;
}

/** Derives a stable, non-reversible event ID without exposing the signed payment receipt. */
export async function paymentEventId(kind: "add-payment-info" | "purchase", receiptToken: string): Promise<string> {
  const bytes = new TextEncoder().encode(`${kind}:${receiptToken}`);
  const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes);
  const hex = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
  return `${kind}:${hex}`;
}
