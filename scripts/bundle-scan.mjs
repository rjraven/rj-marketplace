// Browser bundle scan. Run AFTER "npm run build" (5-publish.bat, 6-update.bat, 7-stripe.bat do this).
// Proves that no server-only secret ended up in the files the browser downloads (.next/static):
//   1. looks for the EXACT values of the server-only settings in .env.local
//      (STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET, SUPABASE_SERVICE_ROLE_KEY, RESEND_API_KEY),
//   2. looks for anything shaped like a secret (sk_/rk_ keys, whsec_, sb_secret_, service_role JWT).
// Prints only file names and kinds, never the values.   node scripts/bundle-scan.mjs
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const ROOT = ".next/static";
const SERVER_ONLY = ["STRIPE_SECRET_KEY", "STRIPE_WEBHOOK_SECRET", "SUPABASE_SERVICE_ROLE_KEY", "RESEND_API_KEY"];
const SHAPES = [
  { kind: "Stripe secret/restricted key", re: /\b(?:sk|rk)_(?:test|live)_[A-Za-z0-9]{10,}/ },
  { kind: "Stripe webhook secret", re: /\bwhsec_[A-Za-z0-9]{10,}/ },
  { kind: "Supabase secret key", re: /\bsb_secret_[A-Za-z0-9_-]{10,}/ },
  { kind: "Resend key", re: /\bre_[A-Za-z0-9]{6,}_[A-Za-z0-9]{16,}/ },
];

function readEnv(file) {
  const vars = {};
  if (!existsSync(file)) return vars;
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m) vars[m[1]] = m[2].replace(/^["']|["']$/g, "").trim();
  }
  return vars;
}

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(js|mjs|css|json|html|txt|map)$/.test(name)) out.push(p);
  }
  return out;
}

function serviceRoleJwt(text) {
  for (const m of text.matchAll(/eyJ[A-Za-z0-9_-]{10,}\.(eyJ[A-Za-z0-9_-]{10,})\.[A-Za-z0-9_-]{10,}/g)) {
    try {
      if (JSON.parse(Buffer.from(m[1], "base64url").toString("utf8")).role === "service_role") return true;
    } catch {}
  }
  return false;
}

if (!existsSync(ROOT)) {
  console.error("[X] Bundle scan: .next/static not found. Run npm run build first.");
  process.exit(1);
}

const env = readEnv(".env.local");
const values = SERVER_ONLY.filter((n) => (env[n] ?? "").length >= 10).map((n) => ({ name: n, value: env[n] }));
const files = walk(ROOT);
const problems = [];
for (const f of files) {
  const text = readFileSync(f, "utf8");
  for (const { name, value } of values) if (text.includes(value)) problems.push(`${f}: contains the value of ${name}`);
  for (const s of SHAPES) if (s.re.test(text)) problems.push(`${f}: looks like a ${s.kind}`);
  if (serviceRoleJwt(text)) problems.push(`${f}: contains a Supabase service_role key`);
}

console.log("");
console.log("---------------- BROWSER BUNDLE SCAN ----------------");
console.log(` Browser files checked: ${files.length} (in ${ROOT})`);
console.log(` Server-only values compared: ${values.map((v) => v.name).join(", ") || "(none set in .env.local)"}`);
if (problems.length === 0) {
  console.log(" Result: OK - no secret key is in the browser bundle.");
  console.log("-----------------------------------------------------");
  process.exit(0);
}
console.log(` Result: STOP - ${problems.length} problem(s):`);
for (const p of problems) console.log("   - " + p);
console.log("-----------------------------------------------------");
process.exit(1);
