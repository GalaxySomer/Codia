"use strict";

/* ================= JSON (Feature „json“): Farben, Prüfung mit genauer Stelle, F5 prüft und zeigt den Aufbau ================= */
const JsonLang = {
  // Fehlerstelle selbst suchen (die Meldungen der Browser nennen sie nicht immer): kleiner Prüfer nach der JSON-Grammatik
  where(t) {
    let i = 0;
    const fail = m => { throw { pos: i, msg: m }; };
    const ws = () => { while (i < t.length && " \t\n\r".includes(t[i])) i++; };
    const lit = w => { if (t.startsWith(w, i)) i += w.length; else fail("Unbekanntes Wort (erlaubt sind true, false, null, Zahlen, \"Texte\", [Listen] und {Objekte})"); };
    const str = () => {
      i++;
      while (i < t.length && t[i] !== '"') {
        if (t[i] === "\n") fail("Text ohne schließendes \" in der Zeile");
        if (t[i] === "\\") { i++; if (!'"\\/bfnrtu'.includes(t[i] || "")) fail("Ungültiges Zeichen nach \\"); }
        i++;
      }
      if (i >= t.length) fail("Text ohne schließendes \"");
      i++;
    };
    const num = () => { const m = /^-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?/.exec(t.slice(i)); if (!m) fail("Ungültige Zahl"); i += m[0].length; };
    const val = () => {
      ws();
      const c = t[i];
      if (c === "{") {
        i++; ws();
        if (t[i] === "}") { i++; return; }
        for (;;) {
          ws();
          if (t[i] === "}") fail("Komma nach dem letzten Eintrag ist in JSON nicht erlaubt");
          if (t[i] !== '"') fail(t[i] === "'" ? "Schlüssel brauchen doppelte Anführungszeichen \"…\"" : "Hier wird ein Schlüssel in \"…\" erwartet");
          str(); ws();
          if (t[i] !== ":") fail("Hier fehlt ein Doppelpunkt nach dem Schlüssel");
          i++; val(); ws();
          if (t[i] === ",") { i++; continue; }
          if (t[i] === "}") { i++; return; }
          fail(i >= t.length ? "Es fehlt eine schließende Klammer }" : "Hier fehlt ein Komma oder eine schließende Klammer }");
        }
      }
      if (c === "[") {
        i++; ws();
        if (t[i] === "]") { i++; return; }
        for (;;) {
          ws();
          if (t[i] === "]") fail("Komma nach dem letzten Eintrag ist in JSON nicht erlaubt");
          val(); ws();
          if (t[i] === ",") { i++; continue; }
          if (t[i] === "]") { i++; return; }
          fail(i >= t.length ? "Es fehlt eine schließende Klammer ]" : "Hier fehlt ein Komma oder eine schließende Klammer ]");
        }
      }
      if (c === '"') return str();
      if (c === "'") fail("Texte brauchen doppelte Anführungszeichen \"…\"");
      if (c === "-" || (c >= "0" && c <= "9")) return num();
      if (c === "t") return lit("true");
      if (c === "f") return lit("false");
      if (c === "n") return lit("null");
      fail(i >= t.length ? "Hier fehlt noch ein Wert" : "Unerwartetes Zeichen „" + c + "“");
    };
    try { val(); ws(); if (i < t.length) fail("Nach dem Ende kommt noch etwas"); return null; } catch (e) { if (e && e.pos != null) return e; throw e; }
  },
  error(text) {
    try { JSON.parse(text); return null; } catch (err) {
      const e = this.where(text) || { pos: text.length, msg: err.message };
      const before = text.slice(0, e.pos).split("\n"), line = before.length, col = before[before.length - 1].length;
      return { line, col, end: col + 1, message: "JSON-Fehler: " + e.msg + (Mode.pro ? "" : "\nPrüfe Kommas (keins nach dem letzten Eintrag), Anführungszeichen (nur \"…\") und Klammern.") };
    }
  },
  describe(v) {
    if (Array.isArray(v)) return "Liste mit " + v.length + " Einträgen";
    if (v && typeof v === "object") { const k = Object.keys(v); return "Objekt mit " + k.length + " Schlüsseln" + (k.length ? ": " + k.slice(0, 8).join(", ") + (k.length > 8 ? " …" : "") : ""); }
    return typeof v === "string" ? "Text" : typeof v === "number" ? "Zahl" : String(v);
  }
};
Langs.add({
  id: "json", name: "JSON", exts: ["json"], icon: "🧾", indent: 2,
  placeholder: "{ \"name\": \"Wert\" }",
  support: () => [window.CMLang["@codemirror/lang-json"].json()],
  lint(text) { if (!text.trim()) return []; const e = JsonLang.error(text); return e ? [e] : []; },
  format(t) { if (!t.trim()) return t; if (JsonLang.error(t)) throw new Error("Das JSON hat einen Fehler, siehe Probleme."); return JSON.stringify(JSON.parse(t), null, 2) + "\n"; },
  run(tab) {
    const t = Tabs.text(tab), e = JsonLang.error(t);
    Panel.open("console"); Out.head(tab.name);
    if (e) { Out.write(e.message.split("\n")[0] + " (Zeile " + e.line + ")\n", "err"); Ed.goto(e.line, e.col); return; }
    Out.write("✓ Gültiges JSON: " + JsonLang.describe(JSON.parse(t)) + "\n", "ok");
  }
});
