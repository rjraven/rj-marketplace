// Used by 3-email.bat (optional bonus). Asks for your Resend API key ONCE (hidden input),
// sends a test email, saves it to .env.local as RESEND_API_KEY (server-only, never NEXT_PUBLIC_),
// and copies it to Vercel production if this folder is already linked to Vercel.
// The key is never printed and never written to any file that goes to GitHub.
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline/promises";

const DEFAULT_INBOX = "ravenlariosa@gmail.com";

function fail(msg) {
  console.error(`\n[X] ${msg}`);
  process.exit(1);
}

/** Reads one line without showing it (shows * instead). Right-click pastes in the black window. */
function askHidden(question) {
  return new Promise((resolve) => {
    const { stdin, stdout } = process;
    stdout.write(question);
    if (!stdin.isTTY) {
      // Not a real window (e.g. piped): read a normal line.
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
          process.exit(1); // Ctrl+C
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

const looksLikeResendKey = (k) => /^re_[A-Za-z0-9_]{16,}$/.test(k);

// ---------- 1. the key ----------
let key = "";
for (let tries = 0; tries < 3 && !looksLikeResendKey(key); tries++) {
  if (tries) console.log("      That does not look like a Resend key (it starts with re_). Try again.\n");
  key = await askHidden("   Paste your Resend API key here (right-click to paste), then press Enter: ");
}
if (!looksLikeResendKey(key)) fail("No valid Resend key was entered. Run 3-email.bat again.");

// ---------- 2. which inbox gets the emails while testing ----------
console.log("\n   The free Resend plan can only send to YOUR OWN email address until you verify a domain.");
console.log("   So for now every seller email is delivered to your inbox (it says which seller it was for).");
const rl = createInterface({ input: process.stdin, output: process.stdout });
let inbox = (await rl.question(`   Your email for testing (just press Enter for ${DEFAULT_INBOX}): `)).trim() || DEFAULT_INBOX;
rl.close();
if (!/^[^\s@]+@[^\s@]+\.[A-Za-z]{2,}$/.test(inbox)) fail("That email does not look right. Run 3-email.bat again.");
inbox = inbox.toLowerCase();

// ---------- 3. test email ----------
console.log("\n[1/3] Sending a test email with Resend...");
try {
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: "RJ's Marketplace <onboarding@resend.dev>",
      to: [inbox],
      subject: "RJ's Marketplace: email is connected",
      text: "This is a test from 3-email.bat. When a buyer sends a message on RJ's Marketplace, an email like this goes to the seller (to you while testing).",
    }),
    signal: AbortSignal.timeout(15000),
  });
  if (res.status === 401 || res.status === 403) {
    const body = (await res.text()).replace(key, "***").slice(0, 300);
    fail(`Resend did not accept the key or the address (HTTP ${res.status}).\n    ${body}\n    Check that the key is right and that ${inbox} is the email of your Resend account.`);
  }
  if (!res.ok) console.log(`      [!] Resend answered HTTP ${res.status}. Saving the key anyway - you can test again later.`);
  else console.log(`      OK - test email sent to ${inbox}. Check your inbox (and Spam).`);
} catch {
  console.log("      [!] Could not reach Resend (internet?). Saving the key anyway.");
}

// ---------- 4. .env.local ----------
console.log("\n[2/3] Saving to .env.local (private, never uploaded)...");
const lines = existsSync(".env.local") ? readFileSync(".env.local", "utf8").split(/\r?\n/) : [];
const kept = lines.filter((l) => l.trim() && !/^(RESEND_API_KEY|EMAIL_TEST_INBOX)=/.test(l));
writeFileSync(".env.local", [...kept, `RESEND_API_KEY=${key}`, `EMAIL_TEST_INBOX=${inbox}`, ""].join("\r\n"));
console.log("      OK - RESEND_API_KEY and EMAIL_TEST_INBOX saved (server-only).");

// ---------- 5. Vercel ----------
console.log("\n[3/3] Vercel (live site)...");
if (!existsSync(".vercel/project.json")) {
  console.log("      This folder is not on Vercel yet. 5-publish.bat will add the key there for you.");
} else {
  const r = spawnSync(process.platform === "win32" ? "node scripts\\vercel-env.mjs --only-email" : "node", process.platform === "win32" ? [] : ["scripts/vercel-env.mjs", "--only-email"], {
    stdio: "inherit",
    shell: process.platform === "win32",
  });
  if (r.status !== 0) fail("Could not add the key to Vercel. Run 3-email.bat again later.");
  console.log("      Run 6-update.bat once so the live site starts using it.");
}
