import { z } from "zod";

export const SHIPPING_AMOUNT = 3782;
export const SOSA_NAME_AMOUNT = 1000;
export const SOSA_NUMBER_AMOUNT = 1000;
export const VITOR_ROQUE_AMOUNT = 1000;
export const ABEL_FERREIRA_AMOUNT = 1000;
export const SOSA_AUTOGRAPH_AMOUNT = 1000;
export const SHIPPING_LABEL = "R$ 37,82";
export const shirtSizes = ["P", "M", "G", "GG", "G1"] as const;

export function isValidCpf(value: string): boolean {
  const d = value.replace(/\D/g, "");
  if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false;
  const digit = (len: number) => {
    let sum = 0;
    for (let i = 0; i < len; i++) sum += Number(d[i]) * (len + 1 - i);
    const rest = (sum * 10) % 11;
    return rest === 10 ? 0 : rest;
  };
  return digit(9) === Number(d[9]) && digit(10) === Number(d[10]);
}
export const customerSchema = z.object({
  customerName: z.string().trim().min(3).max(120),
  email: z.string().trim().email().max(160),
  phone: z.string().transform((v) => v.replace(/\D/g, "")).pipe(z.string().min(10).max(13)),
  cpf: z.string().transform((v) => v.replace(/\D/g, "")).refine(isValidCpf, "CPF inválido"),
});
export type Customer = z.infer<typeof customerSchema>;
export const trackingParametersSchema = z.object({
  src: z.string().nullable(),
  sck: z.string().nullable(),
  utm_source: z.string().nullable(),
  utm_campaign: z.string().nullable(),
  utm_medium: z.string().nullable(),
  utm_content: z.string().nullable(),
  utm_term: z.string().nullable(),
});
export type TrackingParameters = z.infer<typeof trackingParametersSchema>;

export const checkoutInputSchema = customerSchema.extend({
  prizeId: z.union([z.literal(0), z.literal(2), z.literal(3), z.literal(4)]),
  size: z.enum(shirtSizes),
  addSosaName: z.boolean().optional(),
  addSosaNumber: z.boolean().optional(),
  addVitorRoque: z.boolean().optional(),
  addAbelFerreira: z.boolean().optional(),
  addSosaAutograph: z.boolean().optional(),
  trackingParameters: trackingParametersSchema.optional(),
});
export const paymentStatusSchema = z.enum(["pending", "processing", "paid", "failed", "expired", "refunded"]);
export const paymentSchema = z.object({ token: z.string(), pixCode: z.string().min(1), expiresAt: z.string().datetime(), status: paymentStatusSchema });
export type CheckoutInput = z.infer<typeof checkoutInputSchema>;
export type PixPayment = z.infer<typeof paymentSchema>;
export type PaymentStatus = z.infer<typeof paymentStatusSchema>;
export type PaymentResult<T> = { ok: true; data: T } | { ok: false; error: string; status: number };
export const intentSchema = checkoutInputSchema.extend({ kind: z.literal("checkout"), key: z.string().uuid(), exp: z.number() });
export const receiptSchema = z.object({
  kind: z.literal("receipt"),
  id: z.string().min(1).max(200),
  amount: z.number().int().positive(),
  exp: z.number(),
  createdAt: z.string().datetime(),
  checkoutKey: z.string().uuid(),
  trackingParameters: trackingParametersSchema,
  customer: customerSchema.optional(),
});