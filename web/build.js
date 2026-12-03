// Builds a language's vocabulary page from its Markdown pages.
// Usage: node web/build.js <language>   e.g. node web/build.js spanish
// Reads languages/<language>/config.json and languages/<language>/pages/*.md,
// writes the page to the "output" path of the config (e.g. docs/index.html).
const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const LANG = process.argv[2];
if (!LANG) { console.error("Usage: node web/build.js <language>   (a folder in languages/)"); process.exit(1); }
const LANG_DIR = path.join(ROOT, "languages", LANG);
const CFG = JSON.parse(fs.readFileSync(path.join(LANG_DIR, "config.json"), "utf8"));
// PAGES can point somewhere else, e.g. your own notes: PAGES=~/notes node web/build.js spanish
const CONCEPTS = process.env.PAGES || path.join(LANG_DIR, "pages");
const PREFIX = CFG.prefix || "";
// Conjugation tables are optional: only languages with a conjugate.js get them.
const CONJ_FILE = path.join(LANG_DIR, "conjugate.js");
const conjugate = fs.existsSync(CONJ_FILE) ? require(CONJ_FILE).conjugate : null;
const reEsc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Category order, line number, colour and name come from the config.
const LINES = CFG.lines;

const esc = (s) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function inline(s) {
  s = s.replace(/\*\(unsourced\)\*/g, "").trim();
  s = s.replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, "$2");
  s = s.replace(new RegExp("\\[\\[(?:[^\\]/]+\\/)?" + reEsc(PREFIX) + "([^\\]]+)\\]\\]", "g"), (_, n) => n.replace(/-/g, " "));
  s = s.replace(/\[\[(?:[^\]/]+\/)?([^\]]+)\]\]/g, (_, n) => n.replace(/-/g, " "));
  s = esc(s);
  s = s.replace(/\*([^*]+)\*/g, "<em>$1</em>");
  return s;
}

function parsePage(file) {
  const raw = fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n");
  const body = raw.replace(/^---\n[\s\S]*?\n---\n/, "");
  const lines = body.split("\n");
  const intro = (lines.find((l) => l.trim() && !l.startsWith("#") && !l.startsWith("|")) || "")
    .split(". ")[0]
    .replace(/\.$/, "");
  const groups = [];
  let cur = null;
  for (const line of lines) {
    if (line.startsWith("## ")) { cur = null; continue; }
    if (line.startsWith("### ")) { cur = { name: line.slice(4).trim(), words: [] }; groups.push(cur); continue; }
    if (!line.startsWith("|")) continue;
    const cells = line.split("|").slice(1, -1).map((c) => c.trim());
    if (cells.length < 4 || cells[0] === "Spanish" || /^-+$/.test(cells[0])) continue;
    if (!cur) { cur = { name: "", words: [] }; groups.push(cur); }
    let note = cells[3];
    const m = note.match(/🆕\s*(\d{4}-\d{2}-\d{2})/);
    const added = m ? m[1] : null;
    note = note.replace(/🆕\s*\d{4}-\d{2}-\d{2};?\s*/, "");
    const ff = note.includes("⚠️");
    note = note.replace(/⚠️\s*/g, "");
    const w = {
      es: cells[0], en: cells[1], it: cells[2],
      note: inline(note.replace(/^;\s*/, "")),
      added, ff, latam: /LatAm/.test(note),
    };
    if (cells.length >= 5) w.forms = cells[4]; // verbs page: conjugation spec
    cur.words.push(w);
  }
  return { intro: inline(intro), groups: groups.filter((g) => g.words.length) };
}

const data = LINES.map((line, i) => {
  const file = path.join(CONCEPTS, `${PREFIX}vocab-${line.slug}.md`);
  if (!fs.existsSync(file)) return null;
  return { ...line, n: i + 1, ...parsePage(file) };
}).filter(Boolean);

