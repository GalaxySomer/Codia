"use strict";

/* ================= JavaScript (Feature „js“) =================
   Farben, Vorschläge und Fehlerprüfung im Editor; F5 führt das Programm in einer abgeschotteten Seite aus,
   console.log, Fehler (mit Zeile) und prompt() kommen in die Ausgabe. WebConsole nutzt auch die HTML-Vorschau. */
const WebConsole = (() => {
  const runs = new Map();   // token → { tab, offset, name }
  // Skript, das in der Seite console und Fehler an Codia meldet
  function hook(token) {
    return "<script>(function(){var T=" + JSON.stringify(token) + ";function s(v){try{if(typeof v==='string')return v;if(v instanceof Error)return v.name+': '+v.message;" +
      "if(typeof v==='function')return v.toString().split('\\n')[0];if(typeof v==='undefined')return 'undefined';var seen=[];return JSON.stringify(v,function(k,x){if(typeof x==='object'&&x){if(seen.indexOf(x)>=0)return '[Kreis]';seen.push(x)}" +
      "if(typeof x==='bigint')return x+'n';if(typeof x==='undefined')return null;return x},v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length>4?2:0)}catch(e){return String(v)}}" +
      "function post(k,a){parent.postMessage({codia:T,kind:k,text:Array.prototype.map.call(a,s).join(' ')},'*')}" +
      "['log','info','debug','table'].forEach(function(m){console[m]=function(){post('out',arguments)}});console.warn=function(){post('warn',arguments)};console.error=function(){post('err',arguments)};" +
      "console.clear=function(){parent.postMessage({codia:T,kind:'clear'},'*')};" +
      "window.addEventListener('error',function(e){parent.postMessage({codia:T,kind:'error',name:(e.error&&e.error.name)||'Error',text:(e.error&&e.error.message)||e.message,line:e.lineno,col:e.colno},'*')});" +
      "window.addEventListener('unhandledrejection',function(e){var r=e.reason;parent.postMessage({codia:T,kind:'error',name:(r&&r.name)||'Promise',text:(r&&r.message)||String(r)},'*')});" +
      "})();<\/script>";
  }
  const HELP = {
    ReferenceError: "Ein Name ist hier nicht bekannt: Tippfehler, oder fehlt let/const davor?",
    TypeError: "Ein Wert hat den falschen Typ, z. B. wird etwas aufgerufen, das keine Funktion ist, oder ein Wert ist undefined/null.",
    SyntaxError: "Der Code ist so nicht gültig: oft fehlt eine Klammer, ein Komma oder ein Anführungszeichen.",
    RangeError: "Ein Wert liegt außerhalb des Erlaubten, z. B. eine Endlos-Rekursion."
  };
  window.addEventListener("message", e => {
    const m = e.data;
    if (!m || typeof m.codia !== "string" || !runs.has(m.codia)) return;
    const r = runs.get(m.codia);
    if (m.kind === "clear") { Out.clear(); return; }
    if (m.kind === "out") Out.write(m.text + "\n", "out");
    else if (m.kind === "warn") Out.write(m.text + "\n", "info");
    else if (m.kind === "err") Out.write(m.text + "\n", "err");
    else if (m.kind === "error") {
      r.err = true;
      const line = m.line && r.offset != null ? m.line - r.offset : null;
      const ok = line && line >= 1 && r.tab;
      Out.write(m.name + ": " + m.text + (ok ? " (Zeile " + line + ")" : "") + "\n", "err");
      Out.hint(m.name, m.text, ok ? line : null, r.tab, { hint: HELP[m.name] || "" });
      if (ok && Tabs.cur === r.tab) { Ed.mark(line, "err"); Lint.runtimeError(r.tab, line, m.name + ": " + m.text); }
    }
  });
  let frame = null, cur = null;
  return {
    hook,
    // Token für eine Seite anmelden (offset: Zeilen vor dem Code des Tabs, für Zeilennummern)
    register(tab, offset) { const t = "c" + Math.random().toString(36).slice(2); runs.set(t, { tab, offset }); return t; },
    forget(t) { runs.delete(t); },
    // JavaScript-Datei ausführen
    run(tab) {
      this.stop();
      const code = Tabs.text(tab);
      Lint.clearRuntime(tab); Ed.mark(null);
      Panel.open("console");
      Out.head(tab.name + " – " + new Date().toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit", second: "2-digit" }));
      cur = this.register(tab, 2);
      frame = document.createElement("iframe");
      frame.sandbox = "allow-scripts allow-modals";
      frame.style.display = "none";
      frame.srcdoc = hook(cur) + "\n<script>\n" + code.replace(/<\/script/gi, "<\\/script") + "\n<\/script>\n<script>parent.postMessage({codia:" + JSON.stringify(cur) + ",kind:'done'},'*')<\/script>";
      const t = cur;
      const done = e => {
        if (!e.data || e.data.codia !== t || e.data.kind !== "done") return;
        removeEventListener("message", done);
        const r = runs.get(t);
        if (r && r.err) Out.write("✗ Mit Fehler beendet\n", "info");
        else Out.write("✓ Fertig" + (Mode.pro ? " (Timer und Ereignisse laufen weiter bis ■)" : "") + "\n", "ok");
      };
      addEventListener("message", done);
      document.body.appendChild(frame);
      $("btnStop").disabled = false;
    },
    stop() { if (frame) { frame.remove(); frame = null; } if (cur) { this.forget(cur); cur = null; } },
    get running() { return !!frame; }
  };
})();
$("btnStop").addEventListener("click", () => { if (WebConsole.running) { WebConsole.stop(); Out.write("■ Angehalten\n", "info"); $("btnStop").disabled = !Run.busy; } });

Langs.add({
  id: "js", name: "JavaScript", exts: ["js", "mjs", "cjs"], icon: "📜", indent: 2,
  placeholder: "// JavaScript – F5 führt aus, console.log schreibt in die Ausgabe",
  support() {
    const L = window.CMLang["@codemirror/lang-javascript"], C = window.CM;
    const snips = [
      C.snippetCompletion("for (let ${i} = 0; ${i} < ${n}; ${i}++) {\n\t${}\n}", { label: "for", detail: "Zählschleife", type: "keyword" }),
      C.snippetCompletion("for (const ${x} of ${liste}) {\n\t${}\n}", { label: "forof", detail: "über eine Liste", type: "keyword" }),
      C.snippetCompletion("function ${name}(${parameter}) {\n\t${}\n}", { label: "function", detail: "Funktion", type: "keyword" }),
      C.snippetCompletion("console.log(${});", { label: "log", detail: "console.log", type: "function" }),
      C.snippetCompletion("if (${bedingung}) {\n\t${}\n}", { label: "if", detail: "Bedingung", type: "keyword" })
    ];
    return [L.javascript(), L.javascriptLanguage.data.of({ autocomplete: C.ifNotIn(["String", "TemplateString", "LineComment", "BlockComment"], C.completeFromList(snips)) })];
  },
  lint(text, state) {
    const list = Langs.treeErrors(state, "Syntaxfehler");
    if (!list.length) return [];
    // genauere Meldung des Browsers für den ersten Fehler
    try { new Function(text); } catch (e) { if (e instanceof SyntaxError) list[0].message = "Syntaxfehler: " + e.message; }
    return list;
  },
  format: t => typeof WebFmt !== "undefined" ? WebFmt.js(t) : null,
  run: tab => WebConsole.run(tab)
});
