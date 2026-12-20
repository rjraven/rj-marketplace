// Display helpers: prices in Philippine pesos and "2 hours ago" times.

const peso0 = new Intl.NumberFormat("en-PH", { minimumFractionDigits: 0, maximumFractionDigits: 0 });
const peso2 = new Intl.NumberFormat("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** 1500 -> "₱1,500", 1500.5 -> "₱1,500.50", 0 -> "Free" (like Facebook Marketplace). */
export function formatPrice(value: number | string): string {
  const n = typeof value === "string" ? Number(value) : value;
  if (!Number.isFinite(n) || n < 0) return "₱—";
  if (n === 0) return "Free";
  const whole = Math.round(n * 100) % 100 === 0;
  return `₱${(whole ? peso0 : peso2).format(n)}`;
}

const UNITS: [limitSeconds: number, seconds: number, name: string][] = [
  [60 * 60, 60, "minute"],
  [60 * 60 * 24, 60 * 60, "hour"],
  [60 * 60 * 24 * 7, 60 * 60 * 24, "day"],
  [60 * 60 * 24 * 30, 60 * 60 * 24 * 7, "week"],
  [60 * 60 * 24 * 365, 60 * 60 * 24 * 30, "month"],
  [Infinity, 60 * 60 * 24 * 365, "year"],
];

/** "just now", "a minute ago", "2 hours ago", "3 days ago", "a week ago", "2 months ago". */
export function timeAgo(date: string | Date, now: Date = new Date()): string {
  const then = typeof date === "string" ? new Date(date) : date;
  const secs = Math.max(0, Math.floor((now.getTime() - then.getTime()) / 1000));
  if (!Number.isFinite(secs)) return "";
  if (secs < 60) return "just now";
  for (const [limit, size, name] of UNITS) {
    if (secs < limit) {
      const n = Math.floor(secs / size);
      return n === 1 ? `${name === "hour" ? "an" : "a"} ${name} ago` : `${n} ${name}s ago`;
    }
  }
  return "";
}

/** "Listed 2 hours ago in Toledo City, Cebu" */
export function listedText(createdAt: string, location: string | null, now?: Date): string {
  const where = location?.trim() ? ` in ${location.trim()}` : "";
  return `Listed ${timeAgo(createdAt, now)}${where}`;
}
