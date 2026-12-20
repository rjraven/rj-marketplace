// SERVER ONLY. Importing this from a browser component fails the build ("server-only").
import "server-only";

import Stripe from "stripe";

import { checkStripeSecretKey } from "@/lib/payments";

let client: Stripe | null = null;

export class PaymentsUnavailableError extends Error {}

/** The Stripe client for this marketplace (the platform). Test mode only: refuses live keys. */
export function getStripe(): Stripe {
  const key = process.env.STRIPE_SECRET_KEY;
  const check = checkStripeSecretKey(key);
  if (!check.ok) throw new PaymentsUnavailableError(`Stripe is not set up (${check.reason}).`);
  client ??= new Stripe(key as string, { appInfo: { name: "RJ's Marketplace" }, maxNetworkRetries: 1, timeout: 20_000 });
  return client;
}

export const paymentsConfigured = () => checkStripeSecretKey(process.env.STRIPE_SECRET_KEY).ok;
