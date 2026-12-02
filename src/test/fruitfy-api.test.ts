import { afterEach, describe, expect, it, vi } from "vitest";
import { buildCharge, createPixCharge, getOrderStatus } from "@/lib/fruitfy.server";

afterEach(() => vi.unstubAllGlobals());

describe("Fruitfy API endpoints", () => {
  const credentials = { token: "test-token", storeId: "test-store" };
  const customer = { customerName: "Teste", email: "teste@example.com", phone: "11999999999", cpf: "52998224725" };

  it("creates PIX using the required /api/pix/charge endpoint", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      success: true, data: { order_id: "test-order", amount: 1756, pix: { code: "000201-test", expires_at: "2026-12-03T18:00:00Z" } },
    })));
    vi.stubGlobal("fetch", fetchMock);
    await createPixCharge(credentials, buildCharge(customer, 1756));
    expect(fetchMock.mock.calls[0]?.[0]).toBe("https://api.fruitfy.io/api/pix/charge");
  });

  it("checks the signed order using the required /api/order endpoint", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      success: true, data: { id: "test-order", status: "waiting_payment", amount: 1756 },
    })));
    vi.stubGlobal("fetch", fetchMock);
    expect(await getOrderStatus(credentials, "test-order", 1756)).toBe("pending");
    expect(fetchMock.mock.calls[0]?.[0]).toBe("https://api.fruitfy.io/api/order/test-order");
  });
});