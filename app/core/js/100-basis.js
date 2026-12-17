"use strict";

/* ================= Grundlagen: Hilfsfunktionen, Meldungen, Einstellungen ================= */
const $ = id => document.getElementById(id);
function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])); }
const HAS = id => !!(window.MS_APP && window.MS_APP.features && window.MS_APP.features.includes(id));
const feat = name => { try { return (0, eval)("typeof " + name) !== "undefined"; } catch (e) { return false; } };
// Brücken zum HUB (nur in der Desktop-Version)
const Hub = window.hubLink || null;
const HubFs = window.hubFs || null;
const HubPy = window.hubPy || null;
const debounce = (fn, ms) => { let t = 0; const d = (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; d.flush = (...a) => { clearTimeout(t); fn(...a); }; return d; };

let toastT = 0;
function toast(t, ms) {
  const el = $("toast");
  el.textContent = t; el.classList.add("show");
  clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove("show"), ms || 2600);
}
const prefs = {
  get(k, d) { try { const v = JSON.parse(localStorage.getItem("codia-" + k)); return v == null ? d : v; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem("codia-" + k, JSON.stringify(v)); } catch (e) {} }
};

/* Eigener Dialog: Felder abfragen (fields leer = nur bestätigen) */
function ask(title, fields, okLabel, opts = {}) {
  return new Promise(res => {
    const d = $("dlg"), body = $("dlgBody");
    $("dlgTitle").textContent = title;
    $("dlgOk").textContent = okLabel || "OK";
    $("dlgOk").className = "btn " + (opts.danger ? "danger" : "primary");
    $("dlgOk").hidden = !!opts.noOk;
    $("dlgCancel").textContent = opts.cancel || "Abbrechen";
    $("dlgBox").classList.toggle("wide", !!opts.wide);
    body.innerHTML = (opts.text ? '<p class="dlg-text">' + opts.text + "</p>" : "") + (opts.html || "") + fields.map((f, i) => '<label class="ip-f">' + esc(f.label || "") +
      '<input class="in" data-f="' + i + '" spellcheck="false"></label>').join("");
    fields.forEach((f, i) => { const e = body.querySelector('[data-f="' + i + '"]'); e.value = f.value == null ? "" : f.value; if (f.placeholder) e.placeholder = f.placeholder; });
    d.hidden = false;
    const first = body.querySelector("[data-f]");
    setTimeout(() => { if (first) { first.focus(); const v = first.value, dot = v.lastIndexOf("."); first.setSelectionRange(0, dot > 0 ? dot : v.length); } else $("dlgOk").focus(); }, 20);
    const done = v => { d.hidden = true; $("dlgBox").onsubmit = null; $("dlgCancel").onclick = null; d.onkeydown = null; res(v); };
    $("dlgBox").onsubmit = e => { e.preventDefault(); done(fields.length ? fields.map((f, i) => body.querySelector('[data-f="' + i + '"]').value) : true); };
    $("dlgCancel").onclick = () => done(null);
    d.onkeydown = e => { if (e.key === "Escape") done(null); };
    if (opts.onBody) opts.onBody(body, done);
  });
}
const confirmDlg = (title, text, ok, danger) => ask(title, [], ok || "OK", { text: esc(text), danger });

/* Fehlermeldungen von Python für Anfänger erklärt */
const ERR_HELP = {
  ZeroDivisionError: "Hier wird durch 0 geteilt. Prüfe, welchen Wert der Teiler (rechts von / oder %) gerade hat.",
  NameError: "Ein Name (Variable oder Funktion) ist hier noch nicht bekannt. Tippfehler? Oder wird die Variable erst später festgelegt?",
  TypeError: "Ein Wert hat den falschen Typ, z. B. Text + Zahl. Mit int(…), float(…) oder str(…) lässt sich umwandeln.",
  ValueError: "Der Typ stimmt, aber der Wert passt nicht – z. B. int(\"abc\"). Prüfe die Eingabe.",
  IndexError: "Die Liste hat an dieser Stelle kein Element. Denk daran: Die Zählung beginnt bei 0, das letzte Element ist len(liste) - 1.",
  KeyError: "Diesen Schlüssel gibt es im Wörterbuch (dict) nicht. Mit .get(schlüssel) gibt es stattdessen None.",
  AttributeError: "Dieses Objekt hat die Eigenschaft oder Methode nicht. Tippfehler, oder ist der Wert z. B. None?",
  IndentationError: "Die Einrückung stimmt nicht. Alles, was zu if, for, while oder def gehört, muss gleich weit eingerückt sein (4 Leerzeichen).",
  TabError: "Tabs und Leerzeichen sind gemischt. Am besten nur Leerzeichen benutzen.",
  SyntaxError: "Python versteht die Zeile nicht. Häufig fehlt ein Doppelpunkt, eine Klammer oder ein Anführungszeichen.",
  ModuleNotFoundError: "Diese Bibliothek ist nicht installiert. Unter 📦 Pakete kannst du sie mit einem Klick installieren.",
  ImportError: "Der Import hat nicht geklappt. Ist die Bibliothek installiert und stimmt der Name?",
  FileNotFoundError: "Die Datei gibt es nicht. Prüfe Namen und Ordner (gesucht wird im Ordner des Skripts).",
  RecursionError: "Eine Funktion ruft sich immer wieder selbst auf und hört nicht auf. Fehlt eine Abbruchbedingung?",
  UnboundLocalError: "Die Variable wird in der Funktion benutzt, bevor sie dort einen Wert bekommt. Für eine globale Variable hilft global name.",
  KeyboardInterrupt: "Das Programm wurde angehalten.",
  UnicodeDecodeError: "Die Datei hat eine andere Zeichenkodierung. Versuch open(…, encoding=\"utf-8\") oder \"latin-1\".",
  AssertionError: "Eine assert-Bedingung war falsch.",
  OverflowError: "Die Zahl ist zu groß für diese Rechnung.",
  StopIteration: "Ein Iterator hat keine Elemente mehr.",
  PermissionError: "Kein Zugriff auf die Datei. Ist sie vielleicht in einem anderen Programm geöffnet?"
};
const ERR_DE = { ZeroDivisionError: "Division durch null", NameError: "Unbekannter Name", TypeError: "Falscher Typ", ValueError: "Ungültiger Wert", IndexError: "Index außerhalb der Liste",
  KeyError: "Schlüssel fehlt", AttributeError: "Eigenschaft fehlt", IndentationError: "Einrückungsfehler", SyntaxError: "Syntaxfehler", ModuleNotFoundError: "Bibliothek fehlt",
  FileNotFoundError: "Datei nicht gefunden", RecursionError: "Endlose Rekursion", UnboundLocalError: "Variable noch ohne Wert", TabError: "Tabs und Leerzeichen gemischt" };
