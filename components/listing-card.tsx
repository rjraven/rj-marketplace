import Link from "next/link";

import { ListingImage } from "@/components/listing-image";
import { formatPrice } from "@/lib/format";
import type { Listing } from "@/lib/listings";

export function ListingCard({ listing, priority = false }: { listing: Listing; priority?: boolean }) {
  return (
    <Link href={`/listing/${listing.id}`} className="group focus-ring block rounded-lg" aria-label={`${listing.title}, ${formatPrice(listing.price)}`}>
      <div className="relative aspect-square overflow-hidden rounded-lg bg-fb-bg">
        <ListingImage
          src={listing.image_url}
          alt={listing.title}
          priority={priority}
          className="size-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
        />
      </div>
      <div className="pt-1.5 pb-2">
        <p className="text-[17px] leading-tight font-bold">{formatPrice(listing.price)}</p>
        <p className="mt-0.5 line-clamp-2 text-[15px] leading-snug text-fb-text">{listing.title}</p>
        <p className="mt-0.5 truncate text-[13px] text-fb-text-2">{listing.location || "Toledo City, Cebu"}</p>
      </div>
    </Link>
  );
}
