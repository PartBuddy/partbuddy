# UI 2027 – Bereiche

Jede Ansicht und Fläche von PartBuddy mit Zweck, Zuständen und Foto. Stand: `main` bei `1cdd26f6` (04.12.2026), aus dem Code erhoben. Die Elemente je Bereich stehen in [elemente.md](elemente.md); Raster und Umsetzung je Bereich werden hier mit PR-Link nachgetragen.

## Teil 1: Shell und App-Rahmen


Umfang: `apps/desktop/src/renderer/src/shell/`, `App.tsx`, `main.tsx`, `styles.css`, Layout und Fenster.
Stand: `main` bei `1cdd26f6` (04.12.2026). Orte sind relativ zum Renderer (`apps/desktop/src/renderer/src`),
Hauptprozess-Orte tragen den Zusatz „(Hauptprozess)“. Elemente je Bereich: `elemente-shell.md`.

Klicktiefe zählt ab der Hauptansicht mit offenem Projekt (Startseite geschlossen). Abgeglichen mit
`docs/ui-inventur.md`, `docs/audits/ui-inventar-2026-11-09.md`, `docs/audits/ui-ux-audit-2026-11-09.md`,
`docs/design-system.md`; Abweichungen zur Vorarbeit stehen unter „Auffälligkeiten“.

---

### App-Rahmen und Layout (`App.tsx`, `styles.css`, `shell/chatWidth.ts`, `shell/ChatResizer.tsx`)
- Zweck: Fenster mit Titelleiste oben, Struktur links, 3D-Ansicht mit Zeitleiste in der Mitte, Chat rechts, Statusleiste unten; Startseite liegt darüber, der Arbeitsbereich bleibt darunter eingehängt.
- Erreichbar über: immer (Tiefe 0).
- Zustände: Startseite offen → Arbeitsbereich `inert` (`App.tsx:42`), Startseite darüber (`App.tsx:50`); Fenster scrollt nie (`styles.css:33`); dunkles Thema per `data-theme` oder System (`styles.css:14-23`); reduzierte Bewegung (`styles.css:52-73`). Fenster mindestens 960 × 600, Start 1440 × 900 (`main/index.ts:168-198`, Hauptprozess). Struktur 200–480 px, Standard 240 (`shell/ChatResizer.tsx:49-51`); Chat 320–760 px, Standard 420 (`shell/chatWidth.ts:7-9`). Fehlt: eingeklapptes Paneel (weder Struktur noch Chat lassen sich ausblenden), „Layout zurücksetzen“.
- Foto: Arbeitsansicht: [hell](fotos/vorher/work-light.webp) · [dunkel](fotos/vorher/work-dark.webp), Zoom 90 %: [hell](fotos/vorher/zoom-0.9-light.webp) · [dunkel](fotos/vorher/zoom-0.9-dark.webp), Zoom 125 %: [hell](fotos/vorher/zoom-1.25-light.webp) · [dunkel](fotos/vorher/zoom-1.25-dark.webp), Kontrastdesign: [hell](fotos/vorher/forced-colors-work-light.webp) · [dunkel](fotos/vorher/forced-colors-work-dark.webp)
- Auffälligkeiten: `chatWidth.ts:11` rechnet für die Struktur fest mit 240 px, seit N-09 ist sie bis 480 px ziehbar – bei 960 px Fensterbreite bleiben dann 160 px für die 3D-Ansicht. Scrollleisten haben keinen gemeinsamen Stil (nur zwei Stellen setzen `scrollbarWidth: 'thin'` inline). Cursor werden je Datei gesetzt, kein globaler Default.
- Umsetzung A10: Projekt-Paneel links mit Tabs Struktur · Zeitleiste · Parameter · Notizen (`shell/ProjectPanel.tsx`), Assistent rechts, beide einklappbar auf 48-px-Leisten (`shell/Panel.tsx`), ziehbar mit 24-px-Trenner, Doppelklick = Standardbreite; Breiten- und Fensterlogik in `shell/layoutWidths.ts` (Projekt 280–420, Standard 320 wie im Zielbild statt 200/264 laut Konzept, damit die vier Tabs und Parameternamen passen; Assistent 320–640, Standard 400; Ansicht ≥ 480; unter 1280 px nur das zuletzt benutzte Paneel offen), gespeichert unter `partbuddy.layout`; Befehle `layout.toggleProject` (Strg+B), `layout.toggleAssistant` (Strg+J), `layout.nextRegion`/`previousRegion` (F6/Umschalt+F6), `layout.reset` (auch Einstellungen › Allgemein › Paneele); Fenster mindestens 1024 × 640. Fotos: `.lokal/a10-fotos/`.

### Absturzanzeige (`main.tsx`)
- Zweck: ersetzt die weiße Seite nach einem nicht abgefangenen React-Fehler durch Text und „Neu laden“.
- Erreichbar über: automatisch nach einem Absturz.
- Zustände: nur Fehler (`main.tsx:27-39`). Kein Weg zur Logdatei, keine Fehlerkennung zum Melden.
- Foto: [hell](fotos/vorher/crash-light.webp) · [dunkel](fotos/vorher/crash-dark.webp) (Absturz per erzwungenem Renderfehler)
- Auffälligkeiten: Die Anzeige bleibt leer: `onUncaughtError` füllt `#root`, React leert den Container danach beim Abbau (Audit A0b, 04.12.2026). Knopf ohne `pressable`/Fokusring und ohne Autofokus (`main.tsx:33`); der Text verweist aufs Protokoll, nennt aber nicht, wo es liegt.

### Titelleiste (`shell/TitleBar.tsx`, `shell/BrandMark.tsx`, `shell/SettingsMenu.tsx`)
- Zweck: Logo als Umschalter Startseite/Projekt, Projektname mit Projektmenü, Speicherstand, Design-Aktionen, Verbindungsstatus zu SolidCraft, Einstellungen; zugleich Zugfläche des Fensters.
- Erreichbar über: immer (Tiefe 0).
- Zustände: Startseite offen → nur Logo, Status, Zahnrad (`TitleBar.tsx:112-119`); Teil „Kein Teil“ / „Neues Teil“ / Name (`TitleBar.tsx:90-91`); Speicherstand speichert/gespeichert/fehlgeschlagen (`TitleBar.tsx:139-160`); Verbindung sucht, nicht installiert, läuft nicht, startet, verbindet, verbunden, baut neu auf, verloren, nicht erreichbar (`TitleBar.tsx:18-28`, Texte `solidcraft.*`). Fehlt: Aktion am Status bei „nicht installiert“/„nicht erreichbar“, Grund und „Erneut versuchen“ bei „Nicht gespeichert“.
- Foto: Arbeitsansicht: [hell](fotos/vorher/work-light.webp) · [dunkel](fotos/vorher/work-dark.webp), Speicherstand: [hell](fotos/vorher/save-state-light.webp) · [dunkel](fotos/vorher/save-state-dark.webp), Logo-Hinweis: [hell](fotos/vorher/tooltip-home-button-light.webp) · [dunkel](fotos/vorher/tooltip-home-button-dark.webp)
- Auffälligkeiten: Speicherstand und Verbindungsstatus tragen ihre Erklärung als natives `title` auf Elementen in der Zugfläche (`styles.css:42-50` nimmt nur `button, a, input, [role=button]` heraus) – Drag-Regionen bekommen keine Maus-Hover, die Tooltips erscheinen dort nicht, per Tastatur nie. „Verbunden“ steht nur als grüner Punkt plus „SolidCraft 0.54.1“ (Zustand nur über Farbe). Begriffe schwanken: `app.design` „Teil“ / „Design“, `app.untitled` „New part“ neben `app.noDesign` „No design“.
- Umsetzung A8: Feld „Suchen oder Befehl … Strg K“ in der Mitte öffnet die Befehlssuche (`commands/CommandSearch.tsx`), wie Strg+K und Strg+Umschalt+P. W1: Treffer im Namen fett (`matchRanges`), gesperrte Zeilen mit Namen in Textstufe 11 statt der blassen Stufe 9.
- Umsetzung A11: neu aufgebaut nach Klickdummy: Logo | Projektmenü, Versionen (Knopf statt Symbol) | Rückgängig/Wiederholen, Speicherstand | Druckprüfungs-Chip (aus der Statusleiste, Popover nach unten, bei Hinweisen „Druckbereit · n Hinweise“) | Exportieren | Suchfeld rechts | Einstellungen; Startseite nur Logo, Suche, Einstellungen. Gruppen mit Trenner aus `shell/barGroup.ts`, Steuerelemente 28 px, Symbole 16 px. Wegfall über Container-Abfragen: Suchtext, dann Wortmarke und Versionen-Text, zuletzt „Gespeichert“. „Nicht gespeichert“ nennt den Grund im Tooltip (`app.save.failedHint`; einen Weg zum erneuten Speichern gibt es nicht, die nächste Änderung speichert wieder). Verbindungsstatus wandert in die Statusleiste. Fotos: `.lokal/a11-fotos/`.
- Umsetzung A15b: der Assistent sitzt zwischen Suche und Einstellungen (`assistant/AgentChip.tsx`, Klickdummy `ProviderMenu`): Punkt mit Zustand (Warnton ab 80 % Verbrauch oder Gesprächsgedächtnis), „Anbieter · Modell“ (`assistant.chip.provider.*`, Aufwand und voller Weg im Tooltip), Pfeil; unter 1024 px Leistenbreite nur Punkt + Modell, das Modell nie abgeschnitten. Projektmenü behält seinen Namen bis 200 px, die Suche weicht zuerst. Auf der Startseite kein Assistent: der Klickdummy zeigt dort keinen, und die Karte „Assistent“ der Startseite sagt selbst, wie er steht. Fotos: `.lokal/a15b-fotos/`.
- Nachbewertung A17 (Reste): die Suche weicht in Stufen, nie abgeschnitten: erst der Text, dann „Strg K“ (beide ganz oder gar nicht, Umbruch auf eine verdeckte zweite Zeile), zuletzt bleibt die Lupe mit gleichem Rand (mindestens 34 px). Ein Tooltip nennt Feld und Kürzel. Bei langer Druckampel („Nicht druckbereit · 3 Befunde“) ist das bei 1280 und 1024 px nur die Lupe.
- Reste 1024: zwischen Text und Kürzel die Stufe „Suchen“ wie im Zielbild `formular.webp`; das Feld umschließt jede Stufe, bis hinunter zum Lupen-Quadrat, statt leer in der Breite stehen zu bleiben (Platzhalter `@container/search`, Stufen 280/168/96 px).

### Projektmenü (`shell/ProjectMenu.tsx`)
- Zweck: Neues Projekt, Öffnen, Import, Datei einfügen, Umbenennen, Duplizieren, im Explorer zeigen, als Paket exportieren, in den Papierkorb.
- Erreichbar über: Klick auf den Projektnamen (Tiefe 1); Strg+N und Strg+O direkt.
- Zustände: deaktiviert ohne Headless-Verbindung (neu, öffnen, importieren), ohne Verbindung (einfügen), ohne Projekt (umbenennen, duplizieren, Papierkorb, Export) (`ProjectMenu.tsx:120`). Erfolg/Fehler als Hinweis (`ProjectMenu.tsx:159-165`, `177-181`). Fehlt: Begründung an deaktivierten Einträgen, Rückmeldung nach „Duplizieren“, Fehlerbehandlung bei „Im Explorer zeigen“ (`ProjectMenu.tsx:129`, `void api.reveal()` ohne `catch`).
- Foto: [hell](fotos/vorher/project-menu-light.webp) · [dunkel](fotos/vorher/project-menu-dark.webp)
- Auffälligkeiten: Die Vorarbeit (Inventar 09.11.) nennt F2 für den Umbenennen-Dialog – F2 gibt es nur im Strukturbaum. „Als Datei exportieren …“ konkurriert mit „Exportieren“ der Design-Aktionen. Strg+N/Strg+O sind stumm wirkungslos, solange SolidCraft nicht headless verbunden ist.

### Projekt umbenennen (`shell/ProjectMenu.tsx`, `RenameDialog`)
- Zweck: Namen des offenen Projekts (oder eines Startseiten-Projekts) ändern.
- Erreichbar über: Projektmenü › Umbenennen … (Tiefe 2).
- Zustände: ungültige Zeichen beim Tippen (`ProjectMenu.tsx:191-192`), leer → Speichern gesperrt (`:250`), Fehler `empty/exists/noProject/busy` (`:204`), technischer Fehler (`:207`), beschäftigt → Speichern gesperrt (`:250`). Fehlt: Lade-Anzeige am Knopf (`Button` kann `isPending`), Schließen-X.
- Foto: [hell](fotos/vorher/project-rename-invalid-light.webp) · [dunkel](fotos/vorher/project-rename-invalid-dark.webp)
- Auffälligkeiten: Überschrift baut `dialogTitleClass` von Hand nach (`:224`). Erfolg ohne Rückmeldung.

### Papierkorb-Bestätigung (`shell/ProjectMenu.tsx`, `TrashDialog`)
- Zweck: Rückfrage, bevor das offene Projekt in den Papierkorb der Startseite geht.
- Erreichbar über: Projektmenü › In den Papierkorb … (Tiefe 2).
- Zustände: offen (`alertdialog`, `:274`); danach Startseite + Erfolgs- oder Fehlerhinweis (`:157-165`). Fehlt: „Rückgängig“ im Erfolgshinweis.
- Foto: [hell](fotos/vorher/project-trash-dialog-light.webp) · [dunkel](fotos/vorher/project-trash-dialog-dark.webp)
- Auffälligkeiten: Englische Texte uneinheitlich: „bin“ / „recycle bin“, „chat“ / „conversation“, gerade gegen typografische Anführungszeichen (`project.trashTitle` gegen `project.trashed`).

### Design-Aktionen (`shell/DesignActions.tsx`)
- Zweck: Rückgängig, Wiederholen, Versionen, Exportieren, In SolidCraft öffnen – ohne den Assistenten.
- Erreichbar über: Titelleiste (Tiefe 0), Strg+Z/Strg+Y/Strg+Umschalt+Z, Chat-Befehle (`:108-121`).
- Zustände: deaktiviert ohne Verbindung, während der Assistent arbeitet, ohne Verlauf/Körper (`:51-53`, `:88-89`, `:196`); „In SolidCraft öffnen“ nur bei Headless (`:268`); Erfolg/Fehler als Hinweis (`:62-66`). Fehlt: Begründung an deaktivierten Knöpfen (Tooltips erscheinen an deaktivierten React-Aria-Knöpfen nicht), Name des Schritts beim Rückgängig.
- Foto: [hell](fotos/vorher/work-light.webp) · [dunkel](fotos/vorher/work-dark.webp)
- Auffälligkeiten: Tooltip „Wiederholen“ nennt nur Strg+Y, Strg+Umschalt+Z ist unsichtbar. Kein Kürzel für Export und Versionen. Hinweis nach „In SolidCraft öffnen“ nennt fest `Dokumente\PartBuddy`, obwohl der Projektordner einstellbar ist.

### Export-Menü (`shell/DesignActions.tsx`)
- Zweck: 3MF, STL, STEP, Teilen-Paket, direkt im gefundenen Slicer öffnen.
- Erreichbar über: Exportieren (Tiefe 1).
- Zustände: Slicer-Abschnitt nur, wenn SolidCraft welche findet (`:241`); Rückfrage bei roter Druckprüfung über `print/ExportConfirm` (`:152-159`); Erfolg mit „Im Ordner zeigen“ (`:63`), Fehler (`:66`). Fehlt: Ladezustand der Slicer-Liste (wird bei jedem Öffnen nachgeladen, `:166-174`), Hinweis wenn kein Slicer gefunden.
- Foto: [hell](fotos/vorher/export-menu-light.webp) · [dunkel](fotos/vorher/export-menu-dark.webp)
- Auffälligkeiten: Auslassungspunkte vertauscht: 3MF/STL/STEP öffnen einen Speichern-Dialog (`main/index.ts:961`, Hauptprozess), tragen aber kein „…“; „Teilen-Paket …“ trägt eines, legt aber ohne Dialog direkt einen Ordner an (`main/index.ts:990-997`). Fehlertexte aus dem Hauptprozess kommen englisch roh in den deutschen Hinweis (`throw new Error('the design has no project yet')`, 19 solcher Würfe in `main/index.ts`).
- Umsetzung A17: Formate tragen „…“ (Speichern-Dialog folgt), 3MF mit Marke „Empfohlen“; „Paket zum Teilen“ ohne „…“ und mit kurzer Beschreibung; Slicer-Abschnitt immer da mit Überschrift in normaler Schreibung, „Sucht Slicer …“ beim Laden und „Kein Slicer gefunden“ mit Hinweis; ausgeblendete Körper stehen vorher im Menü („1 ausgeblendeter Körper bleibt draußen“). Offen: Teilen-Paket öffnet den Explorer weiter selbst (Hauptprozess), Fehlertexte des Hauptprozesses roh.

### Versionen (`shell/VersionsDialog.tsx`)
- Zweck: Version mit Namen sichern, Liste nach Tagen, vergleichen, wiederherstellen, als Meilenstein behalten/umbenennen, als neues Projekt öffnen.
- Erreichbar über: Titelleiste › Versionen (Tiefe 1).
- Zustände: leer (`:319-322`), Liste (`:324-335`), nur Meilensteine (`:308-316`), Vergleich lädt/Fehler/Ergebnis (`:150-160`), Rückfrage beim Wiederherstellen (`:117-133`), Namensformular (`:108-116`), beschäftigt (`busy`, alle Knöpfe gesperrt), Fehler (`:301-305`). Fehlt: Ladezustand (`versions === null` zeigt nichts, `:319`), Ladefehler (wird zu „leer“, `:201-203`), Leerzustand des Filters „Nur Meilensteine“ ohne Treffer (leere Fläche).
- Foto: leer: [hell](fotos/vorher/versions-empty-light.webp) · [dunkel](fotos/vorher/versions-empty-dark.webp), eine Version: [hell](fotos/vorher/versions-one-light.webp) · [dunkel](fotos/vorher/versions-one-dark.webp), Wiederherstellen: [hell](fotos/vorher/versions-restore-confirm-light.webp) · [dunkel](fotos/vorher/versions-restore-confirm-dark.webp)
- Auffälligkeiten: „ …“ hinter „Wiederherstellen“ und „Als Meilenstein behalten“ hängt im Code (`:137`, `:143`), nicht im Übersetzungstext. Listenname zählt alle Versionen, auch wenn der Filter weniger zeigt (`:324`). Kein Kürzel.
- Umsetzung A18: neu aufgebaut als Liste neben Detail (Dialog `xl`, feste Höhe): oben Name + „Version speichern“ (lädt im Knopf, Hinweis auf die automatischen Versionen als Feldhinweis, Fehler am Feld); links die Versionen nach Tag (echte Abschnitte mit Überschrift, 28-px-Zeilen im Baumstil aus A16: Symbol nach Herkunft, Name, Uhrzeit; Pfeiltasten wählen), Zahl und Filter „Nur Meilensteine“ mit eigenem Leerzustand („Alle zeigen“); rechts die gewählte Version mit Bild, Name, Herkunft, relativer und absoluter Zeit, „Wiederherstellen …“ (Rückfrage als AlertDialog: der jetzige Stand wird vorher gesichert), „Mit jetzt vergleichen“ ↔ „Vergleich ausblenden“ (Abschnitt „Unterschied zu jetzt“, unveränderte Körper in einer Zeile, Fehler mit Ursache und „Erneut versuchen“), „Mehr“-Menü mit „Umbenennen …“/„Als Meilenstein behalten …“ (Hinweis: automatische behält PartBuddy nur 30) und „Als neues Projekt öffnen“. Benennen im Detail, Esc schließt nur das Formular. Fehler von Wiederherstellen/Projekt an der Version. Laden als Skelett, Ladefehler mittig mit Ursache, leer mit Symbol. Bewusst nicht: Feld „Notiz (optional)“ aus `dialog.webp` (kein Feld im Versionsspeicher; Zielbild-Bewertung rät ab), Nummern „Version 7“ aus dem Klickdummy (automatische Versionen werden ab 30 aufgeräumt, eine Positionsnummer verschöbe sich), Titelleisten-Menü des Klickdummys (der Einstieg aus A11 öffnet diesen Dialog). Offen: Änderungsstellen in der 3D-Ansicht zeigen (SH-143), Kürzel. Fotos: `.lokal/a18-fotos/versions-*`.

