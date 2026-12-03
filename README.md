# Codia

Codia ist die Programmier-App im HUB: ein Code-Editor für Python wie eine richtige IDE, gemacht für Einsteiger und für das Zusammenspiel mit [Skriva](https://github.com/GalaxySomer/Skriva).

## Was Codia kann

- **Editor**: Python mit Farben, Vorschlägen und Schnipseln (`for`, `if`, `def` …), automatischem Einrücken, Klammern, Suchen/Ersetzen, Falten, Haltepunkten und Fehlerprüfung beim Tippen. Mehrere Dateien in Tabs, helles und dunkles Design.
- **Dateien**: Dateibaum des Ordners (Neu, Umbenennen, Löschen, im Explorer zeigen). Dateien speichern sich von selbst.
- **Ausführen (F5)**: Python läuft lokal auf dem PC – ohne Internet, mit jeder Bibliothek, mit `input()` in der Konsole. Fehlermeldungen werden auf Deutsch erklärt, die Zeile ist markiert.
- **Simulation (F6)** (Feature): Ein kleines Fenster zeigt das **Ablaufdiagramm** des Programms. Während es Schritt für Schritt läuft, leuchtet die aktuelle Stelle im Diagramm und im Code, daneben stehen alle Variablen (geänderte blinken kurz), die Aufrufe und die Ausgabe. Ein Satz erklärt, was gerade passiert („Bedingung ist wahr → Ja-Zweig“, „summe: 3 → 6“). Tempo-Regler, Pause, Einzelschritt (F10), bis zum Ende oder nächsten Haltepunkt. Bei einem Fehler bleibt die Simulation an der Fehlerstelle stehen – mit den Werten in genau diesem Moment.
- **Pakete** (Feature): pip mit Oberfläche. Beliebte Bibliotheken nach Themen (numpy, pandas, matplotlib, pygame, requests, openpyxl …) mit einem Klick installieren, entfernen oder aktualisieren, dazu Suche auf PyPI.
- **Beispiele** für den Einstieg, die sich gut simulieren lassen.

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

## Installieren

Über den [HUB](https://github.com/GalaxySomer/Mitschriften_HUB) ab Version 2.5.0: Codia erscheint unter **Alle Apps**.

## Aufbau

Gleicher Aufbau wie Skriva und Diaplot, damit der HUB Codia installieren und aktualisieren kann:

```
app/
  index.template.html     Grundgerüst der Oberfläche
  features.json           Features mit Namen und Beschreibung (von Hand gepflegt)
  manifest.json           Version, Features und Dateien mit SHA-256 (von tools/build.js erzeugt)
  core/js/050-codemirror.js   CodeMirror 6 (gebaut mit tools/codemirror, nicht von Hand ändern)
  core/js/1xx–9xx         Grundlagen, Umgebung, Dateien, Editor, Ausführen, Verbindung zu Skriva, App, Start
  features/simulation/    Simulationsfenster, Ablaufdiagramm (js) und data/codia_sim.py (Ablaufdiagramm aus dem AST, Ablaufverfolgung mit sys.settrace)
  features/pakete/        Paketverwaltung
tools/build.js            erzeugt app/manifest.json und dist/codia.html
tools/codemirror/         npm install && npm run build → app/core/js/050-codemirror.js
```

### Neue Version veröffentlichen

```
node tools/build.js            # Manifest aktualisieren: geänderte Features bekommen automatisch eine neue Version
git add -A && git commit && git push
```

### Schnittstelle zum HUB

Codia benutzt `window.hubPy` (Python), `window.hubFs` (Ordner) und `window.hubLink` (Skriva) aus dem HUB, siehe README des HUB.
