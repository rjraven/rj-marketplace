import Link from "next/link";
import { Plus } from "lucide-react";

import { Logo } from "@/components/logo";
import { Button } from "@/components/ui/button";
import { SearchBox } from "@/components/search-box";

export function TopBar() {
  return (
    <header className="sticky top-0 z-30 h-14 border-b border-fb-divider/60 bg-white shadow-[0_1px_2px_rgba(0,0,0,0.08)]">
      <div className="flex h-full items-center gap-3 px-3 sm:px-4">
        <Logo />
        <SearchBox id="top-search" className="min-w-0 flex-1 sm:max-w-[420px] lg:ml-6" />
        <Button asChild className="ml-auto h-9 gap-1.5 px-3 text-[15px] font-semibold hover:bg-fb-blue-hover">
          <Link href="/create">
          <Plus aria-hidden className="size-5" strokeWidth={2.5} />
          <span className="hidden sm:inline">Create new listing</span>
          <span className="sr-only sm:hidden">Create new listing</span>
          </Link>
        </Button>
      </div>
    </header>
  );
}
