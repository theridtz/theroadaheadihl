import { readFile } from "node:fs/promises";
import path from "node:path";
import { supabase, readAll } from "@/lib/supabase";
import { toCatalogue, type Tables } from "@/lib/live";
export const dynamic = "force-dynamic";
const TABLES = ["institutions", "campuses", "programmes", "offerings", "rules", "admission_options", "admission_option_offerings", "posting_results", "demand", "stories", "events"] as const;
const lit = (v: unknown) => JSON.stringify(v).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
export async function GET() {
  const config = { tileUrl: process.env.MAP_TILE_URL || "", tileAttribution: process.env.MAP_TILE_ATTRIBUTION || "" }, db = supabase(); let body = "", from = "fixtures";
  if (db) try {
    const got = await Promise.all(TABLES.map(t => readAll(db, t))), d = toCatalogue(Object.fromEntries(TABLES.map((t, i) => [t, got[i]])) as Tables, new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Singapore" }).format(new Date()));
    if (!d.OFFERINGS.length) throw new Error("The database has no published options. Run the seed.");
    body = `const CAMPUSES=${lit(d.CAMPUSES)};const OFFERINGS=${lit(d.OFFERINGS)};const PFP=${lit(d.PFP)};const LIVE=${lit({ ...d.LIVE, config })};`; from = "database";
  } catch (e) { console.error("Falling back to fixtures:", e instanceof Error ? e.message : e); }
  if (!body) body = await readFile(path.join(process.cwd(), "fixtures/catalogue.js"), "utf8") + `\nconst LIVE=${lit({ config })};`;
  return new Response(body, { headers: { "Content-Type": "text/javascript; charset=utf-8", "Cache-Control": from === "database" ? "public, s-maxage=60, stale-while-revalidate=600" : "no-store", "X-Content-From": from } });
}
