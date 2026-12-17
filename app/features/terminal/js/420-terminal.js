"use strict";

/* ================= Terminal mit Bash =================
   Echte Bash, wenn es eine gibt (Git Bash unter Windows, sonst bash auf Linux/macOS), sonst die eingebaute Codia-Bash.
   Läuft als Python-Programm über den HUB (codia_shell.py, data), damit kein neuer HUB nötig ist. Jede Zeile geht über
   stdin hin, auf stderr kommen Steuerzeichen zurück: \x1e<code>\x1f<ordner>\x1e = Eingabeaufforderung, \x1c{json}\x1c = Antwort. */
const SHELL_SRC = (document.getElementById("codia_shell") || {}).textContent || "";
const Term = {
  id: null, root: null, cwd: null, shell: "", busy: false, started: false, hist: prefs.get("term-hist", []), hi: -1, draft: "",
  errBuf: "", line: null, sgr: {}, comp: null,
  el: $("termOut"), inp: $("termIn"),

  show() {
    if (!this.started) this.start();
    setTimeout(() => this.inp.focus(), 20);
  },
  async start(cwd) {
    if (this.id) return;
    this.started = true;
    if (!HubPy) { this.sys("Das Terminal braucht den HUB ab Version 2.5.0.\n", "err"); return; }
    if (!Files.root) { this.sys("Wähle zuerst einen Ordner, dann startet das Terminal dort.\n", "info"); this.started = false; return; }
    if (!await Env.ensure()) { this.sys("Ohne Python startet das Terminal nicht. Richte Python ein und klicke auf ↻.\n", "info"); this.started = false; return; }
    const args = [];
    if (prefs.get("term-mini", false)) args.push("--mini");
    if (cwd) args.push("--cwd", cwd);
    let r;
    try { r = await HubPy.run({ script: { name: "codia_shell.py", src: SHELL_SRC }, cwd: [], args }); }
    catch (e) { this.sys("Terminal ließ sich nicht starten: " + e.message + "\n", "err"); this.started = false; return; }
    this.id = r.id; this.rootPath = Files.root.path; this.busy = true; this.ui();
  },
  async stop() { if (this.id) { const id = this.id; this.id = null; await HubPy.stop(id); } },
  async restart() {
    const cwd = this.cwd;
    await this.stop();
    this.sys("\n— Terminal neu gestartet —\n", "info");
    this.started = false;
    await this.start(cwd);
  },
  // Ordner in Codia gewechselt: Terminal dort neu starten
  folderChanged() { if (this.id || this.started) { this.cwd = null; this.restart(); } },

  /* ---------- Ausgabe ---------- */
  event(ev) {
    if (ev.id !== this.id) return;
    if (ev.kind === "out") this.write(ev.text);
    else if (ev.kind === "err") this.errIn(ev.text);
    else if (ev.kind === "exit") {
      this.id = null; this.busy = false; this.started = false;
      this.sys("\n[Terminal beendet" + (ev.code ? " mit Code " + ev.code : "") + ". Enter startet es neu.]\n", "info");
      this.ui();
    }
  },
  errIn(t) {
    let s = this.errBuf + t, out = "";
    this.errBuf = "";
    for (;;) {
      const a = s.search(/[\x1c\x1e]/);
      if (a < 0) { out += s; break; }
      const c = s[a], b = s.indexOf(c, a + 1);
      out += s.slice(0, a);
      if (b < 0) { this.errBuf = s.slice(a); break; }
      const body = s.slice(a + 1, b);
      s = s.slice(b + 1);
      if (out) { this.write(out, "err"); out = ""; }
      if (c === "\x1e") this.prompt(body); else { try { this.msg(JSON.parse(body)); } catch (e) {} }
    }
    if (out) this.write(out, "err");
  },
  msg(m) {
    if (m.t === "hello") {
      this.root = m.root; this.shell = m.shell;
      $("termShell").textContent = m.shell === "bash" ? "bash" : "Codia-Bash";
      $("termShell").title = m.shell === "bash" ? "Echte Bash: " + m.exe : "Eingebaute Bash mit den gängigen Befehlen (help zeigt alle). Mit Git für Windows nutzt Codia die echte Bash.";
      if (!this.greeted) {
        this.greeted = true;
        this.sys(m.shell === "bash" ? "Bash im Ordner " + Files.root.name + ". clear leert, codia <datei> öffnet im Editor, Strg+C bricht ab.\n"
          : "Codia-Bash im Ordner " + Files.root.name + (prefs.get("term-mini", false) ? " (eingestellt, Klick auf „Codia-Bash“ sucht wieder die echte Bash)" : " (keine echte Bash gefunden, mit Git für Windows gibt es sie)") + ". help zeigt alle Befehle.\n", "info");
      }
    } else if (m.t === "comp" && this.comp) this.comp(m);
  },
  prompt(body) {
    const [code, cwd] = body.split("\x1f");
    this.cwd = cwd; this.lastCode = +code;
    this.busy = false;
    this.ui();
    refreshSoon();
  },
  // Ordner kurz zeigen: Ordner von Codia als Name, sonst ganzer Pfad
  short(p) {
    if (!p) return "";
    const r = this.root, sep = /\\/.test(p) ? "\\" : "/";
    if (r && (p === r || p.startsWith(r + sep))) return Files.root.name + p.slice(r.length).replace(/\\/g, "/");
    return p.replace(/\\/g, "/");
  },
  ui() {
    const pr = $("termPr");
    pr.textContent = !this.id ? "›" : this.busy ? "" : this.short(this.cwd) + (this.lastCode ? " [" + this.lastCode + "]" : "") + " $";
    pr.classList.toggle("bad", !!this.lastCode && !this.busy);
    this.inp.placeholder = !this.id ? (this.started ? "Terminal startet …" : "Enter drückt, um das Terminal zu starten") : this.busy ? "Eingabe für das laufende Programm" : "Befehl eingeben, z. B. ls oder python datei.py";
    $("term").classList.toggle("busy", !!this.id && this.busy);
  },
  sys(t, kind) { this.write(t, kind || "info", true); },
  // Text mit ANSI-Farben (SGR) und \r (Fortschrittsbalken) in Zeilen schreiben
  write(text, kind, plain) {
    const el = this.el;
    const atEnd = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
    if (!this.line) this.newLine();
    const parts = plain ? [text] : String(text).split(/(\x1b\[[0-9;?]*[A-Za-z]|\x1b\][^\x07]*\x07|\r\n|\r|\n)/);
    for (const p of parts) {
      if (!p) continue;
      if (p === "\n" || p === "\r\n") { this.newLine(); continue; }
      if (p === "\r") { this.line.textContent = ""; continue; }
      if (p[0] === "\x1b") { const m = /^\x1b\[([0-9;]*)m$/.exec(p); if (m) this.applySgr(m[1]); continue; }
      if (plain && p.includes("\n")) { p.split("\n").forEach((x, i) => { if (i) this.newLine(); if (x) this.span(x, kind); }); continue; }
      this.span(p.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, ""), kind);
    }
    while (el.childElementCount > 5000) el.firstChild.remove();
    if (atEnd) el.scrollTop = el.scrollHeight;
  },
  newLine() { const d = document.createElement("div"); d.className = "tl"; this.el.appendChild(d); this.line = d; },
  span(t, kind) {
    if (!t) return;
    const s = document.createElement("span");
    const c = [];
    if (kind && kind !== "out") c.push("t-" + kind);
    if (this.sgr.fg != null) c.push("a-" + this.sgr.fg);
    if (this.sgr.b) c.push("a-b");
    if (this.sgr.u) c.push("a-u");
    if (c.length) s.className = c.join(" ");
    s.textContent = t;
    this.line.appendChild(s);
  },
  applySgr(codes) {
    for (const x of (codes || "0").split(";").map(Number)) {
      if (x === 0) this.sgr = {};
      else if (x === 1) this.sgr.b = true;
      else if (x === 4) this.sgr.u = true;
      else if (x === 22) this.sgr.b = false;
      else if (x === 39) this.sgr.fg = null;
      else if (x >= 30 && x <= 37) this.sgr.fg = x - 30;
      else if (x >= 90 && x <= 97) this.sgr.fg = x - 90 + 8;
    }
  },
  clear() { this.el.innerHTML = ""; this.line = null; },

  /* ---------- Eingabe ---------- */
  async submit() {
    const v = this.inp.value;
    this.inp.value = ""; this.hi = -1;
    if (!this.id) {
      if (!this.started) { this.started = false; await this.start(this.cwd); }
      if (!v.trim()) return;
      // erste Zeile nachreichen, sobald das Terminal läuft
      for (let i = 0; i < 50 && this.busy; i++) await new Promise(r => setTimeout(r, 100));
      if (!this.id) return;
    }
    const cmd = v.trim();
    if (this.busy) { this.write(v + "\n", "in", true); HubPy.input(this.id, v + "\n"); return; }
    this.write((this.short(this.cwd) + " $ "), "pr", true); this.write(v + "\n", "cmd", true);
    if (cmd && this.hist[this.hist.length - 1] !== v) { this.hist.push(v); if (this.hist.length > 300) this.hist.shift(); prefs.set("term-hist", this.hist); }
    if (cmd === "clear" || cmd === "cls") { this.clear(); this.lastCode = 0; this.ui(); return; }
    const m = /^(?:codia|code)\s+(.+)$/.exec(cmd);
    if (m) { this.lastCode = 0; this.ui(); this.openInEditor(m[1].trim().replace(/^["']|["']$/g, "")); return; }
    this.busy = true; this.ui();
    HubPy.input(this.id, v + "\n");
  },
  // codia datei.py: Datei im Editor öffnen (legt sie an, wenn es sie nicht gibt)
  async openInEditor(name) {
    const sep = /\\/.test(this.root || "") ? "\\" : "/";
    const isAbs = /^([a-zA-Z]:[\\/]|\/)/.test(name);
    let full = isAbs ? name : (this.cwd || this.root) + sep + name;
    const parts = [];
    for (const x of full.split(/[\\/]+/)) { if (!x || x === ".") continue; if (x === "..") parts.pop(); else parts.push(x); }
    const rootParts = (this.root || "").split(/[\\/]+/).filter(Boolean);
    const same = (a, b) => sep === "\\" ? a.toLowerCase() === b.toLowerCase() : a === b;
    if (!this.root || parts.length <= rootParts.length || !rootParts.every((x, i) => same(x, parts[i]))) { this.sys("codia: Nur Dateien im Ordner " + Files.root.name + " lassen sich im Editor öffnen.\n", "err"); return; }
    const rel = parts.slice(rootParts.length);
    try {
      if (!await Files.exists(rel)) await Files.write(rel, "");
      await Files.refresh();
      await Tabs.openFile(rel);
    } catch (e) { this.sys("codia: " + e.message + "\n", "err"); }
  },
  key(e) {
    const mod = e.ctrlKey || e.metaKey;
    if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      if (!this.hist.length || this.busy) return;
      e.preventDefault();
      if (this.hi < 0) { this.draft = this.inp.value; this.hi = this.hist.length; }
      this.hi = Math.max(0, Math.min(this.hist.length, this.hi + (e.key === "ArrowUp" ? -1 : 1)));
      this.inp.value = this.hi === this.hist.length ? this.draft : this.hist[this.hi];
      const n = this.inp.value.length; setTimeout(() => this.inp.setSelectionRange(n, n));
    } else if (e.key === "Tab") {
      e.preventDefault();
      if (this.id && !this.busy) this.complete();
    } else if (mod && e.key.toLowerCase() === "c" && this.inp.selectionStart === this.inp.selectionEnd && !e.shiftKey) {
      e.preventDefault();
      this.interrupt();
    } else if (mod && e.key.toLowerCase() === "l") { e.preventDefault(); this.clear(); }
    else if (e.key === "Escape") { this.inp.value = ""; this.hi = -1; }
  },
  interrupt() {
    if (!this.id) return;
    this.write((this.busy ? "" : this.short(this.cwd) + " $ " + this.inp.value) + "^C\n", "info", true);
    this.inp.value = "";
    if (this.busy) HubPy.input(this.id, "\x1fint\n");
  },
  // Tab: Datei- und Befehlsnamen vervollständigen (fragt das Shell-Skript im aktuellen Ordner)
  complete() {
    const v = this.inp.value, pos = this.inp.selectionStart, before = v.slice(0, pos);
    const word = /[^\s"'|;&<>]*$/.exec(before)[0];
    this.comp = m => {
      this.comp = null;
      if (this.inp.value !== v) return;
      const list = m.list || [];
      if (!list.length) return;
      let common = list[0];
      for (const x of list) while (!x.toLowerCase().startsWith(common.toLowerCase())) common = common.slice(0, -1);
      if (list.length === 1 && !common.endsWith("/")) common += " ";
      if (common.length > word.length) {
        this.inp.value = before.slice(0, pos - word.length) + common + v.slice(pos);
        const n = pos - word.length + common.length; this.inp.setSelectionRange(n, n);
      } else if (list.length > 1) {
        this.write(this.short(this.cwd) + " $ " + v + "\n", "pr", true);
        this.write(list.slice(0, 80).join("   ") + (list.length > 80 ? "   …" : "") + "\n", "info", true);
      }
    };
    HubPy.input(this.id, "\x1fcomp\x1f" + word + "\x1f" + before + "\n");
  }
};
const refreshSoon = debounce(() => { if (Files.root) Files.refresh(); }, 400);
if (HubPy) HubPy.onEvent(ev => Term.event(ev));
$("termForm").onsubmit = e => { e.preventDefault(); Term.submit(); };
Term.inp.addEventListener("keydown", e => Term.key(e));
$("term").addEventListener("mouseup", e => { if (!e.target.closest("button") && !getSelection().toString()) Term.inp.focus(); });
$("btnTermRestart").onclick = () => Term.restart();
$("termShell").onclick = async () => {
  const mini = !prefs.get("term-mini", false);
  const ok = await confirmDlg(mini ? "Codia-Bash benutzen?" : "Echte Bash suchen?", mini
    ? "Das Terminal nutzt dann immer die eingebaute Codia-Bash, auch wenn es eine echte Bash gibt."
    : "Das Terminal sucht wieder nach einer echten Bash (Git Bash unter Windows) und nutzt sie, wenn es eine gibt.", "Umstellen");
  if (!ok) return;
  prefs.set("term-mini", mini);
  Term.restart();
};
