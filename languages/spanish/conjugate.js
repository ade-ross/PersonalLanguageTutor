// Spanish conjugation engine for the vocab page.
// Regular endings and the predictable rules live here; each verb's irregular bits come from the
// "Forms" column of wiki/concepts/spanish-vocab-verbs.md (see the notation at the top of that page).
// Forms are returned as strings with markers: [x] = irregular part, {x} = spelling change only.

const END = {
  pres: { ar: ["o", "as", "a", "amos", "áis", "an"], er: ["o", "es", "e", "emos", "éis", "en"], ir: ["o", "es", "e", "imos", "ís", "en"] },
  impf: { ar: ["aba", "abas", "aba", "ábamos", "abais", "aban"], er: ["ía", "ías", "ía", "íamos", "íais", "ían"] },
  pret: { ar: ["é", "aste", "ó", "amos", "asteis", "aron"], er: ["í", "iste", "ió", "imos", "isteis", "ieron"] },
  subj: { ar: ["e", "es", "e", "emos", "éis", "en"], er: ["a", "as", "a", "amos", "áis", "an"] },
};
END.impf.ir = END.impf.er; END.pret.ir = END.pret.er; END.subj.ir = END.subj.er;
const FUT = ["é", "ás", "á", "emos", "éis", "án"];
const COND = ["ía", "ías", "ía", "íamos", "íais", "ían"];
const STRONG = ["e", "iste", "o", "imos", "isteis", "ieron"];
const PRON = ["me", "te", "se", "nos", "os", "se"];
const HABER = {
  pres: ["he", "has", "ha", "hemos", "habéis", "han"],
  impf: ["había", "habías", "había", "habíamos", "habíais", "habían"],
  fut: ["habré", "habrás", "habrá", "habremos", "habréis", "habrán"],
  cond: ["habría", "habrías", "habría", "habríamos", "habríais", "habrían"],
  subj: ["haya", "hayas", "haya", "hayamos", "hayáis", "hayan"],
  subjimp: ["hubiera", "hubieras", "hubiera", "hubiéramos", "hubierais", "hubieran"],
};
const IR_PRES = ["voy", "vas", "va", "vamos", "vais", "van"];

// ---------- spec parsing ----------
function parseSpec(str) {
  const s = {};
  for (let part of (str || "").split(";")) {
    part = part.trim();
    if (!part) continue;
    let m;
    if ((m = part.match(/^like\s+(\S+)$/))) { s.like = m[1]; continue; }
    if (part === "no imperative") { s.noImp = true; continue; }
    if ((m = part.match(/^stem\s+(\S+)>(\S+)$/))) { s.stem = { from: m[1], to: m[2] }; continue; }
    if (/^spelling\s/.test(part)) continue; // reminder only
    m = part.match(/^(yo|present|imperfect|preterite|future|subjunctive|imperative nosotros|imperative vosotros|imperative|participle|gerund)\s*(:)?\s*(.+)$/);
    if (!m) throw new Error(`Unknown spec item: "${part}"`);
    const key = { yo: "yo", present: "pres", imperfect: "impf", preterite: "pret", future: "fut", subjunctive: "subj",
      "imperative nosotros": "impNos", "imperative vosotros": "impVos", imperative: "imp", participle: "part", gerund: "ger" }[m[1]];
    const val = m[3].trim();
    if (m[2]) {
      const list = val.split(/\s*,\s*/);
      if (list.length !== 6) throw new Error(`"${part}" needs 6 forms`);
      s[key] = list;
    } else if (val.endsWith("-")) s[key + "Stem"] = val.slice(0, -1);
    else s[key] = val;
  }
  return s;
}

// ---------- orthography helpers ----------
const STRONG_V = "aeoáéó";
const VOWELS = "aeiouáéíóúü";
const ACC = { a: "á", e: "é", i: "í", o: "ó", u: "ú" };

function nuclei(w) {
  const out = [];
  let cur = null;
  for (let i = 0; i < w.length; i++) {
    const c = w[i];
    const silentU = c === "u" && (w[i - 1] === "q" || (w[i - 1] === "g" && "eiéí".includes(w[i + 1] || "")));
    if (!VOWELS.includes(c) || silentU) { cur = null; continue; }
    if (cur) {
      const p = w[cur.end - 1];
      const hiatus = (STRONG_V.includes(p) && STRONG_V.includes(c)) || "íú".includes(p) || "íú".includes(c);
      if (!hiatus) { cur.end = i + 1; continue; }
    }
    cur = { start: i, end: i + 1 };
    out.push(cur);
  }
  return out;
}

// Accent the stressed (penultimate) syllable of a word that ends in a vowel, n or s.
function accentPenult(w) {
  if (/[áéíóú]/.test(w)) return w;
  const ns = nuclei(w);
  if (ns.length < 2) return w;
  const n = ns[ns.length - 2];
  let idx = -1;
  for (let i = n.start; i < n.end; i++) if (STRONG_V.includes(w[i])) idx = i;
  if (idx < 0) idx = n.end - 1;
  return w.slice(0, idx) + (ACC[w[idx]] || w[idx]) + w.slice(idx + 1);
}

