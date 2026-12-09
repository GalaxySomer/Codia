"use strict";

/* ================= Live-Verbindung zu Skriva über den HUB =================
   Skriva schickt einen Python-Block („In Codia öffnen“) mit den Datei-Blöcken der Mitschrift. Jede Änderung hier
   geht sofort zurück in den Block, Änderungen in Skriva kommen sofort hierher. Beim Ausführen liegen die Datei-Blöcke
   als echte Dateien neben dem Skript; was das Programm daran ändert oder neu anlegt, landet wieder in der Mitschrift. */
const Link = {
  receive(job) {
    const b = job.block || {};
    let tab = Tabs.byJob(job.id);
    const files = (job.data && job.data.files) || {};
    const key = job.data && typeof job.data.key === "string" ? job.data.key : "";
    // derselbe Block noch einmal geöffnet: zum vorhandenen Tab springen statt einen neuen anzulegen
    // (gleicher Schlüssel, oder – nach neu geöffneter Mitschrift – gleiche Mitschrift und gleicher Code)
    if (!tab) {
      const src = String(b.src || ""), skr = Tabs.list.filter(t => t.kind === "skriva" && t.link && (t.link.source || "Skriva") === (job.source || "Skriva"));
      tab = (key && skr.find(t => t.link.key === key)) || skr.find(t => t.link.note === (job.note || "") && Tabs.text(t) === src) || null;
      if (tab) {
        Object.assign(tab.link, { job: job.id, gone: false, warned: false, files, note: job.note || tab.link.note, key: key || tab.link.key });
        if (job.name) tab.name = job.name;
        if (src !== Tabs.text(tab) || b.texts) this.update({ job: job.id, block: { src, texts: b.texts } });
        Tabs.render(); this.banner();
      }
    }
    if (!tab) {
      tab = Tabs.make({ kind: "skriva", name: job.name || "Python-Block", text: String(b.src || ""), texts: {} });
      SkText.set(tab, b.texts);
      tab.link = { job: job.id, source: job.source || "Skriva", note: job.note || "", files, gone: false, last: String(b.src || "") + "\u0000" + JSON.stringify(SkText.used(tab, b.src || "")), lastSrc: String(b.src || ""), key };
    }
    const isNew = !tab.link.shown;
    tab.link.shown = true;
    if (job.data && "pdf" in job.data) tab.link.pdf = job.data.pdf;
    Tabs.show(tab);
    this.list();
    // neue Verbindung: im Explorer erst einmal nur „Aus Skriva“ zeigen (ganzer Explorer jederzeit mit einem Klick)
    if (isNew && typeof Side !== "undefined") Side.linkOnly(true);
    if (typeof PdfPane !== "undefined") PdfPane.back();
    if (job.data && job.data.run) this.runFor(tab);
    else toast("Aus " + (job.source || "Skriva") + " geöffnet. Änderungen erscheinen sofort in der Mitschrift.", 3500);
  },
  // Skriva konnte den Code im Browser nicht ausführen: hier laufen lassen und die Ausgabe zurückschicken
  async runFor(tab) {
    tab.link.wantOut = true;
    if (Tabs.cur !== tab) Tabs.show(tab);
    toast("Skriva lässt diesen Code hier auf deinem PC laufen. Die Ausgabe erscheint auch in der Mitschrift.", 4500);
    try { await Run.start(tab); } catch (e) {}
    if (!(Run.busy && Run.tab === tab) && tab.link.wantOut) this.ranOut(tab, { error: "Codia konnte Python nicht starten. Ist in Codia eine Python-Umgebung eingerichtet?" });
  },
  ranOut(tab, run) {
    if (!tab.link || !tab.link.wantOut) return;
    tab.link.wantOut = false;
    this.push(tab, { run });
  },
  send: null,
  changed(tab) {
    if (!tab.link || tab.link.gone || tab.link.applying) return;
    if (!tab.link.send) tab.link.send = debounce(() => this.push(tab), 200);
    tab.link.send();
  },
  async push(tab, extra) {
    if (!Hub || !tab.link || tab.link.gone) return;
    const src = Tabs.text(tab), texts = SkText.used(tab, src);
    const sig = src + "\u0000" + JSON.stringify(texts);
    if (!extra && sig === tab.link.last) return;
    tab.link.last = sig;
    const r = await Hub.reply(tab.link.job, Object.assign({ type: "code", lang: "python", src }, Object.keys(texts).length || SkText.has(tab.link.lastSrc || "") ? { texts } : {}, extra || {}));
    tab.link.lastSrc = src;
    if (!r || !r.ok) { tab.link.gone = true; this.banner(); this.list(); if (!tab.link.warned) { tab.link.warned = true; toast((r && r.error) || "Die Mitschrift ist nicht mehr geöffnet.", 4500); } }
  },
  // Änderung aus Skriva (Code oder Datei-Blöcke)
  update(u) {
    const tab = Tabs.byJob(u.job);
    if (!tab) return;
    if ("pdf" in u) {
      const old = tab.link.pdf;
      // gleiche Datei wie zuvor: Inhalt (bytes bzw. text der Mitschrift) behalten, nur die Stelle ist neu
      tab.link.pdf = u.pdf && old && old.key === u.pdf.key && !u.pdf.bytes && u.pdf.text == null ? Object.assign({}, u.pdf, { bytes: old.bytes, text: old.text }) : u.pdf;
      if (typeof PdfPane !== "undefined") { if (tab === Tabs.cur) PdfPane.back(); else PdfPane.sync(); }
    }
    if (u.stop && Run.tab === tab) Run.stop();
    if (u.files) tab.link.files = u.files;
    if (u.note) tab.link.note = u.note;
    if (u.block && u.block.texts) { SkText.set(tab, u.block.texts); if (typeof u.block.src !== "string") tab.link.last = Tabs.text(tab) + "\u0000" + JSON.stringify(SkText.used(tab, Tabs.text(tab))); }
    if (u.block && typeof u.block.src === "string") { tab.link.last = u.block.src + "\u0000" + JSON.stringify(SkText.used(tab, u.block.src)); tab.link.lastSrc = u.block.src; }
    if (u.block && typeof u.block.src === "string" && u.block.src !== Tabs.text(tab)) {
      const st = Tabs.stateOf(tab), ch = Ed.replaceAll(st, u.block.src);
      if (ch) {
        tab.link.applying = true;
        if (tab === Tabs.cur) Ed.view.dispatch(ch); else tab.state = tab.state.update(ch).state;
        tab.link.applying = false;
      }
    }
    if (tab === Tabs.cur) this.banner();
    if (u.run) this.runFor(tab);
  },
  runOptions(tab) { return { script: { name: "mitschrift.py", src: Tabs.text(tab) }, files: Object.assign({}, tab.link.files) }; },
  // nach dem Lauf: geänderte und neue Dateien zurück in die Datei-Blöcke
  filesBack(tab, files) {
    const base = tab.link.files || {};
    const changed = Object.keys(files).filter(n => base[n] !== files[n]);
    if (!changed.length) return;
    const gone = tab.link.gone;
    this.push(tab, { files, filesBase: base });
    tab.link.files = files;
    Out.write("📄 " + (gone ? "Die Mitschrift ist nicht mehr geöffnet – nicht übernommen: " : "In die Mitschrift übernommen: ") + changed.join(", ") + "\n", "info");
  },
  closed(tab) { this.list(); if (typeof PdfPane !== "undefined") setTimeout(() => PdfPane.sync(), 0); },
  banner() {
    let b = $("edBanner");
    const tab = Tabs.cur;
    if (!tab || tab.kind !== "skriva") { if (b) b.remove(); return; }
    if (!b) { b = document.createElement("div"); b.id = "edBanner"; $("main").insertBefore(b, $("editorHost")); }
    const l = tab.link, files = Object.keys(l.files || {});
    b.className = "ed-banner" + (l.gone ? " gone" : "");
    b.innerHTML = (l.gone ? "<span><b>Verbindung getrennt</b> · die Mitschrift ist nicht mehr geöffnet</span>"
      : '<span>↔ Live mit <b>' + esc(l.source) + "</b>" + (l.note ? " · " + esc(l.note) : "") + "</span>") +
      (files.length ? '<span class="small" title="Diese Datei-Blöcke der Mitschrift kann das Programm mit open() lesen und schreiben">📄 ' + esc(files.join(", ")) + "</span>" : '<span class="small">Keine Datei-Blöcke</span>') +
      '<span class="spacer"></span><button class="btn sm" id="lbSave">Als Datei speichern</button>' + (l.gone ? "" : '<button class="btn sm" id="lbUnlink" title="Verbindung lösen; der Code bleibt hier offen">Lösen</button>');
    $("lbSave").onclick = () => Tabs.saveAs(tab);
    const un = $("lbUnlink");
    if (un) un.onclick = () => { l.gone = true; tab.kind = "untitled"; tab.dirty = true; delete tab.link; Tabs.render(); this.banner(); this.list(); };
  },
  list() {
    const ts = Tabs.list.filter(t => t.kind === "skriva");
    $("linkHead").hidden = $("linkList").hidden = !ts.length;
    document.body.classList.toggle("has-link", ts.some(t => !t.link.gone));
    if (!ts.length && typeof Side !== "undefined") Side.linkOnly(false);
    $("linkList").innerHTML = ts.map(t => '<button class="ti link' + (t === Tabs.cur ? " on" : "") + (t.link.gone ? " gone" : "") + '" data-id="' + t.id + '"><span class="tic">📒</span><span class="tn"><span>' + esc(t.name) + '</span><span class="li-sub">' +
      esc(t.link.gone ? "getrennt" : t.link.note || "Mitschrift") + "</span></span></button>").join("");
  }
};
$("linkList").addEventListener("click", e => { const b = e.target.closest(".ti"); if (b) { const t = Tabs.list.find(x => x.id === +b.dataset.id); if (t) Tabs.show(t); } });
if (Hub) {
  Hub.onEdit(job => Link.receive(job));
  if (Hub.onUpdate) Hub.onUpdate(u => Link.update(u));
  if (Hub.onSourceClosed) Hub.onSourceClosed(ids => { for (const t of Tabs.list) if (t.link && ids.includes(t.link.job)) t.link.gone = true; Link.banner(); Link.list(); });
}
