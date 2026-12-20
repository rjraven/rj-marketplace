// Used by 5-publish.bat (and 3-email.bat). Copies settings from .env.local to Vercel (production):
//   always:        NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY  (public)
//   if you set it: RESEND_API_KEY, EMAIL_TEST_INBOX                         (server-only, never NEXT_PUBLIC_)
// "vercel link" can rewrite .env.local, so 5-publish.bat makes .env.backup.local first;
// this script puts the lines back and then deletes that backup. Values are never printed.
//   node scripts/vercel-env.mjs [--only-email]
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";

const PUBLIC = ["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_ANON_KEY"];
const SERVER = ["RESEND_API_KEY", "EMAIL_TEST_INBOX"];
const ONLY_EMAIL = process.argv.includes("--only-email");
const isWin = process.platform === "win32";

function readEnv(file) {
  const vars = {};
  if (!existsSync(file)) return vars;
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m) vars[m[1]] = m[2].replace(/^["']|["']$/g, "").trim();
  }
  return vars;
}

const local = readEnv(".env.local");
const backup = readEnv(".env.backup.local");
const ALL = [...PUBLIC, ...SERVER];
const values = Object.fromEntries(ALL.map((n) => [n, local[n] || backup[n] || ""]));

if (!ONLY_EMAIL) {
  const missing = PUBLIC.filter((n) => !values[n]);
  if (missing.length) {
    console.error(`\n[X] ${missing.join(" and ")} not found in .env.local. Run 2-supabase.bat first.`);
    process.exit(1);
  }
  if (values.NEXT_PUBLIC_SUPABASE_ANON_KEY.startsWith("sb_secret_")) {
    console.error("\n[X] .env.local holds a SECRET Supabase key. Run 2-supabase.bat again to get the public key.");
    process.exit(1);
  }
}

// Put lines back into .env.local if "vercel link" removed them.
const text = existsSync(".env.local") ? readFileSync(".env.local", "utf8") : "";
const add = ALL.filter((n) => values[n] && !local[n]).map((n) => `${n}=${values[n]}`);
if (add.length) writeFileSync(".env.local", `${text.replace(/\s*$/, "")}\r\n${add.join("\r\n")}\r\n`);
if (existsSync(".env.backup.local")) rmSync(".env.backup.local");

/** Quote one command-line word for cmd.exe / sh (our words are simple: names, ids, flags). */
const quoteArg = (a) => (/^[A-Za-z0-9_@./:=+-]+$/.test(a) ? a : `"${String(a).replace(/"/g, '""')}"`);
const commandLine = (cmd, args) => [cmd, ...args].map(quoteArg).join(" ");

function vercel(args, input) {
  return spawnSync(isWin ? commandLine("vercel.cmd", args) : "vercel", isWin ? [] : args, {
    input,
    encoding: "utf8",
    shell: isWin,
    stdio: [input === undefined ? "ignore" : "pipe", "pipe", "pipe"],
  });
}

function setVar(name, value, sensitive) {
  vercel(["env", "rm", name, "production", "--yes"]); // remove an old value, if any
  let r = vercel(["env", "add", name, "production", ...(sensitive ? ["--sensitive"] : [])], value);
  if (r.status !== 0 && sensitive) r = vercel(["env", "add", name, "production"], value); // older CLI: no --sensitive
  if (r.status !== 0) {
    // Show Vercel's message, but never the value.
    const msg = (r.stderr || r.stdout || "").split(value).join("***").slice(0, 400);
    console.error(`\n[X] Could not add ${name} to Vercel:\n${msg}`);
    process.exit(1);
  }
  console.log(`      OK - ${name} added to Vercel (production${sensitive ? ", hidden" : ""}).`);
}

if (!ONLY_EMAIL) for (const name of PUBLIC) setVar(name, values[name], false);

if (values.RESEND_API_KEY) {
  setVar("RESEND_API_KEY", values.RESEND_API_KEY, true);
  if (values.EMAIL_TEST_INBOX) setVar("EMAIL_TEST_INBOX", values.EMAIL_TEST_INBOX, true);
} else if (!ONLY_EMAIL) {
  console.log("      (No RESEND_API_KEY in .env.local - email is optional. Run 3-email.bat to add it.)");
}
