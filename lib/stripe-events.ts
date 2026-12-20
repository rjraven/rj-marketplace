// Turns Stripe webhook events into database changes (pure logic + a small "store" interface,
// so it can be tested without Stripe or Supabase).
import { isUuid } from "./validation";

export type PaidOrder = {
  stripeSessionId: string;
  listingId: string;
  stripeAccountId: string;
  amountTotal: number; // minor units
  applicationFee: number; // minor units
  currency: string;
  buyerEmail: string | null;
};

export interface PaymentStore {
  /** Saves the order and marks the listing sold. Returns false if this session was already saved. */
  recordPaidOrder(order: PaidOrder): Promise<boolean>;
  /** account.updated: keep charges_enabled in step with Stripe. */
  setChargesEnabled(stripeAccountId: string, chargesEnabled: boolean): Promise<void>;
}

type SessionLike = {
  id?: string;
  object?: string;
  payment_status?: string | null;
  status?: string | null;
  amount_total?: number | null;
  currency?: string | null;
  metadata?: Record<string, string> | null;
  customer_details?: { email?: string | null } | null;
  customer_email?: string | null;
};

/** Reads a paid Checkout Session we created. Returns null if it is not paid or not ours. */
export function orderFromSession(session: SessionLike, stripeAccountId: string | null | undefined): PaidOrder | null {
  if (!session?.id || !session.id.startsWith("cs_")) return null;
  if (session.payment_status !== "paid") return null;
  const listingId = session.metadata?.listing_id;
  if (!isUuid(listingId)) return null;
  const account = stripeAccountId || session.metadata?.stripe_account_id;
  if (!account || !account.startsWith("acct_")) return null;
  const amount = Number(session.amount_total ?? 0);
  const fee = Number(session.metadata?.application_fee ?? 0);
  return {
    stripeSessionId: session.id,
    listingId: listingId.toLowerCase(),
    stripeAccountId: account,
    amountTotal: Number.isInteger(amount) && amount >= 0 ? amount : 0,
    applicationFee: Number.isInteger(fee) && fee >= 0 ? fee : 0,
    currency: (session.currency ?? "php").toLowerCase(),
    buyerEmail: session.customer_details?.email ?? session.customer_email ?? null,
  };
}

export type EventLike = {
  id: string;
  type: string;
  account?: string | null;
  data: { object: unknown };
};

export type HandleResult =
  | { action: "order-created"; listingId: string }
  | { action: "order-already-recorded"; listingId: string }
  | { action: "seller-updated"; account: string; chargesEnabled: boolean }
  | { action: "ignored"; reason: string };

export async function handleStripeEvent(event: EventLike, store: PaymentStore): Promise<HandleResult> {
  switch (event.type) {
    case "checkout.session.completed":
    case "checkout.session.async_payment_succeeded": {
      const order = orderFromSession(event.data.object as SessionLike, event.account);
      if (!order) return { action: "ignored", reason: "session not paid or not from this marketplace" };
      const created = await store.recordPaidOrder(order);
      return { action: created ? "order-created" : "order-already-recorded", listingId: order.listingId };
    }
    case "account.updated": {
      const acct = event.data.object as { id?: string; charges_enabled?: boolean };
      if (!acct?.id?.startsWith("acct_")) return { action: "ignored", reason: "no account id" };
      await store.setChargesEnabled(acct.id, !!acct.charges_enabled);
      return { action: "seller-updated", account: acct.id, chargesEnabled: !!acct.charges_enabled };
    }
    default:
      return { action: "ignored", reason: `event ${event.type} not used` };
  }
}
