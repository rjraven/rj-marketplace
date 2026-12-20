"use client";

import { CircleCheck, LoaderCircle, Send } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { LIMITS, validateMessage } from "@/lib/validation";
import { cn } from "@/lib/utils";

type Errors = Partial<Record<"buyerEmail" | "message" | "form", string>>;

/** "Send seller a message" box. Saves the message in Supabase (through /api/messages). */
export function MessageSeller({ listingId }: { listingId: string }) {
  const [buyerEmail, setBuyerEmail] = useState("");
  const [message, setMessage] = useState("Hi, is this still available?");
  const [errors, setErrors] = useState<Errors>({});
  const [status, setStatus] = useState<"idle" | "sending" | "sent">("idle");

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const check = validateMessage({ listingId, buyerEmail, message });
    if (!check.ok) {
      setErrors({ buyerEmail: check.errors.buyerEmail, message: check.errors.message, form: check.errors.listingId });
      return;
    }
    setErrors({});
    setStatus("sending");
    try {
      const res = await fetch("/api/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ listingId, buyerEmail, message }),
      });
      const body = (await res.json().catch(() => ({}))) as { error?: string; errors?: Errors };
      if (!res.ok) {
        setErrors(body.errors ?? { form: body.error ?? "Your message could not be sent. Please try again." });
        setStatus("idle");
        return;
      }
      setStatus("sent");
    } catch {
      setErrors({ form: "No connection. Please check your internet and try again." });
      setStatus("idle");
    }
  }

  if (status === "sent") {
    return (
      <div role="status" className="flex flex-col items-center px-2 py-4 text-center">
        <CircleCheck aria-hidden className="size-10 text-fb-green" />
        <p className="mt-2 text-[17px] font-semibold">Message sent! The seller will receive an email.</p>
        <p className="mt-1 text-[13px] text-fb-text-2">The seller can reply to you at {buyerEmail.trim().toLowerCase()}.</p>
        <button
          type="button"
          onClick={() => {
            setStatus("idle");
            setMessage("");
          }}
          className="focus-ring mt-3 rounded-md bg-fb-bg px-3 py-1.5 text-[15px] font-semibold hover:bg-[#e4e6eb]"
        >
          Send another message
        </button>
      </div>
    );
  }

  const sending = status === "sending";
  return (
    <form onSubmit={onSubmit} noValidate aria-labelledby="msg-heading">
      <h2 id="msg-heading" className="flex items-center gap-2 text-[17px] font-semibold">
        <Send aria-hidden className="size-[18px] text-fb-blue" />
        Send seller a message
      </h2>

      <label htmlFor="buyer-email" className="mt-3 block text-[13px] font-semibold text-fb-text-2">
        Your email
      </label>
      <Input
        id="buyer-email"
        type="email"
        inputMode="email"
        autoComplete="email"
        value={buyerEmail}
        onChange={(e) => setBuyerEmail(e.target.value)}
        placeholder="you@gmail.com"
        maxLength={LIMITS.emailMax}
        aria-invalid={!!errors.buyerEmail}
        aria-describedby={errors.buyerEmail ? "buyer-email-error" : undefined}
        className={cn(
          "mt-1 h-10 border-transparent bg-fb-bg text-[15px] shadow-none md:text-[15px]",
          errors.buyerEmail && "border-destructive",
        )}
      />
      {errors.buyerEmail && (
        <p id="buyer-email-error" className="mt-1 text-[13px] text-destructive">
          {errors.buyerEmail}
        </p>
      )}

      <label htmlFor="buyer-message" className="mt-3 block text-[13px] font-semibold text-fb-text-2">
        Message
      </label>
      <Textarea
        id="buyer-message"
        rows={3}
        value={message}
        onChange={(e) => setMessage(e.target.value)}
        maxLength={LIMITS.messageMax}
        aria-invalid={!!errors.message}
        aria-describedby={errors.message ? "buyer-message-error" : "buyer-message-count"}
        className={cn(
          "mt-1 min-h-20 resize-y border-transparent bg-fb-bg text-[15px] shadow-none md:text-[15px]",
          errors.message && "border-destructive",
        )}
      />
      <div className="flex justify-between gap-2 text-[13px]">
        <p id="buyer-message-error" className="text-destructive">
          {errors.message}
        </p>
        <p id="buyer-message-count" className="shrink-0 text-fb-text-2">
          {message.trim().length}/{LIMITS.messageMax}
        </p>
      </div>

      {errors.form && (
        <p role="alert" className="mt-2 rounded-md bg-red-50 px-3 py-2 text-[13px] text-destructive">
          {errors.form}
        </p>
      )}

      <Button type="submit" disabled={sending} className="mt-3 h-9 w-full text-[15px] font-semibold hover:bg-fb-blue-hover">
        {sending ? <LoaderCircle aria-hidden className="size-4 animate-spin" /> : null}
        {sending ? "Sending..." : "Send"}
      </Button>
    </form>
  );
}
