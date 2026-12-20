/* eslint-disable @next/next/no-img-element -- photos come from Supabase Storage or Wikimedia; a plain <img> keeps it simple and free */
import { ImageOff } from "lucide-react";

import { cn } from "@/lib/utils";

export function ListingImage({
  src,
  alt,
  className,
  priority = false,
}: {
  src: string | null;
  alt: string;
  className?: string;
  priority?: boolean;
}) {
  if (!src) {
    return (
      <div className={cn("grid place-items-center bg-fb-bg text-fb-text-2", className)}>
        <ImageOff aria-hidden className="size-10" />
        <span className="sr-only">No photo</span>
      </div>
    );
  }
  return (
    <img
      src={src}
      alt={alt}
      loading={priority ? "eager" : "lazy"}
      fetchPriority={priority ? "high" : "auto"}
      decoding="async"
      referrerPolicy="no-referrer"
      className={className}
    />
  );
}
