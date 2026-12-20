// All input rules in one place. The same limits are enforced again by the database
// (supabase/migrations), so a visitor who skips the browser still cannot save bad data.
import { isCategory, type Category } from "./categories";

export const LIMITS = {
  titleMax: 255,
  descriptionMax: 5000,
  locationMax: 255,
  emailMax: 255,
  messageMin: 1,
  messageMax: 1000,
  priceMax: 99_999_999.99, // numeric(10,2)
  imageMaxBytes: 5 * 1024 * 1024,
} as const;

export const DEFAULT_LOCATION = "Toledo City, Cebu";
export const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"] as const;
export const IMAGE_EXTENSIONS: Record<(typeof IMAGE_TYPES)[number], string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
};

// Simple, strict email check: something@something.tld, no spaces. Same idea as the database rule.
const EMAIL_RE = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}$/;

export function isValidEmail(value: unknown): boolean {
  if (typeof value !== "string") return false;
  const v = value.trim();
  return v.length <= LIMITS.emailMax && EMAIL_RE.test(v) && !v.includes("..");
}

/**
 * Reads a price typed by a person: "1500", "1,500", "₱1,500.50", " 0 ".
 * Returns the number, or null if it is not a valid price (negative, too many decimals, too big).
 */
export function parsePrice(value: unknown): number | null {
  if (typeof value === "number") value = String(value);
  if (typeof value !== "string") return null;
  const cleaned = value.trim().replace(/^₱\s*/, "").replace(/^php\s*/i, "").replace(/,/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  const n = Number(cleaned);
  if (!Number.isFinite(n) || n < 0 || n > LIMITS.priceMax) return null;
  return Math.round(n * 100) / 100;
}

export type ListingInput = {
  title: unknown;
  description?: unknown;
  price: unknown;
  category: unknown;
  sellerEmail: unknown;
  location?: unknown;
};

export type ListingData = {
  title: string;
  description: string | null;
  price: number;
  category: Category;
  seller_email: string;
  location: string;
};

export type FieldErrors<K extends string> = Partial<Record<K, string>>;
export type Result<T, K extends string> = { ok: true; data: T } | { ok: false; errors: FieldErrors<K> };

const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");

export function validateListing(input: ListingInput): Result<ListingData, keyof ListingInput> {
  const errors: FieldErrors<keyof ListingInput> = {};

  const title = str(input.title).replace(/\s+/g, " ");
  if (!title) errors.title = "Please add a title.";
  else if (title.length < 3) errors.title = "The title is too short (at least 3 characters).";
  else if (title.length > LIMITS.titleMax) errors.title = `The title is too long (max ${LIMITS.titleMax} characters).`;

  const description = str(input.description);
  if (description.length > LIMITS.descriptionMax)
    errors.description = `The description is too long (max ${LIMITS.descriptionMax} characters).`;

  const price = parsePrice(input.price);
  if (str(input.price) === "" && typeof input.price !== "number") errors.price = "Please add a price (0 if it is free).";
  else if (price === null) errors.price = "Enter a price like 1500 or 1,500.50 (no negative numbers).";

  if (!isCategory(input.category)) errors.category = "Please pick a category.";

  const sellerEmail = str(input.sellerEmail).toLowerCase();
  if (!sellerEmail) errors.sellerEmail = "Please add your email so buyers can reach you.";
  else if (!isValidEmail(sellerEmail)) errors.sellerEmail = "That email does not look right (example: you@gmail.com).";

  const location = str(input.location).replace(/\s+/g, " ") || DEFAULT_LOCATION;
  if (location.length > LIMITS.locationMax) errors.location = `The location is too long (max ${LIMITS.locationMax} characters).`;

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return {
    ok: true,
    data: {
      title,
      description: description || null,
      price: price as number,
      category: input.category as Category,
      seller_email: sellerEmail,
      location,
    },
  };
}

export type MessageInput = { listingId: unknown; buyerEmail: unknown; message: unknown };
export type MessageData = { listing_id: string; buyer_email: string; message: string };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (v: unknown): v is string => typeof v === "string" && UUID_RE.test(v);

export function validateMessage(input: MessageInput): Result<MessageData, keyof MessageInput> {
  const errors: FieldErrors<keyof MessageInput> = {};
  if (!isUuid(input.listingId)) errors.listingId = "This listing could not be found.";

  const buyerEmail = str(input.buyerEmail).toLowerCase();
  if (!buyerEmail) errors.buyerEmail = "Please add your email so the seller can reply.";
  else if (!isValidEmail(buyerEmail)) errors.buyerEmail = "That email does not look right (example: you@gmail.com).";

  const message = str(input.message);
  if (message.length < LIMITS.messageMin) errors.message = "Please write a message.";
  else if (message.length > LIMITS.messageMax) errors.message = `The message is too long (max ${LIMITS.messageMax} characters).`;

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, data: { listing_id: (input.listingId as string).toLowerCase(), buyer_email: buyerEmail, message } };
}

/** Checks a photo before upload: images only (JPG, PNG, WebP, GIF), max 5 MB. */
export function validateImage(file: { type: string; size: number } | null | undefined): string | null {
  if (!file) return "Please add a photo.";
  if (!(IMAGE_TYPES as readonly string[]).includes(file.type)) return "Please choose a JPG, PNG, WebP or GIF image.";
  if (file.size <= 0) return "That file is empty.";
  if (file.size > LIMITS.imageMaxBytes) return "That photo is too big (max 5 MB).";
  return null;
}
