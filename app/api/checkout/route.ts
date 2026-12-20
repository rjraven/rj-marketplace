// POST /api/checkout  (form field: listingId)  -> 303 to Stripe Checkout
//
// DIRECT CHARGE on the seller's connected account (Stripe-Account header) with a 10%
// application fee for the platform. The price comes from the DATABASE, never from the browser.
import { NextResponse, type NextRequest } from "next/server";

import { buildCharge, DEFAULT_PHP_PER_USD, isCurrencyError, MIN_CHARGE_MINOR, toMinorUnits, type Charge } from "@/lib/payments";
import { createRateLimiter } from "@/lib/rate-limit";
import { findSellerByEmail, getListingForCheckout } from "@/lib/server/payments-db";
import { clientIp, sameOrigin } from "@/lib/server/request";
import { getStripe, PaymentsUnavailableError } from "@/lib/server/stripe";
import { getSupabaseAdmin } from "@/lib/server/supabase-admin";
import { isUuid } from "@/lib/validation";

export const dynamic = "force-dynamic";

const limiter = createRateLimiter(10, 10 * 60 * 1000); // 10 checkouts per visitor per 10 minutes

export async function POST(req: NextRequest) {
  const form = await req.formData().catch(() => null);
  const listingId = String(form?.get("listingId") ?? "").toLowerCase();
  const back = (code: string) =>
    NextResponse.redirect(new URL(isUuid(listingId) ? `/listing/${listingId}?checkout=${code}` : "/", req.url), 303);

  if (!sameOrigin(req)) return back("error");
  if (!isUuid(listingId)) return back("error");
  if (!limiter.hit(`checkout|${clientIp(req)}`).ok) return back("rate");
  if (!getSupabaseAdmin()) return back("not-set-up");

  try {
    const listing = await getListingForCheckout(listingId);
    if (!listing) return back("error");
    if (listing.status === "sold") return back("sold");
    if (toMinorUnits(listing.price) < MIN_CHARGE_MINOR.php) return back("not-set-up");

    const seller = await findSellerByEmail(listing.seller_email);
    if (!seller?.charges_enabled) return back("not-set-up");

    const stripe = getStripe();
    // Double-check with Stripe that the seller can really take payments.
    const account = await stripe.accounts.retrieve(seller.stripe_account_id);
    if (!account.charges_enabled) return back("not-set-up");

    const origin = req.nextUrl.origin;
    const rate = Number(process.env.PHP_PER_USD) > 0 ? Number(process.env.PHP_PER_USD) : DEFAULT_PHP_PER_USD;
    const image = listing.image_url?.startsWith("https://") ? [listing.image_url] : undefined;

    const create = (charge: Charge) =>
      stripe.checkout.sessions.create(
        {
          mode: "payment",
          line_items: [
            {
              quantity: 1,
              price_data: {
                currency: charge.currency,
                unit_amount: charge.amount,
                product_data: {
                  name: listing.title.slice(0, 250),
                  ...(image ? { images: image } : {}),
                  ...(charge.convertedFromPhp
                    ? { description: `Listed at ₱${(charge.convertedFromPhp / 100).toLocaleString("en-PH")} (charged in USD in test mode)` }
                    : {}),
                },
              },
            },
          ],
          payment_intent_data: {
            application_fee_amount: charge.fee,
            metadata: { listing_id: listing.id },
          },
          metadata: {
            listing_id: listing.id,
            application_fee: String(charge.fee),
            ...(charge.convertedFromPhp ? { original_php_minor: String(charge.convertedFromPhp) } : {}),
          },
          success_url: `${origin}/success?session_id={CHECKOUT_SESSION_ID}&listing=${listing.id}`,
          cancel_url: `${origin}/listing/${listing.id}?checkout=cancelled`,
        },
        { stripeAccount: seller.stripe_account_id }, // DIRECT CHARGE on the seller's account
      );

    let session;
    try {
      session = await create(buildCharge(listing.price, "php", rate));
    } catch (e) {
      if (!isCurrencyError(e)) throw e;
      console.warn("[checkout] PHP refused by Stripe, using USD:", e instanceof Error ? e.message : e);
      session = await create(buildCharge(listing.price, "usd", rate));
    }
    if (!session.url) return back("error");
    return NextResponse.redirect(session.url, 303);
  } catch (e) {
    if (e instanceof PaymentsUnavailableError) return back("not-set-up");
    console.error("[checkout]", e instanceof Error ? e.message : e);
    return back("error");
  }
}
