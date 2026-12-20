import Link from "next/link";
import { SearchX } from "lucide-react";

import { ListingCard } from "@/components/listing-card";
import { LoadError, SetupNotice } from "@/components/notice";
import { CategoryTabs, Sidebar } from "@/components/sidebar";
import { getListings } from "@/lib/listings";
import { buildHref, parseFilters } from "@/lib/search";

// Always read fresh listings from Supabase (new listings show up right away).
export const dynamic = "force-dynamic";

export default async function Home({ searchParams }: PageProps<"/">) {
  const filters = parseFilters(await searchParams);
  const { data: listings, error } = await getListings(filters);

  const heading = filters.q
    ? `Results for “${filters.q}”${filters.category ? ` in ${filters.category}` : ""}`
    : filters.category ?? "Today's picks";

  return (
    <div className="flex flex-1 bg-white">
      <Sidebar filters={filters} />
      <main className="min-w-0 flex-1">
        <CategoryTabs filters={filters} />
        <div className="mx-auto max-w-[1400px] px-3 pt-4 pb-10 sm:px-5 lg:px-6">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <h2 className="text-[20px] font-bold">{heading}</h2>
            {listings && (
              <p className="text-[13px] text-fb-text-2">
                {listings.length} {listings.length === 1 ? "listing" : "listings"}
                {(filters.q || filters.category) && (
                  <>
                    {" · "}
                    <Link href="/" className="focus-ring rounded font-semibold text-fb-blue-text hover:underline">
                      Clear filters
                    </Link>
                  </>
                )}
              </p>
            )}
          </div>

          {error === "not-configured" ? (
            <SetupNotice />
          ) : error ? (
            <LoadError what="the listings" />
          ) : listings && listings.length > 0 ? (
            <ul className="grid grid-cols-2 gap-x-2 gap-y-1 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6" aria-label="Listings">
              {listings.map((l, i) => (
                <li key={l.id}>
                  <ListingCard listing={l} priority={i < 6} />
                </li>
              ))}
            </ul>
          ) : (
            <div className="mx-auto my-14 flex max-w-sm flex-col items-center text-center">
              <SearchX aria-hidden className="size-12 text-fb-text-2" />
              <p className="mt-3 text-[17px] font-semibold">No listings found</p>
              <p className="mt-1 text-fb-text-2">
                {filters.q ? "Try a different word" : "Nothing here yet"}
                {filters.category ? " or another category" : ""}.
              </p>
              {filters.q && filters.category && (
                <Link href={buildHref({ q: filters.q })} className="focus-ring mt-3 rounded font-semibold text-fb-blue-text hover:underline">
                  Search “{filters.q}” in all categories
                </Link>
              )}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
