import { describe, expect, it } from "vitest";
import {
  applicationFee,
  buildCharge,
  checkStripeSecretKey,
  formatMinor,
  isCheckoutSessionId,
  isCurrencyError,
  phpMinorToUsdMinor,
  purchaseState,
  sellerReceives,
  toMinorUnits,
} from "./payments";
import { handleStripeEvent, orderFromSession, type PaidOrder, type PaymentStore } from "./stripe-events";

describe("price -> minor units", () => {
  it("turns pesos into centavos", () => {
    expect(toMinorUnits(58000)).toBe(5_800_000);
    expect(toMinorUnits("1500.50")).toBe(150_050);
    expect(toMinorUnits(0.1 + 0.2)).toBe(30); // no floating point surprises
    expect(toMinorUnits("99999999.99")).toBe(9_999_999_999);
  });
  it("rejects bad prices", () => {
    expect(() => toMinorUnits(-1)).toThrow();
    expect(() => toMinorUnits("abc")).toThrow();
  });
});

describe("10% application fee", () => {
  it("takes 10% and the seller gets the rest", () => {
    expect(applicationFee(5_800_000)).toBe(580_000);
    expect(sellerReceives(5_800_000, 580_000)).toBe(5_220_000);
    expect(applicationFee(15_000)).toBe(1_500); // ₱150 -> ₱15
  });
  it("rounds to the nearest centavo", () => {
    expect(applicationFee(15)).toBe(2); // 1.5 -> 2
    expect(applicationFee(14)).toBe(1);
    expect(applicationFee(0)).toBe(0);
    expect(() => applicationFee(1.5)).toThrow();
  });
  it("buildCharge in PHP", () => {
    expect(buildCharge(2500)).toEqual({ currency: "php", amount: 250_000, fee: 25_000, sellerGets: 225_000 });
  });
  it("buildCharge falls back to USD with a clear original amount", () => {
    expect(buildCharge(5800, "usd")).toEqual({ currency: "usd", amount: 10_000, fee: 1_000, sellerGets: 9_000, convertedFromPhp: 580_000 });
    expect(phpMinorToUsdMinor(1_000)).toBe(50); // never below Stripe's $0.50 minimum
  });
});

describe("formatting", () => {
  it("shows pesos and dollars", () => {
    expect(formatMinor(580_000, "php")).toBe("₱5,800.00");
    expect(formatMinor(1_000, "USD")).toBe("$10.00");
  });
});

describe("purchasable logic", () => {
  it("Buy Now only when available, priced, and the seller is onboarded", () => {
    expect(purchaseState({ status: "available", price: 2500 }, true)).toBe("buy");
    expect(purchaseState({ status: "available", price: 2500 }, false)).toBe("not-set-up");
    expect(purchaseState({ status: "sold", price: 2500 }, true)).toBe("sold");
    expect(purchaseState({ status: "available", price: 0 }, true)).toBe("free");
    expect(purchaseState({ status: "available", price: 10 }, true)).toBe("not-set-up"); // below the ₱50 minimum
    expect(purchaseState({ price: 300 }, true)).toBe("buy"); // old rows without status
  });
});

describe("Stripe key checks (test mode only)", () => {
  const k = (p: string) => p + "A".repeat(24);
  it("accepts only sk_test_", () => {
    expect(checkStripeSecretKey(k("sk_" + "test_"))).toEqual({ ok: true });
    expect(checkStripeSecretKey(k("sk_" + "live_"))).toMatchObject({ ok: false, reason: expect.stringMatching(/live/) });
    expect(checkStripeSecretKey(k("rk_" + "live_"))).toMatchObject({ ok: false, reason: expect.stringMatching(/live/) });
    expect(checkStripeSecretKey(k("pk_" + "test_"))).toMatchObject({ ok: false });
    expect(checkStripeSecretKey(undefined)).toMatchObject({ ok: false });
  });
  it("recognises session ids and currency errors", () => {
    expect(isCheckoutSessionId("cs_test_" + "a1B2c3D4e5F6")).toBe(true);
    expect(isCheckoutSessionId("cs_live_" + "a1B2c3D4e5F6")).toBe(false);
    expect(isCheckoutSessionId("../etc")).toBe(false);
    expect(isCurrencyError({ param: "currency", message: "x" })).toBe(true);
    expect(isCurrencyError({ message: "Invalid currency: php" })).toBe(true);
    expect(isCurrencyError({ message: "Your card was declined" })).toBe(false);
  });
});

