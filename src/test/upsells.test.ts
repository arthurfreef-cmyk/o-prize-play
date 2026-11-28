import { describe, expect, it } from "vitest";
import { buildUpsellCharge } from "@/lib/velani.server";
import { upsellPrices } from "@/lib/upsells";

describe("upsells", () => {
  it("cobra os valores definidos para cada oferta", () => {
    expect(upsellPrices.upsell1?.amount).toBe(1756);
    expect(upsellPrices.upsell2?.amount).toBe(2534);
    expect(upsellPrices.upsell3?.amount).toBe(12700);
    expect(upsellPrices.upsell4?.amount).toBe(2534);
    expect(upsellPrices.upsell5?.amount).toBe(6700);
  });
  it("a cobrança usa o valor do servidor", () => {
    const charge = buildUpsellCharge({ customerName: "Ana Silva" }, { amount: 1756, item: "Diferença de frete" }, "k");
    expect(charge.amount).toBe(1756);
    expect(charge.items[0]?.unitPrice).toBe(1756);
  });
});
