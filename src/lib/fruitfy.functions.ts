import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { checkoutInputSchema, intentSchema, receiptSchema, type PaymentResult, type PixPayment, type PaymentStatus } from "./payments";
import { buildShippingCharge, createPixCharge, getOrderStatus, fruitfyCredentials, signCapability, verifyCapability, PaymentError, sendUtmifyOrder } from "./fruitfy.server";

const tokenSchema = z.object({ token: z.string().min(10).max(4000) });
const statusInputSchema = tokenSchema.extend({ intentToken: z.string().min(10).max(4000).optional() });

export const prepareFruitfyCheckout = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => checkoutInputSchema.parse(input))
  .handler(async ({ data }): Promise<PaymentResult<string>> => {
    const secret = process.env["FRUITFY_CHECKOUT_SIGNING_SECRET"];
    if (!secret) return { ok: false, status: 503, error: "O pagamento ainda não está disponível." };
    return { ok: true, data: await signCapability({ ...data, kind: "checkout", key: crypto.randomUUID(), exp: Date.now() + 24 * 60 * 60 * 1000 }, secret) };
  });

export const createFruitfyPayment = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => tokenSchema.parse(input))
  .handler(async ({ data }): Promise<PaymentResult<PixPayment>> => {
    const secret = process.env["FRUITFY_CHECKOUT_SIGNING_SECRET"];
    const credentials = fruitfyCredentials();
    if (!secret || !credentials) return { ok: false, status: 503, error: "O pagamento ainda não está disponível." };
    try {
      const intent = intentSchema.parse(await verifyCapability(data.token, secret));
      const chargeBody = buildShippingCharge(intent);
      const charge = await createPixCharge(credentials, chargeBody);
      const createdAt = new Date().toISOString();
      const trackingParameters = intent.trackingParameters ?? {
        src: null, sck: null, utm_source: null, utm_campaign: null, utm_medium: null, utm_content: null, utm_term: null,
      };
      const token = await signCapability({
        kind: "receipt", id: charge.orderId, amount: chargeBody.amount,
        createdAt, checkoutKey: intent.key, trackingParameters, customer: {
          customerName: intent.customerName, email: intent.email, phone: intent.phone, cpf: intent.cpf,
        }, exp: Date.now() + 24 * 60 * 60 * 1000,
      }, secret);
      await sendUtmifyOrder({
        orderId: charge.orderId, amount: chargeBody.amount, createdAt,
        customer: intent, trackingParameters, status: "waiting_payment",
      });
      return { ok: true, data: { token, pixCode: charge.pixCode, expiresAt: charge.expiresAt, status: "pending" } };
    } catch (error) {
      return { ok: false, status: error instanceof PaymentError ? error.status : 400, error: error instanceof PaymentError ? error.message : "Não foi possível gerar o PIX. Tente novamente; a mesma cobrança será reutilizada." };
    }
  });

export const getFruitfyPaymentStatus = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => statusInputSchema.parse(input))
  .handler(async ({ data }): Promise<PaymentResult<PaymentStatus>> => {
    const secret = process.env["FRUITFY_CHECKOUT_SIGNING_SECRET"];
    const credentials = fruitfyCredentials();
    if (!secret || !credentials) return { ok: false, status: 503, error: "A consulta de pagamento não está disponível." };
    try {
      const receipt = receiptSchema.parse(await verifyCapability(data.token, secret));
      const status = await getOrderStatus(credentials, receipt.id, receipt.amount);
      if (status === "paid") {
        // New receipts carry the customer data needed for the paid update, so
        // it no longer depends on sessionStorage surviving a refresh/browser restart.
        // Keep the intent-token fallback for receipts created by older deployments.
        const customer = receipt.customer ?? (data.intentToken
          ? (() => null)()
          : null);
        let orderCustomer = customer;
        if (!orderCustomer && data.intentToken) {
          const intent = intentSchema.parse(await verifyCapability(data.intentToken, secret));
          if (intent.key !== receipt.checkoutKey) throw new PaymentError(403, "A sessão de checkout não corresponde a este pagamento.");
          orderCustomer = intent;
        }
        if (orderCustomer) {
          await sendUtmifyOrder({
            orderId: receipt.id, amount: receipt.amount, createdAt: receipt.createdAt,
            customer: orderCustomer, trackingParameters: receipt.trackingParameters, status: "paid",
          });
        } else {
          console.error("UTMify paid update skipped: receipt has no customer snapshot", {
            orderId: receipt.id, hasTracking: Object.values(receipt.trackingParameters).some(Boolean),
          });
        }
      }
      return { ok: true, data: status };
    } catch (error) {
      return { ok: false, status: error instanceof PaymentError ? error.status : 400, error: error instanceof PaymentError ? error.message : "Não foi possível confirmar o pagamento. Consulte novamente." };
    }
  });