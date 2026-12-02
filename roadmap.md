# Velani payments
- [x] Set a new signing secret for the remixed project.
- [x] Configure the missing workspace Velani connector and link it to this project.
- [x] Link the available Velani connection.
- [x] Connect PAGAR FRETE using the customer's name and selected shirt size.
- [x] Integrate shipping PIX creation and verified payment status.
- [x] Test validation, retry reuse and server-confirmed status; verify an unpaid live PIX in desktop/mobile UI.

# Upsells
- [x] Rotas /upsell1 a /upsell5 com PIX Velani (ingressos R$ 67,00).

# Fruitfy credential replacement
- [x] Replace the revoked API token and store ID through the secure form.
- [x] Repair pre-existing preview type errors and align checkout tests with Fruitfy.

# Fruitfy credential and product update
- [x] Update the Fruitfy API token and store ID through the secure form.
- [x] Replace the product ID used by every charge with a35baed0-b522-4d20-866b-802a0f0868af.
- [x] Confirm live PIX generation through Fruitfy after restoring the required `/api` base path.

# PIX recovery and Sosa offer
- [x] Replace stale Velani imports that prevented the preview from building.
- [x] Remove the incompatible Netlify plugin that stopped the preview server from starting.
- [x] Restore Fruitfy's required `/api` base path, whose absence returned "Recurso não encontrado".
- [x] Add the optional Sosa man-of-the-match autograph for R$ 10,00 throughout checkout totals.
- [x] Verify the restored funnel, Sosa offer, R$ 47,82 total and a real generated PIX in mobile preview.
