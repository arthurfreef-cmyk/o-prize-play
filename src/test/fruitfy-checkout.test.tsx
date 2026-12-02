import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { DeliveryScreen } from "@/components/funnel/DeliveryScreen";
import { ClaimScreen } from "@/components/funnel/ClaimScreen";
import { checkoutInputSchema, SHIPPING_AMOUNT } from "@/lib/payments";
import { buildShippingCharge } from "@/lib/fruitfy.server";

const api = vi.hoisted(() => ({ prepare: vi.fn(), create: vi.fn(), status: vi.fn(), track: vi.fn() }));
const nav = vi.hoisted(() => vi.fn());
vi.mock("@tanstack/react-router", () => ({ useNavigate: () => nav }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/fruitfy.functions", () => ({
  prepareFruitfyCheckout: api.prepare, createFruitfyPayment: api.create, getFruitfyPaymentStatus: api.status,
}));
vi.mock("@/lib/tracking", () => ({ trackFunnelEvent: api.track, createFunnelEventId: () => "0123456789abcdef01234567" }));
const prize = { id: 0, label: "Camisa I", name: "Camisa Palmeiras Puma I 26/27", emoji: "👕", isLoss: false };
const customer = { customerName: "Arthur Vitorino", email: "arthur@example.com", phone: "11999999999", cpf: "52998224725" };
const pix = { token: "test-receipt", pixCode: "test-pix-code", expiresAt: "2099-01-01T12:00:00.000Z", status: "pending" as const };
function showDelivery() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(<QueryClientProvider client={client}><DeliveryScreen prize={prize} customer={customer} /></QueryClientProvider>);
}
beforeEach(() => {
  vi.clearAllMocks();
  sessionStorage.clear();
  api.prepare.mockResolvedValue({ ok: true, data: "test-intent" });
  api.create.mockResolvedValue({ ok: true, data: pix });
  api.status.mockResolvedValue({ ok: true, data: "pending" });
  api.track.mockResolvedValue(true);
});
afterEach(cleanup);

describe("checkout Fruitfy", () => {
  it("cobra 3782 centavos no servidor, sem aceitar valor enviado pelo navegador", () => {
    const input = checkoutInputSchema.parse({ ...customer, prizeId: 0, size: "M", amount: 1 });
    const charge = buildShippingCharge(input);
    expect(SHIPPING_AMOUNT).toBe(3782);
    expect(charge.items[0]?.value).toBe(3782);
  });
  it("adiciona 1000 centavos quando o autógrafo do Sosa é selecionado", () => {
    const input = checkoutInputSchema.parse({ ...customer, prizeId: 0, size: "M", addSosaAutograph: true });
    const charge = buildShippingCharge(input);
    expect(charge.amount).toBe(4782);
    expect(charge.items[0]?.value).toBe(4782);
  });
  it("não cria pagamento nem marca checkout sem um tamanho selecionado", () => {
    showDelivery();
    fireEvent.click(screen.getByRole("button", { name: "PAGAR FRETE" }));
    expect(api.prepare).not.toHaveBeenCalled();
    expect(api.create).not.toHaveBeenCalled();
    expect(api.track).not.toHaveBeenCalled();
  });
  it("envia nome, prêmio e tamanho; somente consulta validada confirma pagamento", async () => {
    // Even a paid field in the creation response is not enough for client confirmation.
    api.create.mockResolvedValue({ ok: true, data: { ...pix, status: "paid" } });
    showDelivery();
    fireEvent.click(screen.getByRole("button", { name: /^M$/ }));
    fireEvent.click(screen.getByRole("button", { name: "PAGAR FRETE" }));
    await waitFor(() => expect(api.prepare).toHaveBeenCalledWith({ data: { ...customer, prizeId: 0, size: "M" } }));
    expect(api.create).toHaveBeenCalledWith({ data: { token: "test-intent" } });
    await waitFor(() => expect(api.track).toHaveBeenCalledWith("InitiateCheckout", expect.objectContaining({
      amountCents: 3782,
      contentName: prize.name,
      eventId: "0123456789abcdef01234567",
    })));
    // Once the provider returns the PIX, the funnel opens the dedicated payment slug.
    await waitFor(() => expect(nav).toHaveBeenCalledWith({ href: "/pix" }));
    expect(screen.queryByLabelText("Código PIX copia e cola")).toBeNull();
  });
  it("reutiliza o mesmo pedido após falha ao gerar o PIX sem repetir InitiateCheckout", async () => {
    api.create.mockResolvedValueOnce({ ok: false, error: "Falha temporária", status: 503 });
    showDelivery();
    fireEvent.click(screen.getByRole("button", { name: /^G$/ }));
    fireEvent.click(screen.getByRole("button", { name: "PAGAR FRETE" }));
    await screen.findByRole("alert");
    fireEvent.click(screen.getByRole("button", { name: "PAGAR FRETE" }));
    await waitFor(() => expect(nav).toHaveBeenCalledWith({ href: "/pix" }));
    expect(api.prepare).toHaveBeenCalledTimes(1);
    expect(api.create).toHaveBeenCalledTimes(2);
    expect(api.create.mock.calls[0]).toEqual(api.create.mock.calls[1]);
    expect(api.track.mock.calls.filter(([name]) => name === "InitiateCheckout")).toHaveLength(1);
  });
  it("marca Lead somente após validar e preservar os dados informados no resgate", async () => {
    const onDone = vi.fn();
    render(<ClaimScreen prize={prize} onDone={onDone} />);
    fireEvent.change(screen.getByLabelText("Nome completo"), { target: { value: "  Arthur Vitorino  " } });
    fireEvent.change(screen.getByLabelText("E-mail"), { target: { value: "arthur@example.com" } });
    fireEvent.change(screen.getByLabelText("Telefone com DDD"), { target: { value: "11999999999" } });
    fireEvent.change(screen.getByLabelText("CPF"), { target: { value: "52998224725" } });
    const button = screen.getByRole("button", { name: "Continuar com o resgate" });
    const form = button.closest("form");
    if (!form) throw new Error("Claim form missing");
    fireEvent.submit(form);
    expect(onDone).toHaveBeenCalledWith(customer);
    await waitFor(() => expect(api.track).toHaveBeenCalledWith("Lead", expect.objectContaining({
      contentName: prize.name,
      eventId: "0123456789abcdef01234567",
    })));
  });
});
