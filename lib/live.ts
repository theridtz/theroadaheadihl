import type { Row } from "./validate";
export type Tables = Record<"institutions" | "campuses" | "programmes" | "offerings" | "rules" | "admission_options" | "admission_option_offerings" | "posting_results" | "demand" | "stories" | "events", Row[]>;
const by = (rows: Row[]) => new Map(rows.map(r => [r.id, r])), group = (rows: Row[], k: string) => { const m = new Map<unknown, Row[]>(); for (const r of rows) m.set(r[k], [...(m.get(r[k]) ?? []), r]); return m; };
/** Turns published rows into the shapes the student app reads. A campus past its end date stays visible, and the app warns that its address may have changed. */
export function toCatalogue(t: Tables, today: string, intake = 2027) {
  const inst = by(t.institutions), prog = by(t.programmes), offs = by(t.offerings), rules = by(t.rules), links = group(t.admission_option_offerings, "option_id"), posts = group(t.posting_results, "option_id"), dem = group(t.demand, "option_id"), sty = group(t.stories, "offering_id");
  const live = t.campuses.filter(c => (!c.effective_from || String(c.effective_from) <= today));
  const CAMPUSES = live.map(c => ({ id: c.id, n: c.name, a: c.short_name, t: inst.get(c.institution_id as string)?.type, ad: c.address, ll: [c.lat, c.lng], mrt: c.nearest_station, mc: c.station_codes, m: c.station_distance_m, reg: c.region, u: c.website, ...(c.move_note ? { mv: c.move_note } : {}), ...(c.effective_to ? { until: String(c.effective_to).slice(0, 7) } : {}) })), ids = new Set(live.map(c => c.id));
  const OFFERINGS: Record<string, unknown>[] = [], demand: Record<string, Row[]> = {}, stories: Record<string, Row[]> = {}, ruleOut: Record<string, unknown> = {}, PFP: Record<string, unknown>[] = [];
  for (const o of t.admission_options) {
    if (o.intake !== intake || !["JAE", "JIE-N", "PFP"].includes(String(o.exercise))) continue; const code = String(o.application_code), L = (links.get(o.id) ?? []).map(l => offs.get(l.offering_id as string)).filter((x): x is Row => !!x && ids.has(x.campus_id as string)); if (!L.length) continue;
    if (o.exercise === "PFP") { // one cluster leads to many diplomas, so it keeps its own record and scores
      PFP.push({ id: code, c: L[0].campus_id, n: o.cluster_or_stream, h: Object.fromEntries((posts.get(o.id) ?? []).map(x => [String(x.year), [x.range_best, x.last_score]])), k: (rules.get(o.rule_id as string)?.spec as { k?: string } | undefined)?.k ?? "s", o: L.map(x => x.code) }); continue;
    }
    const f = L[0], p = prog.get(f.programme_id as string); if (!p) continue; const R = posts.get(o.id) ?? [], newest = [...R].sort((a, b) => Number(b.year) - Number(a.year))[0], comparable = R.filter(r => r.comparability_group === newest?.comparability_group), r = rules.get(o.rule_id as string), vac = comparable.find(x => x.endpoint_kind === "vacancy");
    if (r) ruleOut[String(r.rule_key)] = r.spec;
    OFFERINGS.push({ id: code, c: f.campus_id, t: p.type, n: p.title, f: p.field_ids, agg: o.aggregate_type, h: Object.fromEntries(comparable.map(x => [String(x.year), [x.range_best, x.last_score]])), y: Number(f.duration_years), ...(r ? { r: r.rule_key } : {}), ...(o.exercise === "JIE-N" ? { x: 1 } : {}), ...(f.common_entry ? { ce: 1 } : {}), ...(f.planned_intake != null ? { seats: f.planned_intake } : {}), ...(vac ? { vac: vac.year } : {}), ...(String(f.official_url ?? "").includes("/coursedetail/") ? { u: String(f.official_url).split("/coursedetail/")[1] } : {}) });
    if (dem.get(o.id)) demand[code] = dem.get(o.id)!.map(d => ({ year: d.year, metric: d.metric, pool: d.pool, numerator: d.numerator, denominator: d.denominator, official: d.official_percentage, suppressed: d.suppressed }));
    const st = L.flatMap(x => sty.get(x.id) ?? []); if (st.length) stories[code] = st;
  }
  const events: Record<string, unknown> = {}; for (const e of [...t.events].sort((a, b) => String(b.starts_on) < String(a.starts_on) ? -1 : 1)) if (String(e.ends_on ?? e.starts_on) >= today) events[String(e.campus_id)] = { d0: e.starts_on, ...(e.ends_on ? { d1: e.ends_on } : {}), ...(e.details ? { x: e.details } : {}), ...(e.url ? { u: e.url } : {}) };
  return { CAMPUSES, OFFERINGS, PFP, LIVE: { events, demand, stories, rules: ruleOut } };
}
