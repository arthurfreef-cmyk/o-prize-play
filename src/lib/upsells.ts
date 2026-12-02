import { z } from "zod";
import { customerSchema } from "./payments";

/** Upsell prices live here (in cents) so the server — never the browser — decides what is charged. */
export const upsellSlugs = ["upsell1", "upsell2", "upsell3", "upsell4", "upsell5"] as const;
export type UpsellSlug = (typeof upsellSlugs)[number];
export const upsellSlugSchema = z.enum(upsellSlugs);

export interface UpsellPrice { amount: number; label: string; item: string }
/** null = offer has no price yet, so it cannot be paid. */
export const upsellPrices: Record<UpsellSlug, UpsellPrice | null> = {
  upsell1: { amount: 1756, label: "R$ 17,56", item: "Diferença de frete" },
  upsell2: { amount: 2534, label: "R$ 25,34", item: "Garantia do produto" },
  upsell3: { amount: 12700, label: "R$ 127,00", item: "Camisa adicional do Palmeiras" },
  upsell4: { amount: 2534, label: "R$ 25,34", item: "Garantia da camisa adicional" },
  upsell5: { amount: 6700, label: "R$ 67,00", item: "4 ingressos virtuais" },
};

export function isUpsellSlug(value: string): value is UpsellSlug {
  return (upsellSlugs as readonly string[]).includes(value);
}

export const upsellCheckoutInputSchema = customerSchema.extend({ offer: upsellSlugSchema });
export type UpsellCheckoutInput = z.infer<typeof upsellCheckoutInputSchema>;
export const upsellIntentSchema = upsellCheckoutInputSchema.extend({ kind: z.literal("upsell"), key: z.string().uuid(), exp: z.number() });
export const upsellReceiptSchema = z.object({ kind: z.literal("upsell-receipt"), id: z.string().min(1).max(200), amount: z.number().int().positive(), exp: z.number() });
