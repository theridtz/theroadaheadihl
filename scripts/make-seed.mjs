// Builds supabase/seed.sql from the verified fixtures, so the database starts with the same content as local preview.
import { readFileSync, writeFileSync } from "node:fs";
import vm from "node:vm";
const read = f => readFileSync(new URL("../" + f, import.meta.url), "utf8"), ctx = { module: { exports: {} } };
vm.runInNewContext([read("fixtures/catalogue.js"), read("public/engine.js"), "this.X={CAMPUSES,OFFERINGS,RULES,PFP}"].join("\n;"), ctx);
const { CAMPUSES, OFFERINGS, RULES, PFP } = ctx.X, T = {}, add = (t, r) => (T[t] ??= new Map()).set(r.id, r);
const MOE = "https://www.moe.gov.sg/media/files/post-secondary/2027-jae/240be16f-8870-4b37-821e-4ae50200285a.pdf", chk = "2026-12-23";
const S = (id, url, publisher, title, y) => add("sources", { id, url, publisher, title, applicable_year: y, checked_date: chk });
S("moe-jae-2027", MOE, "MOE", "Courses offered in 2027 JAE", 2027); S("tss-jc-history", "https://thesingaporesyllabus.com/blog/jc-cut-off-points-2027", "The Singapore Syllabus", "JC cut-off points 2023 to 2026, compiled from MOE tables", null);
S("ite-jae-2026", "https://isomer-user-content.by.gov.sg/145/b18b2ccb-7d0b-4e89-ba0a-fd0731ddba83/JAE-2026-Entry-Requirements.pdf", "ITE", "JAE 2026 entry requirements, with 2025 ranges", 2026);
S("sp-2024", "https://sp.edu.sg/courses", "Singapore Polytechnic", "Course intake and 2024 JAE ELR2B2 range", 2024); S("rp-2025", "https://www.rp.edu.sg/admissions/course-intake-numbers", "Republic Polytechnic", "2025 intake numbers", 2025);
S("ite-jien-2027", "https://isomer-user-content.by.gov.sg/145/977c0498-be2b-4478-a35e-cc5c95f995f4/Course%20Booklet_JIEN%202027.pdf", "ITE", "JIE N 2027 course booklet", 2027);
const PS = { nyp: "https://www.nyp.edu.sg/student/study/polytechnic-foundation-programme", np: "https://www.np.edu.sg/admissions-enrolment/academic-matters/pfp-agg-range", sp: "https://www.sp.edu.sg/admissions/guides/polytechnic-foundation-programme-(pfp)-admissions", tp: "https://www.tp.edu.sg/admissions-and-finance/application-guide-for-prospective-students/na-level-students-pfp.html", rp: "https://www.moe.gov.sg/-/media/files/post-secondary/pfp-courses-and-clusters-from-ay2026.pdf" };
for (const [c, u] of Object.entries(PS)) S("pfp-2026-" + c, u, c === "rp" ? "MOE" : c.toUpperCase(), "PFP clusters and 2026 ELMAB3 ranges", 2026);
const used = new Set(OFFERINGS.map(o => o.r));
const instOf = c => c.t === "ITE" ? "ite" : c.id;
for (const c of CAMPUSES) { add("institutions", { id: instOf(c), type: c.t, name: c.t === "ITE" ? "Institute of Technical Education" : c.n, aliases: c.t === "ITE" ? ["ITE"] : [c.a], source_id: "moe-jae-2027" });
  add("campuses", { id: c.id, institution_id: instOf(c), name: c.n, short_name: c.a, address: c.ad, lat: c.ll[0], lng: c.ll[1], nearest_station: c.mrt, station_codes: c.mc, station_distance_m: c.m, region: c.reg, website: c.u, move_note: c.mv ?? null, effective_to: c.until ? c.until + "-01" : null }); }
