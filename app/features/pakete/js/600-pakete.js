"use strict";

/* ================= Pakete: pip mit Oberfläche =================
   Bekannte Bibliotheken zum Anklicken, Suche auf PyPI, installierte Pakete. Installiert wird in die Umgebung .venv
   im Ordner. Skriva nutzt diese Pakete, wo es geht: reine Python-Pakete direkt, Pakete wie numpy über Pyodide. */
const PKG_LIST = [
  { cat: "Daten & Mathe", items: [
    ["numpy", "Rechnen mit Zahlenreihen, Vektoren und Matrizen", "pyodide"], ["pandas", "Tabellen wie in Excel: einlesen, filtern, auswerten", "pyodide"],
    ["matplotlib", "Diagramme und Plots zeichnen", "pyodide"], ["scipy", "Wissenschaftliches Rechnen: Statistik, Optimierung, Integrale", "pyodide"],
    ["sympy", "Mathe mit Symbolen: Gleichungen lösen, ableiten, integrieren", "pyodide"], ["seaborn", "Schöne Statistik-Diagramme auf Basis von matplotlib", "pyodide"],
    ["plotly", "Interaktive Diagramme zum Zoomen und Anklicken", "pure"], ["statsmodels", "Statistische Modelle und Tests", "pyodide"], ["networkx", "Graphen und Netzwerke", "pyodide"] ] },
  { cat: "KI & Daten-Wissenschaft", items: [
    ["scikit-learn", "Maschinelles Lernen: Klassifizieren, Clustern, Vorhersagen", "pyodide"], ["torch", "Neuronale Netze mit PyTorch (groß, ca. 200 MB)", ""],
    ["opencv-python", "Bilder und Videos verarbeiten, Gesichter erkennen", "pyodide"], ["nltk", "Texte und Sprache auswerten", "pure"] ] },
  { cat: "Web & Internet", items: [
    ["requests", "Webseiten und Schnittstellen (APIs) abrufen", "pure"], ["beautifulsoup4", "HTML von Webseiten auslesen", "pure"],
    ["flask", "Eigene kleine Webseiten und Server", ""], ["fastapi", "Moderne Web-Schnittstellen bauen", ""], ["httpx", "Webanfragen, auch asynchron", "pure"] ] },
  { cat: "Spiele & Grafik", items: [
    ["pygame", "Spiele mit Grafik, Ton und Tastatur", ""], ["pillow", "Bilder öffnen, bearbeiten und speichern", "pyodide"],
    ["arcade", "Einfache 2D-Spiele", ""], ["qrcode", "QR-Codes erzeugen", "pure"], ["turtle", "Schildkröten-Grafik – ist schon in Python eingebaut", "builtin"] ] },
  { cat: "Office & Dateien", items: [
    ["openpyxl", "Excel-Dateien (.xlsx) lesen und schreiben", "pure"], ["python-docx", "Word-Dateien (.docx) erstellen", "pure"],
    ["pypdf", "PDFs lesen, zusammenfügen, teilen", "pure"], ["reportlab", "PDFs erzeugen", ""], ["python-pptx", "PowerPoint-Folien erstellen", "pure"] ] },
  { cat: "Werkzeuge", items: [
    ["rich", "Farbige, schöne Ausgaben in der Konsole", "pure"], ["tqdm", "Fortschrittsbalken für Schleifen", "pure"], ["colorama", "Farben in der Konsole", "pure"],
    ["pytest", "Tests für deinen Code schreiben", "pure"], ["black", "Code automatisch sauber formatieren", ""], ["python-dateutil", "Mit Datum und Uhrzeit rechnen", "pure"],
    ["pyserial", "Mit dem Arduino über USB sprechen", "pure"] ] }
];
const SKRIVA_TAG = { pyodide: ["auch in Skriva", "Läuft auch in Skriva-Python-Blöcken (über Pyodide)"], pure: ["auch in Skriva", "Reines Python-Paket – Skriva nutzt es direkt aus dieser Umgebung"], builtin: ["eingebaut", "Gehört zu Python, keine Installation nötig"] };

