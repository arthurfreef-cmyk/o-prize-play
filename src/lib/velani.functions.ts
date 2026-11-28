import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { checkoutInputSchema, intentSchema, receiptSchema, paymentStatusSchema, type PaymentResult, type PixPayment, type PaymentStatus } from "./velani";
import { buildShippingCharge, createPixCharge, getOrderStatus, fruitfyCredentials, signCapability, verifyCapability, PaymentError } from "./velani.server";

const tokenSchema = z.object({ token: z.string().min(10).max(4000) });

/** Public guest checkout: signed intent binds inputs and a server-generated retry key. */
export const prepareVelaniCheckout = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => checkoutInputSchema.parse(input))
  .handler(async ({ data }): Promise<PaymentResult<string>> => {
    const secret = process.env["VELANI_PAYMENT_SIGNING_SECRET"];
    if (!secret) return { ok: false, status: 503, error: "O pagamento ainda não está disponível." };
    return { ok: true, data: await signCapability({ ...data, kind: "checkout", key: crypto.randomUUID(), exp: Date.now() + 30 * 60 * 1000 }, secret) };
  });

export const createVelaniPayment = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => tokenSchema.parse(input))
  .handler(async ({ data }): Promise<PaymentResult<PixPayment>> => {
    const secret = process.env["VELANI_PAYMENT_SIGNING_SECRET"];
    const credentials = fruitfyCredentials();
    if (!secret || !credentials) return { ok: false, status: 503, error: "O pagamento ainda não está disponível." };
    try {
      const intent = intentSchema.parse(await verifyCapability(data.token, secret));
      const chargeBody = buildShippingCharge(intent);
      const charge = await createPixCharge(credentials, chargeBody);
      const token = await signCapability({ kind: "receipt", id: charge.orderId, amount: chargeBody.items[0]!.value, exp: Date.now() + 24 * 60 * 60 * 1000 }, secret);
      return { ok: true, data: { token, pixCode: charge.pixCode, expiresAt: charge.expiresAt, status: "pending" } };
    } catch (error) {
      return { ok: false, status: error instanceof PaymentError ? error.status : 400, error: error instanceof PaymentError ? error.message : "Não foi possível gerar o PIX. Tente novamente; a mesma cobrança será reutilizada." };
    }
  });

export const getVelaniPaymentStatus = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => tokenSchema.parse(input))
  .handler(async ({ data }): Promise<PaymentResult<PaymentStatus>> => {
    const secret = process.env["VELANI_PAYMENT_SIGNING_SECRET"];
    const credentials = fruitfyCredentials();
    if (!secret || !credentials) return { ok: false, status: 503, error: "A consulta de pagamento não está disponível." };
    try {
      const receipt = receiptSchema.parse(await verifyCapability(data.token, secret));
      return { ok: true, data: await getOrderStatus(credentials, receipt.id, receipt.amount) };
    } catch (error) {
      return { ok: false, status: error instanceof PaymentError ? error.status : 400, error: error instanceof PaymentError ? error.message : "Não foi possível confirmar o pagamento. Consulte novamente." };
    }
  });