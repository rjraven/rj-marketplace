import { describe, expect, it } from "vitest";
import { formatPrice, listedText, timeAgo } from "./format";

describe("formatPrice (Philippine peso)", () => {
  it("adds ₱ and thousands separators", () => {
    expect(formatPrice(1500)).toBe("₱1,500");
    expect(formatPrice(68000)).toBe("₱68,000");
    expect(formatPrice(1234567.5)).toBe("₱1,234,567.50");
    expect(formatPrice("850.00")).toBe("₱850");
    expect(formatPrice(99.99)).toBe("₱99.99");
  });
  it("shows Free for 0", () => {
    expect(formatPrice(0)).toBe("Free");
  });
});

describe("timeAgo", () => {
  const now = new Date("2026-12-20T12:00:00Z");
  const ago = (s: number) => new Date(now.getTime() - s * 1000);
  it("uses friendly words", () => {
    expect(timeAgo(ago(5), now)).toBe("just now");
    expect(timeAgo(ago(60), now)).toBe("a minute ago");
    expect(timeAgo(ago(60 * 25), now)).toBe("25 minutes ago");
    expect(timeAgo(ago(3600), now)).toBe("an hour ago");
    expect(timeAgo(ago(2 * 3600), now)).toBe("2 hours ago");
    expect(timeAgo(ago(86400 * 3), now)).toBe("3 days ago");
    expect(timeAgo(ago(86400 * 7), now)).toBe("a week ago");
    expect(timeAgo(ago(86400 * 60), now)).toBe("2 months ago");
    expect(timeAgo(ago(86400 * 400), now)).toBe("a year ago");
  });
  it("never says 'in the future'", () => {
    expect(timeAgo(new Date(now.getTime() + 60_000), now)).toBe("just now");
  });
  it("builds the Listed line", () => {
    expect(listedText(ago(7200).toISOString(), "Toledo City, Cebu", now)).toBe("Listed 2 hours ago in Toledo City, Cebu");
    expect(listedText(ago(7200).toISOString(), null, now)).toBe("Listed 2 hours ago");
  });
});
