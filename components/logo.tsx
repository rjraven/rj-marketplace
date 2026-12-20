import Link from "next/link";

/** Blue round "RJ" badge (in the spirit of the Facebook "f", but our own) + "Marketplace". */
export function Logo({ showWord = true }: { showWord?: boolean }) {
  return (
    <Link href="/" className="focus-ring flex shrink-0 items-center gap-2 rounded-full" aria-label="RJ's Marketplace home">
      <span className="grid size-10 place-items-center rounded-full bg-fb-blue text-[17px] font-bold tracking-tight text-white select-none">
        RJ
      </span>
      {showWord && <span className="hidden text-[22px] font-bold tracking-tight text-fb-text sm:inline">Marketplace</span>}
    </Link>
  );
}
