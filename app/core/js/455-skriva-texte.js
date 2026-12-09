"use strict";

/* ================= Skriva-Texte im Code =================
   In einem Python-Block aus Skriva wird ein # am Anfang einer leeren Zeile kein Kommentar, sondern ein Textblock
   wie in Skriva (fett, Überschrift, Listen, Farben …). Im Code steht dafür eine Merkzeile „#⟦t:id⟧“: für Python ein
   Kommentar, das Programm läuft also unverändert als Ganzes. In Skriva teilt der Text den Code-Block in Teile, die
   zusammen einen Block bilden und gemeinsam laufen. Backspace in einem leeren Text macht wieder ein normales # daraus. */
const SkText = (() => {
  const C = Ed.C;
  const RX = /^\s*#⟦t:([a-z0-9]{3,16})⟧\s*$/;
  const marker = tid => "#⟦t:" + tid + "⟧";
  const doms = new Map();   // "tabId:tid" → Inhalt-Element (zum Aktualisieren aus Skriva)
  const key = (tab, tid) => tab.id + ":" + tid;
  const CMDS = [["<b>F</b>", "bold", "Fett (Strg+B)"], ["<i>K</i>", "italic", "Kursiv (Strg+I)"], ["<u>U</u>", "underline", "Unterstrichen (Strg+U)"], ["H", "h3", "Zwischenüberschrift"],
    ["¶", "p", "Normaler Absatz"], ["•", "insertUnorderedList", "Aufzählung"], ["1.", "insertOrderedList", "Nummerierte Liste"], ["x²", "superscript", "Hochgestellt"], ["x₂", "subscript", "Tiefgestellt"]];
  const COLORS = ["#1f2933", "#c62828", "#e65100", "#2e7d32", "#1565c0", "#6a1b9a"], MARKS = ["#fff176", "#c5f2c7", "#c9e3ff", "#ffd1e3"];

  // Text aus Skriva-HTML säubern (keine Skripte, keine Ereignis-Attribute)
  function clean(html) {
    const t = document.createElement("template");
    t.innerHTML = String(html || "");
    t.content.querySelectorAll("script,style,iframe,object,embed,link,meta").forEach(n => n.remove());
    t.content.querySelectorAll("*").forEach(n => [...n.attributes].forEach(a => { if (/^on/i.test(a.name) || /javascript:/i.test(a.value)) n.removeAttribute(a.name); }));
    return t.innerHTML;
  }
  function leave(view, tid, dir) {
    const r = find(view.state, tid); if (!r) return;
    const doc = view.state.doc;
    if (dir > 0) {
      if (r.line.number === doc.lines) view.dispatch({ changes: { from: r.line.to, insert: "\n" }, selection: { anchor: r.line.to + 1 } });
      else view.dispatch({ selection: { anchor: doc.line(r.line.number + 1).from } });
    } else if (r.line.number > 1) view.dispatch({ selection: { anchor: doc.line(r.line.number - 1).to } });
    view.focus();
  }
  function find(state, tid) {
    for (let i = 1; i <= state.doc.lines; i++) { const l = state.doc.line(i), m = RX.exec(l.text); if (m && m[1] === tid) return { line: l }; }
    return null;
  }
  // Text wieder zum normalen Kommentar machen (oder ganz entfernen)
  function unmake(view, tab, tid, keepHash) {
    const r = find(view.state, tid); if (!r) return;
    const l = r.line, txt = keepHash ? "# " : "";
    view.dispatch({ changes: { from: l.from, to: l.to, insert: txt }, selection: { anchor: l.from + txt.length } });
    delete tab.texts[tid];
    view.focus();
    changed(tab);
  }
  class TextWidget extends C.WidgetType {
    constructor(tab, tid) { super(); this.tab = tab; this.tid = tid; }
    eq(o) { return o.tab === this.tab && o.tid === this.tid; }
    get estimatedHeight() { return 64; }
    ignoreEvent() { return true; }
    toDOM(view) {
      const tab = this.tab, tid = this.tid;
      const w = document.createElement("div");
      w.className = "sk-text";
      w.dataset.tid = tid;
      const bar = document.createElement("div");
      bar.className = "sk-bar";
      bar.innerHTML = '<span class="sk-tag" title="Text aus Skriva – gehört zum Code-Block, läuft aber nicht mit">✎ Text</span>' +
        CMDS.map(c => '<button type="button" data-c="' + c[1] + '" title="' + c[2] + '">' + c[0] + "</button>").join("") +
        '<span class="sk-sep"></span>' + COLORS.map(c => '<button type="button" class="sk-col" data-color="' + c + '" title="Schriftfarbe" style="--c:' + c + '"></button>').join("") +
        '<span class="sk-sep"></span>' + MARKS.map(c => '<button type="button" class="sk-mark" data-mark="' + c + '" title="Markieren" style="--c:' + c + '"></button>').join("") +
        '<span class="spacer"></span><button type="button" data-c="comment" title="Wieder ein normaler #-Kommentar">#</button><button type="button" data-c="del" title="Text entfernen">✕</button>';
      const ed = document.createElement("div");
      ed.className = "sk-content";
      ed.contentEditable = "true";
      ed.spellcheck = true;
      ed.dataset.ph = "Text wie in Skriva schreiben …";
      ed.innerHTML = clean(tab.texts[tid] || "");
      bar.addEventListener("mousedown", e => e.preventDefault());
      bar.addEventListener("click", e => {
        const b = e.target.closest("button"); if (!b) return;
        const c = b.dataset.c;
        if (c === "del") return unmake(view, tab, tid, false);
        if (c === "comment") return unmake(view, tab, tid, true);
        ed.focus();
        if (b.dataset.color || b.dataset.mark) {
          document.execCommand("styleWithCSS", false, true);
          document.execCommand(b.dataset.color ? "foreColor" : "hiliteColor", false, b.dataset.color || b.dataset.mark);
          document.execCommand("styleWithCSS", false, false);
        } else if (c === "h3" || c === "p") document.execCommand("formatBlock", false, c);
        else document.execCommand(c);
        save();
      });
      const save = () => { tab.texts[tid] = ed.innerHTML; changed(tab); };
      ed.addEventListener("input", save);
      ed.addEventListener("paste", e => { e.preventDefault(); document.execCommand("insertText", false, (e.clipboardData || window.clipboardData).getData("text/plain")); });
      ed.addEventListener("keydown", e => {
        e.stopPropagation();   // Tastenkürzel des Editors (Tab, Strg+D …) gelten hier nicht
        const empty = !ed.textContent.trim() && !ed.querySelector("img,li");
        if (e.key === "Backspace" && empty) { e.preventDefault(); unmake(view, tab, tid, true); return; }
        if (e.key === "Escape" || e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); leave(view, tid, 1); return; }
        const sel = getSelection(), r = sel.rangeCount && sel.getRangeAt(0);
        const atEdge = end => { if (!r || !sel.isCollapsed) return false; const t = document.createRange(); t.selectNodeContents(ed); t.setEnd(r.startContainer, r.startOffset); const before = t.toString().length; return end ? before >= ed.textContent.length : before === 0; };
        if (e.key === "ArrowDown" && atEdge(true)) { e.preventDefault(); leave(view, tid, 1); }
        else if (e.key === "ArrowUp" && atEdge(false)) { e.preventDefault(); leave(view, tid, -1); }
      });
      w.append(bar, ed);
      doms.set(key(tab, tid), ed);
      return w;
    }
    destroy(dom) { const ed = dom.querySelector(".sk-content"); if (doms.get(key(this.tab, this.tid)) === ed) doms.delete(key(this.tab, this.tid)); }
  }
  function decos(state, tab) {
    const set = [];
    for (let i = 1; i <= state.doc.lines; i++) {
      const l = state.doc.line(i), m = RX.exec(l.text);
      if (m) set.push(C.Decoration.replace({ widget: new TextWidget(tab, m[1]), block: true }).range(l.from, l.to));
    }
    return C.Decoration.set(set);
  }
  function ext(tab) {
    if (!tab.texts) tab.texts = {};
    const field = C.StateField.define({
      create: s => decos(s, tab),
      update: (d, tr) => tr.docChanged ? decos(tr.state, tab) : d,
      provide: f => [C.EditorView.decorations.from(f), C.EditorView.atomicRanges.of(v => v.state.field(f))]
    });
    // # am Anfang einer leeren Zeile: Textblock statt Kommentar
    const input = C.EditorView.inputHandler.of((view, from, to, text) => {
      if (text !== "#" || from !== to || tab.kind !== "skriva") return false;
      const line = view.state.doc.lineAt(from);
      if (line.text.trim()) return false;
      const tid = Math.random().toString(36).slice(2, 9).replace(/[^a-z0-9]/g, "x");
      tab.texts[tid] = "";
      const last = line.number === view.state.doc.lines;
      view.dispatch({ changes: { from: line.from, to: line.to, insert: marker(tid) + (last ? "\n" : "") }, selection: { anchor: line.from + marker(tid).length + (last ? 1 : 0) }, userEvent: "input.type" });
      requestAnimationFrame(() => { const ed = doms.get(key(tab, tid)); if (ed) ed.focus(); });
      return true;
    });
    return [field, input];
  }
  function changed(tab) { if (tab.kind === "skriva" && typeof Link !== "undefined") Link.changed(tab); }
  // nur die Texte, die noch im Code stehen
  function used(tab, src) {
    const out = {};
    String(src).split("\n").forEach(l => { const m = RX.exec(l); if (m) out[m[1]] = (tab.texts && tab.texts[m[1]]) || ""; });
    return out;
  }
  // neue Texte aus Skriva übernehmen; offene Textfelder aktualisieren, außer man schreibt gerade darin
  function set(tab, texts) {
    if (!texts || typeof texts !== "object") return;
    tab.texts = tab.texts || {};
    for (const [tid, html] of Object.entries(texts)) {
      if (!/^[a-z0-9]{3,16}$/.test(tid)) continue;
      const h = clean(html);
      if (tab.texts[tid] === h) continue;
      tab.texts[tid] = h;
      const ed = doms.get(key(tab, tid));
      if (ed && document.activeElement !== ed) ed.innerHTML = h;
    }
  }
  // für eine normale .py-Datei: Texte als Kommentare
  function plain(tab, src) {
    return String(src).split("\n").map(l => {
      const m = RX.exec(l); if (!m) return l;
      const d = document.createElement("div"); d.innerHTML = (tab.texts && tab.texts[m[1]]) || "";
      d.querySelectorAll("p,div,h3,li,br").forEach(n => n.before("\n"));
      const lines = d.textContent.split("\n").map(x => x.trim()).filter(Boolean);
      return lines.length ? lines.map(x => "# " + x).join("\n") : "#";
    }).join("\n");
  }
  const has = src => String(src).split("\n").some(l => RX.test(l));
  return { ext, used, set, plain, has, RX };
})();
