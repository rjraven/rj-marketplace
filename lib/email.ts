// Builds the "you have a new message" email for the seller and sends it with Resend.
// Server-only: the Resend key is read from process.env.RESEND_API_KEY (never NEXT_PUBLIC_).
import { formatPrice } from "./format";

export const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string);

export type SellerEmailInput = {
  listing: { id: string; title: string; price: number | string; seller_email: string };
  buyerEmail: string;
  message: string;
  siteUrl: string;
  /** Free Resend plan: deliver to this inbox instead of the seller (the email says so). */
  testInbox?: string | null;
};

export type EmailPayload = {
  from: string;
  to: string[];
  reply_to: string;
  subject: string;
  html: string;
  text: string;
};

export const EMAIL_FROM = "RJ's Marketplace <onboarding@resend.dev>";

export function buildSellerEmail({ listing, buyerEmail, message, siteUrl, testInbox }: SellerEmailInput): EmailPayload {
  const link = `${siteUrl.replace(/\/$/, "")}/listing/${listing.id}`;
  const title = listing.title.length > 80 ? `${listing.title.slice(0, 77)}...` : listing.title;
  const to = testInbox?.trim() || listing.seller_email;
  const testNote = testInbox?.trim()
    ? `Test mode: this email was meant for the seller (${listing.seller_email}). It was sent to the site owner because the free Resend plan can only email the owner's address.`
    : "";

  const text = [
    `New message about "${listing.title}" (${formatPrice(listing.price)})`,
    "",
    `From: ${buyerEmail}`,
    "",
    message,
    "",
    `Reply to this email to answer the buyer.`,
    `See the listing: ${link}`,
    testNote ? `\n${testNote}` : "",
  ].join("\n");

  const html = `<div style="font-family:Segoe UI,Helvetica,Arial,sans-serif;font-size:15px;color:#050505;max-width:560px">
  <p style="margin:0 0 4px;color:#65676b">RJ's Marketplace</p>
  <h2 style="margin:0 0 12px;font-size:20px">New message about “${escapeHtml(listing.title)}”</h2>
  <p style="margin:0 0 4px"><b>Price:</b> ${escapeHtml(formatPrice(listing.price))}</p>
  <p style="margin:0 0 12px"><b>From:</b> <a href="mailto:${escapeHtml(buyerEmail)}">${escapeHtml(buyerEmail)}</a></p>
  <div style="white-space:pre-wrap;background:#f0f2f5;border-radius:8px;padding:12px 14px;margin:0 0 16px">${escapeHtml(message)}</div>
  <p style="margin:0 0 16px">Just reply to this email to answer the buyer.</p>
  <p style="margin:0 0 16px"><a href="${escapeHtml(link)}" style="background:#0866ff;color:#fff;text-decoration:none;padding:9px 16px;border-radius:6px;display:inline-block">View listing</a></p>
  ${testNote ? `<p style="margin:0;color:#65676b;font-size:13px">${escapeHtml(testNote)}</p>` : ""}
</div>`;

  return {
    from: EMAIL_FROM,
    to: [to],
    reply_to: buyerEmail,
    subject: `New message about "${title}"`,
    html,
    text,
  };
}

export type SendResult = { sent: true } | { sent: false; reason: "no-key" | "error"; detail?: string };

/** Sends with the Resend REST API. Never throws; never puts the key in a result or log. */
export async function sendWithResend(payload: EmailPayload, apiKey: string | undefined, fetchImpl: typeof fetch = fetch): Promise<SendResult> {
  if (!apiKey) return { sent: false, reason: "no-key" };
  try {
    const res = await fetchImpl("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(10_000),
    });
    if (res.ok) return { sent: true };
    const body = await res.text().catch(() => "");
    return { sent: false, reason: "error", detail: `Resend HTTP ${res.status}: ${body.slice(0, 200)}` };
  } catch (e) {
    return { sent: false, reason: "error", detail: e instanceof Error ? e.name : "unknown" };
  }
}
