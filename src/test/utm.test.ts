import { beforeEach, describe, expect, it } from "vitest";
import { withUtmParams } from "@/lib/utm";

const campaignValues = {
  utm_source: "FB",
  utm_campaign: "Camisa Premiada|campanha-123",
  utm_medium: "Conjunto Feed|conjunto-456",
  utm_content: "Criativo Camisa|anuncio-789",
  utm_term: "feed",
};

beforeEach(() => {
  window.history.replaceState({}, "", `/?${new URLSearchParams(campaignValues).toString()}&receipt=nao-copiar`);
});

describe("propagação de UTMs no funil", () => {
  it.each(["/", "/pix", "/upsell1", "/upsell2", "/upsell3", "/upsell4", "/upsell5", "/obrigado"])(
    "mantém os valores reais da campanha ao navegar para %s",
    (slug) => {
      const result = new URL(withUtmParams(slug), window.location.origin);
      expect(result.pathname).toBe(slug);
      expect(Object.fromEntries(result.searchParams.entries())).toEqual(campaignValues);
    },
  );

  it("preserva parâmetros próprios do destino sem copiar dados de pagamento", () => {
    const result = new URL(withUtmParams("/upsell2?oferta=camisa"), window.location.origin);
    expect(result.searchParams.get("oferta")).toBe("camisa");
    expect(result.searchParams.get("utm_source")).toBe("FB");
    expect(result.searchParams.has("receipt")).toBe(false);
  });
});