### Einstellungen – Rahmen, Suche, Navigation (`shell/SettingsDialog.tsx`, `shell/settingsIndex.ts`)
- Zweck: Dialog mit Suche über alle Optionen, sechs Abschnitten links, Optionen in Gruppen mit Hilfetext.
- Erreichbar über: Zahnrad (Tiefe 1), Strg+, ; „?“ öffnet direkt die Tastenkürzel; andere Stellen öffnen per `setSettingsSection(section, id)` direkt eine Option.
- Zustände: Abschnitt (`:923-990`), Suche mit Treffern/ohne Treffer (`:779-821`), Sprung zu einer Option mit Hervorhebung (`:84-110`). Fehlt: Ladezustand je Abschnitt (Abschnitte rendern `null`, bis alle Werte da sind, z. B. `:329`, `:525`, `:556`, `:597`, `:671`), Fehlerzustand (kein einziges `catch` an `platform().settings.*`/`setApp`).
- Foto: Allgemein: [hell](fotos/vorher/settings-general-light.webp) · [dunkel](fotos/vorher/settings-general-dark.webp), Suche: [hell](fotos/vorher/settings-search-light.webp) · [dunkel](fotos/vorher/settings-search-dark.webp), ohne Treffer: [hell](fotos/vorher/settings-search-empty-light.webp) · [dunkel](fotos/vorher/settings-search-empty-dark.webp)
- Auffälligkeiten: N-04 teilweise offen: bei aktiver Suche bleibt der zuletzt gewählte Abschnitt in der Navigation markiert. Dialoghöhe als Einzelwert `h-[min(54rem,…)]` (`:890`). Suchfeld-Leeren-Knopf ohne Tooltip (`:916`).
- Umsetzung A14: neu aufgebaut nach Zielbild `einstellungen.webp` (Variante B) und Klickdummy (`v2027/Settings.tsx`): Suchfeld im Kopf (Platzhalter „z. B. Sprache, Grafik, Drucker“, Strg+F springt aus dem ganzen Dialog hinein, kein „Strg K“), sieben Abschnitte links mit Tabler-Icons – Allgemein · Assistent · Drucker und Material · **3D-Ansicht** (neu) · SolidCraft · Tastenkürzel · Über; je Abschnitt Überschrift, Gruppen als Karten mit Zeilen (Name, Hilfe, Steuerelement rechts) und „Bereich zurücksetzen“ zuletzt (A-24); Einleitungssätze entfallen. SolidCraft bleibt eigener Abschnitt: viel eigener Inhalt (Pfad, Version, Fehler, Neustart), eigener Befehl `settings.solidcraft` und eigenes Zurücksetzen, das nicht mit Allgemein zusammenfallen soll. **3D-Ansicht** (Befehl `settings.viewport`, Zurücksetzen `viewport`): Darstellungsqualität, neu *Projektion beim Start* und *Darstellungsart beim Start* (gespeichert, beim Start angewandt und bei Wahl sofort gezeigt), Bildrate, Bevorzugte Grafikkarte, Ohne Grafikkarte zeichnen, Aktuelle Grafik, Neustart-Hinweis in derselben Karte. Nicht gebaut, weil die Ansicht es nicht kann: Navigation wie Fusion/SolidWorks/Blender/Onshape (B6), Kontrast erhöhen. Allgemein: Sprache als Auswahl („Systemsprache“), Farbschema Hell/Dunkel/System, Oberflächengröße als Auswahl der festen Stufen; Zurücksetzen Allgemein ohne Update-Suche und Grafik, „Alles zurücksetzen“ nimmt die Update-Suche mit. Suche: Navigation unmarkiert (N-04), erster Treffer mit „Enter“, Leerzustand mit „Suche leeren“. Laden/Fehler je Abschnitt bzw. Schalter (Skelett, `ErrorState` mit „Erneut versuchen“), Marken „Gilt nach Neustart“/„Ab nächstem Start“/„Ab nächstem Gespräch“ statt Sätzen im Hilfetext; lange Hilfetexte gekürzt; SolidCraft: „Pfad“ statt drittem „Programm“, Disclosure statt `<details>`, Download-Link wenn nichts gefunden; Über: Überschrift „Über“, Gruppe „Updates und Lizenz“, Fehler bei Logdatei/Updates gemeldet. Fotos: `.lokal/a14-fotos/`. Offen: Treffer nicht direkt änderbar (Klickdummy zeigt Steuerelemente in der Trefferliste), Suchwort nicht markiert, Update-Schalter auch im nicht aktualisierbaren Build (SH-347), Kein Kopieren der Version, kein „Im Explorer zeigen“ am Projektordner.

### Einstellungen › Zurücksetzen-Bestätigung (`shell/SettingsDialog.tsx`, `ResetButton`)
- Zweck: Abschnitt oder alles auf Standard zurücksetzen, nach einer Rückfrage im Popover.
- Erreichbar über: Bereich zurücksetzen (Tiefe 2–3) bzw. Über › Alles zurücksetzen (Tiefe 3–4).
- Zustände: offen, ausgeführt (`:192-198`). Fehlt: Fehlerzustand (kein `catch`, Popover bleibt offen), Lade-Anzeige.
- Foto: [hell](fotos/vorher/settings-reset-confirm-light.webp) · [dunkel](fotos/vorher/settings-reset-confirm-dark.webp)
- Auffälligkeiten: Bestätigung ist `primary` statt `danger`. A-24 offen: der Knopf steht gleichrangig neben jeder Abschnittsüberschrift (`:221`). „Allgemein zurücksetzen“ setzt laut Text auch die Update-Suche zurück, die unter „Über“ steht.

### Einstellungen › Allgemein (`shell/SettingsDialog.tsx`, `GeneralSection`, `GraphicsBlock`, `ProjectsFolderField`)
- Zweck: Sprache, Farbschema, Oberflächengröße, Startverhalten, Projektordner, 3D-Ansicht (Qualität, Grafikkarte, Software-Zeichnen, Grafik-Info, Bildrate).
- Erreichbar über: Zahnrad (Tiefe 1, öffnet hier).
- Zustände: Neustart nötig (Projektordner `:299-306`, Grafik `:447-454`), Projektordner vorgegeben (`:290`). Fehlt: Laden (Abschnitt leer bis alle drei Abfragen da sind, `:329`), Fehler bei jedem Speichern.
- Foto: [hell](fotos/vorher/settings-general-light.webp) · [dunkel](fotos/vorher/settings-general-dark.webp)
- Auffälligkeiten: „Grafikkarte“ heißt sowohl die Auswahl (`settings.gpuPreference.title`) als auch die Infozeile darunter (`settings.graphics.adapter`); der Hilfetext verweist auf „„Grafikkarte“ unten“. „Darstellung“ meint das Farbschema und steht in der Gruppe „Sprache und Darstellung“. Prozentwerte im Code gebaut (`` `${…} %` ``, `:377`), im Englischen falsch gesetzt.

### Einstellungen › SolidCraft (`shell/SettingsDialog.tsx`, `shell/EnginePanel.tsx`)
- Zweck: welches SolidCraft-Programm PartBuddy nutzt, Version, Unterstützung, anderes wählen, neu starten.
- Erreichbar über: Einstellungen › SolidCraft (Tiefe 2); auch im Erststart.
- Zustände: liest (`EnginePanel.tsx:96`), gefunden/nicht gefunden (`:61`), Herkunft automatisch/gewählt/vorgegeben (`:63-65`), Unterstützung (`:72-76`), Wahlfehler (`:84-88`), Neustart nötig (`:89-93`), beschäftigt (`:100-106`). Fehlt: Fehler beim Lesen (`engine()` ohne `catch`, bleibt bei „wird geprüft …“), Download-Link wenn nichts gefunden (nur im Erststart).
- Foto: [hell](fotos/vorher/settings-solidcraft-light.webp) · [dunkel](fotos/vorher/settings-solidcraft-dark.webp)
- Auffälligkeiten: A-31 offen: „Programm“ dreimal untereinander (Gruppe, Option, Feldlabel). A-08 teils offen: „unbekannt“ klein. Hilfetext nennt feste Versionen „0.40“/„0.30“ und „neuer Kern solidcore“ (Entwicklersprache).

### Einstellungen › Assistent (`shell/SettingsDialog.tsx`)
- Zweck: Assistent und Modell, Web-Recherche, Konstruktionsregeln.
- Erreichbar über: Einstellungen › Assistent (Tiefe 2).
- Zustände: Recherche- und Regelschalter erscheinen erst nach dem Laden (`:525`, `:556`). Fehlt: Lade- und Fehlerzustand.
- Foto: [hell](fotos/vorher/settings-assistant-light.webp) · [dunkel](fotos/vorher/settings-assistant-dark.webp)
- Auffälligkeiten: Die Erklärung der Regeln (`print.design.hint`: Chat-Wunsch geht den Schaltern vor) wird nirgends angezeigt; der Schlüssel ist ungenutzt. Gruppe „Arbeitsweise“ / „How it works“ ist nicht gleichwertig. `AssistantChoice` (assistant/) nicht in diesem Teil.

### Einstellungen › Drucker und Material (`shell/SettingsDialog.tsx`, `PrintSection`)
- Zweck: Druckerprofile und Materialien (`print/PrintProfilesEditor`), Schalter für die Hinweise der Druckprüfung.
- Erreichbar über: Einstellungen › Drucker und Material (Tiefe 2), Material-Menü der Statusleiste.
- Zustände: Hinweise erst nach Laden (`:556`). Fehlt: Lade-/Fehlerzustand der Schalter.
- Foto: [hell](fotos/vorher/settings-print-light.webp) · [dunkel](fotos/vorher/settings-print-dark.webp)
- Auffälligkeiten: Hilfetexte der Hinweise enden uneinheitlich („Nur ein Hinweis.“ gegen „Nur ein Hinweis, nie eine Sperre.“) und beginnen mal mit „Zeigt“, mal mit „Meldet“. Profileditor liegt in `print/` und ist nicht Teil dieser Aufnahme.
- Umsetzung A17: Inhalt neu im A14-Rahmen: Karte „Im Einsatz“ mit Zeilen „Drucker“ (Auswahl, setzt den Drucker in Gebrauch) und „Material für neue Teile“ (Auswahl statt Kontrollkästchen); Karte „Profile“ mit Reitern Drucker/Material, Liste mit ruhiger Fläche statt Akzent (Wählen = Öffnen, nicht mehr Aktivieren), Kopieren/Löschen als Symbolknöpfe, Marken „Im Einsatz“/„Dieses Teil“/„Standard“, leise „Gespeichert“-Zeile nach jedem Speichern; Karte „Zusätzliche Prüfungen“ (vorher „Hinweise der Druckprüfung“) mit einem Satz für alle, ausgeblendet solange der Toleranz-Assistent offen ist. Das Material steht wieder als reiner Text in der Statusleiste (wie im Zielbild), gewählt wird es in der Druckprüfung. `Group`/`Setting` dafür nach `shell/SettingsParts.tsx` gezogen.

### Einstellungen › Tastenkürzel (`shell/SettingsDialog.tsx`, `shell/shortcuts.ts`)
- Zweck: Übersicht der Kürzel, nur lesend, nach Allgemein, Konstruktion, 3D-Ansicht, Skizze.
- Erreichbar über: Einstellungen › Tastenkürzel (Tiefe 2), „?“ (Kürzel).
- Zustände: nur Liste.
- Foto: [hell](fotos/vorher/settings-shortcuts-light.webp) · [dunkel](fotos/vorher/settings-shortcuts-dark.webp)
- Auffälligkeiten: Die Übersicht kennt 21 Kürzel; im Code wirken weitere 30+ (Ansichtstasten 1/3/7/0/F, Strg+1/3/7, Umschalt+F, Umschalt+Ziffer, M, 5 in `viewer/ViewTools.tsx:37-58,279-304`; F2, Leertaste, Umschalt+F10 und Pfeile im Baum; Esc auf der Startseite; Pfeile/Enter/Esc am Rückroll-Balken und an den Trennern). Esc steht zweimal (Allgemein und 3D-Ansicht). Keine Anpassung.

### Einstellungen › Über (`shell/SettingsDialog.tsx`, `AboutSection`, `UpdatesBlock`)
- Zweck: Version, Updates, automatische Update-Suche, Lizenz/Quellcode/Spende, Logdatei, alles zurücksetzen.
- Erreichbar über: Einstellungen › Über (Tiefe 2); Hinweis „Herunterladen“ springt hierher.
- Zustände: Updates nicht verfügbar/noch nicht gesucht/sucht/aktuell/verfügbar/lädt/bereit/Fehler (`:675-694`). Fehlt: Lade-/Fehlerzustand für „Logdatei zeigen“, Update-Fehlerdetail.
- Foto: [hell](fotos/vorher/settings-about-light.webp) · [dunkel](fotos/vorher/settings-about-dark.webp)
- Auffälligkeiten: A-37 offen: Überschrift „PartBuddy“ statt „Über“, darunter die Gruppe „PartBuddy“ noch einmal; kein `SectionHead`, `settings.intro.about` ungenutzt. Schalter „Automatisch nach Updates suchen“ steht auch dann, wenn der Build sich nicht aktualisiert. Englisch: Knopf „Look for updates“, Hilfetext verweist auf „Check for updates“.

### Statusleiste (`shell/StatusBar.tsx`)
- Zweck: Einheit, Material, Druckprüfung, Körper-/Flächenzahl, Skizzen, Name unter dem Zeiger bzw. Auswahl, Bedienhinweis.
- Erreichbar über: immer (Tiefe 0); auf der Startseite leer.
- Zustände: Startseite (alles aus, `:29-61`), Körper vorhanden (`:36`), Skizzen/Skizze in Bearbeitung (`:45-50`), Fokus/Hover (`:52-55`), sonst Hinweis (`:58-60`). Fehlt: Leer-/Fehlerzustand bei verlorener Verbindung (Zahlen bleiben stehen).
- Foto: [hell](fotos/vorher/work-light.webp) · [dunkel](fotos/vorher/work-dark.webp)
- Auffälligkeiten: 11 px Schrift in 24 px Höhe; alle Erklärungen nur als natives `title` (nicht per Tastatur). A-29 offen: „mm“ ohne Funktion, Hinweis schneidet bei 960 px ab. Material-Menü und Druckprüfungs-Chip liegen in `print/` und sind nicht Teil dieser Aufnahme.
- Umsetzung A9: ein Angebot als Textlink neben der Druckprüfung (`commands/OfferActions.tsx`, Ort `status`, Obergrenze 1). Nachbewertung A17: Textlink statt Toast (ein Angebot, das am Zustand hängt, gehört in die stehende Leiste; Toasts melden Ereignisse, `toast-status.webp`); es fällt weg, solange das Assistenten-Paneel offen ist, das dieselben Angebote über dem Eingabefeld zeigt (vorher stand „n Befunde beheben lassen“ zweimal im Bild).
- Nachtrag A17-Reste 1024 (08.12.2026): ein einzelner Körper, den „Am Teil zeigen“ als `bodies` wählt, zählt für die Angebote als gewählter Körper (`selectionKind`), nicht als „nichts gewählt“.
- Umsetzung A11: gruppiert wie im Klickdummy: Verbindung (`shell/ConnectionStatus.tsx`: Punkt + Zustand in Worten, Live-Region, Version und Revision im Tooltip; bei nicht installiert/läuft nicht/verloren/nicht erreichbar ein Link zum nächsten Schritt: SolidCraft einrichten, Starten, Erneut suchen) | Körper · Flächen, Skizzen | Auswahl bzw. Bedienhinweis (nur mit Modell) | Angebot | Material-Chip | „mm“ rechts. `text-sm`, `tabular-nums`, Fokusname mit Tooltip statt `title`. Bei schmalem Fenster fällt zuerst der Bedienhinweis (< 1024 px Leistenbreite), dann das Angebot; auf der Startseite nur die Verbindung. Druckprüfungs-Chip jetzt in der Titelleiste.

### Strukturpaneel (`shell/StructurePanel.tsx`, `shell/Tree.tsx`)
- Zweck: Baum mit Körpern, Parametern, Notizen, Skizzen; auswählen, rahmen, ein-/ausblenden, umbenennen, reparieren, umwandeln, Druckstatus, Teile-Details; Breite und Abschnittshöhen ziehbar.
- Erreichbar über: immer (Tiefe 0) bei geladenem Modell.
- Zustände: Modell nicht bereit → ganzes Paneel weg (`StructurePanel.tsx:120`); Abschnitt leer (`:175-181`, `:275-281`), zugeklappt/offen gemerkt (`Tree.tsx:118-123`), viele versteckte Skizzen starten zu (`StructurePanel.tsx:273`); Zeile gewählt/ausgeblendet (`Tree.tsx:408-410`), in Bearbeitung (`StructurePanel.tsx:310`), Umbenennen (`:236`); Reparieren/Umwandeln beschäftigt (`:43-48`, `:63-68`). Fehlt: Ladezustand (Paneel verschwindet und springt), Rückmeldung beim Abbrechen des Umbenennens durch Wegklicken.
- Foto: [hell](fotos/vorher/work-light.webp) · [dunkel](fotos/vorher/work-dark.webp)
- Auffälligkeiten: Auge und Teile-Details-Pfeil haben kein Tooltip, nur `aria-label`; das Auge erscheint bei sichtbaren Körpern nur bei Hover/Fokus/Auswahl (`StructurePanel.tsx:32`). Umbenennen verwirft bei Fokusverlust still (`Tree.tsx:466-468`), anders als im Explorer. Skizzen lassen sich nicht umbenennen. Das Paneel hat keine sichtbare Überschrift („Struktur“ nur als `aria-label`).
- Umsetzung A16: eine gemeinsame Zeile für Baum, Parameter und Zeitleiste (`rowClass`/`rowTone`/`rowIcon`/`rowTool` in `shell/Tree.tsx`): 28 px, 13 px, Symbol 16 px, 24 px Einzug je Ebene ab dem 12-px-Rand, Auswahl `surface-selected` mit Akzent-Symbol wie im Zielbild, Fokusring innen, rechte Spalte für Zahl/Wert/Zustand. Abschnittsköpfe als Zeilen mit Zahl rechts, ohne Führungslinie. Symbol je Körperart (Körper, importiert, Netz, Normteil), Teile-Details-Pfeil am Zeilenanfang wie bei Ordnern (zu nur bei Hover/Fokus/Auswahl), Auge und Gedruckt-Kreis bei Hover/Fokus/Auswahl, Zustände (ausgeblendet, gedruckt) immer. Typeahead im Baum, Umbenennen übernimmt beim Wegklicken (Esc verwirft), Fokus zurück auf die Zeile; Fortschritt erst ab dem ersten gedruckten Teil; Skizze ohne Namen „Skizze 12“. Ganz leeres Teil: Leerzustand mit „Teil beschreiben“/„Datei einfügen …“; ohne Teil laden/Fehler/leer je Tab über `shell/NoPart.tsx` mit nächstem Schritt. Kontextmenü mit Kopf „Name · Art“ (`MenuHead` in `ui/Menu.tsx`, auch im Schritt-Menü), nur passende Einträge (Umwandeln nur bei Netz, Reparieren nur bei importierten Teilen, Gedruckt nicht bei Normteilen). Fotos: `.lokal/a16-fotos/`. Offen: Netzfarbe weiter mit Hex im nativen `title`; Skizzen nicht umbenennbar; kein „⋯“ an der Zeile.
- Nachtrag Teile-Baum und Baummenü (08.12.2026, Entscheidung Manuel, ersetzt die vom 14.11.2026): der ganze Baum scrollt als ein Bereich, die Abschnittsköpfe kleben oben; keine Abschnittshöhen mehr zum Ziehen.

