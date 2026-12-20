# RJ's Marketplace

A **Facebook Marketplace-style** app for buying and selling around Cebu. Post a listing with a photo, browse the grid, filter by category, search by keyword, open a listing, and message the seller. Built for **SUpost Test 3**.

<!-- LIVE-LINK -->
**Live demo:** https://rj-marketplace-chi.vercel.app
<!-- /LIVE-LINK -->

No login needed. Everything below works on the live site.

![Home grid](screenshots/01-home-grid.png)

## Features

- **Create a listing**: photo (with preview, drag and drop), title, price, category, description, location, seller email. The photo goes to **Supabase Storage**, the listing to **Supabase Postgres**. Friendly error messages for every field.
- **Home grid**: all listings, newest first, in a responsive grid (2 columns on a phone, up to 6 on a wide screen). Square photo, **bold price**, title and location on each card.
- **Categories**: the 16 Facebook Marketplace categories in a left sidebar on desktop, and swipeable tabs on a phone.
- **Listing page** (`/listing/[id]`): big photo on the left; title, price, "Listed 2 hours ago in Toledo City, Cebu", category, description and seller email on the right.
- **Message Seller**: the buyer types their email + message, it is saved in Supabase and the page says **"Message sent! The seller will receive an email."**
- **Bonus – keyword search**: searches the title and description (every word must match), works together with the category filter, and lives in the URL, e.g. `/?q=bike&category=Sporting+Goods`, so a search can be shared or bookmarked.
- **Bonus – real email to the seller**: a server-side Next.js route sends the seller an email with **Resend** (reply-to = the buyer, so the seller just presses Reply). If the Resend key is missing or Resend is down, the message is still saved and nothing crashes.
- Prices in Philippine pesos with thousands separators (₱68,000; ₱1,234.50; 0 shows as **Free**).
- 8 sample listings in Cebu with fake `sellerN@example.com` emails and free-to-use photos (credits below).

## Tech

