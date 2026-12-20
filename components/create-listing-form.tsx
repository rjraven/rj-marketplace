"use client";

/* eslint-disable @next/next/no-img-element -- local preview of the chosen photo (a blob: URL) */
import { ImagePlus, LoaderCircle, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { CATEGORIES } from "@/lib/categories";
import { getSupabase, IMAGE_BUCKET } from "@/lib/supabase";
import { cn } from "@/lib/utils";
import { DEFAULT_LOCATION, IMAGE_EXTENSIONS, IMAGE_TYPES, LIMITS, validateImage, validateListing } from "@/lib/validation";

type Field = "photo" | "title" | "price" | "category" | "description" | "sellerEmail" | "location" | "form";
type Errors = Partial<Record<Field, string>>;

export function CreateListingForm() {
  const router = useRouter();
  const fileInput = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [values, setValues] = useState({
    title: "",
    price: "",
    category: "",
    description: "",
    sellerEmail: "",
    location: DEFAULT_LOCATION,
  });
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState<null | "uploading" | "saving">(null);

  // Free the preview memory when the photo changes or the page closes.
  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview]);

  function pickFile(f: File | null | undefined) {
    if (!f) return;
    const problem = validateImage(f);
    setErrors((e) => ({ ...e, photo: problem ?? undefined }));
    if (problem) return;
    setFile(f);
    setPreview(URL.createObjectURL(f));
  }

  function set<K extends keyof typeof values>(key: K, value: string) {
    setValues((v) => ({ ...v, [key]: value }));
    if (errors[key]) setErrors((e) => ({ ...e, [key]: undefined }));
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const check = validateListing(values);
    const photoProblem = validateImage(file);
    const next: Errors = check.ok ? {} : { ...check.errors };
    if (photoProblem) next.photo = photoProblem;
    if (Object.keys(next).length > 0 || !check.ok || !file) {
      setErrors(next);
      // Move to the first problem so it is easy to see.
      const first = (["photo", "title", "price", "category", "description", "sellerEmail", "location"] as const).find((k) => next[k]);
      if (first) document.getElementById(`f-${first}`)?.focus();
      return;
    }

    const supabase = getSupabase();
    if (!supabase) return setErrors({ form: "The database is not connected yet (run 2-supabase.bat)." });

    setErrors({});
    try {
      // 1) upload the photo to Supabase Storage
      setBusy("uploading");
      const ext = IMAGE_EXTENSIONS[file.type as (typeof IMAGE_TYPES)[number]];
      const path = `listings/${crypto.randomUUID()}.${ext}`;
      const up = await supabase.storage.from(IMAGE_BUCKET).upload(path, file, { contentType: file.type, upsert: false, cacheControl: "31536000" });
      if (up.error) throw new Error("photo");
      const imageUrl = supabase.storage.from(IMAGE_BUCKET).getPublicUrl(path).data.publicUrl;

      // 2) save the listing
      setBusy("saving");
      const { data, error } = await supabase
        .from("listings")
        .insert({ ...check.data, image_url: imageUrl })
        .select("id")
        .single();
      if (error || !data) throw new Error("listing");

      router.push(`/listing/${data.id}`);
      router.refresh();
    } catch (err) {
      setBusy(null);
      setErrors({
        form:
          err instanceof Error && err.message === "photo"
            ? "The photo could not be uploaded. Please try another photo (JPG, PNG, WebP or GIF, max 5 MB)."
            : "Your listing could not be saved. Please check your internet and try again.",
      });
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate className="mt-4 space-y-4">
      {/* ---------- photo ---------- */}
      <section className="rounded-lg bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.1)]">
        <div className="flex items-baseline justify-between">
          <h2 className="text-[17px] font-semibold">Photo</h2>
          <span className="text-[13px] text-fb-text-2">JPG, PNG, WebP or GIF · max 5 MB</span>
        </div>
        <input
          ref={fileInput}
          id="f-photo-input"
          type="file"
          accept={IMAGE_TYPES.join(",")}
          className="sr-only"
          tabIndex={-1}
          aria-hidden
          onChange={(e) => {
            pickFile(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        {preview ? (
          <div className="relative mt-3 overflow-hidden rounded-lg bg-fb-bg">
            <img src={preview} alt="Preview of your photo" className="mx-auto max-h-[360px] w-full object-contain" />
            <div className="absolute top-2 right-2 flex gap-2">
              <button
                type="button"
                onClick={() => fileInput.current?.click()}
                className="focus-ring rounded-md bg-white/95 px-3 py-1.5 text-[13px] font-semibold shadow hover:bg-white"
              >
                Change photo
              </button>
              <button
                type="button"
                aria-label="Remove photo"
                onClick={() => {
                  setFile(null);
                  setPreview(null);
                }}
                className="focus-ring grid size-8 place-items-center rounded-full bg-white/95 shadow hover:bg-white"
              >
                <X aria-hidden className="size-4" />
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            id="f-photo"
            onClick={() => fileInput.current?.click()}
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              pickFile(e.dataTransfer.files?.[0]);
            }}
            aria-describedby={errors.photo ? "f-photo-error" : undefined}
            className={cn(
              "focus-ring mt-3 flex h-52 w-full flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed border-fb-divider bg-fb-bg/60 text-fb-text hover:bg-fb-bg",
              dragging && "border-fb-blue bg-fb-blue-soft",
              errors.photo && "border-destructive",
            )}
          >
            <span className="grid size-10 place-items-center rounded-full bg-[#e4e6eb]">
              <ImagePlus aria-hidden className="size-5" />
            </span>
            <span className="text-[17px] font-semibold">Add photo</span>
            <span className="text-[13px] text-fb-text-2">or drag and drop</span>
          </button>
        )}
        <FieldError id="f-photo-error" text={errors.photo} />
      </section>

      {/* ---------- details ---------- */}
      <section className="space-y-3 rounded-lg bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.1)]">
        <h2 className="text-[17px] font-semibold">Details</h2>
        <TextField label="Title" name="title" value={values.title} onChange={(v) => set("title", v)} error={errors.title} maxLength={LIMITS.titleMax} placeholder="What are you selling?" />
        <TextField
          label="Price (₱)"
          name="price"
          value={values.price}
          onChange={(v) => set("price", v)}
          error={errors.price}
          inputMode="decimal"
          maxLength={14}
          placeholder="1,500"
          hint="Type 0 if it is free."
        />
        <Labeled label="Category" name="category" error={errors.category}>
          {(props) => (
            <select {...props} value={values.category} onChange={(e) => set("category", e.target.value)} className={cn(inputClass(!!errors.category), "appearance-auto")}>
              <option value="" disabled>
                Choose a category
              </option>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          )}
        </Labeled>
        <Labeled label="Description" name="description" error={errors.description} optional>
          {(props) => (
            <textarea
              {...props}
              rows={5}
              value={values.description}
              onChange={(e) => set("description", e.target.value)}
              maxLength={LIMITS.descriptionMax}
              placeholder="Condition, size, what is included..."
              className={cn(inputClass(!!errors.description), "h-auto resize-y py-2")}
            />
          )}
        </Labeled>
        <TextField label="Location" name="location" value={values.location} onChange={(v) => set("location", v)} error={errors.location} maxLength={LIMITS.locationMax} />
        <TextField
          label="Your email"
          name="sellerEmail"
          type="email"
          inputMode="email"
          autoComplete="email"
          value={values.sellerEmail}
          onChange={(v) => set("sellerEmail", v)}
          error={errors.sellerEmail}
          maxLength={LIMITS.emailMax}
          placeholder="you@gmail.com"
          hint="Shown on your listing so buyers can contact you."
        />
      </section>

      {errors.form && (
        <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-[15px] text-destructive">
          {errors.form}
        </p>
      )}

      <Button type="submit" size="lg" disabled={!!busy} className="w-full text-[15px] font-semibold hover:bg-fb-blue-hover">
        {busy && <LoaderCircle aria-hidden className="size-4 animate-spin" />}
        {busy === "uploading" ? "Uploading photo..." : busy === "saving" ? "Publishing..." : "Publish"}
      </Button>
    </form>
  );
}

const inputClass = (invalid: boolean) =>
  cn(
    "focus-ring h-11 w-full rounded-md border border-input bg-white px-3 text-[15px] placeholder:text-fb-text-2 focus-visible:border-fb-blue focus-visible:outline-0 focus-visible:ring-2 focus-visible:ring-fb-blue/30",
    invalid && "border-destructive",
  );

function FieldError({ id, text }: { id: string; text?: string }) {
  return text ? (
    <p id={id} className="mt-1 text-[13px] text-destructive">
      {text}
    </p>
  ) : null;
}

type ControlProps = { id: string; name: string; "aria-invalid": boolean; "aria-describedby"?: string };

function Labeled({
  label,
  name,
  error,
  hint,
  optional,
  children,
}: {
  label: string;
  name: string;
  error?: string;
  hint?: string;
  optional?: boolean;
  children: (props: ControlProps) => React.ReactNode;
}) {
  const hintId = useId();
  const id = `f-${name}`;
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-[15px] font-semibold">
        {label} {optional && <span className="font-normal text-fb-text-2">(optional)</span>}
      </label>
      {children({
        id,
        name,
        "aria-invalid": !!error,
        "aria-describedby": error ? `${id}-error` : hint ? hintId : undefined,
      })}
      {error ? (
        <FieldError id={`${id}-error`} text={error} />
      ) : hint ? (
        <p id={hintId} className="mt-1 text-[13px] text-fb-text-2">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

function TextField({
  label,
  name,
  value,
  onChange,
  error,
  hint,
  ...rest
}: {
  label: string;
  name: string;
  value: string;
  onChange: (v: string) => void;
  error?: string;
  hint?: string;
} & Omit<React.ComponentProps<"input">, "onChange" | "value" | "name">) {
  return (
    <Labeled label={label} name={name} error={error} hint={hint}>
      {(props) => <input {...rest} {...props} value={value} onChange={(e) => onChange(e.target.value)} className={inputClass(!!error)} />}
    </Labeled>
  );
}