### Baum-Kontextmenü (`shell/Tree.tsx`, Aktionen in `shell/StructurePanel.tsx`)
- Zweck: Aktionen einer Baumzeile.
- Erreichbar über: Rechtsklick, Kontextmenü-Taste oder Umschalt+F10 auf einer Körper- oder Skizzenzeile (Tiefe 1).
- Zustände: Körper: Umbenennen, Ausblenden/Einblenden, Isolieren, Alle Körper zeigen (nur wenn einer versteckt ist), Heranzoomen (`StructurePanel.tsx:191-221`); Skizze: Ausblenden/Einblenden, Heranzoomen (`:295-303`). Parameter und Abschnittsköpfe haben kein Menü.
- Foto: Kontextmenü: [hell](fotos/vorher/tree-context-menu-light.webp) · [dunkel](fotos/vorher/tree-context-menu-dark.webp), Umbenennen: [hell](fotos/vorher/tree-rename-light.webp) · [dunkel](fotos/vorher/tree-rename-dark.webp)
- Auffälligkeiten: Kein Löschen, kein Kopieren, keine Isolierung-aufheben; bei Skizzen fehlt der Kürzel-Hinweis „Leertaste“, obwohl sie wirkt. Das Menü der Zeitleiste öffnet per Linksklick, das des Baums per Rechtsklick – zwei Muster.
- Nachtrag Teile-Baum und Baummenü (08.12.2026): die Liste wiederholt die Symbolzeile nicht mehr (wie das Menü der Ansicht); das Menü passt bei 1024 × 640 ohne Scrollen. Notizen: „Löschen“ nur unter „Gefährlich“.

### Teile-Details (`shell/PartDetails.tsx`)
- Zweck: Stückzahl, gedruckte Stück, Filament und Notiz je Körper (Teileliste P6).
- Erreichbar über: Pfeil an der Körperzeile (Tiefe 1).
- Zustände: Normteil zeigt nur Anzahl (`:105`, `:114`); Speichern optimistisch, Fehler als Hinweis (`:40-48`). Fehlt: Zurücknehmen der lokalen Änderung nach Speicherfehler; Lade-/Leerzustand (Liste lädt still, `:24-37`).
- Foto: [hell](fotos/vorher/part-details-light.webp) · [dunkel](fotos/vorher/part-details-dark.webp)
- Auffälligkeiten: Filament und Notiz speichern erst beim Verlassen des Feldes (`:115`, `:120`), Enter tut nichts. Zahlenfelder ohne Plus/Minus. „Anzahl“ / „Copies“ ungleich.
- Umsetzung A16: Details eingerückt unter dem Körpersymbol als gesenkte Karte mit Rahmen; Filament speichert auch mit Enter; schlägt das Speichern fehl, wird die Teileliste neu gelesen und der lokale Wert zurückgenommen (Hinweis bleibt).

### Parameter (`shell/ParametersSection.tsx`, `shell/parameterRange.ts`)
- Zweck: benannte Werte des Designs, Favoriten oben, in Gruppen, Formeln eingeklappt; Länge direkt ändern mit Vorschau.
- Erreichbar über: Abschnitt im Strukturpaneel (Tiefe 0), Bearbeiten per Doppelklick/Enter/F2 (Tiefe 1).
- Zustände: leer mit „Assistent fragen“ (`:283-288`), Zeile/Feld (`:132-183`), Schieber für Favoriten mit Bereich (`:185-206`), ungültig/außerhalb/abgelehnt (`:101-102`, `:208-213`), Vorschau-Hinweis (`:214-218`), verworfen (`:170`), Fehler der Formel (`:176`), gesperrt während der Assistent arbeitet oder ohne Verbindung (`:236`). Fehlt: Ladezustand – beim Öffnen und bei jeder Revision ist die Liste kurz leer und zeigt „Noch keine Parameter“ (`:243`); Hinweis, warum eine Zeile gerade nicht bearbeitbar ist.
- Foto: bearbeiten: [hell](fotos/vorher/parameter-edit-light.webp) · [dunkel](fotos/vorher/parameter-edit-dark.webp), ungültig: [hell](fotos/vorher/parameter-invalid-light.webp) · [dunkel](fotos/vorher/parameter-invalid-dark.webp)
- Auffälligkeiten: Bearbeiten ist nur über Doppelklick/Enter/F2 erreichbar, nichts zeigt es an. Formel, Bereich und Erklärung nur im nativen `title` (`:111-113`, `:128`, `:176`). Kein Kontextmenü an Parametern.
- Umsetzung A16: Zeile wie im Zielbild und Klickdummy „Name … Wert mm“ ohne Spaltenkopf: Einheit an jedem Wert, Name links mit dem Platz, Wert so breit wie sein Inhalt; Favoritenstern und Formelzeichen klein in der rechten Spalte statt absolut über dem Text; ein Wert zum Ändern zeigt bei Hover einen dezenten Feldrahmen und öffnet auch per Einzelklick; Bearbeiten im `TextField` mit Einheit (A6), Hinweise darunter am Namen ausgerichtet; leerer Tab als `EmptyState` mit „Assistent fragen“; DE „Esc verwirft“. Offen: Formel, Bereich und Erklärung weiter im nativen `title` (Tests prüfen diese Texte), kein Grund am gesperrten Wert, kein Kontextmenü.
- Nachtrag B8 Projektpaneel (08.12.2026): die Vorlagen-Kommentare tragen eine kurze Beschriftung vor dem Semikolon (Hausregel aus `toolNotes.ts`), lange Namen werden nicht mehr mitten im Wort abgeschnitten; gleich breite Ziffern nur im Wert (Inters tabellarischer Bindestrich riss im Namen Lücken).

### Zeitleiste (`shell/Timeline.tsx`)
- Zweck: Schritte des Designs als Symbole, Fehler/Warnungen markiert, Rückroll-Balken, „Ans Ende“.
- Erreichbar über: unter der 3D-Ansicht (Tiefe 0), sobald das Design Schritte hat.
- Zustände: ohne Schritte ausgeblendet (`:230`); Schritt ok/Warnung/Fehler/unterdrückt/zurückgerollt (`:260-265`); Balken bewegt/beschäftigt (`:115`); zurückgerollt → „Ans Ende“ (`:346-358`); Fehler als Hinweis (`:238-240`). Fehlt: Leerzustand (Leiste verschwindet ganz), Ladezustand während des Neuaufbaus nach dem Loslassen.
- Foto: Arbeitsansicht: [hell](fotos/vorher/work-light.webp) · [dunkel](fotos/vorher/work-dark.webp), Tooltip: [hell](fotos/vorher/timeline-tooltip-light.webp) · [dunkel](fotos/vorher/timeline-tooltip-dark.webp), zurückgesetzt: [hell](fotos/vorher/timeline-rolled-back-light.webp) · [dunkel](fotos/vorher/timeline-rolled-back-dark.webp)
- Auffälligkeiten: Unbekannte Schrittarten fallen auf den englischen Typnamen zurück (`defaultValue: kind`, `:263`): `ConstructionPlane`, `Helix` u. a. haben keinen Schlüssel. Verblassen per `opacity-40` statt Token `opacity-disabled`. Rückroll-Hinweis nur als natives `title`.
- Umsetzung A16: Schritte als Zeilen des Projekt-Paneels (Art-Symbol links, Name, Zustand rechts: Fehler, Warnung, unterdrückt; unterdrückt durchgestrichen, zurückgerollt in `text-subtle` statt `opacity-40`), Rückroll-Balken im 24-px-Spalt; ein Tab-Stopp mit Pfeiltasten, Pos1/Ende und Typeahead. Menü per Klick, Rechtsklick, Menütaste und Umschalt+F10 (`useContextMenu`, ein Muster mit dem Baum), mit Symbolzeile (Werte ändern, Unterdrücken, Zurückrollen), Kopf „Name · Art“ und „Neuaufbau x ms“, Problemzeile, Gruppen Bearbeiten und Zeitleiste; Zeile bleibt markiert, solange Menü oder Werte offen sind; Werte-Popover rechts neben der Liste; „Ans Ende“ als `Button` in einer Fußleiste; unbekannte Arten heißen „Schritt“, neue Texte für Konstruktionsebene, Helix, Netz, importierter Körper, umgewandeltes Netz, Prägen; EN „Unsuppress“. Leerzustand mit Symbol und primärem „Teil beschreiben“. Offen: kein Umbenennen/Löschen eines Schritts (B-13), Ladezustand während des Neuaufbaus.
- Nachtrag B8 Projektpaneel (08.12.2026): zurückgerollt nennt die Fußleiste die Zahl der ausgelassenen Schritte („62 Schritte zurückgerollt“) neben „Ans Ende“.

### Zeitleiste › Schritt-Menü und Werte (`shell/Timeline.tsx`, `StepValues`)
- Zweck: Werte eines Schritts ändern, bis hierher zurückrollen, ans Ende, unterdrücken/aktivieren.
- Erreichbar über: Klick auf einen Schritt (Tiefe 1), „Werte ändern“ (Tiefe 2).
- Zustände: alles gesperrt, während der Assistent arbeitet (`:288`); „Ans Ende“ gesperrt ohne Rückrollung; Problemzeile bei Fehler/Warnung (`:294-298`); Werte laden/keine/Liste (`:199-207`). Fehlt: Fehlerzustand der Werte (wird zu „keine Werte“, `:173-175`).
- Foto: [hell](fotos/vorher/timeline-menu-light.webp) · [dunkel](fotos/vorher/timeline-menu-dark.webp)
- Auffälligkeiten: B-13 teils offen: kein Umbenennen, Löschen, Bearbeiten. Ladetext der Werte ist `hud.probing` „Wird in SolidCraft geprüft …“ – es wird nichts geprüft, sondern gelesen. Rechenzeit als `title` am Menükopf.

### Erststart (`shell/FirstStart.tsx`)
- Umsetzung A13: neu aufgebaut nach Zielbild `erststart.webp` (Variante C) und Klickdummy (`v2027/Dialogs.tsx` `FirstRun`): Stepper oben in gesenkter Leiste, jeder Schritt frei anspringbar (24 px, Haken bei erledigt, Warnton bei übersprungen, Zustand auch für Screenreader); Kopf mit Schrittüberschrift und Zustand rechtsbündig (Erledigt/Offen/Übersprungen – SolidCraft und Assistent nach echtem Zustand, Drucker und Projektordner erledigt, sobald gesehen, übersprungen, wenn ein späterer Schritt schon offen war; bei SolidCraft im Warnton „Fehlt“/„Zu alt“/„Neustart nötig“, beim Lesen neutral „Wird gesucht …“); Hinweis „Du kannst das alles später in den Einstellungen ändern.“; Fuß „Einrichtung überspringen“ links, Zurück (auf Schritt 1 gesperrt mit Grund)/Weiter rechts; eine feste Höhe für alle Schritte (Token `size-dialog-steps`). **Esc fragt** „Einrichtung überspringen?“ (AlertDialog, Fokus auf „Weiter einrichten“) statt still für immer zu überspringen. SolidCraft fehlt/zu alt: Fehlerzeile mit „SolidCraft {Version} herunterladen“ (Version aus `EngineInfo.recommended`, nicht mehr im Code) und „Erneut suchen“; gefunden ohne Download-Link. Ebenen als Tokens `--cs-z-dialog`/`--cs-z-dialog-raised`; ein erhöhter Dialog reicht seine Ebene an alle Dialoge in ihm weiter (Löschen-Rückfrage im Druckerschritt lag vorher darunter); die Befehlssuche liegt auf der hohen Ebene, damit Strg+K nicht unter dem Erststart aufgeht. Nur der Schrittinhalt scrollt, der Hinweis bleibt stehen. `Dialog` hat dafür `lead` (Inhalt über dem Titel). Offen: Startseite scheint hinter dem Dialog durch (Zielbild: ruhige Fläche); scheitert das Lesen von SolidCraft, zeigt der Kopf weiter „Wird gesucht …“ (der Schritt selbst zeigt den Fehler); bei 1024 × 640 steht „Programm wählen …“ im Fall „fehlt“ erst nach Scrollen; gewählte Assistenten-Zeile und „Drucker aus der Liste …“ im Hausstil der eingebetteten Bausteine.
- Zweck: Einrichtung in vier Schritten (SolidCraft, Assistent, Drucker und Material, Projektordner), jederzeit überspringbar, einmalig.
- Erreichbar über: automatisch beim ersten Start.
- Zustände: Schritt 1–4 (`:94-125`), Schritt 4 ohne geladene Einstellungen leer (`:120`, `info` null). Fehlt: Ladezustand vor dem ersten Schritt, Bestätigung beim Überspringen.
- Foto: Schritt 1: [hell](fotos/vorher/first-start-1-light.webp) · [dunkel](fotos/vorher/first-start-1-dark.webp), Schritt 2: [hell](fotos/vorher/first-start-2-light.webp) · [dunkel](fotos/vorher/first-start-2-dark.webp), Schritt 3: [hell](fotos/vorher/first-start-3-light.webp) · [dunkel](fotos/vorher/first-start-3-dark.webp), Schritt 4: [hell](fotos/vorher/first-start-4-light.webp) · [dunkel](fotos/vorher/first-start-4-dark.webp)
- Auffälligkeiten: Esc schließt und markiert die Einrichtung als erledigt (`:64-66` → `finish`) – ein versehentliches Esc überspringt sie für immer. Spätere Schritte im Stepper sind gesperrt (`:81`). Ebenen-Trick `overlayClass.replace('z-10','z-20')` (`:67`). Download-Link mit fester Version im Code (`:24`).

### Datei ablegen (`shell/FileDrop.tsx`, `shell/fileImport.ts`, `shell/projectSwitch.ts`)
- Zweck: eine gezogene Datei wird neues Projekt (Startseite) oder ins offene Design eingefügt.
- Erreichbar über: Datei aus dem Explorer aufs Fenster ziehen.
- Zustände: Ziehen über Startseite/Arbeitsbereich (`FileDrop.tsx:82`), über dem Chat aus (`:77`), unbekannte Art/kein Pfad (`:58-60`), importiert/Netz importiert/eingefügt (`projectSwitch.ts:22-27`, `fileImport.ts:40`), Fehler (`fileImport.ts:43`, `projectSwitch.ts:31`).
- Foto: [hell](fotos/vorher/file-drop-light.webp) · [dunkel](fotos/vorher/file-drop-dark.webp)
- Auffälligkeiten: Von mehreren Dateien wird nur die erste genommen, die übrigen still verworfen (`FileDrop.tsx:55`). Im Arbeitsbereich sagt die Fläche „Loslassen zum Einfügen in dieses Projekt“, auch wenn eine `.partbuddy`- oder `.sc`-Datei gezogen wird, die dann ein neues Projekt wird (`:62`).

### Hinweis (Toast) (`shell/Toast.tsx`)
- Zweck: Rückmeldung der letzten Aktion (Erfolg, Info, Fehler) mit optionaler Aktion und Schließen.
- Erreichbar über: automatisch über der Zeitleiste.
- Zustände: Erfolg (4 s, mit Aktion 8 s), Info und Fehler bleiben (`:51-59`); Update verfügbar (`:21-40`); SolidCraft neu gestartet (`:44-50`). Fehlt: Warteschlange (ein neuer Hinweis ersetzt den alten still), Pause beim Hovern/Fokus, „Rückgängig“ bei Papierkorb/Isolieren.
- Foto: [hell](fotos/vorher/notice-toast-light.webp) · [dunkel](fotos/vorher/notice-toast-dark.webp)
- Auffälligkeiten: Fehlertexte enthalten rohe, oft englische Meldungen des Hauptprozesses (`{detail}`, gekürzt auf 200 Zeichen). Zwei Formeln für dasselbe: „Das ging nicht:“ (`project.failed`) und „Das hat nicht geklappt:“ (`actions.failed`). Einige Erfolgstexte sind 40–50 Wörter lang (`structure.convertReduced`, `project.importedMesh`).

### Größenregler (`shell/ChatResizer.tsx`)
- Zweck: Breite von Chat und Struktur ziehen oder per Tastatur ändern (die Höhe der Baumabschnitte entfällt seit 08.12.2026).
- Erreichbar über: Kante zwischen den Paneelen bzw. Unterkante eines offenen Abschnitts (Tiefe 0, unsichtbar bis Hover/Fokus).
- Zustände: Ruhe (unsichtbar), Hover/Fokus (Linie), Ziehen (`:125`, `:161-163`). Fehlt: sichtbare Ruhe-Markierung.
- Foto: Hover: [hell](fotos/vorher/chat-resizer-hover-light.webp) · [dunkel](fotos/vorher/chat-resizer-hover-dark.webp), Fokus: [hell](fotos/vorher/chat-resizer-focus-light.webp) · [dunkel](fotos/vorher/chat-resizer-focus-dark.webp)
- Auffälligkeiten: X-06 offen: Griff in Ruhe `bg-transparent`, Trefferfläche 8 px. Hinweis nur als natives `title`. Der Struktur-Trenner nutzt den Chat-Hinweis aus `assistant.resizeHint` (Schlüssel im falschen Namensraum). Abschnitts-Trenner meldet `aria-valuenow` 0, solange der Abschnitt „so hoch wie seine Zeilen“ ist.

### Tastenkürzel (`shell/shortcuts.ts` und die Handler)
- Zweck: Tastatur- und Mausbedienung; `shortcuts.ts` ist laut Kommentar die Liste aller Kürzel.
- Erreichbar über: Tastatur; Übersicht in Einstellungen › Tastenkürzel.
- Zustände: Kürzel wirken nicht in Textfeldern (`DesignActions.tsx:23-26`, `ProjectMenu.tsx:35-38`, `SettingsDialog.tsx:853`); Strg+N/O nur bei Headless-Verbindung; Strg+Z/Y nur bei Verlauf und ruhendem Assistenten.
- Foto: [hell](fotos/vorher/settings-shortcuts-light.webp) · [dunkel](fotos/vorher/settings-shortcuts-dark.webp)
- Auffälligkeiten: Siehe „Einstellungen › Tastenkürzel“: die Liste ist unvollständig. Jede Datei hängt ihren eigenen `keydown`-Lauscher an `window` und prüft „im Textfeld?“ selbst (drei Varianten von `inTextField`). „M“ gilt in der Ansicht (Maße) und in der Skizze (Maß-Werkzeug); ob das Skizzen-Modal die Ansichtstaste abfängt, ist hier nicht geprüft.

## Teil 2: Assistent, Startseite, UI-Bausteine


