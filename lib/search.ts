// Keyword search + category filter. Both live in the URL: /?q=bike&category=Vehicles
import { findCategory, type Category } from "./categories";

export type Filters = { q: string; category: Category | null };

export const SEARCH_MAX = 100;
const MAX_WORDS = 6;

type Params = Record<string, string | string[] | undefined> | URLSearchParams;

const first = (v: string | string[] | null | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

/**
 * Cleans what a person typed: keeps letters, numbers, spaces and a few safe symbols
 * (- & ' . / + #), squeezes spaces, and cuts it to 100 characters.
 * Characters that have a meaning in database filters ( , ( ) * % _ \ " ) are removed.
 */
export function cleanQuery(raw: unknown): string {
  if (typeof raw !== "string") return "";
  return raw
    .normalize("NFKC")
    .replace(/[^\p{L}\p{N}\s\-&'./+#]/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, SEARCH_MAX)
    .trim();
}

/** Reads ?q= and ?category= from the URL. Unknown categories are ignored. */
export function parseFilters(params: Params | undefined | null): Filters {
  const get = (k: string) =>
    params instanceof URLSearchParams ? params.get(k) ?? "" : first(params?.[k] as string | string[] | undefined);
  return { q: cleanQuery(get("q")), category: findCategory(get("category")) };
}

/** Builds the link for a set of filters, e.g. "/?q=bike&category=Vehicles". */
export function buildHref(filters: Partial<Filters>, base = "/"): string {
  const sp = new URLSearchParams();
  const q = cleanQuery(filters.q ?? "");
  if (q) sp.set("q", q);
  if (filters.category) sp.set("category", filters.category);
  const s = sp.toString();
  return s ? `${base}?${s}` : base;
}

/** The separate words of a search (max 6). Every word must be found. */
export function searchWords(q: string): string[] {
  return [...new Set(cleanQuery(q).toLowerCase().split(" ").filter(Boolean))].slice(0, MAX_WORDS);
}

/**
 * Supabase (PostgREST) "or" filters: one per word, each word must appear in the
 * title OR the description (case-insensitive). The words are already cleaned,
 * so they cannot break out of the filter.
 */
export function searchOrFilters(q: string): string[] {
  return searchWords(q).map((w) => `title.ilike.*${w}*,description.ilike.*${w}*`);
}

/** The same rule as the database query, in plain TypeScript (used to double-check results). */
export function matchesFilters(
  listing: { title: string; description: string | null; category: string },
  filters: Filters,
): boolean {
  if (filters.category && listing.category !== filters.category) return false;
  const text = `${listing.title}\n${listing.description ?? ""}`.toLowerCase();
  return searchWords(filters.q).every((w) => text.includes(w));
}
