import { useEffect, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import type { Prize } from "@/data/funnel";
import logo from "@/assets/palmeiras-logo.png";
import { Loader2 } from "lucide-react";
import { checkoutInputSchema, shirtSizes, SHIPPING_LABEL, SOSA_NAME_AMOUNT, SOSA_NUMBER_AMOUNT, VITOR_ROQUE_AMOUNT, ABEL_FERREIRA_AMOUNT, SOSA_AUTOGRAPH_AMOUNT, SHIPPING_AMOUNT, type Customer } from "@/lib/payments";
import { useFruitfyCheckout } from "@/hooks/use-fruitfy-checkout";
import { cn } from "@/lib/utils";
import { createFunnelEventId, trackFunnelEvent } from "@/lib/tracking";
import { withUtmParams } from "@/lib/utm";

export function DeliveryScreen({ prize, customer }: { prize: Prize; customer: Customer }) {
  const [size, setSize] = useState<string>("");
  const [addSosaName, setAddSosaName] = useState(false);
  const [addSosaNumber, setAddSosaNumber] = useState(false);
  const [addVitorRoque, setAddVitorRoque] = useState(false);
  const [addAbelFerreira, setAddAbelFerreira] = useState(false);
  const [addSosaAutograph, setAddSosaAutograph] = useState(false);
  const [customName, setCustomName] = useState("");
  const [customNumber, setCustomNumber] = useState("");
  const [validationError, setValidationError] = useState("");
  const [paymentRequested, setPaymentRequested] = useState(false);
  const checkout = useFruitfyCheckout();
  const navigate = useNavigate();
  const checkoutTrackedRef = useRef(false);
  const amountCents = SHIPPING_AMOUNT + (addSosaName ? SOSA_NAME_AMOUNT : 0) + (addSosaNumber ? SOSA_NUMBER_AMOUNT : 0) +
    (addVitorRoque ? VITOR_ROQUE_AMOUNT : 0) + (addAbelFerreira ? ABEL_FERREIRA_AMOUNT : 0) + (addSosaAutograph ? SOSA_AUTOGRAPH_AMOUNT : 0);

  // Ignore any PIX restored from an older browser session. The delivery step
  // must remain visible until the customer explicitly requests payment here.
  useEffect(() => {
    if (paymentRequested && checkout.payment && !checkout.isCreating) {
      void navigate({ href: withUtmParams("/pix") });
    }
  }, [paymentRequested, checkout.payment, checkout.isCreating, navigate]);

  const handlePayment = () => {
    if (!size) {
      setValidationError("Selecione o tamanho da camiseta para continuar.");
      return;
    }
    if (addSosaName && !customName.trim()) {
      setValidationError("Digite o nome que deseja personalizar na camiseta.");
      return;
    }
    if (addSosaNumber && !customNumber) {
      setValidationError("Digite o número que deseja personalizar na camiseta.");
      return;
    }
    const input = checkoutInputSchema.safeParse({ ...customer, prizeId: prize.id, size, ...(addSosaName ? { addSosaName: true, customName: customName.trim() } : {}), ...(addSosaNumber ? { addSosaNumber: true, customNumber } : {}), ...(addVitorRoque ? { addVitorRoque: true } : {}), ...(addAbelFerreira ? { addAbelFerreira: true } : {}), ...(addSosaAutograph ? { addSosaAutograph: true } : {}) });
    if (!input.success) {
      setValidationError("Confira o nome informado no resgate e o tamanho selecionado.");
      return;
    }
    setValidationError("");
    if (!checkoutTrackedRef.current) {
      checkoutTrackedRef.current = true;
      void trackFunnelEvent("InitiateCheckout", {
        eventId: createFunnelEventId(),
        amountCents,
        contentName: prize.name,
      });
    }
    setPaymentRequested(true);
    checkout.begin(input.data);
  };

  return (
    <main className="min-h-[100svh] overflow-x-hidden bg-white px-2 py-3 sm:px-4 sm:py-4">
      <header className="mx-auto flex min-h-[72px] sm:min-h-[86px] w-full max-w-md items-center justify-center bg-[#087a45] px-4">
        <img src={logo} alt="Escudo do Palmeiras" className="h-14 w-14 sm:h-[68px] sm:w-[68px] object-contain" />
      </header>

      <section className="mx-auto w-full max-w-md pb-6 pt-4 sm:pb-8 sm:pt-7">
        <div className="rounded-2xl border border-emerald-900/10 bg-white p-3 sm:p-4 text-center sm:p-5 shadow-[0_12px_36px_rgba(4,55,31,0.10)]">
          <h1 className="mt-2 text-xl leading-snug sm:mt-4 sm:text-2xl font-black leading-tight text-[#075b32]">
            Seu endereço foi cadastrado e seu prêmio foi reservado!
          </h1>
          <p className="mt-2 text-sm leading-relaxed sm:text-base font-semibold leading-relaxed text-slate-800">
            Escolha o tamanho da sua camiseta e pague a taxa de frete para receber o seu prêmio.
          </p>
        </div>

        <div className="mt-5 overflow-hidden rounded-2xl border border-emerald-900/10 bg-white shadow-[0_10px_30px_rgba(4,55,31,0.08)]">
          <div className="bg-[#087a45] px-4 py-3 text-center text-sm font-extrabold uppercase tracking-wide text-white">
            Camiseta sorteada
          </div>
          <div className="p-4">
            <div className="mx-auto flex min-h-[210px] sm:min-h-[250px] max-w-[300px] items-center justify-center rounded-xl bg-[#f5f8f5] p-3">
              {prize.image ? (
                <img src={prize.image} alt={prize.name} loading="eager" fetchPriority="high" decoding="async" className="max-h-[240px] sm:max-h-[290px] w-full object-contain" />
              ) : (
                <span className="text-8xl">{prize.emoji}</span>
              )}
            </div>
            <h2 className="mt-3 text-center text-base sm:mt-4 sm:text-lg font-extrabold text-slate-900">{prize.name}</h2>
            <div className="mt-2 flex items-center sm:mt-3 justify-center gap-3">
              <span className="text-base font-semibold text-slate-400 line-through">R$ 359,00</span>
              <span className="text-2xl font-black text-[#087a45]">R$ 0,00</span>
            </div>
            <div className="mx-auto mt-3 max-w-[260px] rounded-xl border-2 border-emerald-600 bg-emerald-50 px-4 py-3 text-center">
              <p className="text-xs font-extrabold uppercase tracking-wide text-[#075b32]">Frete</p>
              <p className="mt-1 text-2xl font-black text-[#087a45]">{SHIPPING_LABEL}</p>
            </div>
          </div>
        </div>

        <div className="mt-5 min-w-0 rounded-2xl border border-emerald-900/10 bg-white p-3 sm:p-5 shadow-[0_10px_30px_rgba(4,55,31,0.08)]">
          <div className="mb-4 min-w-0">
            <h2 className="mb-3 text-center text-lg font-black text-[#075b32]">Ofertas Exclusivas</h2>
            <div className="min-w-0 space-y-2 rounded-lg border border-emerald-100 bg-emerald-50/60 p-2.5 sm:p-3">
              <label className="flex min-w-0 cursor-pointer items-center gap-2 rounded-md border border-emerald-200 bg-white px-2.5 py-2.5 text-left sm:px-3">
                <input type="checkbox" checked={addSosaName} disabled={checkout.isCreating} onChange={(event) => setAddSosaName(event.target.checked)} className="h-4 w-4 shrink-0 accent-[#087a45]" />
                <span className="min-w-0 flex-1 break-words">
                  <span className="block text-sm font-bold text-[#075b32]">Nome personalizado</span>
                  <span className="block text-xs text-slate-600">Personalização com a assinatura do Sosa</span>
                </span>
                <span className="shrink-0 text-sm font-extrabold text-[#087a45]">+ R$ 10,00</span>
              </label>
              {addSosaName && (
                <div className="rounded-md border border-emerald-200 bg-white p-3">
                  <label htmlFor="custom-shirt-name" className="mb-1 block text-xs font-bold text-[#075b32]">Digite o nome para estampar</label>
                  <input id="custom-shirt-name" type="text" value={customName} onChange={(event) => setCustomName(event.target.value.slice(0, 20))} maxLength={20} placeholder="Ex.: GUSTAVO" disabled={checkout.isCreating} className="h-10 w-full rounded-md border border-slate-300 px-3 text-sm uppercase outline-none focus:border-emerald-700 focus:ring-1 focus:ring-emerald-700" />
                  <p className="mt-1 text-[11px] text-slate-500">Até 20 caracteres.</p>
                </div>
              )}
              <label className="flex cursor-pointer items-center gap-2 rounded-md border border-emerald-200 bg-white px-3 py-2.5 text-left">
                <input type="checkbox" checked={addSosaNumber} disabled={checkout.isCreating} onChange={(event) => setAddSosaNumber(event.target.checked)} className="h-4 w-4 shrink-0 accent-[#087a45]" />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-bold text-[#075b32]">Número personalizado</span>
                  <span className="block text-xs text-slate-600">Personalização com a assinatura do Sosa</span>
                </span>
                <span className="shrink-0 text-sm font-extrabold text-[#087a45]">+ R$ 10,00</span>
              </label>
              {addSosaNumber && (
                <div className="rounded-md border border-emerald-200 bg-white p-3">
                  <label htmlFor="custom-shirt-number" className="mb-1 block text-xs font-bold text-[#075b32]">Digite o número para estampar</label>
                  <input id="custom-shirt-number" type="text" inputMode="numeric" pattern="[0-9]*" value={customNumber} onChange={(event) => setCustomNumber(event.target.value.replace(/\D/g, "").slice(0, 2))} maxLength={2} placeholder="Ex.: 10" disabled={checkout.isCreating} className="h-10 w-full rounded-md border border-slate-300 px-3 text-sm outline-none focus:border-emerald-700 focus:ring-1 focus:ring-emerald-700" />
                  <p className="mt-1 text-[11px] text-slate-500">Somente números, de 0 a 99.</p>
                </div>
              )}
              <label className="flex cursor-pointer items-center gap-2 rounded-md border border-emerald-200 bg-white px-3 py-2.5 text-left">
                <input type="checkbox" checked={addVitorRoque} disabled={checkout.isCreating} onChange={(event) => setAddVitorRoque(event.target.checked)} className="h-4 w-4 shrink-0 accent-[#087a45]" />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-bold text-[#075b32]">Autógrafo Vitor Roque</span>
                  <span className="block text-xs text-slate-600">Autógrafo exclusivo do jogador</span>
                </span>
                <span className="shrink-0 text-sm font-extrabold text-[#087a45]">+ R$ 10,00</span>
              </label>
              <label className="flex cursor-pointer items-center gap-2 rounded-md border border-emerald-200 bg-white px-3 py-2.5 text-left">
                <input type="checkbox" checked={addAbelFerreira} disabled={checkout.isCreating} onChange={(event) => setAddAbelFerreira(event.target.checked)} className="h-4 w-4 shrink-0 accent-[#087a45]" />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-bold text-[#075b32]">Autógrafo na camiseta por Abel Ferreira</span>
                  <span className="block text-xs text-slate-600">Autógrafo exclusivo do treinador</span>
                </span>
                <span className="shrink-0 text-sm font-extrabold text-[#087a45]">+ R$ 10,00</span>
              </label>
              <label className="flex cursor-pointer items-center gap-2 rounded-md border border-emerald-200 bg-white px-3 py-2.5 text-left">
                <input type="checkbox" checked={addSosaAutograph} disabled={checkout.isCreating} onChange={(event) => setAddSosaAutograph(event.target.checked)} className="h-4 w-4 shrink-0 accent-[#087a45]" />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-bold text-[#075b32]">Autógrafo do homem da partida Sosa</span>
                  <span className="block text-xs text-slate-600">Autógrafo exclusivo do jogador</span>
                </span>
                <span className="shrink-0 text-sm font-extrabold text-[#087a45]">+ R$ 10,00</span>
              </label>
            </div>
          </div>

          <h2 className="text-center text-lg font-black text-slate-900">Escolha o tamanho da sua camiseta</h2>
          <div className="mt-4 grid grid-cols-5 gap-1.5 sm:gap-2" role="group" aria-label="Tamanho da camiseta">
            {shirtSizes.map((item) => (
              <Button
                key={item}
                type="button"
                variant="outline"
                disabled={checkout.isCreating}
                aria-pressed={size === item}
                onClick={() => { setSize(item); setValidationError(""); }}
                className={cn("h-12 min-w-0 rounded-lg border-2 px-0 text-sm font-extrabold", size === item && "border-primary bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground")}
              >
                {item}
              </Button>
            ))}
          </div>

          <p className="mt-4 text-center text-sm font-bold text-slate-700">Total a pagar: <span className="text-lg text-[#087a45]">R$ {(amountCents / 100).toFixed(2).replace(".", ",")}</span></p>
          <Button onClick={handlePayment} disabled={checkout.isCreating} size="lg" data-utmify-event="InitiateCheckout" className="utmify-initiate-checkout mt-4 h-14 sm:mt-5 w-full rounded-xl text-base font-black uppercase tracking-wide shadow-lg">
            {checkout.isCreating && <Loader2 className="mr-2 h-5 w-5 animate-spin motion-reduce:animate-none" />}
            {checkout.isCreating ? "GERANDO PIX..." : "PAGAR FRETE"}
          </Button>
          {(validationError || checkout.creationError) && <p role="alert" className="mt-3 text-sm text-destructive">{validationError || checkout.creationError}</p>}
          <p className="mt-3 text-sm leading-relaxed sm:mt-4 text-slate-600">
            O frete via SEDEX custa R$ 37,82. Cada personalização é opcional e custa R$ 10,00.
          </p>
          <p className="mt-3 text-sm font-semibold leading-relaxed text-[#075b32]">
            Você pode combinar livremente as personalizações disponíveis.
          </p>
        </div>

        <footer className="mt-6 flex min-h-[74px] flex-col items-center justify-center gap-1 bg-[#087a45] px-4 py-3 text-center text-white">
          <img src={logo} alt="Escudo do Palmeiras" className="h-10 w-10 object-contain" />
          <span className="text-xs font-medium text-white/90">Todos os direitos reservados.</span>
        </footer>
      </section>
    </main>
  );
}