Stand: Code auf `main` bei `1cdd26f6` (04.12.2026). Pfade relativ zu `apps/desktop/src/renderer/src`.
Zeilen geprüft am heutigen Code; Vorarbeit (`docs/ui-inventur.md`, `docs/audits/ui-inventar-2026-11-09.md`,
`docs/audits/ui-ux-audit-2026-11-09.md`, `docs/design-system.md`) nur abgeglichen. Viele Audit-Punkte
(C-01, C-02, C-03, C-04, C-07, C-08, A-07, A-16, A-18, A-19, A-33) sind im Code inzwischen behoben; was davon
offen bleibt, steht unten.

Klicktiefe: Der Assistent ist rechts in der Hauptansicht immer offen (kein Ein-/Ausklappen, `App.tsx:48`), Tiefe 0.
Die Startseite ist beim App-Start offen (`home/useStartPage.ts`), aus der Hauptansicht 1 Klick (Logo in der
Titelleiste, `shell/TitleBar.tsx:96`, oder Projektmenü). Tiefen auf der Startseite zählen ab Startseite.

---

## Assistent (`assistant/`)

### Chat-Panel, Rahmen (`assistant/AssistantPanel.tsx:743`)
- Zweck: Gespräch mit dem Assistenten neben der 3D-Ansicht; nimmt Text, Auswahl, Skizze, Foto und SVG an.
- Erreichbar über: immer sichtbar, Tiefe 0 (nur bei offener Startseite inert, `App.tsx:42`).
- Zustände: leer (`:793`), arbeitet (`:865`), streamt (`:729`), Ablage aktiv (`:768`), nicht am Ende gescrollt (`:870`), Sitzungstrenner früherer Chat (`:340`). Breite ziehbar (`shell/ChatResizer.tsx`, `:776`). Kein eigener Ladezustand beim Wiederherstellen eines gespeicherten Chats; kein Zustand „Chat leer, Assistent nicht bereit“ außer dem Hinweis oben.
- Foto: leer: [hell](fotos/vorher/chat-empty-light.webp) · [dunkel](fotos/vorher/chat-empty-dark.webp), Antwort: [hell](fotos/vorher/chat-answer-light.webp) · [dunkel](fotos/vorher/chat-answer-dark.webp)
- Auffälligkeiten: Überschrift „Assistent“ nur für Screenreader (`:783`); es gibt keinen sichtbaren Panelkopf und keinen „Neuer Chat“-Knopf im Panel, obwohl `assistant.contextFull` einen neuen Chat empfiehlt. 15 native `title=`-Tooltips in der Datei (nicht per Tastatur, anderer Look als `Tip`).
- Umsetzung A15a: Verlauf neu aufgebaut nach Zielbild `assistent.webp` (Variante A) und Klickdummy (`v2027/AssistantPanel.tsx`). Rahmen: Haarlinie unter der Überschrift, Chat beginnt 12 px darunter (vorher ~40 px Leerraum); leerer Chat ohne Funkel-Icon, Beispiele als 32-px-Zeilen mit Pfeil, Maß-Beispiel auf runde 5 mm. Karten neutral mit Kontur statt Schatten (`assistant/Fold.tsx` `card`), Nutzerblase grau statt Akzent. **Arbeitsprotokoll** (`WorkGroup`, `StepCard`, `ToolCall`): eine umrandete Liste je Anfrage, jede Zeile mit Statussymbol (gefüllter Haken, Ring, Kreuz, Schild bei Ablehnung), Text und Dauer („< 1 s“, „7 s“, „1 min 5 s“ – Zeiten aus dem Renderer, `startedAt`/`endedAt` an Werkzeugaufrufen, nicht im Archiv); während der Arbeit Kopf „In Arbeit“ mit laufender Zeit und offen, danach eine Zeile „n Schritte · m Abfragen“ mit Gesamtdauer, die aufklappt; einzelne Schritte/Abfragen in derselben Rahmung; Werkzeugnamen in Worten (`assistant.tool.name.*`, Änderungen über `describeToolCall`), Rohdaten unter eigener Aufklappzeile statt `<details>`; alle Zeilen klappen gleich (`Collapse`). Kein zweiter „Claude arbeitet“-Ring unter einem arbeitenden Protokoll. **Rückfrage/Plan**: Kopf mit Symbol und 15 px, Frage fett, Optionen als Radio ohne Akzentfüllung, „(empfohlen)“ hinter der Empfehlung, **Eigener Wert** als eigene Option mit Feld daneben (Tippen wählt sie), „Beantwortet“, Sperrgrund unter den Knöpfen, „Plan verwerfen“ statt „Abbrechen“, Sendefehler als Toast. **Fehlerkarte**: Titel je Grund („Kontingent erreicht“, „Anmeldung abgelaufen“, „Keine Verbindung“, „Schrittlimit erreicht“, „Die Antwort kam nicht zustande“), Warnton für Selbstlösbares, Gefahrton sonst; ein Satz mit nächstem Schritt, Knopf dafür zuerst (Neu anmelden, Zu ChatGPT wechseln, Erneut senden/Weiter – „Weiter“ jetzt auch nach zu vielen Schritten –, bei wartendem Kontingent ohne zweiten Weg „Anderen Assistenten wählen“), Anbietername statt fest „Claude“, Rohtext nur unter „Details“ mit Kopieren, Logdatei nur bei unbekannter Ursache. Fehlerzeile des Hauptprozesses als `ErrorState` (Art erklärt, Rohtext unter Details). **Hinweise**: „Claude Code ließ sich nicht starten“ mit Satz + Erneut prüfen + Logdatei, Programmausgabe unter Details; OpenCode abgemeldet neu, lokal mit „Einstellungen öffnen“, ChatGPT-Plan gesperrt mit eigenem Text und „Erneut prüfen“, API-Key-Freigabe als leiser letzter Knopf. **Antwort**: ältere Antworten in voller Farbe, Kopieren unter der Antwort (bei der neuesten immer sichtbar), Kopierfehler als Toast, Links mit Extern-Symbol. **Abschlussprüfung/Quellen** als Zeilen im Protokoll-Rahmen, Prüfbilder im Dreierraster, „Seite gelesen“, Extern-Symbol an jedem Link. **Warteschlange**: wartende Blase mit Anhängen, „Bearbeiten“ (zurück ins Eingabefeld), „Verwerfen“, „Jetzt senden“ mit Tooltip. Fotos: `.lokal/a15a-fotos/`. Offen: „Neuer Chat“/Verlauf im Kopf (Zielbild) gibt es als Funktion noch nicht; Gelenk-Panel liegt im Viewport, nicht im Assistenten.
- Umsetzung A15b: **Assistent in der Titelleiste** statt Chip in der Eingabe; das Menü (Popover nach unten, Befehl `assistant.menu`, auch in der Befehlssuche) hält Weg (Zeilen ohne Akzentfüllung), bei nicht bereitem Weg die Anmelde-/Einrichtungskarte des Chats, Modell und Aufwand, Modell je Arbeitsschritt, Zustand, **Verbrauchsübersicht** (Zeile je Fenster: Anteil, frei bis), Gesprächsgedächtnis, Kontoaktionen als 24-px-Knöpfe, „Vorschau“ mit Erklärung. **Eingabe** neu nach Zielbild und Klickdummy: ein Feldrahmen (Fokusring der Felder, kein Akzentrand; gesperrt eingesunken, Platzhalter nennt dann den Grund; auf einem Teil „Beschreib eine Änderung oder frag etwas …“), darin Anhänge als ruhige Chips (Auswahl mit Entfernen-X auch einzeln, Namen per Tooltip statt `title`, Fotogröße in KB/MB), Text, Werkzeugzeile mit Skizze und Foto (jetzt auch während einer Antwort, die Nachricht wartet dann) und Senden als Akzent-Quadrat; während der Arbeit „Stopp“ mit Esc im Tooltip, bei geschriebenem Text daneben „Senden, sobald fertig“. Offline-Zeile nur bei Cloud-Wegen. **Kontingent**: eine Linie mit der Fehlerkarte – ab 80 % „{Fenster}: n % des Kontingents verbraucht“, ab 100 % „Kontingent aufgebraucht, frei ab …“ (Uhrzeit, sonst Wochentag), jeweils „Details“; Fehlerkarte „Kontingent erreicht“ hat „Details“; beide öffnen das Menü auf dem Verbrauch. Senden bleibt bei 100 % frei (gemeldete Zahlen können veraltet sein, Zusatzverbrauch möglich; die Karte blendet „Erneut senden“ bis zur Freigabe aus). **Kontextknöpfe** als 32-px-Zeilen untereinander (Klickdummy `OfferBar`): Symbol der Aktion neutral, Arbeit für den Assistenten mit Funken-Symbol und Tooltip „schreibt die Bitte ins Eingabefeld“, voller Text im Tooltip, Reparatur dreht ihr Symbol, die anderen warten mit Grund. **SVG-Hinweis**: Kernaussage zuerst, schmalste Stelle und Gründe unter „Details“. **Skizzenblock**: Fokusring an der Zeichenfläche, WebP als Unterlage, „Frei“ statt „Skizze“ als Blatt, „Blatt leeren“, „Foto unterlegen“. **Foto groß** ohne Einzelwert-Höhen. OpenCode-Texte sagen „oben beim Assistenten“ statt „im Chip“. Fotos: `.lokal/a15b-fotos/`. Offen: Menü scrollt bei 900 px (Modell je Arbeitsschritt, #446); Blatt-Reiter und Aufwand behalten den Akzent des Hausbausteins `SegmentedControl`.

### Einrichtungs- und Anmeldehinweise (`assistant/AssistantPanel.tsx:97`, `AssistantSetup`)
- Zweck: Sagt, warum der gewählte Weg (Claude Code, ChatGPT, lokal, OpenCode) nicht arbeiten kann, und bietet den nächsten Schritt.
- Erreichbar über: oben im Chat, Tiefe 0, bedingt; auch im Erststart (`shell/FirstStart.tsx:113`).
- Zustände: prüfen (`:111`, `:122`, `:167` als `Busy`), ChatGPT wartet auf Browser (`:134`), nicht installiert (`:112`, `:168`), abgemeldet (`:147`, `:175`), kein Abo (`:190`), nicht verfügbar (`:112`, `:123`, `:147`, `:212`). Fehlend: OpenCode `signedOut` (Text `assistant.state.opencode.signedOut` existiert, `AssistantSetup` gibt `null`, `:119`); lokal `notInstalled`/`signedOut`; Erfolg ohne Rückmeldung (Karte verschwindet nur).
- Foto: keins – Aufnahme fehlt in audit.spec.ts; Schritte `agent-menu-chatgpt` und `composer-offline` scheitern (Timeout); nur lokal: .lokal/audit/offline/composer-offline-failed
- Auffälligkeiten: „nicht installiert“ nennt die Bezugsquelle nur im Text, kein Link/Knopf zum Download (`:170`, `:114`). ChatGPT „Plan nicht freigegeben“ zeigt ohne `detail` den Anmeldetext und den Knopf „Weiter mit ChatGPT“ (`:149-161`), der das Problem nicht löst. Claude Code „nicht verfügbar“ zeigt Rohdetails „Details: …“ (`:214`). Lokal „nicht verfügbar“ ohne Weg in die Einstellungen (`:125`).

### Leerer Chat, Einstieg (`assistant/AssistantPanel.tsx:793`)
- Zweck: Erste Anfrage erleichtern: Titel, Satz, Beispielknöpfe füllen das Eingabefeld.
- Erreichbar über: Tiefe 0, nur wenn der Chat leer und der Assistent bereit/arbeitend ist.
- Zustände: neues Teil (`:798` `start.title`), vorhandenes Teil mit Maßen (`:552`, `:571` mit gelesenen Parametern). Parameter-Lesefehler fällt still auf „Runde die Außenkanten …“ zurück (`:564`). Kein Ladezustand, während die Parameter gelesen werden (Beispiele springen nach).
- Foto: [hell](fotos/vorher/chat-empty-light.webp) · [dunkel](fotos/vorher/chat-empty-dark.webp)
- Auffälligkeiten: Beispiele sind lange Sätze als volle Karten; „Setze {name} auf {value} mm“ mit gerundetem 1,2-fachem Wert wirkt beliebig.

### Nutzernachricht (`assistant/AssistantPanel.tsx:257`)
- Zweck: Eigene Nachricht mit Anhängen, Auswahl und Aktionen.
- Erreichbar über: Tiefe 0 im Verlauf.
- Zustände: mit Auswahl (`:261`), Skizze (`:268`), SVG (`:274`), Foto(s) (`:280`), Vorschaubilder (`:286`). „Erneut senden“ deaktiviert, solange nicht bereit (`:308`), ohne Begründung.
- Foto: Antwort läuft: [hell](fotos/vorher/chat-streaming-light.webp) · [dunkel](fotos/vorher/chat-streaming-dark.webp), Antwort: [hell](fotos/vorher/chat-answer-light.webp) · [dunkel](fotos/vorher/chat-answer-dark.webp)
- Auffälligkeiten: Aktionen stehen links neben der Blase und nur bei Hover/Fokus (`MessageActions.tsx:45`). Auswahlnamen nur als nativer Tooltip (`:263`).

### Antwort und Markdown (`assistant/Answer.tsx:17`, `assistant/Markdown.tsx:43`)
- Zweck: Antwort des Assistenten als Markdown; ältere Antworten gekürzt („Mehr anzeigen“).
- Erreichbar über: Tiefe 0.
- Zustände: streamt (Caret, Wort-Einblenden, `Markdown.tsx:72`), ruhig/gekürzt (`Answer.tsx:22`), ausgeklappt (`:48`). Kein Fehlerzustand für abgebrochenes Rendering (Streamdown).
- Foto: Antwort: [hell](fotos/vorher/chat-answer-light.webp) · [dunkel](fotos/vorher/chat-answer-dark.webp), lang: [hell](fotos/vorher/chat-long-answer-light.webp) · [dunkel](fotos/vorher/chat-long-answer-dark.webp)
- Auffälligkeiten: Kopieren-Leiste liegt absolut oben rechts über dem Antworttext (`Answer.tsx:53`) und deckt bei Hover die erste Zeile ab. Codeblöcke haben „Code kopieren“, Tabellen sind fokussierbare Regionen „Tabelle“ (`Markdown.tsx:51`), Links öffnen ohne Kennzeichen „extern“.

### Nachrichtenaktionen (`assistant/MessageActions.tsx:19`)
- Zweck: Kopieren (alle) und Erneut senden (nur eigene Nachrichten).
- Erreichbar über: Hover oder Tastaturfokus auf der Nachricht, Tiefe 0.
- Zustände: kopiert (1,5 s Häkchen, `:22`), Kopierfehler nur in die Konsole (`:37`), Erneut senden deaktiviert (`:52`).
- Foto: [hell](fotos/vorher/chat-message-actions-light.webp) · [dunkel](fotos/vorher/chat-message-actions-dark.webp)
- Auffälligkeiten: „Erneut senden“ heißt englisch „Ask again“ – ungleich; gleicher deutscher Text wie `assistant.failed.retry` mit anderer Wirkung (nur Text, ohne Anhänge, `AssistantPanel.tsx:730`).

### Fehlerkarte einer Runde (`assistant/AssistantPanel.tsx:395`, `FailureCard`)
- Zweck: Warum eine Antwort scheiterte, und der Weg weiter (anmelden, anderer Weg, erneut senden, Details, Log).
- Erreichbar über: Tiefe 0, im Verlauf nach einer gescheiterten Runde.
- Zustände: Gründe `failed`, `error_during_execution`, `error_max_turns`, `rounds`, `signedOut`, `offline`, `limit` (mit/ohne Uhrzeit), `other` (`:233`, `:413`); OpenCode-Sonderfälle (`:415`); Wartezeit bis Kontingent frei blendet „Erneut senden“ aus (`:403`); kopiert (`:476`).
- Foto: [hell](fotos/vorher/chat-failed-light.webp) · [dunkel](fotos/vorher/chat-failed-dark.webp)
- Auffälligkeiten: Kontingent-Text sagt immer „bei Claude“, auch auf dem ChatGPT-Weg (`:418`). „Logdatei zeigen“ steht auch bei Gründen, die der Nutzer selbst löst (offline, Anmeldung). Rohtext wird bei 4 rem hart abgeschnitten, ohne „mehr“ (`:430`). „Kopiert“ setzt sich nie zurück (`:399`). Daneben gibt es eine zweite, schlichtere Fehlerzeile `kind: 'error'` (`:348`) ohne Aktion und mit untranslatiertem Text aus dem Hauptprozess.

### Abbruchzeile, Sitzungstrenner, Fehlerzeile (`assistant/AssistantPanel.tsx:329`, `:340`, `:348`)
- Zweck: Ruhige Zeilen im Verlauf: vom Nutzer gestoppt, frühere Sitzung, Fehlermeldung des Hauptprozesses.
- Erreichbar über: Tiefe 0, bedingt.
- Zustände: nur Anzeige.
- Foto: Abbruch: [hell](fotos/vorher/chat-stopped-light.webp) · [dunkel](fotos/vorher/chat-stopped-dark.webp), Sitzungstrenner: [hell](fotos/vorher/chat-earlier-session-light.webp) · [dunkel](fotos/vorher/chat-earlier-session-dark.webp), Fehlerzeile: [hell](fotos/vorher/chat-error-line-light.webp) · [dunkel](fotos/vorher/chat-error-line-dark.webp)
- Auffälligkeiten: Fehlerzeile zeigt `item.message` ungefiltert (Sprache des Hauptprozesses), ohne Kopieren/Log.

### Arbeitsprotokoll: Arbeitsgruppe, Abfragen, Schritt, Werkzeugaufruf (`assistant/WorkGroup.tsx:48`, `:11`, `assistant/StepCard.tsx:30`, `assistant/ToolCall.tsx:13`, `assistant/Fold.tsx:21`)
- Zweck: Was der Assistent getan hat, eingeklappt in eine Zeile je Anfrage; Schritte heben Flächen hervor und lassen sich wiederherstellen.
- Erreichbar über: Tiefe 0 (Zeile), 1 (aufgeklappt), 2 (Werkzeugdetails), 3 (rohe Daten `<details>`).
- Zustände: läuft (Spinner, `Fold.tsx:10`), fertig, Abfragen fehlgeschlagen (Badge, `WorkGroup.tsx:23`), Schritt angewendet/rückgängig/ersetzt (`StepCard.tsx:93`), aktueller Stand (`:88`), archiviert (`:99`), Zurückgehen läuft (`:34`, nur deaktiviert, kein Spinner), Zurückgehen gescheitert (Toast, `:50`), Werkzeug abgelehnt/läuft/fertig/fehlgeschlagen (`ToolCall.tsx:25`).
- Foto: [hell](fotos/vorher/chat-work-log-light.webp) · [dunkel](fotos/vorher/chat-work-log-dark.webp)
- Auffälligkeiten: Werkzeugname roh englisch (`ToolCall.tsx:37`, z. B. „execute“). Schritt klappt ohne Animation (`hidden`, `StepCard.tsx:112`), Fold animiert – uneinheitlich. „Zurück zu diesem Stand“ nur bei Hover/Fokus und deaktiviert ohne Begründung (`:105`). `<details>` in `ToolCall.tsx:43` ohne Hausfokusring.

### Rückfrage- und Plankarte (`assistant/QuestionCard.tsx:39`, `RoundCard :121`)
- Zweck: Plan freigeben/ändern/abbrechen oder bis zu vier Fragen mit Optionen beantworten.
- Erreichbar über: Tiefe 0, wenn der Assistent fragt.
- Zustände: offen (Akzentrand), beantwortet (`Answered`), Plan „baut“/„gebaut“/„abgebrochen“/„Änderung gewünscht“ (`:49`), unvollständig (`:227`), deaktiviert solange nicht bereit (`:66`, `:219`), Empfehlung vorgewählt (`:124`).
- Foto: Rückfrage: [hell](fotos/vorher/question-card-light.webp) · [dunkel](fotos/vorher/question-card-dark.webp), beantwortet: [hell](fotos/vorher/question-answered-light.webp) · [dunkel](fotos/vorher/question-answered-dark.webp), Plan: [hell](fotos/vorher/plan-card-light.webp) · [dunkel](fotos/vorher/plan-card-dark.webp), Plan gebaut: [hell](fotos/vorher/plan-built-light.webp) · [dunkel](fotos/vorher/plan-built-dark.webp)
- Auffälligkeiten: Knöpfe deaktiviert ohne Begründung, wenn SolidCraft fehlt oder der Assistent arbeitet. „Abbrechen“ meint „nicht bauen“ und klingt wie „Dialog schließen“. Beantwortet zeigt „Im Chat beantwortet“, auch wenn über die Karte geantwortet wurde. Kein Fehlerzustand, wenn das Senden der Antwort scheitert (`AssistantPanel.tsx:734` ohne `catch`).

### Abschlussprüfung (`assistant/ReviewLine.tsx:16`)
- Zweck: Zeigt, dass/wie der Assistent das Ergebnis vor „fertig“ geprüft hat, mit drei Ansichten.
- Erreichbar über: Tiefe 0 (Zeile), 1 (Bilder), 2 (Bild groß).
- Zustände: geprüft mit Bildern (`:44`), ohne Bilder (`:37`), Bilder fehlgeschlagen (`:33`), zurückgeschickt (`:18`), übersprungen.
- Foto: [hell](fotos/vorher/review-line-light.webp) · [dunkel](fotos/vorher/review-line-dark.webp)
- Auffälligkeiten: –

### Quellenkarte (`assistant/SourceCard.tsx:22`)
- Zweck: Websuche mit Treffern oder gelesene Seite der Recherche.
- Erreichbar über: Tiefe 0, bedingt (Recherche aktiv).
- Zustände: Suche mit/ohne Treffer (`:31`), Seite (`:47`), Seite ohne URL (unsichtbar, `:46`).
- Foto: [hell](fotos/vorher/source-card-light.webp) · [dunkel](fotos/vorher/source-card-dark.webp)
- Auffälligkeiten: Englisch „Read“ ist als Imperativ lesbar. Suchtreffer-Links ohne Extern-Symbol, Seitenlink mit (`:53`) – uneinheitlich.

### Wartende Nachricht (`assistant/AssistantPanel.tsx:831`)
- Zweck: Nachricht, die während eines Laufs geschrieben wurde, wartet; „Jetzt senden“ stoppt den Lauf.
- Erreichbar über: Tiefe 0, nach Senden während der Assistent arbeitet.
- Zustände: wartet (`:835`), stoppt (`:835`, „Jetzt senden“ deaktiviert `:852`).
- Foto: [hell](fotos/vorher/chat-queued-light.webp) · [dunkel](fotos/vorher/chat-queued-dark.webp)
- Auffälligkeiten: Anhänge der wartenden Nachricht sind in der Karte nicht sichtbar, nur der Text (`:837`).

### Eingabe (Composer) (`assistant/AssistantPanel.tsx:886`)
- Zweck: Text schreiben, Anhänge sehen/entfernen, Skizze/Foto öffnen, Weg wählen, senden/stoppen.
- Erreichbar über: Tiefe 0.
- Zustände: bereit / arbeitet / gesperrt (`data-state`, `:924`), offline (`:893`), SolidCraft fehlt (`:899`), Kontingent ≥ 80 % (`:905`), Auswahl 1/mehrere (`:926`, `:947`), Skizze/Foto/SVG angehängt (`:955`), Foto-Fehler (`:1116`), SVG-Fehler (`:1121`), Senden leer deaktiviert (`:1197`), Warteschlange (`:1174`). Fehlend: Hinweis, warum Skizze/Foto während eines Laufs gesperrt sind; Ladezustand beim Einlesen großer Fotos/SVG.
- Foto: leer: [hell](fotos/vorher/chat-empty-light.webp) · [dunkel](fotos/vorher/chat-empty-dark.webp), Skizzen-Hinweis: [hell](fotos/vorher/tooltip-composer-sketch-light.webp) · [dunkel](fotos/vorher/tooltip-composer-sketch-dark.webp), mit Foto: [hell](fotos/vorher/composer-photo-light.webp) · [dunkel](fotos/vorher/composer-photo-dark.webp)
- Auffälligkeiten: Textfeld ohne eigenen Fokusring, nur der Kartenrand wird Akzent (`:922`, `:1086`). Skizze/Foto-Knöpfe sind beim Arbeiten gesperrt (`:1148`, `:1161`), Einfügen per Strg+V geht aber (`:1087`) – widersprüchlich. Gesperrt-Zeile „Verbinde zuerst SolidCraft“ ohne Knopf. Stopp-/Senden-Tooltip baut `Tip` nach (`:1173`) und schreibt Kürzel als Text statt `Shortcut`. Lokale Befehle (`localCommand.ts`) laufen still ohne Rückmeldung im Chat (`:672`).

### Kontextknöpfe (`assistant/ContextButtons.tsx:21`, Regeln `assistant/contextRules.ts:32`)
- Zweck: Bis zu drei nächste Schritte über der Eingabe: reparieren, umwandeln, Befunde beheben lassen, Parameter anlegen lassen, an Slicer senden, 3MF exportieren, Vorschlag des Assistenten.
- Erreichbar über: Tiefe 0, nur wenn bereit und eine Regel greift (`:78`).
- Zustände: versteckt während des Laufs (`AssistantPanel.tsx:913`), arbeitet (alle deaktiviert, `:111`). Fehlend: sichtbarer Ladezustand beim Reparieren/Umwandeln, Erfolg/Fehler-Rückmeldung (kommt nur aus `useRepairBody`/`useConvertMesh`), Slicer-Suche fehlgeschlagen (still `null`, `:64`).
- Foto: Fläche gewählt: [hell](fotos/vorher/face-selected-light.webp) · [dunkel](fotos/vorher/face-selected-dark.webp), Kante gewählt: [hell](fotos/vorher/edge-selected-light.webp) · [dunkel](fotos/vorher/edge-selected-dark.webp)
- Auffälligkeiten: Ob ein Knopf sofort handelt oder nur das Eingabefeld füllt, zeigt nur die Iconfarbe (`:118`). Abgeschnittener Text ohne Tooltip (`:119`). Gruppe hat nur `aria-label` „Nächste Schritte“, keine sichtbare Überschrift. `disabled:opacity-50` statt Token (`:115`).
- Umsetzung A9: Regeln jetzt im Zustandsmodell `commands/offers.ts` (`offers(state, ort)`), das auch Befehlssuche, leeren Arbeitsbereich und Statusleiste speist; Verhalten der Chat-Leiste unverändert.

### Hinweis zur SVG-Zeichnung (`assistant/DrawingDetailNote.tsx:22`)
- Zweck: Warnt vor zu feinen Stellen für die Düse und bietet die passende Breite an.
- Erreichbar über: Tiefe 0 im Composer, wenn eine SVG angehängt ist.
- Zustände: Prüfung verzögert 300 ms (`:15`), grobes Raster (`:41`), zu fein (`:48`), alles fein (nichts).
- Foto: [hell](fotos/vorher/drawing-detail-light.webp) · [dunkel](fotos/vorher/drawing-detail-dark.webp)
- Auffälligkeiten: Text `drawingDetail.fine` ist ein sehr langer Satz in 12 px im Composer.

### Assistenten-Chip und -Menü (`assistant/AgentChip.tsx:356`, `AssistantChoice :238`)
- Zweck: Weg, Modell, Aufwand, Modell je Arbeitsschritt, Status, Verbrauch, Kontofunktionen.
- Erreichbar über: Chip im Composer (Tiefe 0), Menü Tiefe 1; dieselbe Auswahl auch in Einstellungen › Assistent (`shell/SettingsDialog.tsx:966`) und im Erststart (`shell/FirstStart.tsx:112`).
- Zustände: Ton grün/neutral/warn (`:29`), Kontext ≥ 80 % (`:282`), Verbrauch ≥ 80 % (`:431`), angeheftet (`:101`), Weg nicht verfügbar mit Grund (`:295`), Erststart mit eingeklapptem „Erweitert“ (`:266`).
- Foto: [hell](fotos/vorher/agent-menu-light.webp) · [dunkel](fotos/vorher/agent-menu-dark.webp)
- Auffälligkeiten: **Fehler:** `t('assistant.context', …)` (`:283`) zeigt auf ein Objekt (`assistant.context.*` sind die Kontextknöpfe), unterhalb 80 % erscheint also die i18next-Fehlermeldung statt des Kontextstands. Überschrift „Automatisch je Arbeitsschritt“ und der Link mit gleichem Text (`:112`, `:125`) – einmal Titel, einmal Aktion. Badge „Vorschau“ ohne Erklärung (`:400`). Wegwechsel bricht laufende Antwort ohne Rückfrage ab (`:249`, nur Hinweistext `:403`). Alle Kontoaktionen sind 12-px-Links ohne 24-px-Zielhöhe.

### Skizzenblock (`assistant/SketchPad.tsx:298`)
- Zweck: Grobe Skizze auf Karopapier mit Formen, Maßen, Beschriftungen, Blättern (Skizze/Vorne/Oben/Seite), Maßstab, Foto als Unterlage, frühere Skizzen.
- Erreichbar über: Stift-Knopf im Composer (Tiefe 1), Strukturbaum-Leerzustand „Skizze zeichnen“, Klick auf eine gesendete Skizze; Werkzeuge Tiefe 1, frühere Skizzen Tiefe 2.
- Zustände: leer (Anhängen/Leeren deaktiviert, `:794`, `:873`), Bogen halb (`:802`), Auswahl (`:313`), Wert-Editor (`:840`), Maßstab ungültig (`:439`), Foto-Fehler (`:804`), frühere Skizzen laden/keine (`:764`), speichert (`:875`, ohne Spinner). Niedrige Fensterhöhe blendet den Erklärtext aus (`:649`).
- Foto: Block: [hell](fotos/vorher/sketch-pad-light.webp) · [dunkel](fotos/vorher/sketch-pad-dark.webp), gezeichnet: [hell](fotos/vorher/sketch-drawn-light.webp) · [dunkel](fotos/vorher/sketch-drawn-dark.webp), Menü gespeicherte Skizze: [hell](fotos/vorher/sketch-kept-menu-light.webp) · [dunkel](fotos/vorher/sketch-kept-menu-dark.webp), Foto: [hell](fotos/vorher/sketch-photo-light.webp) · [dunkel](fotos/vorher/sketch-photo-dark.webp)
- Auffälligkeiten: **Datenverlust:** Klick neben den Dialog, Esc oder „Abbrechen“ verwerfen eine ungespeicherte Zeichnung ohne Rückfrage (`:615-618`, `:870`). Zeichenfläche ist fokussierbar, zeigt aber keinen Fokusring und ist ohne Maus nicht bedienbar (`:817`, `:838`). Ungültiger Maßstab nur roter Rand, Fehlertext nur für Screenreader (`:691`). Tooltip „noch keine Skizze“ am deaktivierten Knopf (`:756`) erscheint vermutlich nicht (deaktivierter Knopf bekommt keinen Hover) – im Foto prüfen. Wiederholen auch mit Strg+Umschalt+Z, nirgends genannt (`:590`).

### Foto groß (Lightbox) (`assistant/AssistantPanel.tsx:1229`)
- Zweck: Angehängtes Foto, SVG-Vorschau oder Prüfansicht groß zeigen.
- Erreichbar über: Klick auf Vorschaubild (Tiefe 1 bzw. 2 bei Prüfbildern).
- Zustände: offen/geschlossen.
- Foto: [hell](fotos/vorher/photo-large-light.webp) · [dunkel](fotos/vorher/photo-large-dark.webp)
- Auffälligkeiten: `bg-black/60` (`:1240`) hat kein Token (`--color-*: initial` in `packages/design-tokens/src/tailwind-theme.css:7`) und wirkt vermutlich nicht – im Foto prüfen. Eigener Overlay statt `overlayClass`.

### Ablagezone (`assistant/AssistantPanel.tsx:768`)
- Zweck: Bild/SVG auf den Chat ziehen.
- Erreichbar über: Ziehen eines Bildes über das Panel (nur wenn bereit).
- Zustände: aktiv. Fehlend: Hinweis, warum ein Bild bei „nicht bereit“ nicht angenommen wird (fällt dann an den Fenster-Import, `:752`).
- Foto: [hell](fotos/vorher/chat-drop-light.webp) · [dunkel](fotos/vorher/chat-drop-dark.webp)
- Auffälligkeiten: –

---

## Startseite (`home/`)

- Umsetzung A12: neu aufgebaut nach Zielbild `start.webp` und Klickdummy (`home/HomePage.tsx`): oben schlichte Knöpfe Neues Projekt, Öffnen, Importieren und rechts „Papierkorb (n)“ (bei 0 gesperrt mit Grund), der den Papierkorb-Abschnitt unten zeigt (`home/TrashSection.tsx`); Karte „Assistent“ mit der Eingabe „Was willst du bauen?“ und „Assistent starten“ (40 px, neuer Token `control-xl`) – legt ein neues Projekt an und schickt den Text als erste Nachricht, sobald dessen Unterhaltung geladen ist (`assistant/useAssistantBridge.ts` `askOnNextDesign`, Warteschlange im Chat), gesperrt mit Grund ohne SolidCraft bzw. ohne eingerichteten Assistenten (`reasons.assistantSetup`, Zeile mit „Assistent einrichten …“ je Zustand); Karte Projekte mit Filter Alle/Favoriten (neutral, kein Akzent), Suche, Schlagwort-Auswahl, Sortierung, Umkehren und Raster/Liste (`SegmentedControl`, gemerkt in `partbuddy.home.layout`); Kacheln mit Vorschau, Name, Zeit, Druckstatus in Worten (auch „Nicht geprüft“) und Schlagwort-Badge, geöffnetes Projekt mit Badge „Geöffnet“, Stern (`IconToggle`, „Favorit: {name}“) und „…“ immer sichtbar, gesperrte Kachel mit Grund im Tooltip; „…“ und Rechtsklick öffnen dasselbe Menü (`ContextMenu` aus A4, Symbolzeile Duplizieren/Umbenennen/Papierkorb), auf der Kachel F2, Strg+D und Entf (Befehle `home.rename`/`home.duplicate`/`home.trash`). Laden als Kachel-Skelett (`Skeleton tiles`), Filterleiste nur mit Projekten; Fehler als `ErrorState` mit „Erneut versuchen“, „Projektordner ändern …“ und Rohtext unter „Details“, leer als `EmptyState` mit Icon; Vorlagen bleiben in allen Zuständen stehen, Beschreibung im Tooltip. Nebenbei: Suchfeld-Innenabstand 28 statt 48 px (`ui/Field.tsx`). Offen: Kürzel Strg+N/Strg+F (HO-002, HO-011), Richtung im Umkehr-Icon (HO-009), Fortschritt/Abbrechen beim Vorlagenbau (HO-060).

### Kopfzeile der Startseite (`home/HomePage.tsx:172`)
- Zweck: Titel, Suche, Sortierung, Richtung, Neues Projekt, Öffnen, Importieren.
- Erreichbar über: Startseite, Tiefe 0 (bleibt beim Scrollen stehen).
- Zustände: SolidCraft nicht bereit → Neu/Öffnen/Importieren deaktiviert (`:229-240`, Begründung im Banner darunter), Suche leer/gefüllt (Löschen-X, `:183`).
- Foto: leer: [hell](fotos/vorher/home-empty-light.webp) · [dunkel](fotos/vorher/home-empty-dark.webp), Sortierung: [hell](fotos/vorher/home-sort-light.webp) · [dunkel](fotos/vorher/home-sort-dark.webp), Hinweis: [hell](fotos/vorher/tooltip-home-new-light.webp) · [dunkel](fotos/vorher/tooltip-home-new-dark.webp)
- Auffälligkeiten: Löschen-X der Suche ohne Tooltip (`:183`). Richtungsumkehr zeigt nicht, welche Richtung gilt (`:216`), und nutzt eigene Selected-Farben statt `IconToggle`. Kein Kürzelhinweis bei „Neues Projekt“ (A-21 offen).

### SolidCraft-Hinweis (`home/HomePage.tsx:389`, `HomeConnection`)
- Zweck: Erklärt die gesperrte Startseite und bietet „SolidCraft starten“ und Einrichten.
- Erreichbar über: Startseite, Tiefe 0, bedingt.
- Zustände: startet (`Busy`, `:393`), nicht verbunden/fehlt (`:400`), nicht installiert (ohne Start-Knopf, `:407`). Fehlend: eigener Text für „nicht installiert“ (Titel bleibt „SolidCraft läuft nicht“).
- Foto: [hell](fotos/vorher/home-no-solidcraft-light.webp) · [dunkel](fotos/vorher/home-no-solidcraft-dark.webp) (Regelbetrieb: SolidCraft beendet, Zustand „startet“)
- Auffälligkeiten: –

### Projektliste und ihre Zustände (`home/HomePage.tsx:245-325`)
- Zweck: Eigene Projekte als Kacheln, mit Tag-Filter und Trefferzahl.
- Erreichbar über: Startseite, Tiefe 0.
- Zustände: lädt (`projects === null` → nichts, `:266`), leer (`:266`, „Dein erstes Teil“), leer ohne SolidCraft (nichts, `:266`), kein Treffer (`:285`), Liste (`:293`), Tag-Filter (`:248`). **Fehlend:** Ladeanzeige; Fehlerzustand – scheitert `api.list()`, zeigt die Seite den Leerzustand „Dein erstes Teil“ (`:111-113`).
- Foto: Projekte: [hell](fotos/vorher/home-projects-light.webp) · [dunkel](fotos/vorher/home-projects-dark.webp), Suche: [hell](fotos/vorher/home-search-light.webp) · [dunkel](fotos/vorher/home-search-dark.webp), kein Treffer: [hell](fotos/vorher/home-no-match-light.webp) · [dunkel](fotos/vorher/home-no-match-dark.webp), Sortierung: [hell](fotos/vorher/home-sort-light.webp) · [dunkel](fotos/vorher/home-sort-dark.webp), gescrollt: [hell](fotos/vorher/home-scrolled-light.webp) · [dunkel](fotos/vorher/home-scrolled-dark.webp)
- Auffälligkeiten: Leerzustand baut `EmptyState` nach statt ihn zu nutzen. Tag-Filter ohne „Alle“/Zurücksetzen-Chip.

### Projektkachel mit Favorit und Kachelmenü (`home/HomePage.tsx:467`, `:305`, `TileMenu :434`)
- Zweck: Projekt öffnen; anheften; Menü mit Öffnen, Umbenennen, Duplizieren, Explorer, Tags, Export, Papierkorb.
- Erreichbar über: Kachel Tiefe 0; Stern und „…“ bei Hover/Fokus; Menüeinträge Tiefe 1.
- Zustände: offen (`border-accent`, „Gerade geöffnet“), deaktiviert ohne SolidCraft (`:473`, ohne Abblendung), Vorschau/Platzhalter (`:480`), Druckstatus (`:502`), Fortschritt (`:497`), Menüeinträge gesperrt (`:452`).
- Foto: Hover: [hell](fotos/vorher/home-tile-hover-light.webp) · [dunkel](fotos/vorher/home-tile-hover-dark.webp), Menü: [hell](fotos/vorher/home-tile-menu-light.webp) · [dunkel](fotos/vorher/home-tile-menu-dark.webp)
- Auffälligkeiten: Kein Rechtsklick-Kontextmenü auf der Kachel, nur „…“. Stern-Icon heißt „anheften“. Stern und „…“ ohne Tooltip. Deaktivierte Kachel sieht klickbar aus. Gesperrte Menüeinträge ohne Grund. „In den Papierkorb …“ nicht als Gefahr markiert. Duplizieren meldet nichts (`:125`). `StatusDot` erzwingt `text-sm` in einer `text-xs`-Zeile (`ui/Feedback.tsx:57`).

### Vorlagen (`home/HomePage.tsx:326`)
- Zweck: Mit einer von fünf Vorlagen ein Projekt anlegen.
- Erreichbar über: Startseite, Tiefe 0 (unter den Projekten).
- Zustände: deaktiviert ohne SolidCraft oder während eine baut (`:335`), baut (`Busy`, `:352`), durch Suche gefiltert/ganz ausgeblendet (`:326`). Fehlend: Fortschritt/Abbrechen bei langem Bau (Audit P-02: 17,8 s), Fehlerrückmeldung (kommt nur über `run`).
- Foto: [hell](fotos/vorher/home-empty-light.webp) · [dunkel](fotos/vorher/home-empty-dark.webp)
- Auffälligkeiten: Beschreibungen bis drei Zeilen abgeschnitten, Rest nur als nativer Tooltip (`:355`).

### Papierkorb (`home/TrashSection.tsx:16`)
- Zweck: Gelöschte Projekte 30 Tage halten, wiederherstellen, leeren (in den Windows-Papierkorb).
- Erreichbar über: Startseite unten, aufklappen (Tiefe 1), Leeren mit Inline-Bestätigung (Tiefe 2).
- Zustände: leer (unsichtbar, `:21`), zu/auf (`:18`), bestätigen (`:55`), arbeitet (`:20`, nur deaktiviert), Erfolg-Toast nach Wiederherstellen (`:26`), Fehler-Toast (`:29`).
- Foto: [hell](fotos/vorher/home-trash-light.webp) · [dunkel](fotos/vorher/home-trash-dark.webp)
- Auffälligkeiten: Kein Erfolgs-Toast nach Leeren. Englisch mischt „recycle bin“ und „bin“ (`project.trashBody`).

### Tags-Dialog (`home/TagsDialog.tsx:13`)
- Zweck: Tags eines Projekts kommagetrennt bearbeiten.
- Erreichbar über: Kachelmenü › „Tags …“ (Tiefe 2).
- Zustände: Hinweis, Fehler (`:45`). Fehlend: Speichern läuft (kein `isPending`, Doppelklick sendet zweimal).
- Foto: [hell](fotos/vorher/home-tags-dialog-light.webp) · [dunkel](fotos/vorher/home-tags-dialog-dark.webp)
- Auffälligkeiten: –

### Umbenennen- und Papierkorb-Dialog (aus `shell/ProjectMenu.tsx`, eingebunden `home/HomePage.tsx:368`, `:370`)
- Zweck: Projekt umbenennen bzw. in den Papierkorb legen, aus dem Kachelmenü.
- Erreichbar über: Kachelmenü (Tiefe 2).
- Zustände: siehe Teil „Projektmenü“ (nicht in diesem Umfang).
- Foto: Umbenennen ungültig: [hell](fotos/vorher/project-rename-invalid-light.webp) · [dunkel](fotos/vorher/project-rename-invalid-dark.webp), Papierkorb: [hell](fotos/vorher/project-trash-dialog-light.webp) · [dunkel](fotos/vorher/project-trash-dialog-dark.webp)
- Auffälligkeiten: nur Verweis, Elemente stehen beim Projektmenü.

---

## Gemeinsame Bausteine (`ui/`)

### Button, IconButton, IconToggle, ToggleButton (`ui/Button.tsx`)
- Zweck: Alle drückbaren Steuerelemente mit einheitlichem Hover, Gedrückt, Fokusring, Deaktiviert, Busy.
- Varianten: `Button` primary/secondary/quiet/danger × sm (24 px)/md (28 px) (`:24-34`); `buttonClass` für RAC-Trigger (`:37`); `linkClass` (`:76`); `IconButton` quiet/secondary × sm/md mit Pflicht-Tooltip und Kürzel (`:103`); `IconToggle` (`:140`); `ToggleButton` (Text, `:121`).
- Zustände: hover, pressed, focus-visible, disabled (`opacity-disabled` 0,45), pending (Spinner, `:42`), selected (Toggles, `:112`).
- Umgangen: `AriaButton` mit eigenen Klassen in `assistant/AssistantPanel.tsx` (9×), `assistant/AgentChip.tsx` (8×), `home/HomePage.tsx` (5×, Kacheln, Stern, „…“, Sortier-Trigger), `assistant/ContextButtons.tsx`, `Fold.tsx`, `StepCard.tsx`, `ReviewLine.tsx`; RAC-`ToggleButton` direkt in 10 Dateien, `ui/ToggleButton` wird außerhalb der Galerie nirgends genutzt. `isPending` (Busy) nutzt kein einziger Aufrufer außerhalb `ui/`.
- Foto: Galerie: [hell](fotos/vorher/gallery-full-light.webp) · [dunkel](fotos/vorher/gallery-full-dark.webp)
- Auffälligkeiten: Tooltips an deaktivierten Knöpfen erscheinen vermutlich nicht (deaktivierter Knopf bekommt keinen Hover/Fokus), daher kann `tooltip=` keinen Sperrgrund liefern (z. B. `SketchPad.tsx:756`) – im Foto prüfen.

### Choice (`ui/Choice.tsx`)
- Zweck: Radio, Checkbox, Schalter, Chip-Toggle, Segmente, Select, Listen-Eintrag, Regler.
- Varianten: `choiceRowClass` (`:24`), `choiceInlineClass` (`:30`), `RadioMark`, `CheckMark` (mit unbestimmt), `SwitchMark`, `chipToggleClass`, `segmentGroupClass`/`segmentClass(sm|md)` (mit Kontrastmodus), `selectTriggerClass`, `listItemClass`+`ListCheck`, `SelectField`, `SliderBar` (16-px-Daumen, 24-px-Griff).
- Zustände: hover, pressed, selected, focus-visible, disabled, invalid (Marken), open (Select), dragging (Regler).
- Umgangen: `home/HomePage.tsx:187` baut ein Select selbst (wegen Icon im Trigger); `assistant/SketchPad.tsx:651` Segmente mit eigenem Zähler.
- Foto: Galerie: [hell](fotos/vorher/gallery-full-light.webp) · [dunkel](fotos/vorher/gallery-full-dark.webp)
- Auffälligkeiten: `listItemClass` zeigt Tastaturfokus nur als Fläche, ohne Ring (gewollt wie macOS-Menüs, aber anders als `choiceRowClass`).

### Dialog (`ui/Dialog.tsx`)
- Zweck: Abgedunkelter Hintergrund, Dialogfläche, Titel, Schließen-Knopf.
- Varianten: `overlayClass` (`:11`), `modalClass(sm|lg|xl|settings)` (`:17`), `dialogTitleClass` (`:21`), `DialogClose` mit Tooltip „Schließen“ + Esc (`:24`).
- Zustände: entering (Einblenden), kein Ausblenden (bewusst).
- Umgangen: Foto-Lightbox (`assistant/AssistantPanel.tsx:1240`) mit eigenem Overlay; `SketchPad` überschreibt `overlayClass` mit `items-center! py-4!` (`:620`).
- Foto: [hell](fotos/vorher/settings-reset-confirm-light.webp) · [dunkel](fotos/vorher/settings-reset-confirm-dark.webp)
- Auffälligkeiten: –

### Feedback (`ui/Feedback.tsx`)
- Zweck: Leerzustand, unbestimmter Fortschritt, Statuspunkt, Badge.
- Varianten: `EmptyState` (`:7`), `Busy` (`:18`), `dotTone`, `badgeClass(tone, strong)` (`:49`), `StatusDot` (`:55`); Töne neutral/accent/success/warning/danger/info.
- Zustände: –
- Umgangen: `EmptyState` nutzt nur `viewer/ConnectionNotice.tsx`; Startseite (`home/HomePage.tsx:267`), Chat-Start (`AssistantPanel.tsx:795`) bauen ihn nach. Chat hat eigenes `Working` (`AssistantPanel.tsx:87`) statt `Busy`.
- Foto: Galerie: [hell](fotos/vorher/gallery-full-light.webp) · [dunkel](fotos/vorher/gallery-full-dark.webp)
- Auffälligkeiten: `StatusDot` fest `text-sm` (`:57`), passt nicht in 12-px-Zeilen.

### Field (`ui/Field.tsx`)
- Zweck: Rahmen, Label, Hinweis/Fehler, Eingabe mit Einheit.
- Varianten: `fieldLabelClass`, `fieldBox`, `inputClass(sm|md)`, `textAreaClass`, `FieldMessage` (Hinweis/Fehler), `UnitInput`.
- Zustände: hover, focus (innen), invalid, read-only, disabled.
- Umgangen: rohe `<input>` in `assistant/SketchPad.tsx:677`, `:841` (nutzen `fieldBox`, aber ohne `FieldMessage`); Composer-Textfeld eigenes Styling ohne `fieldBox` (`AssistantPanel.tsx:1086`).
- Foto: [hell](fotos/vorher/project-rename-invalid-light.webp) · [dunkel](fotos/vorher/project-rename-invalid-dark.webp)
- Auffälligkeiten: –

### Overlay (`ui/Overlay.tsx`)
- Zweck: Popover-, Menü- und Panel-Flächen.
- Varianten: `popoverClass`, `popoverPanelClass`, `POPOVER_OFFSET` (4), Menüs seit A4 in `ui/Menu.tsx` (`Menu`, `MenuItem`, `MenuSection`, `ContextMenu`).
- Zustände: entering, focus (Eintrag), pressed, disabled.
- Umgangen: Sortier-Popover und `SelectField` mit `offset={4}` als Zahl statt `POPOVER_OFFSET` (`home/HomePage.tsx:204`, `ui/Choice.tsx:137`); Chip-Menü mit `offset={6}` (`AgentChip.tsx:391`).
- Foto: [hell](fotos/vorher/export-menu-light.webp) · [dunkel](fotos/vorher/export-menu-dark.webp)
- Auffälligkeiten: Keine Gefahr-Variante für Menüeinträge („In den Papierkorb …“).

### Tooltip (`ui/Tooltip.tsx`)
- Zweck: Tooltip-Fläche, Kürzelanzeige in Landessprache.
- Varianten: `tooltipClass`, `Shortcut` (Tokens über `settings.keys.token.*`), `TipText`, `Tip` (500 ms, Fokus sofort).
- Zustände: entering/exiting je Richtung.
- Umgangen: `TooltipTrigger` direkt in `AssistantPanel.tsx:1173` (Senden/Stopp, Kürzel als Fließtext), `print/MaterialMenu.tsx`, `shell/Timeline.tsx`, `viewer/PrintFaceButton.tsx`; native `title=` 15× in `AssistantPanel.tsx`, 2× `home/HomePage.tsx`, 2× `SourceCard.tsx`.
- Foto: Startseite: [hell](fotos/vorher/tooltip-home-new-light.webp) · [dunkel](fotos/vorher/tooltip-home-new-dark.webp), Skizze: [hell](fotos/vorher/tooltip-composer-sketch-light.webp) · [dunkel](fotos/vorher/tooltip-composer-sketch-dark.webp), Ansicht: [hell](fotos/vorher/view-tools-tooltip-light.webp) · [dunkel](fotos/vorher/view-tools-tooltip-dark.webp), Zeitleiste: [hell](fotos/vorher/timeline-tooltip-light.webp) · [dunkel](fotos/vorher/timeline-tooltip-dark.webp)
- Auffälligkeiten: –

### Navigation (`ui/Navigation.tsx`)
- Zweck: Tabs waagrecht/senkrecht, auswählbare Listenzeile.
- Varianten: `tabListClass`, `tabClass(horizontal|vertical)`, `listRowClass`.
- Zustände: hover, pressed, selected, focus, disabled.
- Umgangen: im Umfang nicht genutzt.
- Foto: [hell](fotos/vorher/settings-general-light.webp) · [dunkel](fotos/vorher/settings-general-dark.webp)
- Auffälligkeiten: –

### CadIcon und zooIcons (`ui/CadIcon.tsx`, `ui/zooIcons.ts`)
- Zweck: CAD-Glyphen (Zoo Design Studio, MIT) wie Tabler-Icons.
- Varianten: 20 Glyphen (`zooIcons.ts:7-25`).
- Zustände: dekorativ oder mit `aria-label` als Bild.
- Umgangen: im Umfang (Assistent/Start) keine CAD-Icons; Skizzenwerkzeuge nutzen Tabler.
- Foto: keins – nicht in der Galerie und im Umfang nicht im Einsatz
- Auffälligkeiten: –

### tokens.ts (`ui/tokens.ts:5`)
- Zweck: Pixelwert eines Tokens für APIs mit Zahlen.
- Varianten/Zustände: –
- Foto: keins – Kein sichtbarer Bereich (Entwurfswerte), nicht aufgenommen
- Auffälligkeiten: Gibt bei Tippfehler 0 zurück (gewollt).

### Galerie (`ui/Gallery.tsx:580`)
- Zweck: Entwicklerseite `?gallery` mit allen Bausteinen in allen Zuständen für Screenshots.
- Erreichbar über: nur Start mit `?gallery`.
- Zustände: Default, Hover, Focus, Pressed, Selected, Disabled, Busy, Read-only, Invalid (`:72`).
- Foto: Fenster: [hell](fotos/vorher/gallery-light.webp) · [dunkel](fotos/vorher/gallery-dark.webp), ganze Seite: [hell](fotos/vorher/gallery-full-light.webp) · [dunkel](fotos/vorher/gallery-full-dark.webp)
- Auffälligkeiten: Texte fest deutsch (gewollt, nicht für Nutzer). Fehlen: Chip/Composer-Karte, Kontextknöpfe, Kachel – die häufigsten Eigenbauten.

## Teil 3: 3D-Bereich (Bedienelemente), Druck, Notizen


Stand 04.12.2026, `main` bei `1cdd26f6`. Teil der UI-Bestandsaufnahme 2027; die Elemente je Bereich
stehen in `elemente-viewer-druck.md`. Orte relativ zu `apps/desktop/src/renderer/src`. Klicktiefe ab
der Hauptansicht mit offenem Projekt und sichtbarem Teil. Die Rendertechnik (Licht, Kanten, Schatten,
Raster) ist nicht Teil dieser Datei.

# 3D-Bereich (`viewer/`)

### 3D-Ansicht: Rahmen, Maus und Tastatur (`viewer/Viewer.tsx`)
- Zweck: Zeigt das Teil, nimmt Klick-Auswahl, Drehen/Verschieben/Zoomen an und trägt alle Überlagerungen (Werkzeugleiste, Würfel, Dock, Hinweise).
- Erreichbar über: 0 (Hauptfläche).
- Zustände: Modell da (Viewer.tsx:1241); ohne Körper und Skizzen keine Werkzeuge, nur ConnectionNotice (Viewer.tsx:1259); offline ausgegraut (Viewer.tsx:1243); Neuaufbau-Chip (Viewer.tsx:1260); Explosion/Wiedergabe/Platte/Gelenkvorschau sperren Auswahl, Pins und Maße (Viewer.tsx:1049–1054). Fehlend: Erklärung beim Ausgrauen während `searching`/`connecting` mit sichtbarem Modell (ConnectionNotice.tsx:56 liefert `null`); Cursor-Zustände (Hover über wählbarem Element, Ziehen).
- Foto: Arbeitsansicht: [hell](fotos/vorher/work-light.webp) · [dunkel](fotos/vorher/work-dark.webp), orthogonal: [hell](fotos/vorher/view-ortho-light.webp) · [dunkel](fotos/vorher/view-ortho-dark.webp)
- Auffälligkeiten: Kein Kontextmenü im ganzen 3D-Bereich, Rechtsklick ist Verschieben. Auswahl nur per Maus. Esc hebt die Auswahl fensterweit auf, auch wenn es gerade ein Menü schließt (Viewer.tsx:562). Gleicher ARIA-Name auf `<main>` und Canvas.
- Umsetzung B6: **Kontextmenü** (`viewer/ViewportMenu.tsx`, `ContextMenu` aus A4): Rechtsklick unter 4 px Bewegung öffnet es am Zeiger, Rechtsziehen schwenkt weiter; Menütaste/Umschalt+F10 bei Fokus auf der Ansicht öffnen es in der Mitte (Befehl `view.menu`). Ein Treffer außerhalb der Auswahl wird zur Auswahl. Auf Fläche/Kante/Ecke: Kopf „1 Fläche · Körper“, Symbolzeile aus dem Angebotsmodell (Ort `context`, kurze Wörter unter den Symbolen), darunter ohne Wiederholung Bearbeiten (die Änderungen des Docks – öffnen dort –, Auf dieser Fläche drucken, Körper verschieben), Ansicht (Auswahl einpassen, Schnitt hier, Körper ausblenden/isolieren wie im Baum über `shell/visibility.ts`), Auswahl (aufheben). Im leeren Raum: Ansicht (Alles einpassen, Startansicht, Alle Körper einblenden, Darstellung als Untermenü, Orthografisch, Bemaßungen), Analyse (Schnitt), Baugruppe (Explosionsansicht, Druckplatte), gesperrt mit Grund. Schalter tragen ihr Symbol und rechts das Häkchen, in eigenen Abschnitten (menuitemcheckbox); das Menü scrollt seine Liste, wenn das Fenster knapp ist (`ui/Menu.tsx`). **Auswahl-Leiste**: schwebt mittig über dem Gewählten (Bildschirm-Box der Fläche/Kante, `viewer/selectionBar.ts`), sonst darunter, immer in der Ansicht und frei von Werkzeugleiste, Würfel, Paneelen und Dock, soweit Platz ist; tritt zurück, solange das Menü per Rechtsklick oder Taste offen ist; „1 Fläche“ und bis zu vier Angebote (Ort `selection`: die ersten zwei Änderungen des Docks, Schnitt hier, Körper verschieben, Auswahl einpassen …) plus „Mehr …“, das das Kontextmenü an der Leiste öffnet; lässt bei gehaltenem Strg/Umschalt durch wie das Dock. Neue Befehle `view.sectionHere`, `selection.moveBody`; Angebotsart `action`. Fotos: `.lokal/b6-fotos/`.

### Werkzeugleiste der Ansicht (`viewer/ViewTools.tsx`)
- Zweck: Einpassen, Auswahl einpassen, Iso, Bemaßungen, Projektion, Darstellungsmenü, Schnitt, Explosion, Gelenke, Bewegung abspielen, Zusammenbau, Umschalter Zusammengebaut/Platte; dazu alle Ansichts-Kürzel.
- Erreichbar über: 0 (oben links); Darstellungsmenü 1.
- Zustände: nur mit Körper/Skizze (Viewer.tsx:1259); Schalter mit `selected` (ViewTools.tsx:31); „Alle Bemaßungen“ deaktiviert bei Bemaßungen aus (ViewTools.tsx:375); Explosion/Zusammenbau/Segment nur bei > 1 Körper (ViewTools.tsx:415, 454, 470); Gelenk-Knöpfe nur mit Gelenken (ViewTools.tsx:430, 438). Fehlend: Grund für deaktivierte Knöpfe (Tooltips erscheinen an deaktivierten React-Aria-Knöpfen nicht); deaktiviert „Auswahl einpassen“ ohne Auswahl.
- Foto: Hinweis: [hell](fotos/vorher/view-tools-tooltip-light.webp) · [dunkel](fotos/vorher/view-tools-tooltip-dark.webp), Anzeige-Menü: [hell](fotos/vorher/display-menu-light.webp) · [dunkel](fotos/vorher/display-menu-dark.webp), orthogonal: [hell](fotos/vorher/view-ortho-light.webp) · [dunkel](fotos/vorher/view-ortho-dark.webp)
- Auffälligkeiten: `role="toolbar"` ohne Pfeiltasten-Navigation. Eigene `Tip`-Kopie statt `ui/Tooltip`. Kürzel 1/3/7 und Strg+1/3/7 nirgends angezeigt. Kürzel greifen auch bei offenem Dialog (nur Textfelder ausgenommen, ViewTools.tsx:280). Projektionsknopf: Name, Tooltip und Icon widersprechen sich (Zustand oder Aktion?). Drei Kürzel-Schreibweisen (Shift+F, ⇧1, Umschalt).
- Umsetzung B6: oben mittig über der 3D-Ansicht (weicht nur vor dem Würfel nach links aus), React-Aria-`Toolbar` (Pfeiltasten, ein Tab-Stopp), Gruppen mit Trenner, ab 64rem Breite der 3D-Ansicht mit Wort neben dem Symbol: Ansicht (Darstellung mit Pfeil, Alles einpassen, Auswahl einpassen – ohne Auswahl gesperrt mit Grund –, Bemaßungen, Alle Bemaßungen) · Analyse (Schnitt) · Baugruppe (Explosionsansicht, Bewegliche Teile mit Drehsymbol statt Hand, Bewegung abspielen, Montage – de vorher „Zusammenbau“ –, Druckplatte als Knopf statt Text-Segment). Iso (jetzt „Startansicht“, `view.iso`, auch in der Befehlssuche) und Projektion wandern an den Würfel. Bricht nie um: was nicht passt, geht von hinten in „Mehr“ (gemessen per ResizeObserver, ein Werkzeug kommt erst zurück, wenn es sicher passt), dort in denselben Gruppen, Schalter mit Häkchen. Nicht gebaut, weil es die Funktion nicht gibt: Messen, Überhang, Wandstärke, Bildschirmfoto aus dem Zielbild.

### Schnitt-Panel (`viewer/ViewTools.tsx`, `SectionPanel`)
- Zweck: Schnittachse, Lage, Seite und Ausrichtung an einer gewählten Fläche.
- Erreichbar über: 1 (Werkzeug „Schnitt“).
- Zustände: Achsenschnitt mit Zahlenfeld (ViewTools.tsx:196); an Fläche ausgerichtet nur Anzeige (ViewTools.tsx:190); „Ausrichten“ deaktiviert ohne ebene Fläche (ViewTools.tsx:153) mit Hinweis (ViewTools.tsx:212). Fehlend: Schließen im Panel, Esc; gedrückter Zustand bei „Andere Seite zeigen“; eintippbarer Abstand bei Flächenausrichtung.
- Foto: [hell](fotos/vorher/section-panel-light.webp) · [dunkel](fotos/vorher/section-panel-dark.webp)
- Auffälligkeiten: Einziges der drei Ansichts-Panels mit sichtbarem Titel. „X =“ fest im Code.

### Explosions-Panel (`viewer/ViewTools.tsx`, `ExplodePanel`)
- Zweck: Teile per Regler auseinanderziehen.
- Erreichbar über: 1 (Werkzeug „Explosionsansicht“, nur > 1 Körper).
- Zustände: offen mit Regler (ViewTools.tsx:229). Fehlend: Titel, Schließen.
- Foto: [hell](fotos/vorher/explode-panel-light.webp) · [dunkel](fotos/vorher/explode-panel-dark.webp)
- Auffälligkeiten: Hinweis erklärt, dass Auswahl/Notizen/Maße ruhen; die Kamera rahmt beim Aufziehen nicht nach (Audit M-09, im Code unverändert).

### Gelenk-Panel (`viewer/JointPanel.tsx`)
- Zweck: Gelenke per Regler stellen, abspielen, Tempo/Ablauf/Reihenfolge, Video, Stellung übernehmen oder zurücksetzen.
- Erreichbar über: 1 (Werkzeug „Bewegliche Teile“, nur mit Gelenken) oder „Bewegung abspielen“.
- Zustände: SolidCraft fährt (`busy`, Regler deaktiviert, JointPanel.tsx:286); nur in der Ansicht bewegt (JointPanel.tsx:258, 469); Anschlag (JointPanel.tsx:451); Video recording/saving/saved/cancelled/failed (JointPanel.tsx:470); Fehler (JointPanel.tsx:476). Fehlend: sichtbarer Fortschritt beim Fahren; Stopp einer laufenden Aufnahme; Titel/Schließen.
- Foto: [hell](fotos/vorher/joint-panel-light.webp) · [dunkel](fotos/vorher/joint-panel-dark.webp)
- Auffälligkeiten: Gruppen „Tempo“, „Ablauf“, „Reihenfolge“ ohne sichtbare Beschriftung. Aufnahme nur an roter Icon-Farbe erkennbar. Fehlertext enthält die rohe SolidCraft-Meldung. de „Ablauf“ ≠ en “Repeat”.

### Ansichtswürfel (`viewer/ViewCube.tsx`)
- Zweck: Ansicht per Klick auf Fläche, Kante oder Ecke drehen.
- Erreichbar über: 0 (oben rechts).
- Zustände: Hover/Fokus (ViewCube.tsx:133); reduzierte Bewegung beachtet (ViewCube.tsx:10). Fehlend: Home, 90°-Drehpfeile, Ziehen (bewusst ausgelassen, ViewCube.tsx:20).
- Foto: [hell](fotos/vorher/viewcube-hover-light.webp) · [dunkel](fotos/vorher/viewcube-hover-dark.webp)
- Auffälligkeiten: Kanten- und Eckzellen 14 px und nicht per Tastatur. Alle sechs Flächen sind Tab-Ziele, auch die abgewandten unsichtbaren. Keine Kürzel-Tooltips.
- Umsetzung B6: Würfel 84 px mit 24-px-Kanten- und Eckzellen (Mitte 36 px), Beschriftung liegt über den Zellen und lässt den Zeiger durch; Kanten und Ecken als leise Streifen schon in Ruhe, unter dem Zeiger leuchtet die ganze Kante bzw. Ecke auf allen berührten Flächen (`accent/50`); nur die zugewandten Flächen sind Tab-Ziele (`faceFacing` in `navCube.ts`); Tooltip je Fläche mit Kürzel (Vorne 1, Hinten Strg+1 …). Darunter rechtsbündig Startansicht (Haus, `view.iso`, Taste 0) und Projektion als Text-Segment „Perspektivisch | Orthografisch“ (dieselben Wörter wie Einstellungen und Menü; Tooltip mit Taste 5). Offen: Ziehen am Würfel, 90°-Drehpfeile, Kanten/Ecken per Tastatur.

### Auswahl-Dock (`viewer/DimensionHud.tsx`)
- Zweck: Rahmen um alles, was an einer Auswahl geht: Info, Maßfeld, Aktionen, Bausteine, Normteil, Druckfläche, Messen, Wunsch an den Assistenten, Notiz.
- Erreichbar über: 1 (Klick auf Fläche/Kante/Ecke).
- Zustände: eingeklappt (DimensionHud.tsx:378); Erst-Hinweis einmalig (DimensionHud.tsx:132); Mehrfachauswahl mit Zähler (DimensionHud.tsx:351); Logo gewählt (DimensionHud.tsx:342); Maß wird geprüft/direkt/Auswahl/Assistent (DimensionHud.tsx:320–326); Assistent arbeitet → Felder deaktiviert (DimensionHud.tsx:168); Durchklicken bei Strg/Umschalt (DimensionHud.tsx:86). Fehlend: Ladezustand mit Spinner beim Maß (nur Text); Begründung an deaktiviertem „Jetzt machen“; Rückmeldung, wenn Enter im Wunschfeld nichts tut.
- Foto: Hinweis: [hell](fotos/vorher/dock-hint-light.webp) · [dunkel](fotos/vorher/dock-hint-dark.webp), Fläche gewählt: [hell](fotos/vorher/face-selected-light.webp) · [dunkel](fotos/vorher/face-selected-dark.webp)
- Auffälligkeiten: Maßfeld ohne Übernehmen-Knopf, Aktionen darunter mit Knöpfen. Strg+Enter (Notiz) unsichtbar. Begriff „KI“ in `hud.assistant.noDriver` statt „Assistent“. Dock liegt unten rechts, Design-System sagt „bottom centre“.

### Auswahl-Info (`viewer/SelectionInfo.tsx`)
- Zweck: Kopf des Docks: Körper, Art und Maße der Auswahl.
- Erreichbar über: 1.
- Zustände: ebene Fläche mit Größe (SelectionInfo.tsx:37), andere Fläche mit Radius/Inhalt (SelectionInfo.tsx:41), Kante mit Länge/Radius (SelectionInfo.tsx:48), Ecke mit Koordinaten (SelectionInfo.tsx:58). Fehlend: –
- Foto: Fläche: [hell](fotos/vorher/face-selected-light.webp) · [dunkel](fotos/vorher/face-selected-dark.webp), Kante: [hell](fotos/vorher/edge-selected-light.webp) · [dunkel](fotos/vorher/edge-selected-dark.webp)
- Auffälligkeiten: Eckkoordinaten ohne Achsen und Einheit. „Flache Fläche“. „Fläche“ steht für Element und für Flächeninhalt. SolidCraft-Name nur im nativen `title`.

### Aktionen der Auswahl (`viewer/SelectionActions.tsx`)
- Zweck: Verrundung, Fase, Extrusion, Bohrung, Schale, Spiegeln, Muster, Aufs Bett legen, Boolesche Operationen, Anlegen; mit Vorschau und Druckregeln.
- Erreichbar über: Chips 1, Felder 2.
- Zustände: Prüfung läuft/bereit/abgelehnt/ungültig (SelectionActions.tsx:268); Regel lehnt ab (SelectionActions.tsx:262); Regelhinweise (SelectionActions.tsx:270); `busy` deaktiviert alle (SelectionActions.tsx:204). Fehlend: Pending-Zustand von „Übernehmen“ nach dem Klick.
- Foto: Aktionen: [hell](fotos/vorher/hud-actions-light.webp) · [dunkel](fotos/vorher/hud-actions-dark.webp), Extrusion: [hell](fotos/vorher/action-extrude-light.webp) · [dunkel](fotos/vorher/action-extrude-dark.webp)
- Auffälligkeiten: „Reihe“/„Rund“ verletzen das Glossar (Lineares Muster/Kreismuster). „Aufs Bett legen“ und „Auf dieser Fläche drucken“ teilen ein Icon. Regelhinweise nennen bessere Werte, ohne sie per Klick zu übernehmen (außer „Stattdessen Fase“).

### Prüfzeile unter Feldern (`viewer/ProbeStatus.tsx`)
- Zweck: Einheitliche Statuszeile für alles, was SolidCraft vorab probiert.
- Erreichbar über: 2 (in Aktionen und Bausteinen).
- Zustände: invalid/probing/ready/refused (ProbeStatus.tsx:10) mit Details (ProbeStatus.tsx:20). Fehlend: –
- Foto: [hell](fotos/vorher/action-extrude-light.webp) · [dunkel](fotos/vorher/action-extrude-dark.webp)
- Auffälligkeiten: Dock-Maßfeld, Maßlabel-Feld und Logo-Panel nutzen sie nicht und zeigen „wird geprüft“ ohne Spinner bzw. gar keine Ablehnung. Natives `<details>`.

### Funktionsbausteine (`viewer/BlockPanel.tsx`)
- Zweck: Logo, Text, Schraubenloch, Einschmelzmutter als Kacheln; Gewindebohrung, Dom, Mutternfalle, Langloch, Lippe/Nut, Schnapphaken unter „Mehr …“; je Baustein Formular mit Vorschau.
- Erreichbar über: Kacheln 1, Formular 2, Bausteinwahl unter „Mehr …“ 3.
- Zustände: Formular offen (BlockPanel.tsx:337); Logo wartet auf Datei (BlockPanel.tsx:563); Dateiproblem (BlockPanel.tsx:486); Prüfung (BlockPanel.tsx:568) mit Grenzen aus `refusal.ts`; runde Fläche nur Text/Logo (BlockPanel.tsx:300). Fehlend: Feldfehler bei ungültigen Längen (werden still ignoriert, BlockPanel.tsx:36); leerer Text (BlockPanel.tsx:55); Pending beim Übernehmen.
- Foto: Bausteine: [hell](fotos/vorher/block-panel-light.webp) · [dunkel](fotos/vorher/block-panel-dark.webp), Schraubenloch: [hell](fotos/vorher/block-screw-hole-light.webp) · [dunkel](fotos/vorher/block-screw-hole-dark.webp)
- Auffälligkeiten: `blocks.ready` sagt „Bauen“, der Knopf heißt „Übernehmen“. Sehr lange Hinweistexte (Dehnung, Mutternfalle, Text). „Art“ als Label für zwei verschiedene Dinge. „Auf die Flächenmitte“ doppelt zu „Mittig“. Zwei Icons doppelt belegt (Loch, Mutter).

### Schriftauswahl (`viewer/FontChoice.tsx`)
- Zweck: Eingebaute oder installierte Schrift wählen, mit Filter.
- Erreichbar über: 2 (Text-Baustein) bzw. 1 (angeklicktes Text-Logo).
- Zustände: Liste aus `queryLocalFonts` (FontChoice.tsx:23), fremde Schrift bleibt gelistet (FontChoice.tsx:83). Fehlend: Laden, keine Treffer, deaktiviert bei laufendem Assistenten.
- Foto: [hell](fotos/vorher/block-text-font-light.webp) · [dunkel](fotos/vorher/block-text-font-dark.webp)
- Auffälligkeiten: Chevron-Knopf ohne Namen und ohne Fokusring.

### Positionssteuerung auf der Fläche (`viewer/facePosition.tsx`)
- Zweck: Bohrung oder Baustein auf der Fläche quer/hoch verschieben, mittig setzen, Ziehpfeile.
- Erreichbar über: 2.
- Zustände: nur mit ebener Fläche (facePosition.tsx:98); deaktiviert bei `busy`. Fehlend: –
- Foto: [hell](fotos/vorher/block-screw-hole-light.webp) · [dunkel](fotos/vorher/block-screw-hole-dark.webp)
- Auffälligkeiten: Schritt 0,1 mm hier, 1 mm im Logo-Panel. Pfeile nur per Maus.

### Logo/Text bearbeiten (`viewer/LogoPanel.tsx`)
- Zweck: Platziertes Logo oder Text verschieben, drehen, skalieren, Tiefe/Höhe, Wortlaut/Schrift/Fett ändern.
- Erreichbar über: 1 (Klick auf ein platziertes Logo).
- Zustände: mit/ohne Flächenbezug (LogoPanel.tsx:215); Text (LogoPanel.tsx:216); Vorschau (LogoPanel.tsx:116); `busy`. Fehlend: Ablehnung der Vorschau (Geist verschwindet still), Abbrechen/Zurücksetzen, Ladezustand während `logoAt` (DimensionHud zeigt so lange die normale Auswahl, LogoPanel.tsx:362).
- Foto: [hell](fotos/vorher/block-text-font-light.webp) · [dunkel](fotos/vorher/block-text-font-dark.webp)
- Auffälligkeiten: Felder zeigen Vorschau + Übernehmen, die Mittig-/90°-Knöpfe bauen sofort. Zwei Knöpfe mit gleichem sichtbarem Text „90°“.

### Normteil (`viewer/PartPanel.tsx`)
- Zweck: Schraube, Mutter, Scheibe, Stift oder Lager aus der SolidCraft-Bibliothek in eine gewählte Bohrung setzen.
- Erreichbar über: Chip 1, Formular 2.
- Zustände: nur bei Zylinderfläche (PartPanel.tsx:68); Formular erst mit geladener Bibliothek (PartPanel.tsx:96). Fehlend: Laden und Fehler der Bibliothek (Fehler verschluckt, PartPanel.tsx:51), Abbrechen.
- Foto: keins – nicht erreichbar: `DimensionHud.tsx` zeigt `PartPanel` nur auf ebener Fläche (`flatFace`, seit #589), `PartPanel` erscheint nur auf einer Zylinderfläche (`holeDiameter`); der Schritt `part-panel` meldet das
- Auffälligkeiten: Klick auf „Normteil“ kann sichtbar nichts tun. Kein Tooltip. Zahlformat nach Systemsprache.

### Druckfläche (`viewer/PrintFaceButton.tsx`)
- Zweck: Gewählte ebene Fläche als Druckfläche des Körpers setzen.
- Erreichbar über: 1.
- Zustände: nur eine ebene Fläche, kein Normteil (PrintFaceButton.tsx:18–22); `busy`. Fehlend: „ist bereits Druckfläche“, Entfernen.
- Foto: [hell](fotos/vorher/face-selected-light.webp) · [dunkel](fotos/vorher/face-selected-dark.webp)
- Auffälligkeiten: Gleiches Icon wie „Aufs Bett legen“.

### Körper bewegen (`viewer/MoveHandle.tsx`)
- Zweck: Ganzen Körper per Griff im 3D oder per Feldern verschieben und drehen.
- Erreichbar über: 1 (Körper im Strukturbaum wählen).
- Zustände: nur zusammengebaut, ohne Gelenk, nicht in Explosion/Platte (MoveHandle.tsx:42); `pending` (MoveHandle.tsx:140); Auswahl im 3D verdrängt die Karte (MoveHandle.tsx:129). Fehlend: Schließen/Abbrechen, Pending-Anzeige.
- Foto: [hell](fotos/vorher/move-fields-light.webp) · [dunkel](fotos/vorher/move-fields-dark.webp)
- Auffälligkeiten: Nicht per Klick im 3D erreichbar. „Drehen um“ ohne sichtbares Label und deaktiviert bis Winkel ≠ 0. Alt für feines Ziehen unerwähnt. drei-Beschriftungen am Griff am laufenden System prüfen.

### Bemaßungen im Modell (`viewer/Dimensions.tsx`, `viewer/DimensionLines.tsx`)
- Zweck: Maße des Features oder aller Features am Modell, per Klick änderbar; Maße ohne Ort im Strukturpanel.
- Erreichbar über: 1 (M oder Werkzeug), Feld 2.
- Zustände: verdeckt/gedrängt → ausgeblendet (Dimensions.tsx:341, 361); Feld mit Modus direkt/Parameter/Formel (Dimensions.tsx:154–158); Probleme späterer Schritte (Dimensions.tsx:201). Fehlend: Hinweis auf verborgene Maße; Übernehmen/Abbrechen-Knöpfe; Spinner beim Prüfen.
- Foto: Maße: [hell](fotos/vorher/dimensions-light.webp) · [dunkel](fotos/vorher/dimensions-dark.webp), alle: [hell](fotos/vorher/dimensions-all-light.webp) · [dunkel](fotos/vorher/dimensions-all-dark.webp), bearbeiten: [hell](fotos/vorher/dimension-edit-light.webp) · [dunkel](fotos/vorher/dimension-edit-dark.webp), Vorschau: [hell](fotos/vorher/dimension-preview-light.webp) · [dunkel](fotos/vorher/dimension-preview-dark.webp)
- Auffälligkeiten: Unbekannte Maßnamen erscheinen roh (englisch). „ƒ“ ohne Erklärung, Formel nur im nativen `title`.

### Montage-Spieler (`viewer/AssemblyPlayer.tsx`)
- Zweck: Montagefolge abspielen, schrittweise, mit Schrittliste und Quelle der Reihenfolge.
- Erreichbar über: 1 (Werkzeug „Zusammenbau“, nur > 1 Körper).
- Zustände: spielt/pausiert (AssemblyPlayer.tsx:45), Anfang/Ende deaktivieren Pfeile (AssemblyPlayer.tsx:42, 57), aktueller Schritt (AssemblyPlayer.tsx:85). Fehlend: Schließen im Panel, Esc, Tastenkürzel.
- Foto: [hell](fotos/vorher/assembly-panel-light.webp) · [dunkel](fotos/vorher/assembly-panel-dark.webp)
- Auffälligkeiten: Öffnen startet sofort die Wiedergabe. „Pause“ (Substantiv) als Knopfname.

### Druckplatte (`viewer/PlateBar.tsx`)
- Zweck: Belegte Druckplatten blättern, Bauraum, Teile, die nicht passen.
- Erreichbar über: 1 (Segment „Platte“).
- Zustände: rechnet (PlateBar.tsx:39), Fehler (PlateBar.tsx:39), ohne Drucker (PlateBar.tsx:52), Fehlteile (PlateBar.tsx:55). Fehlend: Fehlerursache und Erneut; Sonderfall 0 Platten.
- Foto: [hell](fotos/vorher/plate-light.webp) · [dunkel](fotos/vorher/plate-dark.webp)
- Auffälligkeiten: „Kein Drucker gewählt“ ohne Weg zur Auswahl.

### Live-Leiste und Bau-Status (`viewer/LiveBar.tsx`, `viewer/BuildStatus.tsx`)
- Zweck: Was der Assistent gerade baut, wie viel der letzte Schritt änderte, Kamera folgt Änderungen.
- Erreichbar über: 0.
- Zustände: Assistent arbeitet (BuildStatus.tsx:56), leeres Modell → Bau-Karte (ConnectionNotice.tsx:100), Änderungen vorhanden (LiveBar.tsx:56), Glühen mit reduzierter Bewegung (LiveBar.tsx:26). Fehlend: –
- Foto: [hell](fotos/vorher/work-light.webp) · [dunkel](fotos/vorher/work-dark.webp)
- Auffälligkeiten: Schalter „Kamera folgt Änderungen“ steht immer im Bild. Hervorheben nur per Maus-Hover. `steps.*`-Texte liegen außerhalb der i18n-Dateien.

### Verbindungshinweis (`viewer/ConnectionNotice.tsx`)
- Zweck: Jeder Verbindungs- und Modellzustand mit nächster Aktion.
- Erreichbar über: 0.
- Zustände: searching, connecting, notInstalled, notRunning, starting, lost, failed, mirror failed, Modell unlesbar, leer, Assistent baut, lädt (ConnectionNotice.tsx:53–114). Fehlend: Hinweis über sichtbarem Modell bei searching/connecting; Aktion bei Spiegel-/Lesefehler; Download-Weg bei „nicht installiert“.
- Foto: Verbindung verloren: [hell](fotos/vorher/connection-lost-light.webp) · [dunkel](fotos/vorher/connection-lost-dark.webp), Tooltip: [hell](fotos/vorher/connection-tooltip-light.webp) · [dunkel](fotos/vorher/connection-tooltip-dark.webp)
- Auffälligkeiten: „Erneut suchen“ auch bei verlorener Verbindung. `connection.connectingTitle` ungenutzt.

### Leistungsanzeige (`viewer/ViewportStats.tsx`)
- Zweck: Bilder/s, Bildzeit, Zeichenaufrufe, Dreiecke.
- Erreichbar über: Einstellungen (außerhalb dieses Umfangs), danach 0.
- Zustände: an/aus. Fehlend: –
- Foto: [hell](fotos/vorher/viewport-stats-light.webp) · [dunkel](fotos/vorher/viewport-stats-dark.webp)
- Auffälligkeiten: Liegt unter dem Auswahl-Dock (gleiche Ecke, niedrigere Ebene).

### Schrittvorschauen (`viewer/StepPreviews.tsx`)
- Zweck: Erzeugt Bilder der Schritte im Hintergrund.
- Erreichbar über: –
- Zustände: keine sichtbaren.
- Foto: entfällt
- Auffälligkeiten: Keine Bedienfläche.

# Druck (`print/`)

### Material-Chip (`print/MaterialMenu.tsx`)
- Zweck: Material des Teils wechseln, Weg zu den Druckprofilen.
- Erreichbar über: 0 (Statusleiste), Menü 1, Profile 2.
- Zustände: ohne Druckprofil unsichtbar (MaterialMenu.tsx:38); Fehler beim Setzen als Toast (MaterialMenu.tsx:77). Fehlend: Laden und Ladefehler der Materialliste (MaterialMenu.tsx:33).
- Foto: [hell](fotos/vorher/material-menu-light.webp) · [dunkel](fotos/vorher/material-menu-dark.webp)
- Auffälligkeiten: Chip und Tooltip versprechen Druckerwechsel, das Menü kann nur Material.
- Umsetzung A17: entfallen. Material und Drucker stehen im Popover der Druckprüfung (Klickdummy `CheckChip`), das Material mit „Überhang bis …°“ je Eintrag, Lade- und Fehlerzustand mit „Erneut versuchen“; „Profile bearbeiten …“ führt von dort in die Einstellungen.

### Druckprüfung (`print/PrintCheckChip.tsx`)
- Zweck: Ampel „druckbereit?“ mit Befunden, die zur Stelle im Modell führen; Export bei Grün.
- Erreichbar über: 0 (Statusleiste), Befunde 1.
- Zustände: ready/warn/block/measuring/unmeasured/readyHidden (PrintCheckChip.tsx:212–213); keine Befunde/bisher keine (PrintCheckChip.tsx:257); Messung läuft (PrintCheckChip.tsx:265); nicht gemessen/abgebrochen (PrintCheckChip.tsx:266); ohne Verbindung ausgeblendet (PrintCheckChip.tsx:218). Fehlend: „nicht geprüft“ statt Verschwinden ohne SolidCraft; „Erneut prüfen“ nach Abbruch.
- Foto: [hell](fotos/vorher/print-check-light.webp) · [dunkel](fotos/vorher/print-check-dark.webp)
- Auffälligkeiten: de „Hinweise“ vs en “warnings”. Befunde ohne direkte Aktion (Hinlegen, Vereinen). `{message}` roh aus SolidCraft.
- Umsetzung A17: neu nach Zielbild `druckpruefung.webp` (A, Popover am Chip wie B) und Klickdummy: Begriff durchgehend „Befund“ (Chip „Druckbereit · 2 Befunde“ / „Nicht druckbereit · 1 Befund“, Statusleiste „2 Befunde beheben lassen“, Startseite „Druckbereit mit Befunden“, Glossar ergänzt); Popover mit Pfeil am Chip, Titel „Druckprüfung“ und Schließen, Banner im Ton des Chips, Material und Drucker, Befunde mit Kopf und Erklärung, je „Am Modell zeigen“ und „Beheben lassen“ (füllt nur das Eingabefeld), Liste des Bestandenen (Bauraum, Wände, Überhang, geschlossen), Zustände misst/nicht vollständig/fehlgeschlagen mit „Erneut prüfen“ (bei Befunden mit fehlender Messung ein gestrichelter Kreis am Chip, „unvollständig“ für Screenreader), „2 von 3 Befunden verhindern den Druck“, Grundlage der Prüfung hinter einem Info-Symbol, Fuß mit „Profile bearbeiten …“ und bei Grün „Für den Slicer exportieren (3MF)“ als ruhiger Knopf; im schmalen Fenster bleibt bei Befunden die Zahl („1 Befund“), bei Rot „Nicht druckbereit“. Offen: Chip verschwindet weiter ohne SolidCraft (U-24), Nummern-Marker an Befund und Modell (brauchen Marken in der 3D-Ansicht, Strang B), Befundtexte selbst nicht gekürzt (A19). Nachbewertung A17: das Popover endet 12 px über der Statusleiste, sein Fuß bleibt beim Scrollen stehen; Material bleibt eine Auswahl im Popover wie im Zielbild (nach dem Öffnen zwei Klicks, kein Mangel).

### Export trotz Befund (`print/ExportConfirm.tsx`)
- Zweck: Rückfrage vor dem Export bei roter oder unfertiger Prüfung.
- Erreichbar über: 2 (Export → Format, nur bei Befund/Messung).
- Zustände: blockierende Befunde (ExportConfirm.tsx:50), misst noch (ExportConfirm.tsx:61), unvollständig (ExportConfirm.tsx:62), inzwischen fertig (ExportConfirm.tsx:68). Fehlend: Spinner während der Messung.
- Foto: [hell](fotos/vorher/export-confirm-light.webp) · [dunkel](fotos/vorher/export-confirm-dark.webp)
- Auffälligkeiten: „ist rot“ verweist auf eine Farbe. „Trotzdem exportieren“ als Primärknopf.
- Umsetzung A17: Text ohne Farbwort („meldet Befunde, mit denen …“), Symbol rot bei verhinderndem Befund, laufende Prüfung mit Fortschrittsbalken, „Trotzdem exportieren“ nicht mehr Primärknopf, „inzwischen fertig“ sagt, dass nichts den Druck verhindert.

### Katalog-Auswahl (`print/CatalogPicker.tsx`)
- Zweck: Drucker oder Material aus einem Katalog als neues Profil anlegen.
- Erreichbar über: 3 (Druckprofile → „Drucker aus der Liste …“) bzw. 4 (Reiter Material).
- Zustände: deaktiviert bei voller Liste (CatalogPicker.tsx:76), keine Treffer (CatalogPicker.tsx:104). Fehlend: –
- Foto: [hell](fotos/vorher/print-catalog-light.webp) · [dunkel](fotos/vorher/print-catalog-dark.webp)
- Auffälligkeiten: Zwei Knopftexte nach verschiedenem Muster („Drucker aus der Liste …“ / „Material hinzufügen“).
- Umsetzung A17: gleiches Muster „Drucker aus der Liste …“ / „Material aus der Liste …“, Knopf sekundär wie Kopieren/Löschen, Material mit „Überhang bis …°“; ein Drucker aus dem Katalog ist ein weiteres Profil, welcher im Einsatz ist, wählt nur die Zeile „Drucker“.

### Druckprofile (`print/PrintProfilesEditor.tsx`)
- Zweck: Drucker (Bauraum, Düse, Schicht) und Materialien (Überhang, Lochzugabe, Passungen, Standard) pflegen; speichert sofort.
- Erreichbar über: 2 (Material-Chip → „Drucker und Material …“) in den Einstellungen; auch im Erststart (shell/FirstStart.tsx:118).
- Zustände: lädt (PrintProfilesEditor.tsx:361), Feldfehler (PrintProfilesEditor.tsx:101, 223, 274), nicht gespeichert (PrintProfilesEditor.tsx:512), Liste voll (PrintProfilesEditor.tsx:174), Toleranz-Assistent ersetzt die Ansicht (PrintProfilesEditor.tsx:385). Fehlend: Ladefehler (kein `catch`, bleibt „wird geladen“), Gespeichert-Rückmeldung, Rückgängig nach Löschen.
- Foto: Drucker: [hell](fotos/vorher/print-profiles-printer-light.webp) · [dunkel](fotos/vorher/print-profiles-printer-dark.webp), Material: [hell](fotos/vorher/print-profiles-material-light.webp) · [dunkel](fotos/vorher/print-profiles-material-dark.webp)
- Auffälligkeiten: Drucker auswählen = Drucker aktivieren, Material auswählen = nur ansehen. Löschen ohne Rückfrage. Passungen ohne Erklärung. en-Hinweis mit deutschen Guillemets.
- Umsetzung A17: siehe Einstellungen › Drucker und Material; dazu „Lochzugabe (Ø)“ mit Hilfe, Passungen 2 × 2 mit ihrer Bedeutung unter dem Feld, Hinweis „älterer Passungskamm“ gekürzt im Warnton, Druckerhinweis ohne „markiert“, „Toleranzen einmessen …“ unter dem Materialhinweis. Offen: Rückgängig nach Löschen (Rückfrage bleibt).

### Toleranz-Assistent (`print/ToleranceAssistant.tsx`)
- Zweck: Vier Schritte: Material wählen, Prüfkörper drucken, Messwerte eintragen, Vorschau übernehmen.
- Erreichbar über: 4 (Chip → Profile → Reiter Material → „Toleranzen einmessen …“), Schritte 4–7.
- Zustände: Schicht über Düse (ToleranceAssistant.tsx:163), Prüfkörper zu groß (ToleranceAssistant.tsx:168), Export läuft/gespeichert/geöffnet/Fehler (ToleranceAssistant.tsx:88–97), Probleme sperren Übernehmen (ToleranceAssistant.tsx:292). Fehlend: Platzhalter fürs Bild, Pending der Export-Knöpfe, Rückfrage vor Verwerfen der Messwerte.
- Foto: [hell](fotos/vorher/tolerance-assistant-light.webp) · [dunkel](fotos/vorher/tolerance-assistant-dark.webp)
- Auffälligkeiten: `print.tolerance.applyHint` verweist auf einen „Speichern“-Knopf, den es nicht mehr gibt. Exportfehler im gedämpften Stil statt als Fehler. Zurück/Weiter aus dem `firstStart`-Namensraum.
- Umsetzung A17: Schrittleiste wie im Erststart (A13, `StepMark` nach `ui/Navigation.tsx`), „Zurück zu den Profilen“ als ruhiger Knopf, Zurück/Weiter bleiben am Fuß stehen, die Einstellungssuche findet „Toleranz“, Rückfrage „Messwerte verwerfen?“ beim Verlassen mit Eingaben, Export der Prüfkörper mit Fortschrittsbalken und Fehler in Fehlerfarbe, Vorschau mit Marke „geändert“, eigene Zurück/Weiter-Schlüssel, Übernehmen-Hinweis korrigiert, Prüfkörperbild in voller Breite. W1: das Bild kommt ohne Hintergrund (`snapshot --transparent`, ältere SolidCraft wie bisher) und steht im Dunkelthema auf der dunklen Fläche. Nachbewertung A17: solange der Assistent offen ist, entfallen Abschnittsüberschrift und „Bereich zurücksetzen“ (`data-section-takeover`); „Zurück zu den Profilen“ steht rechts neben dem Titel. ~~Offen: „Bereich zurücksetzen“ steht auch unter dem offenen Assistenten.~~
- Nachtrag A17-Reste 1024 (08.12.2026): das Prüfkörperbild öffnet per Klick groß (Haus-`Dialog` xl, Lupe unten rechts, Tooltip „Prüfkörper groß zeigen“, Esc schließt nur das Bild); bei 1024 × 640 sind die Ziffern dort rund 20 px statt 8 px hoch, Schritt 2 scrollt weiter nicht (fahrplan.md, „A17-Reste 1024“).

# Notizen (`notes/`)

### Notiz-Pins und Notizkarte (`notes/NotePins.tsx`, `notes/NoteParts.tsx`)
- Zweck: Nummerierte Pins an der Stelle jeder Notiz; Karte zum Lesen, Ändern, Übernehmen, Löschen.
- Erreichbar über: Pins 0, Karte 1, Ändern 2. Neue Notiz über das Dock („Als Notiz merken“, Tiefe 1).
- Zustände: eigen/fremd, angeheftet/verschoben/unklar (NoteParts.tsx:94); Bearbeiten (NotePins.tsx:67); `busy` (NotePins.tsx:91); Fehler als Toast (NoteParts.tsx:24); ohne Platz kein Pin (NotePins.tsx:138). Fehlend: Rückgängig nach Löschen; Fokus beim Öffnen der Karte.
- Foto: Eingabe: [hell](fotos/vorher/note-composer-light.webp) · [dunkel](fotos/vorher/note-composer-dark.webp), Pin: [hell](fotos/vorher/note-pin-light.webp) · [dunkel](fotos/vorher/note-pin-dark.webp), Karte: [hell](fotos/vorher/note-card-light.webp) · [dunkel](fotos/vorher/note-card-dark.webp)
- Auffälligkeiten: Löschen sofort und endgültig, nicht als Gefahr-Variante. Esc schließt Karte und Auswahl zugleich. „fremd“ als Badge.
- Umsetzung A18: Karte neu: Kopf mit Nummer im Pin-Farbton, „Notiz n“ und Ändern/Löschen/Schließen als Symbolknöpfe mit Tooltip, darunter „Angeheftet · Ebene · Deckel“ (Großschreibung, Ort sichtbar), Text, bei Notizen aus der Datei „Übernehmen“ (Badge „aus der Datei“ statt „fremd“). Vom Pin geöffnet nimmt die Karte den Fokus, aus der Liste bleibt er dort. Löschen ohne Rückfrage, der Hinweis nennt die Notiz und bietet „Rückgängig“ (Hauptprozess legt die gelöschte Notiz dafür in der Sitzung zurück, `notes.restore`). Ziffer auf dem Notiz-Orange mit eigenem Token `--cs-viewer-on-note` (dunkel: dunkle Ziffer, ≥ 4,5:1). Pins lassen sich im Notizen-Tab aus- und einblenden. Fotos: `.lokal/a18-fotos/notes-04-*`, `notes-06-*`.

### Notizen im Strukturpanel (`notes/NotesSection.tsx`)
- Zweck: Liste aller Notizen mit Status, Übernehmen, Neu-Anheften, Wiederherstellen entfernter Notizen.
- Erreichbar über: 0 (Strukturpanel, Abschnitt Notizen).
- Zustände: leer (NotesSection.tsx:64), wiederherstellbar (NotesSection.tsx:43), fremd/verloren/unklar (NotesSection.tsx:88), unlesbar (NotesSection.tsx:113). Fehlend: Aktion im Leerzustand; Ändern/Löschen für Notizen ohne Platz.
- Foto: [hell](fotos/vorher/notes-section-light.webp) · [dunkel](fotos/vorher/notes-section-dark.webp)
- Auffälligkeiten: Notizen mit „Platz verloren“ lassen sich weder ändern noch löschen. Klick auf eine Zeile dreht die Kamera nicht zum Pin. Ungenutzt: `notes.none`, `notes.add`, `notes.newLabel`.
- Umsetzung A18: Tab neu: Werkzeugzeile „Neue Notiz“ (an der Auswahl, sonst gesperrt mit Grund) und Pins ein/aus; Formular „Notiz an Ebene · Deckel“, Strg+Enter-Hinweis unter dem Feld. Eine 28-px-Zeile je Notiz (Nummer im Pin-Farbton, Text), zweite Zeile nur, wenn etwas zu tun ist (Status mit Ort, „Übernehmen“, „An Auswahl anheften“). Klick öffnet die Karte und dreht die Ansicht zum Pin (Blickrichtung bleibt); F2 und Kontextmenü (In der Ansicht zeigen, Ändern, Übernehmen, An Auswahl anheften, Löschen) – auch für Notizen ohne Platz. Leerzustand mit Aktion, sobald etwas gewählt ist. Entfernte Notizen als eigene Box mit Wiederherstellen/Verwerfen (Rückfrage bleibt). Ungenutzte Schlüssel entfernt, `notes.newLabel` genutzt. Fotos: `.lokal/a18-fotos/notes-*`.
