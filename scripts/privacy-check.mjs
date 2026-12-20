// Privacy + security check, run against your real Supabase project with the PUBLIC anon key
// (exactly what any visitor of the website has). Used by 2-supabase.bat and 5-publish.bat.
//
// It proves that, with the public key:
//   - listings CAN be read,
//   - messages can NOT be read (buyer emails stay private),
//   - nobody can choose a message's seller_email, or edit/delete listings.
// Nothing is changed in the database (all write attempts are refused by the rules).
// Results are printed and saved to privacy-check.txt (no keys in it).
//   node scripts/privacy-check.mjs
import { existsSync, readFileSync, writeFileSync } from "node:fs";

function readEnv(file) {
  const vars = {};
  if (!existsSync(file)) return vars;
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m) vars[m[1]] = m[2].replace(/^["']|["']$/g, "").trim();
  }
  return vars;
}

const env = readEnv(".env.local");
const url = env.NEXT_PUBLIC_SUPABASE_URL;
const key = env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
if (!url || !key) {
  console.error("[X] .env.local has no Supabase settings yet. Run 2-supabase.bat first.");
  process.exit(1);
}
if (key.startsWith("sb_secret_")) {
  console.error("[X] .env.local holds a SECRET key. Run 2-supabase.bat again to get the public key.");
  process.exit(1);
}

const headers = { apikey: key, "Content-Type": "application/json" };
// Legacy anon keys are JWTs and also go in the Authorization header.
if (key.startsWith("eyJ")) headers.Authorization = `Bearer ${key}`;

async function call(method, path, body) {
  try {
    const res = await fetch(`${url}/rest/v1/${path}`, {
      method,
      headers: { ...headers, Prefer: "return=minimal" },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(15000),
    });
    const text = await res.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {}
    return { status: res.status, json };
  } catch (e) {
    return { status: 0, json: { message: e.message } };
  }
}

const denied = (r) => r.status === 401 || r.status === 403 || r.json?.code === "42501";
const SAMPLE_ID = "6f1c2a10-1b2c-4d3e-8f40-000000000001";

const results = [];
const check = (name, ok, detail) => results.push({ name, ok, detail });

const list = await call("GET", "listings?select=id,title&order=created_at.desc&limit=100");
check(
  "Anyone can READ listings",
  list.status === 200 && Array.isArray(list.json),
  list.status === 200 ? `${list.json.length} listing(s) visible` : `HTTP ${list.status}`,
);

const readMsgs = await call("GET", "messages?select=*&limit=5");
check(
  "Public can NOT read messages (buyer emails are private)",
  denied(readMsgs),
  denied(readMsgs) ? `refused: HTTP ${readMsgs.status} ${readMsgs.json?.message ?? ""}`.trim() : `HTTP ${readMsgs.status} - DATA WAS RETURNED`,
);

const readEmails = await call("GET", "messages?select=buyer_email");
check(
  "Public can NOT read buyer_email",
  denied(readEmails),
  denied(readEmails) ? `refused: HTTP ${readEmails.status}` : `HTTP ${readEmails.status} - DATA WAS RETURNED`,
);

const spoof = await call("POST", "messages", {
  listing_id: SAMPLE_ID,
  buyer_email: "privacy-test@example.com",
  seller_email: "attacker@example.com",
  message: "privacy test (should be refused)",
});
check(
  "Browser can NOT choose a message's seller_email",
  denied(spoof),
  denied(spoof) ? `refused: HTTP ${spoof.status}` : `HTTP ${spoof.status} - WAS ACCEPTED`,
);

const edit = await call("PATCH", `listings?id=eq.${SAMPLE_ID}`, { price: 1 });
check("Public can NOT edit listings", denied(edit), denied(edit) ? `refused: HTTP ${edit.status}` : `HTTP ${edit.status}`);

const del = await call("DELETE", `listings?id=eq.${SAMPLE_ID}`);
check("Public can NOT delete listings", denied(del), denied(del) ? `refused: HTTP ${del.status}` : `HTTP ${del.status}`);

