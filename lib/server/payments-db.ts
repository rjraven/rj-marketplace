// SERVER ONLY. Database reads/writes for payments (sellers, orders, listing status).
import "server-only";

import type { PaidOrder, PaymentStore } from "@/lib/stripe-events";
import { getSupabase } from "@/lib/supabase";

import { getSupabaseAdmin } from "./supabase-admin";

export type Seller = { id: string; email: string; stripe_account_id: string; charges_enabled: boolean };

function db() {
  const admin = getSupabaseAdmin();
  if (!admin) throw new Error("SUPABASE_SERVICE_ROLE_KEY is not set on the server.");
  return admin;
}

const SELLER_COLUMNS = "id,email,stripe_account_id,charges_enabled";

export async function findSellerByEmail(email: string): Promise<Seller | null> {
  const { data, error } = await db().from("sellers").select(SELLER_COLUMNS).eq("email", email.toLowerCase()).maybeSingle();
  if (error) throw new Error(`sellers lookup failed: ${error.message}`);
  return data as Seller | null;
}

export async function findSellerById(id: string): Promise<Seller | null> {
  const { data, error } = await db().from("sellers").select(SELLER_COLUMNS).eq("id", id).maybeSingle();
  if (error) throw new Error(`sellers lookup failed: ${error.message}`);
  return data as Seller | null;
}

/** Saves a new seller. If two requests race, the first one wins and is returned. */
export async function insertSeller(email: string, stripeAccountId: string): Promise<Seller> {
  const { error } = await db()
    .from("sellers")
    .upsert({ email: email.toLowerCase(), stripe_account_id: stripeAccountId }, { onConflict: "email", ignoreDuplicates: true });
  if (error) throw new Error(`sellers insert failed: ${error.message}`);
  const seller = await findSellerByEmail(email);
  if (!seller) throw new Error("seller not saved");
  return seller;
}

export async function setChargesEnabled(stripeAccountId: string, chargesEnabled: boolean): Promise<void> {
  const { error } = await db().from("sellers").update({ charges_enabled: chargesEnabled }).eq("stripe_account_id", stripeAccountId);
  if (error) throw new Error(`sellers update failed: ${error.message}`);
}

export type CheckoutListing = { id: string; title: string; price: number; status: string; seller_email: string; image_url: string | null };

export async function getListingForCheckout(id: string): Promise<CheckoutListing | null> {
  const { data, error } = await db().from("listings").select("id,title,price,status,seller_email,image_url").eq("id", id).maybeSingle();
  if (error) throw new Error(`listing lookup failed: ${error.message}`);
  return data ? ({ ...data, price: Number(data.price) } as CheckoutListing) : null;
}

export async function recordPaidOrder(o: PaidOrder): Promise<boolean> {
  const { data, error } = await db().rpc("record_paid_order", {
    p_stripe_session_id: o.stripeSessionId,
    p_listing_id: o.listingId,
    p_stripe_account_id: o.stripeAccountId,
    p_amount_total: o.amountTotal,
    p_application_fee: o.applicationFee,
    p_currency: o.currency,
    p_buyer_email: o.buyerEmail,
  });
  if (error) throw new Error(`record_paid_order failed: ${error.message}`);
  return data === true;
}

export const paymentStore: PaymentStore = { recordPaidOrder, setChargesEnabled };

/** Public answer (anon key): which listings can be bought right now. Only true/false per listing. */
export async function getPurchasable(ids: string[]): Promise<Record<string, boolean>> {
  const supabase = getSupabase();
  if (!supabase || ids.length === 0) return {};
  const { data, error } = await supabase.rpc("listing_purchasable", { listing_ids: ids });
  if (error || !Array.isArray(data)) return {};
  return Object.fromEntries((data as { listing_id: string; purchasable: boolean }[]).map((r) => [r.listing_id, r.purchasable]));
}
