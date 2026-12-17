"use strict";

/* ================= Konsole und Ausführen (lokales Python über den HUB) ================= */
const Panel = {
  open(view) {
    document.body.classList.remove("panel-zu");
    if (view) document.querySelectorAll(".p-tab").forEach(b => { b.classList.toggle("on", b.dataset.p === view); $(b.dataset.p).classList.toggle("on", b.dataset.p === view); });
    if (view) document.body.classList.toggle("p-term", view === "term");
    if (view === "term" && typeof Term !== "undefined") Term.show();
  },
  get view() { const b = document.querySelector(".p-tab.on"); return b ? b.dataset.p : "console"; },
  toggle() { document.body.classList.toggle("panel-zu"); prefs.set("panel-zu", document.body.classList.contains("panel-zu")); }
};
document.querySelectorAll(".p-tab").forEach(b => b.onclick = () => Panel.open(b.dataset.p));
$("btnPanel").onclick = () => Panel.toggle();
$("panelHead").ondblclick = e => { if (!e.target.closest("button")) Panel.toggle(); };
// Höhe des unteren Bereichs mit der Maus ändern
$("panel").addEventListener("mousedown", e => {
  const r = $("panel").getBoundingClientRect();
  if (e.clientY > r.top + 4) return;
  e.preventDefault();
  const move = ev => { const h = Math.max(90, Math.min(innerHeight - 200, innerHeight - 26 - ev.clientY)); document.documentElement.style.setProperty("--panel-h", h + "px"); };
  const up = () => { removeEventListener("mousemove", move); removeEventListener("mouseup", up); prefs.set("panel-h", getComputedStyle(document.documentElement).getPropertyValue("--panel-h")); };
  addEventListener("mousemove", move); addEventListener("mouseup", up);
});

const Out = {
  el: $("out"), size: 0,
  clear() { this.el.innerHTML = ""; this.size = 0; },
  head(t) { const s = document.createElement("span"); s.className = "o-head"; s.textContent = "▸ " + t; this.el.appendChild(s); this.scroll(); },
  write(text, kind) {
    if (!text) return;
    if (this.size > 400000) { if (!this.cut) { this.cut = true; this.write("\n… (Ausgabe gekürzt)\n", "info"); } return; }
    this.cut = false; this.size += text.length;
    const last = this.el.lastChild;
    if (last && last.nodeType === 1 && last.dataset.k === (kind || "out") && !last.classList.contains("o-head")) last.textContent += text;
    else { const s = document.createElement("span"); s.className = "o-" + (kind || "out"); s.dataset.k = kind || "out"; s.textContent = text; this.el.appendChild(s); }
    this.scroll();
  },
  fixes: [],
  hint(type, msg, line, tab, info) {
    const h = info && info.hint || errHelp(type, msg);
    const s = document.createElement("span");
    s.className = "o-hint";
    if (info && info.line) {
      // genaue Stelle: Code mit Markierung darunter, Erklärung und Vorschlag
      const src = tab ? Tabs.text(tab) : "", car = PyErr.caret(src, info);
      const k = info.fix ? this.fixes.push({ fix: info.fix, tab }) - 1 : -1;
      s.innerHTML = "<b>" + esc(Mode.pro ? type : ERR_DE[type] || type) + " · Zeile " + info.line + (info.col != null ? ", Zeichen " + (info.col + 1) + (info.end - info.col > 1 ? "–" + info.end : "") : "") + "</b>" +
        (line && tab ? ' <a class="o-link" data-l="' + info.line + '"' + (info.col != null ? ' data-c="' + info.col + '"' : "") + ">" + (Mode.pro ? "Gehe zu" : "Zur Stelle") + "</a>" : "") +
        (car ? '<pre class="o-caret">' + esc(car) + "</pre>" : "<br>") +
        '<span class="o-why">' + esc(h || msg) + "</span>" +
        (info.fix ? '<span class="o-fix">Vorschlag: <code>' + esc(info.fix.label) + '</code> <a class="o-link" data-fix="' + k + '">Übernehmen</a></span>' : "") +
        (type === "ModuleNotFoundError" && typeof Pkg !== "undefined" ? ' <a class="o-link" data-pkg="' + esc((/No module named '([^'.]+)/.exec(msg) || [])[1] || "") + '">' + (Mode.pro ? "pip install …" : "Jetzt installieren") + "</a>" : "");
      this.el.appendChild(s); this.scroll(); return;
    }
    if (Mode.pro) s.innerHTML = "<b>" + esc(type) + "</b>" + (line ? " · Zeile " + line : "") + (h ? " · " + esc(h) : "") + (line && tab ? ' <a class="o-link" data-l="' + line + '">Gehe zu</a>' : "") +
      (type === "ModuleNotFoundError" && typeof Pkg !== "undefined" ? ' <a class="o-link" data-pkg="' + esc((/No module named '([^'.]+)/.exec(msg) || [])[1] || "") + '">pip install …</a>' : "");
    else s.innerHTML = "<b>" + esc(ERR_DE[type] || type) + (line ? " in Zeile " + line : "") + ":</b> " + esc(h || msg) +
      (line && tab ? ' <a class="o-link" data-l="' + line + '">Zur Zeile</a>' : "") +
      (type === "ModuleNotFoundError" && typeof Pkg !== "undefined" ? ' <a class="o-link" data-pkg="' + esc((/No module named '([^'.]+)/.exec(msg) || [])[1] || "") + '">Jetzt installieren</a>' : "");
    this.el.appendChild(s); this.scroll();
  },
  scroll() { const e = this.el; e.scrollTop = e.scrollHeight; }
};
Out.el.addEventListener("click", e => {
  const a = e.target.closest(".o-link"); if (!a) return;
  if (a.dataset.l) Ed.goto(+a.dataset.l, a.dataset.c != null ? +a.dataset.c : null);
  if (a.dataset.fix != null) { const f = Out.fixes[+a.dataset.fix]; if (f) Fix.apply(f.fix, f.tab); }
  if (a.dataset.pkg != null) Pkg.open(a.dataset.pkg);
});
$("btnClear").onclick = () => Panel.view === "term" && typeof Term !== "undefined" ? Term.clear() : Out.clear();