const delMsg = await call("DELETE", "messages?listing_id=not.is.null");
check("Public can NOT delete messages", denied(delMsg), denied(delMsg) ? `refused: HTTP ${delMsg.status}` : `HTTP ${delMsg.status}`);

// ---- Stripe payments (only after the payments migration is pushed) ----
const sellers = await call("GET", "sellers?select=*&limit=5");
const tableMissing = (r) => r.status === 404 || r.json?.code === "42P01" || r.json?.code === "PGRST205";
if (!tableMissing(sellers)) {
  check(
    "Public can NOT read sellers (emails + Stripe account ids)",
    denied(sellers),
    denied(sellers) ? `refused: HTTP ${sellers.status} ${sellers.json?.message ?? ""}`.trim() : `HTTP ${sellers.status} - DATA WAS RETURNED`,
  );
  const orders = await call("GET", "orders?select=*&limit=5");
  check(
    "Public can NOT read orders (buyer emails, amounts)",
    denied(orders),
    denied(orders) ? `refused: HTTP ${orders.status} ${orders.json?.message ?? ""}`.trim() : `HTTP ${orders.status} - DATA WAS RETURNED`,
  );
  const addSeller = await call("POST", "sellers", { email: "privacy-test@example.com", stripe_account_id: "acct_privacytest" });
  check("Public can NOT add or change sellers", denied(addSeller), denied(addSeller) ? `refused: HTTP ${addSeller.status}` : `HTTP ${addSeller.status} - WAS ACCEPTED`);
  const addOrder = await call("POST", "orders", { stripe_session_id: "cs_privacytest", stripe_account_id: "acct_x", amount_total: 1, currency: "php" });
  check("Public can NOT add orders", denied(addOrder), denied(addOrder) ? `refused: HTTP ${addOrder.status}` : `HTTP ${addOrder.status} - WAS ACCEPTED`);
  const markSold = await call("PATCH", `listings?id=eq.${SAMPLE_ID}`, { status: "sold" });
  check("Public can NOT mark a listing sold", denied(markSold), denied(markSold) ? `refused: HTTP ${markSold.status}` : `HTTP ${markSold.status}`);
  const fakeOrder = await call("POST", "rpc/record_paid_order", {
    p_stripe_session_id: "cs_privacytest", p_listing_id: SAMPLE_ID, p_stripe_account_id: "acct_x",
    p_amount_total: 1, p_application_fee: 0, p_currency: "php", p_buyer_email: "x@example.com",
  });
  check("Public can NOT record a fake paid order", denied(fakeOrder) || fakeOrder.status === 404, `refused: HTTP ${fakeOrder.status}`);
  const can = await call("POST", "rpc/listing_purchasable", { listing_ids: [SAMPLE_ID] });
  const keys = Array.isArray(can.json) && can.json[0] ? Object.keys(can.json[0]).sort().join(",") : "";
  check(
    "\"Can buy?\" answer shows only listing_id + true/false",
    can.status === 200 && keys === "listing_id,purchasable",
    can.status === 200 ? `columns: ${keys}` : `HTTP ${can.status}`,
  );
}

const lines = [
  "RJ's Marketplace - privacy & security check (public anon key, like any visitor)",
  `Project: ${url}`,
  `Time:    ${new Date().toLocaleString()}`,
  "",
  ...results.map((r) => `${r.ok ? "PASS" : "FAIL"}  ${r.name}  -> ${r.detail}`),
  "",
  results.every((r) => r.ok) ? "ALL CHECKS PASSED" : "SOME CHECKS FAILED",
  "",
];
writeFileSync("privacy-check.txt", lines.join("\r\n"));
console.log("\n---------------- PRIVACY CHECK ----------------");
for (const l of lines.slice(4)) if (l) console.log(" " + l);
console.log(" (saved to privacy-check.txt)");
console.log("-----------------------------------------------\n");
process.exit(results.every((r) => r.ok) ? 0 : 1);