// ---------------- webhook events ----------------

class MemoryStore implements PaymentStore {
  orders = new Map<string, PaidOrder>();
  sold = new Set<string>();
  sellers = new Map<string, boolean>();
  async recordPaidOrder(o: PaidOrder) {
    if (this.orders.has(o.stripeSessionId)) return false;
    this.orders.set(o.stripeSessionId, o);
    this.sold.add(o.listingId);
    return true;
  }
  async setChargesEnabled(account: string, enabled: boolean) {
    this.sellers.set(account, enabled);
  }
}

const LISTING = "6f1c2a10-1b2c-4d3e-8f40-000000000001";
const session = (over: Record<string, unknown> = {}) => ({
  id: "cs_test_" + "abc123def456",
  object: "checkout.session",
  payment_status: "paid",
  amount_total: 250_000,
  currency: "php",
  metadata: { listing_id: LISTING, application_fee: "25000" },
  customer_details: { email: "buyer@example.com" },
  ...over,
});
const completed = (s = session()) => ({ id: "evt_1", type: "checkout.session.completed", account: "acct_" + "seller123", data: { object: s } });

describe("webhook: checkout.session.completed", () => {
  it("creates the order and marks the listing sold", async () => {
    const store = new MemoryStore();
    expect(await handleStripeEvent(completed(), store)).toEqual({ action: "order-created", listingId: LISTING });
    const order = [...store.orders.values()][0];
    expect(order).toMatchObject({ amountTotal: 250_000, applicationFee: 25_000, currency: "php", buyerEmail: "buyer@example.com", stripeAccountId: "acct_seller123" });
    expect(store.sold.has(LISTING)).toBe(true);
  });
  it("is idempotent: the same webhook twice creates ONE order", async () => {
    const store = new MemoryStore();
    await handleStripeEvent(completed(), store);
    expect(await handleStripeEvent(completed(), store)).toEqual({ action: "order-already-recorded", listingId: LISTING });
    expect(store.orders.size).toBe(1);
  });
  it("ignores unpaid sessions and sessions that are not ours", async () => {
    const store = new MemoryStore();
    expect((await handleStripeEvent(completed(session({ payment_status: "unpaid" })), store)).action).toBe("ignored");
    expect((await handleStripeEvent(completed(session({ metadata: {} })), store)).action).toBe("ignored");
    expect((await handleStripeEvent(completed(session({ metadata: { listing_id: "x; drop" } })), store)).action).toBe("ignored");
    expect(store.orders.size).toBe(0);
  });
  it("needs the connected account id", () => {
    expect(orderFromSession(session(), null)).toBeNull();
    expect(orderFromSession(session(), "acct_" + "x12345")?.stripeAccountId).toBe("acct_x12345");
  });
});

describe("webhook: account.updated and others", () => {
  it("updates charges_enabled", async () => {
    const store = new MemoryStore();
    const r = await handleStripeEvent({ id: "evt_2", type: "account.updated", account: "acct_" + "s1", data: { object: { id: "acct_" + "s1", charges_enabled: true } } }, store);
    expect(r).toEqual({ action: "seller-updated", account: "acct_s1", chargesEnabled: true });
    expect(store.sellers.get("acct_s1")).toBe(true);
  });
  it("ignores events it does not use", async () => {
    const store = new MemoryStore();
    expect((await handleStripeEvent({ id: "evt_3", type: "payment_intent.created", data: { object: {} } }, store)).action).toBe("ignored");
  });
});
