#!/usr/bin/env python3
# Farbschemata von Codia: erzeugt app/core/css/210-themes.css und die Auswahl „Farbschema“ in app/features.json.
#   python3 tools/themes.py   (danach node tools/build.js)
T = {
 "ozean": {
  "desc": "Blau und Türkis, klar und ruhig.",
  "name": "Ozean",
  "light": dict(bg="#eef5f9", panel="#ffffff", panel2="#f3f8fb", text="#10283a", muted="#5d7587", line="#d9e6ee", line2="#c3d5e1",
                accent="#0b7fc1", accent2="#0aa99c", soft="#e2f2fb", ink="#075f92", edbg="#ffffff", edgut="#f7fbfd", edline="#eef6fb", edsel="#cde7f7", edtext="#132c3e",
                kw="#0a64a8", str="#0d7e66", num="#c2570c", com="#7d95a6", fn="#5a43c9", cls="#0f766e", std="#0e7490", prop="#24435a", op="#557086"),
  "dark": dict(bg="#0b1822", panel="#10212e", panel2="#142938", text="#dcebf5", muted="#86a3b8", line="#1d3445", line2="#2a465a",
               accent="#2ba8f0", accent2="#22d3c5", soft="#0f3550", ink="#8fd3ff", edbg="#0e1e2a", edgut="#0e1e2a", edline="#142a3a", edsel="#1d4a6b", edtext="#d7e8f3",
               kw="#5cc8ff", str="#6ee7c8", num="#ffb27a", com="#5f7d92", fn="#b9a6ff", cls="#5eead4", std="#7dd3fc", prop="#cfe6f5", op="#8fb0c6")},
 "wald": {
  "desc": "Grüntöne, angenehm für lange Sitzungen.",
  "name": "Wald",
  "light": dict(bg="#f1f5ef", panel="#ffffff", panel2="#f5f8f3", text="#1b2a1d", muted="#64765f", line="#dde6d8", line2="#c8d5c1",
                accent="#2f8a4c", accent2="#78a51c", soft="#e5f3e3", ink="#1f6a38", edbg="#ffffff", edgut="#f8fbf6", edline="#f0f6ec", edsel="#d4ead0", edtext="#1d2b1f",
                kw="#2f7a3a", str="#9a5b12", num="#b4441f", com="#8a9a84", fn="#2e6aa8", cls="#7a4fb0", std="#0f766e", prop="#33472f", op="#5d6f58"),
  "dark": dict(bg="#111912", panel="#162118", panel2="#1b281d", text="#e1ecdd", muted="#8fa38a", line="#243326", line2="#324633",
               accent="#4cc26f", accent2="#a3d13a", soft="#1d3a24", ink="#9be7ad", edbg="#141e16", edgut="#141e16", edline="#1a271c", edsel="#2c4a30", edtext="#dce8d8",
               kw="#7fd88f", str="#e6c07b", num="#f39a6b", com="#64775f", fn="#8cc4ff", cls="#d1a8ff", std="#6fd3c4", prop="#cfe1c9", op="#9db398")},
 "lavendel": {
  "desc": "Violett und Pink, sanft.",
  "name": "Lavendel",
  "light": dict(bg="#f5f2fb", panel="#ffffff", panel2="#f8f6fd", text="#221a36", muted="#6f668a", line="#e6e0f3", line2="#d3cae8",
                accent="#7b57f0", accent2="#c44fcf", soft="#efe9ff", ink="#5b38cc", edbg="#ffffff", edgut="#fbfaff", edline="#f4f0fd", edsel="#e0d6fb", edtext="#241c38",
                kw="#8a2bb8", str="#0f7b6b", num="#c2410c", com="#9089a8", fn="#3d5fd6", cls="#b8327f", std="#6d4aff", prop="#3b3352", op="#6b6485"),
  "dark": dict(bg="#16121f", panel="#1d1828", panel2="#241e32", text="#ebe5f7", muted="#a199b8", line="#2e2740", line2="#3e3555",
               accent="#a084ff", accent2="#e07ae8", soft="#2f2550", ink="#cdbdff", edbg="#1a1524", edgut="#1a1524", edline="#221c2f", edsel="#3a2f63", edtext="#e6e0f3",
               kw="#e48cff", str="#8fe3c8", num="#ffb38a", com="#756d8d", fn="#9fb4ff", cls="#ff9ccf", std="#b9a2ff", prop="#ded6f2", op="#a79fbe")},
 "sand": {
  "desc": "Warmes Papier mit Sepia-Tönen, schont die Augen.",
  "name": "Papier",
  "light": dict(bg="#f3ecdf", panel="#fbf7ef", panel2="#f6f0e4", text="#3a2f22", muted="#7d6d58", line="#e5dac6", line2="#d6c7ad",
                accent="#b0601f", accent2="#cf8a2a", soft="#f5e4cf", ink="#8a4612", edbg="#fdf9f1", edgut="#f7f1e5", edline="#f5eddd", edsel="#ecdcbd", edtext="#3a2f22",
                kw="#9c3d2a", str="#5f7a1e", num="#b0601f", com="#a39479", fn="#2f6b8a", cls="#7b4b94", std="#8a6a12", prop="#4a3d2c", op="#7a6a55"),
  "dark": dict(bg="#1c1812", panel="#231e17", panel2="#2a241c", text="#ebdfca", muted="#a8977c", line="#352d22", line2="#463c2e",
               accent="#e3a14f", accent2="#f0c05a", soft="#3d2e1a", ink="#f7cf96", edbg="#201b15", edgut="#201b15", edline="#29231b", edsel="#4a3c27", edtext="#e8dcc6",
               kw="#f08d6e", str="#b8cc6a", num="#f2b05e", com="#7f725d", fn="#8ec3db", cls="#d2a6e8", std="#e8cc6a", prop="#e3d6bf", op="#b3a387")},
 "neon": {
  "desc": "Pink und Violett, am schönsten dunkel.",
  "name": "Neon",
  "light": dict(bg="#f6f3ff", panel="#ffffff", panel2="#faf8ff", text="#1d1633", muted="#6c6488", line="#e7e1f7", line2="#d4cbee",
                accent="#e0287d", accent2="#7a3cf5", soft="#ffe6f2", ink="#b01560", edbg="#ffffff", edgut="#fcfbff", edline="#f6f2ff", edsel="#f3d6ff", edtext="#1f1834",
                kw="#d0207a", str="#0b8a8a", num="#b3540a", com="#948cb0", fn="#6d34e0", cls="#c0287a", std="#0a7fa8", prop="#3a3155", op="#6c6488"),
  "dark": dict(bg="#120d22", panel="#19122e", panel2="#21183b", text="#f1eaff", muted="#a597c9", line="#2c2148", line2="#3d2e62",
               accent="#ff4fa3", accent2="#8b5cff", soft="#3b1640", ink="#ff9ccc", edbg="#160f29", edgut="#160f29", edline="#1f1636", edsel="#3c2466", edtext="#efe7ff",
               kw="#ff6ac1", str="#5cf2e3", num="#ffcf5c", com="#7a6aa3", fn="#b99cff", cls="#ff8ad8", std="#6cd7ff", prop="#e2d8ff", op="#b5a8d8")},
 "kontrast": {
  "desc": "Schwarz und Weiß mit kräftigen Farben, gut lesbar.",
  "name": "Hoher Kontrast",
  "light": dict(bg="#ffffff", panel="#ffffff", panel2="#f2f2f2", text="#000000", muted="#333333", line="#7a7a7a", line2="#4a4a4a",
                accent="#0037c8", accent2="#0037c8", soft="#dfe7ff", ink="#00238a", edbg="#ffffff", edgut="#ffffff", edline="#eef2ff", edsel="#b5c8ff", edtext="#000000",
                kw="#0000c8", str="#006b00", num="#a10000", com="#555555", fn="#6a00a8", cls="#8a3b00", std="#005a8a", prop="#000000", op="#000000"),
  "dark": dict(bg="#000000", panel="#000000", panel2="#121212", text="#ffffff", muted="#d0d0d0", line="#8a8a8a", line2="#bdbdbd",
               accent="#ffd400", accent2="#ffd400", soft="#3d3300", ink="#ffe866", edbg="#000000", edgut="#000000", edline="#1a1a1a", edsel="#3a4a8a", edtext="#ffffff",
               kw="#66d9ff", str="#9cff6e", num="#ffb347", com="#bdbdbd", fn="#ffe866", cls="#ff9cf2", std="#7dfcff", prop="#ffffff", op="#ffffff")},
}
VARS = [("bg","--bg"),("panel","--panel"),("panel2","--panel-2"),("text","--text"),("muted","--muted"),("line","--line"),("line2","--line-2"),
        ("accent","--accent"),("accent2","--accent-2"),("soft","--accent-soft"),("ink","--accent-ink"),("edbg","--ed-bg"),("edgut","--ed-gutter"),
        ("edline","--ed-line"),("edsel","--ed-sel"),("edtext","--ed-text")]
