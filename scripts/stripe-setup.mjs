// Used by 7-stripe.bat. Sets up Stripe Connect payments (SANDBOX / TEST MODE ONLY):
//   1. asks ONCE for your Stripe test keys (pk_test_ visible, sk_test_ hidden); refuses live keys,
//   2. gets the Supabase SERVER key with the Supabase CLI (never printed),
//   3. creates the Stripe CONNECT webhook for https://<your live site>/api/stripe/webhook
//      (checkout.session.completed + account.updated) and saves its whsec_ secret,
//   4. saves everything to .env.local (private, blocked by .gitignore).
// No key is ever printed in full or written to a file that goes to GitHub.
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline/promises";

import Stripe from "stripe";

const isWin = process.platform === "win32";
const WEBHOOK_EVENTS = ["checkout.session.completed", "account.updated"];

function fail(msg) {
  console.error(`\n[X] ${msg}`);
  process.exit(1);
}
const mask = (v) => (v ? `${v.slice(0, v.indexOf("_", 3) + 1)}****${v.slice(-4)}` : "(none)");

function readEnv(file) {
  const vars = {};
  if (!existsSync(file)) return vars;
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m) vars[m[1]] = m[2].replace(/^["']|["']$/g, "").trim();
  }
  return vars;
}

function saveEnv(updates) {
  const lines = existsSync(".env.local") ? readFileSync(".env.local", "utf8").split(/\r?\n/) : [];
  const names = Object.keys(updates);
  const kept = lines.filter((l) => l.trim() && !names.some((n) => l.startsWith(`${n}=`)));
  writeFileSync(".env.local", [...kept, ...names.map((n) => `${n}=${updates[n]}`), ""].join("\r\n"));
}

/** Reads one line without showing it (shows * instead). Right-click or Ctrl+V pastes. */
function askHidden(question) {
  return new Promise((resolve) => {
    const { stdin, stdout } = process;
    stdout.write(question);
    if (!stdin.isTTY) {
      const rl = createInterface({ input: stdin });
      rl.once("line", (l) => (rl.close(), resolve(l.trim())));
      return;
    }
    let value = "";
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding("utf8");
    const onData = (chunk) => {
      for (const ch of chunk) {
        if (ch === "\r" || ch === "\n") {
          stdin.setRawMode(false);
          stdin.pause();
          stdin.removeListener("data", onData);
          stdout.write("\n");
          return resolve(value.trim());
        }
        if (ch === "\u0003") {
          stdout.write("\n");
          process.exit(1);
        }
        if (ch === "\b" || ch === "\u007f") {
          if (value.length) {
            value = value.slice(0, -1);
            stdout.write("\b \b");
          }
        } else if (ch >= " ") {
          value += ch;
          stdout.write("*");
        }
      }
    };
    stdin.on("data", onData);
  });
}

async function ask(question) {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const a = (await rl.question(question)).trim();
  rl.close();
  return a;
}

const quoteArg = (a) => (/^[A-Za-z0-9_@./:=+-]+$/.test(a) ? a : `"${String(a).replace(/"/g, '""')}"`);
function supabase(args, { capture = false } = {}) {
  const full = ["--yes", "supabase@latest", ...args];
  const r = spawnSync(isWin ? ["npx.cmd", ...full].map(quoteArg).join(" ") : "npx", isWin ? [] : full, {
    stdio: capture ? ["inherit", "pipe", "pipe"] : "inherit",
    encoding: "utf8",
    shell: isWin,
  });
  return { ok: r.status === 0, out: r.stdout ?? "" };
}

const jwtRole = (k) => {
  try {
    return JSON.parse(Buffer.from(String(k).split(".")[1], "base64url").toString("utf8")).role;
  } catch {
    return null;
  }
};
const isServerKey = (k) => /^sb_secret_[A-Za-z0-9_-]{20,}$/.test(k) || jwtRole(k) === "service_role";