// A row counts as a verb when one of its "/"-separated English glosses starts with "to ".
const head = (es) => es.toLowerCase().replace(/^(el|la|los|las)\s+/, "").split(/[\s/(]/)[0];
const isVerbRow = (w) => w.en.split(/\s*\/\s*|;\s*/).some((p) => /^to\s/i.test(p));

// Conjugations: every row of the verbs page with a Forms column gets full tables, plus its example
// sentences from the verb examples page. Verb rows in other lines whose headword is one of these
// verbs open the same tables. Skipped for languages without a conjugate.js.
const conj = {};
if (conjugate) {
  const verbsLine = data.find((c) => c.slug === CFG.verbLine);
  const specs = {};
  for (const g of verbsLine ? verbsLine.groups : []) for (const w of g.words) if (w.forms != null) specs[w.es] = w.forms;
  const exFile = path.join(CONCEPTS, `${PREFIX}${CFG.verbExamples}.md`);
  const ex = {};
  if (fs.existsSync(exFile)) {
    for (const line of fs.readFileSync(exFile, "utf8").replace(/\r\n/g, "\n").split("\n")) {
      if (!line.startsWith("|")) continue;
      const cells = line.split("|").slice(1, -1).map((c) => c.trim());
      if (cells.length !== 9 || cells[0] === "Verb" || /^-+$/.test(cells[0])) continue;
      ex[cells[0]] = cells.slice(1).map((c) => (c === "—" || !c ? null : inline(c)));
    }
  }
  const KEEP = ["pres", "impf", "pret", "fut", "cond", "subj", "subjimp", "imp"];
  for (const inf of Object.keys(specs)) {
    const r = conjugate(inf, specs[inf], specs);
    const t = {};
    for (const k of KEEP) t[k] = r.t[k];
    conj[inf] = { r: r.refl ? 1 : 0, g: r.ger, p: r.part, t, ex: ex[inf] || null };
    if (!ex[inf]) console.warn(`No examples for ${inf}`);
  }
  for (const k of Object.keys(ex)) if (!conj[k]) console.warn(`Examples for unknown verb ${k}`);
  for (const c of data) for (const g of c.groups) for (const w of g.words) {
    if (w.forms != null) w.v = w.es;
    else if (isVerbRow(w) && conj[head(w.es)]) w.v = head(w.es);
    delete w.forms;
  }
}

// Verbs that live in a situation page also appear in the Verbos line (the wiki keeps one row).
const verbs = data.find((c) => c.slug === CFG.verbLine);
if (verbs) {
  const known = new Set(verbs.groups.flatMap((g) => g.words.map((w) => head(w.es))));
  for (const c of data) {
    if (c === verbs) continue;
    const found = [];
    for (const g of c.groups) for (const w of g.words) {
      if (!isVerbRow(w)) continue;
      const parts = w.es.split(/\s*\/\s*/).map(head);
      const h = parts.find((p) => /(ar|er|ir|ír)(se)?$/.test(p)) || parts[0];
      if (known.has(h)) continue;
      known.add(h);
      found.push({ ...w, from: c.n });
    }
    if (found.length) verbs.groups.push({ name: (CFG.copiedVerbsGroup || "Line {n} · {name}").replace("{n}", c.n).replace("{name}", c.name), words: found, copy: true });
  }
}

// The original page also had a line of ready-made interview texts; they were personal answers,
// so they are not part of this repository.
const texts = null;

// Grammar: one collapsible card per grammar page listed in the config.
// The first paragraph is the card's subtitle; "## My mistakes" becomes a collapsible list; "## Related"
// and source citations are dropped. Links to other grammar pages jump to their card.
const GRAMMAR = (CFG.grammar && CFG.grammar.parts) || [];
function gInline(s) {
  s = s.replace(/\*\(unsourced\)\*/g, "");
  s = s.replace(/\[\[(?:sources|raw)\/[^\]]*\]\]/g, "");
  s = esc(s);
  s = s.replace(new RegExp("\\[\\[(?:concepts\\/)?" + reEsc(PREFIX) + "([^\\]|]+)(?:\\|([^\\]]+))?\\]\\]", "g"), (_, slug, alias) => {
    const hit = GRAMMAR.flatMap((p) => p.items).find((it) => it[0] === slug);
    return hit ? `<a class="gl" href="#g-${slug}" data-g="${slug}">${alias || hit[1]}</a>` : `<i>${alias || slug.replace(/-/g, " ")}</i>`;
  });
  s = s.replace(/\[\[(?:[^\]|/]+\/)?([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_, n, a) => a || n.replace(/-/g, " "));
  s = s.replace(/`([^`]+)`/g, "<code>$1</code>");
  s = s.replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>");
  s = s.replace(/\*([^*]+)\*/g, "<em>$1</em>");
  s = s.replace(/\s+([.,;:)])/g, "$1").replace(/\(\s*\)/g, "").replace(/\s{2,}/g, " ").trim();
  return s;
}
function mdToHtml(lines) {
  let html = "", list = [], table = null;
  const closeList = (to = 0) => { while (list.length > to) { html += "</li></ul>"; list.pop(); } };
  const flushTable = () => {
    if (!table) return;
    const [head, ...rows] = table;
    html += '<div class="gt-wrap"><table class="gt"><thead><tr>' + head.map((c) => `<th>${gInline(c)}</th>`).join("") + "</tr></thead><tbody>" +
      rows.map((r) => "<tr>" + r.map((c) => `<td>${gInline(c)}</td>`).join("") + "</tr>").join("") + "</tbody></table></div>";
    table = null;
  };
  for (const line of lines) {
    if (line.startsWith("|")) {
      closeList();
      const cells = line.split("|").slice(1, -1).map((c) => c.trim());
      if (cells.every((c) => /^:?-+:?$/.test(c))) continue;
      (table ||= []).push(cells);
      continue;
    }
    flushTable();
    const m = line.match(/^(\s*)- (.*)$/);
    if (m) {
      const depth = Math.floor(m[1].length / 2) + 1;
      if (depth > list.length) { while (list.length < depth) { html += "<ul><li>"; list.push(1); } }
      else { closeList(depth); html += "</li><li>"; }
      html += gInline(m[2]);
      continue;
    }
    closeList();
    if (!line.trim()) continue;
    if (line.startsWith("### ")) html += `<h6>${gInline(line.slice(4))}</h6>`;
    else if (line.startsWith("> ")) html += `<p class="gq">${gInline(line.replace(/^>\s*(\[![^\]]+\]\s*)?/, ""))}</p>`;
    else if (/^\[\[sources\//.test(line.trim())) continue;
    else html += `<p>${gInline(line)}</p>`;
  }
  closeList(); flushTable();
  return html;
}
function parseGrammar() {
  const parts = [];
  for (const p of GRAMMAR) {
    const items = [];
    for (const [slug, title, sub] of p.items) {
      const file = path.join(CONCEPTS, `${PREFIX}${slug}.md`);
      if (!fs.existsSync(file)) { console.warn(`No grammar page ${slug}`); continue; }
      const body = fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n").replace(/^---\n[\s\S]*?\n---\n/, "").split("\n");
      const sections = [];
      let cur = { name: "", lines: [] };
      sections.push(cur);
      for (const line of body) {
        if (line.startsWith("## ")) { cur = { name: line.slice(3).trim(), lines: [] }; sections.push(cur); continue; }
        cur.lines.push(line);
      }
      const introLine = sections[0].lines.find((l) => l.trim()) || "";
      const rest = sections[0].lines.filter((l) => l !== introLine);
      const blocks = [];
      if (rest.some((l) => l.trim())) blocks.push({ name: "", html: mdToHtml(rest) });
      let mistakes = null;
      for (const s of sections.slice(1)) {
        if (s.name === "Related") continue;
        if (s.name === "My mistakes") { mistakes = mdToHtml(s.lines); continue; }
        blocks.push({ name: s.name === "Key points" ? "" : gInline(s.name), html: mdToHtml(s.lines) });
      }
      items.push({ slug, title, sub: sub || gInline(introLine), blocks, mistakes });
    }
    if (items.length) parts.push({ name: p.part, items });
  }
  if (!parts.length) return null;
  const G = CFG.grammar;
  return {
    slug: "grammar", name: G.name || "Grammar", color: G.color || "#7A6E00", ink: G.ink || "#ffffff", n: data.length + (texts ? 2 : 1),
    intro: G.intro || "",
    parts,
  };
}
const grammar = parseGrammar();

const total = data.reduce((a, c) => a + c.groups.reduce((b, g) => b + (g.copy ? 0 : g.words.length), 0), 0);
const payload = { built: new Date().toISOString().slice(0, 10), speech: CFG.speech || "en-GB", total, lines: data, conj, texts, grammar };
const json = JSON.stringify(payload).replace(/</g, "\\u003c");

const escAttr = (s) => String(s || "").replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
const tpl = fs.readFileSync(path.join(__dirname, "template.html"), "utf8");
const html = tpl
  .split("__LANG__").join(escAttr(CFG.htmlLang || "en"))
  .split("__TITLE__").join(escAttr(CFG.title))
  .split("__DESCRIPTION__").join(escAttr(CFG.description))
  .split("__FOOTER__").join(CFG.footer || "")
  .replace("/*__DATA__*/null", () => json);
const out = path.join(ROOT, CFG.output || `docs/${LANG}.html`);
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, html);
console.log(`Built ${path.relative(ROOT, out)}: ${total} entries in ${data.length} categories, ${Object.keys(conj).length} conjugated verbs, ${grammar ? grammar.parts.reduce((a, p) => a + p.items.length, 0) : 0} grammar pages.`);
