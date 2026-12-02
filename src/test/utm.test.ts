import { beforeEach, describe, expect, it } from "vitest";
import { getTrackingParameters, withUtmParams } from "@/lib/utm";

const campaignValues = {
  utm_source: "FB",
  utm_campaign: "Camisa Premiada|campanha-123",
  utm_medium: "Conjunto Feed|conjunto-456",
  utm_content: "Criativo Camisa|anuncio-789",
  utm_term: "feed",
};

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  document.cookie = "verdao_attribution=; Path=/; Max-Age=0";
  window.history.replaceState({}, "", `/?${new URLSearchParams(campaignValues).toString()}&receipt=nao-copiar`);
});

describe("captura e propagação de UTMs", () => {
  it("captura UTMs diretamente da URL e mantém os valores ao navegar", () => {
    const captured = getTrackingParameters();
    expect(captured).toMatchObject(campaignValues);

    const result = new URL(withUtmParams("/pix"), window.location.origin);
    expect(result.pathname).toBe("/pix");
    for (const [key, value] of Object.entries(campaignValues)) {
      expect(result.searchParams.get(key)).toBe(value);
    }
  });

  it("preserva UTMs depois que a URL de entrada muda", () => {
    getTrackingParameters();
    window.history.replaceState({}, "", "/checkout");
    expect(getTrackingParameters()).toMatchObject(campaignValues);
  });

  it("usa cookie/localStorage como fallback se a sessão não estiver disponível", () => {
    getTrackingParameters();
    window.history.replaceState({}, "", "/checkout");
    window.sessionStorage.clear();
    expect(getTrackingParameters()).toMatchObject(campaignValues);
  });

  it("não deixa uma atribuição antiga do armazenamento sobrescrever a captura mais recente", () => {
    getTrackingParameters();
    window.history.replaceState({}, "", "/?utm_source=TikTok&utm_campaign=campanha-nova");
    const latest = getTrackingParameters();
    window.history.replaceState({}, "", "/checkout");
    window.localStorage.setItem("verdao-attribution-v1", JSON.stringify({
      ...campaignValues,
      utm_source: "Facebook",
      utm_campaign: "campanha-antiga",
    }));
    expect(getTrackingParameters()).toMatchObject({
      utm_source: "TikTok",
      utm_campaign: "campanha-nova",
    });
    expect(latest.utm_source).toBe("TikTok");
  });

  it("preserva parâmetros próprios do destino sem copiar dados de pagamento", () => {
    const result = new URL(withUtmParams("/upsell2?oferta=camisa"), window.location.origin);
    expect(result.searchParams.get("oferta")).toBe("camisa");
    expect(result.searchParams.get("utm_source")).toBe("FB");
    expect(result.searchParams.has("receipt")).toBe(false);
  });
});
