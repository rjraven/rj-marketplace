import { cn } from "@/lib/utils";

export function SoldBadge({ className, size = "sm" }: { className?: string; size?: "sm" | "lg" }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-md bg-[#e41e3f] font-bold tracking-wide text-white uppercase shadow-sm",
        size === "lg" ? "px-3 py-1 text-[15px]" : "px-2 py-0.5 text-[12px]",
        className,
      )}
    >
      Sold
    </span>
  );
}
