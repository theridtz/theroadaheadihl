// Reports links that no longer answer. Some government sites refuse automated requests, so check those by hand.
import { readFileSync } from "node:fs";
const urls = [...new Set(readFileSync(new URL("../supabase/seed.sql", import.meta.url), "utf8").match(/https:\/\/[^\s'"]+/g))]; let bad = 0;
for (const u of urls) { try { const r = await fetch(u, { redirect: "follow", signal: AbortSignal.timeout(15000) }); if (!r.ok) { bad++; console.log(r.status, u); } } catch (e) { bad++; console.log("no answer", u); } }
console.log(`${urls.length - bad} of ${urls.length} links answered`);
