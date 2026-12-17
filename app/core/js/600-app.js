"use strict";

/* ================= App: Startseite, Statuszeile, Menüs, Tastenkürzel ================= */
const EXAMPLES = [
  { name: "hallo.py", title: "Hallo!", desc: "Eingabe und Ausgabe", src: 'name = input("Wie heißt du? ")\nalter = int(input("Wie alt bist du? "))\nprint("Hallo", name + "!")\nprint("In 10 Jahren bist du", alter + 10, "Jahre alt.")\n' },
  { name: "summe.py", title: "Summe von 1 bis n", desc: "for-Schleife Schritt für Schritt", src: 'n = 5\nsumme = 0\nfor i in range(1, n + 1):\n    summe = summe + i\n    print("i =", i, "→ summe =", summe)\nprint("Ergebnis:", summe)\n' },
  { name: "groesste_zahl.py", title: "Größte Zahl finden", desc: "Liste, Schleife und if", src: 'zahlen = [4, 17, 3, 25, 9]\ngroesste = zahlen[0]\nfor z in zahlen:\n    if z > groesste:\n        groesste = z\nprint("Die größte Zahl ist", groesste)\n' },
  { name: "zahlenraten.py", title: "Zahlen raten", desc: "while-Schleife mit Eingabe", src: 'import random\n\ngeheim = random.randint(1, 20)\nversuche = 0\ntipp = 0\nwhile tipp != geheim:\n    tipp = int(input("Dein Tipp (1–20): "))\n    versuche += 1\n    if tipp < geheim:\n        print("Zu klein!")\n    elif tipp > geheim:\n        print("Zu groß!")\nprint("Richtig! Du hast", versuche, "Versuche gebraucht.")\n' },
  { name: "fakultaet.py", title: "Fakultät (Rekursion)", desc: "Funktion, die sich selbst aufruft", src: 'def fakultaet(n):\n    if n <= 1:\n        return 1\n    return n * fakultaet(n - 1)\n\nergebnis = fakultaet(4)\nprint("4! =", ergebnis)\n' },
  { name: "sortieren.py", title: "Bubble Sort", desc: "Zwei Schleifen und Tauschen", src: 'liste = [5, 2, 8, 1, 4]\nn = len(liste)\nfor durchlauf in range(n - 1):\n    for i in range(n - 1 - durchlauf):\n        if liste[i] > liste[i + 1]:\n            liste[i], liste[i + 1] = liste[i + 1], liste[i]\nprint("Sortiert:", liste)\n' },
  { name: "fehler_finden.py", title: "Fehler finden", desc: "Die Simulation läuft bis zum Fehler", src: '# Wo genau geht es schief? Starte die Simulation (F6).\nwerte = [8, 4, 2, 1, 0]\ngesamt = 0\nfor w in werte:\n    anteil = 16 / w\n    gesamt += anteil\nprint("Gesamt:", gesamt)\n' },
  { name: "notenschnitt.py", title: "Notendurchschnitt", desc: "Funktion mit Rückgabewert", src: 'def durchschnitt(noten):\n    summe = 0\n    for note in noten:\n        summe += note\n    return summe / len(noten)\n\nmathe = [2, 1, 3, 2]\nschnitt = durchschnitt(mathe)\nprint("Schnitt:", round(schnitt, 2))\nif schnitt <= 2.0:\n    print("Sehr gut gemacht!")\nelse:\n    print("Weiter üben!")\n' }
];

