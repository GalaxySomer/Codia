"use strict";

/* ================= Daneben: PDF oder Mitschrift neben dem Code =================
   Ist in Skriva beim Öffnen eines Python-Blocks eine PDF oder Mitschrift daneben offen, kommt sie mit und steht hier an
   derselben Stelle. Blättert man in Skriva weiter oder wählt dort etwas anderes, folgt die Ansicht (abschaltbar mit ⇅).
   Mit ◫/⇄ (oder Rechtsklick im Explorer) wählt man hier selbst eine PDF oder Mitschrift. Ersetzt die eigene Wahl die
   Datei aus Skriva, springt die Ansicht beim Wechsel zurück zu Skriva wieder auf deren Datei (oder sofort mit ↩).
   Mitschriften zeigt Skriva selbst in einer Nur-Lese-Ansicht (app://mitschriften/index.html?viewer, nur im HUB). */
const PdfPane = (() => {
  const PDFJS = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/";
  const VIEWER = "app://mitschriften/index.html?viewer";
  const pane = $("pdfPane"), box = $("ppPages"), frame = $("ppNote");
  let D = null, closedKey = null, follow = prefs.get("pdf-follow", true), zoom = 0, io = null, tok = 0, libP = null;
  let own = null;          // selbst gewählt: { key, kind: "pdf"|"note", name, parts, bytes, frac }
  let N = null, ready = false;
  // HUB bis 2.7.0 hält Codia für „nicht bereit“, sobald ein iframe lädt: danach wieder bereit melden (sonst kommen Aufträge und Nachrichten nicht an)
  frame.addEventListener("load", () => { if (Hub && typeof Hub.ready === "function") Hub.ready(); });
  function libs() {
    if (window.pdfjsLib) return Promise.resolve();
    if (!libP) libP = new Promise((res, rej) => {
      const s = document.createElement("script"); s.src = PDFJS + "pdf.min.js";
      s.onload = () => { pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS + "pdf.worker.min.js"; res(); };
      s.onerror = () => { libP = null; rej(new Error("Der PDF-Betrachter braucht beim ersten Mal Internet.")); };
      document.head.appendChild(s);
    });
    return libP;
  }
  const isNote = p => p && p.kind === "note";
  // Datei aus Skriva zum aktuellen Tab
  const linked = () => { const t = Tabs.cur, p = t && t.link && t.link.pdf; return p && (p.bytes || (isNote(p) && p.text != null)) ? p : null; };
  function source() { if (own) return own; const p = linked(); return p && p.key !== closedKey ? p : null; }
  const canNote = () => !!(Hub && location.protocol === "app:" && (typeof Hub.installed !== "function" || Hub.installed("skriva")));
  /* Librario daneben (HUB ab 2.10.0): solange der Browser rechts offen ist, macht diese Spalte Platz und kommt danach wieder */
  let webOpen = false, hidByWeb = false;
  const webInfo = () => { try { return window.hubSide && typeof window.hubSide.info === "function" ? window.hubSide.info() : { can: false }; } catch (e) { return { can: false }; } };
  addEventListener("hub-side", e => {
    webOpen = e.detail === "open";
    if (webOpen) { hidByWeb = !pane.hidden; if (hidByWeb) { pane.hidden = true; document.body.classList.remove("pdf-open"); dispatchEvent(new Event("resize")); } }
    else if (hidByWeb) { hidByWeb = false; sync(); }
  });
  function setOpen(on) {
    if (on && webOpen) { hidByWeb = true; on = false; }
    if (on === !pane.hidden) return;
    pane.hidden = !on;
    document.body.classList.toggle("pdf-open", on);
    dispatchEvent(new Event("resize"));
  }
  async function sync() {
    const p = source();
    if (!p) { setOpen(false); return; }
    setOpen(true);
    const note = isNote(p);
    $("ppName").textContent = p.name || (note ? "Mitschrift" : "PDF");
    $("ppName").title = (own ? "Hier gewählt: " : "Aus Skriva: ") + (p.name || "");
    $("ppIc").textContent = note ? "📒" : "📕";
    pane.classList.toggle("note-mode", note);
    frame.hidden = !note;
    $("ppFollow").hidden = !!own;
    $("ppFollow").classList.toggle("on", follow);
    $("ppBack").hidden = !(own && linked());
    if (note) return showNote(p);
    if (!D || D.key !== p.key || D.bytes !== p.bytes) await load(p);
    else if (follow && !own) go(p.page, p.frac);
  }
  /* --- Mitschrift: Skrivas Nur-Lese-Ansicht im iframe --- */
  function showNote(p) {
    if (!canNote()) { frame.hidden = true; pane.classList.remove("note-mode"); box.innerHTML = '<div class="pp-empty">Mitschriften lassen sich hier nur anzeigen, wenn Skriva im HUB installiert ist.</div>'; return; }
    const fresh = !N || N.key !== p.key || N.text !== p.text || N.bytes !== p.bytes;
    N = { key: p.key, text: p.text, bytes: p.bytes };
    if (!frame.getAttribute("src")) { ready = false; frame.src = VIEWER; return; }   // Inhalt kommt, sobald die Ansicht bereit ist
    if (fresh) send(p);
    else if (follow && !own && frame.contentWindow) frame.contentWindow.postMessage({ type: "skriva-view-goto", frac: p.frac || 0 }, "*");
  }
  function send(p) {
    if (!ready || !frame.contentWindow) return;
    const m = { type: "skriva-view", name: p.name, frac: p.frac || 0 };
    if (p.text != null) m.text = p.text; else m.bytes = p.bytes;
    frame.contentWindow.postMessage(m, "*");
  }
  addEventListener("message", e => {
    if (!frame.contentWindow || e.source !== frame.contentWindow || !e.data) return;
    if (e.data.type === "skriva-view-ready") { ready = true; const p = source(); if (isNote(p)) { N = { key: p.key, text: p.text, bytes: p.bytes }; send(p); } }
    else if (e.data.type === "skriva-view-scroll" && own && isNote(own)) own.frac = +e.data.frac || 0;
  });
  /* --- PDF --- */
  async function load(p) {
    const t = ++tok;
    box.innerHTML = '<div class="pp-empty">PDF wird geöffnet …</div>';
    try {
      await libs();
      const doc = await pdfjsLib.getDocument({ data: p.bytes.slice(), isEvalSupported: false }).promise;
      if (t !== tok) { doc.destroy(); return; }
      if (D && D.doc) D.doc.destroy();
      const pages = [];
      for (let i = 1; i <= doc.numPages; i++) { const pg = await doc.getPage(i); const vp = pg.getViewport({ scale: 1 }); pages.push({ pg, w: vp.width, h: vp.height }); }
      if (t !== tok) return;
      D = { key: p.key, bytes: p.bytes, doc, pages };
      build();
      requestAnimationFrame(() => go(p.page, p.frac));
    } catch (e) {
      D = null;
      box.innerHTML = '<div class="pp-empty err"></div>';
      box.firstChild.textContent = "Die PDF konnte nicht geöffnet werden: " + e.message;
    }
  }
  const fit = () => D ? Math.max(.3, (box.clientWidth - 32) / Math.max(...D.pages.map(p => p.w))) : 1;
  const scale = () => (zoom || 1) * fit();
  function build() {
    box.innerHTML = "";
    if (io) io.disconnect();
    io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) draw(e.target._p); }), { root: box, rootMargin: "600px 0px" });
    D.pages.forEach(p => { p.el = document.createElement("div"); p.el.className = "pp-page"; p.el._p = p; p.done = 0; box.appendChild(p.el); io.observe(p.el); });
    size();
  }
  function size() { if (!D) return; const z = scale(); D.pages.forEach(p => { p.el.style.width = p.w * z + "px"; p.el.style.height = p.h * z + "px"; }); }
  async function draw(p) {
    const z = scale();
    if (p.done === z || p.busy) return;
    p.busy = true;
    try {
      const dpr = window.devicePixelRatio || 1, vp = p.pg.getViewport({ scale: z * dpr }), cv = document.createElement("canvas");
      cv.width = Math.floor(vp.width); cv.height = Math.floor(vp.height);
      await p.pg.render({ canvasContext: cv.getContext("2d"), viewport: vp }).promise;
      if (z === scale()) { p.el.replaceChildren(cv); p.done = z; }
    } catch (e) {} finally { p.busy = false; }
  }
  // Seite n, Anteil frac innerhalb der Seite oben ins Fenster
  function go(n, frac) {
    if (!D) return;
    const p = D.pages[Math.max(0, Math.min(D.pages.length - 1, (n || 1) - 1))];
    box.scrollTop = p.el.offsetTop - box.offsetTop + (frac || 0) * p.el.offsetHeight;
    pageInfo();
  }
  function pageInfo() {
    if (!D) return;
    const top = box.scrollTop + box.offsetTop + 2;
    let k = D.pages.findIndex(p => p.el.offsetTop + p.el.offsetHeight > top);
    if (k < 0) k = D.pages.length - 1;
    $("ppPage").textContent = "Seite " + (k + 1) + " / " + D.pages.length;
  }
  function rezoom(z) {
    if (!D) return;
    const top = box.scrollTop / Math.max(1, box.scrollHeight);
    zoom = Math.max(.4, Math.min(3, z));
    size(); D.pages.forEach(p => { p.done = 0; });
    box.scrollTop = top * box.scrollHeight;
    D.pages.forEach(p => { const r = p.el.getBoundingClientRect(), b = box.getBoundingClientRect(); if (r.bottom > b.top - 600 && r.top < b.bottom + 600) draw(p); });
  }

  /* --- selbst wählen --- */
  const kindOf = name => /\.pdf$/i.test(name) ? "pdf" : /\.mitschrift$/i.test(name) ? "note" : null;
  async function openOwn(parts) {
    const name = parts[parts.length - 1], kind = kindOf(name);
    if (!kind) { toast("Daneben gehen PDFs und Mitschriften."); return; }
    if (kind === "note" && !canNote()) { toast("Mitschriften daneben gehen nur, wenn Skriva im HUB installiert ist.", 4000); return; }
    let r;
    try { r = await HubFs.read(parts); } catch (e) { toast(e.message, 4000); return; }
    own = { key: "own:" + parts.join("/"), kind, name: kind === "note" ? name.replace(/\.[^.]+$/, "") : name, parts, bytes: new Uint8Array(r.data), page: 1, frac: 0 };
    await sync();
  }
  // PDFs und Mitschriften im Ordner suchen (nicht zu tief, nicht in Umgebungen)
  async function findFiles() {
    const out = [], SKIP = new Set(["__pycache__", "node_modules", "venv", ".venv", "env", "site-packages", ".git"]);
    let seen = 0;
    async function walk(parts, depth) {
      let list = [];
      try { list = await HubFs.list(parts); } catch (e) { return; }
      for (const e of list) {
        if (++seen > 4000 || e.name.startsWith(".")) continue;
        if (e.kind === "dir") { if (depth < 5 && !SKIP.has(e.name)) await walk([...parts, e.name], depth + 1); }
        else if (kindOf(e.name)) out.push([...parts, e.name]);
      }
    }
    await walk([], 0);
    return out.sort((a, b) => a.join("/").localeCompare(b.join("/"), "de", { numeric: true }));
  }
  async function pick() {
    const hasRoot = !!(HubFs && Files.root);
    if (!hasRoot && !webInfo().can) { toast("Öffne zuerst einen Ordner, dann lassen sich PDFs und Mitschriften daraus daneben öffnen.", 4000); return; }
    const list = hasRoot ? await findFiles() : [];
    const row = (p, i) => '<button type="button" data-i="' + i + '"><span>' + (kindOf(p[p.length - 1]) === "pdf" ? "📕" : "📒") + "</span><span>" + esc(p[p.length - 1].replace(/\.mitschrift$/i, "")) + "</span><small>" + esc(p.slice(0, -1).join(" / ")) + "</small></button>";
    const pdfs = list.map((p, i) => [p, i]).filter(([p]) => kindOf(p[p.length - 1]) === "pdf"), notes = list.map((p, i) => [p, i]).filter(([p]) => kindOf(p[p.length - 1]) === "note");
    const web = webInfo();
    const webRow = web.can ? '<div class="dn-sec">Internet</div><button type="button" data-web="1"><span>🌐</span><span>' + esc(web.name) + ' (Browser)</span><small>Spalte rechts, Strg+Umschalt+L</small></button>' : "";
    const html = (webRow ? '<div class="dn-list">' + webRow + "</div>" : "") + (!list.length ? '<p class="dlg-text">' + (hasRoot ? "In „" + esc(Files.root.name) + "“ gibt es keine PDFs oder Mitschriften." : "Öffne einen Ordner, dann lassen sich auch PDFs und Mitschriften daraus daneben öffnen.") + "</p>"
      : '<div class="dn-list">' + (pdfs.length ? '<div class="dn-sec">PDFs</div>' + pdfs.map(([p, i]) => row(p, i)).join("") : "") +
        (notes.length ? '<div class="dn-sec">Mitschriften' + (canNote() ? "" : " (nur mit Skriva im HUB)") + "</div>" + notes.map(([p, i]) => row(p, i)).join("") : "") + "</div>");
    const body = $("dlgBody");
    const h = e => { const b = e.target.closest(".dn-list button"); if (!b) return; $("dlgCancel").click();
      if (b.dataset.web) window.hubSide.open().then(r => { if (r && r.error) toast(r.error, 4000); }); else openOwn(list[+b.dataset.i]); };
    body.addEventListener("click", h);
    await ask("Daneben öffnen", [], "", { html, noOk: true, wide: true, cancel: "Schließen" });
    body.removeEventListener("click", h);
  }
  // zurück zur Datei aus Skriva (Skriva hat sich gemeldet: Fenster gewechselt, geblättert, andere Datei)
  function back() { if (own && linked()) own = null; sync(); }

  box.addEventListener("scroll", () => pageInfo(), { passive: true });
  $("ppIn").onclick = () => rezoom((zoom || 1) + .15);
  $("ppOut").onclick = () => rezoom((zoom || 1) - .15);
  $("ppFollow").onclick = () => {
    follow = !follow; prefs.set("pdf-follow", follow); $("ppFollow").classList.toggle("on", follow);
    const p = linked(); if (follow && p) sync();
    toast(follow ? "Die Ansicht blättert mit Skriva mit." : "Die Ansicht bleibt hier stehen, egal wo du in Skriva bist.");
  };
  $("ppClose").onclick = () => { const p = linked(); closedKey = p && p.key; own = null; setOpen(false); };
  $("ppBack").onclick = () => { own = null; closedKey = null; sync(); };
  $("ppPick").onclick = () => pick();
  $("btnDaneben").onclick = () => pick();
  // Breite mit der Maus ändern (linker Rand)
  pane.addEventListener("mousedown", e => {
    if (e.clientX > pane.getBoundingClientRect().left + 5) return;
    e.preventDefault();
    document.body.classList.add("pp-drag");
    const move = ev => document.documentElement.style.setProperty("--pdf-w", Math.max(240, Math.min(innerWidth - 500, innerWidth - ev.clientX)) + "px");
    const up = () => { removeEventListener("mousemove", move); removeEventListener("mouseup", up); document.body.classList.remove("pp-drag"); prefs.set("pdf-w", getComputedStyle(document.documentElement).getPropertyValue("--pdf-w")); rezoom(zoom || 1); };
    addEventListener("mousemove", move); addEventListener("mouseup", up);
  });
  if (prefs.get("pdf-w", "")) document.documentElement.style.setProperty("--pdf-w", prefs.get("pdf-w", ""));
  let rt = 0;
  addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(() => { if (D && !pane.hidden) rezoom(zoom || 1); }, 200); });
  return { sync, go, back, pick, openOwn, kindOf, get state() { const p = source(); return { key: p && p.key, kind: p ? p.kind || "pdf" : null, own: !!own, open: !pane.hidden, pdf: D && { key: D.key, pages: D.pages.length, top: box.scrollTop } }; } };
})();
