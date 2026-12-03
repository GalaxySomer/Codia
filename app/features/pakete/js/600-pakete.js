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

// Modulname beim import → Paketname bei pip (wo sie sich unterscheiden)
const PKG_ALIAS = { cv2: "opencv-python", PIL: "pillow", sklearn: "scikit-learn", bs4: "beautifulsoup4", yaml: "pyyaml", docx: "python-docx", pptx: "python-pptx",
  serial: "pyserial", dateutil: "python-dateutil", dotenv: "python-dotenv", skimage: "scikit-image", Crypto: "pycryptodome", OpenGL: "PyOpenGL", attr: "attrs", jwt: "PyJWT" };
const PKG_SYS = /^(pip|setuptools|wheel)$/i;
// Versionen vergleichen (reicht für übliche Versionsnummern), Vorabversionen erkennen
const verKey = v => String(v).split(/[.+-]/).map(x => /^\d+$/.test(x) ? x.padStart(8, "0") : "~" + x).join(".");
const preRel = v => /(a|b|rc|dev|alpha|beta)\d*/i.test(v);

const Pkg = {
  el: $("pkg"), installed: [], busy: false, q: "", tab: "all", built: "", outdated: null, info: {}, autoTried: new Set(),
  norm: n => String(n).toLowerCase().replace(/[-_.]+/g, "-"),
  has(name) { const n = this.norm(name); return this.installed.find(p => this.norm(p.name) === n); },
  curated(name) { const n = this.norm(name); for (const c of PKG_LIST) for (const i of c.items) if (this.norm(i[0]) === n) return i; return null; },
  build() {
    const mode = Mode.pro ? "pro" : "beg";
    if (this.built === mode) return;
    this.built = mode;
    this.tab = mode === "pro" ? "inst" : "all";
    this.el.className = mode;
    this.el.innerHTML = mode === "pro"
      ? '<div class="pk-box"><div class="pk-head"><div><h2>Pakete</h2><div class="small" id="pkEnv"></div></div><span class="spacer"></span>' +
        '<button class="btn sm" id="pkReq" title="pip install -r requirements.txt">requirements.txt installieren</button><button class="btn sm" id="pkFreeze" title="pip freeze > requirements.txt">Freeze → requirements.txt</button>' +
        '<button class="ib" id="pkClose" title="Schließen (Esc)">✕</button></div>' +
        '<div class="pk-bar"><input id="pkSearch" placeholder="Paket oder Anforderung, z. B. numpy, requests>=2.31, pandas==2.2.2 …" spellcheck="false" autocomplete="off"><button class="btn primary sm" id="pkGo">pip install</button></div>' +
        '<div class="pk-tabs"><button data-t="inst">Installiert <span id="pkCount"></span></button><button data-t="pypi">PyPI</button><button data-t="all">Beliebt</button><button data-t="out">Updates <span id="pkOutN"></span></button></div>' +
        '<div class="pk-list" id="pkList"></div><div class="pk-log" id="pkLog"><div class="pk-log-head"><b id="pkLogTitle">Ausgabe</b><span class="spacer"></span><button class="ib sm" id="pkLogClear" title="Leeren">⌫</button></div><pre id="pkLogOut"></pre></div></div>'
      : '<div class="pk-box"><div class="pk-head"><h2>📦 Bibliotheken</h2><span class="spacer"></span><button class="ib" id="pkClose" title="Schließen">✕</button></div>' +
        '<div class="pk-bar"><input id="pkSearch" placeholder="Suchen …" spellcheck="false" autocomplete="off">' +
        '<div class="pk-tabs"><button data-t="all">Alle</button><button data-t="inst">Meine <span id="pkCount"></span></button></div></div>' +
        '<div class="pk-list" id="pkList"></div><div class="pk-log" id="pkLog" hidden><div class="pk-log-head"><b id="pkLogTitle">Fehler</b><span class="spacer"></span><button class="ib sm" id="pkLogClose">✕</button></div><pre id="pkLogOut"></pre></div></div>';
    $("pkClose").onclick = () => this.close();
    this.el.onmousedown = e => { if (e.target === this.el) this.close(); };
    this.el.onkeydown = e => { if (e.key === "Escape") this.close(); };
    $("pkSearch").oninput = () => { this.q = $("pkSearch").value.trim(); if (Mode.pro && this.q && this.tab === "all" && /[=<>~!]/.test(this.q)) this.setTab("pypi"); this.render(); if (Mode.pro) this.lookup(); };
    $("pkSearch").onkeydown = e => { if (e.key === "Enter" && this.q) { e.preventDefault(); Mode.pro ? this.install(this.q) : this.firstHit() && this.install(this.firstHit()); } };
    this.el.querySelectorAll(".pk-tabs button").forEach(b => b.onclick = () => this.setTab(b.dataset.t));
    this.setTab(this.tab, true);
    $("pkList").onclick = e => {
      const b = e.target.closest("[data-act]"); if (!b) return;
      const n = b.dataset.n, a = b.dataset.act;
      if (a === "install") this.install(n);
      else if (a === "remove") this.remove(n);
      else if (a === "upgrade") this.install(n, { upgrade: true });
      else if (a === "reinstall") this.install(n, { force: true });
      else if (a === "env") Env.setup().then(() => this.refresh());
      else if (a === "check") this.checkOutdated();
      else if (a === "upall") this.upgradeAll();
    };
    $("pkList").onchange = e => { const s = e.target.closest("select[data-ver]"); if (s && s.value) { this.install(s.dataset.ver + "==" + s.value, { force: true }); } };
    if (Mode.pro) {
      $("pkGo").onclick = () => this.q && this.install(this.q);
      $("pkReq").onclick = () => this.requirements();
      $("pkFreeze").onclick = () => this.freeze();
      $("pkLogClear").onclick = () => { $("pkLogOut").textContent = ""; };
    } else $("pkLogClose").onclick = () => { $("pkLog").hidden = true; };
  },
  modeChanged() { if (!this.built) return; const open = !this.el.hidden; this.built = ""; this.q = ""; if (open) this.open(); },
  setTab(t, quiet) {
    this.tab = t;
    this.el.querySelectorAll(".pk-tabs button").forEach(x => x.classList.toggle("on", x.dataset.t === t));
    if (t === "out" && !this.outdated) this.checkOutdated();
    if (!quiet) this.render();
  },
  async open(q, tab) {
    this.build();
    this.el.hidden = false;
    if (tab) this.setTab(tab === "search" ? "pypi" : tab === "outdated" ? "out" : tab, true);
    if (q) { $("pkSearch").value = q; this.q = q; if (Mode.pro) { this.setTab("pypi", true); this.lookup(); } }
    $("pkSearch").focus();
    await this.refresh();
  },
  close() { this.el.hidden = true; },
  async refresh() {
    await Env.refresh();
    const st = Env.st;
    if (Mode.pro) {
      $("pkEnv").innerHTML = Env.ready() ? "Interpreter: Python " + esc(st.env.version) + " · <code>" + esc(st.env.path) + '</code> · <a href="#" id="pkReveal">Ordner zeigen</a>' : "Keine Umgebung (.venv) in diesem Ordner.";
      const rv = $("pkReveal"); if (rv) rv.onclick = e => { e.preventDefault(); HubPy.revealEnv(); };
    }
    try { this.installed = Env.ready() ? await HubPy.packages() : []; } catch (e) { this.installed = []; }
    this.render();
  },
  firstHit() { const q = this.q.toLowerCase(); for (const c of PKG_LIST) for (const i of c.items) if (i[2] !== "builtin" && (i[0].includes(q) || i[1].toLowerCase().includes(q))) return i[0]; return null; },

  /* ---------- Einsteiger: große Karten, nur die kuratierte Liste ---------- */
  begCard(name, desc, tag) {
    const p = this.has(name), builtin = tag === "builtin";
    const btn = !Env.ready() ? "" : builtin ? '<span class="pk-ok">✓</span>'
      : p ? '<span class="pk-ok">✓ Installiert</span><button class="pk-rm" data-act="remove" data-n="' + esc(name) + '" title="Entfernen">Entfernen</button>'
      : '<button class="btn sm primary" data-act="install" data-n="' + esc(name) + '">Installieren</button>';
    return '<div class="pk-card' + (p || builtin ? " inst" : "") + '"><div class="pk-t"><b>' + esc(name) + '</b></div><div class="pk-d">' + esc(desc || "") + '</div><div class="pk-a">' + btn + "</div></div>";
  },
  renderBeg() {
    const q = this.q.toLowerCase();
    const match = i => !q || i[0].includes(q) || i[1].toLowerCase().includes(q);
    let html = !Env.ready() ? '<div class="pk-note">Python wird vorbereitet … <button class="btn sm primary" data-act="env">Los</button></div>' : "";
    if (this.tab === "inst") {
      const mine = [];
      PKG_LIST.forEach(c => c.items.forEach(i => { if (i[2] !== "builtin" && this.has(i[0]) && match(i)) mine.push(i); }));
      html += mine.length ? '<div class="pk-grid">' + mine.map(i => this.begCard(i[0], i[1], i[2])).join("") + "</div>" : '<div class="pk-note">Noch nichts installiert.</div>';
    } else {
      let any = false;
      PKG_LIST.forEach(c => { const its = c.items.filter(match); if (its.length) { any = true; html += '<div class="pk-sec">' + esc(c.cat) + '</div><div class="pk-grid">' + its.map(i => this.begCard(i[0], i[1], i[2])).join("") + "</div>"; } });
      if (!any) html += '<div class="pk-note">Nichts gefunden.</div>';
    }
    $("pkCount").textContent = PKG_LIST.reduce((n, c) => n + c.items.filter(i => i[2] !== "builtin" && this.has(i[0])).length, 0) || "";
    $("pkList").innerHTML = html;
  },

  /* ---------- Programmierer: Tabelle mit allen Paketen, Versionen, Updates ---------- */
  row(name, ver, desc, extra) {
    const p = this.has(name), o = this.outdated && this.outdated.find(x => this.norm(x.name) === this.norm(name));
    const info = this.info[this.norm(name)];
    const vers = info && info.versions ? '<select data-ver="' + esc(name) + '" title="Bestimmte Version installieren"><option value="">Version …</option>' + info.versions.map(v => '<option' + (p && p.version === v ? " disabled" : "") + ">" + esc(v) + "</option>").join("") + "</select>" : "";
    const acts = !Env.ready() ? "" : p
      ? (o ? '<button class="btn sm primary" data-act="upgrade" data-n="' + esc(name) + '" title="pip install --upgrade">↑ ' + esc(o.latest) + "</button>" : "") + vers +
        '<button class="ib sm" data-act="reinstall" data-n="' + esc(name) + '" title="pip install --force-reinstall">⟳</button>' + (PKG_SYS.test(name) && this.norm(name) === "pip" ? "" : '<button class="ib sm danger" data-act="remove" data-n="' + esc(name) + '" title="pip uninstall">✕</button>')
      : vers + '<button class="btn sm primary" data-act="install" data-n="' + esc(name) + '">Installieren</button>';
    return '<div class="pk-row' + (p ? " inst" : "") + '"><b>' + esc(name) + "</b><span class=\"pk-v\">" + esc(p ? p.version : ver || "") + (o ? ' <em title="neuere Version verfügbar">→ ' + esc(o.latest) + "</em>" : "") + "</span>" +
      '<span class="pk-d">' + esc(desc || "") + (extra || "") + '</span><span class="pk-a">' + acts + "</span></div>";
  },
  renderPro() {
    const q = this.q.toLowerCase();
    $("pkCount").textContent = this.installed.length || "";
    $("pkOutN").textContent = this.outdated && this.outdated.length ? this.outdated.length : "";
    let html = !Env.ready() ? '<div class="pk-note">Keine Umgebung in diesem Ordner. <button class="btn sm primary" data-act="env">.venv anlegen</button></div>' : "";
    const head = '<div class="pk-row pk-th"><b>Paket</b><span class="pk-v">Version</span><span class="pk-d">Beschreibung</span><span class="pk-a"></span></div>';
    if (this.tab === "inst") {
      const qn = this.specName(q);
      const list = this.installed.filter(p => !qn || p.name.toLowerCase().includes(qn)).sort((a, b) => a.name.localeCompare(b.name));
      html += list.length ? head + list.map(p => this.row(p.name, p.version, p.summary)).join("") : '<div class="pk-note">' + (q ? "Kein installiertes Paket passt." : "Keine Pakete installiert.") + "</div>";
    } else if (this.tab === "pypi") {
      const r = this.lookupRes, name = this.specName(this.q);
      if (!q) html += '<div class="pk-note">Paketnamen eingeben. PyPI wird nach genau diesem Namen abgefragt, Enter installiert (auch mit Versionsangabe).</div>';
      else if (!r || r.q !== name) html += '<div class="pk-note">PyPI wird abgefragt …</div>';
      else if (r.none) html += '<div class="pk-note">Kein Paket „' + esc(name) + "“ auf PyPI.</div>";
      else if (r.offline) html += '<div class="pk-note">PyPI ist nicht erreichbar (offline?). Mit Enter wird trotzdem <code>pip install ' + esc(this.q) + "</code> ausgeführt.</div>";
      else html += head + this.row(r.name, r.version, r.summary, r.home ? ' <a href="' + esc(r.home) + '" target="_blank" rel="noopener">↗</a>' : "") +
        '<div class="pk-meta">' + [r.license && "Lizenz: " + r.license, r.requires && "Python " + r.requires, r.versions && r.versions.length + " Versionen"].filter(Boolean).map(esc).join(" · ") + "</div>";
    } else if (this.tab === "out") {
      if (!this.outdated) html += '<div class="pk-note">Wird geprüft (pip list --outdated) …</div>';
      else if (this.outdated.error) html += '<div class="pk-note">Prüfen fehlgeschlagen. Ist das Internet erreichbar? <button class="btn sm" data-act="check">Erneut prüfen</button></div>';
      else if (!this.outdated.length) html += '<div class="pk-note">Alles aktuell. <button class="btn sm" data-act="check">Erneut prüfen</button></div>';
      else html += '<div class="pk-tools"><button class="btn sm primary" data-act="upall">Alle aktualisieren</button><button class="btn sm" data-act="check">Erneut prüfen</button></div>' + head +
        this.outdated.map(o => { const p = this.has(o.name); return this.row(o.name, o.version, p && p.summary); }).join("");
    } else {
      PKG_LIST.forEach(c => { const its = c.items.filter(i => i[2] !== "builtin" && (!q || i[0].includes(q) || i[1].toLowerCase().includes(q))); if (its.length) html += '<div class="pk-sec">' + esc(c.cat) + "</div>" + its.map(i => this.row(i[0], "", i[1], SKRIVA_TAG[i[2]] ? ' <span class="pk-sk" title="' + esc(SKRIVA_TAG[i[2]][1]) + '">Skriva</span>' : "")).join(""); });
    }
    $("pkList").innerHTML = html;
  },
  render() { if (this.built) Mode.pro ? this.renderPro() : this.renderBeg(); },
  specName: s => (/^[A-Za-z0-9][A-Za-z0-9._-]*/.exec(String(s).trim()) || [""])[0].toLowerCase(),
  // Paket auf PyPI nachschlagen (braucht Internet, nur für Suche und Versionsliste)
  async pypi(name) {
    const k = this.norm(name);
    if (this.info[k]) return this.info[k];
    const r = await fetch("https://pypi.org/pypi/" + encodeURIComponent(name) + "/json");
    if (r.status === 404) return (this.info[k] = { none: true });
    const j = await r.json();
    const versions = Object.keys(j.releases || {}).filter(v => (j.releases[v] || []).length && !preRel(v)).sort((a, b) => verKey(b) < verKey(a) ? -1 : 1).slice(0, 40);
    return (this.info[k] = { name: j.info.name, version: j.info.version, summary: j.info.summary || "", license: (j.info.license || "").slice(0, 40), requires: j.info.requires_python || "",
      home: (j.info.project_urls && (j.info.project_urls.Homepage || j.info.project_urls.Source)) || j.info.home_page || "", versions });
  },
  lookup: debounce(async () => {
    const P = Pkg, q = P.specName(P.q);
    if (!q) { P.lookupRes = null; P.render(); return; }
    try { P.lookupRes = Object.assign({ q }, await P.pypi(q)); } catch (e) { P.lookupRes = { q, offline: true }; }
    if (P.specName(P.q) === q) P.render();
  }, 350),
  async checkOutdated() {
    if (!Env.ready()) return;
    this.outdated = null; this.render();
    const off = this.log("pip list --outdated");
    try { const r = await HubPy.pip("outdated", []); this.outdated = r.code === 0 ? r.list : Object.assign([], { error: true }); }
    catch (e) { this.outdated = Object.assign([], { error: true }); }
    finally { off(); }
    this.render();
  },
  async upgradeAll() { if (this.outdated && this.outdated.length) await this.run("install", this.outdated.map(o => o.name), { upgrade: true }); },
  log(title) {
    const lg = $("pkLog");
    if (Mode.pro) { lg.hidden = false; $("pkLogOut").textContent += (($("pkLogOut").textContent ? "\n" : "") + "── " + title + " ──\n"); }
    else { $("pkLogTitle").textContent = title; $("pkLogOut").textContent = ""; }
    return HubPy.onLog(t => { const o = $("pkLogOut"); o.textContent += t; o.scrollTop = o.scrollHeight; });
  },
  async run(cmd, names, opts, quiet) {
    if (this.busy) { toast("Es läuft schon eine Installation."); return false; }
    if (!await Env.ensure()) return false;
    this.busy = true;
    this.el.classList.add("busy");
    const label = names.length === 1 ? names[0] : names.length + " Pakete";
    if (this.built) names.forEach(n => this.el.querySelectorAll('[data-n="' + CSS.escape(n) + '"]').forEach(b => { b.disabled = true; if (b.dataset.act === (cmd === "install" ? "install" : "remove") && !Mode.pro) b.textContent = cmd === "install" ? "Wird installiert …" : "Wird entfernt …"; }));
    const off = this.built ? this.log("pip " + cmd + (opts && opts.upgrade ? " --upgrade" : "") + (opts && opts.force ? " --force-reinstall" : "") + " " + names.join(" ")) : () => {};
    let ok = false;
    try {
      const r = await HubPy.pip(cmd, names, opts);
      ok = r.code === 0;
      if (ok) { if (!quiet) toast(label + (cmd === "install" ? " ist installiert." : " wurde entfernt.")); }
      else if (!quiet) { toast(Mode.pro ? "pip beendet mit Code " + r.code + "." : "Das hat nicht geklappt. Bist du mit dem Internet verbunden?", 5000); if (!Mode.pro && this.built) $("pkLog").hidden = false; }
    } catch (e) { if (!quiet) toast(e.message, 5000); }
    finally {
      off(); this.busy = false; this.el.classList.remove("busy");
      if (ok && this.outdated && cmd === "install") this.outdated = this.outdated.filter(o => !names.some(n => this.norm(n) === this.norm(o.name)));
      if (this.built) await this.refresh();
      if (typeof Lint !== "undefined") Lint.soon();
    }
    return ok;
  },
  async install(spec, opts) {
    const ok = await this.run("install", [String(spec).trim()], opts || null);
    if (ok && this.built && $("pkSearch").value.trim() === String(spec).trim() && /[=<>~!]/.test(spec)) { $("pkSearch").value = ""; this.q = ""; this.setTab("inst"); }
    return ok;
  },
  async remove(name) {
    const ok = Mode.pro || await confirmDlg("Entfernen", "„" + name + "“ entfernen?", "Entfernen", true);
    if (ok) return this.run("uninstall", [name]);
  },
  async requirements() {
    const t = Tabs.cur, own = t && t.kind === "file" && /^requirements.*\.txt$/i.test(t.name) ? t.parts.join("/") : "requirements.txt";
    if (!Files.root) return toast("Kein Ordner gewählt.");
    if (!await Files.exists(own.split("/"))) return toast(own + " gibt es im Ordner nicht.");
    if (t && t.dirty) await Tabs.save(t);
    if (this.el.hidden) await this.open();
    if (!await Env.ensure() || this.busy) return;
    this.busy = true; this.el.classList.add("busy");
    const off = this.log("pip install -r " + own);
    try { const r = await HubPy.pip("requirements", [own]); toast(r.code === 0 ? own + " ist installiert." : "pip beendet mit Code " + r.code + ".", 4000); }
    catch (e) { toast(e.message, 5000); }
    finally { off(); this.busy = false; this.el.classList.remove("busy"); await this.refresh(); }
  },
  async freeze() {
    if (!Files.root || !await Env.ensure()) return;
    let r;
    try { r = await HubPy.pip("freeze", []); } catch (e) { return toast(e.message, 5000); }
    if (r.code !== 0) return toast("pip freeze beendet mit Code " + r.code + ".");
    if (await Files.exists(["requirements.txt"]) && !await confirmDlg("requirements.txt überschreiben?", "Die Datei gibt es schon. Mit dem aktuellen Stand der Umgebung (" + (r.text.trim() ? r.text.trim().split("\n").length : 0) + " Pakete) überschreiben?", "Überschreiben")) return;
    await Files.write(["requirements.txt"], r.text);
    await Files.refresh();
    const open = Tabs.byPath(["requirements.txt"]);
    if (open) await Tabs.recheck(); 
    this.close();
    await Tabs.openFile(["requirements.txt"]);
    toast("requirements.txt geschrieben.");
  },
  // Einsteiger: fehlende Bibliothek nach einem ModuleNotFoundError selbst installieren und neu starten
  // Paket, das Codia bei diesem Fehler selbst installieren würde (nur bekannte Bibliotheken, je Sitzung einmal)
  autoFixable(msg) {
    const mod = (/No module named '([^'.]+)/.exec(msg) || [])[1];
    if (!mod || this.autoTried.has(mod) || !HubPy) return null;
    const pkg = PKG_ALIAS[mod] || (this.curated(mod) && this.curated(mod)[2] !== "builtin" ? this.curated(mod)[0] : null);
    return pkg ? { mod, pkg } : null;
  },
  async autoFix(msg, tab) {
    const f = this.autoFixable(msg);
    if (!f) return;
    const pkg = f.pkg;
    this.autoTried.add(f.mod);
    Out.write("📦 " + pkg + " fehlt – wird installiert …\n", "info");
    const ok = await this.run("install", [pkg], null, true);
    if (ok) { Out.write("✓ " + pkg + " ist installiert. Noch einmal …\n", "ok"); Run.start(tab); }
    else Out.write("✗ " + pkg + " ließ sich nicht installieren. Bist du mit dem Internet verbunden?\n", "err");
  }
};
$("btnPkgs").onclick = () => Pkg.open();
