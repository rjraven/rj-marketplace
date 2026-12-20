// POST /api/stripe/webhook  — Stripe CONNECT webhook endpoint.
// Verifies the signature (STRIPE_WEBHOOK_SECRET) on the RAW body, then:
//   checkout.session.completed -> save the order (once per session) + mark the listing Sold
//   account.updated            -> update the seller's charges_enabled
import { NextResponse, type NextRequest } from "next/server";

import { handleStripeEvent } from "@/lib/stripe-events";
import { paymentStore } from "@/lib/server/payments-db";
import { getStripe } from "@/lib/server/stripe";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  const signature = req.headers.get("stripe-signature");
  if (!secret || !signature) return NextResponse.json({ error: "Missing signature." }, { status: 400 });

  const raw = await req.text(); // raw body: needed for the signature check
  let event;
  try {
    event = getStripe().webhooks.constructEvent(raw, signature, secret);
  } catch {
    return NextResponse.json({ error: "Invalid signature." }, { status: 400 });
  }

  try {
    const result = await handleStripeEvent(event, paymentStore);
    console.log(`[webhook] ${event.type} ${event.id}: ${result.action}`);
    return NextResponse.json({ received: true, action: result.action });
  } catch (e) {
    // 500 makes Stripe retry later (safe: saving an order is idempotent).
    console.error(`[webhook] ${event.type} ${event.id} failed:`, e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "Could not process the event." }, { status: 500 });
  }
}
