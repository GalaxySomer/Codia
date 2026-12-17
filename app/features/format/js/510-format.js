"use strict";

/* ================= Code formatieren (Feature „format“) =================
   Python mit black (läuft lokal über den HUB, wird bei Bedarf in .venv installiert), HTML, CSS und JavaScript mit
   js-beautify (275-beautify.js), JSON eingebaut. Von Hand mit Umschalt+Alt+F, automatisch je nach Einstellung „Code formatieren“:
   beim Speichern mit Strg+S, beim Simulieren oder bei beidem. Das automatische Speichern beim Tippen formatiert nie. */
const FMT_SRC = (document.getElementById("codia_format") || {}).textContent || "";
const Fmt = {
  CHOICES: [["aus", "Aus"], ["speichern", "Beim Speichern"], ["simulieren", "Beim Simulieren"], ["beides", "Bei beidem"]],
  asked: false,
  // automatisch: ev = "speichern" oder "simulieren"
  async auto(ev, tab) {
    const w = Mode.o.format || "aus";
    if (w === "aus" || (w !== "beides" && w !== ev)) return false;
    return this.run(tab, true);
  },
  // Formatierer für die Datei: Funktion text → Promise<string>
  pick(tab) {
    const L = Langs.of(tab);
    if (L) return L.format ? t => Promise.resolve(L.format(t)) : null;
    if (Ed.isAsm(tab)) return null;
    if (tab.kind === "skriva" || isPyName(tab.name)) return t => this.python(t);
    return null;
  },
  async run(tab = Tabs.cur, quiet) {
    if (!tab) return false;
    // Python-Blöcke aus Skriva mit Texten darin: black würde die Textblöcke verschieben
    if (tab.kind === "skriva" && tab.texts && Object.keys(tab.texts).length) { if (!quiet) toast("Blöcke mit Texten aus Skriva werden nicht formatiert."); return false; }
    const f = this.pick(tab);
    if (!f) { if (!quiet) toast("Für diese Datei gibt es keinen Formatierer."); return false; }
    const text = Tabs.text(tab);
    let out;
    try { out = await f(text); } catch (e) { toast((quiet ? "Nicht formatiert: " : "Formatieren ging nicht: ") + e.message, 4500); return false; }
    if (out == null || Tabs.text(tab) !== text) return false;   // inzwischen weitergetippt
    if (out === text) { if (!quiet) toast("Schon ordentlich formatiert."); return true; }
    const st = Tabs.stateOf(tab), ch = Ed.replaceAll(st, out);
    if (ch) { if (tab === Tabs.cur) Ed.view.dispatch(Object.assign(ch, { userEvent: "format" })); else { tab.state = tab.state.update(ch).state; Tabs.changed(tab); } }
    if (!quiet) toast("Formatiert.");
    return true;
  },
  // Python: black lokal; fehlt es, einmal anbieten (Einsteiger: gleich installieren)
  async python(text) {
    if (!HubPy) throw new Error("Python formatiert Codia nur im HUB.");
    if (!Env.ready() && !await Env.ensure()) throw new Error("Python ist nicht eingerichtet.");
    let r = await this.black(text);
    if (r.missing) {
      if (this.asked && Mode.pro) throw new Error("black ist nicht installiert.");
      this.asked = true;
      if (Mode.pro && !await confirmDlg("black installieren?", "Zum Formatieren von Python nutzt Codia black. Es wird einmalig in die Umgebung (.venv) des Ordners installiert.", "Installieren")) throw new Error("black ist nicht installiert.");
      toast("black wird installiert …", 6000);
      const off = HubPy.onLog(t => Out.write(t, "info"));
      try { const x = await HubPy.pip("install", ["black"]); if (x && x.code) throw new Error("Installation von black fehlgeschlagen."); } finally { off(); }
      if (typeof Pkg !== "undefined" && Pkg.refresh) try { Pkg.refresh(); } catch (e) {}
      r = await this.black(text);
      if (r.missing) throw new Error("black ließ sich nicht laden.");
    }
    if (r.error) throw new Error(/Cannot parse/i.test(r.error) ? "Der Code hat einen Syntaxfehler (" + r.error.replace(/^Cannot parse[^:]*:\s*/, "Zeile ") + ")." : r.error);
    return r.code;
  },
  async black(text) {
    const r = await HubPy.run({ script: { name: "codia_format.py", src: FMT_SRC }, extra: { "code.py": text }, args: ["$TMP/code.py", "88"] });
    let out = "";
    await new Promise(res => { const off = HubPy.onEvent(ev => { if (ev.id !== r.id) return; if (ev.kind === "out") out += ev.text; if (ev.kind === "exit") { off(); res(); } }); });
    const line = out.split("\n").find(l => l.startsWith("\x1e"));
    if (!line) throw new Error("black hat nicht geantwortet.");
    return JSON.parse(line.slice(1));
  }
};
// Formatierer für die Web-Sprachen (die Sprach-Features fragen hier nach)
const WebFmt = {
  opts: { indent_size: 2, end_with_newline: true, preserve_newlines: true, max_preserve_newlines: 2 },
  html: t => window.Beautify.html(t, Object.assign({}, WebFmt.opts, { indent_inner_html: false, wrap_line_length: 0, extra_liners: [] })),
  css: t => window.Beautify.css(t, WebFmt.opts),
  js: t => window.Beautify.js(t, Object.assign({}, WebFmt.opts, { space_after_anon_function: true }))
};
