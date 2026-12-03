"use strict";

/* ================= Python-Umgebung (.venv im Ordner) =================
   Der HUB findet Python auf dem PC oder lädt einmalig ein eigenes. Pakete landen in der Umgebung .venv im gewählten
   Ordner (dem Mitschriften-Ordner von Skriva, solange Codia keinen eigenen hat), so dass auch Skriva sie nutzen kann. */
const Env = {
  st: null, busy: false, listeners: [],
  ready() { return !!(this.st && this.st.env); },
  onChange(fn) { this.listeners.push(fn); },
  async refresh() {
    if (!HubPy) { this.st = null; this.render(); return null; }
    try { this.st = await HubPy.status(); } catch (e) { this.st = null; }
    this.render();
    this.listeners.forEach(f => f(this.st));
    return this.st;
  },
  label() {
    if (!HubPy) return "Kein HUB";
    if (this.busy) return "Wird eingerichtet …";
    if (!this.st) return "Python …";
    if (this.st.env) return Mode.pro ? "Python " + this.st.env.version + " ('.venv': venv)" : "Python " + this.st.env.version;
    if (this.st.python) return "Python " + this.st.python.version + " · ohne Umgebung";
    return "Python fehlt";
  },
  render() {
    const chip = $("envChip");
    chip.className = "env-chip " + (this.busy ? "busy" : this.ready() ? "ok" : "warn");
    $("envText").textContent = this.label();
    chip.title = this.st && this.st.env ? "Umgebung: " + this.st.env.path + "\nKlicken für Pakete" : "Python-Umgebung einrichten";
    $("stEnv").textContent = this.ready() ? (Mode.pro ? this.st.env.version + " ('.venv': venv)" : "🐍 " + this.label()) : "";
    $("stEnv").title = this.st && this.st.env ? this.st.env.path : "";
    this.card();
  },
  // Hinweis auf der Startseite, solange die Umgebung fehlt
  card(progress) {
    const c = $("envCard");
    if (!HubPy) { c.hidden = false; c.innerHTML = '<div class="env-card"><span class="ec-ic">🧩</span><div class="ec-t"><b>Codia braucht den HUB ab Version 2.5.0</b><span>Nur dort kann Python lokal auf deinem PC laufen. Bitte den HUB aktualisieren.</span></div></div>'; return; }
    if (!Files.root) { c.hidden = false; c.innerHTML = '<div class="env-card"><span class="ec-ic">📁</span><div class="ec-t"><b>Wähle einen Ordner</b><span>Deine Programme und die Python-Umgebung liegen in diesem Ordner. Nimm am besten deinen Mitschriften-Ordner, dann nutzt Skriva dieselben Bibliotheken.</span></div><button class="btn primary" id="ecPick">Ordner wählen</button></div>'; $("ecPick").onclick = () => Files.pick(); return; }
    if (this.ready() && !this.busy) { c.hidden = true; return; }
    c.hidden = false;
    const busy = this.busy;
    // Einsteiger: kein Erklärtext, Codia richtet alles selbst ein
    if (Mode.beginner) {
      c.innerHTML = '<div class="env-card"><span class="ec-ic">🐍</span><div class="ec-t"><b>' + (busy ? esc(progress || "Python wird vorbereitet …") : "Python vorbereiten") + "</b>" +
        (busy ? '<div class="prog ind" id="ecProg"><i></i></div>' : "") + "</div>" + (busy ? "" : '<button class="btn primary" id="ecSetup">Los</button>') + "</div>";
      const b = $("ecSetup"); if (b) b.onclick = () => this.setup();
      return;
    }
    c.innerHTML = '<div class="env-card"><span class="ec-ic">🐍</span><div class="ec-t"><b>' + (busy ? "Python wird eingerichtet …" : "Python einrichten (einmalig)") + "</b><span>" +
      (busy ? esc(progress || "Einen Moment …") : this.st && this.st.python ? "Python " + esc(this.st.python.version) + " ist da. Codia legt im Ordner eine eigene Umgebung (.venv) für deine Bibliotheken an."
        : "Auf diesem PC wurde kein Python gefunden. Codia lädt es einmalig herunter (ca. 25 MB), danach geht alles ohne Internet.") + "</span>" +
      (busy ? '<div class="prog ind" id="ecProg"><i></i></div>' : "") + "</div>" + (busy ? "" : '<button class="btn primary" id="ecSetup">Jetzt einrichten</button>') + "</div>";
    const b = $("ecSetup"); if (b) b.onclick = () => this.setup();
  },
  async setup() {
    if (!HubPy || this.busy) return false;
    if (!Files.root) { await Files.pick(); if (!Files.root) return false; }
    this.busy = true; this.render();
    Out.head("Python-Umgebung wird eingerichtet");
    if (Mode.pro) Panel.open("console");
    const offLog = HubPy.onLog(t => Out.write(t, "info"));
    const offProg = HubPy.onProgress(p => {
      const txt = p.phase === "download" ? "Python wird heruntergeladen … " + (p.total ? Math.round(p.done / p.total * 100) + " %" : Math.round(p.done / 1e6) + " MB")
        : p.phase === "unpack" ? "Python wird entpackt …" : "Umgebung wird angelegt …";
      this.card(txt);
      const pr = $("ecProg");
      if (pr && p.phase === "download" && p.total) { pr.classList.remove("ind"); pr.firstChild.style.width = Math.round(p.done / p.total * 100) + "%"; }
    });
    try {
      await HubPy.setup();
      Out.write(Mode.pro ? "Umgebung bereit: " + ((this.st && this.st.root) || "") + "/.venv\n" : "Python ist bereit.\n", "ok");
      toast("Python ist bereit.");
      return true;
    } catch (e) {
      Out.write("Einrichten fehlgeschlagen: " + e.message + "\n", "err");
      return false;
    } finally {
      offLog(); offProg();
      this.busy = false;
      await this.refresh();
    }
  },
  // vor dem Ausführen: Umgebung sicherstellen (fragt einmal nach)
  async ensure() {
    if (!HubPy) { await ask("HUB zu alt", [], "OK", { text: "Codia führt Python über den HUB aus. Dafür braucht es den HUB ab Version 2.5.0.", noOk: false, cancel: "Schließen" }); return false; }
    if (this.ready()) return true;
    await this.refresh();
    if (this.ready()) return true;
    if (Mode.beginner) return this.setup();
    const ok = await ask("Python einrichten", [], "Einrichten", { text: this.st && this.st.python
      ? "Codia legt im Ordner <b>" + esc(Files.root ? Files.root.name : "") + "</b> eine Python-Umgebung (.venv) an. Das dauert ein paar Sekunden."
      : "Auf diesem PC wurde kein Python gefunden. Codia lädt es einmalig herunter (ca. 25 MB) und legt im Ordner eine Umgebung an." });
    return ok ? this.setup() : false;
  }
};
$("envChip").onclick = () => { if (Env.ready() && typeof Pkg !== "undefined") Pkg.open(); else Env.ensure(); };
// Einsteiger: Python ohne Nachfrage einrichten, sobald ein Ordner da ist
Env.auto = async function () {
  if (!Mode.beginner || !HubPy || !Files.root || this.ready() || this.busy || this.autoTried) return;
  this.autoTried = true;
  await this.setup();
};
$("stEnv").onclick = () => { if (typeof Pkg !== "undefined" && Env.ready()) Pkg.open(); };