// Attach an enclitic pronoun (levanta + te → levántate).
function enclitic(form, pron) {
  return accentPenult(form) + pron;
}

function accentLastVowel(w) {
  for (let i = w.length - 1; i >= 0; i--) if (ACC[w[i]]) return w.slice(0, i) + ACC[w[i]] + w.slice(i + 1);
  return w;
}

// ---------- highlighting ----------
function mark(naive, actual, spellOnly) {
  if (actual == null) return null;
  if (naive === actual) return actual;
  const cls = actual === spellOnly ? ["{", "}"] : ["[", "]"];
  let i = 0;
  while (i < naive.length && i < actual.length && naive[i] === actual[i]) i++;
  let j = 0;
  while (j < naive.length - i && j < actual.length - i && naive[naive.length - 1 - j] === actual[actual.length - 1 - j]) j++;
  let s = i, e = actual.length - j;
  if (s === e) { if (e < actual.length) e++; else s--; }
  if (e - s === 1 && naive.length - i - j === 0) {
    const c = actual[s];
    if ((c === "i" || c === "u") && "eé".includes(actual[e] || "-")) e++;
    else if ("eé".includes(c) && actual[s - 1] === "u" && actual[s - 2] !== "q" && actual[s - 2] !== "g") s--;
  }
  return actual.slice(0, s) + cls[0] + actual.slice(s, e) + cls[1] + actual.slice(e);
}