- [Next.js](https://nextjs.org) 16 (App Router) + React 19 + TypeScript
- Tailwind CSS 4 + shadcn/ui (Button, Input, Textarea) + lucide icons
- Supabase: Postgres + Row Level Security, Storage (`@supabase/supabase-js`)
- Resend (REST API, server-side only) for seller emails
- Vitest unit tests
- Hosted on Vercel

## Security & privacy notes (the repo is public)

- The browser uses **only** the public project URL and the **anon / publishable key** (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`). The Supabase **service_role / secret key** and the **database password** are never used or saved anywhere.
- `RESEND_API_KEY` is **server-only** (no `NEXT_PUBLIC_` prefix), read only in [`app/api/messages/route.ts`](app/api/messages/route.ts), never sent to the browser.
- Keys live only in `.env.local`, which `.gitignore` blocks (with `.vercel` and `supabase/.temp`). [`.env.example`](.env.example) has the names with empty values.
- **Row Level Security is ON** for every table:

  | With the public key | Read | Add | Edit | Delete |
  | --- | --- | --- | --- | --- |
  | `listings` | ✅ | ✅ (checked: price ≥ 0, valid email, real category, title 3–255, photo from our bucket) | ❌ | ❌ |
  | `messages` | ❌ **private** | ✅ (1–1000 characters, valid email) | ❌ | ❌ |
  | `listing-images` bucket | ✅ | ✅ (images only: JPG/PNG/WebP/GIF, max 5 MB) | ❌ | ❌ |

- **Messages are private**: nobody can read them with the public key, so buyer emails are never exposed. A message's `seller_email` is **copied from the listing by a database trigger** — the browser is not even allowed to send that column.
- Visitors cannot pick ids or timestamps (column-level permissions; the server sets the time).
- **Rate limit**: the same buyer can send at most 3 messages about the same listing in 10 minutes — checked in the API route **and** in the database trigger (so it also works across servers).
- The email route validates all input, only accepts JSON from this site's own pages, caps the body size, and HTML-escapes the message in the email.
- [`scripts/privacy-check.mjs`](scripts/privacy-check.mjs) tests all of this against the real project with the public key (run by `2-supabase.bat` and before every publish). Example result:

  ```
  PASS  Anyone can READ listings  -> 8 listing(s) visible
  PASS  Public can NOT read messages (buyer emails are private)  -> refused: HTTP 401 permission denied for table messages
  PASS  Public can NOT read buyer_email  -> refused: HTTP 401
  PASS  Browser can NOT choose a message's seller_email  -> refused: HTTP 401
  PASS  Public can NOT edit listings  -> refused: HTTP 401
  PASS  Public can NOT delete listings  -> refused: HTTP 401
  PASS  Public can NOT delete messages  -> refused: HTTP 401
  ```
- **Secret scan before every push**: [`scripts/secret-scan.mjs`](scripts/secret-scan.mjs) checks every file Git would upload and stops if it finds anything that looks like a key, token, password, or a `.env` / `.vercel` / `supabase/.temp` file.

All database rules are in [`supabase/migrations/`](supabase/migrations).

## How to run

**Windows, the easy way (double-click, in order):**

| File | What it does |
| --- | --- |
| `1-setup.bat` | Installs Node.js LTS, Git, GitHub CLI and Vercel CLI if missing, logs you in to GitHub + Vercel, runs `npm install` |
| `2-supabase.bat` | Links a new free Supabase project, runs the migrations (tables, RLS, bucket, sample listings), saves the public URL + key to `.env.local`, runs the privacy check |
| `3-email.bat` | *(optional)* Asks once for your Resend API key (hidden), sends a test email, saves it to `.env.local` and Vercel |
| `4-run-local.bat` | Runs the tests, starts the app, opens http://localhost:3000 |
| `5-publish.bat` | First publish: tests + build, privacy check, secret scan, public GitHub repo, Vercel production deploy, links saved to `LINKS.txt` |
| `6-update.bat` | After any change: tests + build, secret scan, commit + push, deploy to production |

**Any computer (terminal):**

```bash
npm install
cp .env.example .env.local        # fill in your Supabase URL + anon key (Resend key optional)
npx supabase link --project-ref <your-project-id>
npx supabase db push              # tables, RLS, trigger, bucket, 8 sample listings
npm test                          # Vitest
npm run dev                       # http://localhost:3000
```

> **Resend free plan:** until you verify a domain, Resend only delivers to your own address. Set `EMAIL_TEST_INBOX` to that address and every seller email is delivered there (the email says which seller it was for). Remove it after verifying a domain to email the real sellers.

## Project layout

```
app/page.tsx                    home: grid + category sidebar/tabs + search (server-rendered)
app/listing/[id]/page.tsx       listing page
app/create/page.tsx             create listing page
app/api/messages/route.ts       save message + email the seller (Resend, server-only)
components/                     top bar, sidebar, cards, forms, shadcn/ui
lib/validation.ts               price, email, title, category, message, photo rules
lib/search.ts                   URL filters, keyword search, category filter
lib/format.ts                   ₱ prices, "2 hours ago"
lib/email.ts, lib/rate-limit.ts seller email + rate limit
lib/*.test.ts                   unit tests
supabase/migrations/            tables + RLS + triggers, photo bucket, sample listings
scripts/                        setup, privacy check, secret scan, Vercel helpers (used by the .bat files)
```

## Screenshots

| Category filter | Search |
| --- | --- |
| ![Category filter](screenshots/02-category-filter.png) | ![Search](screenshots/03-search.png) |

| Create listing | Listing page | Message sent |
| --- | --- | --- |
| ![Create listing](screenshots/04-create-listing.png) | ![Listing page](screenshots/05-listing-detail.png) | ![Message sent](screenshots/06-message-sent.png) |

## Photo credits

The sample listing photos are from Wikimedia Commons (each listing's description also has its credit and link):

- [Honda Click 125 right side](https://commons.wikimedia.org/wiki/File:Honda_Click_125_right_side.jpg) by Addvisor, CC BY-SA 4.0
- [IBM Thinkpad R51](https://commons.wikimedia.org/wiki/File:IBM_Thinkpad_R51.jpg) by André Karwath aka Aka, CC BY-SA 4.0
- [00 Walden Acoustic Guitar D310e 01](https://commons.wikimedia.org/wiki/File:00_Walden_Acoustic_Guitar_D310e_01.jpg) by Elmschrat, CC BY-SA 4.0
- [Rival Rice Cooker](https://commons.wikimedia.org/wiki/File:Rival_Rice_Cooker.jpg) by Jugo Yokomizo, CC BY-SA 4.0
- [Potted Succulents (Unsplash)](https://commons.wikimedia.org/wiki/File:Potted_Succulents_(Unsplash).jpg) by Noom Peerapong, CC0
- [Rubiks cube by keqs](https://commons.wikimedia.org/wiki/File:Rubiks_cube_by_keqs.jpg) by Lars Karlsson (Keqs), CC BY-SA 3.0
- [Professional Sneakers](https://commons.wikimedia.org/wiki/File:Professional_Sneakers_-_Sneakers_for_hostesses,_pilots_and_other_professionals._Comfortable_sneakers_produced_in_leather_inside_and_outside.jpg) by Ricardovfo, CC BY-SA 4.0
- [Cube, Cyclingworld Europe 2024, Meerbusch (P1180003)](https://commons.wikimedia.org/wiki/File:Cube,_Cyclingworld_Europe_2024,_Meerbusch_(P1180003).jpg) by Matti Blume, CC BY-SA 4.0

---

Built by RJ Raven Lariosa · [github.com/rjraven](https://github.com/rjraven) · made with AI help (Claude)
