import { describe, expect, it } from "vitest";
import { buildHref, cleanQuery, matchesFilters, parseFilters, searchOrFilters, searchWords } from "./search";

const bike = { title: "Mountain bike, 29er", description: "Shimano gears. Barely used.", category: "Sporting Goods" };
const guitar = { title: "Acoustic guitar", description: null, category: "Musical Instruments" };

describe("parseFilters", () => {
  it("reads q and category from the URL", () => {
    expect(parseFilters({ q: " bike ", category: "Vehicles" })).toEqual({ q: "bike", category: "Vehicles" });
    expect(parseFilters(new URLSearchParams("q=red+bike&category=Garden+%26+Outdoor"))).toEqual({
      q: "red bike",
      category: "Garden & Outdoor",
    });
  });
  it("ignores unknown categories and empty values", () => {
    expect(parseFilters({ category: "Cars" })).toEqual({ q: "", category: null });
    expect(parseFilters(undefined)).toEqual({ q: "", category: null });
    expect(parseFilters({ q: ["a", "b"] })).toEqual({ q: "a", category: null });
  });
});

describe("cleanQuery", () => {
  it("removes characters that could break the database filter", () => {
    expect(cleanQuery("bike,(title.eq.x)*%_\\\"")).toBe("bike title.eq.x");
    expect(cleanQuery("  lots   of   space ")).toBe("lots of space");
    expect(cleanQuery("x".repeat(300))).toHaveLength(100);
    expect(cleanQuery("Toys & Games")).toBe("Toys & Games");
    expect(cleanQuery("niño ñ 😀")).toBe("niño ñ");
  });
});

describe("buildHref", () => {
  it("keeps both filters in the URL", () => {
    expect(buildHref({ q: "bike", category: "Vehicles" })).toBe("/?q=bike&category=Vehicles");
    expect(buildHref({ category: "Garden & Outdoor" })).toBe("/?category=Garden+%26+Outdoor");
    expect(buildHref({ q: "  " })).toBe("/");
  });
  it("round-trips through parseFilters", () => {
    const f = { q: "red bike", category: "Toys & Games" as const };
    expect(parseFilters(new URLSearchParams(buildHref(f).slice(2)))).toEqual(f);
  });
});

describe("search words and database filters", () => {
  it("splits into unique lowercase words (max 6)", () => {
    expect(searchWords("Red red BIKE")).toEqual(["red", "bike"]);
    expect(searchWords("a b c d e f g h")).toHaveLength(6);
  });
  it("makes one title-or-description filter per word", () => {
    expect(searchOrFilters("Red bike")).toEqual([
      "title.ilike.*red*,description.ilike.*red*",
      "title.ilike.*bike*,description.ilike.*bike*",
    ]);
    expect(searchOrFilters("")).toEqual([]);
  });
});

describe("matchesFilters (search + category together)", () => {
  it("matches title or description, any case", () => {
    expect(matchesFilters(bike, { q: "BIKE", category: null })).toBe(true);
    expect(matchesFilters(bike, { q: "shimano", category: null })).toBe(true);
    expect(matchesFilters(guitar, { q: "shimano", category: null })).toBe(false);
  });
  it("needs every word", () => {
    expect(matchesFilters(bike, { q: "mountain shimano", category: null })).toBe(true);
    expect(matchesFilters(bike, { q: "mountain guitar", category: null })).toBe(false);
  });
  it("combines with the category", () => {
    expect(matchesFilters(bike, { q: "bike", category: "Sporting Goods" })).toBe(true);
    expect(matchesFilters(bike, { q: "bike", category: "Vehicles" })).toBe(false);
    expect(matchesFilters(guitar, { q: "", category: "Musical Instruments" })).toBe(true);
    expect(matchesFilters(guitar, { q: "", category: null })).toBe(true);
  });
});
