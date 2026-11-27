// Writes the finished page into the deployed index.html, so the matrix, the brands,
// Leiðavísir and the sources are plain HTML that search engines, link previews and
// AI tools can read without running JavaScript. Also writes matrix.md (the same
// content as Markdown) and sitemap.xml.
//   node scripts/prerender.mjs _site
// Runs on the deployed copy only, after stamp-version.mjs and cache-bust.mjs, so the
// version and the cache-busted logo URLs are already in _site/data/matrix.json.
// app.js still runs on top and re-renders the same places (search, ⓘ, phone cards).
// Markup here mirrors app.js: change both together.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseGuide } from "../render-guide.js";

const dir = process.argv[2];
if (!dir) { console.error("usage: prerender.mjs <site dir>"); process.exit(1); }

// https://<owner>.github.io/<repo>/, from the repository the workflow runs in.
const [owner, repo] = (process.env.GITHUB_REPOSITORY || "ssppp4w/tv-app-matrix").split("/");
const BASE = process.env.SITE_URL || `https://${owner.toLowerCase()}.github.io/${repo}/`;

const data = JSON.parse(readFileSync(join(dir, "data", "matrix.json"), "utf8"));
let html = readFileSync(join(dir, "index.html"), "utf8");

const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const list = (xs) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} og ${xs.at(-1)}`);
const date = data.versionDate ? data.versionDate.split("-").reverse().join("/") : "";   // dd/mm/yyyy
const isYes = (v) => v === "Já";
const yesCount = (r) => r.values.filter(isYes).length;
const rowLabel = (r) => (r.detail ? `${r.name} (${r.detail})` : r.name);

// Brand names from the rows' brand text: "Gömul TCL, iFFalcon" → TCL, iFFalcon.
const FILLER = /^(gömul|gömlu|eldri|ný|nýrri|nýju|sjónvörp|sjónvarp|og|\d{4}\+?)$/i;
const brandNames = [];
for (const r of data.rows) for (const part of (r.detail || "").split(",")) {
  const name = part.trim().split(/\s+/).filter((w) => w && !FILLER.test(w)).join(" ");
  if (name && !brandNames.some((b) => b.toLowerCase() === name.toLowerCase())) brandNames.push(name);
}
const appNames = data.apps.map((a) => a.name);

// Browser tab and search-result title: the editor's Titill plus what the page answers.
const pageTitle = `${data.title}: hvaða öpp virka á hvaða sjónvarpi?`;
const description = `Virkar appið á sjónvarpinu þínu? Tafla sem sýnir hvort ${list(appNames)} virka á `
  + `${list(data.rows.map(rowLabel))}.` + (date ? ` Síðast uppfært ${date}.` : "");
const CAPTION = "Hvaða öpp virka á hvaða stýrikerfi sjónvarps. Línur eru stýrikerfi, dálkar eru öpp.";

// Replace a piece of the template that must occur exactly once.
function put(find, replacement) {
  const n = html.split(find).length - 1;
  if (n !== 1) { console.error(`prerender: expected "${find}" once in index.html, found ${n}`); process.exit(1); }
  html = html.replace(find, () => replacement);
}

// ---------- Pieces (same markup as app.js) ----------
const INFO_SVG = '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.75"></circle><path d="M8 7.2v4.3M8 4.6v.1"></path></svg>';
const tick = (yes) => `<span class="tick ${yes ? "yes" : "no"}" title="${yes ? "Já – virkar" : "Nei – virkar ekki"}">`
  + `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="${yes ? "M3.5 8.5l3 3 6-7" : "M4.5 4.5l7 7M11.5 4.5l-7 7"}"></path></svg>`
  + `<span class="sr-only">${yes ? "Já" : "Nei"}</span></span>`;
const logo = (a) => a.logo
  ? `<span class="logo"><img alt="" loading="lazy" decoding="async" src="${esc(a.logo)}"></span>`
  : `<span class="logo placeholder">${esc(a.name.replace(/[^\p{L}\p{N}]/gu, "").slice(0, 2))}</span>`;
let tip = 0;
function osLabel(r) {
  let h = `<div class="os"><span class="os-name">${esc(r.name)}</span>`;
  if (r.detail) {
    const id = `tip-${++tip}`;
    h += `<span class="info"><button class="info-btn" type="button" aria-label="Nánar um ${esc(r.name)}" aria-describedby="${id}" aria-expanded="false">${INFO_SVG}</button>`
      + `<span class="tip" id="${id}" role="tooltip">${esc(r.detail)}</span></span>`;
  }
  return h + "</div>";
}

const table = `<table id="matrix"><caption class="sr-only">${esc(CAPTION)}</caption>`
  + `<thead><tr><th class="corner" scope="col">${esc(data.cornerLabel)}</th>`
  + data.apps.map((a) => `<th class="app" scope="col">${logo(a)}<span class="app-name">${esc(a.name)}</span></th>`).join("")
  + `</tr></thead><tbody>`
  + data.rows.map((r) => `<tr><th class="rowhead" scope="row">${osLabel(r)}<span class="score">${yesCount(r)}/${r.values.length}</span>`
    + (r.detail ? `<span class="os-brands">${esc(r.detail)}</span>` : "") + `</th>`
    + r.values.map((v) => `<td>${tick(isYes(v))}</td>`).join("") + `</tr>`).join("")
  + `</tbody></table>`;

const inline = (parts) => parts.map((p) => (p.href
  ? `<a href="${esc(p.href)}" target="_blank" rel="noopener noreferrer">${esc(p.text)}</a>` : esc(p.text))).join("");
const guideBlocks = parseGuide(data.guide?.text);
const guideHtml = guideBlocks.map((b) => (b.type === "h" ? `<h3>${inline(b.parts)}</h3>`
  : b.type === "ul" ? `<ul>${b.items.map((i) => `<li>${inline(i)}</li>`).join("")}</ul>`
  : `<p>${b.lines.map(inline).join("<br>")}</p>`)).join("");

const items = data.sources?.items || [];
const sourcesHtml = items.map((s) => {
  const text = s.label || s.url;
  const body = s.url && !s.dead && /^https?:\/\//i.test(s.url)
    ? `<a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(text)}</a>` : esc(text);
  return `<li${s.dead ? ' class="dead" title="Hlekkur ekki lengur virkur"' : ""}>${body}${s.note ? " " + esc(s.note) : ""}</li>`;
}).join("");

// ---------- Head: title, description, canonical, Open Graph, Dataset ----------
const dataset = {
  "@context": "https://schema.org",
  "@type": "Dataset",
  name: data.title,
  description,
  url: BASE,
  inLanguage: "is",
  isAccessibleForFree: true,
  ...(data.versionDate && { dateModified: data.versionDate }),
  ...(data.version && { version: data.version }),
  keywords: [...appNames, ...data.rows.map((r) => r.name), ...brandNames],
  distribution: [
    { "@type": "DataDownload", encodingFormat: "application/json", contentUrl: BASE + "data/matrix.json" },
    { "@type": "DataDownload", encodingFormat: "text/markdown", contentUrl: BASE + "matrix.md" },
  ],
};
put(/<title>[^<]*<\/title>/.exec(html)?.[0] ?? "<title>", `<title>${esc(pageTitle)}</title>`);
put(/<meta name="description" content="[^"]*">/.exec(html)?.[0] ?? '<meta name="description"', `<meta name="description" content="${esc(description)}">
  <link rel="canonical" href="${esc(BASE)}">
  <link rel="alternate" type="application/json" href="data/matrix.json">
  <link rel="alternate" type="text/markdown" href="matrix.md">
  <meta property="og:type" content="website">
  <meta property="og:locale" content="is_IS">
  <meta property="og:site_name" content="${esc(data.title)}">
  <meta property="og:title" content="${esc(pageTitle)}">
  <meta property="og:description" content="${esc(description)}">
  <meta property="og:url" content="${esc(BASE)}">
  <script type="application/ld+json">${JSON.stringify(dataset).replace(/</g, "\\u003c")}</script>`);

// ---------- Body ----------
put('<h1 id="title">App Matrix</h1>', `<h1 id="title">${data.title.split(/(\/)/).map((p) => (p === "/" ? '<span class="accent">/</span>' : esc(p))).join("")}</h1>`);
const subtitle = [data.version && `útgáfa ${data.version}`, data.subtitle].filter(Boolean).join(" | ");
put('<p id="subtitle" class="muted"></p>', `<p id="subtitle" class="muted"${date ? ` title="Útgáfa ${esc(data.version)}, ${date}"` : ""}>${esc(subtitle)}</p>`);
put('<p id="status" class="muted">Hleð gögnum…</p>', '<p id="status" class="muted" hidden></p>');
put('<div id="table-wrap" class="table-wrap" hidden>', '<div id="table-wrap" class="table-wrap">');
put('<table id="matrix"></table>', table);
if (guideHtml) {
  put('<section id="guide" class="guide" hidden', '<section id="guide" class="guide"');
  put('<span id="guide-heading">Leiðavísir</span>', `<span id="guide-heading">${esc(data.guide.title || "Leiðavísir")}</span>`);
  put('<div id="guide-body" class="guide-body"></div>', `<div id="guide-body" class="guide-body">${guideHtml}</div>`);
}
if (items.length) {
  put('<section id="sources" class="sources" hidden', '<section id="sources" class="sources"');
  put('<span id="sources-meta" class="muted"></span>', `<span id="sources-meta" class="muted">(${items.length})</span>`);
  put('<ol id="sources-list"></ol>', `<ol id="sources-list">${sourcesHtml}</ol>`);
}
if (date) {
  put('<footer id="site-footer" class="site-footer" hidden>', '<footer id="site-footer" class="site-footer">');
  put('<span id="site-updated"></span>', `<span id="site-updated">Síðast uppfært ${date}${data.version ? ` · útgáfa ${esc(data.version)}` : ""}</span>`);
}
// The data itself, so app.js needs no second request and always matches this HTML.
put("</body>", `<script type="application/json" id="matrix-data">${JSON.stringify(data).replace(/</g, "\\u003c")}</script>\n</body>`);

// ---------- Self-check: everything must be readable without JavaScript ----------
const missing = [];
const need = (s) => { if (s && !html.includes(esc(s))) missing.push(s); };
appNames.forEach(need);
data.rows.forEach((r) => { need(r.name); need(r.detail); });
items.forEach((s) => { need(s.label || s.url); need(s.note); });
guideBlocks.forEach((b) => { if (b.type === "h") need(b.parts.map((p) => p.text).join("")); });
const cells = (html.match(/<span class="sr-only">(Já|Nei)<\/span>/g) || []).length;
if (cells !== data.rows.length * data.apps.length) missing.push(`${data.rows.length * data.apps.length} Já/Nei cells (found ${cells})`);
if (missing.length) { console.error("prerender: missing from index.html: " + missing.join(" | ")); process.exit(1); }
writeFileSync(join(dir, "index.html"), html);

// ---------- matrix.md: the same content as plain text ----------
const cell = (s) => String(s ?? "").replace(/\|/g, "\\|").replace(/\n/g, " ");
const guideMd = guideBlocks.map((b) => {
  const t = (parts) => parts.map((p) => p.text).join("");
  return b.type === "h" ? `### ${t(b.parts)}` : b.type === "ul" ? b.items.map((i) => `- ${t(i)}`).join("\n") : b.lines.map(t).join("\n");
}).join("\n\n");
const md = [
  `# ${data.title}`,
  "",
  [data.subtitle, [data.version && `Útgáfa ${data.version}`, date && `síðast uppfært ${date}`].filter(Boolean).join(", ")]
    .filter(Boolean).join(". ") + ".",
  "",
  description,
  "",
  `Vefsíða: ${BASE}  `,
  `Gögn (JSON): ${BASE}data/matrix.json`,
  "",
  "## Tafla",
  "",
  "Línur eru stýrikerfi sjónvarps, dálkar eru öpp. Já = appið er til fyrir stýrikerfið, Nei = það er ekki til.",
  "",
  `| Stýrikerfi | Framleiðendur | ${appNames.map(cell).join(" | ")} | Virka |`,
  `|${" --- |".repeat(appNames.length + 3)}`,
  ...data.rows.map((r) => `| ${cell(r.name)} | ${cell(r.detail)} | ${r.values.map(cell).join(" | ")} | ${yesCount(r)}/${r.values.length} |`),
  "",
  ...(guideMd ? [`## ${data.guide.title || "Leiðavísir"}`, "", guideMd, ""] : []),
  ...(items.length ? ["## Heimildir", "", "Úreltar heimildir eru yfirstrikaðar.", "",
    ...items.map((s) => {
      const t = s.url && s.label && s.label !== s.url ? `[${s.label}](${s.url})` : (s.url || s.label);
      return `- ${s.dead ? `~~${t}~~ (úrelt)` : t}${s.note ? " " + s.note : ""}`;
    }), ""] : []),
].join("\n");
writeFileSync(join(dir, "matrix.md"), md);

// ---------- sitemap.xml ----------
writeFileSync(join(dir, "sitemap.xml"), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>${esc(BASE)}</loc>${data.versionDate ? `<lastmod>${data.versionDate}</lastmod>` : ""}</url>
</urlset>
`);

console.log(`prerender: ${data.rows.length} OS × ${data.apps.length} apps, ${items.length} sources → index.html, matrix.md, sitemap.xml (${BASE})`);
