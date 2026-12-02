import { beforeEach, describe, expect, it, vi } from "vitest";

const consent = vi.hoisted(() => ({ canTrack: vi.fn() }));
vi.mock("@/lib/consent", () => ({ canTrack: consent.canTrack }));

type FbqWindow = Window & {
  fbq?: { queue?: unknown[][] };
  _fbq?: unknown;
  pixelId?: string;
};

function clearBrowserTracking(): void {
  const target = window as FbqWindow;
  delete target.fbq;
  delete target._fbq;
  delete target.pixelId;
  document.querySelectorAll('script[src*="fbevents.js"], script[src*="utmify.com.br"]').forEach((script) => script.remove());
}

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  clearBrowserTracking();
});

describe("rastreamento Meta e UTMify", () => {
  it("não carrega pixels nem envia eventos quando a publicidade não é permitida", async () => {
    consent.canTrack.mockResolvedValue(false);
    const tracking = await import("@/lib/tracking");

    expect(await tracking.initializeTracking()).toBe(false);
    expect(await tracking.trackMetaEvent("Purchase", { eventId: "purchase:test", amountCents: 6700 })).toBe(false);
    expect((window as FbqWindow).fbq).toBeUndefined();
    expect(document.querySelector('script[src*="fbevents.js"]')).toBeNull();
    expect(document.querySelector('script[src*="utmify.com.br"]')).toBeNull();
    expect(document.querySelector('script[src="https://cdn.utmify.com.br/scripts/utms/latest.js"]')).toBeNull();
  });

  it("inicializa Meta com agente e deixa PageView sob responsabilidade da UTMify", async () => {
    consent.canTrack.mockResolvedValue(true);
    const tracking = await import("@/lib/tracking");

    expect(await tracking.initializeTracking()).toBe(true);
    expect(await tracking.initializeTracking()).toBe(true);
    const queue = (window as FbqWindow).fbq?.queue;
    expect(queue?.[0]).toEqual(["init", "1120115957504526", {}, { agent: "lovable" }]);
    expect(queue?.some((args) => args[0] === "track" && args[1] === "PageView")).toBe(false);
    expect(document.querySelectorAll('script[src*="fbevents.js"]')).toHaveLength(1);
    expect(document.querySelectorAll('script[src="https://cdn.utmify.com.br/scripts/pixel/pixel.js"]')).toHaveLength(1);
    const utmsScript = document.querySelector('script[src="https://cdn.utmify.com.br/scripts/utms/latest.js"]');
    expect(utmsScript).not.toBeNull();
    expect((utmsScript as HTMLScriptElement).async).toBe(true);
    expect((utmsScript as HTMLScriptElement).defer).toBe(true);
    expect(utmsScript).toHaveAttribute("data-utmify-prevent-xcod-sck", "");
    expect(utmsScript).toHaveAttribute("data-utmify-prevent-subids", "");
  });

  it("envia Purchase com valor real em reais, moeda e ID de evento estável", async () => {
    consent.canTrack.mockResolvedValue(true);
    const tracking = await import("@/lib/tracking");

    await tracking.trackMetaEvent("Purchase", { eventId: "purchase:order-123", amountCents: 6700, contentName: "4 ingressos virtuais" });
    const queue = (window as FbqWindow).fbq?.queue;
    expect(queue?.[1]).toEqual([
      "track",
      "Purchase",
      { content_type: "product", content_name: "4 ingressos virtuais", value: 67, currency: "BRL" },
      { eventID: "purchase:order-123" },
    ]);
  });

  it("envia Lead à UTMify com o mesmo ID da Meta e sem dados pessoais quando a regra está ativa", async () => {
    consent.canTrack.mockResolvedValue(true);
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", fetchMock);
    localStorage.setItem("lead", JSON.stringify({
      _id: "visitor-123",
      pixelId: "6b09f45990c4a123be8c8064",
      metaPixelIds: ["1120115957504526"],
      leadTextMatch: "Continuar com o resgate",
      email: "nao-enviar@example.com",
      phone: "11999999999",
      cpf: "52998224725",
    }));

    try {
      const tracking = await import("@/lib/tracking");
      const eventId = "0123456789abcdef01234567";
      expect(await tracking.trackFunnelEvent("Lead", { eventId, contentName: "Camisa Palmeiras" })).toBe(true);

      const call = fetchMock.mock.calls[0];
      if (!call) throw new Error("UTMify request missing");
      expect(call[0]).toBe("https://tracking.utmify.com.br/tracking/v1/events");
      const body = JSON.parse(String(call[1]?.body));
      expect(body.type).toBe("Lead");
      expect(body.eventId).toBe(eventId);
      expect(body.lead).toEqual(expect.objectContaining({
        pixelId: "6b09f45990c4a123be8c8064",
        _id: "visitor-123",
        metaPixelIds: ["1120115957504526"],
        userAgent: expect.any(String),
        parameters: "",
      }));
      expect(JSON.stringify(body)).not.toContain("nao-enviar@example.com");
      expect(JSON.stringify(body)).not.toContain("52998224725");
      const queue = (window as FbqWindow).fbq?.queue;
      expect(queue?.[1]?.[3]).toEqual({ eventID: eventId });
    } finally {
      localStorage.removeItem("lead");
      vi.unstubAllGlobals();
    }
  });

  it("não faz uma chamada Lead recusada quando a regra da UTMify está ausente", async () => {
    consent.canTrack.mockResolvedValue(true);
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", fetchMock);

    try {
      const tracking = await import("@/lib/tracking");
      expect(await tracking.trackFunnelEvent("Lead", { eventId: "0123456789abcdef01234567" })).toBe(true);
      expect(fetchMock).not.toHaveBeenCalled();
      const queue = (window as FbqWindow).fbq?.queue;
      expect(queue?.some((args) => args[0] === "track" && args[1] === "Lead")).toBe(true);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("deriva o mesmo ID sem expor o comprovante assinado", async () => {
    const tracking = await import("@/lib/tracking");
    const first = await tracking.paymentEventId("purchase", "signed-private-receipt");
    const second = await tracking.paymentEventId("purchase", "signed-private-receipt");

    expect(first).toBe(second);
    expect(first).toMatch(/^purchase:[a-f0-9]{64}$/);
    expect(first).not.toContain("signed-private-receipt");
  });
});
