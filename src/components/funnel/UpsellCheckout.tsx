import { useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useUpsellCheckout, readCheckoutCustomer } from "@/hooks/use-upsell-checkout";
import type { UpsellPrice, UpsellSlug } from "@/lib/upsells";
import { PixPaymentPanel } from "./PixPaymentPanel";
import { createFunnelEventId, trackFunnelEvent } from "@/lib/tracking";
import { withUtmParams } from "@/lib/utm";

export interface UpsellCheckoutProps { offer: UpsellSlug; price: UpsellPrice; acceptLabel: string; next: string }

/** Accept button that generates a PIX da Fruitfy for the offer and moves on once the server confirms payment. */
export function UpsellCheckout({ offer, price, acceptLabel, next }: UpsellCheckoutProps) {
  const checkout = useUpsellCheckout(offer);
  const [customerError, setCustomerError] = useState("");
  const checkoutTrackedRef = useRef(false);
  useEffect(() => {
    if (checkout.status === "paid") window.location.assign(withUtmParams(next));
  }, [checkout.status, next]);

  return (
    <div className="space-y-3">
      {!checkout.payment && (
        <Button data-utmify-event="InitiateCheckout" disabled={checkout.isCreating} onClick={() => {
          const customer = readCheckoutCustomer();
          if (!customer) {
            setCustomerError("Volte ao resgate e informe seu nome, e-mail, telefone e CPF para gerar o PIX.");
            return;
          }
          setCustomerError("");
          if (!checkoutTrackedRef.current) {
            checkoutTrackedRef.current = true;
            void trackFunnelEvent("InitiateCheckout", {
              eventId: createFunnelEventId(),
              amountCents: price.amount,
              contentName: price.item,
            });
          }
          checkout.begin({ offer, ...customer });
        }}
          className="utmify-initiate-checkout h-14 w-full rounded-xl text-sm font-black uppercase tracking-wide shadow-lg">
          {checkout.isCreating ? <><Loader2 className="mr-2 h-5 w-5 animate-spin" />GERANDO PIX...</> : acceptLabel}
        </Button>
      )}
      {customerError && <p role="alert" className="text-center text-sm font-semibold text-destructive">{customerError}</p>}
      {checkout.creationError && <p role="alert" className="text-center text-sm font-semibold text-destructive">{checkout.creationError}</p>}
      {checkout.payment && (
        <PixPaymentPanel payment={checkout.payment} status={checkout.status} isChecking={checkout.isChecking}
          statusError={checkout.statusError} onCheck={checkout.check} amountCents={price.amount} amountLabel={price.label} subject={`de ${price.item.toLowerCase()}`} />
      )}
    </div>
  );
}
