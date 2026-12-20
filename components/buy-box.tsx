import { CircleAlert, Lock } from "lucide-react";

import type { PurchaseState } from "@/lib/payments";

const CHECKOUT_MESSAGES: Record<string, string> = {
  cancelled: "Checkout was cancelled. You were not charged.",
  sold: "Sorry, this item was just sold.",
  "not-set-up": "This seller can't take payments yet.",
  rate: "Too many checkout tries. Please wait a few minutes.",
  error: "We could not start the checkout. Please try again.",
};

/** Under the price on the listing page: Buy Now, SOLD, or "Seller hasn't set up payments yet". */
export function BuyBox({ listingId, state, checkout }: { listingId: string; state: PurchaseState; checkout?: string }) {
  const message = checkout ? CHECKOUT_MESSAGES[checkout] : undefined;
  return (
    <div className="mt-3">
      {message && (
        <p role="status" className="mb-2 rounded-md bg-amber-50 px-3 py-2 text-[13px] text-amber-900">
          {message}
        </p>
      )}
      {state === "buy" ? (
        <form action="/api/checkout" method="post">
          <input type="hidden" name="listingId" value={listingId} />
          <button
            type="submit"
            className="focus-ring inline-flex h-10 w-full items-center justify-center rounded-md bg-fb-blue text-[15px] font-semibold text-white hover:bg-fb-blue-hover"
          >
            Buy Now
          </button>
          <p className="mt-1.5 flex items-center justify-center gap-1.5 text-[13px] text-fb-text-2">
            <Lock aria-hidden className="size-3.5" /> Secure checkout by Stripe (test mode)
          </p>
        </form>
      ) : state === "sold" ? (
        <p className="rounded-md bg-fb-bg px-3 py-2 text-[14px] text-fb-text-2">This item has been sold. You can still message the seller.</p>
      ) : state === "free" ? (
        <p className="text-[15px] text-fb-text-2">This item is free — message the seller to pick it up.</p>
      ) : (
        <p className="flex items-center gap-2 rounded-md bg-fb-bg px-3 py-2 text-[14px] text-fb-text-2">
          <CircleAlert aria-hidden className="size-4 shrink-0" /> Seller hasn&apos;t set up payments yet
        </p>
      )}
    </div>
  );
}
