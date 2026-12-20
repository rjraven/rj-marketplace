import { describe, expect, it } from "vitest";
import { CATEGORIES, findCategory, isCategory } from "./categories";
import { isUuid, isValidEmail, parsePrice, validateImage, validateListing, validateMessage } from "./validation";

const good = {
  title: "Honda Click 125i, 2021",
  description: "Well kept.",
  price: "68,000",
  category: "Vehicles",
  sellerEmail: "Seller1@Example.com ",
  location: "Toledo City, Cebu",
};

describe("categories", () => {
  it("has the 16 Facebook categories", () => {
    expect(CATEGORIES).toHaveLength(16);
    expect(isCategory("Garden & Outdoor")).toBe(true);
    expect(isCategory("Cars")).toBe(false);
    expect(findCategory("  toys & games ")).toBe("Toys & Games");
    expect(findCategory("nope")).toBeNull();
  });
});

describe("email", () => {
  it("accepts normal emails", () => {
    for (const e of ["a@b.co", "juan.dela-cruz+shop@gmail.com", "seller1@example.com"]) expect(isValidEmail(e)).toBe(true);
  });
  it("rejects bad emails", () => {
    for (const e of ["", "abc", "a@b", "a b@c.com", "a@@b.com", "a..b@c.com", "@b.com", "a@b.c", 42, null])
      expect(isValidEmail(e)).toBe(false);
    expect(isValidEmail(`${"a".repeat(250)}@b.com`)).toBe(false);
  });
});

describe("price", () => {
  it("reads typed prices", () => {
    expect(parsePrice("1500")).toBe(1500);
    expect(parsePrice("1,500.5")).toBe(1500.5);
    expect(parsePrice("₱ 12,000.99")).toBe(12000.99);
    expect(parsePrice("0")).toBe(0);
    expect(parsePrice(250)).toBe(250);
  });
  it("rejects bad prices", () => {
    for (const p of ["", "-5", "abc", "1.999", "1e5", "100000000", " ", null]) expect(parsePrice(p)).toBeNull();
  });
});

describe("validateListing", () => {
  it("accepts a good listing and tidies it", () => {
    const r = validateListing(good);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.data).toMatchObject({ price: 68000, category: "Vehicles", seller_email: "seller1@example.com" });
    }
  });
  it("uses the default location and allows an empty description", () => {
    const r = validateListing({ ...good, location: "  ", description: "" });
    expect(r.ok && r.data.location).toBe("Toledo City, Cebu");
    expect(r.ok && r.data.description).toBeNull();
  });
  it("gives friendly errors for every bad field", () => {
    const r = validateListing({ title: " ", price: "-1", category: "Cars", sellerEmail: "nope", description: "x".repeat(5001) });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.errors).sort()).toEqual(["category", "description", "price", "sellerEmail", "title"]);
  });
  it("checks title length", () => {
    expect(validateListing({ ...good, title: "ab" }).ok).toBe(false);
    expect(validateListing({ ...good, title: "x".repeat(256) }).ok).toBe(false);
    expect(validateListing({ ...good, title: "x".repeat(255) }).ok).toBe(true);
  });
  it("asks for a price when it is empty", () => {
    const r = validateListing({ ...good, price: "" });
    expect(!r.ok && r.errors.price).toMatch(/add a price/);
  });
});

describe("validateMessage", () => {
  const id = "3f2b8c1e-4d5a-4b6c-9d7e-1a2b3c4d5e6f";
  it("accepts a good message", () => {
    const r = validateMessage({ listingId: id, buyerEmail: "Buyer@Mail.com", message: "  Is this still available? " });
    expect(r).toEqual({ ok: true, data: { listing_id: id, buyer_email: "buyer@mail.com", message: "Is this still available?" } });
  });
  it("checks message length (1-1000)", () => {
    expect(validateMessage({ listingId: id, buyerEmail: "a@b.co", message: "   " }).ok).toBe(false);
    expect(validateMessage({ listingId: id, buyerEmail: "a@b.co", message: "x".repeat(1000) }).ok).toBe(true);
    expect(validateMessage({ listingId: id, buyerEmail: "a@b.co", message: "x".repeat(1001) }).ok).toBe(false);
  });
  it("checks the email and listing id", () => {
    const r = validateMessage({ listingId: "1; drop table", buyerEmail: "x", message: "hi" });
    expect(!r.ok && Object.keys(r.errors).sort()).toEqual(["buyerEmail", "listingId"]);
    expect(isUuid(id)).toBe(true);
    expect(isUuid("abc")).toBe(false);
  });
});

describe("validateImage", () => {
  it("allows images up to 5 MB", () => {
    expect(validateImage({ type: "image/jpeg", size: 1000 })).toBeNull();
    expect(validateImage({ type: "image/webp", size: 5 * 1024 * 1024 })).toBeNull();
  });
  it("rejects other files, empty files and big files", () => {
    expect(validateImage(null)).toMatch(/add a photo/);
    expect(validateImage({ type: "application/pdf", size: 10 })).toMatch(/JPG/);
    expect(validateImage({ type: "image/svg+xml", size: 10 })).toMatch(/JPG/);
    expect(validateImage({ type: "image/png", size: 0 })).toMatch(/empty/);
    expect(validateImage({ type: "image/png", size: 5 * 1024 * 1024 + 1 })).toMatch(/5 MB/);
  });
});
