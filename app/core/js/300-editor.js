"use strict";

/* ================= Editor (CodeMirror 6) und Tabs ================= */
const Ed = (() => {
  const C = window.CM;
  const t = C.tags;
  // Farben über CSS-Klassen, damit helles und dunkles Design dieselben Regeln nutzen
  const hl = C.HighlightStyle.define([
    { tag: [t.keyword, t.controlKeyword, t.operatorKeyword, t.definitionKeyword, t.moduleKeyword], class: "tk-kw" },
    { tag: [t.string, t.special(t.string)], class: "tk-str" },
    { tag: [t.number, t.bool, t.null], class: "tk-num" },
    { tag: t.comment, class: "tk-com" },
    { tag: [t.function(t.variableName), t.function(t.propertyName)], class: "tk-fn" },
    { tag: t.definition(t.function(t.variableName)), class: "tk-def" },
    { tag: [t.className, t.definition(t.className)], class: "tk-cls" },
    { tag: [t.standard(t.variableName), t.self], class: "tk-std" },
    { tag: t.propertyName, class: "tk-prop" },
    { tag: t.labelName, class: "tk-def" },
    { tag: t.meta, class: "tk-meta" },
    { tag: [t.operator, t.punctuation, t.bracket], class: "tk-op" },
    { tag: t.tagName, class: "tk-kw" },
    { tag: t.attributeName, class: "tk-prop" },
    { tag: t.attributeValue, class: "tk-str" },
    { tag: [t.unit, t.color, t.atom], class: "tk-num" },
    { tag: t.invalid, class: "tk-bad" }
  ]);

  /* Haltepunkte: Klick links neben die Zeilennummer */
  const bpEffect = C.StateEffect.define({ map: (v, m) => ({ pos: m.mapPos(v.pos), on: v.on }) });
  const bpMarker = new (class extends C.GutterMarker { toDOM() { const s = document.createElement("span"); s.className = "cm-bp"; return s; } })();
  const bpField = C.StateField.define({
    create: () => C.RangeSet.empty,
    update(set, tr) {
      set = set.map(tr.changes);
      for (const e of tr.effects) if (e.is(bpEffect)) set = e.value.on ? set.update({ add: [bpMarker.range(e.value.pos)] }) : set.update({ filter: from => from !== e.value.pos });
      return set;
    }
  });
  function toggleBp(view, pos) {
    let has = false;
    view.state.field(bpField).between(pos, pos, () => { has = true; });
    view.dispatch({ effects: bpEffect.of({ pos, on: !has }) });
  }
  const bpGutter = [bpField, C.gutter({
    class: "cm-bp-gutter",
    markers: v => v.state.field(bpField),
    initialSpacer: () => bpMarker,
    domEventHandlers: { mousedown(view, line) { toggleBp(view, line.from); return true; } }
  })];
  const bpLines = state => { const out = []; const set = state.field(bpField, false); if (set) set.between(0, state.doc.length, from => { out.push(state.doc.lineAt(from).number); }); return out; };

  /* Markierte Zeile (Simulation: aktuelle Zeile, Fehler: rote Zeile) */
  const markEffect = C.StateEffect.define();
  const markField = C.StateField.define({
    create: () => C.Decoration.none,
    update(deco, tr) {
      deco = deco.map(tr.changes);
      for (const e of tr.effects) if (e.is(markEffect)) {
        const v = e.value;
        if (!v || !v.line || v.line > tr.state.doc.lines) deco = C.Decoration.none;
        else {
          const l = tr.state.doc.line(v.line), set = [C.Decoration.line({ class: v.kind === "err" ? "cm-err-line" : v.kind === "dbg" ? "cm-dbg-line" : "cm-sim-line" }).range(l.from)];
          // genaue Fehlerstelle in der Zeile (Zeichen von–bis)
          if (v.col != null && l.length) { const a = l.from + Math.min(v.col, l.length - 1), b = l.from + Math.min(Math.max(v.end || v.col + 1, v.col + 1), l.length); set.push(C.Decoration.mark({ class: "cm-err-range" }).range(a, b)); }
          deco = C.Decoration.set(set, true);
        }
      }
      return deco;
    },
    provide: f => C.EditorView.decorations.from(f)
  });

  /* Vorschläge: Schnipsel für Einsteiger zusätzlich zu Namen aus dem Code */
  const S = C.snippetCompletion;
  const snippets = [
    S("for ${i} in range(${10}):\n\t${}", { label: "for", detail: "Schleife über Zahlen", type: "keyword" }),
    S("for ${element} in ${liste}:\n\t${}", { label: "for in", detail: "Schleife über eine Liste", type: "keyword" }),
    S("while ${bedingung}:\n\t${}", { label: "while", detail: "Schleife mit Bedingung", type: "keyword" }),
    S("if ${bedingung}:\n\t${}", { label: "if", detail: "Wenn …", type: "keyword" }),
    S("if ${bedingung}:\n\t${}\nelse:\n\t${}", { label: "if else", detail: "Wenn … sonst", type: "keyword" }),
    S("def ${name}(${parameter}):\n\t${}", { label: "def", detail: "Funktion festlegen", type: "keyword" }),
    S("print(${})", { label: "print", detail: "Ausgabe", type: "function" }),
    S("${name} = input(\"${Frage}: \")", { label: "input", detail: "Eingabe abfragen", type: "function" }),
    S("int(input(\"${Zahl}: \"))", { label: "int(input())", detail: "Zahl abfragen", type: "function" }),
    S("with open(\"${datei.txt}\", encoding=\"utf-8\") as f:\n\t${inhalt} = f.read()", { label: "with open", detail: "Datei lesen", type: "keyword" }),
    S("try:\n\t${}\nexcept ${Exception} as e:\n\tprint(\"Fehler:\", e)", { label: "try", detail: "Fehler abfangen", type: "keyword" }),
    S("class ${Name}:\n\tdef __init__(self${}):\n\t\t${}", { label: "class", detail: "Klasse", type: "keyword" }),
    S("if __name__ == \"__main__\":\n\t${main()}", { label: "main", detail: "Startpunkt", type: "keyword" })
  ];
  const snipSource = C.ifNotIn(["String", "Comment"], C.completeFromList(snippets));

  /* Syntaxfehler und Laufzeitfehler als Markierungen */
  const lintTheme = C.EditorView.baseTheme({});
  const zoom = new C.Compartment(), ro = new C.Compartment();
  let onChange = () => {}, onCursor = () => {}, onBp = () => {};
  // AVR-Assembler (.asm, .s, .inc) mit dem Feature „avr“, sonst Python
  const isAsm = tab => typeof AvrLang !== "undefined" && tab && AvrLang.isAsm(tab.name);
  /* Smarte Klammern: steht direkt hinter dem Cursor schon etwas (Name, Zahl, Text, Aufruf), kommt die schließende
     Klammer gleich hinter dieses Element, z. B. print|x → print(x). Sonst schließt closeBrackets wie gewohnt: ( → (). */
  const CLOSE = { "(": ")", "[": "]", "{": "}" };
  function elemEnd(s) {
    const q = s[0];
    if (q === '"' || q === "'") { let j = 1; while (j < s.length && s[j] !== q) { if (s[j] === "\\") j++; j++; } return j < s.length ? j + 1 : 0; }
    const m = /^[A-Za-z_0-9][\w.]*/.exec(s);
    if (!m) return 0;
    let j = m[0].length;
    while (j < s.length && (s[j] === "(" || s[j] === "[")) {   // Aufrufe und Indizes gehören dazu: liste[0], f(x).y
      let d = 0, k = j;
      for (; k < s.length; k++) { if ("([{".includes(s[k])) d++; else if (")]}".includes(s[k]) && !--d) break; }
      if (k >= s.length) break;
      j = k + 1;
      const t = /^\.[\w.]*/.exec(s.slice(j)); if (t) j += t[0].length;
    }
    return j;
  }
  const smartBrackets = C.EditorView.inputHandler.of((view, from, to, text) => {
    if (!CLOSE[text] || from !== to || view.state.readOnly) return false;
    const line = view.state.doc.lineAt(from), rest = line.text.slice(from - line.from);
    const before = line.text.slice(0, from - line.from);
    if (/#/.test(before.replace(/(["'])(?:\\.|(?!\1).)*\1/g, ""))) return false;   // im Kommentar nichts tun
    const n = elemEnd(rest);
    if (!n) return false;
    view.dispatch({ changes: [{ from, insert: text }, { from: from + n, insert: CLOSE[text] }], selection: { anchor: from + n + 2 }, userEvent: "input.type", scrollIntoView: true });
    return true;
  });
  // Markierung sichtbar halten: die Hervorhebung der aktuellen Zeile verdeckt sonst die Auswahl in dieser Zeile
  const selClass = C.EditorView.updateListener.of(u => { if (u.selectionSet || u.focusChanged) u.view.dom.classList.toggle("has-sel", u.state.selection.ranges.some(r => !r.empty)); });
  function extensions(tab) {
    const asm = isAsm(tab), lang = !asm && Langs.of(tab), py = !asm && !lang && (!tab || tab.kind === "skriva" || isPyName(tab.name));
    const langExt = asm ? [AvrLang.support(), AvrLang.hover] : lang ? lang.support() : py ? [C.python(), C.pythonLanguage.data.of({ autocomplete: snipSource })] : [];
    const unit = " ".repeat(lang && lang.indent || 4);
    return [
      C.lineNumbers(), bpGutter, C.foldGutter(), C.highlightActiveLineGutter(), C.highlightSpecialChars(), C.history(), C.drawSelection(), C.dropCursor(),
      C.EditorState.allowMultipleSelections.of(true), C.indentOnInput(), C.syntaxHighlighting(hl), C.bracketMatching(), smartBrackets, C.closeBrackets(), selClass,
      C.autocompletion({ activateOnTyping: true, icons: false }), C.rectangularSelection(), C.crosshairCursor(), C.highlightActiveLine(), C.highlightSelectionMatches(),
      C.indentUnit.of(unit), C.EditorState.tabSize.of(unit.length), ...langExt,
      ...(tab && tab.kind === "skriva" && typeof SkText !== "undefined" ? SkText.ext(tab) : []),
      C.lintGutter(), markField, lintTheme, ro.of(C.EditorState.readOnly.of(false)),
      C.keymap.of([...C.closeBracketsKeymap, ...C.defaultKeymap, ...C.searchKeymap, ...C.historyKeymap, ...C.foldKeymap, ...C.completionKeymap, ...C.lintKeymap, C.indentWithTab,
        { key: "Mod-/", run: C.toggleComment }]),
      C.EditorView.updateListener.of(u => { if (u.docChanged) onChange(tab, u); if (u.selectionSet || u.docChanged) onCursor(u.state); if (u.transactions.some(tr => tr.effects.some(e => e.is(bpEffect)))) onBp(tab, u.state); }),
      C.placeholder(asm ? "; AVR-Assembler für den Arduino – F5 öffnet die Simulation in Assemblix" : lang ? lang.placeholder || "" : py ? "# Hier programmieren – F5 führt aus, F6 simuliert" : "")
    ];
  }
  let view = null;
  function mount() {
    view = new C.EditorView({ parent: $("editorHost"), state: C.EditorState.create({ doc: "" }) });
    view.dom.hidden = true;
    return view;
  }
  return {
    C, bpLines, markEffect, isAsm,
    get view() { return view; },
    mount,
    state(tab, text) { return C.EditorState.create({ doc: text, extensions: extensions(tab) }); },
    on(change, cursor) { onChange = change; onCursor = cursor; },
    // Haltepunkt gesetzt oder entfernt (Debugger)
    onBp(fn) { onBp = fn; },
    toggleBpLine(line) { if (!view) return; const l = view.state.doc.line(Math.max(1, Math.min(line, view.state.doc.lines))); toggleBp(view, l.from); },
    // ganzen Text ersetzen (z. B. Änderung aus Skriva), Cursor möglichst behalten
    replaceAll(state, text) {
      const old = state.doc.toString();
      if (old === text) return null;
      let a = 0; while (a < old.length && a < text.length && old[a] === text[a]) a++;
      let b = 0; while (b < old.length - a && b < text.length - a && old[old.length - 1 - b] === text[text.length - 1 - b]) b++;
      return { changes: { from: a, to: old.length - b, insert: text.slice(a, text.length - b) } };
    },
    mark(line, kind, col, end) { if (view) view.dispatch({ effects: markEffect.of(line ? { line, kind, col, end } : null) }); if (line && view) { const l = view.state.doc.line(Math.min(line, view.state.doc.lines)); view.dispatch({ effects: C.EditorView.scrollIntoView(l.from, { y: "nearest", yMargin: 60 }) }); } },
    readOnly(on) { if (view) view.dispatch({ effects: ro.reconfigure(C.EditorState.readOnly.of(!!on)) }); },
    diagnostics(list) {
      if (!view) return;
      const doc = view.state.doc;
      const d = (list || []).filter(x => x.line >= 1 && x.line <= doc.lines).map(x => {
        const l = doc.line(x.line);
        const from = x.col != null ? Math.min(l.to, l.from + Math.max(0, x.col)) : l.from + (l.text.length - l.text.trimStart().length);
        const to = x.col != null ? Math.min(l.to, l.from + Math.max(x.col + 1, x.end || 0)) : l.to;
        const d = { from, to: Math.max(from, to), severity: x.severity || "error", message: x.message, source: x.source || "Python" };
        // Vorschlag als Knopf im Fehler-Tooltip
        if (x.fix) d.actions = [{ name: "Übernehmen: " + x.fix.label, apply: () => Fix.apply(x.fix) }];
        return d;
      });
      view.dispatch(C.setDiagnostics(view.state, d));
    },
    goto(line, col) { if (!view) return; const l = view.state.doc.line(Math.max(1, Math.min(line, view.state.doc.lines))); view.dispatch({ selection: { anchor: l.from + (col != null ? Math.min(col, l.length) : 0) }, effects: C.EditorView.scrollIntoView(l.from, { y: "center" }) }); view.focus(); }
  };
})();

/* ---------- Tabs ---------- */
const Tabs = {
  list: [], cur: null, seq: 0,
  byPath(parts) { const k = parts.join("/"); return this.list.find(t => t.kind === "file" && t.parts.join("/") === k); },
  byJob(job) { return this.list.find(t => t.link && t.link.job === job); },
  make(o) {
    const tab = Object.assign({ id: ++this.seq, dirty: false, mtime: 0 }, o);
    tab.state = Ed.state(tab, o.text || "");
    tab.saved = tab.state.doc;
    delete tab.text;
    this.list.push(tab);
    return tab;
  },
  async openFile(parts) {
    let tab = this.byPath(parts);
    if (!tab) {
      let r;
      try { r = await Files.read(parts); } catch (e) { toast(e.message, 4000); return; }
      tab = this.make({ kind: "file", parts, name: parts[parts.length - 1], text: r.text, mtime: r.mtime });
      this.remember(parts);
    }
    this.show(tab);
    return tab;
  },
  newUntitled(text, name) {
    const tab = this.make({ kind: "untitled", name: name || "Unbenannt.py", text: text || "" });
    tab.dirty = !!text;
    this.show(tab);
    return tab;
  },
  text(tab) { return (tab === this.cur ? Ed.view.state : tab.state).doc.toString(); },
  stateOf(tab) { return tab === this.cur ? Ed.view.state : tab.state; },
  show(tab) {
    if (this.cur && this.cur !== tab) this.cur.state = Ed.view.state;
    this.cur = tab;
    Ed.view.setState(tab.state);
    Ed.view.dom.hidden = false;
    Ed.readOnly(typeof Sim !== "undefined" && Sim.active && Sim.tab === tab);
    this.render(); Files.render(); App.syncWelcome(); App.status();
    if (typeof Link !== "undefined") Link.banner();
    if (typeof Lint !== "undefined") Lint.soon();
    if (typeof PdfPane !== "undefined") PdfPane.sync();
    setTimeout(() => Ed.view.focus(), 0);
  },
  async close(tab) {
    if (tab.dirty && tab.kind !== "skriva") {
      const r = await ask("Änderungen speichern?", [], "Speichern", { text: "„" + esc(tab.name) + "“ hat ungespeicherte Änderungen.", cancel: "Verwerfen" });
      if (r) { if (!await this.save(tab)) return; }
    }
    if (typeof Sim !== "undefined" && Sim.tab === tab) Sim.close();
    const i = this.list.indexOf(tab);
    this.list.splice(i, 1);
    if (tab.link && typeof Link !== "undefined") Link.closed(tab);
    if (this.cur === tab) {
      this.cur = null;
      const next = this.list[i] || this.list[i - 1];
      if (next) this.show(next);
      else { Ed.view.dom.hidden = true; this.render(); Files.render(); App.syncWelcome(); App.status(); if (typeof Link !== "undefined") Link.banner(); }
    } else this.render();
  },
  closeFiles() { for (const t of [...this.list]) if (t.kind === "file") { t.dirty = false; this.close(t); } },
  render() {
    $("tabs").innerHTML = this.list.map(t => '<button class="tab' + (t === this.cur ? " on" : "") + (t.dirty && t.kind !== "skriva" ? " dirty" : "") + '" data-id="' + t.id + '" title="' + esc(t.kind === "file" ? t.parts.join("/") : t.kind === "skriva" ? "Python-Block aus „" + (t.link.note || "Mitschrift") + "“ (live verbunden)" : "Noch nicht gespeichert") + '">' +
      (t.kind === "skriva" ? '<span class="badge-sk">SKRIVA</span>' : "<span>" + iconOf(t.name) + "</span>") + '<span class="tn">' + esc(t.name) + '</span><span class="x" title="Schließen">✕</span></button>').join("");
    const on = $("tabs").querySelector(".on"); if (on) on.scrollIntoView({ block: "nearest", inline: "nearest" });
  },
  changed(tab) {
    const d = tab.dirty;
    tab.dirty = !this.stateOf(tab).doc.eq(tab.saved);
    if (d !== tab.dirty) { this.render(); Files.render(); }
  },
  async save(tab = this.cur) {
    if (!tab) return false;
    if (tab.kind === "skriva") { toast("Dieser Code ist live mit der Mitschrift verbunden und wird dort gespeichert."); return true; }
    if (tab.kind === "untitled") return this.saveAs(tab);
    const st = this.stateOf(tab);
    try { tab.mtime = await Files.write(tab.parts, st.doc.toString()); } catch (e) { toast("Speichern fehlgeschlagen: " + e.message, 4500); return false; }
    tab.saved = st.doc; this.changed(tab);
    return true;
  },
  async saveAs(tab = this.cur, dir) {
    if (!tab) return false;
    if (!Files.root) { await Files.pick(); if (!Files.root) return false; }
    const v = await ask("Als Datei speichern", [{ label: "Dateiname im Ordner " + Files.root.name, value: tab.kind === "file" ? tab.name : cleanName(tab.name.replace(/\s+/g, "_")) || "programm.py" }], "Speichern");
    if (!v || !cleanName(v[0])) return false;
    let name = cleanName(v[0]); if (!name.includes(".")) name += ".py";
    const parts = [...(dir || Files.dirOf(Files.sel)), name];
    if (await Files.exists(parts) && !await confirmDlg("Ersetzen?", "„" + name + "“ gibt es schon. Ersetzen?", "Ersetzen", true)) return false;
    const text = tab.texts && typeof SkText !== "undefined" ? SkText.plain(tab, this.text(tab)) : this.text(tab);   // Skriva-Texte als Kommentare
    try { await Files.write(parts, text); } catch (e) { toast(e.message, 4000); return false; }
    await Files.refresh();
    if (tab.kind === "untitled") { Object.assign(tab, { kind: "file", parts, name }); tab.saved = this.stateOf(tab).doc; this.changed(tab); this.render(); Files.render(); this.remember(parts); }
    else { toast("Gespeichert als " + parts.join("/")); this.openFile(parts); }
    return true;
  },
  renamed(from, to) {
    const k = from.join("/");
    for (const t of this.list) if (t.kind === "file" && (t.parts.join("/") === k || t.parts.join("/").startsWith(k + "/"))) { t.parts = [...to, ...t.parts.slice(from.length)]; t.name = t.parts[t.parts.length - 1]; }
    this.render(); App.status();
  },
  removed(p) {
    const k = p.join("/");
    for (const t of [...this.list]) if (t.kind === "file" && (t.parts.join("/") === k || t.parts.join("/").startsWith(k + "/"))) { t.dirty = false; this.close(t); }
  },
  // nach dem Zurückholen des Fensters: auf der Platte geänderte, ungeänderte Dateien neu laden
  async recheck() {
    for (const t of this.list) {
      if (t.kind !== "file" || t.dirty) continue;
      try {
        const st = await HubFs.stat(t.parts);
        if (!st) continue;
        if (st.mtime > t.mtime + 1) {
          const r = await Files.read(t.parts);
          t.mtime = r.mtime;
          const s = this.stateOf(t), ch = Ed.replaceAll(s, r.text);
          if (!ch) continue;
          if (t === this.cur) Ed.view.dispatch(ch); else t.state = t.state.update(ch).state;
          t.saved = this.stateOf(t).doc; this.changed(t);
        }
      } catch (e) {}
    }
  },
  remember(parts) {
    if (!Files.root) return;
    const key = "recent:" + Files.root.path;
    const r = prefs.get(key, []).filter(x => x !== parts.join("/"));
    r.unshift(parts.join("/")); prefs.set(key, r.slice(0, 8));
  }
};
$("tabs").addEventListener("click", e => {
  const b = e.target.closest(".tab"); if (!b) return;
  const tab = Tabs.list.find(t => t.id === +b.dataset.id); if (!tab) return;
  if (e.target.closest(".x")) Tabs.close(tab); else Tabs.show(tab);
});
$("tabs").addEventListener("auxclick", e => { const b = e.target.closest(".tab"); if (b && e.button === 1) { const tab = Tabs.list.find(t => t.id === +b.dataset.id); if (tab) Tabs.close(tab); } });

/* ---------- Syntaxprüfung im Hintergrund (lokales Python) ---------- */
const Lint = (() => {
  const SRC = [
    "import ast, json, sys",
    "src = open(sys.argv[1], encoding='utf-8').read()",
    "out = []",
    "try:",
    "    ast.parse(src)",
    "except SyntaxError as e:",
    "    end = getattr(e, 'end_offset', None) if getattr(e, 'end_lineno', None) == e.lineno else None",
    "    out.append({'line': e.lineno or 1, 'col': (e.offset or 1) - 1, 'end': (end - 1) if end and end > (e.offset or 1) else None, 'type': type(e).__name__, 'msg': str(e.msg)})",
    "print(json.dumps(out))"
  ].join("\n");
  let timer = 0, running = null, runtime = null;   // runtime: Fehler aus dem letzten Lauf { tab, line, message }
  async function check() {
    const tab = Tabs.cur;
    if (tab && Ed.isAsm(tab)) return show(AvrLang.diagnostics(Tabs.text(tab)).list.map(x => Object.assign(x, { source: "Assembler" })));
    const L = Langs.of(tab);
    if (L) { let list = []; try { list = L.lint ? L.lint(Tabs.text(tab), Tabs.stateOf(tab)) || [] : []; } catch (e) { console.error(e); } return show(list.map(x => Object.assign({ source: L.name }, x))); }
    if (!tab || !HubPy || !/\.pyw?$/i.test(tab.name) || !Env.st || !(Env.st.env || Env.st.python)) return show([]);
    const text = Tabs.text(tab);
    if (running) return;
    let out = "";
    try {
      const r = await HubPy.run({ script: { name: "codia_check.py", src: SRC }, extra: { "code.py": text }, args: ["$TMP/code.py"] });
      running = r.id;
      await new Promise(res => {
        const off = HubPy.onEvent(ev => { if (ev.id !== r.id) return; if (ev.kind === "out") out += ev.text; if (ev.kind === "exit") { off(); res(); } });
      });
    } catch (e) { return; } finally { running = null; }
    if (Tabs.cur !== tab || Tabs.text(tab) !== text) return;
    let list = [];
    try { list = JSON.parse(out.trim() || "[]"); } catch (e) {}
    list = list.map(x => PyErr.build({ type: x.type, msg: x.msg, line: x.line, col: x.col, end: x.end }, text)).map(a => diag(a));
    show(list);
  }
  // Analyse (PyErr) → Eintrag für Editor und Probleme-Liste
  function diag(a) {
    const head = (Mode.pro ? a.type : ERR_DE[a.type] || a.type) + ": " + a.msg;
    return { line: a.line, col: a.col, end: a.end, fix: a.fix, message: head + (a.hint && !Mode.pro ? "\n" + a.hint : a.hint ? "\n→ " + a.hint : "") };
  }
  function show(list) {
    const all = list.slice();
    if (runtime && runtime.tab === Tabs.cur) all.push(runtime.info ? diag(runtime.info) : { line: runtime.line, message: runtime.message });
    Ed.diagnostics(all);
    const n = all.length;
    $("probCount").hidden = !n; $("probCount").textContent = n;
    $("stProb").textContent = Tabs.cur ? "⊗ " + n : "";
    $("problems").innerHTML = n ? all.map(x => '<button class="pr" data-l="' + x.line + '"' + (x.col != null ? ' data-c="' + x.col + '"' : "") + '><span class="pl">' + (Mode.pro ? "[Zl " + x.line + (x.col != null ? ", Sp " + (x.col + 1) : "") + "]" : "Zeile " + x.line + (x.col != null ? ", Zeichen " + (x.col + 1) : "")) + '</span><span class="pe">' + esc(x.message).replace(/\n/g, "<br>") + "</span></button>").join("")
      : '<div class="tree-empty">Keine Probleme gefunden.</div>';
  }
  $("problems").addEventListener("click", e => { const b = e.target.closest(".pr"); if (b) Ed.goto(+b.dataset.l, b.dataset.c != null ? +b.dataset.c : null); });
  return {
    soon() { clearTimeout(timer); timer = setTimeout(check, 700); },
    runtimeError(tab, line, message, info) { runtime = line ? { tab, line, message, info } : null; check(); },
    diag,
    clearRuntime(tab) { if (runtime && (!tab || runtime.tab === tab)) { runtime = null; clearTimeout(timer); timer = setTimeout(check, 300); } }
  };
})();

/* ---------- Vorschläge aus der Fehleranalyse übernehmen ---------- */
const Fix = {
  apply(fix, tab = Tabs.cur) {
    if (!fix || !tab) return;
    if (tab !== Tabs.cur) Tabs.show(tab);
    const v = Ed.view, doc = v.state.doc;
    if (fix.line > doc.lines) return;
    const l = doc.line(fix.line);
    if (fix.text != null && l.text !== fix.text) { toast("Die Zeile hat sich inzwischen geändert – der Vorschlag passt nicht mehr."); return; }
    v.dispatch({ changes: { from: l.from + fix.from, to: l.from + fix.to, insert: fix.insert }, selection: { anchor: l.from + fix.from + fix.insert.length } });
    Ed.mark(null); Lint.clearRuntime(tab); Lint.soon();
    v.focus();
    toast("Geändert: " + fix.label);
  }
};