TK = ["kw","str","num","com","fn","cls","std","prop","op"]
out = ["/* Farbschemata (Einstellung „Farbschema“). Jedes hat eine helle und eine dunkle Fassung; welche gilt, bestimmt „Farben“.",
       "   Erzeugt aus tools/themes.py – dort ändern und neu erzeugen. „Standard“ (kein th-*) lässt die Farben der Version. */"]
for tid, t in T.items():
    for var, sel in (("light", "body.th-%s:not(.dark)" % tid), ("dark", "body.th-%s.dark" % tid)):
        c = t[var]
        decl = " ".join("%s: %s;" % (v, c[k]) for k, v in VARS) + " " + " ".join("--tk-%s: %s;" % (k, c[k]) for k in TK)
        out.append("%s { %s }" % (sel, decl))
out.append("/* Code-Farben aus dem Farbschema (stärker als die Farben der Versionen) */")
for k in TK:
    out.append('body[class*="th-"]:not(.th-standard) .tk-%s { color: var(--tk-%s); }' % (k, k))
out.append('body[class*="th-"]:not(.th-standard) .tk-def { color: var(--tk-fn); }')
out.append('body[class*="th-"]:not(.th-standard) .cm-gutters { color: var(--muted) !important; }')
out.append('body[class*="th-"]:not(.th-standard) .rb.run, body[class*="th-"]:not(.th-standard) .btn.primary { box-shadow: none; }')
out.append('body[class*="th-"]:not(.th-standard):not(.simming) #status { background: linear-gradient(90deg, var(--accent), var(--accent-2)); color: #fff; border-top: 0; }')
out.append('body.th-kontrast.dark:not(.simming) #status, body.th-kontrast.dark .btn.primary, body.pro.th-kontrast.dark .drop button:hover { color: #000; }')
out.append('body.th-kontrast .cm-activeLine { outline: 1px solid var(--line); }')
out.append('body.th-kontrast :focus-visible { outline: 2px solid var(--accent) !important; outline-offset: 1px; }')
import json, os
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
with open(os.path.join(ROOT, "app", "core", "css", "210-themes.css"), "w", encoding="utf-8", newline="\n") as f:
    f.write("\n".join(out) + "\n")
