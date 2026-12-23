/* Admissions, history, matching and demand logic. No DOM in this file, so it can be tested in Node. */
const RULE_SETS = {
  2027: { intake: 2027, status: "loaded", exercise: "2027 JAE (O-Level)", history: "2026 JAE and earlier" },
  2028: { intake: 2028, status: "partial", exercise: "2028 PSE (SEC)", history: null }
};
const SUBJECTS = [
  ["en","English Language"],["ma","Mathematics (best of E or A Maths)"],["mt","Mother Tongue"],["poa","Principles of Accounts"],
  ["bio","Biology"],["che","Chemistry"],["phy","Physics"],["spc","Science (Physics, Chemistry)"],["spb","Science (Physics, Biology)"],["scb","Science (Chemistry, Biology)"],
  ["sci","Science (N(T)-Level)"],["btc","Biotechnology"],["nfs","Nutrition and Food Science"],["cmp","Computing"],["dnt","Design and Technology"],["elx","Electronics"],["ess","Exercise and Sports Science"],
  ["hum","Combined Humanities"],["geo","Geography"],["his","History"],["lit","Literature"],["c3d","Creative 3D Animation"],["art","Art"],["oth","Another subject"]];
const SUBJ = Object.fromEntries(SUBJECTS);
const LIFE = ["bio","btc","che","nfs","phy","scb","spb","spc"];
const TECH = ["bio","btc","che","cmp","dnt","elx","phy","scb","spb","spc"];
const SPORT = ["bio","btc","che","dnt","elx","ess","phy","scb","spb","spc"];
/* Second relevant-subject group for ELR2B2-C, from NYP's course page. Accepting a match is safe; a miss is only "check" in case the list is longer. */
const GROUP_C = ["bio","btc","che","cmp","c3d","dnt","elx","ess","nfs","phy","scb","spb","spc"];
const ITE_LIFE = ["bio","btc","che","phy","scb","spb","spc"];
/* en, ma: worst grade allowed. one: [subjects, worst grade]. grp: a relevant-subject group whose list is not loaded.
   any: [how many other subjects, worst grade]. sat: must have sat for Mathematics. mp: Mathematics or POA. */
