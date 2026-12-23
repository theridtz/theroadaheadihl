import { beforeAll, expect, test } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { toCatalogue, type Tables } from "../lib/live";
// Real Postgres, with the parts of Supabase the migration relies on.
const db = new PGlite(), ED = "00000000-0000-0000-0000-000000000001", RV = "00000000-0000-0000-0000-000000000002", RV2 = "00000000-0000-0000-0000-000000000003";
const as = async (role: string, uid: string | null, sql: string, p: any[] = []) => { await db.exec(`set role ${role}; select set_config('test.uid','${uid ?? ""}',false);`); try { return (await db.query<any>(sql, p)).rows; } finally { await db.exec("reset role"); } };
const submit = async (kind: string, rows: any[], uid = ED) => { const [{ id }] = await as("authenticated", uid, "insert into imports(kind,rows) values($1,$2) returning id", [kind, JSON.stringify(rows)]); await as("authenticated", uid, "update imports set status='in_review' where id=$1", [id]); return id; };
const last = async () => (await db.query<any>("select last_score::int s from posting_results where id='jae-2027-S98-2026'")).rows[0].s;
beforeAll(async () => {
  await db.exec("create role anon; create role authenticated; create schema auth; create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid',true),'')::uuid $$; grant usage on schema auth, public to anon, authenticated;");
  await db.exec(readFileSync("supabase/migrations/0001_init.sql", "utf8")); await db.exec(readFileSync("supabase/seed.sql", "utf8")); await db.exec(`insert into editors values ('${ED}','editor'),('${RV}','reviewer'),('${RV2}','reviewer')`);
}, 60000);
test("the seeded database gives the same catalogue as the fixtures", async () => {
  const names = ["institutions", "campuses", "programmes", "offerings", "rules", "admission_options", "admission_option_offerings", "posting_results", "demand", "stories", "events"], t: any = {}; for (const n of names) t[n] = (await db.query<any>(`select row_to_json(x) j from ${n} x`)).rows.map(r => r.j);
  const live = toCatalogue(t as Tables, "2026-12-23"), c: any = {}; vm.runInNewContext(readFileSync("fixtures/catalogue.js", "utf8") + ";this.X={CAMPUSES,OFFERINGS,PFP}", c); const key = (a: any[]) => Object.fromEntries(a.map(o => { return [o.id, o]; }));
  expect(key(live.OFFERINGS)).toEqual(JSON.parse(JSON.stringify(key(c.X.OFFERINGS)))); expect(key(live.CAMPUSES)).toEqual(JSON.parse(JSON.stringify(key(c.X.CAMPUSES)))); const srt = (a: any[]) => Object.fromEntries(a.map(p => [p.id, { ...p, o: [...p.o].sort() }])); expect(srt(live.PFP)).toEqual(JSON.parse(JSON.stringify(srt(c.X.PFP)))); expect(live.LIVE.events).toHaveProperty("sp");
  expect(toCatalogue(t as Tables, "2027-02-01").LIVE.events).toEqual({}); // expired events disappear
});
test("visitors can read content but not drafts, and can't write", async () => { expect((await as("anon", null, "select count(*)::int n from offerings"))[0].n).toBe(379); await expect(as("anon", null, "select * from imports")).rejects.toThrow(/permission/); await expect(as("anon", null, "delete from offerings")).rejects.toThrow(/permission/); await expect(as("authenticated", RV, "update posting_results set last_score=1")).rejects.toThrow(/permission/); });
test("publishing needs a different reviewer, and rollback restores the old value", async () => {
  const id = await submit("posting_results", [{ id: "jae-2027-S98-2026", last_score: 8 }]); expect(await last()).toBe(7);
  await expect(as("authenticated", ED, "select publish_import($1)", [id])).rejects.toThrow(/Only a reviewer/); const own = await submit("posting_results", [{ id: "jae-2027-S98-2026", last_score: 9 }], RV); await expect(as("authenticated", RV, "select publish_import($1)", [own])).rejects.toThrow(/Someone else/);
  await as("authenticated", RV, "select publish_import($1)", [id]); expect(await last()).toBe(8); await as("authenticated", RV2, "select publish_import($1)", [own]); expect(await last()).toBe(9);
  await expect(as("authenticated", RV, "select rollback_import($1)", [id])).rejects.toThrow(/newer/); await as("authenticated", RV, "select rollback_import($1)", [own]); await as("authenticated", RV, "select rollback_import($1)", [id]); expect(await last()).toBe(7);
});
test("rollback removes records the import created, and a bad row publishes nothing", async () => {
  const id = await submit("events", [{ id: "e1", campus_id: "sp", title: "Talk", starts_on: "2027-03-01" }]); await as("authenticated", RV, "select publish_import($1)", [id]); await as("authenticated", RV, "select rollback_import($1)", [id]); expect((await db.query("select 1 from events where id='e1'")).rows).toHaveLength(0);
  const bad = await submit("events", [{ id: "e2", campus_id: "sp", title: "A", starts_on: "2027-03-01" }, { id: "e3", campus_id: "nowhere", title: "B", starts_on: "2027-03-01" }]); await expect(as("authenticated", RV, "select publish_import($1)", [bad])).rejects.toThrow(); expect((await db.query("select 1 from events where id='e2'")).rows).toHaveLength(0);
});
test("demo records, unconsented stories and in-review edits are refused", async () => {
  const demo = await submit("posting_results", [{ id: "x", is_demo: true }]); await expect(as("authenticated", RV, "select publish_import($1)", [demo])).rejects.toThrow(/Demo/);
  const st = await submit("stories", [{ id: "s", offering_id: "2027-S98", prompt: "What surprised me", body: "x", is_quote: true, programme_label: "x", year: 2026, consent_status: "pending", moderated: true, source_note: "x" }]); await expect(as("authenticated", RV, "select publish_import($1)", [st])).rejects.toThrow(/consent/);
  await as("authenticated", ED, "update imports set note='x' where id=$1", [st]); expect((await db.query<any>("select note from imports where id=$1", [st])).rows[0].note).toBeNull();
});