// ---------- the engine ----------
function conjugate(inf, specStr, specs) {
  let spec = parseSpec(specStr);
  if (spec.like) {
    const base = parseSpec(specs[spec.like] || "");
    spec = { ...base, ...spec };
  }
  const refl = /se$/.test(inf) && inf !== "se";
  const base = refl ? inf.slice(0, -2) : inf;
  const cls = /ar$/.test(base) ? "ar" : /er$/.test(base) ? "er" : "ir";
  const stem = base.slice(0, -2);
  const vstem = cls !== "ar" && /[aeo]$/.test(stem);
  const uir = /uir$/.test(base) && !/guir$/.test(base);

  // Spelling rules, decided by the infinitive's ending.
  function spell(st, end) {
    const f = end[0] || "";
    if (/car$/.test(base) && "eé".includes(f)) st = st.replace(/c$/, "qu");
    else if (/gar$/.test(base) && "eé".includes(f)) st = st.replace(/g$/, "gu");
    else if (/zar$/.test(base) && "eé".includes(f)) st = st.replace(/z$/, "c");
    else if (/guir$/.test(base) && "aoáó".includes(f)) st = st.replace(/gu$/, "g");
    else if (/[gj](er|ir)$/.test(base) && "aoáó".includes(f)) st = st.replace(/g$/, "j");
    if (vstem || uir) {
      if (end === "ió") end = "yó";
      else if (end === "ieron") end = "yeron";
      else if (end === "iendo") end = "yendo";
      else if (vstem && /^i/.test(end)) end = "í" + end.slice(1);
    }
    if (uir && /u$/.test(st) && /^[aeoáéó]/.test(end)) st += "y";
    return st + end;
  }
  const join = (st, end) => spell(st, end);
  const plain = (st, end) => st + end;

  // Stem change.
  const ch = spec.stem;
  const swap = (to) => {
    const k = stem.lastIndexOf(ch.from);
    return stem.slice(0, k) + to + stem.slice(k + ch.from.length);
  };
  const boot = ch ? swap(ch.to) : stem;
  const weak = ch && cls === "ir" && ["ie", "ue", "i"].includes(ch.to) ? swap(ch.from === "e" ? "i" : "u") : stem;
  const BOOT = [0, 1, 2, 5];

  const R = {}; // actual forms
  const N = {}; // naive forms (no rules at all)
  const S = {}; // regular + spelling rules only

  const six = (fn) => [0, 1, 2, 3, 4, 5].map(fn);

  // Present
  N.pres = six((p) => plain(stem, END.pres[cls][p]));
  S.pres = six((p) => join(stem, END.pres[cls][p]));
  R.pres = spec.pres || six((p) => join(BOOT.includes(p) ? boot : stem, END.pres[cls][p]));
  if (spec.yo) R.pres[0] = spec.yo;
  const yoIrregular = !!(spec.yo || spec.pres || uir);

  // Imperfect
  N.impf = six((p) => plain(stem, END.impf[cls][p]));
  S.impf = N.impf;
  R.impf = spec.impf || N.impf;

  // Preterite
  N.pret = six((p) => plain(stem, END.pret[cls][p]));
  S.pret = six((p) => join(stem, END.pret[cls][p]));
  if (spec.pret) R.pret = spec.pret;
  else if (spec.pretStem) {
    const st = spec.pretStem;
    R.pret = STRONG.map((e) => st + (e === "ieron" && /j$/.test(st) ? "eron" : e));
  } else R.pret = six((p) => join([2, 5].includes(p) ? weak : stem, END.pret[cls][p]));

  // Future and conditional
  const futBase = base.replace("í", "i");
  N.fut = FUT.map((e) => base + e); S.fut = FUT.map((e) => futBase + e);
  N.cond = COND.map((e) => base + e); S.cond = COND.map((e) => futBase + e);
  const fs = spec.futStem || futBase;
  R.fut = FUT.map((e) => fs + e);
  R.cond = COND.map((e) => fs + e);

  // Present subjunctive
  N.subj = six((p) => plain(stem, END.subj[cls][p]));
  S.subj = six((p) => join(stem, END.subj[cls][p]));
  if (spec.subj) R.subj = spec.subj;
  else if (spec.subjStem != null) R.subj = six((p) => plain(spec.subjStem, END.subj[cls][p]));
  else if (yoIrregular) { const ys = R.pres[0].replace(/o$/, ""); R.subj = six((p) => plain(ys, END.subj[cls][p])); }
  else R.subj = six((p) => join(BOOT.includes(p) ? boot : [3, 4].includes(p) ? weak : stem, END.subj[cls][p]));

  // Imperfect subjunctive (from the 3rd plural preterite)
  const sub3 = (arr) => { const b = arr[5].replace(/ron$/, ""); return [b + "ra", b + "ras", b + "ra", accentLastVowel(b) + "ramos", b + "rais", b + "ran"]; };
  N.subjimp = sub3(N.pret); S.subjimp = sub3(S.pret); R.subjimp = sub3(R.pret);

  // Participle and gerund
  const pEnd = cls === "ar" ? "ado" : "ido";
  const gEnd = cls === "ar" ? "ando" : "iendo";
  N.part = plain(stem, pEnd); S.part = join(stem, pEnd); R.part = spec.part || S.part;
  N.ger = plain(stem, gEnd); S.ger = join(stem, gEnd); R.ger = spec.ger || join(weak, gEnd);

  // Imperative (affirmative): [yo, tú, usted, nosotros, vosotros, ustedes]
  const vos = base.slice(0, -1) + "d";
  const impOf = (X, tu, nos) => [null, tu, X.subj[2], nos, vos, X.subj[5]];
  N.imp = impOf(N, N.pres[2], N.subj[3]);
  S.imp = impOf(S, S.pres[2], S.subj[3]);
  R.imp = spec.noImp ? [null, null, null, null, null, null] : impOf(R, spec.imp || R.pres[2], spec.impNos || R.subj[3]);

  // ---------- assemble, with reflexive pronouns ----------
  const out = {};
  const pr = (p) => (refl ? PRON[p] + " " : "");
  const simple = (k) => six((p) => (R[k][p] == null ? null : pr(p) + mark(N[k][p], R[k][p], S[k][p])));
  for (const k of ["pres", "impf", "pret", "fut", "cond", "subj", "subjimp"]) out[k] = simple(k);

  const partM = mark(N.part, R.part, S.part);
  const comp = (aux) => six((p) => pr(p) + aux[p] + " " + partM);
  out.perf = comp(HABER.pres);
  out.pluscu = comp(HABER.impf);
  out.futperf = comp(HABER.fut);
  out.condperf = comp(HABER.cond);
  out.subjperf = comp(HABER.subj);
  out.subjplus = comp(HABER.subjimp);
  out.ira = six((p) => pr(p) + IR_PRES[p] + " a " + base);

  // Affirmative imperative: pronouns go on the end.
  if (!refl) out.imp = six((p) => (R.imp[p] == null ? null : mark(N.imp[p], R.imp[p], S.imp[p])));
  else {
    const encl = (X, p) => {
      const f = X.imp[p];
      if (f == null) return null;
      if (p === 4) return X === R && spec.impVos ? spec.impVos : cls === "ir" ? f.slice(0, -2) + "íos" : f.slice(0, -1) + "os";
      if (p === 3) return enclitic(f, "nos").replace(/snos$/, "nos");
      return enclitic(f, PRON[p === 1 ? 1 : 2]);
    };
    out.imp = six((p) => {
      const r = encl(R, p);
      return r == null ? null : mark(encl(N, p), r, encl(S, p));
    });
  }
  // Negative imperative: no + subjunctive.
  out.impneg = six((p) => (p === 0 || spec.noImp ? null : "no " + pr(p) + mark(N.subj[p], R.subj[p], S.subj[p])));

  const gerR = refl ? enclitic(R.ger, "se") : R.ger;
  const gerN = refl ? enclitic(N.ger, "se") : N.ger;
  const gerS = refl ? enclitic(S.ger, "se") : S.ger;
  return {
    inf, refl,
    ger: mark(gerN, gerR, gerS),
    part: partM,
    t: out,
  };
}

module.exports = { conjugate, parseSpec, accentPenult, nuclei };
