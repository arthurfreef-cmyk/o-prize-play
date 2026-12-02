import { describe, expect, it } from "vitest";
import { buildCharge } from "@/lib/fruitfy.server";
import { readCheckoutCustomer } from "@/hooks/use-upsell-checkout";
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
    const charge = buildCharge({ customerName: "Ana Silva", email: "ana@example.com", phone: "11999999999", cpf: "52998224725" }, 1756);
    expect(charge.items[0]?.value).toBe(1756);
    expect(charge.items[0]?.id).toBe("a35baed0-b522-4d20-866b-802a0f0868af");
  });
  it("reutiliza todos os dados do cliente e rejeita cadastros incompletos", () => {
    const customer = { customerName: "Ana Silva", email: "ana@example.com", phone: "11999999999", cpf: "52998224725" };
    sessionStorage.setItem("verdão-fruitfy-v2-checkout", JSON.stringify({ input: customer }));
    expect(readCheckoutCustomer()).toEqual(customer);
    sessionStorage.setItem("verdão-fruitfy-v2-checkout", JSON.stringify({ input: { customerName: "Ana Silva" } }));
    expect(readCheckoutCustomer()).toBeNull();
    sessionStorage.clear();
  });
});