const Pkg = {
  el: $("pkg"), installed: [], busy: false, q: "", tab: "all",
  norm: n => String(n).toLowerCase().replace(/[-_.]+/g, "-"),
  has(name) { const n = this.norm(name); return this.installed.find(p => this.norm(p.name) === n); },
  build() {
    if (this.built) return;
    this.built = true;
    this.el.innerHTML = '<div class="pk-box"><div class="pk-head"><div><h2>📦 Pakete</h2><div class="small" id="pkEnv"></div></div><span class="spacer"></span>' +
      '<button class="ib" id="pkClose" title="Schließen (Esc)">✕</button></div>' +
      '<div class="pk-bar"><input id="pkSearch" placeholder="Bibliothek suchen oder Namen eingeben, z. B. numpy …" spellcheck="false" autocomplete="off">' +
      '<div class="pk-tabs"><button data-t="all" class="on">Beliebt</button><button data-t="inst">Installiert <span id="pkCount"></span></button></div></div>' +
      '<div class="pk-list" id="pkList"></div><div class="pk-log" id="pkLog" hidden><div class="pk-log-head"><b id="pkLogTitle">pip</b><span class="spacer"></span><button class="ib sm" id="pkLogClose">✕</button></div><pre id="pkLogOut"></pre></div></div>';
    $("pkClose").onclick = () => this.close();
    this.el.onmousedown = e => { if (e.target === this.el) this.close(); };
    this.el.addEventListener("keydown", e => { if (e.key === "Escape") this.close(); });
    $("pkSearch").oninput = () => { this.q = $("pkSearch").value.trim(); this.render(); this.lookup(); };
    $("pkSearch").onkeydown = e => { if (e.key === "Enter" && this.q) { const exact = this.lookupRes; if (exact && exact.name) this.install(exact.name); } };
    this.el.querySelectorAll(".pk-tabs button").forEach(b => b.onclick = () => { this.tab = b.dataset.t; this.el.querySelectorAll(".pk-tabs button").forEach(x => x.classList.toggle("on", x === b)); this.render(); });
    $("pkList").onclick = e => {
      const b = e.target.closest("button[data-act]"); if (!b) return;
      if (b.dataset.act === "install") this.install(b.dataset.n);
      else if (b.dataset.act === "remove") this.remove(b.dataset.n);
      else if (b.dataset.act === "upgrade") this.install(b.dataset.n, true);
      else if (b.dataset.act === "env") Env.setup().then(() => this.refresh());
    };
    $("pkLogClose").onclick = () => { $("pkLog").hidden = true; };
  },
  async open(q) {
    this.build();
    this.el.hidden = false;
    if (q) { $("pkSearch").value = q; this.q = q; this.lookup(); }
    $("pkSearch").focus();
    await this.refresh();
  },
  close() { this.el.hidden = true; },
  async refresh() {
    await Env.refresh();
    const st = Env.st;
    $("pkEnv").innerHTML = Env.ready() ? "Umgebung <b>.venv</b> in " + esc(Files.root ? Files.root.name : "") + " · Python " + esc(st.env.version) + ' · <a href="#" id="pkReveal">Ordner zeigen</a>'
      : "Noch keine Python-Umgebung in diesem Ordner.";
    const rv = $("pkReveal"); if (rv) rv.onclick = e => { e.preventDefault(); HubPy.revealEnv(); };
    try { this.installed = Env.ready() ? await HubPy.packages() : []; } catch (e) { this.installed = []; }
    this.render();
  },
  card(name, desc, tag, extra) {
    const p = this.has(name), sk = SKRIVA_TAG[tag] || (p && p.pure ? SKRIVA_TAG.pure : null);
    const builtin = tag === "builtin";
    const btn = !Env.ready() ? "" : builtin ? '<span class="pk-ok">✓ eingebaut</span>'
      : p ? '<span class="pk-ok">✓ ' + esc(p.version) + '</span><button class="btn sm" data-act="upgrade" data-n="' + esc(name) + '" title="Auf die neueste Version bringen">↑</button><button class="btn sm danger" data-act="remove" data-n="' + esc(name) + '">Entfernen</button>'
      : '<button class="btn sm primary" data-act="install" data-n="' + esc(name) + '">Installieren</button>';
    return '<div class="pk-card' + (p ? " inst" : "") + '"><div class="pk-t"><b>' + esc(name) + "</b>" + (sk ? '<span class="pk-sk" title="' + esc(sk[1]) + '">' + esc(sk[0]) + "</span>" : "") + (extra || "") +
      '</div><div class="pk-d">' + esc(desc || "") + '</div><div class="pk-a">' + btn + "</div></div>";
  },
  render() {
    if (!this.built) return;
    $("pkCount").textContent = this.installed.filter(p => !/^(pip|setuptools|wheel)$/i.test(p.name)).length || "";
    const q = this.q.toLowerCase();
    let html = "";
    if (!Env.ready()) html += '<div class="pk-note">Damit Pakete installiert werden können, braucht der Ordner eine Python-Umgebung. <button class="btn sm primary" data-act="env">Jetzt einrichten</button></div>';
    if (this.tab === "inst") {
      const list = this.installed.filter(p => !/^(pip|setuptools|wheel)$/i.test(p.name) && (!q || p.name.toLowerCase().includes(q)));
      html += list.length ? '<div class="pk-grid">' + list.map(p => this.card(p.name, p.summary, "")).join("") + "</div>" : '<div class="pk-note">' + (q ? "Kein installiertes Paket passt." : "Noch keine Pakete installiert.") + "</div>";
    } else {
      if (q) {
        const hits = [];
        PKG_LIST.forEach(c => c.items.forEach(i => { if (i[0].includes(q) || i[1].toLowerCase().includes(q)) hits.push(i); }));
        const r = this.lookupRes;
        if (r && r.q === q && r.name && !hits.some(h => this.norm(h[0]) === this.norm(r.name))) html += '<div class="pk-sec">Auf PyPI gefunden</div><div class="pk-grid">' + this.card(r.name, r.summary, "", '<span class="pk-ver">' + esc(r.version) + "</span>") + "</div>";
        else if (r && r.q === q && r.none && !hits.length) html += '<div class="pk-note">Auf PyPI gibt es kein Paket „' + esc(this.q) + "“. Stimmt der Name?</div>";
        else if (!r || r.q !== q) html += hits.length ? "" : '<div class="pk-note">Suche auf PyPI …</div>';
        if (hits.length) html += '<div class="pk-sec">Beliebte Pakete</div><div class="pk-grid">' + hits.map(i => this.card(i[0], i[1], i[2])).join("") + "</div>";
      } else PKG_LIST.forEach(c => { html += '<div class="pk-sec">' + esc(c.cat) + '</div><div class="pk-grid">' + c.items.map(i => this.card(i[0], i[1], i[2])).join("") + "</div>"; });
    }
    $("pkList").innerHTML = html;
  },
  // Paket auf PyPI nachschlagen (braucht Internet, nur für die Suche)
  lookup: debounce(async function () {
    const q = this.q.toLowerCase();
    if (!q || !/^[a-z0-9][a-z0-9._-]*$/i.test(q)) { this.lookupRes = null; this.render(); return; }
    try {
      const r = await fetch("https://pypi.org/pypi/" + encodeURIComponent(q) + "/json");
      if (r.status === 404) this.lookupRes = { q, none: true };
      else { const j = await r.json(); this.lookupRes = { q, name: j.info.name, version: j.info.version, summary: j.info.summary || "" }; }
    } catch (e) { this.lookupRes = { q, offline: true }; }
    if (this.q.toLowerCase() === q) this.render();
  }, 350),
  log(title) {
    $("pkLog").hidden = false; $("pkLogTitle").textContent = title; $("pkLogOut").textContent = "";
    return HubPy.onLog(t => { const o = $("pkLogOut"); o.textContent += t; o.scrollTop = o.scrollHeight; });
  },
  async run(cmd, name, opts) {
    if (this.busy) { toast("Es läuft schon eine Installation."); return; }
    if (!await Env.ensure()) return;
    this.busy = true;
    this.el.classList.add("busy");
    const btns = this.el.querySelectorAll('button[data-n="' + CSS.escape(name) + '"]');
    btns.forEach(b => { b.disabled = true; if (b.dataset.act !== "remove" || cmd === "uninstall") b.textContent = cmd === "install" ? "Wird installiert …" : "Wird entfernt …"; });
    const off = this.log((cmd === "install" ? "Installiere " : "Entferne ") + name);
    try {
      const r = await HubPy.pip(cmd, [name], opts);
      if (r.code === 0) { toast(name + (cmd === "install" ? " ist installiert." : " wurde entfernt.")); setTimeout(() => { if (!this.busy) $("pkLog").hidden = true; }, 2500); }
      else toast("pip meldet einen Fehler (siehe Protokoll). " + (cmd === "install" ? "Besteht eine Internetverbindung?" : ""), 5000);
    } catch (e) { toast(e.message, 5000); }
    finally { off(); this.busy = false; this.el.classList.remove("busy"); await this.refresh(); }
  },
  install(name, upgrade) { return this.run("install", name, upgrade ? { upgrade: true } : null); },
  async remove(name) { if (await confirmDlg("Paket entfernen", "„" + name + "“ aus der Umgebung entfernen? Programme, die es importieren, laufen dann nicht mehr.", "Entfernen", true)) return this.run("uninstall", name); }
};
$("btnPkgs").onclick = () => Pkg.open();