# Auswahl im HUB (mit kleinen Vorschaubildern) in features.json
choices = [{"id": "standard", "name": "Standard", "desc": "Die Farben der gewählten Version (Einsteiger orange, Programmierer blau).",
            "preview": {"bg": "#ffffff", "bar": "#f1f2f7", "side": "#f7f8fb", "text": "#c9ccd8", "accent": "#f26b3a"}}]
for tid, t in T.items():
    c = t["dark" if tid == "neon" else "light"]
    choices.append({"id": tid, "name": t["name"], "desc": t["desc"],
                    "preview": {"bg": c["edbg"], "bar": c["panel2"], "side": c["bg"], "text": c["muted"], "accent": c["accent"]}})
fp = os.path.join(ROOT, "app", "features.json")
meta = json.load(open(fp, encoding="utf-8"))
st = {"id": "theme", "title": "Farbschema", "desc": "Farben für Oberfläche und Code. Jedes Schema gibt es hell und dunkel, je nach Einstellung „Farben“.",
      "default": "standard", "choices": choices}
meta["settings"] = [x for x in meta["settings"] if x["id"] != "theme"]
i = next((k for k, x in enumerate(meta["settings"]) if x["id"] == "design"), len(meta["settings"]) - 1)
meta["settings"].insert(i + 1, st)
with open(fp, "w", encoding="utf-8", newline="\n") as f:
    f.write(json.dumps(meta, ensure_ascii=False, indent=2) + "\n")
# für 110-modus.js (Auswahl ohne HUB und Befehlspalette)
print("const THEMES = " + json.dumps([{"id": c["id"], "name": c["name"]} for c in choices], ensure_ascii=False) + ";")