const env = readEnv(".env.local");
if (!env.NEXT_PUBLIC_SUPABASE_URL) fail(".env.local has no Supabase settings. Run 2-supabase.bat first.");

// ---------------------------------------------------------------- 1. Stripe test keys
console.log("\n[1/4] Your Stripe TEST keys (Stripe dashboard > Developers > API keys, in the SANDBOX)");
let pk = env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY ?? "";
let sk = env.STRIPE_SECRET_KEY ?? "";
const haveSaved = /^pk_test_/.test(pk) && /^sk_test_/.test(sk);
let keep = false;
if (haveSaved) {
  keep = (await ask(`      Keys already saved (${mask(pk)}, ${mask(sk)}). Press Enter to keep them, or type N to paste new ones: `)).toLowerCase() !== "n";
}
if (!keep) {
  for (let i = 0; i < 3; i++) {
    // Hidden too, so a secret key pasted here by mistake never shows on screen.
    pk = await askHidden("      Paste the PUBLISHABLE key (starts with pk_test_; hidden) and press Enter: ");
    if (/^pk_live_/.test(pk)) fail("That is a LIVE key. This project is test mode only. Use the sandbox keys (pk_test_...).");
    if (/^pk_test_[A-Za-z0-9]{20,}$/.test(pk)) break;
    if (/^(sk|rk)_/.test(pk)) {
      console.log("      That was the SECRET key (sk_...). Paste the PUBLISHABLE key (pk_test_...) first; the secret key comes next.");
      continue;
    }
    console.log("      That does not look like a pk_test_ key. Try again.");
  }
  if (!/^pk_test_[A-Za-z0-9]{20,}$/.test(pk)) fail("No valid pk_test_ key. Run 7-stripe.bat again.");
  for (let i = 0; i < 3; i++) {
    sk = await askHidden("      Paste the SECRET key (starts with sk_test_; hidden) and press Enter: ");
    if (/^pk_/.test(sk)) {
      console.log("      That was the publishable key again. Copy the SECRET key (sk_test_...) and paste it here.");
      continue;
    }
    if (/^(sk|rk)_live_/.test(sk)) fail("STOP: that is a LIVE key. Nothing was saved. Use the sandbox secret key (sk_test_...).");
    if (/^sk_test_[A-Za-z0-9]{20,}$/.test(sk)) break;
    console.log("      That does not look like a sk_test_ key (restricted rk_ keys are not used here). Try again.");
  }
  if (!/^sk_test_[A-Za-z0-9]{20,}$/.test(sk)) fail("No valid sk_test_ key. Run 7-stripe.bat again.");
}

const stripe = new Stripe(sk, { maxNetworkRetries: 1, timeout: 20_000 });
let platform;
try {
  platform = await stripe.accounts.retrieve();
} catch (e) {
  fail(`Stripe did not accept the secret key (${e?.message ?? e}). Check that you copied the sandbox sk_test_ key.`);
}
console.log(`      OK - Stripe sandbox account ${platform.id} (${platform.country ?? "?"}), test mode.`);
saveEnv({ NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: pk, STRIPE_SECRET_KEY: sk });

