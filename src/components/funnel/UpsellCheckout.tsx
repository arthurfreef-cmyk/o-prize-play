import { useEffect } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useUpsellCheckout, readCustomerName } from "@/hooks/use-upsell-checkout";
import type { UpsellPrice, UpsellSlug } from "@/lib/upsells";
import { PixPaymentPanel } from "./PixPaymentPanel";

export interface UpsellCheckoutProps { offer: UpsellSlug; price: UpsellPrice; acceptLabel: string; next: string }

/** Accept button that generates a Velani PIX for the offer and moves on once the server confirms payment. */
export function UpsellCheckout({ offer, price, acceptLabel, next }: UpsellCheckoutProps) {
  const checkout = useUpsellCheckout();
  useEffect(() => {
    if (checkout.status === "paid") window.location.assign(next);
  }, [checkout.status, next]);

  return (
    <div className="space-y-3">
      {!checkout.payment && (
        <Button disabled={checkout.isCreating} onClick={() => checkout.begin({ offer, customerName: readCustomerName() })}
          className="h-14 w-full rounded-xl text-sm font-black uppercase tracking-wide shadow-lg">
          {checkout.isCreating ? <><Loader2 className="mr-2 h-5 w-5 animate-spin" />GERANDO PIX...</> : acceptLabel}
        </Button>
      )}
      {checkout.creationError && <p role="alert" className="text-center text-sm font-semibold text-destructive">{checkout.creationError}</p>}
      {checkout.payment && (
        <PixPaymentPanel payment={checkout.payment} status={checkout.status} isChecking={checkout.isChecking}
          statusError={checkout.statusError} onCheck={checkout.check} amountLabel={price.label} subject={`de ${price.item.toLowerCase()}`} />
      )}
    </div>
  );
}
