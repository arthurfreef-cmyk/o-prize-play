import { useRef, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { prepareUpsellCheckout, createUpsellPayment, getUpsellPaymentStatus } from "@/lib/upsells.functions";
import { customerSchema, paymentSchema, type Customer, type PixPayment } from "@/lib/payments";
import { upsellCheckoutInputSchema, type UpsellCheckoutInput } from "@/lib/upsells";

const savedSchema = z.object({ input: upsellCheckoutInputSchema, intent: z.string(), payment: paymentSchema.optional() });
type Saved = z.infer<typeof savedSchema>;
const keyFor = (offer: string) => `verdão-fruitfy-${offer}`;
const legacyKeyFor = (offer: string) => `verdão-velani-${offer}`;

function readSaved(offer: string): Saved | null {
  try { return savedSchema.parse(JSON.parse(sessionStorage.getItem(keyFor(offer)) ?? sessionStorage.getItem(legacyKeyFor(offer)) ?? "null")); } catch { return null; }
}
function storeSaved(saved: Saved) {
  try { sessionStorage.setItem(keyFor(saved.input.offer), JSON.stringify(saved)); } catch { /* memory fallback */ }
}

/** Reuse validated customer details from shipping; never fabricate payment identity. */
export function readCheckoutCustomer(): Customer | null {
  try {
    const raw: unknown = JSON.parse(sessionStorage.getItem("verdão-fruitfy-checkout") ?? sessionStorage.getItem("verdão-velani-checkout") ?? "null");
    const parsed = z.object({ input: customerSchema }).safeParse(raw);
    if (parsed.success) return parsed.data.input;
  } catch { /* ignore */ }
  return null;
}

export function useUpsellCheckout(offer: UpsellCheckoutInput["offer"]) {
  const [restoredPayment, setRestoredPayment] = useState<PixPayment | null>(() => readSaved(offer)?.payment ?? null);
  const prepare = useServerFn(prepareUpsellCheckout);
  const create = useServerFn(createUpsellPayment);
  const getStatus = useServerFn(getUpsellPaymentStatus);
  const submittingRef = useRef(false);
  const creation = useMutation({
    retry: false,
    onSuccess: (createdPayment) => setRestoredPayment(createdPayment),
    mutationFn: async (input: UpsellCheckoutInput): Promise<PixPayment> => {
      let saved = readSaved(input.offer);
      if (saved?.payment) return saved.payment;
      if (!saved) {
        const result = await prepare({ data: input });
        if (!result.ok) throw new Error(result.error);
        saved = { input, intent: result.data };
        storeSaved(saved);
      }
      const result = await create({ data: { token: saved.intent } });
      if (!result.ok) throw new Error(result.error);
      storeSaved({ ...saved, payment: result.data });
      return result.data;
    },
  });
  const payment = creation.data ?? restoredPayment;
  const status = useQuery({
    queryKey: ["fruitfy-upsell-status", payment?.token],
    enabled: payment !== null,
    queryFn: async () => {
      if (!payment) throw new Error("Nenhum PIX foi gerado.");
      const result = await getStatus({ data: { token: payment.token } });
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
    begin: (input: UpsellCheckoutInput) => {
      if (submittingRef.current) return;
      submittingRef.current = true;
      creation.mutate(input, { onSettled: () => { submittingRef.current = false; } });
    },
    payment, isCreating: creation.isPending, creationError: creation.error?.message,
    status: status.data ?? "pending", isChecking: status.isFetching,
    statusError: status.error?.message, check: () => { void status.refetch(); },
  };
}
