// Secret scanner. Run before every commit/push (5-publish.bat, 6-update.bat and 7-stripe.bat do this).
// Checks every file Git would upload (tracked + staged). Stops with exit code 1
// if anything looks like a key, token, password or a private file.
//   node scripts/secret-scan.mjs
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";

/** Files that must never be uploaded, whatever they contain. */
export const FORBIDDEN_FILES = [
  { test: (f) => /(^|\/)\.env(\.|$)/.test(f) && !/(^|\/)\.env\.example$/.test(f), why: "environment file (.env*)" },
  { test: (f) => /(^|\/)\.vercel\//.test(f), why: "Vercel project folder (.vercel)" },
  { test: (f) => /(^|\/)supabase\/\.temp\//.test(f), why: "Supabase CLI temp folder (supabase/.temp)" },
  { test: (f) => /(^|\/)supabase\/\.branches\//.test(f), why: "Supabase CLI branches folder" },
  { test: (f) => /\.(pem|key|p12|pfx)$/i.test(f), why: "private key / certificate file" },
];

/** Text patterns for secrets. Values are never printed, only the file, line and kind. */
export const SECRET_PATTERNS = [
  { name: "JWT / Supabase legacy key", re: /eyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/ },
  { name: "Supabase secret key", re: /sb_secret_[A-Za-z0-9_-]{10,}/ },
  { name: "Supabase publishable key (keep it in .env.local)", re: /sb_publishable_[A-Za-z0-9_-]{10,}/ },
  { name: "Supabase access token", re: /sbp_[A-Fa-f0-9]{20,}/ },
  { name: "Service role key value", re: /SERVICE_ROLE[A-Z_]*\s*[:=]\s*["']?[A-Za-z0-9._-]{20,}/i },
  { name: "Database URL with password", re: /postgres(?:ql)?:\/\/[^:\s/]+:[^@\s]{3,}@/i },
  { name: "Password value", re: /\b(?:password|passwd|pwd|db_pass(?:word)?)\b\s*[:=]\s*["']?[^\s"'<>]{6,}/i },
  { name: "GitHub token", re: /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,}/ },
  { name: "Vercel token", re: /\bVERCEL_(?:TOKEN|OIDC_TOKEN)\s*[:=]\s*["']?[A-Za-z0-9._-]{20,}/ },
  { name: "Private key block", re: /-----BEGIN (?:[A-Z ]+ )?PRIVATE KEY-----/ },
  { name: "AWS access key", re: /\bAKIA[0-9A-Z]{16}\b/ },
  { name: "Stripe secret / restricted key (sk_ / rk_)", re: /\b(?:sk|rk)_(?:test|live)_[A-Za-z0-9]{10,}/ },
  { name: "Stripe webhook signing secret (whsec_)", re: /\bwhsec_[A-Za-z0-9]{10,}/ },
  {
    name: "Filled-in server-only variable",
    re: /\b(?:STRIPE_SECRET_KEY|STRIPE_WEBHOOK_SECRET|SUPABASE_SERVICE_ROLE_KEY)\s*=\s*["']?[A-Za-z0-9._-]{10,}/,
  },
  { name: "Resend API key", re: /\bre_[A-Za-z0-9]{6,}_[A-Za-z0-9]{16,}/ },
  { name: "Filled-in Resend key variable", re: /RESEND_API_KEY\s*=\s*["']?[A-Za-z0-9._-]{10,}/ },
  { name: "Filled-in Supabase key variable", re: /NEXT_PUBLIC_SUPABASE_ANON_KEY\s*=\s*["']?[A-Za-z0-9._-]{20,}/ },
];

const BINARY = /\.(png|jpe?g|gif|webp|ico|woff2?|ttf|otf|pdf|zip)$/i;

/** If a JWT is a Supabase service_role key, say so (it bypasses all security rules). */
function jwtKind(line) {
  const m = line.match(/eyJ[A-Za-z0-9_-]{10,}\.(eyJ[A-Za-z0-9_-]{10,})\.[A-Za-z0-9_-]{10,}/);
  if (!m) return null;
  try {
    const role = JSON.parse(Buffer.from(m[1], "base64url").toString("utf8")).role;
    return role === "service_role" ? "Supabase service_role key (JWT)" : null;
  } catch {
    return null;
  }
}

/** Returns a list of problems for one file's text (no secret values included). */
export function scanText(file, text) {
  const problems = [];
  const lines = text.split(/\r?\n/);
  lines.forEach((line, i) => {
    for (const p of SECRET_PATTERNS) {
      if (p.re.test(line)) problems.push({ file, line: i + 1, kind: (p.name.startsWith("JWT") && jwtKind(line)) || p.name });
    }
  });
  return problems;
}

export function scanFileName(file) {
  const hit = FORBIDDEN_FILES.find((r) => r.test(file.replace(/\\/g, "/")));
  return hit ? [{ file, line: 0, kind: `should never be uploaded: ${hit.why}` }] : [];
}

function git(args) {
  return execFileSync("git", args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
}

function main() {
  let files;
  try {
    // Everything in the index = what the next commit/push contains.
    files = git(["ls-files", "--cached", "-z"]).split("\0").filter(Boolean);
  } catch {
    console.error("[X] Secret scan: this folder is not a Git repository yet.");
    process.exit(1);
  }

  const problems = [];
  let scanned = 0;
  for (const file of files) {
    problems.push(...scanFileName(file));
    if (BINARY.test(file)) continue;
    let text;
    try {
      text = git(["show", `:${file}`]); // the staged version, exactly what gets uploaded
    } catch {
      continue;
    }
    scanned++;
    problems.push(...scanText(file, text));
  }

  console.log("");
  console.log("---------------- SECRET SCAN ----------------");
  console.log(` Files checked: ${files.length} (${scanned} text files read)`);
  if (problems.length === 0) {
    console.log(" Result: OK - no keys, tokens or passwords found.");
    console.log("---------------------------------------------");
    process.exit(0);
  }
  console.log(` Result: STOP - ${problems.length} problem(s) found:`);
  for (const p of problems) console.log(`   - ${p.file}${p.line ? `:${p.line}` : ""}  ${p.kind}`);
  console.log(" Nothing was uploaded. Remove these from the files (keys belong in .env.local only).");
  console.log("---------------------------------------------");
  process.exit(1);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) main();
