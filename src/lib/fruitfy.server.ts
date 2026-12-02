import { z } from "zod";
import { SHIPPING_AMOUNT, SOSA_NAME_AMOUNT, SOSA_NUMBER_AMOUNT, VITOR_ROQUE_AMOUNT, ABEL_FERREIRA_AMOUNT, SOSA_AUTOGRAPH_AMOUNT, type CheckoutInput, type PaymentStatus, type TrackingParameters, type Customer } from "./payments";

const DEFAULT_FRUITFY_PRODUCT_ID = "a35baed0-b522-4d20-866b-802a0f0868af";
export function fruitfyProductId() {
  return process.env["FRUITFY_PRODUCT_ID"]?.trim() || DEFAULT_FRUITFY_PRODUCT_ID;
}
const FRUITFY_URL = "https://api.fruitfy.io/api";

type ChargeCustomer = { customerName: string; email: string; phone: string; cpf: string };
export function buildCharge(customer: ChargeCustomer, amount: number) {
  return {
    name: customer.customerName, email: customer.email, phone: customer.phone, cpf: customer.cpf,
    amount, items: [{ id: fruitfyProductId(), value: amount, quantity: 1 }],
  };
}
export function buildShippingCharge(input: CheckoutInput) {
  const amount = SHIPPING_AMOUNT + (input.addSosaName === true ? SOSA_NAME_AMOUNT : 0) +
    (input.addSosaNumber === true ? SOSA_NUMBER_AMOUNT : 0) +
    (input.addVitorRoque === true ? VITOR_ROQUE_AMOUNT : 0) +
    (input.addAbelFerreira === true ? ABEL_FERREIRA_AMOUNT : 0) +
    (input.addSosaAutograph === true ? SOSA_AUTOGRAPH_AMOUNT : 0);
  return buildCharge(input, amount);
}

type UTMifyOrderStatus = "waiting_payment" | "paid";
function utcDate(value: string | Date): string {
  return new Date(value).toISOString().replace("T", " ").slice(0, 19);
}

/** Send order updates from the server; the UTMify API token is never exposed to the browser. */
export async function sendUtmifyOrder(input: {
  orderId: string;
  amount: number;
  createdAt: string;
  customer: Customer;
  trackingParameters: TrackingParameters;
  status: UTMifyOrderStatus;
}) {
  const apiToken = process.env["UTMIFY_API_TOKEN"]?.trim();
  const trackingKeys = Object.entries(input.trackingParameters)
    .filter(([, value]) => typeof value === "string" && value.trim())
    .map(([key]) => key);

  if (!apiToken) {
    console.error("UTMify order sync skipped", {
      reason: "missing_api_token",
      status: input.status,
      hasTracking: trackingKeys.length > 0,
      trackingKeys,
    });
    return;
  }

  const payload = {
    orderId: input.orderId,
    platform: "Fruitfy",
    paymentMethod: "pix",
    status: input.status,
    createdAt: utcDate(input.createdAt),
    approvedDate: input.status === "paid" ? utcDate(new Date()) : null,
    refundedAt: null,
    customer: {
      name: input.customer.customerName,
      email: input.customer.email,
      phone: input.customer.phone,
      document: input.customer.cpf,
      country: "BR",
    },
    products: [{
      id: fruitfyProductId(),
      name: "Pedido Desafio do Verdão",
      planId: null,
      planName: null,
      quantity: 1,
      priceInCents: input.amount,
    }],
    trackingParameters: input.trackingParameters,
    commission: {
      totalPriceInCents: input.amount,
      gatewayFeeInCents: 0,
      userCommissionInCents: input.amount,
    },
  };

  console.info("UTMify order sync started", {
    status: input.status,
    hasTracking: trackingKeys.length > 0,
    trackingKeys,
  });

  const endpoint = "https://api.utmify.com.br/api-credentials/orders";
  const normalizedTracking = {
    src: input.trackingParameters.src ?? null,
    sck: input.trackingParameters.sck ?? null,
    utm_source: input.trackingParameters.utm_source ?? null,
    utm_campaign: input.trackingParameters.utm_campaign ?? null,
    utm_medium: input.trackingParameters.utm_medium ?? null,
    utm_content: input.trackingParameters.utm_content ?? null,
    utm_term: input.trackingParameters.utm_term ?? null,
  };
  const payload = {
    orderId: input.orderId,
    platform: "Fruitfy",
    paymentMethod: "pix",
    status: input.status,
    createdAt: utcDate(input.createdAt),
    approvedDate: input.status === "paid" ? utcDate(new Date()) : null,
    refundedAt: null,
    customer: {
      name: input.customer.customerName,
      email: input.customer.email,
      phone: input.customer.phone,
      document: input.customer.cpf,
      country: "BR",
    },
    products: [{
      id: fruitfyProductId(),
      name: "Pedido Desafio do Verdão",
      planId: null,
      planName: null,
      quantity: 1,
      priceInCents: input.amount,
    }],
    trackingParameters: normalizedTracking,
    commission: {
      totalPriceInCents: input.amount,
      gatewayFeeInCents: 0,
      userCommissionInCents: input.amount,
    },
  };

  // Retry transient network/5xx failures. The same orderId makes retries
  // idempotent at UTMify and updates the existing order instead of duplicating it.
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-api-token": apiToken },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(10000),
      });
      if (response.ok) {
        console.info("UTMify order sync accepted", {
          httpStatus: response.status,
          status: input.status,
          hasTracking: trackingKeys.length > 0,
          trackingKeys,
          attempt,
        });
        return;
      }
      console.error("UTMify order sync rejected", {
        httpStatus: response.status,
        status: input.status,
        hasTracking: trackingKeys.length > 0,
        trackingKeys,
        attempt,
      });
      if (response.status < 500 || attempt === 3) return;
    } catch (error) {
      console.error("UTMify order sync request failed", {
        status: input.status,
        hasTracking: trackingKeys.length > 0,
        trackingKeys,
        attempt,
        errorType: error instanceof Error ? error.name : "UnknownError",
      });
      if (attempt === 3) return;
    }
  }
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
    method: body ? "POST" : "GET", signal: AbortSignal.timeout(20000),
    headers: { Authorization: `Bearer ${credentials.token}`, "Store-Id": credentials.storeId, Accept: "application/json", "Content-Type": "application/json", "Accept-Language": "pt_BR" },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const raw = await response.text();
  let payload: unknown;
  try { payload = JSON.parse(raw); } catch { throw new PaymentError(response.status, "O pagamento retornou uma resposta inválida."); }
  const envelope = z.object({
    success: z.boolean(), message: z.string().optional(), data: z.unknown().optional(),
    errors: z.record(z.string(), z.array(z.string())).optional(),
  }).safeParse(payload);
  if (!response.ok || !envelope.success || !envelope.data.success) {
    const body = envelope.success ? envelope.data : null;
    const fieldError = body ? Object.values(body.errors ?? {})[0]?.[0] : undefined;
    const message = fieldError ?? body?.message ?? "Não foi possível concluir o pagamento.";
    console.error("Fruitfy request failed", { status: response.status, path, message, productId: path === "/pix/charge" ? fruitfyProductId() : undefined });
    // Não presumir que todo 404 significa produto inexistente: a API também pode
    // retornar 404 por rota, loja ou recurso. Exibir a mensagem real da Fruitfy.
    throw new PaymentError(response.status, message);
  }
  if (envelope.data.data === undefined) throw new PaymentError(502, "A Fruitfy retornou uma resposta incompleta.");
  return envelope.data.data;
}

