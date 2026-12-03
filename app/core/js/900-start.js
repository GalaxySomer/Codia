"use strict";

/* ================= Start ================= */
(async function start() {
  App.theme(prefs.get("dark", false));
  document.documentElement.style.setProperty("--fs", prefs.get("fs", 14) + "px");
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
  }, st => App.status(st));
  await Files.init();
  await Env.refresh();
  App.syncWelcome();
  if (Hub) Hub.ready();   // Aufträge aus Skriva abholen, die beim Start schon warteten
})();
// für automatische Tests
window.__codia = { App, Tabs, Files, Env, Run, Link, Ed, Out };
