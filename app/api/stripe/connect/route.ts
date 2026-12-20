// Seller onboarding with Stripe Connect (Standard accounts), no login.
//
// POST /api/stripe/connect   { email }        -> { url }  (Stripe's hosted onboarding page)
// GET  /api/stripe/connect?seller=<uuid>       -> 303 to a fresh onboarding link (Stripe "refresh_url")
import { NextResponse, type NextRequest } from "next/server";

import { createRateLimiter } from "@/lib/rate-limit";
import { findSellerByEmail, findSellerById, insertSeller, type Seller } from "@/lib/server/payments-db";
import { clientIp, sameOrigin } from "@/lib/server/request";
import { getStripe, PaymentsUnavailableError } from "@/lib/server/stripe";
import { getSupabaseAdmin } from "@/lib/server/supabase-admin";
import { isUuid, isValidEmail } from "@/lib/validation";

export const dynamic = "force-dynamic";

const limiter = createRateLimiter(6, 10 * 60 * 1000); // 6 tries per visitor per 10 minutes

const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

async function onboardingLink(seller: Seller, origin: string): Promise<string> {
  const link = await getStripe().accountLinks.create({
    account: seller.stripe_account_id,
    type: "account_onboarding",
    refresh_url: `${origin}/api/stripe/connect?seller=${seller.id}`,
    return_url: `${origin}/sell/return?seller=${seller.id}`,
  });
  return link.url;
}

function unavailable(e: unknown) {
  if (e instanceof PaymentsUnavailableError) return json({ error: "Payments are not set up on this site yet." }, 503);
  console.error("[connect]", e instanceof Error ? e.message : e);
  return json({ error: "Stripe could not start onboarding right now. Please try again in a minute." }, 502);
}

export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return json({ error: "Not allowed." }, 403);
  if (!limiter.hit(`connect|${clientIp(req)}`).ok) return json({ error: "Too many tries. Please wait a few minutes." }, 429);
  if (!getSupabaseAdmin()) return json({ error: "Payments are not set up on this site yet." }, 503);

  const body = (await req.json().catch(() => null)) as { email?: unknown } | null;
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  if (!isValidEmail(email)) return json({ error: "That email does not look right (example: you@gmail.com)." }, 400);

  try {
    // Reuse the Stripe account if this email already started onboarding.
    let seller = await findSellerByEmail(email);
    if (!seller) {
      const account = await getStripe().accounts.create({
        type: "standard",
        email,
        metadata: { marketplace: "rj-marketplace" },
      });
      seller = await insertSeller(email, account.id);
    }
    return json({ url: await onboardingLink(seller, req.nextUrl.origin) });
  } catch (e) {
    return unavailable(e);
  }
}

export async function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("seller");
  if (!isUuid(id)) return NextResponse.redirect(new URL("/sell", req.url), 303);
  if (!limiter.hit(`connect|${clientIp(req)}`).ok) return NextResponse.redirect(new URL("/sell?error=rate", req.url), 303);
  try {
    const seller = await findSellerById(id);
    if (!seller) return NextResponse.redirect(new URL("/sell", req.url), 303);
    return NextResponse.redirect(await onboardingLink(seller, req.nextUrl.origin), 303);
  } catch (e) {
    console.error("[connect refresh]", e instanceof Error ? e.message : e);
    return NextResponse.redirect(new URL("/sell?error=stripe", req.url), 303);
  }
}
