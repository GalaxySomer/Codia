"use strict";

/* ================= CSS (Feature „css“): Farben, Vorschläge, Fehlerprüfung; zu sehen in der HTML-Vorschau ================= */
Langs.add({
  id: "css", name: "CSS", exts: ["css"], icon: "🎨", indent: 2,
  placeholder: "/* CSS – zu sehen in der Vorschau einer HTML-Datei, die es einbindet */",
  support: () => [window.CMLang["@codemirror/lang-css"].css()],
  lint: (text, state) => Langs.treeErrors(state, "Syntaxfehler in CSS (fehlt eine Klammer { } oder ein Semikolon?)"),
  format: t => typeof WebFmt !== "undefined" ? WebFmt.css(t) : null,
  run(tab) {
    if (typeof WebPrev !== "undefined" && WebPrev.uses(tab)) { WebPrev.refresh(); return; }
    toast("CSS siehst du in der Vorschau einer HTML-Datei, die es mit <link rel=\"stylesheet\"> einbindet (dort F5).", 5000);
  }
});