const App = {
  syncWelcome() {
    const none = !Tabs.cur;
    $("welcome").hidden = !none;
    if (!none) return;
    const r = Files.root ? prefs.get("recent:" + Files.root.path, []) : [];
    $("recentHead").hidden = !r.length;
    $("recent").innerHTML = r.map(k => '<button class="rc" data-k="' + esc(k) + '"><span>' + iconOf(k) + "</span><span>" + esc(k.split("/").pop()) + "</span><small>" + esc(k.split("/").slice(0, -1).join("/") || Files.root.name) + "</small></button>").join("");
    Env.card();
  },
  status(state) {
    const t = Tabs.cur;
    document.body.classList.toggle("nofile", !t);
    $("stFile").textContent = t ? (t.kind === "file" ? t.parts.join("/") : t.kind === "skriva" ? "Python-Block aus " + (t.link.note || "Skriva") : t.name + " (nicht gespeichert)") : "";
    $("stLink").textContent = t && t.kind === "skriva" && !t.link.gone ? "↔ Live" : "";
    const s = state || (t && Ed.view.state);
    if (t && s) {
      const p = s.selection.main.head, l = s.doc.lineAt(p), sel = s.selection.main.to - s.selection.main.from;
      $("stPos").textContent = Mode.pro ? "Zl " + l.number + ", Sp " + (p - l.from + 1) + (sel ? " (" + sel + " ausgewählt)" : "") : "Zeile " + l.number;
    } else $("stPos").textContent = "";
  },
  async examples() {
    let pick = null;
    await ask("Beispiele für den Einstieg", [], "OK", { wide: true, noOk: true, cancel: "Schließen", html: '<div class="ex-grid">' + EXAMPLES.map((x, i) => '<button type="button" class="ex" data-i="' + i + '"><b>' + esc(x.title) + "</b><small>" + esc(x.desc) + "</small></button>").join("") + "</div>",
      onBody: (body, done) => body.querySelectorAll(".ex").forEach(b => b.onclick = () => { pick = EXAMPLES[+b.dataset.i]; done(null); }) });
    if (!pick) return;
    if (Files.root && HubFs) {
      let name = pick.name, n = 2;
      while (await Files.exists(["beispiele", name])) name = pick.name.replace(".py", "_" + n++ + ".py");
      try { await HubFs.mkdir(["beispiele"]); await Files.write(["beispiele", name], pick.src); } catch (e) { Tabs.newUntitled(pick.src, pick.name); return; }
      Files.open.add("beispiele"); prefs.set("open-dirs", [...Files.open]);
      await Files.refresh();
      await Tabs.openFile(["beispiele", name]);
    } else Tabs.newUntitled(pick.src, pick.name);
    toast("Tipp: Mit „Simulieren“ (F6) siehst du Schritt für Schritt, was passiert.", 4000);
  },
  // Strg+S: vorher formatieren, wenn das eingestellt ist (nicht beim automatischen Speichern, damit nichts beim Tippen springt)
  async save(tab = Tabs.cur) {
    if (tab && typeof Fmt !== "undefined") await Fmt.auto("speichern", tab);
    return Tabs.save(tab);
  },
  // Schriftgröße im Editor, getrennt für beide Versionen (Einsteiger etwas größer)
  fontSize() { return prefs.get("fs-" + Mode.o.modus, Mode.pro ? 13.5 : 15); },
  font(d) { const f = Math.max(11, Math.min(24, this.fontSize() + d)); prefs.set("fs-" + Mode.o.modus, f); document.documentElement.style.setProperty("--fs", f + "px"); if (Ed.view) Ed.view.requestMeasure(); }
};

/* Menü ⋯ */
$("btnMore").onclick = e => { e.stopPropagation(); $("moreMenu").classList.toggle("open"); };
document.addEventListener("mousedown", e => { if (!e.target.closest(".dd")) document.querySelectorAll(".drop.open:not(.ctx)").forEach(d => d.classList.remove("open")); });
$("moreMenu").onclick = e => {
  const b = e.target.closest("button"); if (!b) return;
  $("moreMenu").classList.remove("open");
  ({ new: () => Files.root ? Files.create() : Tabs.newUntitled(), save: () => App.save(), format: () => typeof Fmt !== "undefined" && Fmt.run(Tabs.cur), saveas: () => Tabs.saveAs(), examples: () => App.examples(), terminal: () => Panel.open("term"),
    palette: () => Palette.open(), settings: () => Mode.settings(), font: () => App.font(App.fontSize() >= 18 ? -5 : 1),
    reveal: () => Files.root && HubFs.reveal([]), folder: () => Files.pick() })[b.dataset.m]();
};
$("wlNew").onclick = () => Files.root ? Files.create() : Tabs.newUntitled();
$("wlExamples").onclick = () => App.examples();
$("wlPalette").onclick = () => Palette.open();
$("wlPkgs").onclick = () => typeof Pkg !== "undefined" && Pkg.open();
$("recent").onclick = e => { const b = e.target.closest(".rc"); if (b) Tabs.openFile(b.dataset.k.split("/")); };

