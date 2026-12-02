import { useRef, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { prepareFruitfyCheckout, createFruitfyPayment, getFruitfyPaymentStatus } from "@/lib/fruitfy.functions";
import { checkoutInputSchema, paymentSchema, SHIPPING_AMOUNT, SOSA_NAME_AMOUNT, SOSA_NUMBER_AMOUNT, VITOR_ROQUE_AMOUNT, ABEL_FERREIRA_AMOUNT, SOSA_AUTOGRAPH_AMOUNT, type CheckoutInput, type PixPayment } from "@/lib/payments";
import { getTrackingParameters } from "@/lib/utm";

const storageKey = "verdão-fruitfy-v2-checkout";
const savedSchema = z.object({ input: checkoutInputSchema, intent: z.string(), payment: paymentSchema.optional() });
type SavedCheckout = z.infer<typeof savedSchema>;
function readSaved(): SavedCheckout | null {
  try {
    const raw = sessionStorage.getItem(storageKey);
    const saved = savedSchema.parse(JSON.parse(raw ?? "null"));
    return saved;
  } catch { return null; }
}
function storeSaved(saved: SavedCheckout) {
  try { sessionStorage.setItem(storageKey, JSON.stringify(saved)); } catch { /* memory retry protection remains active */ }
}

export function useFruitfyCheckout() {
  const prepare = useServerFn(prepareFruitfyCheckout);
  const create = useServerFn(createFruitfyPayment);
  const getStatus = useServerFn(getFruitfyPaymentStatus);
  const savedRef = useRef<SavedCheckout | null>(null);
  const submittingRef = useRef(false);
  const [restoredPayment, setRestoredPayment] = useState<PixPayment | null>(() => readSaved()?.payment ?? null);
  const creation = useMutation({
    retry: false,
    mutationFn: async (input: CheckoutInput): Promise<PixPayment> => {
      const attributedInput: CheckoutInput = { ...input, trackingParameters: getTrackingParameters() };
      const previous = savedRef.current ?? readSaved();
      const matches = previous && JSON.stringify(previous.input) === JSON.stringify(attributedInput);
      let saved = matches ? previous : null;
      if (saved?.payment) return saved.payment;
      if (!saved) {
        const result = await prepare({ data: attributedInput });
        if (!result.ok) throw new Error(result.error);
        saved = { input: attributedInput, intent: result.data };
        savedRef.current = saved;
        storeSaved(saved);
      }
      const result = await create({ data: { token: saved.intent } });
      if (!result.ok) throw new Error(result.error);
      savedRef.current = { ...saved, payment: result.data };
      storeSaved(savedRef.current);
      setRestoredPayment(result.data);
      return result.data;
    },
  });
  const payment = creation.data ?? restoredPayment;
  const savedInput = readSaved()?.input;
  const amountCents = SHIPPING_AMOUNT + (savedInput?.addSosaName ? SOSA_NAME_AMOUNT : 0) +
    (savedInput?.addSosaNumber ? SOSA_NUMBER_AMOUNT : 0) +
    (savedInput?.addVitorRoque ? VITOR_ROQUE_AMOUNT : 0) +
    (savedInput?.addAbelFerreira ? ABEL_FERREIRA_AMOUNT : 0) +
    (savedInput?.addSosaAutograph ? SOSA_AUTOGRAPH_AMOUNT : 0);
  const amountLabel = `R$ ${(amountCents / 100).toFixed(2).replace(".", ",")}`;
  const status = useQuery({
    queryKey: ["fruitfy-payment-status", payment?.token],
    enabled: payment !== null,
    queryFn: async () => {
      if (!payment) throw new Error("Nenhum PIX foi gerado.");
      const savedCheckout = readSaved();
      const result = await getStatus({ data: { token: payment.token, ...(savedCheckout?.intent ? { intentToken: savedCheckout.intent } : {}) } });
      if (!result.ok) throw new Error(result.error);
      return result.data;
    },
    staleTime: 10000, retry: false, refetchOnWindowFocus: true,
    refetchInterval: (query) => {
      const current = query.state.data;
      if (current && !["pending", "processing"].includes(current)) return false;
      if (query.state.error || (payment && Date.now() >= Date.parse(payment.expiresAt))) return false;
      return 15000;
    },
  });
  return {
    begin: (input: CheckoutInput) => {
      if (submittingRef.current) return;
      submittingRef.current = true;
      creation.mutate(input, { onSettled: () => { submittingRef.current = false; } });
    },
    payment, amountCents, amountLabel, isCreating: creation.isPending, creationError: creation.error?.message,
    // A compra só é considerada paga após consulta autenticada do pedido na Fruitfy.
    status: status.data ?? "pending", isChecking: status.isFetching,
    statusError: status.error?.message, check: () => { void status.refetch(); },
  };
}