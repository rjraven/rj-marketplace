// POST /api/messages  { listingId, buyerEmail, message }
//
// 1. checks the input and a simple rate limit (3 per buyer + listing per 10 minutes),
// 2. saves the message in Supabase (public anon key; the database trigger copies the
//    seller's email from the listing and enforces the same rate limit again),
// 3. emails the seller with Resend (reply-to = the buyer). The Resend key is read on the
//    server only. If the key is missing or Resend fails, the message is still saved.
import { NextResponse, type NextRequest } from "next/server";

import { buildSellerEmail, sendWithResend } from "@/lib/email";
import { createRateLimiter, messageKey } from "@/lib/rate-limit";
import { getSupabase } from "@/lib/supabase";
import { validateMessage } from "@/lib/validation";

export const dynamic = "force-dynamic";

const limiter = createRateLimiter();
const MAX_BODY_BYTES = 8 * 1024;

const json = (body: unknown, status = 200, headers?: HeadersInit) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "no-store", ...headers } });

export async function POST(req: NextRequest) {
  // Only accept requests from this site's own pages.
  const origin = req.headers.get("origin");
  if (origin && origin !== req.nextUrl.origin) return json({ error: "Not allowed." }, 403);
  if (!req.headers.get("content-type")?.includes("application/json")) return json({ error: "Send JSON." }, 415);

  const raw = await req.text();
  if (raw.length > MAX_BODY_BYTES) return json({ error: "That message is too long." }, 413);
  let body: Record<string, unknown>;
  try {
    body = JSON.parse(raw);
  } catch {
    return json({ error: "Bad request." }, 400);
  }
  if (!body || typeof body !== "object") return json({ error: "Bad request." }, 400);

  const check = validateMessage({ listingId: body.listingId, buyerEmail: body.buyerEmail, message: body.message });
  if (!check.ok) {
    return json({ error: "Please fix the highlighted fields.", errors: { buyerEmail: check.errors.buyerEmail, message: check.errors.message, form: check.errors.listingId } }, 400);
  }
  const { listing_id, buyer_email, message } = check.data;

  const limit = limiter.hit(messageKey(buyer_email, listing_id));
  if (!limit.ok) {
    return json(
      { error: "You have sent 3 messages about this listing in the last 10 minutes. Please wait a bit before sending more." },
      429,
      { "Retry-After": String(limit.retryAfterSeconds) },
    );
  }

  const supabase = getSupabase();
  if (!supabase) return json({ error: "The database is not connected yet." }, 503);

  // Save first. (No .select(): visitors are not allowed to read messages back.)
  const saved = await supabase.from("messages").insert({ listing_id, buyer_email, message });
  if (saved.error) {
    const code = saved.error.code ?? "";
    if (code === "PT429" || /too many messages/i.test(saved.error.message))
      return json({ error: "You have sent 3 messages about this listing in the last 10 minutes. Please wait a bit before sending more." }, 429);
    if (code === "23503" || /does not exist/i.test(saved.error.message)) return json({ error: "This listing is no longer available." }, 404);
    console.error("[messages] save failed:", code, saved.error.message);
    return json({ error: "Your message could not be sent. Please try again." }, 500);
  }

  // Then email the seller (best effort — never blocks or breaks the saved message).
  let emailed = false;
  const apiKey = process.env.RESEND_API_KEY;
  if (apiKey) {
    const { data: listing } = await supabase.from("listings").select("id,title,price,seller_email").eq("id", listing_id).maybeSingle();
    if (listing) {
      const payload = buildSellerEmail({
        listing,
        buyerEmail: buyer_email,
        message,
        siteUrl: req.nextUrl.origin,
        testInbox: process.env.EMAIL_TEST_INBOX,
      });
      const result = await sendWithResend(payload, apiKey);
      emailed = result.sent;
      if (!result.sent) console.error("[messages] email not sent:", result.reason, result.detail ?? "");
    }
  }

  return json({ ok: true, emailed }, 201);
}
