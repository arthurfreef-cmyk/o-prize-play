import { createFileRoute } from "@tanstack/react-router";
import { UpsellPage } from "@/components/funnel/UpsellPage";

const title = "Diferença de frete — Desafio do Verdão";
const description = "Diferença de frete no Desafio do Verdão.";

export const Route = createFileRoute("/upsell1")({
  head: () => ({
    meta: [
      { title }, { name: "description", content: description },
      { property: "og:title", content: title }, { property: "og:description", content: description },
      { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => <UpsellPage slug="upsell1" />,
});
