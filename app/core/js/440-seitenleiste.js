"use strict";

/* ================= Explorer (linke Leiste): minimieren und „nur die Verbindung zu Skriva“ =================
   « minimiert den Explorer zu einer schmalen Leiste, » klappt ihn wieder aus (gemerkt). Kommt ein Block aus Skriva,
   zeigt die Leiste erst einmal nur „Aus Skriva“; „Ganzen Explorer zeigen“ holt den Ordner jederzeit zurück. */
const Side = {
  zu: prefs.get("side-zu", false), only: false,
  apply() {
    document.body.classList.toggle("side-zu", this.zu);
    document.body.classList.toggle("side-link", this.only && !this.zu);
    dispatchEvent(new Event("resize"));
  },
  toggle(zu) { this.zu = zu == null ? !this.zu : !!zu; prefs.set("side-zu", this.zu); this.apply(); },
  linkOnly(on) { if (this.only === !!on) return; this.only = !!on; this.apply(); }
};
document.querySelectorAll("#side .side-min").forEach(b => { b.onclick = () => Side.toggle(true); });
$("sideOpen").onclick = () => Side.toggle(false);
$("sideAll").onclick = () => Side.linkOnly(false);
Side.apply();