for (const [k, spec] of Object.entries(RULES)) if (used.has(k)) add("rules", { id: `2027-${k}-v1`, version: 1, intake: 2027, qualification: spec.n ? "N-Level or O-Level" : "O-Level", rule_key: k, spec, source_id: spec.n ? "ite-jien-2027" : "moe-jae-2027" });
for (const k of ["s", "h"]) add("rules", { id: `2027-PFP-${k}-v1`, version: 1, intake: 2027, qualification: "N(A)-Level", rule_key: "PFP-" + k, spec: { k }, source_id: "pfp-2026-tp" });
const slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
for (const o of OFFERINGS) {
  const p = `${o.t.toLowerCase()}-${o.t === "Poly" ? o.c + "-" : ""}${slug(o.n)}`, off = `2027-${o.id}`, opt = `${o.x ? "jien" : "jae"}-2027-${o.id}`, so = o.x ? "ite-jien-2027" : "moe-jae-2027";
  add("programmes", { id: p, type: o.t, title: o.n, field_ids: o.f, source_id: "moe-jae-2027" });
  add("offerings", { id: off, programme_id: p, campus_id: o.c, intake: 2027, code: o.id, duration_years: o.y, common_entry: !!o.ce, planned_intake: o.seats ?? null, official_url: o.u ? "https://www.moe.gov.sg/coursefinder/coursedetail/" + o.u : null, source_id: so });
  add("admission_options", { id: opt, exercise: o.x ? "JIE-N" : "JAE", intake: 2027, application_code: o.id, aggregate_type: o.agg, rule_id: o.r ? `2027-${o.r}-v1` : null, cluster_or_stream: o.t === "JC" ? o.n : null, source_id: so });
  add("admission_option_offerings", { id: opt, option_id: opt, offering_id: off });
  for (const [y, h] of Object.entries(o.h)) add("posting_results", { id: `${opt}-${y}`, option_id: opt, year: +y, aggregate_type: o.agg, basis: "net", range_best: h[0], last_score: h[1], endpoint_kind: o.x ? "reference" : o.vac === +y ? "vacancy" : "last_posted", comparability_group: `${o.id}-${o.agg}`, source_id: o.x ? "ite-jien-2027" : +y === 2026 ? "moe-jae-2027" : o.t === "JC" ? "tss-jc-history" : o.t === "ITE" ? "ite-jae-2026" : +y === 2024 ? "sp-2024" : "rp-2025" });
}
for (const p of PFP) { const opt = `pfp-2027-${p.id}`; add("admission_options", { id: opt, exercise: "PFP", intake: 2027, application_code: p.id, aggregate_type: "ELMAB3", rule_id: `2027-PFP-${p.k}-v1`, cluster_or_stream: p.n, source_id: "pfp-2026-" + p.c });
  for (const c of p.o) add("admission_option_offerings", { id: `${opt}-${c}`, option_id: opt, offering_id: `2027-${c}` });
  for (const [y, h] of Object.entries(p.h)) add("posting_results", { id: `${opt}-${y}`, option_id: opt, year: +y, aggregate_type: "ELMAB3", basis: "net", range_best: h[0], last_score: h[1], endpoint_kind: "last_posted", comparability_group: `${p.id}-ELMAB3`, source_id: "pfp-2026-" + p.c }); }
const EV = { nyp: "2027-01-07", np: "2027-01-07", rp: "2027-01-07", sp: "2027-01-07", tp: "2027-01-07", acjc: "2027-01-12", ejc: "2027-01-15", njc: "2027-01-16", vjc: "2027-01-16", mi: "2027-01-16" };
const DET = { nyp: ["Thu and Sat 10am to 6pm, Fri 12pm to 10pm", "https://www.nyp.edu.sg/open-house"], np: ["Showcases 10am to 6pm", "https://www.np.edu.sg"], rp: ["10am to 6pm", "https://www.rp.edu.sg/news/highlights/open-house/"], sp: ["10am to 6pm. Discovery Evening on Fri 8 Jan needs registration", "https://www.sp.edu.sg/educators/events-for-students"], tp: ["Thu and Sat 10am to 6pm, Fri 10am to 8.30pm", "https://www.tp.edu.sg/openhouse/"] };
for (const [c, d] of Object.entries(EV)) add("events", { id: `open-house-2027-${c}`, campus_id: c, title: "Open House", starts_on: d, ends_on: DET[c] ? "2027-01-09" : null, details: DET[c]?.[0] ?? null, url: DET[c]?.[1] ?? null });
const q = v => v === null || v === undefined ? "null" : typeof v === "number" || typeof v === "boolean" ? String(v) : Array.isArray(v) ? `array[${v.map(q)}]::text[]` : typeof v === "object" ? `'${JSON.stringify(v).replace(/'/g, "''")}'::jsonb` : `'${String(v).replace(/'/g, "''")}'`;
let sql = "-- Generated by npm run seed. Do not edit by hand.\n";
for (const [t, m] of Object.entries(T)) { const R = [...m.values()], cols = Object.keys(R[0]); sql += `\ninsert into ${t} (${cols}) values\n${R.map(r => `(${cols.map(c => q(r[c]))})`).join(",\n")}\non conflict (id) do nothing;\n`; }
writeFileSync(new URL("../supabase/seed.sql", import.meta.url), sql); console.log(Object.entries(T).map(([t, m]) => `${t} ${m.size}`).join(", "));
