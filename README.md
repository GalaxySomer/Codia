# Codia

Codia ist die Programmier-App im HUB: ein Code-Editor für Python wie eine richtige IDE, gemacht für Einsteiger und für das Zusammenspiel mit [Skriva](https://github.com/GalaxySomer/Skriva).

## Was Codia kann

- **Editor**: Python mit Farben, Vorschlägen und Schnipseln (`for`, `if`, `def` …), automatischem Einrücken, smarten Klammern (steht schon etwas hinter dem Cursor, kommt die schließende Klammer direkt dahinter: `print|x` → `print(x)`), Suchen/Ersetzen, Falten, Haltepunkten und Fehlerprüfung beim Tippen. Mehrere Dateien in Tabs, helles und dunkles Design.
- **Dateien**: Dateibaum des Ordners (Neu, Umbenennen, Löschen, im Explorer zeigen). Dateien speichern sich von selbst.
- **Ausführen (F5)**: Python läuft lokal auf dem PC – ohne Internet, mit jeder Bibliothek, mit `input()` in der Konsole. Fehlermeldungen werden auf Deutsch erklärt, die Zeile ist markiert.
- **Simulation (F6)** (Feature): Ein kleines Fenster zeigt das **Ablaufdiagramm** des Programms. Während es Schritt für Schritt läuft, leuchtet die aktuelle Stelle im Diagramm und im Code, daneben stehen alle Variablen (geänderte blinken kurz), die Aufrufe und die Ausgabe. Ein Satz erklärt, was gerade passiert („Bedingung ist wahr → Ja-Zweig“, „summe: 3 → 6“). Tempo-Regler, Pause, Einzelschritt (F10), bis zum Ende oder nächsten Haltepunkt. Bei einem Fehler bleibt die Simulation an der Fehlerstelle stehen – mit den Werten in genau diesem Moment.
- **Debuggen wie in VS Code** (Feature): Haltepunkte links neben die Zeilennummer klicken, dann **🐞 Debuggen** (oder F5, solange links der Bereich 🐞 „Ausführen und Debuggen“ offen ist; Strg+F5 führt ohne Debuggen aus). Am Haltepunkt: Fortsetzen (F5), Prozedurschritt / Step Over (F10), Einzelschritt / Step Into (F11), Rücksprung / Step Out (Umschalt+F11), Neu starten (Strg+Umschalt+F5), Beenden (Umschalt+F5). F10 oder F11 ohne laufendes Debuggen hält in der ersten Zeile an. Links stehen **Variablen** (lokal und global, Listen und Objekte aufklappbar, geänderte Werte hervorgehoben), **Überwachen** (Watch: beliebige Ausdrücke, bleiben gespeichert), **Aufrufliste** (Klick zeigt die Variablen dieser Ebene) und **Haltepunkte**. Bei einem nicht abgefangenen Fehler hält es an der Fehlerstelle an. `input()` funktioniert. Läuft mit `data/codia_debug.py` (Python-Modul bdb) im Ordner der Datei.
- **Pakete** (Feature): pip mit Oberfläche. Beliebte Bibliotheken nach Themen (numpy, pandas, matplotlib, pygame, requests, openpyxl …) mit einem Klick installieren, entfernen oder aktualisieren, dazu Suche auf PyPI.
- **Assembler für den Arduino** (Feature): `.asm`-Dateien für den Arduino Uno (ATmega328P) mit Farben, Vorschlägen samt Erklärung jedes Befehls (auch beim Überfahren mit der Maus) und Fehlerprüfung beim Tippen. **F5** öffnet die Datei in [Assemblix](https://github.com/GalaxySomer/Assemblix): dort laufen Simulation mit Schaltung, Debugger und das Hochladen auf den echten Arduino. Änderungen gehen live in beide Richtungen, die Schaltung liegt als `.schaltung`-Datei neben der `.asm`-Datei.
- **Terminal mit Bash** (Feature): Reiter „Terminal“ unten neben der Ausgabe (Strg+Ö). Befehle wie in der Bash: `ls`, `cd`, `cat`, `grep`, `python`, `pip`, `git` …, mit Pipes und Umleitungen, Verlauf (↑/↓), Vervollständigen mit Tab, Strg+C bricht ab, Strg+L oder `clear` leert. Programme mit `input()` bekommen die Eingabe direkt. `codia datei.py` öffnet (oder erstellt) eine Datei im Editor. Codia nutzt die echte Bash, wenn es eine gibt (Git Bash unter Windows, bash unter Linux/macOS); sonst läuft die eingebaute **Codia-Bash** mit den gängigen Befehlen (`help` zeigt sie), unter Windows gehen dann auch die Befehle von cmd. Ein Klick auf das Kästchen neben „Terminal“ stellt auf Codia-Bash um. `python` und `pip` sind die aus `.venv`.
- **Code formatieren** (Feature): Umschalt+Alt+F (oder Menü ⋯) bringt den Code in Form. Python mit [black](https://black.readthedocs.io) (Codia installiert es bei Bedarf in `.venv`, Einsteiger ohne Nachfrage), HTML, CSS und JavaScript mit js-beautify, JSON eingebaut. Die Einstellung **Code formatieren** schaltet es automatisch ein: beim Speichern mit Strg+S, beim Simulieren oder bei beidem. Das automatische Speichern beim Tippen formatiert nie. Python-Blöcke aus Skriva mit Texten darin bleiben unverändert.
- **HTML, CSS, JavaScript, JSON** (installierbare Features, im HUB unter Codia → Features wählbar): Farben, Vorschläge und Fehlerprüfung beim Tippen.
  - **HTML mit Vorschau** (bringt CSS und JavaScript mit): `!` und Tab erzeugt ein Grundgerüst. F5 öffnet die Vorschau rechts daneben; sie aktualisiert sich beim Tippen („Live“), auch wenn eine eingebundene CSS- oder JS-Datei aus dem Ordner geändert wird (offene Tabs auch ungespeichert). `console.log` und Fehler der Seite erscheinen in der Ausgabe. Bilder mit relativem Pfad zeigt die Vorschau noch nicht.
  - **JavaScript**: F5 führt die Datei in einer abgeschotteten Seite aus, `console.log` und Fehler mit Zeile kommen in die Ausgabe, `prompt()` fragt nach Eingaben, ■ hält Timer an.
  - **CSS**: Fehler wie fehlende Klammern werden markiert, zu sehen ist es in der HTML-Vorschau.
  - **JSON**: Fehler mit genauer Stelle und deutscher Erklärung (z. B. „Komma nach dem letzten Eintrag ist in JSON nicht erlaubt“), F5 prüft die Datei und zeigt ihren Aufbau.
- **Beispiele** für den Einstieg, die sich gut simulieren lassen.

## Zwei Versionen, Farben und Farbschemata

Im HUB unter **Codia → Einstellungen** (ab HUB 2.5.1) wählt man die Version, die Farben und das Farbschema. Codia stellt sofort um, auch wenn es offen ist.

- **Einsteiger** (Standard): große, runde, ruhige Oberfläche mit wenig Text. Codia richtet Python ohne Nachfrage ein und installiert eine fehlende bekannte Bibliothek (auch bei abweichendem Importnamen wie `cv2`, `PIL`, `sklearn`) beim Ausführen selbst und startet das Programm noch einmal. Pakete zeigt nur die ausgewählten Bibliotheken mit Installieren/Entfernen. Fehler werden auf Deutsch erklärt.
- **Programmierer**: kompakte Profi-IDE. Explorer, Terminal mit Befehlszeile und Exit-Code, Probleme-Liste mit Originalmeldungen, Statusleiste mit Zeile/Spalte, Kodierung und Interpreter (`.venv`), **Befehlspalette** (Strg+Umschalt+P), Datei öffnen (Strg+P), Gehe zu Zeile (Strg+G), Terminal ein/aus (Strg+J). Pakete mit vollem pip-Zugriff: alle installierten Pakete inklusive pip, Installation mit Versionsangabe (`pandas==2.2.2`, `requests>=2.31`), PyPI-Abfrage mit Versionsauswahl, Neuinstallation, Updates prüfen und einzeln oder alle aktualisieren, `requirements.txt` installieren und per `pip freeze` schreiben.
- **Farben**: Hell, Dunkel oder Automatisch (wie in Windows eingestellt). Beide Versionen haben ein eigenes dunkles Design.
- **Farbschema**: Standard (Farben der Version), Ozean, Wald, Lavendel, Papier, Neon oder Hoher Kontrast. Jedes Schema färbt Oberfläche, Statusleiste und Code und hat eine helle und eine dunkle Fassung, die „Farben“ auswählt. In der Programmierer-Version wechselt man es auch in der Befehlspalette („Farbschema: …“).

Ohne HUB 2.5.1 gibt es dieselbe Wahl im Menü ⋯ unter „Version, Farben und Farbschema“.

## Python und Umgebung

Der HUB (ab 2.5.0) sucht Python auf dem PC. Gibt es keines, lädt er einmalig ein eigenes (python-build-standalone 3.12, ca. 25 MB) nach `%LOCALAPPDATA%\HUB\python`.
Codia legt im Ordner eine Umgebung `.venv` an; dorthin installiert **📦 Pakete** die Bibliotheken.

Codia benutzt den **Mitschriften-Ordner von Skriva**, solange man in Codia keinen eigenen Ordner wählt. Dadurch nutzen beide Apps dieselbe Umgebung:
Skriva-Python-Blöcke (Pyodide) bekommen reine Python-Pakete aus `.venv` direkt mit, Pakete mit kompilierten Teilen (numpy, pandas …) lädt Pyodide in seiner eigenen Fassung. Skriva blendet `.venv` im Explorer aus.

## Zusammenspiel mit Skriva

In Skriva hat jeder Python-Block den Knopf **⌘ Codia**. Der HUB startet Codia bei Bedarf und öffnet den Block als Tab „SKRIVA“.

- **Live in beide Richtungen**: Jede Änderung in Codia steht sofort im Block, jede Änderung im Block sofort in Codia.
- **Datei-Blöcke**: Das Skript sieht die Datei-Blöcke der Mitschrift als echte Dateien (`open("daten.txt")`). Ändert oder erzeugt es Dateien, landen sie wieder als Datei-Blöcke in der Mitschrift. Ändert man einen Datei-Block in Skriva, nutzt der nächste Lauf in Codia den neuen Inhalt.
- **Als Datei speichern** legt eine Kopie im Ordner an, **Lösen** trennt die Verbindung.

- **Texte im Code**: In einem Block aus Skriva macht ein `#` am Anfang einer leeren Zeile keinen Kommentar, sondern einen Textblock wie in Skriva (fett, kursiv, Überschrift, Listen, Farben, Markieren). In der Mitschrift teilt der Text den Python-Block, die Teile bleiben aber ein Programm und laufen zusammen. Esc oder ↓ am Ende springt zurück in den Code; Backspace in einem leeren Text macht wieder ein normales `#` daraus. „Als Datei speichern“ schreibt die Texte als Kommentare.

## Installieren

Über den [HUB](https://github.com/GalaxySomer/Mitschriften_HUB) ab Version 2.5.0: Codia erscheint unter **Alle Apps**.

## Aufbau

Gleicher Aufbau wie Skriva und Diaplot, damit der HUB Codia installieren und aktualisieren kann:

```
app/
  index.template.html     Grundgerüst der Oberfläche
  features.json           Features mit Namen und Beschreibung (von Hand gepflegt)
  manifest.json           Version, Features und Dateien mit SHA-256 (von tools/build.js erzeugt)
  core/js/050-codemirror.js   CodeMirror 6 (gebaut mit tools/codemirror, nicht von Hand ändern); CM.mods enthält die gemeinsamen Pakete für die Sprach-Features
  features/css, js, html, json   Sprachen: 27x-cm-*.js (gebaut mit tools/codemirror/build-langs.mjs) und 28x-lang-*.js (Anmeldung mit Langs.add, siehe 100-basis.js)
  features/format/        Formatierer: 275-beautify.js (js-beautify, gebaut), 510-format.js, data/codia_format.py (black)
  core/js/1xx–9xx         Grundlagen, Umgebung, Dateien, Editor, Ausführen, Verbindung zu Skriva, App, Start
  features/simulation/    Simulationsfenster, Ablaufdiagramm (js) und data/codia_sim.py (Ablaufdiagramm aus dem AST, Ablaufverfolgung mit sys.settrace)
  features/debug/         Debugger: Leiste, Bereich links (js, css) und data/codia_debug.py (bdb, Befehle über stdin, Meldungen als \x1e-JSON)
  features/pakete/        Paketverwaltung
  core/css/210-themes.css Farbschemata (von tools/themes.py erzeugt, nicht von Hand ändern)
  features/terminal/      Terminal: Oberfläche (js, css) und data/codia_shell.py (echte Bash oder eingebaute Codia-Bash, läuft über hubPy.run)
  features/avr/           AVR-Assembler (gleiche Dateien 360-assembler.js und 365-avr-sprache.js wie in Assemblix) und Verbindung zu Assemblix
tools/build.js            erzeugt app/manifest.json und dist/codia.html
tools/themes.py           Farbschemata: erzeugt 210-themes.css und die Wahl „Farbschema“ in features.json
tools/codemirror/         npm install && npm run build → app/core/js/050-codemirror.js und die gebauten Dateien der Sprach-Features
```

### Neue Version veröffentlichen

```
node tools/build.js            # Manifest aktualisieren: geänderte Features bekommen automatisch eine neue Version
git add -A && git commit && git push
```

### Schnittstelle zum HUB

Codia benutzt `window.hubPy` (Python), `window.hubFs` (Ordner), `window.hubLink` (Skriva, Assemblix) und `window.hubApp` (Einstellungen) aus dem HUB, siehe README des HUB.
Die Einstellungen (Version, Farben) stehen in `app/features.json` unter `settings` und kommen über `tools/build.js` ins Manifest; der HUB zeigt sie mit kleinen Vorschaubildern (`preview`).