/* Tastenkürzel */
document.addEventListener("keydown", e => {
  const mod = e.ctrlKey || e.metaKey;
  if (e.key === "F5" && typeof Dbg !== "undefined" && Dbg.key(e)) { e.preventDefault(); }
  else if ((e.key === "F10" || e.key === "F11") && typeof Dbg !== "undefined" && !(typeof Sim !== "undefined" && Sim.active) && Dbg.key(e)) { e.preventDefault(); }
  else if (e.key === "F5" && !e.shiftKey) { e.preventDefault(); Run.start(); }
  else if (e.key === "F5" && e.shiftKey) { e.preventDefault(); $("btnStop").click(); }
  else if (e.key === "F6" && typeof Sim !== "undefined") { e.preventDefault(); Sim.start(); }
  else if (mod && e.shiftKey && e.key.toLowerCase() === "p") { e.preventDefault(); if (Mode.pro) Palette.open(); }
  else if (mod && !e.shiftKey && e.key.toLowerCase() === "p" && Mode.pro) { e.preventDefault(); Palette.open("files"); }
  else if (mod && e.key.toLowerCase() === "g" && Mode.pro && Tabs.cur) { e.preventDefault(); Palette.open("line"); }
  else if (mod && e.key === "j" && Mode.pro) { e.preventDefault(); Panel.toggle(); }
  else if (mod && (e.key.toLowerCase() === "ö" || e.code === "Backquote") && typeof Term !== "undefined") { e.preventDefault(); Panel.open("term"); }
  else if (mod && e.key.toLowerCase() === "s") { e.preventDefault(); e.shiftKey ? Tabs.saveAs() : App.save(); }
  else if (e.shiftKey && e.altKey && e.key.toLowerCase() === "f" && typeof Fmt !== "undefined") { e.preventDefault(); Fmt.run(Tabs.cur); }
  else if (mod && e.key.toLowerCase() === "n") { e.preventDefault(); $("wlNew").click(); }
  else if (mod && e.key.toLowerCase() === "w") { e.preventDefault(); if (Tabs.cur) Tabs.close(Tabs.cur); }
  else if (mod && (e.key === "+" || e.key === "=")) { e.preventDefault(); App.font(1); }
  else if (mod && e.key === "-") { e.preventDefault(); App.font(-1); }
  else if (mod && e.key === "Enter") { e.preventDefault(); Run.start(); }
}, true);
// F10/F11 schickt der HUB als eigenes Ereignis (in der Simulation: nächster Schritt)
window.addEventListener("app-fkey", e => {
  const [k, sh] = String(e.detail).split("|");
  if ((k === "F10" || k === "F11") && typeof Sim !== "undefined" && Sim.active) Sim.step();
  else if ((k === "F10" || k === "F11") && typeof Dbg !== "undefined") Dbg.key({ key: k, shiftKey: sh === "1", ctrlKey: false, metaKey: false });
});
// Dateien speichern sich von selbst kurz nach dem Tippen (wie „Automatisch speichern“ in VS Code)
const autosave = debounce(() => { for (const t of Tabs.list) if (t.kind === "file" && t.dirty) Tabs.save(t); }, 1200);
window.addEventListener("beforeunload", () => autosave.flush());
window.addEventListener("focus", () => { if (Files.root) { Files.refresh(); Tabs.recheck(); Env.refresh(); } });
