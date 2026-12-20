import { describe, expect, it, vi } from "vitest";
import { buildSellerEmail, escapeHtml, sendWithResend } from "./email";
import { createRateLimiter, messageKey } from "./rate-limit";

const listing = { id: "3f2b8c1e-4d5a-4b6c-9d7e-1a2b3c4d5e6f", title: "Acoustic guitar", price: 3500, seller_email: "seller1@example.com" };

describe("seller email", () => {
  it("goes to the seller, reply-to the buyer", () => {
    const e = buildSellerEmail({ listing, buyerEmail: "buyer@mail.com", message: "Still available?", siteUrl: "https://x.vercel.app/" });
    expect(e.to).toEqual(["seller1@example.com"]);
    expect(e.reply_to).toBe("buyer@mail.com");
    expect(e.subject).toBe('New message about "Acoustic guitar"');
    expect(e.text).toContain("https://x.vercel.app/listing/" + listing.id);
    expect(e.text).toContain("₱3,500");
  });
  it("escapes HTML so a message cannot inject markup", () => {
    const e = buildSellerEmail({ listing, buyerEmail: "b@m.co", message: '<script>alert("x")</script>', siteUrl: "https://x" });
    expect(e.html).not.toContain("<script>");
    expect(e.html).toContain("&lt;script&gt;");
    expect(escapeHtml(`<a href="x">'&'</a>`)).toBe("&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;");
  });
  it("test inbox mode sends to the owner and says who it was for", () => {
    const e = buildSellerEmail({ listing, buyerEmail: "b@m.co", message: "hi", siteUrl: "https://x", testInbox: "owner@gmail.com" });
    expect(e.to).toEqual(["owner@gmail.com"]);
    expect(e.text).toContain("meant for the seller (seller1@example.com)");
  });
});

describe("sendWithResend", () => {
  const payload = buildSellerEmail({ listing, buyerEmail: "b@m.co", message: "hi", siteUrl: "https://x" });
  it("does nothing (and does not crash) without a key", async () => {
    const f = vi.fn();
    expect(await sendWithResend(payload, undefined, f as unknown as typeof fetch)).toEqual({ sent: false, reason: "no-key" });
    expect(f).not.toHaveBeenCalled();
  });
  it("posts to Resend with the key in the header only", async () => {
    const f = vi.fn(async () => new Response("{}", { status: 200 }));
    expect(await sendWithResend(payload, "test-key", f as unknown as typeof fetch)).toEqual({ sent: true });
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.resend.com/emails");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer test-key");
    expect(String(init.body)).not.toContain("test-key");
  });
  it("reports errors without throwing", async () => {
    const bad = vi.fn(async () => new Response("nope", { status: 403 }));
    expect(await sendWithResend(payload, "k", bad as unknown as typeof fetch)).toMatchObject({ sent: false, reason: "error" });
    const boom = vi.fn(async () => {
      throw new Error("network");
    });
    expect(await sendWithResend(payload, "k", boom as unknown as typeof fetch)).toMatchObject({ sent: false, reason: "error" });
  });
});

describe("rate limit (3 per buyer + listing per 10 minutes)", () => {
  it("allows 3, blocks the 4th, then allows again after 10 minutes", () => {
    const rl = createRateLimiter();
    const key = messageKey("Buyer@Mail.com", listing.id);
    const t = 1_000_000;
    expect(rl.hit(key, t).ok).toBe(true);
    expect(rl.hit(key, t + 1).ok).toBe(true);
    expect(rl.hit(key, t + 2).ok).toBe(true);
    const blocked = rl.hit(key, t + 3);
    expect(blocked.ok).toBe(false);
    if (!blocked.ok) expect(blocked.retryAfterSeconds).toBe(600);
    expect(rl.hit(key, t + 10 * 60 * 1000).ok).toBe(true);
  });
  it("counts each buyer + listing pair separately", () => {
    const rl = createRateLimiter(1, 1000);
    expect(rl.hit(messageKey("a@b.co", "x")).ok).toBe(true);
    expect(rl.hit(messageKey("a@b.co", "y")).ok).toBe(true);
    expect(rl.hit(messageKey("A@B.CO ", "x")).ok).toBe(false);
  });
});
