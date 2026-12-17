"use strict";

/* ================= Debuggen wie in VS Code (Feature „debug“) =================
   Haltepunkte links neben den Zeilennummern, „Debuggen“ (oder F5 im Bereich 🐞 Ausführen und Debuggen) startet.
   Am Haltepunkt: Fortsetzen (F5), Prozedurschritt / Step Over (F10), Einzelschritt / Step Into (F11), Rücksprung / Step Out (Umschalt+F11),
   Neu starten (Strg+Umschalt+F5), Beenden (Umschalt+F5). Links: Variablen, Überwachen (Watch), Aufrufliste und Haltepunkte.
   Python läuft lokal über den HUB mit data/codia_debug.py (bdb). */
const DBG_SRC = (document.getElementById("codia_debug") || {}).textContent || "";
const Dbg = {
  id: null, tab: null, paused: false, st: null, prev: {}, buf: "", watch: prefs.get("dbg-watch", []), open: new Set(["vars", "watch", "stack", "bps"]), exp: new Set(),
  side: $("dbgSide"), bar: $("dbgBar"),
  get active() { return !!this.id; },
  isPy(tab) { return tab && (tab.kind === "skriva" || isPyName(tab.name)); },

  /* ---------- Bereich links ein/aus ---------- */
  view(on) {
    on = on == null ? !document.body.classList.contains("dbg-view") : on;
    document.body.classList.toggle("dbg-view", on);
    prefs.set("dbg-view", on);
    if (on) { if (typeof Side !== "undefined" && Side.zu) Side.toggle(false); this.render(); }
  },

  /* ---------- Starten und Steuern ---------- */
  async start(o = {}) {
    const tab = o.tab || Tabs.cur;
    if (!tab) { toast("Öffne zuerst ein Python-Programm."); return; }
    if (!this.isPy(tab)) { toast("Debuggen geht mit Python-Programmen."); return; }
    if (this.id) await this.stop(true);
    if (typeof Sim !== "undefined" && Sim.active) Sim.stop();
    if (Run.busy) await Run.stop();
    if (!await Env.ensure()) return;
    if (tab.kind === "file" && tab.dirty) await Tabs.save(tab);
    const name = tab.kind === "file" && /\.pyw?$/i.test(tab.name) ? tab.name : "programm.py";
    const bps = Ed.bpLines(Tabs.stateOf(tab));
    this.tab = tab; this.paused = false; this.st = null; this.prev = {}; this.buf = ""; this.ended = false;
    this.view(true);
    Lint.clearRuntime(tab); Ed.mark(null); Ed.readOnly(true);
    Panel.open("console");
    Out.head((Mode.pro ? "Debuggen: " : "Debuggen – ") + name + (bps.length ? "" : Mode.pro ? "  (keine Haltepunkte)" : " (ohne Haltepunkt läuft es bis zum Ende – klicke links neben eine Zeilennummer)"));
    let r;
    try {
      r = await HubPy.run({ script: { name: "codia_debug.py", src: DBG_SRC }, extra: { [name]: Tabs.text(tab) }, args: ["$TMP/" + name, JSON.stringify(bps), o.first ? "stop" : "run"],
        cwd: tab.kind === "file" ? tab.parts.slice(0, -1) : [] });
    } catch (e) { Out.write(e.message + "\n", "err"); this.cleanup(); return; }
    this.id = r.id;
    document.body.classList.add("debugging");
    if (this.watch.length) this.cmd("w " + JSON.stringify(this.watch));
    this.ui();
  },
  cmd(c) { if (this.id) HubPy.input(this.id, "\x1f" + c + "\n"); },
  go(c) { if (!this.id || !this.paused) return; this.paused = false; Ed.mark(null); this.cmd(c); this.ui(); },
  cont() { this.go("c"); }, next() { this.go("n"); }, stepIn() { this.go("s"); }, stepOut() { this.go("r"); },
  async stop(quiet) {
    if (!this.id) return;
    const id = this.id; this.stopped = !quiet;
    await HubPy.stop(id);
  },
  async restart() { const tab = this.tab; await this.stop(true); setTimeout(() => this.start({ tab }), 150); },
  input(v) { if (this.id) { Out.write(v + "\n", "in"); HubPy.input(this.id, v + "\n"); $("inForm").hidden = true; } },
  cleanup() {
    this.id = null; this.paused = false;
    document.body.classList.remove("debugging");
    Ed.readOnly(false);
    if (!(this.st && this.st.reason === "exception")) Ed.mark(null);
    $("inForm").hidden = !Run.busy;
    this.ui(); this.render();
  },

  /* ---------- Meldungen vom Debugger ---------- */
  event(ev) {
    if (ev.id !== this.id) return;
    if (ev.kind === "out") {
      let s = this.buf + ev.text; this.buf = "";
      for (;;) {
        const a = s.indexOf("\x1e");
        if (a < 0) { if (s) Out.write(s, "out"); break; }
        if (a) Out.write(s.slice(0, a), "out");
        const b = s.indexOf("\n", a);
        if (b < 0) { this.buf = s.slice(a); break; }
        try { this.msg(JSON.parse(s.slice(a + 1, b))); } catch (e) { console.error(e); }
        s = s.slice(b + 1);
      }
    } else if (ev.kind === "err") Out.write(ev.text, "err");
    else if (ev.kind === "exit") {
      if (!this.ended) Out.write(this.stopped ? "■ Debuggen beendet\n" : "\n", "info");
      this.stopped = false;
      this.cleanup();
    }
  },
  msg(m) {
    if (m.t === "pause") {
      // geänderte Werte merken (wie VS Code: geänderte Variablen hervorheben)
      if (this.st) for (const g of [this.st.locals || [], this.st.globals || [], this.st.watch || []]) for (const v of g) this.prev[v.n] = v.v;
      this.st = m; this.paused = true;
      $("inForm").hidden = true;
      if (Tabs.cur !== this.tab && Tabs.list.includes(this.tab)) Tabs.show(this.tab);
      if (Tabs.cur === this.tab) {
        if (m.reason === "exception") Ed.mark(m.line, "err"); else Ed.mark(m.line, "dbg");
        Ed.goto(m.line);
      }
      if (m.reason === "exception" && m.exc) {
        Out.hint(m.exc.type, m.exc.msg, m.line, this.tab, null);
        if (!Mode.pro) toast("Fehler in Zeile " + m.line + ": Links unter Variablen siehst du die Werte in diesem Moment.", 5000);
      }
      this.view(true);
      this.ui(); this.render();
    } else if (m.t === "running") { this.paused = false; this.ui(); this.render(); }
    else if (m.t === "input") { $("inForm").hidden = false; $("inLine").placeholder = "Eingabe für input() und Enter drücken"; setTimeout(() => $("inLine").focus(), 30); }
    else if (m.t === "end") { this.ended = true; Out.write(m.code ? "✗ Mit Fehler beendet\n" : "✓ Fertig\n", m.code ? "info" : "ok"); }
  },

  /* ---------- Oberfläche ---------- */
  ui() {
    const on = !!this.id, p = this.paused;
    this.bar.hidden = !on;
    $("btnStop").disabled = !on && !Run.busy && !(typeof Sim !== "undefined" && Sim.active);
    if (!on) return;
    const st = this.st;
    const why = !p ? (Mode.pro ? "Läuft …" : "Programm läuft …") : st.reason === "exception" ? "Fehler in Zeile " + st.line : st.reason === "breakpoint" ? "Haltepunkt in Zeile " + st.line : "Angehalten in Zeile " + st.line;
    const b = (id, ic, title, en) => '<button class="db-b" data-a="' + id + '" title="' + title + '"' + (en ? "" : " disabled") + ">" + ic + "</button>";
    this.bar.innerHTML = '<span class="db-grip">🐞</span>' +
      b("cont", "▶", "Fortsetzen – Continue (F5)", p) + b("next", "⤼", "Prozedurschritt – Step Over (F10): nächste Zeile, Funktionen laufen ganz durch", p) +
      b("in", "⤓", "Einzelschritt – Step Into (F11): in die aufgerufene Funktion hineingehen", p) + b("out", "⤒", "Rücksprung – Step Out (Umschalt+F11): bis zum Ende der Funktion", p) +
      b("restart", "↻", "Neu starten (Strg+Umschalt+F5)", true) + b("stop", "■", "Beenden (Umschalt+F5)", true) +
      '<span class="db-why' + (p && st.reason === "exception" ? " e" : "") + '">' + esc(why) + "</span>";
  },
  val(v, key, chg) {
    const kid = v.c && v.c.length;
    const open = kid && this.exp.has(key);
    return '<div class="dv' + (chg ? " chg" : "") + (v.err ? " err" : "") + '"' + (kid ? ' data-x="' + esc(key) + '"' : "") + '><span class="dv-tw">' + (kid ? (open ? "▾" : "▸") : "") + "</span>" +
      '<span class="dv-n">' + esc(v.n) + '</span><span class="dv-eq">' + (v.err ? "" : ":") + '</span><span class="dv-v" title="' + esc((v.t ? v.t + " · " : "") + v.v) + '">' + esc(v.v) + "</span>" +
      (key.startsWith("w:") ? '<button class="ib sm dv-del" data-wdel="' + esc(v.n) + '" title="Entfernen">✕</button>' : "") + "</div>" +
      (open ? '<div class="dv-kids">' + v.c.map((c, i) => this.val(c, key + "/" + i, false)).join("") + "</div>" : "");
  },
  sec(id, title, body, extra) {
    const o = this.open.has(id);
    return '<div class="ds"><button class="ds-h" data-sec="' + id + '"><span>' + (o ? "▾" : "▸") + "</span>" + title + '<span class="spacer"></span>' + (extra || "") + "</button>" + (o ? '<div class="ds-b">' + body + "</div>" : "") + "</div>";
  },
  render() {
    if (this.side.hidden && !document.body.classList.contains("dbg-view")) return;
    const st = this.paused ? this.st : null, P = Mode.pro;
    const changed = v => st && this.prev[v.n] != null && this.prev[v.n] !== v.v;
    const vars = !st ? '<div class="ds-empty">' + (this.id ? "Läuft … Werte gibt es, sobald das Programm anhält." : "Starte das Debuggen, dann stehen hier die Variablen.") + "</div>"
      : (st.locals ? '<div class="ds-g">Lokal (' + esc(st.stack[st.sel] ? st.stack[st.sel].name : st.func) + ")</div>" + (st.locals.length ? st.locals.map(v => this.val(v, "l:" + v.n, changed(v))).join("") : '<div class="ds-empty">keine</div>') : "") +
        '<div class="ds-g">Global</div>' + (st.globals.length ? st.globals.map(v => this.val(v, "g:" + v.n, changed(v))).join("") : '<div class="ds-empty">noch keine</div>');
    const wv = st ? st.watch || [] : [];
    const watch = this.watch.map(w => { const v = wv.find(x => x.n === w); return this.val(v || { n: w, v: this.id ? "…" : "–" }, "w:" + w, v && changed(v)); }).join("") +
      '<form class="dw-add"><input id="dbgWatchIn" placeholder="Ausdruck hinzufügen, z. B. subtotal" spellcheck="false" autocomplete="off"></form>';
    const stack = st ? st.stack.map((f, i) => '<button class="dk' + (i === st.sel ? " on" : "") + '" data-f="' + i + '"><span>' + esc(f.name) + "</span><small>Zeile " + f.line + "</small></button>").join("") : '<div class="ds-empty">–</div>';
    const tab = this.tab && this.id ? this.tab : Tabs.cur;
    const bl = tab && this.isPy(tab) ? Ed.bpLines(Tabs.stateOf(tab)) : [];
    const bps = bl.length ? bl.map(l => '<div class="db-bp" data-l="' + l + '"><span class="cm-bp"></span><span>' + esc(tab.name) + "</span><small>Zeile " + l + '</small><button class="ib sm" data-bdel="' + l + '" title="Entfernen">✕</button></div>').join("")
      : '<div class="ds-empty">Klicke links neben eine Zeilennummer, um einen Haltepunkt zu setzen.</div>';
    const focusWatch = document.activeElement && document.activeElement.id === "dbgWatchIn";
    this.side.innerHTML = '<div class="ds-top"><b>' + (P ? "AUSFÜHREN UND DEBUGGEN" : "Debuggen") + "</b>" +
      (this.id ? "" : '<button class="btn sm primary" data-a="start">▶ Debuggen starten</button>') + "</div>" +
      this.sec("vars", P ? "Variablen" : "Variablen <small>(Variables)</small>", vars) +
      this.sec("watch", P ? "Überwachen" : "Überwachen <small>(Watch)</small>", watch, '<span class="ds-plus" data-a="addw" title="Ausdruck hinzufügen">＋</span>') +
      this.sec("stack", P ? "Aufrufliste" : "Aufrufliste <small>(Call Stack)</small>", stack) +
      this.sec("bps", P ? "Haltepunkte" : "Haltepunkte <small>(Breakpoints)</small>", bps);
    if (focusWatch) { const i = $("dbgWatchIn"); if (i) i.focus(); }
  },
  setWatch(list) { this.watch = list; prefs.set("dbg-watch", list); if (this.id) this.cmd("w " + JSON.stringify(list)); this.render(); },

  // Tasten: true, wenn der Debugger sie übernimmt
  key(e) {
    const k = e.key, mod = e.ctrlKey || e.metaKey;
    if (k === "F5") {
      if (mod && e.shiftKey) { if (this.id) { this.restart(); return true; } return false; }
      if (e.shiftKey) { if (this.id) { this.stop(); return true; } return false; }
      if (mod) return false;   // Strg+F5: ohne Debuggen ausführen
      if (this.id) { this.cont(); return true; }
      if (document.body.classList.contains("dbg-view") && this.isPy(Tabs.cur)) { this.start(); return true; }
      return false;
    }
    if (k === "F10" || k === "F11") {
      if (this.id) { if (k === "F10") this.next(); else if (e.shiftKey) this.stepOut(); else this.stepIn(); return true; }
      if (this.isPy(Tabs.cur) && !e.shiftKey) { this.start({ first: true }); return true; }   // wie VS Code: in der ersten Zeile anhalten
    }
    return false;
  }
};
if (HubPy) HubPy.onEvent(ev => Dbg.event(ev));
$("btnDbg").onclick = () => Dbg.start();
$("btnDbgView").onclick = () => Dbg.view();
$("btnStop").addEventListener("click", () => { if (Dbg.active) Dbg.stop(); });
Dbg.bar.addEventListener("click", e => {
  const b = e.target.closest("[data-a]"); if (!b) return;
  ({ cont: () => Dbg.cont(), next: () => Dbg.next(), in: () => Dbg.stepIn(), out: () => Dbg.stepOut(), restart: () => Dbg.restart(), stop: () => Dbg.stop() })[b.dataset.a]();
});
Dbg.side.addEventListener("click", e => {
  const t = e.target;
  const a = t.closest("[data-a]");
  if (a && a.dataset.a === "start") return Dbg.start();
  if (a && a.dataset.a === "addw") { e.stopPropagation(); Dbg.open.add("watch"); Dbg.render(); const i = $("dbgWatchIn"); if (i) i.focus(); return; }
  const wd = t.closest("[data-wdel]"); if (wd) return Dbg.setWatch(Dbg.watch.filter(w => w !== wd.dataset.wdel));
  const bd = t.closest("[data-bdel]"); if (bd) { const tab = Dbg.tab && Dbg.id ? Dbg.tab : Tabs.cur; if (tab === Tabs.cur) Ed.toggleBpLine(+bd.dataset.bdel); return; }
  const s = t.closest("[data-sec]"); if (s) { const id = s.dataset.sec; Dbg.open.has(id) ? Dbg.open.delete(id) : Dbg.open.add(id); return Dbg.render(); }
  const x = t.closest("[data-x]"); if (x) { const k = x.dataset.x; Dbg.exp.has(k) ? Dbg.exp.delete(k) : Dbg.exp.add(k); return Dbg.render(); }
  const f = t.closest("[data-f]"); if (f && Dbg.paused) { Dbg.cmd("f " + f.dataset.f); const fr = Dbg.st.stack[+f.dataset.f]; if (fr && Tabs.cur === Dbg.tab) Ed.goto(fr.line); return; }
  const bp = t.closest("[data-l]"); if (bp) Ed.goto(+bp.dataset.l);
});
Dbg.side.addEventListener("submit", e => {
  e.preventDefault();
  const i = $("dbgWatchIn"), v = i && i.value.trim();
  if (v && !Dbg.watch.includes(v)) Dbg.setWatch([...Dbg.watch, v]);
  else if (i) i.value = "";
  setTimeout(() => { const n = $("dbgWatchIn"); if (n) n.focus(); }, 0);
});
// Haltepunkte während des Debuggens an den Debugger geben, Liste links aktualisieren
Ed.onBp((tab, state) => { if (Dbg.id && tab === Dbg.tab) Dbg.cmd("b " + JSON.stringify(Ed.bpLines(state))); Dbg.render(); });
if (prefs.get("dbg-view", false)) Dbg.view(true);
