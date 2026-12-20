import Link from "next/link";

import { ListingImage } from "@/components/listing-image";
import { SoldBadge } from "@/components/sold-badge";
import { formatPrice } from "@/lib/format";
import type { Listing } from "@/lib/listings";

export function ListingCard({ listing, priority = false }: { listing: Listing; priority?: boolean }) {
  return (
    <Link href={`/listing/${listing.id}`} className="group focus-ring block rounded-lg" aria-label={`${listing.title}, ${listing.status === "sold" ? "sold" : formatPrice(listing.price)}`}>
      <div className="relative aspect-square overflow-hidden rounded-lg bg-fb-bg">
        <ListingImage
          src={listing.image_url}
          alt={listing.title}
          priority={priority}
          className="size-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
        />
        {listing.status === "sold" && <SoldBadge className="absolute top-2 left-2" />}
      </div>
      <div className="pt-1.5 pb-2">
        <p className="text-[17px] leading-tight font-bold">
          {listing.status === "sold" ? <span className="text-fb-text-2 line-through decoration-1">{formatPrice(listing.price)}</span> : formatPrice(listing.price)}
        </p>
        <p className="mt-0.5 line-clamp-2 text-[15px] leading-snug text-fb-text">{listing.title}</p>
        <p className="mt-0.5 truncate text-[13px] text-fb-text-2">{listing.location || "Toledo City, Cebu"}</p>
      </div>
    </Link>
  );
}