// ---------------------------------------------------------------- 2. Supabase server key
console.log("\n[2/4] Getting the Supabase SERVER key (stays private; never printed)...");
let serverKey = env.SUPABASE_SERVICE_ROLE_KEY ?? "";
if (!isServerKey(serverKey)) {
  const ref = existsSync("supabase/.temp/project-ref") ? readFileSync("supabase/.temp/project-ref", "utf8").trim() : "";
  if (!/^[a-z0-9]{10,40}$/.test(ref)) fail("This folder is not linked to Supabase. Run 2-supabase.bat first.");
  for (const extra of [["--reveal"], []]) {
    const r = supabase(["projects", "api-keys", "--project-ref", ref, "-o", "json", ...extra], { capture: true });
    if (!r.ok) continue;
    let keys = [];
    try {
      keys = JSON.parse(r.out.slice(r.out.search(/[[{]/)));
    } catch {}
    const candidates = (Array.isArray(keys) ? keys : []).map((k) => String(k.api_key ?? ""));
    serverKey = candidates.find((k) => /^sb_secret_[A-Za-z0-9_-]{20,}$/.test(k)) ?? candidates.find((k) => jwtRole(k) === "service_role") ?? "";
    if (serverKey) break;
  }
  if (!isServerKey(serverKey)) {
    console.log("      The CLI did not show the server key. Copy it from the Supabase dashboard instead:");
    console.log(`      https://supabase.com/dashboard/project/${ref}/settings/api-keys  >  Secret keys  >  copy`);
    serverKey = await askHidden("      Paste the Supabase SECRET key (sb_secret_... or service_role; hidden): ");
    if (!isServerKey(serverKey)) fail("That is not a Supabase secret / service_role key. Run 7-stripe.bat again.");
  }
}
saveEnv({ SUPABASE_SERVICE_ROLE_KEY: serverKey });
console.log(`      OK - saved to .env.local as SUPABASE_SERVICE_ROLE_KEY (${serverKey.startsWith("sb_secret_") ? "sb_secret_****" : "service_role ****"}).`);

// ---------------------------------------------------------------- 3. database migration
console.log("\n[3/4] Adding the payments tables to Supabase (sellers, orders, Sold status)...\n");
if (!supabase(["db", "push", "--linked", "--yes"]).ok) fail("supabase db push failed. Read the message above, then run 7-stripe.bat again (safe to repeat).");

// ---------------------------------------------------------------- 4. Connect webhook
console.log("\n[4/4] Creating the Stripe CONNECT webhook for your live site...");
const links = existsSync("LINKS.txt") ? readFileSync("LINKS.txt", "utf8") : "";
const site = links.match(/Live site \(production\):\s*(https:\/\/[a-z0-9.-]+\.vercel\.app)/i)?.[1];
if (!site) fail("LINKS.txt has no live site link. Run 5-publish.bat first, then 7-stripe.bat.");
const url = `${site}/api/stripe/webhook`;

const existing = (await stripe.webhookEndpoints.list({ limit: 100 })).data.filter((w) => w.url === url);
const saved = readEnv(".env.local").STRIPE_WEBHOOK_SECRET ?? "";
const ok = existing.find((w) => w.status === "enabled" && WEBHOOK_EVENTS.every((e) => w.enabled_events.includes(e)) && w.application == null);
if (ok && /^whsec_/.test(saved) && existing.length === 1) {
  console.log(`      OK - webhook already exists (${ok.id}); keeping the saved secret ${mask(saved)}.`);
} else {
  // A webhook's secret can only be read when it is created, so replace old ones for this URL.
  for (const w of existing) await stripe.webhookEndpoints.del(w.id);
  const hook = await stripe.webhookEndpoints.create({
    url,
    connect: true, // events from the SELLERS' connected accounts (direct charges happen there)
    enabled_events: WEBHOOK_EVENTS,
    description: "RJ's Marketplace (Connect): orders + seller status",
  });
  if (!hook.secret?.startsWith("whsec_")) fail("Stripe did not return a webhook secret. Run 7-stripe.bat again.");
  saveEnv({ STRIPE_WEBHOOK_SECRET: hook.secret });
  console.log(`      OK - Connect webhook ${hook.id} -> ${url}`);
  console.log(`      Events: ${WEBHOOK_EVENTS.join(", ")}. Secret saved as STRIPE_WEBHOOK_SECRET (${mask(hook.secret)}).`);
}

console.log("\n      Saved in .env.local (private): NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY, STRIPE_SECRET_KEY,");
console.log("      STRIPE_WEBHOOK_SECRET, SUPABASE_SERVICE_ROLE_KEY. None of them is ever uploaded to GitHub.");
