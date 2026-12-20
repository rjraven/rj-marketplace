"use client";

import { Search } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";

import { buildHref, parseFilters } from "@/lib/search";
import { cn } from "@/lib/utils";

/**
 * Search box. Works without JavaScript too (a normal GET form to "/").
 * On the home page it keeps the chosen category, so search + category work together.
 */
export function SearchBox({ className, id = "search", placeholder = "Search Marketplace" }: { className?: string; id?: string; placeholder?: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const current = parseFilters(params);
  const keepCategory = pathname === "/" ? current.category : null;
  const [q, setQ] = useState(pathname === "/" ? current.q : "");
  // Show the new search text when the URL changes (for example after clicking a category).
  const [seen, setSeen] = useState(params.toString());
  if (seen !== params.toString()) {
    setSeen(params.toString());
    if (pathname === "/") setQ(current.q);
  }

  return (
    <form
      role="search"
      action="/"
      method="get"
      className={cn("relative", className)}
      onSubmit={(e) => {
        e.preventDefault();
        router.push(buildHref({ q, category: keepCategory }));
      }}
    >
      <label htmlFor={id} className="sr-only">
        Search Marketplace
      </label>
      <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-fb-text-2" />
      <input
        id={id}
        name="q"
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder={placeholder}
        maxLength={100}
        autoComplete="off"
        className="focus-ring h-10 w-full rounded-full bg-fb-bg pr-4 pl-9 text-[15px] text-fb-text placeholder:text-fb-text-2 focus-visible:outline-offset-0"
      />
      {keepCategory && <input type="hidden" name="category" value={keepCategory} />}
    </form>
  );
}
