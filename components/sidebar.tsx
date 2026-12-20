import Link from "next/link";
import { Plus } from "lucide-react";

import { CategoryIcon } from "@/components/category-icon";
import { SearchBox } from "@/components/search-box";
import { CATEGORIES, type Category } from "@/lib/categories";
import { buildHref, type Filters } from "@/lib/search";
import { cn } from "@/lib/utils";

/** Left panel on desktop: title, search, create button and the category list. */
export function Sidebar({ filters }: { filters: Filters }) {
  return (
    <aside
      aria-label="Marketplace menu"
      className="scroll-thin sticky top-14 hidden h-[calc(100dvh-3.5rem)] w-[300px] shrink-0 overflow-y-auto border-r border-fb-divider/60 bg-white px-2 pt-3 pb-6 shadow-[1px_0_2px_rgba(0,0,0,0.04)] lg:block xl:w-[340px]"
    >
      <h1 className="px-2 text-[24px] leading-tight font-bold">Marketplace</h1>
      <SearchBox id="side-search" className="mx-2 mt-3" />
      <Link
        href="/create"
        className="focus-ring mx-2 mt-3 flex h-9 items-center justify-center gap-1.5 rounded-md bg-fb-blue-soft text-[15px] font-semibold text-fb-blue-text hover:bg-fb-blue-soft-hover"
      >
        <Plus aria-hidden className="size-5" strokeWidth={2.5} />
        Create new listing
      </Link>
      <hr className="mx-2 my-4 border-fb-divider/70" />
      <h2 className="px-2 pb-1 text-[17px] font-semibold">Categories</h2>
      <nav aria-label="Categories">
        <ul>
          <CategoryLink label="Browse all" category={null} filters={filters} />
          {CATEGORIES.map((c) => (
            <CategoryLink key={c} label={c} category={c} filters={filters} />
          ))}
        </ul>
      </nav>
    </aside>
  );
}

function CategoryLink({ label, category, filters }: { label: string; category: Category | null; filters: Filters }) {
  const active = filters.category === category;
  return (
    <li>
      <Link
        href={buildHref({ q: filters.q, category })}
        aria-current={active ? "page" : undefined}
        className={cn(
          "focus-ring flex items-center gap-3 rounded-lg px-2 py-1.5 text-[15px] font-medium hover:bg-fb-hover",
          active && "bg-fb-hover",
        )}
      >
        <span
          className={cn(
            "grid size-9 shrink-0 place-items-center rounded-full",
            active ? "bg-fb-blue text-white" : "bg-[#e4e6eb] text-fb-text",
          )}
        >
          <CategoryIcon category={category} className="size-[18px]" />
        </span>
        {label}
      </Link>
    </li>
  );
}

/** Phone and tablet: the same categories as one row of tabs you can swipe sideways. */
export function CategoryTabs({ filters }: { filters: Filters }) {
  const items: { label: string; category: Category | null }[] = [
    { label: "All", category: null },
    ...CATEGORIES.map((c) => ({ label: c, category: c })),
  ];
  return (
    <nav aria-label="Categories" className="sticky top-14 z-20 border-b border-fb-divider/60 bg-white lg:hidden">
      <ul className="no-scrollbar flex gap-2 overflow-x-auto px-3 py-2">
        {items.map(({ label, category }) => {
          const active = filters.category === category;
          return (
            <li key={label} className="shrink-0">
              <Link
                href={buildHref({ q: filters.q, category })}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "focus-ring inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-[14px] font-semibold whitespace-nowrap",
                  active ? "bg-fb-blue-soft text-fb-blue-text" : "bg-fb-bg text-fb-text hover:bg-[#e4e6eb]",
                )}
              >
                <CategoryIcon category={category} className="size-4" />
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
