import { useEffect } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import logo from "@/assets/palmeiras-logo.png";
import { PixPaymentPanel } from "@/components/funnel/PixPaymentPanel";
import { useFruitfyCheckout } from "@/hooks/use-fruitfy-checkout";
import { withUtmParams } from "@/lib/utm";

export const Route = createFileRoute("/pix")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Pagamento PIX — Desafio do Verdão" },
      { name: "description", content: "Finalize o pagamento do seu pedido via PIX." },
      { property: "og:title", content: "Pagamento PIX — Desafio do Verdão" },
      { property: "og:description", content: "Finalize o pagamento do seu pedido via PIX." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: PixPage,
});

function PixPage() {
  const checkout = useFruitfyCheckout();
  const navigate = useNavigate();

  useEffect(() => {
    if (checkout.status === "paid") void navigate({ href: withUtmParams("/upsell1") });
  }, [checkout.status, navigate]);

  return (
    <main className="min-h-[100svh] overflow-x-hidden bg-white px-2 py-3 sm:px-4 sm:py-4">
      <header className="mx-auto flex min-h-[72px] w-full max-w-md items-center justify-center bg-[#087a45] px-4 sm:min-h-[86px]">
        <img src={logo} alt="Escudo do Palmeiras" className="h-14 w-14 object-contain sm:h-[68px] sm:w-[68px]" />
      </header>
      <section className="mx-auto w-full max-w-md pb-8 pt-5 sm:pt-7">
        <div className="rounded-2xl border border-emerald-900/10 bg-white p-4 text-center shadow-[0_12px_36px_rgba(4,55,31,0.10)] sm:p-5">
          <div className="text-3xl">🔒</div>
          <h1 className="mt-2 text-2xl font-black text-[#075b32]">Finalize seu pagamento</h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-700">Seu pedido está quase pronto. Escaneie o QR Code ou copie o código PIX para concluir.</p>
        </div>
        <div className="mt-5 rounded-2xl border border-emerald-900/10 bg-white p-4 shadow-[0_10px_30px_rgba(4,55,31,0.08)] sm:p-5">
          {checkout.payment ? (
            <PixPaymentPanel
              payment={checkout.payment}
              status={checkout.status}
              isChecking={checkout.isChecking}
              statusError={checkout.statusError}
              onCheck={checkout.check}
              amountCents={checkout.amountCents}
              amountLabel={checkout.amountLabel}
              subject="do pedido"
            />
          ) : (
            <div className="py-8 text-center">
              <h2 className="text-lg font-extrabold text-[#075b32]">Nenhum PIX encontrado</h2>
              <p className="mt-2 text-sm text-slate-600">Volte à etapa anterior e gere seu pagamento.</p>
              <a href={withUtmParams("/")} className="mt-5 inline-flex h-12 items-center justify-center rounded-xl bg-[#087a45] px-6 text-sm font-bold text-white">Voltar ao início</a>
            </div>
          )}
        </div>
        <footer className="mt-6 flex min-h-[74px] flex-col items-center justify-center gap-1 bg-[#087a45] px-4 py-3 text-center text-white">
          <img src={logo} alt="Escudo do Palmeiras" className="h-10 w-10 object-contain" />
          <span className="text-xs font-medium text-white/90">Todos os direitos reservados.</span>
        </footer>
      </section>
    </main>
  );
}
