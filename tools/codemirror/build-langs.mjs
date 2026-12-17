// Baut die Sprach-Features (CSS, JavaScript, HTML, JSON) und den Formatierer (js-beautify) als eigene Dateien.
// CodeMirror und Lezer kommen aus dem Kern (window.CM.mods), damit jedes Paket nur einmal geladen ist.
// HTML nutzt CSS und JavaScript aus deren Features (window.CMLang), deshalb hängt das Feature html von css und js ab.
import { build } from "esbuild";
const SHARED = ["@codemirror/state", "@codemirror/view", "@codemirror/language", "@codemirror/autocomplete", "@codemirror/lint", "@codemirror/commands", "@lezer/common", "@lezer/highlight", "@lezer/lr"];
const LANGS = ["@codemirror/lang-css", "@codemirror/lang-javascript"];
const shared = (own) => ({
  name: "shared",
  setup(b) {
    b.onResolve({ filter: /^@(codemirror|lezer)\/[\w-]+$/ }, a => {
      if (SHARED.includes(a.path)) return { path: a.path, namespace: "cm" };
      if (LANGS.includes(a.path) && a.path !== own) return { path: a.path, namespace: "lang" };
    });
    b.onLoad({ filter: /.*/, namespace: "cm" }, a => ({ contents: "module.exports = window.CM.mods[" + JSON.stringify(a.path) + "];" }));
    b.onLoad({ filter: /.*/, namespace: "lang" }, a => ({ contents: "module.exports = window.CMLang[" + JSON.stringify(a.path) + "];" }));
  }
});
const out = "../../app/features/";
const lang = (pkg, file) => build({
  stdin: { contents: "import * as m from " + JSON.stringify(pkg) + "; (window.CMLang = window.CMLang || {})[" + JSON.stringify(pkg) + "] = m;", resolveDir: "." },
  bundle: true, minify: true, format: "iife", legalComments: "none", outfile: out + file, plugins: [shared(pkg)],
  banner: { js: "/* " + pkg + " (gebaut mit tools/codemirror/build-langs.mjs, nicht von Hand ändern) */" }
});
await lang("@codemirror/lang-css", "css/js/270-cm-css.js");
await lang("@codemirror/lang-javascript", "js/js/271-cm-javascript.js");
await lang("@codemirror/lang-html", "html/js/272-cm-html.js");
await lang("@codemirror/lang-json", "json/js/273-cm-json.js");
await build({
  stdin: { contents: "import b from 'js-beautify'; window.Beautify = { js: b.js, css: b.css, html: b.html };", resolveDir: "." },
  bundle: true, minify: true, format: "iife", legalComments: "none", outfile: out + "format/js/275-beautify.js",
  banner: { js: "/* js-beautify (MIT, gebaut mit tools/codemirror/build-langs.mjs, nicht von Hand ändern) */" }
});
