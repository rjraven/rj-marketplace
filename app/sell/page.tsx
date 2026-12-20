import type { Metadata } from "next";
import { BadgeCheck, CreditCard, Store } from "lucide-react";

import { SellWithStripeForm } from "@/components/sell-with-stripe-form";

export const metadata: Metadata = { title: "Sell with Stripe" };

const ERRORS: Record<string, string> = {
  rate: "Too many tries. Please wait a few minutes and try again.",
  stripe: "Stripe could not continue right now. Please try again.",
};

export default async function SellPage({ searchParams }: PageProps<"/sell">) {
  const sp = await searchParams;
  const error = typeof sp.error === "string" ? ERRORS[sp.error] : undefined;
  return (
    <main className="flex-1 bg-fb-bg px-3 py-6 sm:px-4">
      <div className="mx-auto max-w-[560px]">
        <p className="text-[13px] font-semibold text-fb-text-2">Marketplace</p>
        <h1 className="text-[24px] leading-tight font-bold">Sell with Stripe</h1>
        <div className="mt-4 rounded-lg bg-white p-5 shadow-[0_1px_2px_rgba(0,0,0,0.1)]">
          <p className="text-[15px] text-fb-text">
            Connect a Stripe account to get paid for your listings. Buyers pay by card, the money goes straight to
            <b> your </b>Stripe account, and RJ&apos;s Marketplace keeps a <b>10% fee</b>.
          </p>
          <ul className="mt-4 space-y-2.5 text-[15px]">
            <li className="flex gap-2.5">
              <Store aria-hidden className="mt-0.5 size-[18px] shrink-0 text-fb-blue" />
              <span>
                Use the <b>same email</b> as on your listings. Every listing with this email gets a Buy Now button.
              </span>
            </li>
            <li className="flex gap-2.5">
              <CreditCard aria-hidden className="mt-0.5 size-[18px] shrink-0 text-fb-blue" />
              <span>Stripe asks for your details on its own secure page. This site never sees them.</span>
            </li>
            <li className="flex gap-2.5">
              <BadgeCheck aria-hidden className="mt-0.5 size-[18px] shrink-0 text-fb-blue" />
              <span>Test mode: use Stripe&apos;s test data (no real money, no real identity).</span>
            </li>
          </ul>
          <SellWithStripeForm initialError={error} />
        </div>
      </div>
    </main>
  );
}
