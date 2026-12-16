"use strict";

/* ================= KI-Assistent in Codia: Code schreiben, ausführen, Fehler erklären, Pakete ================= */
(() => {
  const numbered = t => t.split("\n").map((l, i) => String(i + 1).padStart(4) + "| " + l).join("\n");
  const tab = () => { if (!Tabs.cur) throw new Error("Es ist keine Datei geöffnet. Lege mit neue_datei eine an."); return Tabs.cur; };
  function setText(t, text) {
    const ch = Ed.replaceAll(Tabs.stateOf(t), text);
    if (!ch) return false;
    if (t === Tabs.cur) Ed.view.dispatch(ch);
    else { t.state = t.state.update(ch).state; Tabs.changed(t); if (t.kind === "file") autosave(); if (t.kind === "skriva" && typeof Link !== "undefined" && Link.changed) Link.changed(t); }
    return true;
  }
  const outText = () => ($("out") || Out.el || { textContent: "" }).textContent;
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  // auf das Ende eines Laufs warten (höchstens s Sekunden) und die neue Ausgabe zurückgeben
  async function waitRun(from, s) {
    const t0 = Date.now();
    while (Run.busy && Date.now() - t0 < s * 1000) await sleep(150);
    await sleep(200);
    const o = outText().slice(from);
    return (Run.busy ? "Das Programm läuft noch (wartet vielleicht auf eine Eingabe – eingabe_senden – oder läuft lange; stoppen mit programm_stoppen).\n" : "") +
      "Ausgabe:\n" + (o.length > 20000 ? "… " + o.slice(-20000) : o || "(keine)");
  }

  const T = [];
  const tool = (level, name, description, properties, required, run) => T.push({ level, name, description, schema: { type: "object", properties: properties || {}, required: required || [] }, run });
  tool("sehen", "code_lesen", "Liest den Code im aktiven Tab mit Zeilennummern.", {}, [], () => { const t = tab(); return t.name + "\n" + numbered(Tabs.text(t)); });
  tool("sehen", "tabs_liste", "Listet die offenen Tabs auf.", {}, [], () => Tabs.list.map(t => (t === Tabs.cur ? "* " : "  ") + t.name + " (" + (t.kind === "file" ? t.parts.join("/") : t.kind === "skriva" ? "live aus Skriva" : "nicht gespeichert") + ")").join("\n") || "(keine)");
  tool("sehen", "ausgabe_lesen", "Liest die Ausgabe der Konsole (letzter Lauf, Fehlermeldungen).", {}, [], () => { const o = outText(); return o.length > 20000 ? "… " + o.slice(-20000) : o || "(leer)"; });
  tool("dokument", "code_schreiben", "Ersetzt den ganzen Code im aktiven Tab.", { code: { type: "string" } }, ["code"], a => { setText(tab(), String(a.code)); KI.note("Code geändert"); return "Code ersetzt (" + String(a.code).split("\n").length + " Zeilen)."; });
  tool("dokument", "code_ersetzen", "Ändert eine Stelle im aktiven Tab: ersetzt „suchen“ (muss genau einmal vorkommen) durch „ersetzen“.", { suchen: { type: "string" }, ersetzen: { type: "string" } }, ["suchen", "ersetzen"], a => {
    const t = tab(), old = Tabs.text(t), n = a.suchen ? old.split(a.suchen).length - 1 : 0;
    if (n !== 1) throw new Error(n ? "Der Text kommt " + n + "-mal vor. Nimm mehr Umgebung dazu." : "Den Text gibt es im Code nicht.");
    setText(t, old.replace(a.suchen, () => a.ersetzen)); KI.note("Code geändert"); return "Geändert.";
  });
  tool("dokument", "neue_datei", "Legt eine neue Datei an und öffnet sie (im Ordner, sonst als ungespeicherter Tab). Pfad relativ zum Ordner, z. B. \"spiel/main.py\".", { pfad: { type: "string" }, code: { type: "string" } }, ["pfad", "code"], async a => {
    const p = String(a.pfad || "").split(/[\\/]+/).map(cleanName).filter(Boolean);
    if (!p.length) throw new Error("Pfad fehlt.");
    if (Files.root && HubFs) {
      if (await Files.exists(p)) throw new Error("„" + p.join("/") + "“ gibt es schon. Öffne die Datei und ändere sie, statt sie neu anzulegen.");
      if (p.length > 1) await HubFs.mkdir(p.slice(0, -1));
      await Files.write(p, String(a.code)); await Files.refresh(); await Tabs.openFile(p);
    } else Tabs.newUntitled(String(a.code), p[p.length - 1]);
    KI.note(p.join("/") + " angelegt"); KI.docChanged();
    return "Angelegt und geöffnet: " + p.join("/");
  });
  tool("dokument", "ausfuehren", "Führt das Programm im aktiven Tab aus (wie F5) und wartet höchstens „warten“ Sekunden (Standard 15) auf das Ende. Gibt die Ausgabe zurück.", { warten: { type: "integer" } }, [], async a => {
    const t = tab();
    if (Ed.isAsm && Ed.isAsm(t)) { Run.start(t); return "Assembler-Dateien laufen in Assemblix; die Datei wurde dort geöffnet."; }
    if (!HubPy) throw new Error("Ausführen geht nur in der Desktop-Version über den HUB.");
    const from = outText().length;
    await Run.start(t);
    return waitRun(from, Math.max(1, Math.min(120, a.warten || 15)));
  });
  tool("dokument", "eingabe_senden", "Schickt eine Zeile an das laufende Programm (für input()) und wartet kurz auf die Ausgabe.", { text: { type: "string" }, warten: { type: "integer" } }, ["text"], async a => {
    if (!Run.id) throw new Error("Es läuft gerade kein Programm.");
    const from = outText().length, v = String(a.text);
    Out.write(v + "\n", "in"); Run.logAdd("in", v + "\n"); HubPy.input(Run.id, v + "\n");
    return waitRun(from, Math.max(1, Math.min(60, a.warten || 5)));
  });
  tool("dokument", "programm_stoppen", "Hält das laufende Programm an.", {}, [], async () => { await Run.stop(); return "Angehalten."; });
  if (typeof Pkg !== "undefined") tool("ordner", "paket_installieren", "Installiert eine Python-Bibliothek mit pip in die Umgebung .venv des Ordners (z. B. \"numpy\" oder \"pandas==2.2.2\").", { name: { type: "string" } }, ["name"], async a => {
    const ok = await Pkg.install(String(a.name)); if (!ok) throw new Error("Installation fehlgeschlagen (siehe Pakete)."); KI.note("Paket " + a.name + " installiert"); return "Installiert: " + a.name;
  });
  tool("ordner", "datei_oeffnen", "Öffnet eine Datei aus dem Ordner als aktiven Tab.", { pfad: { type: "string" } }, ["pfad"], async a => {
    const p = String(a.pfad || "").split(/[\\/]+/).filter(Boolean);
    const t = await Tabs.openFile(p); if (!t) throw new Error("Konnte „" + a.pfad + "“ nicht öffnen."); KI.docChanged(); return "Geöffnet: " + p.join("/");
  });

  KI.register({
    app: "Codia", key: "codia",
    about: "Codia ist eine Python-IDE für Einsteiger und Programmierer. Programme laufen lokal mit echtem Python, Bibliotheken kommen über pip in die Umgebung .venv. " +
      "Erkläre verständlich, schreibe sauberen, lauffähigen Python-Code und teste ihn mit „ausfuehren“, wenn du etwas änderst. Bei Fehlern lies die Ausgabe und erkläre die Ursache.",
    hint: "Ich kann Code erklären, Fehler finden, Programme schreiben und ausführen.",
    doc: () => Tabs.cur ? Tabs.cur.name : null,
    view() {
      const t = Tabs.cur;
      if (!t) return "Keine Datei geöffnet." + (Files.root ? " Ordner: " + Files.root.name : "");
      const o = outText();
      return "Aktiver Tab: " + t.name + (t.kind === "skriva" ? " (live verbunden mit einem Python-Block in Skriva)" : "") + "\n" + numbered(Tabs.text(t)) +
        (o.trim() ? "\n\nLetzte Ausgabe der Konsole:\n" + (o.length > 4000 ? "… " + o.slice(-4000) : o) : "");
    },
    tools: T,
    snapshot: () => Tabs.cur ? { t: Tabs.cur, text: Tabs.text(Tabs.cur) } : null,
    restore(s) {
      if (!s) return;
      if (!Tabs.list.includes(s.t)) throw new Error("Der Tab ist nicht mehr offen.");
      if (Tabs.cur !== s.t) Tabs.show(s.t);
      setText(s.t, s.text);
    },
    files: KI.hubFiles(async (p, removed) => { await Files.refresh(); if (!removed && Tabs.byPath(p) && !Tabs.byPath(p).dirty && Tabs.recheck) await Tabs.recheck(); })
  });
})();
