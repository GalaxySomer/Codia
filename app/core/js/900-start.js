"use strict";

/* ================= Start ================= */
(async function start() {
  Mode.init();
  if (prefs.get("panel-h", "")) document.documentElement.style.setProperty("--panel-h", prefs.get("panel-h", ""));
  if (prefs.get("panel-zu", false)) document.body.classList.add("panel-zu");
  Ed.mount();
  Ed.on((tab, u) => {
    Tabs.changed(tab);
    if (tab.kind === "skriva") Link.changed(tab);
    if (tab.kind === "file") autosave();
    Lint.clearRuntime(tab); Ed.mark(null);
    Lint.soon();
    if (typeof Sim !== "undefined") Sim.edited(tab);
    if (typeof AvrBridge !== "undefined") AvrBridge.changed(tab);
    Langs.edited(tab);
  }, st => App.status(st));
  await Files.init();
  await Env.refresh();
  App.syncWelcome();
  if (Hub) Hub.ready();   // Aufträge aus Skriva abholen, die beim Start schon warteten
  Env.auto();
  Mode.onChange(() => { Env.render(); App.status(); App.syncWelcome(); Env.auto(); if (typeof Pkg !== "undefined") Pkg.modeChanged(); Lint.soon(); });
})();
// für automatische Tests
window.__codia = { App, Tabs, Files, Env, Run, Link, Ed, Out, Mode, Palette };
