import { FlaskConical } from "lucide-react";

/** Yellow strip on every page: payments are Stripe sandbox only. */
export function TestModeBanner() {
  return (
    <div role="note" className="border-b border-amber-300 bg-amber-100 px-3 py-1.5 text-center text-[13px] text-amber-950">
      <FlaskConical aria-hidden className="mr-1.5 -mt-0.5 inline size-4" />
      <b>Test mode</b> — use card <b className="font-mono tracking-wide">4242 4242 4242 4242</b>, any future date, any CVC. No real money.
    </div>
  );
}
