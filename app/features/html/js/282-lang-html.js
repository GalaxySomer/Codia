"use strict";

/* ================= HTML (Feature „html“, braucht „css“ und „js“) =================
   Farben, Vorschläge (! + Tab für ein Grundgerüst) und F5 = Vorschau rechts daneben. Die Vorschau aktualisiert sich beim Tippen,
   auch wenn eingebundene CSS- oder JS-Dateien aus dem Ordner geändert werden (offene Tabs auch ungespeichert).
   console.log und Fehler der Seite kommen in die Ausgabe. */
const HTML_SKELETON = '<!DOCTYPE html>\n<html lang="de">\n<head>\n\t<meta charset="utf-8">\n\t<meta name="viewport" content="width=device-width, initial-scale=1">\n\t<title>${Titel}</title>\n\t<link rel="stylesheet" href="${style.css}">\n</head>\n<body>\n\t<h1>${Hallo!}</h1>\n\t${}\n\t<script src="script.js"><\/script>\n</body>\n</html>\n';
const WebPrev = {
  tab: null, token: null, deps: new Set(), pane: $("webPrev"), frame: $("wpFrame"),
  get open() { return !this.pane.hidden; },
  show(tab) {
    if (!$("pdfPane").hidden) $("ppClose").click();   // nur eine Spalte daneben
    this.tab = tab;
    this.pane.hidden = false;
    document.body.classList.add("prev-open");
    $("wpName").textContent = tab.name;
    this.refresh.flush();
  },
  close() { this.pane.hidden = true; document.body.classList.remove("prev-open"); this.frame.srcdoc = ""; this.tab = null; if (this.token) WebConsole.forget(this.token); },
  // ist diese Datei in der Vorschau eingebunden?
  uses(tab) { return this.open && (tab === this.tab || (tab.kind === "file" && this.deps.has(tab.parts.join("/")))); },
  edited(tab) { if (this.open && this.uses(tab) && $("wpLive").checked) this.refresh(); },
  // Pfad relativ zur HTML-Datei → Teile im Ordner (null bei http:, // oder außerhalb)
  resolve(href) {
    if (!href || /^([a-z]+:|\/\/|#|data:)/i.test(href) || !this.tab || this.tab.kind !== "file") return null;
    const parts = href.split(/[?#]/)[0].startsWith("/") ? [] : this.tab.parts.slice(0, -1);
    for (const x of href.split(/[?#]/)[0].split("/")) { if (!x || x === ".") continue; if (x === "..") { if (!parts.length) return null; parts.pop(); } else parts.push(decodeURIComponent(x)); }
    return parts;
  },
  async read(parts) {
    const open = Tabs.byPath(parts);
    if (open) return Tabs.text(open);
    try { return (await Files.read(parts)).text; } catch (e) { return null; }
  },
  async build() {
    const tab = this.tab;
    let html = Tabs.text(tab);
    this.deps = new Set();
    // eingebundene CSS- und JS-Dateien aus dem Ordner direkt einsetzen (die Vorschau ist eine Seite ohne Ordner)
    const jobs = [];
    html.replace(/<link\b[^>]*>/gi, tag => { const href = /href\s*=\s*["']([^"']+)["']/i.exec(tag); if (/stylesheet/i.test(tag) && href) jobs.push({ tag, kind: "css", parts: this.resolve(href[1]) }); return tag; });
    html.replace(/<script\b[^>]*\bsrc\s*=\s*["']([^"']+)["'][^>]*>\s*<\/script>/gi, (tag, src) => { jobs.push({ tag, kind: "js", parts: this.resolve(src) }); return tag; });
    for (const j of jobs) {
      if (!j.parts) continue;
      this.deps.add(j.parts.join("/"));
      const t = await this.read(j.parts);
      if (t == null) { WebConsole && Out.write("Vorschau: " + j.parts.join("/") + " nicht gefunden\n", "info"); continue; }
      const rep = j.kind === "css" ? "<style>\n" + t + "\n</style>" : "<script>\n" + t.replace(/<\/script/gi, "<\\/script") + "\n<\/script>";
      html = html.replace(j.tag, () => rep);
    }
    if (this.token) WebConsole.forget(this.token);
    this.token = WebConsole.register(tab, null);
    const hook = WebConsole.hook(this.token);
    // Hook möglichst früh einsetzen: direkt nach <head>, sonst ganz vorn
    html = /<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, m => m + hook) : hook + html;
    return html;
  },
  refresh: debounce(async () => {
    const W = WebPrev;
    if (!W.open || !W.tab) return;
    const html = await W.build();
    if (!W.open) return;
    W.frame.srcdoc = html;
  }, 350)
};
$("wpClose").onclick = () => WebPrev.close();
$("wpReload").onclick = () => WebPrev.refresh.flush();
$("wpLive").checked = prefs.get("wp-live", true);
$("wpLive").onchange = () => { prefs.set("wp-live", $("wpLive").checked); if ($("wpLive").checked) WebPrev.refresh(); };
// Breite mit der Maus ändern (wie die PDF daneben)
WebPrev.pane.addEventListener("mousedown", e => {
  const r = WebPrev.pane.getBoundingClientRect();
  if (e.clientX > r.left + 4) return;
  e.preventDefault(); document.body.classList.add("pp-drag");
  const move = ev => document.body.style.setProperty("--pdf-w", Math.max(280, Math.min(innerWidth - 420, innerWidth - ev.clientX)) + "px");
  const up = () => { removeEventListener("mousemove", move); removeEventListener("mouseup", up); document.body.classList.remove("pp-drag"); };
  addEventListener("mousemove", move); addEventListener("mouseup", up);
});

Langs.add({
  id: "html", name: "HTML", exts: ["html", "htm"], icon: "🌐", indent: 2,
  placeholder: "<!-- HTML – ! und Tab für ein Grundgerüst, F5 zeigt die Vorschau -->",
  support() {
    const L = window.CMLang["@codemirror/lang-html"], C = window.CM;
    const snips = [C.snippetCompletion(HTML_SKELETON, { label: "!", detail: "Grundgerüst einer Seite", type: "keyword" })];
    return [L.html(), L.htmlLanguage.data.of({ autocomplete: C.completeFromList(snips) })];
  },
  format: t => typeof WebFmt !== "undefined" ? WebFmt.html(t) : null,
  run(tab) { if (WebPrev.open && WebPrev.tab === tab) WebPrev.refresh.flush(); else WebPrev.show(tab); },
  edited: tab => WebPrev.edited(tab)
});
