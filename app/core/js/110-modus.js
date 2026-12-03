"use strict";

/* ================= Version (Einsteiger / Programmierer) und Farben =================
   Beides stellt man im HUB unter Codia → Einstellungen ein (ab HUB 2.5.1). Der HUB gibt die Wahl über hubApp weiter
   und meldet Änderungen sofort, auch während Codia offen ist. Ohne hubApp (älterer HUB, Browser) gilt die lokale Wahl. */
const HubApp = window.hubApp || null;
const Mode = {
  o: { modus: "einsteiger", design: "system" }, listeners: [],
  get pro() { return this.o.modus === "profi"; },
  get beginner() { return this.o.modus !== "profi"; },
  get dark() { return this.o.design === "dunkel" || this.o.design === "system" && matchMedia("(prefers-color-scheme: dark)").matches; },
  onChange(fn) { this.listeners.push(fn); },
  init() {
    let o = null;
    if (HubApp) { try { o = HubApp.options(); } catch (e) {} }
    if (!o || !o.modus) o = { modus: prefs.get("modus", "einsteiger"), design: prefs.get("design", prefs.get("dark", false) ? "dunkel" : "system") };
    this.set(o, true);
    if (HubApp) HubApp.onOptions(n => this.set(n));
    matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => { if (this.o.design === "system") this.apply(); });
  },
  set(o, first) {
    const was = this.o.modus;
    this.o = { modus: o.modus === "profi" ? "profi" : "einsteiger", design: ["hell", "dunkel", "system"].includes(o.design) ? o.design : "system" };
    if (!HubApp) { prefs.set("modus", this.o.modus); prefs.set("design", this.o.design); }
    this.apply();
    if (!first && was !== this.o.modus) toast(this.pro ? "Programmierer-Version" : "Einsteiger-Version");
  },
  apply() {
    const b = document.body;
    b.classList.toggle("pro", this.pro);
    b.classList.toggle("beginner", this.beginner);
    b.classList.toggle("dark", this.dark);
    document.documentElement.style.colorScheme = this.dark ? "dark" : "light";
    document.documentElement.style.setProperty("--fs", App.fontSize() + "px");
    this.listeners.forEach(f => { try { f(this.o); } catch (e) { console.error(e); } });
  },
  // im HUB einstellen; ohne neuen HUB direkt hier umschalten
  settings() {
    if (HubApp) return HubApp.openSettings();
    ask("Codia einstellen", [], "OK", { noOk: true, cancel: "Schließen", html: '<div class="mode-pick">' +
      [["modus", "einsteiger", "Einsteiger"], ["modus", "profi", "Programmierer"], ["design", "hell", "Hell"], ["design", "dunkel", "Dunkel"], ["design", "system", "Automatisch"]]
        .map(([k, v, n]) => '<button type="button" class="btn' + (this.o[k] === v ? " primary" : "") + '" data-k="' + k + '" data-v="' + v + '">' + n + "</button>").join("") + "</div>",
      onBody: (body, done) => body.querySelectorAll("[data-k]").forEach(b => b.onclick = () => { this.set(Object.assign({}, this.o, { [b.dataset.k]: b.dataset.v })); done(null); }) });
  }
};
