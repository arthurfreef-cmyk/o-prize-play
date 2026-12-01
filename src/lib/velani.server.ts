import { z } from "zod";
import { SHIPPING_AMOUNT, SOSA_NAME_AMOUNT, SOSA_NUMBER_AMOUNT, VITOR_ROQUE_AMOUNT, ABEL_FERREIRA_AMOUNT, type CheckoutInput, type PaymentStatus } from "./velani";

const BASE_URL = "https://connector-gateway.lovable.dev/udc_velani_pagamentos/api/v1/api-gateway";
const prizeNames: Record<CheckoutInput["prizeId"], string> = {
  0: "Camisa Palmeiras Puma I 26/27", 2: "Camisa Palmeiras Puma II 26/27",
  3: "Camisa Palmeiras Third 25/26", 4: "Camisa Palmeiras Puma I 25/26",
};
export interface VelaniCredentials { gatewayKey: string; connectionKey: string }

/** Fruitfy product that receives every funnel charge (shipping and upsells); price is set per charge. */
export const FRUITFY_PRODUCT_ID = "a32e191e-0e17-4b25-8ce1-71f49aae8526";
const FRUITFY_URL = "https://api.fruitfy.io/api";

type ChargeCustomer = { customerName: string; email: string; phone: string; cpf: string };
/** Charge body; the amount always comes from server constants, never from the browser. */
export function buildCharge(customer: ChargeCustomer, amount: number) {
  return {
    name: customer.customerName, email: customer.email, phone: customer.phone, cpf: customer.cpf,
    items: [{ id: FRUITFY_PRODUCT_ID, value: amount, quantity: 1 }],
  };
}
export function buildShippingCharge(input: CheckoutInput) {
  const amount = SHIPPING_AMOUNT + (input.addSosaName === true ? SOSA_NAME_AMOUNT : 0) + (input.addSosaNumber === true ? SOSA_NUMBER_AMOUNT : 0) +
    (input.addVitorRoque === true ? VITOR_ROQUE_AMOUNT : 0) +
    (input.addAbelFerreira === true ? ABEL_FERREIRA_AMOUNT : 0);
  return buildCharge(input, amount);
}

export class PaymentError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
export interface FruitfyCredentials { token: string; storeId: string }
export function fruitfyCredentials(): FruitfyCredentials | null {
  const token = process.env["FRUITFY_API_TOKEN"];
  const storeId = process.env["FRUITFY_STORE_ID"];
  return token && storeId ? { token, storeId } : null;
}

async function requestFruitfy(path: string, credentials: FruitfyCredentials, body?: unknown): Promise<unknown> {
  const response = await fetch(`${FRUITFY_URL}${path}`, {
    method: body ? "POST" : "GET", redirect: "manual", signal: AbortSignal.timeout(20000),
    headers: { Authorization: `Bearer ${credentials.token}`, "Store-Id": credentials.storeId, Accept: "application/json", "Content-Type": "application/json" },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const raw = await response.text();
  let payload: unknown;
  try { payload = JSON.parse(raw); } catch { throw new PaymentError(response.status, "O pagamento retornou uma resposta inválida."); }
  const envelope = z.object({ success: z.boolean(), message: z.string().optional(), data: z.unknown().optional(), errors: z.record(z.string(), z.array(z.string())).optional() }).safeParse(payload);
  if (!response.ok || !envelope.success || !envelope.data.success) {
    const fieldError = envelope.success ? Object.values(envelope.data.errors ?? {})[0]?.[0] : undefined;
    const message = fieldError ?? (envelope.success ? envelope.data.message : undefined) ?? "Não foi possível concluir o pagamento.";
    // Log only the provider message, never customer data or headers.
    console.error("Fruitfy request failed", response.status, message);
    throw new PaymentError(response.status, message);
  }
  return envelope.data.data;
}

const chargeSchema = z.object({
  order_id: z.string().min(1), amount: z.number(),
  pix: z.object({ code: z.string().min(1), expires_at: z.string() }),
});
export async function createPixCharge(credentials: FruitfyCredentials, body: ReturnType<typeof buildCharge>) {
  const charge = chargeSchema.parse(await requestFruitfy("/pix/charge", credentials, body));
  const expected = body.items[0]?.value;
  if (charge.amount !== expected) throw new PaymentError(502, "Valor da cobrança divergente.");
  return { orderId: charge.order_id, pixCode: charge.pix.code, expiresAt: new Date(charge.pix.expires_at).toISOString() };
}

const statusMap: Record<string, PaymentStatus> = {
  waiting_payment: "pending", pending: "pending", processing: "processing", paid: "paid", approved: "paid",
  canceled: "expired", cancelled: "expired", expired: "expired", refunded: "refunded", failed: "failed", refused: "failed",
};
export async function getOrderStatus(credentials: FruitfyCredentials, orderId: string, amount: number): Promise<PaymentStatus> {
  const order = z.object({ uuid: z.string(), status: z.string(), total_gross_amount: z.number() })
    .parse(await requestFruitfy(`/order/${encodeURIComponent(orderId)}`, credentials));
  if (order.uuid !== orderId || order.total_gross_amount !== amount) throw new PaymentError(502, "Pedido divergente.");
  return statusMap[order.status] ?? "processing";
}

const encoder = new TextEncoder();
async function signingKey(secret: string) {
  return crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}
function encode(bytes: Uint8Array) {
  return btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join(""));
}
function decode(value: string) {
  return Uint8Array.from(atob(value), (char) => char.charCodeAt(0));
}
export async function signCapability(payload: unknown, secret: string): Promise<string> {
  const data = encode(encoder.encode(JSON.stringify(payload)));
  const signature = await crypto.subtle.sign("HMAC", await signingKey(secret), encoder.encode(data));
  return `${data}.${encode(new Uint8Array(signature))}`;
}
export async function verifyCapability(token: string, secret: string): Promise<unknown> {
  const [data, signature, extra] = token.split(".");
  if (!data || !signature || extra) throw new Error("Sessão de pagamento inválida.");
  try {
    const valid = await crypto.subtle.verify("HMAC", await signingKey(secret), decode(signature), encoder.encode(data));
    if (!valid) throw new Error("Invalid signature");
    const payload: unknown = JSON.parse(new TextDecoder().decode(decode(data)));
    const expiry = z.object({ exp: z.number() }).parse(payload);
    if (expiry.exp <= Date.now()) throw new Error("Expired");
    return payload;
  } catch { throw new Error("Sessão de pagamento inválida ou expirada."); }
}
