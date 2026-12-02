import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { paymentStatusSchema, type PaymentResult, type PixPayment, type PaymentStatus } from "./payments";
import { upsellCheckoutInputSchema, upsellIntentSchema, upsellReceiptSchema, upsellPrices } from "./upsells";
import { buildCharge, createPixCharge, getOrderStatus, fruitfyCredentials, signCapability, verifyCapability, PaymentError } from "./fruitfy.server";

const tokenSchema = z.object({ token: z.string().min(10).max(4000) });
const unavailable = "O pagamento ainda não está disponível.";
const signingSecret = () => process.env["FRUITFY_CHECKOUT_SIGNING_SECRET"] ?? process.env["VELANI_PAYMENT_SIGNING_SECRET"];

/** Signs an intent binding the offer, customer and a server-generated retry key. */
export const prepareUpsellCheckout = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => upsellCheckoutInputSchema.parse(input))
  .handler(async ({ data }): Promise<PaymentResult<string>> => {
    const secret = signingSecret();
    if (!secret) return { ok: false, status: 503, error: unavailable };
    if (!upsellPrices[data.offer]) return { ok: false, status: 400, error: "Esta oferta ainda não está disponível para pagamento." };
    return { ok: true, data: await signCapability({ ...data, kind: "upsell", key: crypto.randomUUID(), exp: Date.now() + 30 * 60 * 1000 }, secret) };
  });

export const createUpsellPayment = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => tokenSchema.parse(input))
  .handler(async ({ data }): Promise<PaymentResult<PixPayment>> => {
    const secret = signingSecret();
    const credentials = fruitfyCredentials();
    if (!secret || !credentials) return { ok: false, status: 503, error: unavailable };
    try {
      const intent = upsellIntentSchema.parse(await verifyCapability(data.token, secret));
      const price = upsellPrices[intent.offer];
      if (!price) return { ok: false, status: 400, error: "Esta oferta ainda não está disponível para pagamento." };
      const charge = await createPixCharge(credentials, buildCharge(intent, price.amount));
      const token = await signCapability({ kind: "upsell-receipt", id: charge.orderId, amount: price.amount, exp: Date.now() + 24 * 60 * 60 * 1000 }, secret);
      return { ok: true, data: { token, pixCode: charge.pixCode, expiresAt: charge.expiresAt, status: "pending" } };
    } catch (error) {
      return { ok: false, status: error instanceof PaymentError ? error.status : 400, error: error instanceof PaymentError ? error.message : "Não foi possível gerar o PIX. Tente novamente; a mesma cobrança será reutilizada." };
    }
  });

export const getUpsellPaymentStatus = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => tokenSchema.parse(input))
  .handler(async ({ data }): Promise<PaymentResult<PaymentStatus>> => {
    const secret = signingSecret();
    const credentials = fruitfyCredentials();
    if (!secret || !credentials) return { ok: false, status: 503, error: "A consulta de pagamento não está disponível." };
    try {
      const receipt = upsellReceiptSchema.parse(await verifyCapability(data.token, secret));
      return { ok: true, data: await getOrderStatus(credentials, receipt.id, receipt.amount) };
    } catch (error) {
      return { ok: false, status: error instanceof PaymentError ? error.status : 400, error: error instanceof PaymentError ? error.message : "Não foi possível confirmar o pagamento. Consulte novamente." };
    }
  });
