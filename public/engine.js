/* Admissions, history, matching and demand logic. No DOM in this file, so it can be tested in Node. */
const RULE_SETS = {
  2027: { intake: 2027, status: "loaded", exercise: "2027 JAE (O-Level)", history: "2026 JAE and earlier" },
  2028: { intake: 2028, status: "estimate", exercise: "2028 PSE (SEC)", history: "Converted from past JAE scores, see estimate28" }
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
const AGG_LABEL = {L1R5g:"L1R5 gross",L1R5n:"L1R5 net",L1R4g:"L1R4 gross",L1R4n:"L1R4 net",A:"ELR2B2-A net",B:"ELR2B2-B net",C:"ELR2B2-C net",D:"ELR2B2-D net",B3:"ITE ELR1B3 net",B4:"ITE ELB4 net",CI:"ITE ELR2B2-C net",E3g:"ELMAB3 raw",E3n:"ELMAB3 net",IT:"ITE points net"};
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
  if (p.intake >= 2028) return entry28(o, p);
  const rn = routeNote(o, p); if (rn) { add("check", rn); return done(); }
  if (o.x) { nCheck(o, p, add); return done(); }
  if (p.route === "na" && o.t === "Poly") { pfpCheck(o, p, add); return done(); }
  const r = p.rule || RULES[o.r];
  if (o.t === "Poly") {
    const lim = p.lim || (isNursingDip(o) ? 28 : 26), k = AGG_KEYS[o.agg], v = num(a[k]);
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
  if (p.intake >= 2028) return past28(o, p);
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
/* ---------- 2028 onwards: estimates ----------
   MOE has published the 2028 limits and grade mapping, but no 2028 cut-offs exist yet. Past cut-offs are converted along a straight line
   between two fixed points: a perfect score, and the old and new official limits.
   JC    L1R5 6 to 20 becomes L1R4 5 to 16.   Poly  ELR2B2 5 to 26 becomes 5 to 22 (Nursing 28 to 24), as the second best subject counts at G2.
   MI    L1R4 stays.   ITE 2-year: average O-Level grade mapped to G2, times five (ELMAB3).   ITE 3-year: same four-subject points. */
const G3_TO_G2 = [null, 1, 1, 1, 2, 2, 2, 3, 4, 5], toG2 = g => G3_TO_G2[g] || null;
/* Grades are stored as "3" for G3 grade 3, "2-3" for G2 grade 3 and "1-3" for the third G1 grade (C). */
const level = v => { const m = /^([12])-(\d)$/.exec(v ?? ""); return m ? { l: +m[1], g: +m[2] } : num(v) === null ? null : { l: 3, g: num(v) }; };
const AGG28 = o => o.x ? "IT" : o.t === "JC" ? "L1R4n" : o.t === "Poly" ? AGG_KEYS[o.agg] : "E3n";
const LIM28 = o => o.x ? null : o.t === "JC" ? (o.r === "MI" ? 20 : 16) : o.t === "Poly" ? (isNursingDip(o) ? 24 : 22) : 19;
const line = (v, a, b, c, d) => c + (v - a) * (d - c) / (b - a);
const mapAvg = a => { const k = [[1, 1], [2, 1], [5, 2], [7, 3], [8, 4], [9, 5]]; for (let i = 1; i < k.length; i++) if (a <= k[i][0]) return line(a, k[i - 1][0], k[i][0], k[i - 1][1], k[i][1]); return 5; };
function convert28(o, v) {
  if (o.x || o.agg === "L1R4") return v;
  if (o.t === "JC") return line(v, 6, 20, 5, 16);
  if (o.t === "Poly") return isNursingDip(o) ? line(v, 5, 28, 5, 24) : line(v, 5, 26, 5, 22);
  return 5 * mapAvg(v / 5);
}
function estimate28(o) {
  const lim = LIM28(o), key = AGG28(o), wrap = (v, m, more) => { const c = x => Math.max(o.x ? 0 : 2, lim ? Math.min(lim, x) : x), value = c(Math.round(v)); return { value, lo: c(value - m), hi: c(value + m), lim, key, label: AGG_LABEL[key], ...more }; };
  const y = years(o).pop(); if (y) return wrap(convert28(o, o.h[y][1]), o.t === "ITE" && !o.x ? 2 : 1, { year: y, from: o.h[y][1], open: o.vac === y });
  /* Nothing published for this course: use the middle of similar ones, with a wider range. */
  const all = typeof OFFERINGS === "undefined" ? [] : OFFERINGS.filter(q => q.t === o.t && !q.x === !o.x && years(q).length), near = all.filter(q => q.f[0] === o.f[0]), L = (near.length >= 3 ? near : all).map(q => convert28(q, q.h[years(q).pop()][1])).sort((a, b) => a - b);
  return L.length ? wrap(L[Math.floor(L.length / 2)], 3, { similar: L.length }) : null;
}
/* PFP is the likely route when a student gives ELMAB3 but no ELR2B2. */
const viaPfp28 = (o, p) => o.t === "Poly" && num((p.agg || {})[AGG_KEYS[o.agg]]) === null && ["E3g", "E3n"].some(k => num((p.agg || {})[k]) !== null) && !!mainCluster(o);
function entry28(o, p) {
  const out = [], add = (s, t) => out.push({ s, t }), a = p.agg || {}, raw = p.subj || {}, L = Object.entries(raw).map(([k, v]) => [k, level(v)]).filter(x => x[1]);
  const g3 = Object.fromEntries(L.filter(([, v]) => v.l === 3).map(([k, v]) => [k, v.g])), g2 = Object.fromEntries(L.filter(([, v]) => v.l > 1).map(([k, v]) => [k, v.l === 3 ? toG2(v.g) : v.g]));
  const done = pfp => ({ est: true, pfp, status: out.some(x => x.s === "not") ? "not" : out.every(x => x.s === "meet") ? "meet" : "check", items: out });
  const base = { intake: 2027, route: "jae", agg: a, subjDone: p.subjDone }, low = k => { const v = level(raw[k]); return v && v.l < 3 ? v : null; };
  if (o.x) {
    const n = RULES[o.r].n, pass = L.filter(([, v]) => v.g <= [0, 4, 5, 8][v.l]).map(x => x[0]), has = k => L.some(x => x[0] === k), need = (ks, t) => add(ks.some(k => pass.includes(k)) ? "meet" : ks.length === 1 && has(ks[0]) || p.subjDone ? "not" : "check", t);
    if (n === "done") add("meet", "Completed your secondary exams");
    else { if (n === "en" || n === "em") need(["en"], "A pass in English Language"); if (n === "ma" || n === "em") need(["ma"], "A pass in Mathematics"); if (n === "ms") need(["ma", "sci", "spc", "spb", "scb", "bio", "che", "phy"], "A pass in Mathematics or Science"); add(pass.length >= 3 ? "meet" : p.subjDone ? "not" : "check", "Three passes in total, at any level (G1, G2 or G3)"); }
    if (RULES[o.r].more) add("check", RULES[o.r].more); return done();
  }
  if (viaPfp28(o, p)) { pfpCheck(o, { agg: a, subj: g2, subjDone: p.subjDone }, (s, t) => add(s, (t.includes("N(A) grade") ? t.replace("(yours is ", "(yours counts as ") : t).replace("N(A) grade", "G2 grade").replace("Raw ELMAB3", "Gross ELMAB3"))); return done(true); }
  if (o.t === "ITE") {
    const v = num(a.E3g), m = x => x && toG2(x), r = RULES[o.r] || {}; add(v === null ? "check" : v <= 19 ? "meet" : "not", `Gross ELMAB3 of 19 or better${v === null ? " (yours is missing)" : ` (yours is ${v})`}`);
    const rule = { ...r, en: m(r.en), ma: m(r.ma), mp: m(r.mp), one: r.one && [r.one[0], m(r.one[1])], any: r.any && [r.any[0], m(r.any[1])] };
    entryCheck(o, { ...base, subj: g2, rule }).items.forEach(x => add(x.s, x.t.replace(/grade (\d) or better/, "G2 grade $1 or better").replace("(yours is ", "(yours counts as "))); return done();
  }
  const rule = o.t === "JC" ? { ...RULES[o.r], agg: ["L1R4g", LIM28(o)] } : RULES[o.r], mt = low("mt");
  entryCheck(o, { ...base, subj: g3, rule, lim: LIM28(o) }).items.forEach(x => {
    if (low("en") && x.t.startsWith("English Language")) return add("not", "English Language needs to be at G3");
    if (low("ma") && x.t.startsWith("Mathematics (E or A Maths)")) return add("not", "Mathematics needs to be at G3");
    if (mt && x.t.startsWith("Mother Tongue")) { const ok = mt.g <= (mt.l === 2 ? 5 : 4); return add(ok ? "meet" : "check", `Mother Tongue: ${mt.l === 2 ? "G2 grade 5" : "G1 grade D"} or better${ok ? "" : ". There are other ways to meet this, so ask the school"}`); }
    if (o.t === "JC" && x.s === "not" && /^(English|Mathematics)/.test(x.t)) return add("check", x.t + ". Ask the school about conditional admission");
    add(x.s, x.t);
  });
  return done();
}
function past28(o, p) {
  const a = p.agg || {}, near = (v, e, more) => ({ est: true, status: v < e.lo ? "stronger" : v > e.hi ? "weaker" : "equal", mine: v, last: e.value, lo: e.lo, hi: e.hi, ...more });
  if (viaPfp28(o, p)) {
    const c = mainCluster(o), y = Object.keys(c.h).map(Number).sort().pop(), l = y ? c.h[y][1] : 11, e = { value: l, lo: l - 1, hi: Math.min(12, l + 1) }, v = num(a.E3n);
    return v === null ? { est: true, status: "none", e: { ...e, label: "ELMAB3 net" }, cluster: c, why: "Add your ELMAB3 net score to compare." } : near(v, e, { cluster: c });
  }
  const e = estimate28(o); if (!e) return { status: "none", why: "No past score to estimate from." };
  const v = num(a[e.key]); return v === null ? { est: true, status: "none", e, why: `Add your ${e.label} score to compare.` } : near(v, e, { e });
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
if (typeof module !== "undefined") module.exports = { estimate28, convert28, entryCheck, pastCheck, averageCutoff, matchScore, share, growth, demandLabel, routeNote, RULES, lastPosted, clustersOf, mainCluster };
