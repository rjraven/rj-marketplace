// Payment math and rules (pure functions, no keys here — safe to test and to import anywhere).
//
// Money flow (Stripe Connect, DIRECT CHARGE):
//   buyer pays the full price  ->  seller's own Stripe account
//   10% application fee        ->  RJ's Marketplace (the platform)
//   seller receives            =   price - 10% (Stripe's own processing fee also comes out of the seller's side)

export const PLATFORM_FEE_PERCENT = 10;

/** Demo exchange rate, used only if Stripe refuses PHP in the sandbox (then we charge USD). */
export const DEFAULT_PHP_PER_USD = 58;

/** Smallest amount Stripe accepts for a card payment (in minor units). */
export const MIN_CHARGE_MINOR: Record<ChargeCurrency, number> = { php: 5000 /* ₱50.00 */, usd: 50 /* $0.50 */ };

export type ChargeCurrency = "php" | "usd";

/** ₱1,500.50 -> 150050 centavos. PHP and USD both use 2 decimals in Stripe. */
export function toMinorUnits(price: number | string): number {
  const n = typeof price === "string" ? Number(price) : price;
  if (!Number.isFinite(n) || n < 0) throw new Error("Invalid price");
  return Math.round(n * 100);
}

/** 10% platform fee, rounded to the nearest centavo/cent. */
export function applicationFee(amountMinor: number): number {
  if (!Number.isInteger(amountMinor) || amountMinor < 0) throw new Error("Invalid amount");
  return Math.round((amountMinor * PLATFORM_FEE_PERCENT) / 100);
}

export function sellerReceives(amountMinor: number, feeMinor: number): number {
  return amountMinor - feeMinor;
}

/** PHP centavos -> USD cents with the demo rate (never below Stripe's $0.50 minimum). */
export function phpMinorToUsdMinor(phpMinor: number, phpPerUsd = DEFAULT_PHP_PER_USD): number {
  if (!(phpPerUsd > 0)) throw new Error("Invalid rate");
  return Math.max(MIN_CHARGE_MINOR.usd, Math.round(phpMinor / phpPerUsd));
}

export type Charge = {
  currency: ChargeCurrency;
  amount: number; // minor units
  fee: number; // minor units, 10%
  sellerGets: number; // minor units
  /** Set when we had to charge USD instead of PHP. */
  convertedFromPhp?: number;
};

/** Works out what to charge for a listing price (always the price from the DATABASE). */
export function buildCharge(price: number | string, currency: ChargeCurrency = "php", phpPerUsd = DEFAULT_PHP_PER_USD): Charge {
  const phpMinor = toMinorUnits(price);
  const amount = currency === "php" ? phpMinor : phpMinorToUsdMinor(phpMinor, phpPerUsd);
  const fee = applicationFee(amount);
  return {
    currency,
    amount,
    fee,
    sellerGets: sellerReceives(amount, fee),
    ...(currency === "usd" ? { convertedFromPhp: phpMinor } : {}),
  };
}

const fmt = {
  php: new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP", minimumFractionDigits: 2 }),
  usd: new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2 }),
};

/** 580000, "php" -> "₱5,800.00";  1000, "usd" -> "$10.00". */
export function formatMinor(amountMinor: number, currency: string): string {
  const c = currency.toLowerCase();
  const value = amountMinor / 100;
  if (c === "php" || c === "usd") return fmt[c].format(value);
  return `${value.toFixed(2)} ${c.toUpperCase()}`;
}

export type PurchaseState = "buy" | "sold" | "free" | "not-set-up";

/** What the listing page shows: Buy Now, SOLD, a free item, or "Seller hasn't set up payments yet". */
export function purchaseState(listing: { status?: string | null; price: number | string }, sellerReady: boolean): PurchaseState {
  if (listing.status === "sold") return "sold";
  const minor = toMinorUnits(listing.price);
  if (minor === 0) return "free";
  if (minor < MIN_CHARGE_MINOR.php || !sellerReady) return "not-set-up";
  return "buy";
}

/** True for Stripe errors that are about the currency (then we retry in USD). */
export function isCurrencyError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const e = err as { param?: string; code?: string; message?: string };
  return e.param === "currency" || /currenc/i.test(`${e.param ?? ""} ${e.code ?? ""} ${e.message ?? ""}`);
}

/** Test mode only: secret keys must start with sk_test_. Live or restricted-live keys are refused. */
export function checkStripeSecretKey(key: string | undefined | null): { ok: true } | { ok: false; reason: string } {
  if (!key) return { ok: false, reason: "missing" };
  if (/^(sk|rk)_live_/.test(key)) return { ok: false, reason: "live key refused (test mode only)" };
  if (!/^sk_test_[A-Za-z0-9]{10,}$/.test(key)) return { ok: false, reason: "not a sk_test_ key" };
  return { ok: true };
}

export const isCheckoutSessionId = (v: unknown): v is string => typeof v === "string" && /^cs_test_[A-Za-z0-9]{10,200}$/.test(v);
export const isStripeAccountId = (v: unknown): v is string => typeof v === "string" && /^acct_[A-Za-z0-9]{6,64}$/.test(v);
