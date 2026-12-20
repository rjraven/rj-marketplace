// Reading listings from Supabase (server side, with the public anon key).
import { getSupabase } from "./supabase";
import { matchesFilters, searchOrFilters, type Filters } from "./search";
import { isUuid } from "./validation";

export type Listing = {
  id: string;
  title: string;
  description: string | null;
  price: number;
  category: string;
  seller_email: string;
  image_url: string | null;
  location: string | null;
  created_at: string;
  status: "available" | "sold";
  sold_at: string | null;
};

const COLUMNS = "id,title,description,price,category,seller_email,image_url,location,created_at,status,sold_at";

export type LoadResult<T> = { data: T; error: null } | { data: null; error: string };

export async function getListings(filters: Filters, limit = 200): Promise<LoadResult<Listing[]>> {
  const supabase = getSupabase();
  if (!supabase) return { data: null, error: "not-configured" };

  let query = supabase.from("listings").select(COLUMNS).order("created_at", { ascending: false }).limit(limit);
  if (filters.category) query = query.eq("category", filters.category);
  for (const or of searchOrFilters(filters.q)) query = query.or(or);

  const { data, error } = await query;
  if (error) return { data: null, error: error.message };
  const rows = (data ?? []).map((r) => ({ ...r, price: Number(r.price) })) as Listing[];
  // Double-check with the same rule in TypeScript (keeps search behaviour identical everywhere).
  return { data: rows.filter((l) => matchesFilters(l, filters)), error: null };
}

export async function getListing(id: string): Promise<{ listing: Listing | null; error: string | null }> {
  if (!isUuid(id)) return { listing: null, error: null };
  const supabase = getSupabase();
  if (!supabase) return { listing: null, error: "not-configured" };
  const { data, error } = await supabase.from("listings").select(COLUMNS).eq("id", id.toLowerCase()).maybeSingle();
  if (error) return { listing: null, error: error.message };
  return { listing: data ? ({ ...data, price: Number(data.price) } as Listing) : null, error: null };
}
