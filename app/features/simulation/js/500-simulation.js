"use strict";

/* ================= Simulation: Ablaufdiagramm, aktuelle Stelle und Variablen live =================
   codia_sim.py (data) baut aus dem Programm ein Ablaufdiagramm und führt es Schritt für Schritt aus. Nach jeder Zeile
   wartet es auf Codia: So läuft das Programm so langsam oder schnell, wie man möchte, und hält an Haltepunkten an.
   Bei einem Fehler bleibt die Simulation an der Fehlerstelle stehen und zeigt die Werte in diesem Moment. */
const SIM_SRC = (document.getElementById("codia_sim") || {}).textContent || "";
const SPEEDS = [1600, 1100, 750, 480, 300, 180, 100, 45, 12, 0];

/* ---------- Ablaufdiagramm zeichnen ---------- */
const Flow = (() => {
  const GAP = 24, NS = "http://www.w3.org/2000/svg";
  let ctx = null;
  const tw = t => { if (!ctx) { ctx = document.createElement("canvas").getContext("2d"); ctx.font = '12.5px "Segoe UI", system-ui, sans-serif'; } return ctx.measureText(t).width; };
  const e = s => esc(s);
  // alle Zeilen in einem Teilbaum (für „welcher Zweig wurde genommen?“)
  function linesIn(seq, out = new Set()) {
    for (const n of seq || []) {
      (n.lines || []).forEach(l => out.add(l)); if (n.line) out.add(n.line);
      ["then", "else", "body", "final"].forEach(k => linesIn(n[k], out));
      (n.handlers || []).forEach(h => { out.add(h.line); linesIn(h.body, out); });
      (n.cases || []).forEach(c => { out.add(c.line); linesIn(c.body, out); });
    }
    return out;
  }
  // Rückgabe: { w, h, cx, draw(svg, x, y) } – Eingang oben bei cx, Ausgang unten bei cx
  function box(n, reg) {
    const texts = n.texts || [n.text || ""];
    const w = Math.max(120, Math.min(330, Math.max(...texts.map(tw)) + 34)), h = texts.length * 17 + 16;
    const kind = n.kind || "other";
    return { w, h, cx: w / 2, draw(out, x, y) {
      const id = reg(n, kind);
      let shape;
      if (kind === "io") shape = '<path class="sh" d="M' + (x + 12) + " " + y + "H" + (x + w) + "L" + (x + w - 12) + " " + (y + h) + "H" + x + 'Z"/>';
      else if (kind === "return" || kind === "break" || kind === "continue" || kind === "raise") shape = '<rect class="sh" x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="' + h / 2 + '"/>';
      else shape = '<rect class="sh" x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="7"/>' +
        (kind === "call" ? '<path class="sh2" d="M' + (x + 8) + " " + y + "V" + (y + h) + "M" + (x + w - 8) + " " + y + "V" + (y + h) + '"/>' : "");
      const ic = { io: "", call: "", return: "↩ ", break: "⇥ ", continue: "↻ ", raise: "⚠ ", def: "", import: "" }[kind] || "";
      out.push('<g class="nd k-' + kind + '" data-id="' + id + '">' + shape + texts.map((t, i) => '<text x="' + (x + w / 2) + '" y="' + (y + 20 + i * 17) + '">' + e((i ? "" : ic) + t) + "</text>").join("") + "</g>");
    } };
  }
  function pill(text, cls, n, reg) {
    const w = Math.max(90, tw(text) + 34), h = 30;
    return { w, h, cx: w / 2, draw(out, x, y) { const id = n ? reg(n, "pill") : ""; out.push('<g class="nd pill ' + cls + '" data-id="' + id + '"><rect class="sh" x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="15"/><text x="' + (x + w / 2) + '" y="' + (y + 19.5) + '">' + e(text) + "</text></g>"); } };
  }
  function diamond(text, n, reg, hex) {
    const w = Math.max(130, Math.min(340, tw(text) + 64)), h = hex ? 40 : 52;
    return { w, h, cx: w / 2, draw(out, x, y) {
      const id = reg(n, hex ? "loop" : "if");
      const d = hex ? "M" + x + " " + (y + h / 2) + "L" + (x + 16) + " " + y + "H" + (x + w - 16) + "L" + (x + w) + " " + (y + h / 2) + "L" + (x + w - 16) + " " + (y + h) + "H" + (x + 16) + "Z"
        : "M" + (x + w / 2) + " " + y + "L" + (x + w) + " " + (y + h / 2) + "L" + (x + w / 2) + " " + (y + h) + "L" + x + " " + (y + h / 2) + "Z";
      out.push('<g class="nd ' + (hex ? "k-loop" : "k-if") + '" data-id="' + id + '"><path class="sh" d="' + d + '"/><text x="' + (x + w / 2) + '" y="' + (y + h / 2 + 4.5) + '">' + e(text) + "</text></g>");
    } };
  }
  const line = (out, pts, arrow, cls) => out.push('<path class="ed' + (cls ? " " + cls : "") + '" d="M' + pts.map(p => p.join(" ")).join("L") + '"' + (arrow ? ' marker-end="url(#ar)"' : "") + "/>");
  const label = (out, x, y, t, anchor) => out.push('<text class="lb" x="' + x + '" y="' + y + '"' + (anchor ? ' text-anchor="' + anchor + '"' : "") + ">" + e(t) + "</text>");

  function seq(items, reg) {
    const blocks = items.map(n => node(n, reg));
    if (!blocks.length) return { w: 30, h: 0, cx: 15, empty: true, draw() {} };
    const cx = Math.max(...blocks.map(b => b.cx)), right = Math.max(...blocks.map(b => b.w - b.cx));
    const h = blocks.reduce((a, b) => a + b.h, 0) + GAP * (blocks.length - 1);
    return { w: cx + right, h, cx, draw(out, x, y) {
      let yy = y;
      blocks.forEach((b, i) => {
        if (i) line(out, [[x + cx, yy - GAP], [x + cx, yy]], true);
        b.draw(out, x + cx - b.cx, yy);
        yy += b.h + GAP;
      });
    } };
  }
  // Verzweigung: Hauptzweig nach unten, weitere Zweige rechts daneben (if/else, try/except, match/case)
  function branch(head, down, downLabel, sides) {
    const D = head, T = down;
    const cx = Math.max(T.cx, D.w / 2) + 4;
    let rx = Math.max(cx + D.w / 2 + 26, cx + (T.w - T.cx) + 34);
    const cols = sides.map(s => { const c = { s, x: rx }; rx += Math.max(s.b.w, 40) + 30; return c; });
    const top = D.h + GAP + 6, inner = Math.max(T.h, ...sides.map(s => s.b.h), 0);
    const merge = top + inner + 18;
    return { w: rx - 20, h: merge, cx, draw(out, x, y) {
      D.draw(out, x + cx - D.w / 2, y);
      // Hauptzweig
      if (T.empty) line(out, [[x + cx, y + D.h], [x + cx, y + merge]], false);
      else { line(out, [[x + cx, y + D.h], [x + cx, y + top]], true); T.draw(out, x + cx - T.cx, y + top); line(out, [[x + cx, y + top + T.h], [x + cx, y + merge]], false); }
      if (downLabel) label(out, x + cx + 7, y + D.h + 15, downLabel);
      // Seitenzweige
      cols.forEach((c, i) => {
        const bx = x + c.x + (c.s.b.empty ? 0 : c.s.b.cx), sy = y + D.h / 2;
        if (i === 0) line(out, [[x + cx + D.w / 2, sy], [bx, sy], [bx, y + (c.s.b.empty ? merge : top)]], !c.s.b.empty);
        else line(out, [[x + cols[i - 1].x + (cols[i - 1].s.b.empty ? 0 : cols[i - 1].s.b.cx), sy], [bx, sy], [bx, y + (c.s.b.empty ? merge : top)]], !c.s.b.empty);
        label(out, i === 0 ? x + cx + D.w / 2 + 6 : bx - 6, sy - 6, c.s.label, i === 0 ? null : "end");
        if (!c.s.b.empty) { c.s.b.draw(out, x + c.x, y + top); line(out, [[bx, y + top + c.s.b.h], [bx, y + merge]], false); }
      });
      const last = cols.length ? x + cols[cols.length - 1].x + (cols[cols.length - 1].s.b.empty ? 0 : cols[cols.length - 1].s.b.cx) : x + cx;
      if (cols.length) line(out, [[last, y + merge], [x + cx, y + merge]], false);
      out.push('<circle class="mg" cx="' + (x + cx) + '" cy="' + (y + merge) + '" r="3"/>');
    } };
  }
  function loop(n, reg) {
    const H = diamond(n.text, n, reg, n.kind === "for"), B = seq(n.body, reg);
    const P = 30, cx = P + Math.max(B.cx, H.w / 2);
    const rx = cx + Math.max(H.w / 2, B.w - B.cx) + 26;
    const top = H.h + GAP, bot = top + B.h + 16, h = bot + 26;
    return { w: rx + 10, h, cx, draw(out, x, y) {
      H.draw(out, x + cx - H.w / 2, y);
      line(out, [[x + cx, y + H.h], [x + cx, y + top]], true);
      label(out, x + cx + 7, y + H.h + 15, n.kind === "for" ? "nächster Wert" : "Ja");
      B.draw(out, x + cx - B.cx, y + top);
      // zurück zum Schleifenkopf
      line(out, [[x + cx, y + top + B.h], [x + cx, y + bot], [x + 12, y + bot], [x + 12, y + H.h / 2], [x + cx - H.w / 2, y + H.h / 2]], true, "back");
      // Schleife fertig
      line(out, [[x + cx + H.w / 2, y + H.h / 2], [x + rx, y + H.h / 2], [x + rx, y + h - 8], [x + cx, y + h - 8], [x + cx, y + h]], false);
      label(out, x + cx + H.w / 2 + 6, y + H.h / 2 - 6, n.kind === "for" ? "fertig" : "Nein");
    } };
  }
  function node(n, reg) {
    if (n.k === "stmt") return box(n, reg);
    if (n.k === "if") return branch(diamond(n.text, n, reg), seq(n.then, reg), "Ja", [{ b: seq(n.else, reg), label: n.elif ? "Nein (elif)" : "Nein" }]);
    if (n.k === "loop") { const L = loop(n, reg); return n.else && n.else.length ? seq2([L, seq(n.else, reg)]) : L; }
    if (n.k === "try") {
      const b = branch(pill("versuche", "k-try", n, reg), seq(n.body.concat(n.else || []), reg), "", n.handlers.map(h => ({ b: seq(h.body, reg), label: h.text, h })));
      return n.final && n.final.length ? seq2([b, seq(n.final, reg)]) : b;
    }
    if (n.k === "match") {
      const cs = n.cases || [];
      return branch(diamond(n.text, n, reg), seq(cs[0] ? cs[0].body : [], reg), cs[0] ? cs[0].text : "", cs.slice(1).map(c => ({ b: seq(c.body, reg), label: c.text })));
    }
    if (n.k === "with") return seq2([box({ kind: "other", texts: [n.text], lines: [n.line] }, reg), seq(n.body, reg)]);
    return box({ kind: "other", texts: ["…"], lines: [] }, reg);
  }
  function seq2(blocks) {
    const cx = Math.max(...blocks.map(b => b.cx)), right = Math.max(...blocks.map(b => b.w - b.cx));
    return { w: cx + right, h: blocks.reduce((a, b) => a + b.h, 0) + GAP * (blocks.length - 1), cx, draw(out, x, y) {
      let yy = y; blocks.forEach((b, i) => { if (i) line(out, [[x + cx, yy - GAP], [x + cx, yy]], true); b.draw(out, x + cx - b.cx, yy); yy += b.h + GAP; });
    } };
  }
  /** Diagramm als SVG; nodes: id → { n, kind, lines } */
  function render(chart, isFunc) {
    const nodes = [];
    const reg = (n, kind) => { nodes.push({ n, kind, lines: n.lines || (n.line ? [n.line] : []) }); return nodes.length - 1; };
    const startN = { lines: isFunc ? [chart.line] : [] };
    const S = pill(isFunc ? chart.title : "Start", "start", startN, reg), E = pill(isFunc ? "Ende der Funktion" : "Ende", "end", null, reg);
    const all = seq2([S, seq(chart.body, reg), E]);
    const out = [], pad = 18;
    all.draw(out, pad, pad);
    const W = Math.ceil(all.w + pad * 2), Hh = Math.ceil(all.h + pad * 2);
    nodes.forEach(x => { if (x.kind === "if" || x.kind === "loop") { x.inner = linesIn(x.n.then || x.n.body); x.other = linesIn(x.n.else); } });
    return { svg: '<svg xmlns="' + NS + '" width="' + W + '" height="' + Hh + '" viewBox="0 0 ' + W + " " + Hh + '"><defs><marker id="ar" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" class="arh"/></marker></defs>' + out.join("") + "</svg>", nodes, W, H: Hh };
  }
  // eigenständiges SVG (helle Farben eingebettet) für Skriva: als Bild in der Mitschrift und im PDF-Export
  const STYLE = '.nd .sh{fill:#fff;stroke:#b9c0d4;stroke-width:1.4}.nd .sh2{stroke:#b9c0d4;stroke-width:1.2;fill:none}' +
    '.nd text{font:12.5px "Segoe UI",system-ui,Arial,sans-serif;fill:#1f2335;text-anchor:middle}' +
    '.nd.k-if .sh{fill:#fff7e6;stroke:#f0b94a}.nd.k-loop .sh{fill:#eaf6ff;stroke:#6cb2f0}.nd.k-io .sh{fill:#effaf3;stroke:#7cc99a}' +
    '.nd.k-call .sh{fill:#f3efff;stroke:#a995ff}.nd.k-call .sh2{stroke:#a995ff}.nd.k-def .sh{stroke-dasharray:4 3;fill:#f7f8fb}' +
    '.nd.k-return .sh{fill:#f3efff;stroke:#a995ff}.nd.pill .sh{fill:#1f2335;stroke:#1f2335}.nd.pill text{fill:#fff;font-weight:600}' +
    '.nd.k-try .sh{fill:#fff1f3;stroke:#f39aa9}.nd.k-try text{font-weight:600}.ed{fill:none;stroke:#9aa3ba;stroke-width:1.4}.ed.back{stroke-dasharray:5 4}' +
    '.arh,.mg{fill:#9aa3ba}.lb{font:11px "Segoe UI",system-ui,Arial,sans-serif;fill:#6b7280}';
  function standalone(chart, isFunc) {
    const r = render(chart, isFunc);
    return { svg: r.svg.replace(/^(<svg[^>]*>)/, "$1<style>" + STYLE + "</style>"), w: r.W, h: r.H };
  }
  return { render, standalone };
})();

