// The Facebook Marketplace categories. The database only accepts these exact names
// (see supabase/migrations), so keep the two lists the same.
export const CATEGORIES = [
  "Vehicles",
  "Property Rentals",
  "Apparel",
  "Electronics",
  "Entertainment",
  "Family",
  "Free Stuff",
  "Garden & Outdoor",
  "Hobbies",
  "Home Goods",
  "Home Improvement",
  "Musical Instruments",
  "Office Supplies",
  "Pet Supplies",
  "Sporting Goods",
  "Toys & Games",
] as const;

export type Category = (typeof CATEGORIES)[number];

export function isCategory(value: unknown): value is Category {
  return typeof value === "string" && (CATEGORIES as readonly string[]).includes(value);
}

/** Finds a category by name, ignoring upper/lower case and extra spaces. */
export function findCategory(value: unknown): Category | null {
  if (typeof value !== "string") return null;
  const v = value.trim().toLowerCase();
  return CATEGORIES.find((c) => c.toLowerCase() === v) ?? null;
}