const RULES = {
  JC:{agg:["L1R5g",20],en:6,ma:7,mt:7,src:"jc"}, IB:{agg:["L1R5g",20],en:6,ma:7,mt:7,more:"This school may set its own subject conditions for the IB Diploma",src:"jc"},
  MI:{agg:["L1R4g",20],en:6,ma:7,mt:7,src:"jc"},
  P1:{en:7,ma:6,one:[LIFE,6]},P1d:{en:7,ma:6,one:[LIFE,6],more:"A manual dexterity test"},
  P2:{en:7,ma:6,one:[TECH,6]},P2c:{en:7,ma:6,one:[TECH,6],more:"Citizenship, medical and agency conditions"},P2v:{en:7,ma:6,one:[TECH,6],more:"A colour vision test for seafarers"},P2q:{en:7,ma:6,one:[TECH,6],more:"MOE's table is ambiguous about which rows this rule covers, so confirm it there"},
  P3:{en:7,ma:6,one:[GROUP_C,6],soft:1},P3q:{en:7,ma:6,one:[GROUP_C,6],soft:1,more:"MOE's table is ambiguous about which rows this rule covers, so confirm it there"},P3d:{en:7,ma:6,grp:"One relevant subject from this course's second group, at grade 6 or better"},P1q:{en:7,ma:6,one:[LIFE,6],more:"MOE's table is ambiguous about which rows this rule covers, so confirm it there"},P4:{en:7,ma:7,grp:"One relevant subject from this course's second group, at grade 6 or better"},P4q:{en:7,ma:7,grp:"One relevant subject from this course's second group, at grade 6 or better",more:"MOE's table is ambiguous about which rows this rule covers, so confirm it there"},P5:{en:6,ma:6,grp:"One relevant subject from this course's second group, at grade 6 or better"},
  P6:{en:6,sat:1,grp:"One subject from each relevant-subject group, at grade 6 or better",more:"A pre-admission medical examination"},P7:{en:4,ma:7,grp:"One relevant subject from this course's first group, at grade 6 or better"},P8:{en:7,ma:6,one:[SPORT,6]},P9:{en:6,ma:7,grp:"One relevant subject from this course's first group, at grade 6 or better"},
  P10:{en:6,sat:1,grp:"One relevant subject from this course's first group, at grade 6 or better",more:"Higher Chinese at grade 4 or better, or Chinese at grade 3 or better"},P11:{en:6,sat:1,grp:"One relevant subject from this course's first group, at grade 6 or better",more:"Higher Tamil at grade 4 or better, or Tamil at grade 3 or better, and a medical examination"},
  P12:{en:6,sat:1,grp:"One subject from each relevant-subject group, at grade 6 or better"},
  I1:{en:7,mp:8,sat:1,any:[1,7]},I2:{en:7,sat:1,any:[2,7]},I2d:{en:7,sat:1,any:[2,8]},I2e:{en:6,sat:1,any:[2,7],more:"A pre-admission medical examination"},
  /* 3-year Higher Nitec: n = which N-Level passes are needed. Suffixes: c colour vision, m medical, q rule to confirm. */
  ...Object.fromEntries([["N1","en"],["N2","ms"],["N3","em"],["N4","ma"],["N5","done"]].flatMap(([k, n]) => ["", "c", "m", "q", "cq", "mq"].map(f => [k + f, { n, ...(f ? { more: [f.includes("c") && "Normal colour vision", f.includes("m") && "A pre-admission medical examination", f.includes("q") && "ITE's booklet is unclear about this course's subject rule, so confirm it with ITE"].filter(Boolean).join(". ") } : {}) }]))),
  I3:{en:8,ma:7,one:[TECH,8]},I4:{en:8,ma:7,one:[ITE_LIFE,8]}
};
const AGG_KEYS = {"L1R5":"L1R5n","L1R4":"L1R4n","ELR2B2-A":"A","ELR2B2-B":"B","ELR2B2-C":"C","ELR2B2-D":"D","ELR1B3":"B3","ELB4":"B4","ELR2B2 (ITE)":"CI","ITE points":"IT"};
const AGG_LABEL = {L1R5g:"L1R5 gross",L1R5n:"L1R5 net",L1R4g:"L1R4 gross",L1R4n:"L1R4 net",A:"ELR2B2-A net",B:"ELR2B2-B net",C:"ELR2B2-C net",D:"ELR2B2-D net",B3:"ITE ELR1B3 net",B4:"ITE ELB4 net",CI:"ITE ELR2B2-C net",E3g:"ELMAB3 raw",E3n:"ELMAB3 net"};
const isNursingDip = o => o.id === "C97" || o.id === "N69";
const num = v => v === "" || v === null || v === undefined || !isFinite(+v) ? null : +v;

