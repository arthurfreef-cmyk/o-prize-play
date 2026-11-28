import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { paymentStatusSchema, type PaymentResult, type PixPayment, type PaymentStatus } from "./velani";
import { upsellCheckoutInputSchema, upsellIntentSchema, upsellReceiptSchema, upsellPrices } from "./upsells";
import { buildUpsellCharge, requestVelani, signCapability, verifyCapability, VelaniError } from "./velani.server";

const tokenSchema = z.object({ token: z.string().min(10).max(4000) });
const unavailable = "O pagamento ainda não está disponível.";

/** Signs an intent binding the offer, customer and a server-generated retry key. */
export const prepareUpsellCheckout = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => upsellCheckoutInputSchema.parse(input))
  .handler(async ({ data }): Promise<PaymentResult<string>> => {
    const secret = process.env["VELANI_PAYMENT_SIGNING_SECRET"];
    if (!secret) return { ok: false, status: 503, error: unavailable };
    if (!upsellPrices[data.offer]) return { ok: false, status: 400, error: "Esta oferta ainda não está disponível para pagamento." };
    return { ok: true, data: await signCapability({ ...data, kind: "upsell", key: crypto.randomUUID(), exp: Date.now() + 30 * 60 * 1000 }, secret) };
  });

export const createUpsellPayment = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => tokenSchema.parse(input))
  .handler(async ({ data }): Promise<PaymentResult<PixPayment>> => {
    const secret = process.env["VELANI_PAYMENT_SIGNING_SECRET"];
    const gatewayKey = process.env["LOVABLE_API_KEY"];
    const connectionKey = process.env["UDC_VELANI_PAGAMENTOS_API_KEY"];
    if (!secret || !gatewayKey || !connectionKey) return { ok: false, status: 503, error: unavailable };
    try {
      const intent = upsellIntentSchema.parse(await verifyCapability(data.token, secret));
      const price = upsellPrices[intent.offer];
      if (!price) return { ok: false, status: 400, error: "Esta oferta ainda não está disponível para pagamento." };
      const raw = await requestVelani("/v1/transactions", { gatewayKey, connectionKey }, buildUpsellCharge(intent, price, intent.key), intent.key);
      const transaction = z.object({ id: z.string().uuid(), amount: z.literal(price.amount), pixQrCode: z.string().min(1), expiresAt: z.string().datetime(), status: paymentStatusSchema }).parse(raw);
      const token = await signCapability({ kind: "upsell-receipt", id: transaction.id, amount: price.amount, exp: Date.now() + 24 * 60 * 60 * 1000 }, secret);
      return { ok: true, data: { token, pixCode: transaction.pixQrCode, expiresAt: transaction.expiresAt, status: transaction.status } };
    } catch (error) {
      return { ok: false, status: error instanceof VelaniError ? error.status : 400, error: error instanceof VelaniError ? error.message : "Não foi possível gerar o PIX. Tente novamente; a mesma cobrança será reutilizada." };
    }
  });

export const getUpsellPaymentStatus = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => tokenSchema.parse(input))
  .handler(async ({ data }): Promise<PaymentResult<PaymentStatus>> => {
    const secret = process.env["VELANI_PAYMENT_SIGNING_SECRET"];
    const gatewayKey = process.env["LOVABLE_API_KEY"];
    const connectionKey = process.env["UDC_VELANI_PAGAMENTOS_API_KEY"];
    if (!secret || !gatewayKey || !connectionKey) return { ok: false, status: 503, error: "A consulta de pagamento não está disponível." };
    try {
      const receipt = upsellReceiptSchema.parse(await verifyCapability(data.token, secret));
      const raw = await requestVelani(`/v1/transactions/${receipt.id}`, { gatewayKey, connectionKey });
      const transaction = z.object({ id: z.literal(receipt.id), amount: z.literal(receipt.amount), status: paymentStatusSchema }).parse(raw);
      return { ok: true, data: transaction.status };
    } catch (error) {
      return { ok: false, status: error instanceof VelaniError ? error.status : 400, error: error instanceof VelaniError ? error.message : "Não foi possível confirmar o pagamento. Consulte novamente." };
    }
  });
