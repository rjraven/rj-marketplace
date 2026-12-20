import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Mail, MapPin, Tag } from "lucide-react";

import { BuyBox } from "@/components/buy-box";
import { CategoryIcon } from "@/components/category-icon";
import { ListingImage } from "@/components/listing-image";
import { MessageSeller } from "@/components/message-seller";
import { LoadError, SetupNotice } from "@/components/notice";
import { findCategory } from "@/lib/categories";
import { formatPrice, listedText } from "@/lib/format";
import { getListing } from "@/lib/listings";
import { purchaseState } from "@/lib/payments";
import { getPurchasable } from "@/lib/server/payments-db";
import { SoldBadge } from "@/components/sold-badge";
import { buildHref } from "@/lib/search";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/listing/[id]">): Promise<Metadata> {
  const { id } = await params;
  const { listing } = await getListing(id);
  return listing
    ? { title: listing.title, description: `${formatPrice(listing.price)} · ${listing.location ?? ""}` }
    : { title: "Listing not found" };
}

export default async function ListingPage({ params, searchParams }: PageProps<"/listing/[id]">) {
  const { id } = await params;
  const sp = await searchParams;
  const { listing, error } = await getListing(id);
  if (error === "not-configured") return <SetupNotice />;
  if (error) return <LoadError what="this listing" />;
  if (!listing) notFound();

  const purchasable = await getPurchasable([listing.id]);
  const buyState = purchaseState(listing, !!purchasable[listing.id]);
  const checkout = typeof sp.checkout === "string" ? sp.checkout : undefined;

  const category = findCategory(listing.category);

  return (
    <main className="flex flex-1 flex-col bg-fb-bg lg:flex-row">
      {/* ---------- big photo (left) ---------- */}
      <section aria-label="Photo" className="relative flex min-h-[320px] items-center justify-center overflow-hidden bg-[#18191a] lg:min-h-[calc(100dvh-3.5rem)] lg:flex-1">
        {listing.image_url && (
          // blurred copy of the photo fills the dark background, like Facebook
          // eslint-disable-next-line @next/next/no-img-element
          <img aria-hidden alt="" src={listing.image_url} referrerPolicy="no-referrer" className="absolute inset-0 size-full scale-110 object-cover opacity-40 blur-2xl" />
        )}
        <ListingImage
          src={listing.image_url}
          alt={listing.title}
          priority
          className="relative max-h-[70vh] w-full object-contain lg:max-h-[calc(100dvh-3.5rem)]"
        />
        <Link
          href="/"
          className="focus-ring absolute top-3 left-3 grid size-10 place-items-center rounded-full bg-black/45 text-white hover:bg-black/60"
          aria-label="Back to Marketplace"
        >
          <ArrowLeft aria-hidden className="size-5" />
        </Link>
      </section>

      {/* ---------- details (right) ---------- */}
      <aside className="w-full shrink-0 bg-white lg:sticky lg:top-14 lg:h-[calc(100dvh-3.5rem)] lg:w-[380px] lg:overflow-y-auto lg:shadow-[-1px_0_3px_rgba(0,0,0,0.08)] xl:w-[420px]">
        <div className="p-4">
          {listing.status === "sold" && <SoldBadge size="lg" className="mb-2" />}
          <h1 className="text-[24px] leading-tight font-bold break-words">{listing.title}</h1>
          <p className="mt-1 text-[17px] font-medium">{formatPrice(listing.price)}</p>
          <p className="mt-2 flex items-start gap-1.5 text-[13px] text-fb-text-2">
            <MapPin aria-hidden className="mt-px size-3.5 shrink-0" />
            {listedText(listing.created_at, listing.location)}
          </p>
          <BuyBox listingId={listing.id} state={buyState} checkout={checkout} />

          <hr className="my-4 border-fb-divider/70" />

          <h2 className="text-[17px] font-semibold">Details</h2>
          <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-6 gap-y-1.5 text-[15px]">
            <dt className="text-fb-text-2">Category</dt>
            <dd>
              <Link href={buildHref({ category })} className="focus-ring inline-flex items-center gap-1.5 rounded font-medium text-fb-blue-text hover:underline">
                <CategoryIcon category={category} className="size-4" />
                {listing.category}
              </Link>
            </dd>
            <dt className="text-fb-text-2">Price</dt>
            <dd className="flex items-center gap-1.5">
              <Tag aria-hidden className="size-4 text-fb-text-2" />
              {formatPrice(listing.price)}
            </dd>
          </dl>
          {listing.description && (
            <p className="mt-3 text-[15px] leading-relaxed break-words whitespace-pre-line text-fb-text">
              <Linkify text={listing.description} />
            </p>
          )}

          <hr className="my-4 border-fb-divider/70" />

          <h2 className="text-[17px] font-semibold">Seller information</h2>
          <p className="mt-2 flex items-center gap-2 text-[15px]">
            <span className="grid size-9 place-items-center rounded-full bg-fb-bg">
              <Mail aria-hidden className="size-[18px] text-fb-text-2" />
            </span>
            <a href={`mailto:${listing.seller_email}`} className="focus-ring rounded font-medium break-all hover:underline">
              {listing.seller_email}
            </a>
          </p>

          <div className="mt-4 rounded-lg border border-fb-divider/70 p-3 shadow-[0_1px_2px_rgba(0,0,0,0.06)]">
            <MessageSeller listingId={listing.id} />
          </div>
        </div>
      </aside>
    </main>
  );
}

/** Turns https:// links in a description (photo credits) into safe links. */
function Linkify({ text }: { text: string }) {
  return text.split(/(https:\/\/\S+)/g).map((part, i) => {
    if (!part.startsWith("https://")) return part;
    // "(https://x.org/a_(b).jpg)" -> keep the photo's own "( )" but not the closing one around it
    let url = part;
    let tail = "";
    while (/[).,;]$/.test(url) && (url.match(/\(/g)?.length ?? 0) < (url.match(/\)/g)?.length ?? 0) + (/[.,;]$/.test(url) ? 1 : 0)) {
      tail = url.slice(-1) + tail;
      url = url.slice(0, -1);
    }
    const shown = url.replace(/^https:\/\//, "");
    return (
      <span key={i}>
        <a href={url} target="_blank" rel="noopener noreferrer nofollow" className="text-fb-blue-text [overflow-wrap:anywhere] hover:underline">
          {shown.length > 34 ? `${shown.slice(0, 32)}...` : shown}
        </a>
        {tail}
      </span>
    );
  });
}
