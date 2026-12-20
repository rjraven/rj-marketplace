import type { Metadata } from "next";
import Link from "next/link";
import { CircleCheck } from "lucide-react";

import { formatMinor, isCheckoutSessionId } from "@/lib/payments";
import { orderFromSession } from "@/lib/stripe-events";
import { findSellerByEmail, getListingForCheckout, recordPaidOrder } from "@/lib/server/payments-db";
import { getStripe } from "@/lib/server/stripe";
import { isUuid } from "@/lib/validation";

export const metadata: Metadata = { title: "Payment" };
export const dynamic = "force-dynamic";

/**
 * /success?session_id=cs_test_...&listing=<id>
 * The server reads the Checkout Session from Stripe (on the seller's connected account) and
 * shows the receipt. It also records the order with the same idempotent function as the
 * webhook, so the page is right even if the webhook arrives a few seconds later.
 */
export default async function SuccessPage({ searchParams }: PageProps<"/success">) {
  const sp = await searchParams;
  const sessionId = typeof sp.session_id === "string" ? sp.session_id : "";
  const listingId = typeof sp.listing === "string" ? sp.listing.toLowerCase() : "";

  let receipt: null | {
    title: string;
    listingId: string;
    amount: string;
    fee: string;
    sellerGets: string;
    currency: string;
    original?: string;
  } = null;
  let paid = false;

  if (isCheckoutSessionId(sessionId) && isUuid(listingId)) {
    try {
      const listing = await getListingForCheckout(listingId);
      const seller = listing ? await findSellerByEmail(listing.seller_email) : null;
      if (listing && seller) {
        const session = await getStripe().checkout.sessions.retrieve(sessionId, {}, { stripeAccount: seller.stripe_account_id });
        if (session.metadata?.listing_id === listing.id) {
          const order = orderFromSession(session, seller.stripe_account_id);
          if (order) {
            paid = true;
            await recordPaidOrder(order); // idempotent (same as the webhook)
            const original = session.metadata?.original_php_minor;
            receipt = {
              title: listing.title,
              listingId: listing.id,
              amount: formatMinor(order.amountTotal, order.currency),
              fee: formatMinor(order.applicationFee, order.currency),
              sellerGets: formatMinor(order.amountTotal - order.applicationFee, order.currency),
              currency: order.currency.toUpperCase(),
              ...(original ? { original: formatMinor(Number(original), "php") } : {}),
            };
          }
        }
      }
    } catch (e) {
      console.error("[success]", e instanceof Error ? e.message : e);
    }
  }

  return (
    <main className="flex-1 bg-fb-bg px-3 py-10 sm:px-4">
      <div className="mx-auto max-w-[520px] rounded-lg bg-white p-6 shadow-[0_1px_2px_rgba(0,0,0,0.1)]">
        {paid && receipt ? (
          <>
            <div className="text-center">
              <CircleCheck aria-hidden className="mx-auto size-12 text-fb-green" />
              <h1 className="mt-3 text-[24px] font-bold">Payment successful</h1>
              <p className="mt-1 text-fb-text-2">Thank you! The seller has been paid through Stripe (test mode).</p>
            </div>
            <dl className="mt-6 divide-y divide-fb-divider/60 rounded-lg border border-fb-divider/70 text-[15px]">
              <Row label="Item" value={receipt.title} strong />
              <Row label="Amount paid" value={receipt.amount} strong />
              <Row label="Platform fee (10%)" value={receipt.fee} />
              <Row label="Seller receives" value={receipt.sellerGets} />
            </dl>
            {receipt.original && (
              <p className="mt-3 rounded-md bg-amber-50 px-3 py-2 text-[13px] text-amber-900">
                Charged in {receipt.currency} because the Stripe sandbox did not accept PHP. Listed price: {receipt.original}.
              </p>
            )}
            <p className="mt-3 text-[13px] text-fb-text-2">Seller receives = amount paid minus the 10% platform fee (before Stripe&apos;s own processing fee).</p>
            <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:justify-center">
              <Link href={`/listing/${receipt.listingId}`} className="focus-ring rounded-md bg-fb-bg px-4 py-2 text-center font-semibold hover:bg-[#e4e6eb]">
                View the listing
              </Link>
              <Link href="/" className="focus-ring rounded-md bg-fb-blue px-4 py-2 text-center font-semibold text-white hover:bg-fb-blue-hover">
                Back to Marketplace
              </Link>
            </div>
          </>
        ) : (
          <div className="text-center">
            <h1 className="text-[22px] font-bold">We could not confirm this payment</h1>
            <p className="mt-2 text-fb-text-2">If you were charged, the order will still be saved when Stripe tells us. Please check again in a minute.</p>
            <Link href="/" className="focus-ring mt-5 inline-block rounded-md bg-fb-blue px-4 py-2 font-semibold text-white">
              Back to Marketplace
            </Link>
          </div>
        )}
      </div>
    </main>
  );
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-4 px-4 py-3">
      <dt className="text-fb-text-2">{label}</dt>
      <dd className={strong ? "text-right font-semibold" : "text-right"}>{value}</dd>
    </div>
  );
}
