# Fruitfy-only payments
- [x] Update the Fruitfy store UUID and API token through the secure form.
- [x] Replace the legacy signing dependency with a dedicated Fruitfy checkout secret.
- [x] Remove legacy payment references and cached checkout reuse.
- [x] Confirm the former payment connector is not linked to this project.
- [x] Delete the obsolete signing secret and verify checkout tests (9 passed).

# Tracking and payment validation
- [x] Fire Meta standard events only after validated funnel actions and confirmed payment states.
- [x] Keep UTMify browser events without duplicate Meta reporting; Lead waits for the account's Lead rule.
- [x] Test event payloads, payment-status gating and the main funnel in the preview (18 targeted tests passed; PIX generated but not paid).
- [ ] Verify UTMify purchase receipt after a real paid PIX; tests intentionally made no payment.
- [ ] Enable UTMify's Lead rule for "Continuar com o resgate"; this account setting is not editable from the site.