const chargeSchema = z.object({
  order_id: z.string().min(1), amount: z.number(),
  pix: z.object({ code: z.string().min(1), expires_at: z.string() }),
});
export async function createPixCharge(credentials: FruitfyCredentials, body: ReturnType<typeof buildCharge>) {
  const charge = chargeSchema.parse(await requestFruitfy("/pix/charge", credentials, body));
  if (charge.amount !== body.amount) throw new PaymentError(502, "Valor da cobrança divergente.");
  return { orderId: charge.order_id, pixCode: charge.pix.code, expiresAt: new Date(charge.pix.expires_at).toISOString() };
}

const statusMap: Record<string, PaymentStatus> = {
  waiting_payment: "pending", pending: "pending", processing: "processing", paid: "paid",
  canceled: "expired", cancelled: "expired", expired: "expired",
  refunded: "refunded", partial_refunded: "refunded", chargeback: "refunded",
  failed: "failed", refused: "failed",
};
export async function getOrderStatus(credentials: FruitfyCredentials, orderId: string, amount: number): Promise<PaymentStatus> {
  // A API pode devolver o identificador como id, uuid ou order_id e valores
  // monetários em centavos (padrão da Fruitfy) ou em reais decimais.
  const raw = await requestFruitfy(`/order/${encodeURIComponent(orderId)}`, credentials);
  const orderSchema = z.object({
    id: z.string().optional(), uuid: z.string().optional(), order_id: z.string().optional(),
    status: z.string(),
    total_gross_amount: z.union([z.number(), z.string()]).optional(),
    total_amount: z.union([z.number(), z.string()]).optional(),
    amount: z.union([z.number(), z.string()]).optional(),
  });
  const order = orderSchema.parse(raw);
  const returnedOrderIds = [order.uuid, order.order_id, order.id].filter((value): value is string => typeof value === "string");
  const idMatches = returnedOrderIds.includes(orderId);
  const rawAmount = order.total_gross_amount ?? order.total_amount ?? order.amount;
  const numericAmount = typeof rawAmount === "string" ? Number(rawAmount.replace(",", ".")) : rawAmount;
  const amountInCents = typeof numericAmount === "number" && Number.isFinite(numericAmount)
    ? (Number.isInteger(numericAmount) ? numericAmount : Math.round(numericAmount * 100))
    : null;

  // O ID é a referência principal da transação; o valor também precisa bater
  // antes de qualquer status ser considerado, especialmente "paid".
  if (!idMatches || amountInCents !== amount) {
    console.error("Fruitfy order validation mismatch", {
      idMatches,
      hasAmount: amountInCents !== null,
      expectedAmount: amount,
      returnedAmount: amountInCents,
    });
    throw new PaymentError(502, "Não foi possível validar os dados deste pedido na Fruitfy. Atualize a página ou contate o suporte.");
  }
  return statusMap[order.status.trim().toLowerCase()] ?? "processing";
}

const encoder = new TextEncoder();
async function signingKey(secret: string) {
  return crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}
function encode(bytes: Uint8Array) { return btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join("")); }
function decode(value: string) { return Uint8Array.from(atob(value), (char) => char.charCodeAt(0)); }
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