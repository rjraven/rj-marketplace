import type { Metadata } from "next";
import Link from "next/link";
import { CircleCheck, Clock } from "lucide-react";

import { buildHref } from "@/lib/search";
import { findSellerById, setChargesEnabled } from "@/lib/server/payments-db";
import { getStripe } from "@/lib/server/stripe";
import { isUuid } from "@/lib/validation";

export const metadata: Metadata = { title: "Stripe onboarding" };
export const dynamic = "force-dynamic";

/** Stripe sends the seller back here. We ask Stripe for the account and save charges_enabled. */
export default async function SellReturnPage({ searchParams }: PageProps<"/sell/return">) {
  const sp = await searchParams;
  const id = typeof sp.seller === "string" ? sp.seller : "";

  let state: "ready" | "pending" | "error" = "error";
  let email = "";
  let needsMore = false;
  if (isUuid(id)) {
    try {
      const seller = await findSellerById(id);
      if (seller) {
        const account = await getStripe().accounts.retrieve(seller.stripe_account_id);
        await setChargesEnabled(seller.stripe_account_id, !!account.charges_enabled);
        email = seller.email;
        state = account.charges_enabled ? "ready" : "pending";
        needsMore = !account.details_submitted || (account.requirements?.currently_due?.length ?? 0) > 0;
      }
    } catch (e) {
      console.error("[sell/return]", e instanceof Error ? e.message : e);
    }
  }

  return (
    <main className="flex-1 bg-fb-bg px-3 py-10 sm:px-4">
      <div className="mx-auto max-w-[520px] rounded-lg bg-white p-6 text-center shadow-[0_1px_2px_rgba(0,0,0,0.1)]">
        {state === "ready" ? (
          <>
            <CircleCheck aria-hidden className="mx-auto size-12 text-fb-green" />
            <h1 className="mt-3 text-[22px] font-bold">You&apos;re ready to sell!</h1>
            <p className="mt-2 text-fb-text-2">
              Stripe payments are on for <b className="text-fb-text">{email}</b>. Every listing with this seller email now
              shows a <b className="text-fb-text">Buy Now</b> button.
            </p>
            <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:justify-center">
              <Link href="/create" className="focus-ring rounded-md bg-fb-blue px-4 py-2 font-semibold text-white hover:bg-fb-blue-hover">
                Create a listing
              </Link>
              <Link href={buildHref({ q: "" })} className="focus-ring rounded-md bg-fb-bg px-4 py-2 font-semibold hover:bg-[#e4e6eb]">
                Go to Marketplace
              </Link>
            </div>
          </>
        ) : state === "pending" ? (
          <>
            <Clock aria-hidden className="mx-auto size-12 text-amber-500" />
            <h1 className="mt-3 text-[22px] font-bold">Almost there</h1>
            <p className="mt-2 text-fb-text-2">
              {needsMore
                ? "Stripe still needs a few details before you can take payments."
                : "Stripe is checking your details. This can take a minute; refresh this page to check again."}
            </p>
            <a
              href={`/api/stripe/connect?seller=${id}`}
              className="focus-ring mt-5 inline-block rounded-md bg-[#635bff] px-4 py-2 font-semibold text-white hover:bg-[#5249e0]"
            >
              Continue with Stripe
            </a>
          </>
        ) : (
          <>
            <h1 className="text-[22px] font-bold">We could not check your Stripe account</h1>
            <p className="mt-2 text-fb-text-2">Please start again from the Sell with Stripe page.</p>
            <Link href="/sell" className="focus-ring mt-5 inline-block rounded-md bg-fb-blue px-4 py-2 font-semibold text-white">
              Sell with Stripe
            </Link>
          </>
        )}
      </div>
    </main>
  );
}
