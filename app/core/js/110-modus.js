"use strict";

/* ================= Version (Einsteiger / Programmierer) und Farben =================
   Beides stellt man im HUB unter Codia → Einstellungen ein (ab HUB 2.5.1). Der HUB gibt die Wahl über hubApp weiter
   und meldet Änderungen sofort, auch während Codia offen ist. Ohne hubApp (älterer HUB, Browser) gilt die lokale Wahl. */
const HubApp = window.hubApp || null;
// Farbschemata (aus tools/themes.py, CSS in 210-themes.css). Jedes gibt es hell und dunkel.
const THEMES = [{"id": "standard", "name": "Standard"}, {"id": "ozean", "name": "Ozean"}, {"id": "wald", "name": "Wald"}, {"id": "lavendel", "name": "Lavendel"}, {"id": "sand", "name": "Papier"}, {"id": "neon", "name": "Neon"}, {"id": "kontrast", "name": "Hoher Kontrast"}];
const Mode = {
  o: { modus: "einsteiger", design: "system", theme: "standard" }, listeners: [],
  get pro() { return this.o.modus === "profi"; },
  get beginner() { return this.o.modus !== "profi"; },
  get dark() { return this.o.design === "dunkel" || this.o.design === "system" && matchMedia("(prefers-color-scheme: dark)").matches; },
  onChange(fn) { this.listeners.push(fn); },
  init() {
    let o = null;
    if (HubApp) { try { o = HubApp.options(); } catch (e) {} }
    if (!o || !o.modus) o = { modus: prefs.get("modus", "einsteiger"), design: prefs.get("design", prefs.get("dark", false) ? "dunkel" : "system") };
    // älterer HUB oder Codia-Version ohne Farbschema im Manifest: lokale Wahl
    if (!o.theme) o = Object.assign({}, o, { theme: prefs.get("theme", "standard") });
    this.set(o, true);
    if (HubApp) HubApp.onOptions(n => this.set(n));
    matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => { if (this.o.design === "system") this.apply(); });
  },
  set(o, first) {
    const was = this.o.modus;
    this.o = Object.assign({}, o, { modus: o.modus === "profi" ? "profi" : "einsteiger", design: ["hell", "dunkel", "system"].includes(o.design) ? o.design : "system",
      theme: THEMES.some(t => t.id === o.theme) ? o.theme : "standard" });
    if (!this.o.format) this.o.format = prefs.get("format", "aus");
    if (!HubApp) { prefs.set("modus", this.o.modus); prefs.set("design", this.o.design); prefs.set("format", this.o.format); }
    prefs.set("theme", this.o.theme);
    this.apply();
    if (!first && was !== this.o.modus) toast(this.pro ? "Programmierer-Version" : "Einsteiger-Version");
  },
  apply() {
    const b = document.body;
    b.classList.toggle("pro", this.pro);
    b.classList.toggle("beginner", this.beginner);
    b.classList.toggle("dark", this.dark);
    THEMES.forEach(t => b.classList.toggle("th-" + t.id, t.id === this.o.theme));
    document.documentElement.style.colorScheme = this.dark ? "dark" : "light";
    document.documentElement.style.setProperty("--fs", App.fontSize() + "px");
    this.listeners.forEach(f => { try { f(this.o); } catch (e) { console.error(e); } });
  },
  // Farbschema wechseln (Befehlspalette): im HUB speichern (ab 2.8.0), sonst nur hier
  async setTheme(id) {
    if (HubApp && HubApp.setOption) { try { const r = await HubApp.setOption("theme", id); if (r && r.ok) { this.set(r.options); toast("Farbschema: " + THEMES.find(t => t.id === id).name); return; } } catch (e) {} }
    this.set(Object.assign({}, this.o, { theme: id }));
    toast("Farbschema: " + THEMES.find(t => t.id === id).name);
  },
  // im HUB einstellen; ohne neuen HUB direkt hier umschalten
  settings() {
    if (HubApp) return HubApp.openSettings();
    const row = (title, items) => '<div class="mode-row"><small>' + title + '</small><div class="mode-pick">' + items
      .map(([k, v, n]) => '<button type="button" class="btn' + (this.o[k] === v ? " primary" : "") + '" data-k="' + k + '" data-v="' + v + '">' + esc(n) + "</button>").join("") + "</div></div>";
    ask("Codia einstellen", [], "OK", { noOk: true, cancel: "Schließen", html:
      row("Version", [["modus", "einsteiger", "Einsteiger"], ["modus", "profi", "Programmierer"]]) +
      row("Farben", [["design", "hell", "Hell"], ["design", "dunkel", "Dunkel"], ["design", "system", "Automatisch"]]) +
      row("Farbschema", THEMES.map(t => ["theme", t.id, t.name])) +
      (typeof Fmt !== "undefined" ? row("Code formatieren", Fmt.CHOICES.map(([v, n]) => ["format", v, n])) : ""),
      onBody: (body, done) => body.querySelectorAll("[data-k]").forEach(b => b.onclick = () => { this.set(Object.assign({}, this.o, { [b.dataset.k]: b.dataset.v })); done(null); }) });
  }
};
