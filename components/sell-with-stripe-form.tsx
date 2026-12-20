"use client";

import { LoaderCircle } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { isValidEmail, LIMITS } from "@/lib/validation";

export function SellWithStripeForm({ initialError }: { initialError?: string }) {
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | undefined>(initialError);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!isValidEmail(email)) return setError("That email does not look right (example: you@gmail.com).");
    setError(undefined);
    setBusy(true);
    try {
      const res = await fetch("/api/stripe/connect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const body = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
      if (!res.ok || !body.url) throw new Error(body.error ?? "Stripe could not start onboarding. Please try again.");
      window.location.assign(body.url); // Stripe's hosted onboarding
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate className="mt-5">
      <label htmlFor="seller-email" className="mb-1 block text-[15px] font-semibold">
        Your seller email
      </label>
      <Input
        id="seller-email"
        type="email"
        inputMode="email"
        autoComplete="email"
        placeholder="you@gmail.com"
        maxLength={LIMITS.emailMax}
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        aria-invalid={!!error}
        aria-describedby={error ? "seller-email-error" : undefined}
        className={cn("h-11 bg-white text-[15px] md:text-[15px]", error && "border-destructive")}
      />
      {error && (
        <p id="seller-email-error" role="alert" className="mt-1 text-[13px] text-destructive">
          {error}
        </p>
      )}
      <Button type="submit" size="lg" disabled={busy} className="mt-4 w-full bg-[#635bff] text-[15px] font-semibold hover:bg-[#5249e0]">
        {busy && <LoaderCircle aria-hidden className="size-4 animate-spin" />}
        {busy ? "Opening Stripe..." : "Connect with Stripe"}
      </Button>
      <p className="mt-2 text-center text-[13px] text-fb-text-2">You will finish on Stripe&apos;s website, then come back here.</p>
    </form>
  );
}
