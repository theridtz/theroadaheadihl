import Papa from "papaparse";
import { KINDS } from "./kinds";
export type Row = Record<string, unknown> & { id?: string };
export type Issue = { level: "error" | "warning"; row: number; id?: string; text: string };
export type Existing = { rows: Row[]; sources: { id: string; applicable_year: number | null; checked_date: string }[] };

const realDate = (s: string) => { const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(s); if (!m) return false; const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])); return d.toISOString().slice(0, 10) === s; };
/** Blank cells become null. An explicit 0 stays 0, so a verified zero is never confused with a gap. */
export function parseCsv(kind: string, text: string): { rows: Row[]; issues: Issue[] } {
  const cols = KINDS[kind]; if (!cols) throw new Error("Unknown content type " + kind);
  const p = Papa.parse<Record<string, string>>(text.replace(/^\uFEFF/, ""), { header: true, skipEmptyLines: "greedy", transformHeader: h => h.trim() }), issues: Issue[] = [], head = p.meta.fields ?? [];
  for (const c of cols) if (c.req && !head.includes(c.n)) issues.push({ level: "error", row: 1, text: `Column "${c.n}" is missing` });
  for (const h of head) if (!cols.some(c => c.n === h)) issues.push({ level: "error", row: 1, text: `Column "${h}" isn't recognised` });
  for (const e of p.errors) issues.push({ level: "error", row: (e.row ?? 0) + 2, text: e.message });
  if (!p.data.length) issues.push({ level: "error", row: 1, text: "The file has no rows" });
  const rows = p.data.map((raw, i) => {
    const r: Row = {}, bad = (t: string) => issues.push({ level: "error", row: i + 2, id: raw.id, text: t });
    for (const c of cols) {
      if (!head.includes(c.n)) continue; const v = (raw[c.n] ?? "").trim(); if (!v) { r[c.n] = c.t === "list" ? [] : null; if (c.req) bad(`${c.n} is blank`); continue; }
      if (c.t === "num" || c.t === "int") { const n = Number(v); if (!Number.isFinite(n) || (c.t === "int" && !Number.isInteger(n))) bad(`${c.n} should be a ${c.t === "int" ? "whole " : ""}number, not "${v}"`); r[c.n] = n; }
      else if (c.t === "bool") { if (!/^(true|false)$/i.test(v)) bad(`${c.n} should be true or false`); r[c.n] = /^true$/i.test(v); }
      else if (c.t === "date") { if (!realDate(v)) bad(`${c.n} should be a real date like 2027-01-07`); r[c.n] = v; }
      else if (c.t === "url") { let ok = false; try { ok = new URL(v).protocol === "https:"; } catch { /* not a URL */ } if (!ok) bad(`${c.n} should be a full https:// address`); r[c.n] = v; }
      else if (c.t === "list") r[c.n] = v.split("|").map(s => s.trim()).filter(Boolean);
      else if (c.t === "json") { try { r[c.n] = JSON.parse(v); } catch { bad(`${c.n} isn't valid JSON`); } }
      else r[c.n] = v;
      if (c.one && !c.one.includes(v)) bad(`${c.n} must be one of: ${c.one.join(", ")}`);
    }
    for (const c of cols) if (r[c.n] === null && !c.req && (c.t === "bool" || c.n === "endpoint_kind")) delete r[c.n]; // let the database default apply
    return r;
  });
  return { rows, issues };
}
/** Checks that need more than one row, or the published data. */
export function validate(kind: string, rows: Row[], ex: Existing, today = new Date()): Issue[] {
  const out: Issue[] = [], add = (level: Issue["level"], i: number, text: string) => out.push({ level, row: i + 2, id: rows[i].id, text }), seen = new Map<string, number>(), old = new Map(ex.rows.map(r => [r.id, r])), src = new Map(ex.sources.map(s => [s.id, s]));
  rows.forEach((r, i) => {
    const id = String(r.id ?? ""); if (seen.has(id)) add("error", i, `Duplicate id, also on row ${seen.get(id)! + 2}`); else seen.set(id, i);
    if (r.source_id) { const s = src.get(String(r.source_id)); if (!s) add("error", i, `Source "${r.source_id}" isn't published yet. Import the source first`); else { if ((today.getTime() - Date.parse(s.checked_date)) / 864e5 > 180) add("warning", i, `Source was last checked on ${s.checked_date}. Check it again`); if (kind === "posting_results" && s.applicable_year && Math.abs(Number(r.year) - s.applicable_year) > 1) add("warning", i, `Year ${r.year} doesn't match its source, which covers ${s.applicable_year}`); } }
    if (kind === "campuses") { const a = Number(r.lat), b = Number(r.lng); if (!(a >= 1.15 && a <= 1.48 && b >= 103.55 && b <= 104.15)) add("error", i, a > 100 ? "Latitude and longitude look swapped" : "Coordinates are outside Singapore"); }
    if (kind === "posting_results") {
      const lo = r.range_best as number | null, hi = Number(r.last_score); if (lo !== null && lo !== undefined && lo > hi) add("error", i, `Range is reversed: ${lo} to ${hi}`);
      const prev = [...ex.rows, ...rows].find(x => x !== r && x.option_id === r.option_id && Number(x.year) === Number(r.year) - 1); if (prev && Math.abs(Number(prev.last_score) - hi) >= 5) add("warning", i, `Last score moved from ${prev.last_score} to ${hi} in one year. Check for a typing error or a changed course`);
      if (prev && prev.aggregate_type !== r.aggregate_type && prev.comparability_group === r.comparability_group) add("error", i, "Scoring basis changed, so this needs a new comparability group");
    }
    if (kind === "demand" && !r.suppressed) {
      const n = r.numerator as number | null, d = r.denominator as number | null, p = r.official_percentage as number | null;
      if (p == null) { if (n == null || d == null) add("error", i, "Needs both counts, or an official percentage, or suppressed = true"); else if (d <= 0) add("error", i, "The denominator must be above zero"); else if (r.metric !== "growth" && n > d) add("error", i, "The numerator is larger than the denominator"); }
    }
    if (kind === "programmes") { const o = old.get(id); if (o && o.title !== r.title) add("warning", i, `Title changes from "${o.title}". If this is a merged or replaced course, use a new id`); }
    if (kind === "stories" && r.moderated !== true) add("error", i, "Stories must be moderated first");
    if (kind === "events" && r.ends_on && String(r.ends_on) < String(r.starts_on)) add("error", i, "Ends before it starts");
  });
  return out;
}
export type Change = { id: string; type: "new" | "changed" | "same"; fields: { name: string; from: unknown; to: unknown }[] };
export function diff(rows: Row[], existing: Row[]): Change[] {
  const old = new Map(existing.map(r => [r.id, r])), j = (v: unknown) => JSON.stringify(v ?? null, (_k, x) => x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => a < b ? -1 : 1)) : x);
  return rows.map(r => { const o = old.get(r.id); if (!o) return { id: String(r.id), type: "new", fields: [] }; const f = Object.keys(r).filter(k => j(r[k]) !== j(o[k])).map(k => ({ name: k, from: o[k], to: r[k] })); return { id: String(r.id), type: f.length ? "changed" : "same", fields: f }; });
}
export const template = (kind: string) => Papa.unparse({ fields: KINDS[kind].map(c => c.n), data: [KINDS[kind].map(c => c.ex ?? "")] });
