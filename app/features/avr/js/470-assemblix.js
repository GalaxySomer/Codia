"use strict";

/* ================= AVR-Assembler für den Arduino: Brücke zu Assemblix =================
   .asm-Dateien schreibt man direkt in Codia (Farben, Vorschläge, Erklärungen, Fehlerprüfung).
   Simulieren, Schaltung und das Hochladen auf den echten Arduino macht Assemblix: F5 öffnet die Datei dort,
   Änderungen gehen live in beide Richtungen (HUB ab 2.6.0). */
const AvrBridge = (() => {
  const L = window.hubLink && typeof window.hubLink.edit === "function" ? window.hubLink : null;
  const live = !!(L && typeof L.update === "function");
  const jobs = new Map();   // Auftrag → { tab }
  const TEMPLATE = `; Programm für den Arduino Uno (ATmega328P, 16 MHz)
; F5 öffnet es in Assemblix: Simulation mit Schaltung und Hochladen auf den Arduino
.include "m328pdef.inc"

.org 0x0000
    rjmp reset

reset:
    ldi r16, high(RAMEND)   ; Stapel einrichten
    out SPH, r16
    ldi r16, low(RAMEND)
    out SPL, r16
    sbi DDRB, DDB5          ; Pin 13 (LED L) als Ausgang

loop:
    sbi PINB, PINB5         ; LED umschalten
    rjmp loop
`;
  const keyOf = tab => tab.kind === "file" ? "file:" + tab.parts.join("/") : "tab:" + tab.id;
  const jobOf = tab => { for (const [id, j] of jobs) if (j.tab === tab) return id; return null; };
  async function open(tab, action) {
    if (!tab || !Ed.isAsm(tab)) { toast("Öffne zuerst eine .asm-Datei."); return; }
    if (!L) { toast("Assemblix gibt es nur im HUB (ab Version 2.6.0)."); return; }
    const data = { key: keyOf(tab), action: action || "simulate" };
    if (tab.kind === "file") data.file = tab.parts.slice();
    const r = await L.edit("assemblix", { block: { type: "code", lang: "asm", src: Tabs.text(tab), bps: Ed.bpLines(Tabs.stateOf ? Tabs.stateOf(tab) : Ed.view.state) }, name: tab.name, note: "Codia", data });
    if (!r || !r.ok) {
      if (r && r.error) toast(r.error === "Unbekannter Auftrag." ? "Assemblix gibt es ab dem HUB 2.6.0. Bitte den HUB aktualisieren und Assemblix dort installieren." : r.error, 6000);
      return;
    }
    const old = jobOf(tab); if (old) jobs.delete(old);
    const j = { tab };
    j.send = debounce(() => { if (Tabs.list.includes(j.tab) && !j.applying) L.update(r.job, { block: { src: Tabs.text(j.tab) } }); }, 150);
    jobs.set(r.job, j);
    toast(action === "upload" ? "In Assemblix geöffnet – das Hochladen startet dort." : "In Assemblix geöffnet. Änderungen gehen live hin und her.", 3500);
  }
  // Codia → Assemblix
  function changed(tab) {
    if (!live) return;
    const id = jobOf(tab);
    if (id) jobs.get(id).send();
  }
  // Assemblix → Codia: neuer Code
  if (L) L.onResult(r => {
    const j = jobs.get(r.job);
    if (!j || !r.block || typeof r.block.src !== "string") return;
    const tab = j.tab;
    if (!Tabs.list.includes(tab)) { jobs.delete(r.job); return; }
    if (r.block.src === Tabs.text(tab)) return;
    j.applying = true;
    try {
      const st = tab === Tabs.cur ? Ed.view.state : tab.state, ch = Ed.replaceAll(st, r.block.src);
      if (ch) { if (tab === Tabs.cur) Ed.view.dispatch(ch); else tab.state = tab.state.update(ch).state; }
      Tabs.changed(tab);
      if (tab.kind === "file" && typeof autosave === "function") autosave();
    } finally { j.applying = false; }
  });
  async function newFile() {
    if (Files.root) Files.create(null, "file", TEMPLATE).catch(() => {});
    else Tabs.newUntitled(TEMPLATE, "programm.asm");
  }
  return { open, changed, newFile, template: () => TEMPLATE, available: !!L };
})();
