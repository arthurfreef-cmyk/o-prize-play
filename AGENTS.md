<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Funnel
- Guest checkout calls Fruitfy through client-safe server functions; upsells reuse validated shipping customer details, signed intents bind checkout inputs, and status reads require a signed receipt. Why: keep credentials server-only and never fabricate the customer's payment identity.
- Funnel steps (home → quiz → wheel → result → claim → done) live as client state in src/routes/index.tsx; screens in src/components/funnel. Why: single-page funnel copied from the Verdão Prize Wheel project.
- Wheel outcomes are scripted in src/data/funnel.ts (targetForSpin): spin 1 = "Tente novamente", spin 2 = main prize; covered by src/test/funnel.test.ts. Why: deterministic funnel flow.
- Upsell pages are /upsell1../upsell5 each with its own route file rendering src/components/funnel/UpsellPage.tsx (so they show in the preview route list); prices (cents) live server-side in src/lib/upsells.ts and are charged via src/lib/upsells.functions.ts with the same signed intent/receipt pattern. Why: browser never decides the amount.

- Shipping and upsells read only FRUITFY_CHECKOUT_SIGNING_SECRET inside server handlers; versioned browser checkout keys isolate receipts after signing-key replacement. Why: prevent reuse of signatures from retired integrations.
- Fruitfy requests use https://api.fruitfy.io/api as the shared base URL for charge creation and order reads. Why: the host root does not expose these endpoints; regression tests assert both complete URLs.

## Tracking
- Centralize ad measurement in src/lib/tracking.ts: UTMify owns PageView/ViewContent, while validated Lead, InitiateCheckout, AddPaymentInfo and Purchase use Meta standard events with stable non-PII IDs and server-confirmed amounts. Why: avoid duplicate page events and report purchases only after validated payment status.
