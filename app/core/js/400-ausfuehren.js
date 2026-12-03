"use strict";

/* ================= Konsole und Ausführen (lokales Python über den HUB) ================= */
const Panel = {
  open(view) {
    document.body.classList.remove("panel-zu");
    if (view) document.querySelectorAll(".p-tab").forEach(b => { b.classList.toggle("on", b.dataset.p === view); $(b.dataset.p).classList.toggle("on", b.dataset.p === view); });
  },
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
  hint(type, msg, line, tab) {
    const h = errHelp(type, msg);
    const s = document.createElement("span");
    s.className = "o-hint";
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
  if (a.dataset.l) Ed.goto(+a.dataset.l);
  if (a.dataset.pkg != null) Pkg.open(a.dataset.pkg);
});
$("btnClear").onclick = () => Out.clear();

const Run = {
  id: null, tab: null, t0: 0, err: "", listeners: [],
  get busy() { return !!this.id; },
  async start(tab = Tabs.cur) {
    if (tab && Ed.isAsm(tab)) { AvrBridge.open(tab, "simulate"); return; }
    if (!tab) { toast("Öffne zuerst eine Python-Datei."); return; }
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
    this.tab = tab; this.err = ""; this.t0 = performance.now();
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
        this.listeners.forEach(f => f(ev)); Pkg.autoFix(err.msg, tab); return;
      }
      if (err) {
        Out.hint(err.type, err.msg, err.line, tab);
        if (err.line && tab) { Lint.runtimeError(tab, err.line, (Mode.pro ? err.type : ERR_DE[err.type] || err.type) + ": " + err.msg); if (Tabs.cur === tab) Ed.mark(err.line, "err"); }
      }
      if (Mode.pro) Out.write("[Prozess beendet mit Code " + (ev.code == null ? "–" : ev.code) + " nach " + (secs < 1 ? Math.round(secs * 1000) + " ms" : secs.toFixed(2).replace(".", ",") + " s") + "]\n", ev.code === 0 ? "ok" : "info");
      else Out.write((ev.code === 0 ? "✓ Fertig" : err ? "✗ Mit Fehler beendet" : stopped ? "■ Angehalten" : "Beendet (Code " + ev.code + ")") + " nach " + (secs < 1 ? Math.round(secs * 1000) + " ms" : secs.toFixed(1).replace(".", ",") + " s") + "\n", ev.code === 0 ? "ok" : "info");
      this.listeners.forEach(f => f(ev));
    }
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
    const name = tab ? (tab.kind === "file" ? tab.name : cleanName(tab.name) || "") : "";
    let line = null;
    for (const l of lines) {
      const f = /File "([^"]+)", line (\d+)/.exec(l);
      if (f && (f[1].replace(/\\/g, "/").split("/").pop() === name || tab && tab.kind === "skriva" && /mitschrift\.py$/.test(f[1]))) line = +f[2];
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
  if (Run.id) { Out.write(v + "\n", "in"); HubPy.input(Run.id, v + "\n"); }
  else if (typeof Sim !== "undefined" && Sim.waitingInput) Sim.answer(v);
};
$("btnRun").onclick = () => Run.start();
$("btnStop").onclick = () => { if (Run.id) Run.stop(); else if (typeof Sim !== "undefined" && Sim.active) Sim.stop(); };