function errHelp(type, msg) {
  let h = ERR_HELP[type] || "";
  if (type === "ModuleNotFoundError") { const m = /No module named '([^'.]+)/.exec(msg || ""); if (m) h = "Die Bibliothek „" + m[1] + "“ ist nicht installiert. Unter 📦 Pakete kannst du sie mit einem Klick installieren."; }
  if (type === "NameError") { const m = /name '([^']+)' is not defined/.exec(msg || ""); if (m) h = "„" + m[1] + "“ ist hier noch nicht bekannt. Tippfehler, oder bekommt die Variable erst später einen Wert?"; }
  return h;
}

/* Dateinamen */
const extOf = n => (/\.([^.\/]+)$/.exec(n) || [])[1] ? /\.([^.\/]+)$/.exec(n)[1].toLowerCase() : "";
const TEXT_EXT = new Set(["py", "pyw", "asm", "s", "inc", "hex", "txt", "csv", "json", "md", "ini", "cfg", "toml", "yaml", "yml", "xml", "html", "css", "js", "log", "tsv", "sql"]);
const ICON = { py: "🐍", pyw: "🐍", asm: "⚙", s: "⚙", inc: "🧩", hex: "🔢", txt: "📄", csv: "📊", tsv: "📊", json: "🧾", md: "📝", png: "🖼", jpg: "🖼", jpeg: "🖼", gif: "🖼", svg: "🖼", pdf: "📕", mitschrift: "📒", skriva: "📒", xlsx: "📊", docx: "📃" };
const iconOf = n => ICON[extOf(n)] || "📄";
/* Weitere Sprachen aus Features (HTML, CSS, JavaScript, JSON). Eine Sprache meldet sich mit Langs.add an:
   { id, name, exts, icon, indent, support() → CodeMirror-Erweiterungen, placeholder, lint(text, state) → [{ line, col, end, message }],
     run(tab) für F5, format(text) → formatierter Text oder null, edited(tab) nach jeder Änderung } */
const Langs = {
  list: [],
  add(l) { this.list.push(l); for (const e of l.exts) { TEXT_EXT.add(e); if (l.icon) ICON[e] = l.icon; } },
  of(tab) { const e = extOf((tab && tab.name) || ""); return e ? this.list.find(l => l.exts.includes(e)) || null : null; },
  edited(tab) { for (const l of this.list) if (l.edited) try { l.edited(tab); } catch (e) { console.error(e); } },
  // Fehlerknoten im Syntaxbaum (für Sprachen ohne eigenen Prüfer): erste Stellen mit Zeile und Zeichen
  treeErrors(state, label, max = 8) {
    const C = window.CM, tree = C.ensureSyntaxTree(state, state.doc.length, 300) || C.syntaxTree(state), out = [];
    tree.iterate({ enter: n => {
      if (out.length >= max) return false;
      if (!n.type.isError) return;
      const l = state.doc.lineAt(n.from);
      if (out.some(x => x.line === l.number)) return;
      out.push({ line: l.number, col: n.from - l.from, end: Math.max(n.from - l.from + 1, Math.min(n.to, l.to) - l.from), message: label || "Syntaxfehler" });
    } });
    return out;
  }
};
// Python-Datei? (auch neue Dateien ohne Endung)
const isPyName = n => { const e = extOf(n || ""); return !e || e === "py" || e === "pyw"; };
const cleanName = n => String(n || "").trim().replace(/[<>:"|?*\\/\u0000-\u001f]/g, "_").replace(/^\.+/, "");