/* ---------- Fenster und Ablauf ---------- */
const Sim = {
  active: false, tab: null, runId: null, flow: null, charts: [], chart: 0, rendered: null, paused: false, speed: prefs.get("sim-speed", 4),
  buf: "", lastStep: null, prevVars: null, waitingInput: false, timer: 0, state: "idle", seen: new Set(), stepN: 0, err: null,
  el: $("sim"),
  build() {
    if (this.built) return;
    this.built = true;
    const st = prefs.get("sim-box", null);
    if (st) Object.assign(this.el.style, { left: st.left, top: st.top, width: st.width, height: st.height });
    this.el.innerHTML =
      '<div class="sm-head" id="smHead"><span class="sm-title">◉ Simulation</span><span class="sm-state" id="smState"></span><span class="spacer"></span>' +
      '<button class="btn sm sm-tonote" id="smToNote" hidden title="Ablaufdiagramm als Bild unter den Python-Block in der Mitschrift legen (kommt auch in den PDF-Export)">→ In Mitschrift</button>' +
      '<button class="ib sm" id="smBig" title="Größer / kleiner">⤢</button><button class="ib sm" id="smClose" title="Schließen">✕</button></div>' +
      '<div class="sm-ctrl">' +
      '<button class="sm-b" id="smRestart" title="Von vorne">⟲</button><button class="sm-b main" id="smPlay" title="Abspielen / Pause (Leertaste)">⏵</button>' +
      '<button class="sm-b" id="smStep" title="Nächster Schritt (F10)">⏭</button><button class="sm-b" id="smEnd" title="Ohne Anhalten bis zum Ende (oder zum nächsten Haltepunkt)">⏩</button>' +
      '<label class="sm-speed" title="Geschwindigkeit"><span>🐢</span><input type="range" id="smSpeed" min="0" max="9" step="1"><span>🐇</span></label>' +
      '<span class="spacer"></span><span class="small" id="smCount"></span><button class="sm-b stop" id="smStop" title="Simulation beenden">■</button></div>' +
      '<div class="sm-now" id="smNow"></div>' +
      '<div class="sm-body"><div class="sm-flow"><div class="sm-charts" id="smCharts"></div><div class="sm-canvas" id="smCanvas"></div></div>' +
      '<div class="sm-side"><div class="sm-sec">Variablen</div><div id="smVars" class="sm-vars"></div><div class="sm-sec" id="smStackHead">Aufrufe</div><div id="smStack" class="sm-stack"></div>' +
      '<div class="sm-sec">Ausgabe</div><pre id="smOut" class="sm-out"></pre><form id="smIn" hidden><input id="smInLine" placeholder="Eingabe für input() …" autocomplete="off" spellcheck="false"><button class="btn sm primary">OK</button></form></div></div>';
    $("smSpeed").value = this.speed;
    $("smSpeed").oninput = () => { this.speed = +$("smSpeed").value; prefs.set("sim-speed", this.speed); };
    $("smPlay").onclick = () => this.toggle();
    $("smStep").onclick = () => this.step();
    $("smEnd").onclick = () => this.toEnd();
    $("smRestart").onclick = () => this.start(this.tab);
    $("smStop").onclick = () => this.stop();
    $("smClose").onclick = () => this.close();
    $("smBig").onclick = () => { this.el.classList.toggle("big"); };
    $("smToNote").onclick = () => this.sendToNote();
    $("smIn").onsubmit = ev => { ev.preventDefault(); const v = $("smInLine").value; $("smInLine").value = ""; this.answer(v); };
    $("smCharts").onclick = ev => { const b = ev.target.closest("button"); if (b) { this.follow = false; this.showChart(+b.dataset.i); } };
    $("smCanvas").addEventListener("click", ev => { const g = ev.target.closest(".nd"); if (!g || !this.rendered) return; const n = this.rendered.nodes[+g.dataset.id]; if (n && n.lines[0] && this.tab === Tabs.cur) Ed.goto(n.lines[0]); });
    // Fenster verschieben
    $("smHead").addEventListener("mousedown", ev => {
      if (ev.target.closest("button") || this.el.classList.contains("big")) return;
      ev.preventDefault();
      const r = this.el.getBoundingClientRect(), dx = ev.clientX - r.left, dy = ev.clientY - r.top;
      const mv = m => { this.el.style.left = Math.max(0, Math.min(innerWidth - 120, m.clientX - dx)) + "px"; this.el.style.top = Math.max(0, Math.min(innerHeight - 60, m.clientY - dy)) + "px"; this.el.style.right = "auto"; this.el.style.bottom = "auto"; };
      const up = () => { removeEventListener("mousemove", mv); removeEventListener("mouseup", up); this.saveBox(); };
      addEventListener("mousemove", mv); addEventListener("mouseup", up);
    });
    new ResizeObserver(() => this.saveBox()).observe(this.el);
    this.el.addEventListener("keydown", ev => { if (ev.key === " " && !ev.target.closest("input")) { ev.preventDefault(); this.toggle(); } });
  },
  saveBox() { if (this.el.hidden || this.el.classList.contains("big")) return; const s = this.el.style; if (s.left) prefs.set("sim-box", { left: s.left, top: s.top, width: this.el.offsetWidth + "px", height: this.el.offsetHeight + "px" }); },
  setState(s, text) {
    this.state = s;
    $("smState").className = "sm-state s-" + s;
    $("smState").textContent = text || { load: "wird vorbereitet …", run: "läuft", pause: "pausiert", input: "wartet auf Eingabe", done: "fertig", error: "Fehler", stopped: "beendet", idle: "" }[s];
    $("smPlay").textContent = s === "run" ? "⏸" : "⏵";
    $("smPlay").disabled = $("smStep").disabled = $("smEnd").disabled = !(s === "run" || s === "pause");
    $("smStop").disabled = !this.active;
    document.body.classList.toggle("simming", this.active);
    $("btnStop").disabled = !this.active && !Run.busy;
  },
  async program(tab) {
    const name = tab.kind === "file" ? tab.name : "mitschrift.py";
    return { name: /\.pyw?$/i.test(name) ? name : "programm.py", src: Tabs.text(tab) };
  },
  // Ablaufdiagramm holen (läuft schnell, auch ohne Ausführen)
  async loadFlow(tab) { return this.flowFor(await this.program(tab)); },
  async flowFor(p) {
    const r = await HubPy.run({ script: { name: "codia_sim.py", src: SIM_SRC }, extra: { [p.name]: p.src }, args: ["flow", "$TMP/" + p.name] });
    let txt = "";
    await new Promise(res => { const off = HubPy.onEvent(ev => { if (ev.id !== r.id) return; if (ev.kind === "out") txt += ev.text; if (ev.kind === "exit") { off(); res(); } }); });
    const line = txt.split("\n").find(l => l.startsWith("\x1e"));
    if (!line) throw new Error("Das Ablaufdiagramm ließ sich nicht erstellen.");
    return JSON.parse(line.slice(1));
  },
  // Diagramme für Skriva: { charts: [{ title, svg, w }], src }
  exportFlow(f, src) {
    const charts = [f.main, ...f.funcs.map(x => Object.assign({ isFunc: true }, x))];
    return { src, charts: charts.map((c, i) => Object.assign({ title: i ? c.qual + "()" : "Hauptprogramm" }, Flow.standalone(c, i > 0))) };
  },
  canSend() { return !!(this.tab && this.tab.kind === "skriva" && this.tab.link && !this.tab.link.gone && this.flow && !this.flow.error); },
  syncSend() { const b = $("smToNote"); if (b) b.hidden = !this.canSend(); },
  sendToNote() {
    if (!this.canSend()) return;
    Link.push(this.tab, { flow: this.exportFlow(this.flow, Tabs.text(this.tab)) });
    toast("Ablaufdiagramm unter den Python-Block in der Mitschrift gelegt. Es kommt auch in den PDF-Export.", 4000);
  },
  setFlow(f) {
    this.flow = f;
    if (f.error) {
      this.charts = [];
      $("smCharts").innerHTML = "";
      this.syncSend();
      $("smCanvas").innerHTML = '<div class="sm-empty">⚠ Zeile ' + f.error.line + ": " + esc(f.error.msg) + "<br><small>Erst wenn Python den Code versteht, lässt sich das Ablaufdiagramm zeichnen.</small></div>";
      return false;
    }
    this.charts = [f.main, ...f.funcs.map(x => Object.assign({ isFunc: true }, x))];
    $("smCharts").innerHTML = this.charts.map((c, i) => '<button data-i="' + i + '">' + esc(i ? c.qual + "()" : "Hauptprogramm") + "</button>").join("");
    $("smCharts").hidden = this.charts.length < 2;
    this.renders = this.charts.map((c, i) => Flow.render(c, i > 0));
    this.syncSend();
    this.showChart(0);
    return true;
  },
  showChart(i) {
    if (!this.renders || !this.renders[i]) return;
    this.chart = i;
    this.rendered = this.renders[i];
    $("smCanvas").innerHTML = this.rendered.svg;
    [...$("smCharts").children].forEach((b, j) => b.classList.toggle("on", j === i));
    this.paint();
  },
  async start(tab = Tabs.cur) {
    if (tab && Ed.isAsm(tab)) { AvrBridge.open(tab, "simulate"); return; }
    if (!tab) { toast("Öffne zuerst ein Programm."); return; }
    if (tab.kind !== "skriva" && !isPyName(tab.name)) { toast("Simulieren geht mit Python-Programmen."); return; }
    if (!SIM_SRC) return;
    if (typeof Fmt !== "undefined") await Fmt.auto("simulieren", tab);
    if (Run.busy) await Run.stop();
    if (this.active) await this.stop(true);
    if (!await Env.ensure()) return;
    this.build();
    this.tab = tab; this.active = true; this.follow = true; this.err = null; this.seen = new Set(); this.prevVars = null; this.lastStep = null; this.stepN = 0;
    this.el.hidden = false;
    $("smOut").textContent = ""; $("smVars").innerHTML = ""; $("smStack").innerHTML = ""; $("smNow").innerHTML = "";
    this.setState("load");
    Ed.readOnly(true); Ed.mark(null); Lint.clearRuntime(tab);
    Panel.open("console"); Out.head("Simulation: " + tab.name);
    let f;
    try { f = await this.loadFlow(tab); } catch (e) { this.fail(e.message); return; }
    if (!this.setFlow(f)) { this.active = false; Ed.readOnly(false); this.setState("error", "Syntaxfehler"); Ed.mark(f.error.line, "err"); Ed.goto(f.error.line); this.now('<b class="e">Syntaxfehler in Zeile ' + f.error.line + "</b> · " + esc(errHelp("SyntaxError"))); return; }
    const p = await this.program(tab);
    const opts = { script: { name: "codia_sim.py", src: SIM_SRC }, extra: { [p.name]: p.src }, args: ["trace", "$TMP/" + p.name] };
    if (tab.kind === "skriva") opts.files = Object.assign({}, tab.link.files);
    else if (tab.kind === "file") opts.cwd = tab.parts.slice(0, -1);
    else opts.cwd = [];
    let r;
    try { r = await HubPy.run(opts); } catch (e) { this.fail(e.message); return; }
    this.runId = r.id; this.buf = "";
    this.paused = false;
    this.setState("run");
    this.now("Das Programm startet. Der lila Kasten zeigt, was <b>als Nächstes</b> ausgeführt wird.");
    this.send({ t: "go" });
  },
  fail(msg) { this.active = false; Ed.readOnly(false); this.setState("error", "Fehler"); this.now('<b class="e">' + esc(msg) + "</b>"); },
  send(m) { if (this.runId) HubPy.input(this.runId, JSON.stringify(m) + "\n"); },
  event(ev) {
    if (ev.id !== this.runId) return;
    if (ev.kind === "out") {
      this.buf += ev.text;
      let i;
      while ((i = this.buf.indexOf("\n")) >= 0) { const l = this.buf.slice(0, i); this.buf = this.buf.slice(i + 1); this.line(l); }
    } else if (ev.kind === "err") { this.output(ev.text, "err"); }
    else if (ev.kind === "exit") {
      if (this.buf) { this.line(this.buf); this.buf = ""; }
      this.runId = null;
      if (this.tab && this.tab.kind === "skriva" && ev.files) Link.filesBack(this.tab, ev.files);
      if (this.active) { this.active = false; Ed.readOnly(false); if (this.state === "run" || this.state === "pause" || this.state === "input" || this.state === "load") this.setState("stopped"); else this.setState(this.state); }
      $("smIn").hidden = true; $("inForm").hidden = true; this.waitingInput = false;
    }
  },
  line(l) {
    if (!l.startsWith("\x1e")) { this.output(l + "\n", "out"); return; }
    let m; try { m = JSON.parse(l.slice(1)); } catch (e) { return; }
    if (m.t === "step") this.onStep(m);
    else if (m.t === "out" || m.t === "err") this.output(m.s, m.t);
    else if (m.t === "echo") { this.output(m.s, "in"); }
    else if (m.t === "input") { this.waitingInput = true; this.setState("input"); $("smIn").hidden = false; $("inForm").hidden = false; $("smInLine").focus(); this.now("⌨ Das Programm wartet auf eine <b>Eingabe</b>" + (m.prompt ? " („" + esc(m.prompt.trim()) + "“)" : "") + ". Tipp sie unten rechts ein."); }
    else if (m.t === "done") this.onDone(m);
    else if (m.t === "error") this.onError(m);
    else if (m.t === "stopped") this.setState("stopped");
  },
  output(s, kind) {
    const o = $("smOut");
    const sp = document.createElement("span"); sp.className = "o-" + kind; sp.textContent = s; o.appendChild(sp);
    if (o.childNodes.length > 400) o.firstChild.remove();
    o.scrollTop = o.scrollHeight;
    Out.write(s, kind === "in" ? "in" : kind);
  },
  answer(v) {
    if (!this.waitingInput) return;
    this.waitingInput = false; $("smIn").hidden = true; $("inForm").hidden = true;
    this.send({ t: "in", s: v });
    this.setState(this.paused ? "pause" : "run");
  },
  chartFor(m) {
    if (m.func === "<module>") return 0;
    let i = this.charts.findIndex((c, j) => j && c.qual === m.qual);
    if (i < 0) i = this.charts.findIndex((c, j) => j && c.name === m.func);
    return i < 0 ? this.chart : i;
  },
  nodeAt(line) {
    if (!this.rendered) return -1;
    let best = -1;
    this.rendered.nodes.forEach((x, i) => { if (x.lines.includes(line)) best = i; });
    return best;
  },
  onStep(m) {
    if (m.event === "return" && m.func === "<module>") { this.send({ t: "go" }); return; }
    this.stepN = m.n;
    $("smCount").textContent = "Schritt " + m.n;
    if (m.event === "call") {
      const ci = this.chartFor(m);
      if (this.follow !== false && ci !== this.chart) this.showChart(ci);
    } else if (this.follow !== false) { const ci = this.chartFor(m); if (ci !== this.chart) this.showChart(ci); }
    this.explain(m);
    this.lastStep = m;
    this.seen.add(this.chart + ":" + this.nodeAt(m.line));
    this.paint(m);
    if (this.tab === Tabs.cur) Ed.mark(m.line, "sim");
    this.vars(m);
    // weiter: Haltepunkte, Pause, Tempo
    clearTimeout(this.timer);
    const bps = this.tab === Tabs.cur ? Ed.bpLines(Ed.view.state) : Ed.bpLines(this.tab.state);
    if (m.event === "line" && bps.includes(m.line) && !this.paused) { this.paused = true; this.setState("pause", "Haltepunkt Zeile " + m.line); return; }
    if (this.paused) { this.setState("pause"); return; }
    this.setState("run");
    this.timer = setTimeout(() => this.send({ t: "go" }), SPEEDS[this.speed]);
  },
  explain(m) {
    const prev = this.lastStep, line = m.line;
    let msg = "";
    if (m.event === "call") msg = "📞 Funktion <b>" + esc(m.func) + "</b> wird aufgerufen" + (Object.keys(m.locals).length ? " mit " + Object.entries(m.locals).map(([k, v]) => "<code>" + esc(k) + " = " + esc(v.r) + "</code>").join(", ") : "") + ".";
    else if (m.event === "return") msg = "↩ <b>" + esc(m.func) + "</b> ist fertig und gibt <code>" + esc(m.ret ? m.ret.r : "None") + "</code> zurück.";
    else if (prev && prev.event === "line" && prev.func === m.func) {
      const pn = this.rendered && this.rendered.nodes[this.nodeAt(prev.line)];
      if (pn && (pn.kind === "if" || pn.kind === "loop")) {
        const t = pn.n.text.replace(/ \?$/, "");
        if (pn.kind === "if") msg = pn.inner.has(line) ? "✔ Bedingung <code>" + esc(t) + "</code> ist <b>wahr</b> → Ja-Zweig." : "✘ Bedingung <code>" + esc(t) + "</code> ist <b>falsch</b> → " + (pn.other.has(line) ? "Nein-Zweig." : "weiter.");
        else if (pn.n.kind === "while") msg = pn.inner.has(line) ? "🔁 <code>" + esc(t) + "</code> ist <b>wahr</b> → die Schleife läuft weiter." : "⏹ <code>" + esc(t) + "</code> ist <b>falsch</b> → die Schleife ist fertig.";
        else msg = pn.inner.has(line) ? "🔁 Nächster Durchlauf der for-Schleife." : "⏹ Alle Werte durchlaufen → die for-Schleife ist fertig.";
      }
    }
    // geänderte Variablen
    const now = Object.assign({}, m.globals, m.locals), ch = [];
    if (this.prevVars) for (const [k, v] of Object.entries(now)) { if (v.f) continue; const o = this.prevVars[k]; if (!o) ch.push("<code>" + esc(k) + "</code> ist jetzt <code>" + esc(v.r) + "</code>"); else if (o.r !== v.r) ch.push("<code>" + esc(k) + "</code>: " + esc(o.r) + " → <b>" + esc(v.r) + "</b>"); }
    const src = this.tab ? Tabs.stateOf(this.tab).doc : null;
    const code = src && line <= src.lines ? src.line(line).text.trim() : "";
    this.now((msg ? msg + "<br>" : "") + (ch.length ? "✎ " + ch.slice(0, 4).join(" · ") + "<br>" : "") +
      (m.event === "line" ? '<span class="sm-next">Als Nächstes · Zeile ' + line + "</span> <code>" + esc(code.length > 70 ? code.slice(0, 69) + "…" : code) + "</code>" : ""));
  },
  now(html) { $("smNow").innerHTML = html; },
  paint(m) {
    const svg = $("smCanvas").querySelector("svg");
    if (!svg) return;
    svg.querySelectorAll(".nd.cur, .nd.err").forEach(g => g.classList.remove("cur", "err"));
    for (const k of this.seen) { const [c, id] = k.split(":"); if (+c === this.chart && id >= 0) { const g = svg.querySelector('.nd[data-id="' + id + '"]'); if (g) g.classList.add("seen"); } }
    const s = m || this.lastStep;
    if (!s && !this.err) return;
    const ln = this.err ? this.err.line : s.line;
    const id = (this.err ? this.chartFor(this.err) : this.chartFor(s)) === this.chart ? this.nodeAt(ln) : -1;
    const g = id >= 0 && svg.querySelector('.nd[data-id="' + id + '"]');
    if (!g) return;
    g.classList.add(this.err ? "err" : "cur");
    // sichtbar halten
    const box = $("smCanvas"), r = g.getBBox();
    const tx = r.x + r.width / 2 - box.clientWidth / 2, ty = r.y + r.height / 2 - box.clientHeight / 2;
    if (r.y < box.scrollTop + 20 || r.y + r.height > box.scrollTop + box.clientHeight - 20 || r.x < box.scrollLeft || r.x + r.width > box.scrollLeft + box.clientWidth)
      box.scrollTo({ left: Math.max(0, tx), top: Math.max(0, ty), behavior: SPEEDS[this.speed] > 150 ? "smooth" : "auto" });
  },
  vars(m) {
    const now = Object.assign({}, m.globals, m.locals);
    const row = (k, v) => {
      const o = this.prevVars && this.prevVars[k], changed = this.prevVars && (!o || o.r !== v.r);
      const val = v.items ? '<span class="sm-list">' + v.items.map((x, i) => '<i title="Index ' + i + '">' + esc(x) + "</i>").join("") + "</span>" : "<code>" + esc(v.r) + "</code>";
      return '<div class="sm-v' + (changed ? " ch" : "") + (v.f ? " fn" : "") + '"><b>' + esc(k) + "</b>" + val + '<span class="ty">' + esc(v.t) + (v.n != null && !v.items ? " · " + v.n : "") + "</span></div>";
    };
    const loc = Object.entries(m.locals || {}), glob = Object.entries(m.globals || {}).filter(([, v]) => !v.f || v.t === "function").sort((a, b) => (a[1].f ? 1 : 0) - (b[1].f ? 1 : 0));
    $("smVars").innerHTML = (m.func !== "<module>" ? '<div class="sm-grp">in ' + esc(m.func) + "()</div>" + (loc.length ? loc.map(([k, v]) => row(k, v)).join("") : '<div class="sm-none">keine lokalen Variablen</div>') + '<div class="sm-grp">global</div>' : "") +
      (glob.length ? glob.map(([k, v]) => row(k, v)).join("") : '<div class="sm-none">noch keine Variablen</div>');
    $("smStack").innerHTML = (m.stack || []).map((s, i, a) => '<span class="' + (i === a.length - 1 ? "on" : "") + '">' + esc(s.func === "<module>" ? "Hauptprogramm" : s.func + "()") + ' <small>Z. ' + s.line + "</small></span>").join('<em>›</em>');
    $("smStackHead").hidden = $("smStack").hidden = (m.stack || []).length < 2;
    this.prevVars = now;
  },
  onDone(m) {
    clearTimeout(this.timer);
    this.active = false; Ed.readOnly(false);
    this.setState("done", "fertig · " + m.n + " Schritte");
    if (this.tab === Tabs.cur) Ed.mark(null);
    this.lastStep = null;
    this.paint();
    if (m.globals) this.vars({ func: "<module>", globals: m.globals, locals: {}, stack: [] });
    this.now("🏁 Das Programm ist <b>fertig</b>" + (m.exit ? " (exit: " + esc(m.exit) + ")" : "") + ". Die Tabelle zeigt die Werte am Ende.");
  },
  onError(m) {
    clearTimeout(this.timer);
    this.err = m;
    this.active = false; Ed.readOnly(false);
    this.setState("error", ERR_DE[m.type] || m.type);
    const ci = this.chartFor(m); if (ci !== this.chart) this.showChart(ci); else this.paint();
    let info = null;
    try { info = m.line ? PyErr.build({ type: m.type, msg: m.msg, line: m.line }, Tabs.text(this.tab)) : null; } catch (e) {}
    if (this.tab === Tabs.cur && m.line) { Ed.mark(m.line, "err", info && info.col, info && info.end); }
    if (m.line) Lint.runtimeError(this.tab, m.line, (ERR_DE[m.type] || m.type) + ": " + m.msg, info);
    this.vars(m);
    const h = info && info.hint || errHelp(m.type, m.msg);
    this.now('<b class="e">⚠ ' + esc(ERR_DE[m.type] || m.type) + " in Zeile " + m.line + "</b> <code>" + esc(m.type + ": " + m.msg) + "</code>" + (h ? "<br>" + esc(h) : "") + "<br><small>Die Werte zeigen den Stand genau beim Fehler.</small>");
    Out.write((m.text || m.type + ": " + m.msg) + "\n", "err");
    Out.hint(m.type, m.msg, m.line, this.tab, info);
  },
  toggle() {
    if (this.state === "run") { this.paused = true; clearTimeout(this.timer); this.setState("pause"); }
    else if (this.state === "pause") { this.paused = false; this.setState("run"); this.send({ t: "go" }); }
  },
  step() { if (this.state !== "pause" && this.state !== "run") return; this.paused = true; clearTimeout(this.timer); this.setState("run"); this.send({ t: "go" }); },
  toEnd() {
    if (this.state !== "pause" && this.state !== "run") return;
    const bps = this.tab === Tabs.cur ? Ed.bpLines(Ed.view.state) : [];
    if (bps.length) { this.paused = false; this.speed = 9; $("smSpeed").value = 9; this.setState("run"); this.send({ t: "go" }); return; }   // bis zum nächsten Haltepunkt
    clearTimeout(this.timer); this.paused = false; this.setState("run", "läuft bis zum Ende …"); this.send({ t: "free" });
  },
  async stop(quiet) {
    clearTimeout(this.timer);
    if (this.runId) { this.send({ t: "stop" }); const id = this.runId; setTimeout(() => { if (this.runId === id) HubPy.stop(id); }, 600); }
    this.active = false; this.waitingInput = false;
    Ed.readOnly(false); if (this.tab === Tabs.cur && !this.err) Ed.mark(null);
    if (!quiet) this.setState("stopped");
  },
  close() { this.stop(true); this.el.hidden = true; this.setState("idle"); this.tab = null; },
  // Code geändert: Diagramm neu zeichnen, wenn das Fenster offen ist und gerade nichts läuft
  edited(tab) {
    if (this.el.hidden || tab !== this.tab) return;
    if (this.active) { this.stop(); this.now("Der Code wurde geändert – die Simulation wurde beendet. ⟲ startet sie neu."); return; }
    clearTimeout(this.redraw);
    this.redraw = setTimeout(async () => { try { const f = await this.loadFlow(tab); this.err = null; this.seen = new Set(); this.lastStep = null; this.setFlow(f); } catch (e) {} }, 700);
  }
};
if (HubPy) HubPy.onEvent(ev => Sim.event(ev));
$("btnSim").onclick = () => Sim.start();

/* ---------- Ablaufdiagramm für Skriva über den allgemeinen Kanal des HUB (ab HUB 2.7.0) ----------
   Skriva fragt mit „◇ Ablauf“ am Python-Block: hubBus.request("codia", "codia/flow", { src }) → { charts, src } */
if (window.hubBus && typeof window.hubBus.on === "function" && HubPy) window.hubBus.on(async m => {
  if (m.topic !== "codia/flow" || !m.request) return;
  const src = String((m.data && m.data.src) || "");
  try {
    if (!SIM_SRC) throw new Error("In Codia fehlt die Simulation.");
    if (!await Env.ensure()) throw new Error("In Codia ist noch keine Python-Umgebung eingerichtet.");
    const f = await Sim.flowFor({ name: "mitschrift.py", src });
    if (f.error) throw new Error("Python versteht den Code noch nicht (Zeile " + f.error.line + ": " + f.error.msg + ").");
    window.hubBus.reply(m.request, Sim.exportFlow(f, src));
  } catch (e) { window.hubBus.reply(m.request, null, e.message || String(e)); }
});
