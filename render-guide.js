// Turns the Leiðavísir text into page content. Shared by the public page, the
// editor's preview and the deploy's pre-rendering (scripts/prerender.mjs), so all
// three always agree.
//
//   blank line          → new paragraph
//   line starting "## " → subheading
//   line starting "- "  → bullet point (consecutive lines form one list)
//   http(s)://…         → link
//
// parseGuide() is plain data and runs anywhere. renderGuide() builds DOM nodes only
// (never innerHTML), so nothing typed here can inject markup.

const URL_RE = /\bhttps?:\/\/[^\s<>"]+[^\s<>".,;:!?)\]]/g;

// "see https://x.is." → [{ text: "see " }, { text: "https://x.is", href: "https://x.is" }, { text: "." }]
function parts(text) {
  const out = [];
  let last = 0;
  for (const m of text.matchAll(URL_RE)) {
    if (m.index > last) out.push({ text: text.slice(last, m.index) });
    out.push({ text: m[0], href: m[0] });
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push({ text: text.slice(last) });
  return out;
}

// → [{ type: "h", parts }, { type: "p", lines: [parts, …] }, { type: "ul", items: [parts, …] }]
export function parseGuide(text) {
  const out = [];
  const blocks = (text || "").replace(/\r\n?/g, "\n").trim().split(/\n\s*\n/);
  for (const block of blocks) {
    let list = null, para = null;
    for (const raw of block.split("\n")) {
      const line = raw.trim();
      const heading = line.match(/^##\s+(.*)$/);
      const bullet = line.match(/^[-*•]\s+(.*)$/);
      if (heading) {
        list = para = null;
        out.push({ type: "h", parts: parts(heading[1]) });
      } else if (bullet) {
        para = null;
        if (!list) { list = { type: "ul", items: [] }; out.push(list); }
        list.items.push(parts(bullet[1]));
      } else if (line) {
        list = null;
        if (!para) { para = { type: "p", lines: [] }; out.push(para); }
        para.lines.push(parts(line));
      }
    }
  }
  return out;
}

function inline(parent, list) {
  for (const p of list) {
    if (!p.href) { parent.append(p.text); continue; }
    const a = document.createElement("a");
    a.href = p.href; a.textContent = p.text;
    a.target = "_blank"; a.rel = "noopener noreferrer";
    parent.append(a);
  }
}

export function renderGuide(target, text) {
  target.replaceChildren();
  for (const b of parseGuide(text)) {
    if (b.type === "h") {
      const h = document.createElement("h3");
      inline(h, b.parts);
      target.append(h);
    } else if (b.type === "ul") {
      const ul = document.createElement("ul");
      for (const item of b.items) {
        const li = document.createElement("li");
        inline(li, item);
        ul.append(li);
      }
      target.append(ul);
    } else {
      const p = document.createElement("p");
      b.lines.forEach((line, i) => {
        if (i) p.append(document.createElement("br"));
        inline(p, line);
      });
      target.append(p);
    }
  }
  return target.childNodes.length > 0;
}