const Run = {
  id: null, tab: null, t0: 0, err: "", listeners: [],
  get busy() { return !!this.id; },
  async start(tab = Tabs.cur) {
    if (tab && Ed.isAsm(tab)) { AvrBridge.open(tab, "simulate"); return; }
    if (!tab) { toast("Öffne zuerst eine Python-Datei."); return; }
    const L = Langs.of(tab);
    if (L) { if (L.run) L.run(tab); else toast(L.name + "-Dateien lassen sich nicht ausführen."); return; }
    if (!isPyName(tab.name) && tab.kind !== "skriva") { toast("Nur Python-Dateien (.py) lassen sich ausführen."); return; }
    if (this.id) await this.stop();
    if (typeof Sim !== "undefined" && Sim.active) Sim.stop();
    if (!await Env.ensure()) return;
    let opts;
    if (tab.kind === "file") {
      if (tab.dirty && !await Tabs.save(tab)) return;
      opts = { file: tab.parts };
    } else if (tab.kind === "skriva") opts = Link.runOptions(tab);
    else opts = { script: { name: cleanName(tab.name) || "programm.py", src: Tabs.text(tab) }, cwd: [] };
    Lint.clearRuntime(tab); Ed.mark(null); Lint.soon();
    Panel.open("console");
    const time = new Date().toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
    if (Mode.pro) Out.head(time + "  $ " + (Env.st && Env.st.env ? ".venv" + (navigator.platform.startsWith("Win") ? "\\Scripts\\python.exe" : "/bin/python") : "python") + " " + (tab.kind === "file" ? tab.parts.join("/") : cleanName(tab.name) || "programm.py"));
    else Out.head(tab.name + " – " + time);
    this.headEl = Out.el.lastChild;
    this.tab = tab; this.err = ""; this.log = []; this.t0 = performance.now();
    let r;
    try { r = await HubPy.run(opts); } catch (e) { Out.write(e.message + "\n", "err"); this.tab = null; return; }
    this.id = r.id;
    this.ui(true);
    $("inLine").focus();
    setTimeout(() => { if (this.id === r.id) $("inLine").focus(); }, 50);
  },
  async stop() { if (this.id) { await HubPy.stop(this.id); } },
  ui(on) {
    document.body.classList.toggle("running", on);
    $("btnStop").disabled = !on && !(typeof Sim !== "undefined" && Sim.active);
    $("inForm").hidden = !on;
    $("runInfo").textContent = on ? "läuft …" : "";
  },
  event(ev) {
    if (ev.id !== this.id) return;
    if (ev.kind === "out" || ev.kind === "err") this.logAdd(ev.kind, ev.text);
    if (ev.kind === "out") Out.write(ev.text, "out");
    else if (ev.kind === "err") { Out.write(ev.text, "err"); this.err += ev.text; if (this.err.length > 100000) this.err = this.err.slice(-50000); }
    else if (ev.kind === "exit") {
      const tab = this.tab, secs = (performance.now() - this.t0) / 1000;
      this.id = null; this.ui(false);
      const stopped = ev.code === null || ev.code === -1 || ev.code === 1 && !this.err.trim() || ev.code === 15 || ev.code === 9;
      if (tab && tab.kind === "skriva" && ev.files) Link.filesBack(tab, ev.files);
      const err = this.parseError(this.err, tab);
      // Einsteiger: fehlt eine bekannte Bibliothek, kümmert sich Codia darum, statt einen Fehler zu zeigen
      const fix = err && err.type === "ModuleNotFoundError" && Mode.beginner && tab && typeof Pkg !== "undefined" && Pkg.autoFixable(err.msg);
      if (fix) {
        for (let n = this.headEl && this.headEl.nextSibling; n;) { const x = n.nextSibling; if (n.classList && n.classList.contains("o-err")) n.remove(); n = x; }   // Traceback ausblenden
        this.listeners.forEach(f => f(ev));
        // Skriva wartet auf die Ausgabe: kommt kein neuer Lauf zustande, das bisherige Ergebnis schicken
        const log = this.log, errText = this.err;
        Promise.resolve(Pkg.autoFix(err.msg, tab)).then(() => setTimeout(() => { if (!(this.busy && this.tab === tab) && tab.link) Link.ranOut(tab, { out: log, err: errText, code: ev.code, ms: secs * 1000 }); }, 1500));
        return;
      }
      if (err) {
        // genaue Stelle und Vorschlag aus dem Traceback (Python ab 3.11 zeigt sie mit ^^^, sonst sucht PyErr sie im Code)
        let info = null;
        try { info = tab && PyErr.fromTraceback(this.err, Tabs.text(tab), f => this.mine(f, tab)); } catch (e) { info = null; }
        if (info && !info.line) info = null;
        Out.hint(err.type, err.msg, err.line, tab, info);
        if (err.line && tab) { Lint.runtimeError(tab, err.line, (Mode.pro ? err.type : ERR_DE[err.type] || err.type) + ": " + err.msg, info); if (Tabs.cur === tab) Ed.mark(err.line, "err", info && info.col, info && info.end); }
      }
      if (Mode.pro) Out.write("[Prozess beendet mit Code " + (ev.code == null ? "–" : ev.code) + " nach " + (secs < 1 ? Math.round(secs * 1000) + " ms" : secs.toFixed(2).replace(".", ",") + " s") + "]\n", ev.code === 0 ? "ok" : "info");
      else Out.write((ev.code === 0 ? "✓ Fertig" : err ? "✗ Mit Fehler beendet" : stopped ? "■ Angehalten" : "Beendet (Code " + ev.code + ")") + " nach " + (secs < 1 ? Math.round(secs * 1000) + " ms" : secs.toFixed(1).replace(".", ",") + " s") + "\n", ev.code === 0 ? "ok" : "info");
      if (tab && tab.kind === "skriva" && tab.link) Link.ranOut(tab, { out: this.log, err: this.err, code: stopped ? null : ev.code, ms: secs * 1000 });
      this.listeners.forEach(f => f(ev));
    }
  },
  // Ausgabe merken (für Skriva, wenn es den Lauf angestoßen hat), höchstens 50 000 Zeichen
  logAdd(k, t) {
    if (!this.log) return;
    const n = this.log.reduce((a, o) => a + o.t.length, 0);
    if (n > 50000) return;
    const last = this.log[this.log.length - 1];
    if (last && last.k === k) last.t += t; else this.log.push({ k, t });
  },
  // gehört diese Datei im Traceback zum Tab?
  mine(file, tab) {
    if (!tab) return false;
    const name = tab.kind === "file" ? tab.name : cleanName(tab.name) || "";
    return file.replace(/\\/g, "/").split("/").pop() === name || tab.kind === "skriva" && /mitschrift\.py$/.test(file);
  },
  // letzte Fehlermeldung im Traceback: Typ, Text und Zeile im eigenen Skript
  parseError(text, tab) {
    if (!text.trim()) return null;
    const lines = text.trim().split(/\r?\n/);
    const last = lines.filter(l => /^\w+(\.\w+)*(Error|Exception|Interrupt|Exit|Warning)\b|^\w+Error:/.test(l)).pop();
    if (!last) return null;
    const m = /^(?:[\w.]+\.)?(\w+)(?::\s*(.*))?$/.exec(last.trim());
    if (!m) return null;
    if (m[1] === "KeyboardInterrupt" || m[1] === "SystemExit") return null;
    let line = null;
    for (const l of lines) {
      const f = /File "([^"]+)", line (\d+)/.exec(l);
      if (f && this.mine(f[1], tab)) line = +f[2];
    }
    if (!line && (m[1] === "SyntaxError" || m[1] === "IndentationError")) { const f = /line (\d+)/.exec(text); if (f) line = +f[1]; }
    return { type: m[1], msg: m[2] || "", line };
  }
};
if (HubPy) HubPy.onEvent(ev => Run.event(ev));
$("inForm").onsubmit = e => {
  e.preventDefault();
  const v = $("inLine").value;
  $("inLine").value = "";
  if (Run.id) { Out.write(v + "\n", "in"); Run.logAdd("in", v + "\n"); HubPy.input(Run.id, v + "\n"); }
  else if (typeof Sim !== "undefined" && Sim.waitingInput) Sim.answer(v);
  else if (typeof Dbg !== "undefined" && Dbg.active) Dbg.input(v);
};
$("btnRun").onclick = () => Run.start();
$("btnStop").onclick = () => { if (Run.id) Run.stop(); else if (typeof Sim !== "undefined" && Sim.active) Sim.stop(); };
