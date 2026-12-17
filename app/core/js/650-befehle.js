"use strict";

/* ================= Befehlspalette (Programmierer-Version) =================
   Strg+Umschalt+P: alle Befehle, Strg+P: Datei öffnen, Strg+G: zu Zeile. */
const Palette = {
  el: $("pal"), mode: "cmd", items: [], sel: 0, files: null,
  commands() {
    const P = typeof Pkg !== "undefined", S = typeof Sim !== "undefined";
    return [
      ["Ausführen", "F5", () => Run.start()],
      typeof AvrBridge !== "undefined" && ["Assembler: in Assemblix simulieren", "F5", () => AvrBridge.open(Tabs.cur, "simulate")],
      typeof AvrBridge !== "undefined" && ["Assembler: auf den Arduino laden (Assemblix)", "", () => AvrBridge.open(Tabs.cur, "upload")],
      typeof AvrBridge !== "undefined" && ["Neue Assembler-Datei (Arduino)", "", () => AvrBridge.newFile()],
      S && ["Simulation starten (Ablaufdiagramm)", "F6", () => Sim.start()],
      ["Anhalten", "Umschalt+F5", () => $("btnStop").click()],
      ["Neue Datei", "Strg+N", () => $("wlNew").click()],
      ["Datei öffnen …", "Strg+P", () => this.open("files")],
      ["Gehe zu Zeile …", "Strg+G", () => this.open("line")],
      ["Speichern", "Strg+S", () => App.save()],
      typeof Fmt !== "undefined" && ["Code formatieren", "Umschalt+Alt+F", () => Fmt.run(Tabs.cur)],
      ["Speichern unter …", "Strg+Umschalt+S", () => Tabs.saveAs()],
      ["Editor schließen", "Strg+W", () => Tabs.cur && Tabs.close(Tabs.cur)],
      ["Unteren Bereich ein-/ausblenden", "Strg+J", () => Panel.toggle()],
      ["Probleme anzeigen", "", () => Panel.open("problems")],
      ["Ausgabe leeren", "", () => Out.clear()],
      typeof Term !== "undefined" && ["Terminal öffnen (Bash)", "Strg+Ö", () => Panel.open("term")],
      typeof Term !== "undefined" && ["Terminal neu starten", "", () => { Panel.open("term"); Term.restart(); }],
      P && ["Pakete: Verwalten", "", () => Pkg.open()],
      P && ["Pakete: Installieren …", "", () => Pkg.open(null, "search")],
      P && ["Pakete: Veraltete anzeigen", "", () => Pkg.open(null, "outdated")],
      P && ["Pakete: requirements.txt installieren", "", () => Pkg.requirements()],
      P && ["Pakete: requirements.txt schreiben (pip freeze)", "", () => Pkg.freeze()],
      ["Python: Umgebung neu einlesen", "", () => Env.refresh().then(() => toast(Env.label()))],
      ["Python: Umgebungsordner zeigen", "", () => HubPy && HubPy.revealEnv()],
      ["Schrift größer", "Strg++", () => App.font(1)],
      ["Schrift kleiner", "Strg+-", () => App.font(-1)],
      ["Version, Farben und Farbschema einstellen …", "", () => Mode.settings()],
      ...THEMES.map(t => ["Farbschema: " + t.name, Mode.o.theme === t.id ? "aktiv" : "", () => Mode.setTheme(t.id)]),
      ["Beispiele", "", () => App.examples()],
      ["Ordner im Explorer zeigen", "", () => Files.root && HubFs.reveal([])],
      ["Anderen Ordner wählen …", "", () => Files.pick()]
    ].filter(Boolean);
  },
  async open(mode = "cmd") {
    this.mode = mode;
    this.el.hidden = false;
    const inp = $("palIn");
    inp.value = mode === "line" ? ":" : mode === "cmd" ? ">" : "";
    inp.placeholder = mode === "files" ? "Dateiname eingeben …" : "";
    if (mode === "files") this.files = await this.allFiles();
    this.render();
    inp.focus();
  },
  close() { this.el.hidden = true; if (Ed.view && Tabs.cur) Ed.view.focus(); },
  async allFiles() {
    if (!Files.root || !HubFs) return [];
    const out = [], walk = async (parts, depth) => {
      if (depth > 6 || out.length > 3000) return;
      let list = [];
      try { list = await HubFs.list(parts); } catch (e) { return; }
      for (const e of list) {
        if (e.name.startsWith(".") || e.name === "__pycache__" || e.name === "node_modules") continue;
        if (e.kind === "dir") await walk([...parts, e.name], depth + 1);
        else if (TEXT_EXT.has(extOf(e.name))) out.push([...parts, e.name]);
      }
    };
    await walk([], 0);
    return out;
  },
  render() {
    const v = $("palIn").value;
    if (v.startsWith(">")) this.mode = "cmd"; else if (v.startsWith(":")) this.mode = "line"; else if (this.mode !== "files") { this.mode = "files"; this.allFiles().then(f => { this.files = f; this.render(); }); }
    const q = v.replace(/^[>:]/, "").trim().toLowerCase();
    if (this.mode === "line") {
      const n = Tabs.cur ? Ed.view.state.doc.lines : 0;
      this.items = Tabs.cur ? [["Gehe zu Zeile " + (parseInt(q) || "…") + " (1–" + n + ")", "", () => { if (parseInt(q)) Ed.goto(parseInt(q)); }]] : [["Keine Datei offen", "", () => {}]];
    } else if (this.mode === "files") {
      const f = (this.files || []).map(p => [p[p.length - 1], p.slice(0, -1).join("/"), () => Tabs.openFile(p)]);
      this.items = (q ? f.filter(x => (x[1] + "/" + x[0]).toLowerCase().includes(q)).sort((a, b) => a[0].toLowerCase().indexOf(q) - b[0].toLowerCase().indexOf(q)) : f).slice(0, 60);
    } else {
      const words = q.split(/\s+/).filter(Boolean);
      this.items = this.commands().filter(c => words.every(w => c[0].toLowerCase().includes(w)));
    }
    this.sel = Math.min(this.sel, Math.max(0, this.items.length - 1));
    $("palList").innerHTML = this.items.length ? this.items.map((c, i) => '<button class="pal-i' + (i === this.sel ? " on" : "") + '" data-i="' + i + '"><span>' + esc(c[0]) + "</span><small>" + esc(c[1]) + "</small></button>").join("")
      : '<div class="pal-none">Nichts gefunden</div>';
  },
  pick(i) { const c = this.items[i]; this.close(); if (c) c[2](); }
};
$("palIn").oninput = () => { Palette.sel = 0; Palette.render(); };
$("palIn").onkeydown = e => {
  if (e.key === "Escape") { e.preventDefault(); Palette.close(); }
  else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
    e.preventDefault();
    Palette.sel = (Palette.sel + (e.key === "ArrowDown" ? 1 : -1) + Palette.items.length) % Math.max(1, Palette.items.length);
    Palette.render();
    const on = $("palList").querySelector(".on"); if (on) on.scrollIntoView({ block: "nearest" });
  } else if (e.key === "Enter") { e.preventDefault(); Palette.pick(Palette.sel); }
};
$("palList").onclick = e => { const b = e.target.closest(".pal-i"); if (b) Palette.pick(+b.dataset.i); };
Palette.el.onmousedown = e => { if (e.target === Palette.el) Palette.close(); };
