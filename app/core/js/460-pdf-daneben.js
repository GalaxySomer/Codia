"use strict";

/* ================= PDF daneben (aus Skriva) =================
   Ist in Skriva beim Öffnen eines Python-Blocks eine PDF daneben offen, kommt sie mit und steht hier an derselben Stelle.
   Blättert man in Skriva weiter oder wählt eine andere PDF, folgt die Ansicht (abschaltbar mit ⇅). */
const PdfPane = (() => {
  const PDFJS = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/";
  const pane = $("pdfPane"), box = $("ppPages");
  let D = null, closedKey = null, follow = prefs.get("pdf-follow", true), zoom = 0, io = null, tok = 0, libP = null;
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
  const cur = () => { const t = Tabs.cur; return t && t.link && t.link.pdf && t.link.pdf.bytes ? t.link.pdf : null; };
  function setOpen(on) {
    if (on === !pane.hidden) return;
    pane.hidden = !on;
    document.body.classList.toggle("pdf-open", on);
    dispatchEvent(new Event("resize"));
  }
  async function sync() {
    const p = cur();
    if (!p || p.key === closedKey) { setOpen(false); return; }
    setOpen(true);
    $("ppName").textContent = p.name || "PDF";
    $("ppFollow").classList.toggle("on", follow);
    if (!D || D.key !== p.key || D.bytes !== p.bytes) await load(p);
    else if (follow) go(p.page, p.frac);
  }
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
  box.addEventListener("scroll", () => pageInfo(), { passive: true });
  $("ppIn").onclick = () => rezoom((zoom || 1) + .15);
  $("ppOut").onclick = () => rezoom((zoom || 1) - .15);
  $("ppFollow").onclick = () => { follow = !follow; prefs.set("pdf-follow", follow); $("ppFollow").classList.toggle("on", follow); const p = cur(); if (follow && p) go(p.page, p.frac); toast(follow ? "Die PDF blättert mit Skriva mit." : "Die PDF bleibt hier stehen, egal wo du in Skriva bist."); };
  $("ppClose").onclick = () => { const p = cur(); closedKey = p && p.key; setOpen(false); };
  // Breite mit der Maus ändern (linker Rand)
  pane.addEventListener("mousedown", e => {
    if (e.clientX > pane.getBoundingClientRect().left + 5) return;
    e.preventDefault();
    const move = ev => document.documentElement.style.setProperty("--pdf-w", Math.max(240, Math.min(innerWidth - 500, innerWidth - ev.clientX)) + "px");
    const up = () => { removeEventListener("mousemove", move); removeEventListener("mouseup", up); prefs.set("pdf-w", getComputedStyle(document.documentElement).getPropertyValue("--pdf-w")); rezoom(zoom || 1); };
    addEventListener("mousemove", move); addEventListener("mouseup", up);
  });
  if (prefs.get("pdf-w", "")) document.documentElement.style.setProperty("--pdf-w", prefs.get("pdf-w", ""));
  let rt = 0;
  addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(() => { if (D && !pane.hidden) rezoom(zoom || 1); }, 200); });
  return { sync, go, get state() { return D && { key: D.key, pages: D.pages.length, top: box.scrollTop }; } };
})();
