import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, waitFor } from "@testing-library/react";
import { PixPaymentPanel, type PixPaymentPanelProps } from "@/components/funnel/PixPaymentPanel";

const tracking = vi.hoisted(() => ({ track: vi.fn(), eventId: vi.fn() }));
vi.mock("@/lib/tracking", () => ({
  trackMetaEvent: tracking.track,
  paymentEventId: tracking.eventId,
}));

const payment = { token: "signed-receipt", pixCode: "pix-code", expiresAt: "2099-01-01T12:00:00.000Z", status: "pending" as const };

function props(status: PixPaymentPanelProps["status"]): PixPaymentPanelProps {
  return {
    payment,
    status,
    amountCents: 6700,
    amountLabel: "R$ 67,00",
    subject: "de 4 ingressos virtuais",
    isChecking: false,
    statusError: undefined,
    onCheck: vi.fn(),
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  tracking.track.mockResolvedValue(true);
  tracking.eventId.mockImplementation(async (kind: string) => `test:${kind}:stable`);
});
afterEach(cleanup);

describe("eventos do pagamento", () => {
  it("envia AddPaymentInfo uma única vez durante os estados pendentes", async () => {
    const view = render(<PixPaymentPanel {...props("pending")} />);
    await waitFor(() => expect(tracking.track).toHaveBeenCalledWith("AddPaymentInfo", {
      eventId: "test:add-payment-info:stable",
      amountCents: 6700,
      contentName: "de 4 ingressos virtuais",
    }));

    view.rerender(<PixPaymentPanel {...props("processing")} />);
    await waitFor(() => expect(tracking.track).toHaveBeenCalledTimes(1));
  });

  it("envia Purchase somente quando a consulta confirmada está paga, sem repetir ao renderizar", async () => {
    const view = render(<PixPaymentPanel {...props("pending")} />);
    await waitFor(() => expect(tracking.track).toHaveBeenCalledTimes(1));
    expect(tracking.track).not.toHaveBeenCalledWith("Purchase", expect.anything());

    view.rerender(<PixPaymentPanel {...props("paid")} />);
    await waitFor(() => expect(tracking.track).toHaveBeenCalledWith("Purchase", {
      eventId: "test:purchase:stable",
      amountCents: 6700,
      contentName: "de 4 ingressos virtuais",
    }));

    view.rerender(<PixPaymentPanel {...props("paid")} />);
    expect(tracking.track.mock.calls.filter(([name]) => name === "Purchase")).toHaveLength(1);
  });

  it("não envia eventos de compra para estados expirado, falhou ou reembolsado", async () => {
    const view = render(<PixPaymentPanel {...props("expired")} />);
    view.rerender(<PixPaymentPanel {...props("failed")} />);
    view.rerender(<PixPaymentPanel {...props("refunded")} />);

    await waitFor(() => expect(tracking.eventId).not.toHaveBeenCalled());
    expect(tracking.track).not.toHaveBeenCalled();
  });
});
