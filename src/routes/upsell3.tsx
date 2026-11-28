import { createFileRoute } from "@tanstack/react-router";
import { UpsellPage } from "@/components/funnel/UpsellPage";

const title = "Camisa adicional — Desafio do Verdão";
const description = "Camisa adicional no Desafio do Verdão.";

export const Route = createFileRoute("/upsell3")({
  head: () => ({
    meta: [
      { title }, { name: "description", content: description },
      { property: "og:title", content: title }, { property: "og:description", content: description },
      { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => <UpsellPage slug="upsell3" />,
});