const clustersOf = o => typeof PFP === "undefined" ? [] : PFP.filter(c => c.o.includes(o.id));
/* The cluster to show first: the broad one, which has the most diplomas. */
const mainCluster = o => clustersOf(o).sort((a, b) => b.o.length - a.o.length)[0] || null;
const PFP_REL = { s: ["spc", "spb", "scb", "nfs", "dnt"], h: ["poa", "lit", "his", "geo", "art", "hum"] };
/* Reasons an option isn't a direct next step on this route. */
function routeNote(o, p) {
  if (p.route === "na") {
    if (o.t === "Poly" && !clustersOf(o).length) return "This diploma isn't in a published PFP cluster, so ask the polytechnic about routes from N(A)-Level.";
    if (o.t === "ITE" && !o.x) return "From N(A)-Level, the 2-year course is part of the Direct-Entry-Scheme to Polytechnic Programme (DPP), which has its own rules. The 3-year Higher Nitec is the usual ITE route.";
    if (o.t === "JC") return "JC and MI entry uses O-Level results in this exercise, so N(A)-Level alone does not lead here directly.";
  }
  if (p.route === "nt" && !o.x) return o.t === "ITE" ? "From N(T)-Level you would normally take the 3-year version of this course." : "N(T)-Level does not lead here directly. Many students get here later, after Higher Nitec.";
  return null;
}
function pfpCheck(o, p, add) {
  const g = p.subj || {}, a = p.agg || {}, c = mainCluster(o), v = num(a.E3g);
  add(v === null ? "check" : v <= 12 ? "meet" : "not", `Raw ELMAB3 of 12 or better${v === null ? " (yours is missing)" : ` (yours is ${v})`}`);
  for (const [k, n] of [["en", "English Language"], ["ma", "Mathematics"]]) { const x = num(g[k]); add(x === null ? "check" : x <= 3 ? "meet" : "not", `${n}: N(A) grade 3 or better${x === null ? " (yours is missing)" : ` (yours is ${x})`}`); }
  const rel = PFP_REL[c.k].find(k => num(g[k]) !== null && num(g[k]) <= 3);
  add(rel ? "meet" : "check", rel ? `One relevant subject at grade 3 or better (${SUBJ[rel]})` : `One of these at grade 3 or better: ${PFP_REL[c.k].map(k => SUBJ[k]).join("; ")}`);
  const n = Object.keys(g).filter(k => !["en", "ma", rel].includes(k) && num(g[k]) !== null && num(g[k]) <= 4).length; add(n >= 2 ? "meet" : p.subjDone ? "not" : "check", "Two other subjects at grade 4 or better");
  add("check", "After the PFP year, you still need to qualify for this diploma within the cluster");
}
function nCheck(o, p, add) {
  const g = p.subj || {}, r = RULES[o.r], has = k => num(g[k]) !== null, N = p.route === "na" || p.route === "nt", lim = p.route === "na" ? 5 : p.route === "nt" ? 4 : 8, ok = k => has(k) && num(g[k]) <= lim;
  const entered = Object.keys(g).filter(has), pass = entered.filter(ok), sci = ["sci", "spc", "spb", "scb", "bio", "che", "phy"];
  if (r.n === "done") add("meet", "Completed N-Level or O-Level");
  else if (!N) add(pass.length >= 2 ? "meet" : p.subjDone ? "not" : "check", "Two O-Level subjects at grade 8 or better");
  else {
    const need = (ks, t) => add(ks.some(ok) ? "meet" : ks.length === 1 && has(ks[0]) || p.subjDone ? "not" : "check", t);
    if (r.n === "en" || r.n === "em") need(["en"], "A pass in English Language"); if (r.n === "ma" || r.n === "em") need(["ma"], "A pass in Mathematics"); if (r.n === "ms") need(["ma", ...sci], "A pass in Mathematics or Science (some applied subjects also count as Science)");
    add(pass.length >= 3 ? "meet" : p.subjDone ? "not" : "check", "Three N-Level passes in total");
  }
  if (r.more) add("check", r.more);
}
/* Entry requirements: "meet" | "not" | "check". Never decided from the aggregate alone. */
function entryCheck(o, p) {
  const out = []; const add = (s, t) => out.push({ s, t }); const g = p.subj || {}, a = p.agg || {};
  const done = () => ({ status: out.some(x => x.s === "not") ? "not" : out.every(x => x.s === "meet") && out.length ? "meet" : "check", items: out });
  if (!p.intake) { add("check", "Choose your year of entry first"); return done(); }
  if (p.intake >= 2028) {
    add("check", o.t === "JC" ? (o.r === "MI" ? "From 2028, MI uses L1R4 of 20 or better (gross)" : "From 2028, JC uses L1R4 of 16 or better (gross), not L1R5") :
      o.t === "Poly" ? (isNursingDip(o) ? "From 2028, Nursing uses a net ELR2B2 of 24 or better" : "From 2028, diplomas use a net ELR2B2 of 22 or better, with one best subject counted at G2") : "From 2028, ITE scores use G2-equivalent grades");
    add("check", "Subject requirements for " + p.intake + " are not loaded. MOE says to look again in mid-2027"); return done();
  }
  const rn = routeNote(o, p); if (rn) { add("check", rn); return done(); }
  if (o.x) { nCheck(o, p, add); return done(); }
  if (p.route === "na" && o.t === "Poly") { pfpCheck(o, p, add); return done(); }
  const r = RULES[o.r];
  if (o.t === "Poly") {
    const lim = isNursingDip(o) ? 28 : 26, k = AGG_KEYS[o.agg], v = num(a[k]);
    add(v === null ? "check" : v <= lim ? "meet" : "not", `${o.agg} net score of ${lim} or better${v === null ? " (yours is missing)" : ` (yours is ${v})`}`);
  }
  if (!r) { add("check", "The subject requirements for this course are not loaded here. Check the MOE course table"); return done(); }
  if (r.agg) { const v = num(a[r.agg[0]]); add(v === null ? "check" : v <= r.agg[1] ? "meet" : "not", `${AGG_LABEL[r.agg[0]]} of ${r.agg[1]} or better${v === null ? " (yours is missing)" : ` (yours is ${v})`}`); }
  /* JC only: a missed subject grade can still lead to conditional admission when gross L1R5 is 15 or better. */
  const cond = o.r === "JC" && num(a.L1R5g) !== null && num(a.L1R5g) <= 15;
  const gr = (k, lim, label) => { const v = num(g[k]); if (v !== null && v > lim && cond) return add("check", `${label}: grade ${lim} or better (yours is ${v}). With L1R5 of 15 or better, ask about conditional admission`); add(v === null ? "check" : v <= lim ? "meet" : "not", `${label || SUBJ[k]}: grade ${lim} or better${v === null ? " (yours is missing)" : ` (yours is ${v})`}`); };
  if (r.en) gr("en", r.en, "English Language");
  if (r.ma) gr("ma", r.ma, "Mathematics (E or A Maths)");
  if (r.mt) { const v = num(g.mt); add(v !== null && v <= r.mt ? "meet" : "check", v === null ? "Mother Tongue: grade 7 or better, or Higher Mother Tongue: grade 8 or better" : v <= r.mt ? `Mother Tongue: grade ${r.mt} or better (yours is ${v})` : `Mother Tongue: yours is ${v}. There are other ways to meet this, so ask the school`); }
  if (r.mp) { const v = [num(g.ma), num(g.poa)].filter(x => x !== null); add(!v.length ? "check" : Math.min(...v) <= r.mp ? "meet" : v.length === 2 ? "not" : num(g.ma) === null || num(g.poa) === null ? (v[0] <= r.mp ? "meet" : num(g.poa) === null ? "check" : "check") : "not", `Mathematics or Principles of Accounts: grade ${r.mp} or better`); }
  if (r.sat) add(num(g.ma) !== null ? "meet" : "check", "You must have sat for Mathematics");
  if (r.one) {
    const have = r.one[0].filter(k => num(g[k]) !== null), ok = have.find(k => num(g[k]) <= r.one[1]);
    const entered = Object.values(g).filter(v => num(v) !== null).length;
    add(ok ? "meet" : p.subjDone && entered && !r.soft ? "not" : "check", ok ? `One listed subject at grade ${r.one[1]} or better (${SUBJ[ok]})` : `One of these at grade ${r.one[1]} or better: ${r.one[0].map(k => SUBJ[k]).join("; ")}`);
  }
  if (r.any) {
    const used = r.mp && num(g.ma) === null ? ["en", "poa"] : r.mp ? ["en", "ma"] : ["en"];
    const n = Object.keys(g).filter(k => !used.includes(k) && num(g[k]) !== null && num(g[k]) <= r.any[1]).length;
    add(n >= r.any[0] ? "meet" : p.subjDone ? "not" : "check", `${r.any[0] === 1 ? "One other subject" : "Two other subjects"} at grade ${r.any[1]} or better`);
  }
  if (r.grp) add("check", r.grp + ". The accepted list is in MOE's guide");
  if (r.more) add("check", r.more);
  return done();
}
/* Last posted score: only where the source confirms a last-posted endpoint. */
const years = o => Object.keys(o.h || {}).map(Number).sort((x, y) => x - y);
const lastPosted = (o, y) => o.h[y] && !o.x && o.vac !== y ? o.h[y][1] : null;
/* 3 consecutive comparable years, newest first; mean of endpoints, one decimal. */
function averageCutoff(o) {
  if (o.x) return { value: null, why: "Only one year of ITE points is loaded, and ITE gives them for reference only." };
  const ys = years(o); if (!ys.length) return { value: null, why: "No published scores are loaded." };
  const top = ys[ys.length - 1], w = [top - 2, top - 1, top];
  if (o.vac && w.includes(o.vac)) return { value: null, why: `The ${o.vac} figure was set by empty places, not by the last student posted, so it can't be averaged with the others.` };
  const v = w.map(y => o.h[y] ? lastPosted(o, y) : null);
  if (v.some(x => x === null)) return { value: null, why: "An average needs three years in a row that can be compared. We don't have that yet." };
  return { value: Math.round(v.reduce((s, x) => s + x, 0) / 3 * 10) / 10, years: w, parts: v };
}
/* Past posting comparison. Same score basis and route only. */
function pastCheck(o, p) {
  const none = why => ({ status: "none", why });
  if (!p.intake) return none("Add your year of entry to compare.");
  if (p.intake >= 2028) return none(o.t === "JC" ? "Past scores used the old scoring rules, so they can't be compared with your 2028 score." : "Scoring changes in 2028, so past scores can't be compared.");
  if (o.x) return none(o.h[2026] ? `ITE lists ${o.h[2026][1]} points for 2026 as a reference. It doesn't say this was the last student posted, so we don't compare it.` : "No points are published.");
  if (p.route === "na" && o.t === "Poly") {
    const c = mainCluster(o), y = c && Object.keys(c.h).map(Number).sort().pop(); if (!c) return none("This diploma isn't in a published PFP cluster."); if (!y) return none(`No ELMAB3 range is loaded for the ${c.n} cluster.`);
    const v = num((p.agg || {}).E3n), l = c.h[y][1]; if (v === null) return none("Add your ELMAB3 net score to compare with the cluster.");
    return { status: v < l ? "stronger" : v === l ? "equal" : "weaker", year: y, last: l, mine: v, diff: Math.abs(v - l), cluster: c };
  }
  if (p.route === "na" || p.route === "nt") return none("Its past scores are from the O-Level JAE route, not yours.");
  const ys = years(o); if (!ys.length) return none("No past score is published.");
  const y = ys[ys.length - 1], l = lastPosted(o, y);
  if (l === null) return none(`There were empty places in ${y}, so there is no true last posted score.`);
  const k = AGG_KEYS[o.agg], v = num((p.agg || {})[k]); if (v === null) return none(`Add your ${AGG_LABEL[k]} score to compare.`);
  return { status: v < l ? "stronger" : v === l ? "equal" : "weaker", year: y, last: l, mine: v, diff: Math.abs(v - l) };
}
/* Interest match: interests 50, activities 30, goals 20. Skipped answers hand their weight to the others. */
function matchScore(tags, ans) {
  const W = { i: 50, a: 30, g: 20 }; let tot = 0, sum = 0; const hit = [];
  for (const k of ["i", "a", "g"]) {
    const sel = (ans[k] || []).filter(x => x !== "unsure"); if (!sel.length) continue;
    tot += W[k]; const m = sel.filter(x => (tags[k] || []).includes(x)); sum += W[k] * m.length / sel.length; hit.push(...m);
  }
  return tot ? { score: sum / tot, hit } : null;
}
/* Demand. All return null when the figure can't be stated honestly. */
const share = (n, d) => Number.isFinite(n) && Number.isFinite(d) && d > 0 && n >= 0 && n <= d ? Math.round(1000 * n / d) / 10 : null;
const growth = (now, prev) => Number.isFinite(now) && Number.isFinite(prev) && prev > 0 ? Math.round(1000 * (now - prev) / prev) / 10 : null;
function demandLabel(d) {
  if (!d) return "Data unavailable for this year";
  if (Number.isFinite(d.official)) return d.official.toFixed(1) + "%";
  const s = share(d.numerator, d.denominator); return s === null ? "Data unavailable for this year" : s.toFixed(1) + "%";
}
if (typeof module !== "undefined") module.exports = { entryCheck, pastCheck, averageCutoff, matchScore, share, growth, demandLabel, routeNote, RULES, lastPosted, clustersOf, mainCluster };
