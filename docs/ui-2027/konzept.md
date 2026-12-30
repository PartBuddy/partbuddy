# UI 2027 – Konzept

Stand 04.12.2026, Phase 1 (vor Freigabe). Grundlage: [bereiche.md](bereiche.md) (100 Bereiche),
[elemente.md](elemente.md) (1801 Elemente), [viewport.md](viewport.md), [referenzen.md](referenzen.md).
Ersetzt nach Freigabe [`docs/design-system.md`](../design-system.md); die Werte stehen als Entwurf in
[tokens-2027.css](tokens-2027.css).

## 1. Befund in fünf Sätzen

PartBuddy kann viel, aber das meiste steckt in Hover-Knöpfen, Kürzeln und Unterpaneelen: der 3D-Bereich hat kein
Kontextmenü, rund 50 Kürzel sind nirgends vollständig aufgelistet, und es gibt keine Befehlssuche. Deaktivierte
Knöpfe sagen fast nie warum (React-Aria-Tooltips erscheinen an gesperrten Knöpfen nicht). Lade-, Fehler- und
Leerzustände fehlen an vielen Stellen oder zeigen das Falsche (Startseite: Ladefehler sieht aus wie „erstes
Teil“). Gemeinsame Bausteine gibt es, sie werden aber oft umgangen (eigene Klassenketten, native `title`).
Der Viewport ist schnell (on demand, ein Draw Call je Körper und Art), aber flach: keine Umgebungsverdeckung,
harter Schatten, Schnitt ohne Kappe, keine Navigations-Voreinstellungen, kein Bildschirmfoto.

## 2. Grundsätze

1. **Das Modell ist der Held.** Paneele rahmen den Viewport; alles im Viewport ist klein, an den Rand gelehnt
   und tritt zurück, solange die Kamera sich bewegt.
2. **Eine Quelle für jede Aktion.** Jede Funktion ist genau einmal als *Befehl* registriert (Abschnitt 4). Menü,
   Kontextmenü, Werkzeugleiste, Befehlssuche, Kürzel, Tooltip und Kontextangebot lesen aus diesem Register –
   so kann nichts mehr unauffindbar oder uneinheitlich benannt sein.
3. **Nichts ist grau ohne Grund.** Jeder Befehl liefert neben `enabled` einen Grund; der Grund steht im Tooltip
   (auch an gesperrten Elementen) und in der Befehlssuche.
4. **Jeder Zustand ist gestaltet.** Leer, laden, Fehler, Erfolg, deaktiviert, Fokus, Hover – je Baustein einmal,
   nicht je Stelle.
5. **Ruhige Dichte.** 13 px Text, 28 px Zeilen, Konturen statt Karten, ein Akzent für Handlung/Auswahl/Fokus.
6. **Ehrlich und knapp.** Ton wie in [brand.md](../brand.md#voice-and-tone): Kollege am Nachbartisch, Zahlen mit
   Einheit, keine rohen Fehlertexte aus Hauptprozess oder SolidCraft im UI.

## 3. Informationsarchitektur

### Hauptansichten
| Ansicht | Inhalt | Einstieg |
|---|---|---|
| **Start** | Eingabe „Was willst du bauen?“ (startet den Assistenten), Alle (Raster/Liste), Vorlagen, Suche, Papierkorb | App-Start, Logo, Strg+Umschalt+H |
| **Arbeitsbereich** | links Projekt (Struktur, Zeitleiste, Parameter, Notizen), Mitte Viewport, rechts Assistent, unten Statusleiste | Projekt öffnen |
| **Einstellungen** | Dialog mit Suche; jede Einstellung auch über Strg+K | Strg+, |

### Tiefenregel
- **0 Klicks (sichtbar):** Rückgängig/Wiederholen, Speichern-Stand, Druckprüfung (Chip), Exportieren, Ansicht
  (Darstellungsart, ViewCube, Fit), Assistent-Eingabe, Kontextangebote, Befehlssuche.
- **1 Klick:** alles Häufige – Projektmenü, Versionen, Material, Schnitt, Messen, Explosion, Druckplatte,
  Kontextmenü auf Auswahl, Notiz anheften, Parameter ändern, Bildschirmfoto.
- **2 Klicks:** alles Übrige (Profile bearbeiten, Toleranz-Assistent, Gelenke, Bausteine, Einstellungsdetails).
- Was tiefer liegt, wird hochgezogen oder ist über Strg+K in 1 Schritt erreichbar. Die Prüfung erfolgt gegen
  [feature-catalog.md](../feature-catalog.md) mit einer Tabelle „Funktion → Ort → Tiefe → Befehls-ID“ im
  Token/Register-PR (A2).

### Paneele
- Links **Projekt** (Tabs: Struktur · Zeitleiste · Parameter · Notizen; heute verteilt und teils verschwindend),
  rechts **Assistent**. Beide andockbar, einklappbar auf eine 48-px-Leiste, ziehbar mit Mindest-/Höchstbreite,
  Doppelklick auf die Kante = Standardbreite, Layout gespeichert, Befehl „Layout zurücksetzen“.
- Leere Paneele zeigen einen Leerzustand mit nächstem Schritt statt zu verschwinden.
- F6 / Umschalt+F6 springt reihum: Projekt → Viewport → Assistent → Statusleiste.

## 4. Befehlsregister (neu, Grundlage für alles Weitere)

Eine Datei `renderer/src/commands/registry.ts` mit Einträgen:

```ts
{ id: 'view.section', group: 'view', icon: 'section', label: 'commands.view.section',
  keywords: 'commands.view.section.keywords',      // Synonyme de/en: „Schnitt, schneiden, Querschnitt, section, cut“
  keys: [['alt', 'S']], when: (s) => s.hasModel,   // sichtbar, wenn …
  enabled: (s) => s.bodies > 0 || 'reason.noBody', // true oder i18n-Schlüssel des Grundes
  run: (s) => … }
```

- **Kürzel** kommen nur noch von hier (ein Handler, eine Prüfung „tippt im Textfeld“, Bereich `global | viewport
  | tree | sketch | dialog`), die Übersicht in den Einstellungen liest daraus – heute stehen 21 von ~50 dort.
- **Tooltip** = Name · Kürzel · ggf. Grund. **Menüeinträge** = Icon · Name · Kürzel, deaktiviert mit Grund.
- Was nur im Renderer wirkt (Ansicht, Auswahl, Regler), ist genauso ein Befehl wie IPC-Aktionen.

## 5. Befehlssuche (Strg+K, zusätzlich Strg+Umschalt+P)

- Findet jeden Befehl, jede Einstellung (aus `settingsIndex.ts`), jedes Projekt, jede Vorlage, jeden Körper und
  jeden Parameter des offenen Projekts, und Hilfe-Infos („Was heißt TG?“).
- **Rangfolge:** exakter Alias > Präfix > unscharfer Titel > Synonyme > Häufigkeit/Zuletzt (Raycast).
  Suche auf Deutsch *und* Englisch (englische Namen und Synonyme sind Suchwörter), angezeigt wird nur die
  UI-Sprache – die englische Zweitzeile fiel in der unabhängigen Bewertung als Sprachmischung durch.
- **Abschnitte:** „Passt zur Auswahl“ (aus dem Zustandsmodell, Abschnitt 6) · „Zuletzt“ (50, einzeln löschbar) ·
  „Befehle“ · „Einstellungen“ · „Projekte“ · „Im Modell“.
- Zeile: Icon · Name · Bereich · Kürzel rechtsbündig; deaktivierte zeigen den Grund.
- Präfixe: `>` nur Befehle, `#` Körper/Parameter, `?` Hilfe. Enter führt aus, Tab füllt Parameter (z. B. „Wand 2“).
- Vom Kontextangebot „Mehr…“ öffnet sie bereits gefiltert auf die Auswahl.

## 6. Kontextbezogene Angebote – Zustandsmodell

Baut auf `assistant/contextRules.ts` (#639/#640) auf und hebt es auf die ganze App. Eine reine Funktion
`offers(state) → Angebot[]` mit Priorität; jeder **Ort** nimmt die besten bis zu seiner Obergrenze.

| Ort | Obergrenze | Darstellung |
|---|---|---|
| Chat-Leiste über dem Eingabefeld | 3 | Knöpfe; Assistenten-Vorschlag immer letzter |
| Auswahl-Leiste im Viewport (schwebt an der Auswahl) | 4 + „Mehr…“ | Icon-Knöpfe mit Tooltip |
| Kontextmenü (Rechtsklick) | Kopfzeile 4 | Symbolzeile oben, darunter das feste Menü |
| Leerzustand eines Paneels | 2 | Primär + sekundär |
| Statusleiste | 1 | Textlink neben dem Status |
| Befehlssuche „Passt zur Auswahl“ | 6 | Zeilen |

| Zustand (Auslöser) | Angebote, Priorität absteigend |
|---|---|
| **Projektstart**, leeres Projekt | Beschreiben im Chat · Vorlage wählen · Datei importieren · Skizze zeichnen |
| SolidCraft fehlt/getrennt | SolidCraft starten · Erneut suchen · Hilfe öffnen |
| Assistent nicht angemeldet / kein Kontingent / offline | Anmelden · anderen Assistenten wählen · Status-Seite |
| Assistent arbeitet | Anhalten · Umlenken (Strg+Enter) · Fortschritt zeigen |
| Assistent fragt zurück | Antwortoptionen als Knöpfe (QuestionCard) |
| Assistent fertig, `Next:` vorhanden | Vorschlag (bleibt letzter) |
| **Importteil offen** | Reparieren · Als Netz behalten · Befund zeigen |
| Netzkörper geschlossen | In Volumenkörper umwandeln |
| Importiert, ohne Parameter | Maße als Parameter anlegen lassen |
| **Druckprüfung warnt/blockiert** | Befunde beheben lassen · Befund am Modell zeigen · Druckfläche wählen |
| Druckprüfung grün | Im Slicer öffnen · Exportieren · Druckplatte ansehen |
| **Auswahl: Fläche** | Messen · Auf Fläche ausrichten (Druckfläche) · Schnitt hier · Notiz anheften · Fläche ziehen |
| Auswahl: Kante | Messen · Fase/Verrundung (Assistent) · Maß anzeigen |
| Auswahl: Körper | Isolieren · Ausblenden · Material · Umbenennen · Verschieben · Duplizieren · Löschen |
| Auswahl: mehrere Körper | Abstand messen · Ausrichten · Gruppieren · Explosion |
| Auswahl: Notiz-Pin | Bearbeiten · Erledigt · Löschen |
| Schnitt aktiv | Ebene umdrehen · Kappe/Schraffur · Schnitt beenden |
| Baugruppe (≥ 2 Körper) | Explosion · Montage abspielen · Kollision prüfen |
| Änderung durch Assistent | Änderung zeigen (Vorher/Nachher) · Rückgängig · Bis hier zurück |

Regeln: nie ein Angebot, das jetzt nicht wirkt; eigene Funktionen laufen sofort und sind rückgängig machbar,
Arbeit für den Assistenten füllt nur die Eingabe (Regel vom 04.12.2026 bleibt).

## 7. Kontextmenüs

- Gleicher Aufbau überall (Baum, Viewport, Kacheln, Zeitleiste, Notizen, Chat-Nachricht):
  **Symbolzeile** (Kopieren · Duplizieren · Umbenennen · Löschen, WinUI-Muster) → **Bearbeiten** → **Ansicht**
  (Isolieren, Ausblenden, Zoom auf Auswahl) → **Struktur** (Gruppieren, Material) → **Gefährlich** zuletzt, rot.
  Die Symbolzeile zeigt nur, was am Objekt wirkt, höchstens drei, damit die Wörter bei 300 px ganz stehen (W4): Körper
  Umbenennen · Ausblenden · Isolieren, Skizzen Umbenennen · Ausblenden, Schritte Umbenennen · Werte ändern ·
  Unterdrücken. Löschen steht nur als letzte, rote Zeile. Kein Kopieren/Duplizieren: es gibt kein Ziel zum Einfügen,
  eine Kopie läge deckungsgleich im Original (die Druckprüfung meldet Überlappung), und „noch einmal drucken“ ist die
  Anzahl in der Teileliste.
- 200–300 px breit, Kürzel rechtsbündig, Untermenü-Pfeil, Typeahead, Öffnen per Rechtsklick, Menütaste,
  Umschalt+F10; deaktivierte Einträge bleiben sichtbar mit Grund im Tooltip.
- Nur was zum angeklickten Objekt passt; dieselben Befehle im Baum und im Viewport.
- Neu: Viewport-Kontextmenü (heute Rechtsklick = Schwenken; Schwenken bleibt Rechts-*Ziehen*, Rechts-*Klick*
  öffnet das Menü – Schwelle 4 px), Kachel-Kontextmenü auf der Startseite.

## 8. Bildsprache und Tokens

Alle Werte in [tokens-2027.css](tokens-2027.css). Die Namen (`--cs-…`) bleiben, damit Tailwind-Utilities gültig
bleiben; neu sind Skalen und Werte. ESLint verbietet weiter Hex und Arbiträrwerte im Komponentencode.

- **Farbe:** 12-stufige Skalen nach Radix Colors 3.0.0 (MIT). Neutral **sand** (warm, Empfehlung – wie Linears
  Refresh 2026) oder **gray**; Akzent aus der Markenfarbe `#1f5fd1` (Stufe 9) mit Radix-Indigo-Helligkeiten;
  Status grass/amber/tomato/cyan. Text nur auf Stufe 11/12; Skript erzwingt ≥ 4,5:1 auf allen drei Hintergründen,
  Konturen und Fokus ≥ 3:1 (beide Themes, beide Neutraltöne geprüft).
- **Schrift:** Inter 4.1 (OFL, mitgeliefert, gleiche Familie wie die Wortmarke; ab macOS-Version nötig),
  `tabular-nums` für alle Zahlen, keine Monospace-Schrift (auch Codeblöcke im Chat in Sans mit `tnum`).
  Größen 10/11/12/13/15/18/22, Gewichte 420/520/620 (Inter Variable).
- **Ebenen:** canvas (Stufe 2) → surface (1) → sunken (3) → raised/overlay. Hell: Schatten nur für schwebende
  Ebenen (Tooltip, Popover, Dialog, Viewport-Leisten). Dunkel: 1-px-Kontur statt Schatten.
  Leichte Unschärfe (12 px) nur hinter schwebenden Viewport-Leisten, aus bei „Kontrast erhöhen“. Kein Glas mit
  Lichtbrechung.
- **Raster:** 4 px; Steuerelemente 24/28/32/40, Zeilen 28 (dicht 24).
- **Ecken:** 2 (< 20 px Höhe), 4 (Steuerelemente), 8 (Karten, Paneele, Viewport-Leisten), 12 (Popover, Dialoge).
- **Bewegung:** 70/120/180/240/320 ms; Feder ohne Überschwingen für Raum (Paneele, Kamera), Kurven für Effekte.
  Jede Bewegung erklärt Herkunft/Ziel (Popover aus dem Auslöser, Toast von unten, Kamera gleitet).
  `prefers-reduced-motion`: nur Überblenden 120 ms, Kamera springt.
- **Zustände:** hover = Stufe 4, pressed = 5, selected ruhig (A19a, wie Klickdummy): Listenzeilen und Navigation
  Akzent 4, Segment angehoben in Textfarbe, Auswahlkarte nur Marke/Rahmen im Akzent, nie Akzent-Vollfläche; Text-Umschalter und Chips gedrückt mit Akzent-Rahmen, ohne hellblaue Fläche (W1); Fokus = 2-px-Ring Akzent 9 mit 2 px Abstand,
  deaktiviert = Textstufe 9 + Grund (keine 45-%-Deckkraft mehr).
- **Icons:** Tabler Icons (MIT, schon im Projekt) für die UI, Zoo-Design-Studio-Icons (MIT, schon im Projekt) für
  CAD-Operationen; eine Strichstärke (1,5), 16/20 px. Fehlende Icons (ViewCube-Flächen, Griffe, Messsymbole,
  Darstellungsarten) liefert Codex – nichts selbst gezeichnet.

## 9. Layout-System

| Fensterbreite (CSS-px) | Verhalten |
|---|---|
| < 1024 × 640 | Minimum. Darunter scrollt nichts, sondern es klappt: Projekt und Assistent auf 48-px-Leisten, Werkzeugleiste ins Überlaufmenü |
| 1024–1279 | Ein Paneel offen (zuletzt benutztes), das andere als Leiste |
| 1280–1919 | Standard: Projekt 264, Assistent 400, Viewport Rest (≥ 480) |
| ≥ 1920 | Paneele behalten ihre Breite, Viewport wächst; Chat-Text max. 72 Zeichen je Zeile |
| 4K / 200 % | Gleiche CSS-Maße; Viewport-dpr bis 2, Linienbreiten in CSS-px |

- Skalierung 100–200 %: alle Maße in Vielfachen von 4 px, Icons als Vektor; eigene UI-Zoomstufe (Strg+=/Strg+−,
  10-%-Schritte) getrennt vom Viewport-Zoom.
- Die maximale Chatbreite rechnet mit der *tatsächlichen* Projektbreite (heute fest 240 px → Viewport kann auf
  160 px schrumpfen).

## 10. Gemeinsame Komponenten (Strang A, Reihenfolge)

`Button` (primary · secondary · quiet · danger, sm/md/lg, `isPending`), `IconButton` (Name = Tooltip + Kürzel),
`ToggleButton`/`SegmentedControl`, `Menu`/`ContextMenu`/`MenuItem` (Icon, Kürzel, Grund), `Tooltip` (auch an
gesperrten Elementen über einen Wrapper), `Popover`, `Dialog`/`AlertDialog` (Kopf, Fuß, Schließen-X, Fokus
zurück), `Toast` (7 s, Hover pausiert, Aktion, Fortschritt), `Field` (TextField, NumberField mit Einheit, Select,
Checkbox, Radio, Switch, Slider – mit Fehler und Hilfe verbunden), `EmptyState`, `Busy`/`Skeleton`, `Badge`,
`Tabs`, `Tree`-Zeile, `Panel` (Kopf mit Titel, Aktionen, Schließen/Einklappen), `ViewportToolbar`,
`CommandPalette`, `KeyHint`. Bestätigen/Abbrechen in allen Viewport-Docks gleich: Enter übernimmt, Esc schließt,
„Übernehmen“ rechts.

## 11. Texte

- Ein Glossar (Teil, Körper, Projekt, Version, Druckprüfung …) in `docs/glossar.md` wird verbindlich; „Design“
  und „Teil“ für dasselbe entfallen. Muster: Lineares Muster/Kreismuster statt „Reihe/Rund“.
- Fehlertexte: was ist passiert · was tun · Knopf dafür. Rohtexte aus Hauptprozess/SolidCraft nur unter „Details“.
- Kürzel einheitlich: „Strg+Umschalt+F“ (de), „Ctrl+Shift+F“ (en); Tasten als `KeyHint`, im Satz aus dem Register
  (`commandKeysText`). Tastennamen je Sprache stehen im Glossar (A19b).
- Auslassungspunkte nur, wenn ein weiterer Schritt (Dialog) folgt.
- de/en gleichwertig; englische Texte ohne deutsche Anführungszeichen. `test/i18nKeys.test.ts` prüft gleiche Schlüssel,
  gleiche ICU-Argumente und dass kein Text ungenutzt ist (A19b).

## 12. Barrierefreiheit

WCAG 2.2 AA: Kontrast skriptgeprüft (Abschnitt 8), Ziele ≥ 24 px (ViewCube-Ecken heute 14 px → 24 px), Fokus
nie verdeckt (2.4.11; `scroll-padding` unter schwebenden Leisten), jede Funktion per Tastatur (Viewport: Tab in
die Auswahl-Leiste, Pfeiltasten wählen Körper der Reihe nach, Umschalt+F10 Kontextmenü), native `title` durch
`Tooltip` ersetzt, Werkzeugleisten mit Pfeiltasten (`role="toolbar"`), Schalter „Kontrast erhöhen“, axe in der
CI für jede Fläche (Audit-Spec wird Prüfspec).

## 13. Viewport-Zielbild

### Technik
- **Renderer:** Richtungsfrage an Manuel (Abschnitt 14). Empfehlung: **WebGLRenderer bleibt**; die WebGPU-Probe
  vom 16.11.2026 (WebGPU 3× langsamer auf der Quadro, 1,4× auf der UHD 770; three nennt WebGPURenderer
  „experimental“; r3f 10/drei 11 Alpha) wird im Prototyp mit dem neuen Look wiederholt. Der Code wird so gebaut,
  dass der Wechsel später nur den Nachbearbeitungs- und Linienteil betrifft (Abschnitt „Umbau-Risiken“ in
  viewport.md).
- **Nachbearbeitung:** `postprocessing` 6.39.6 + `@react-three/postprocessing` 3.2.2; Kontext ohne MSAA,
  Composer mit `multisampling: 4` (Qualität/Ausgewogen) bzw. SMAA (Leistung); N8AO 2.1.0 als AO.
- **Qualitätsstufen** automatisch aus `graphicsInfo.ts`: Software (SwiftShader/WARP) → Leistung,
  Integrierte GPU → Ausgewogen, dedizierte GPU → Qualität; manuell überschreibbar.
- **Bewegungsmodus** (xeokit-FastNav): solange die Kamera sich bewegt, AO und weicher Schatten aus, dpr bis 0,5;
  nach 300 ms Ruhe wieder voll und AO/Schatten aufsummiert.
- **Hover billiger:** Hover-Farbe über eine Uniform/Textur je Fläche statt Neuaufbau aller Farbpuffer;
  Picking über `three-mesh-bvh` (BVH je Körper, Kanten-/Eckenfang im BVH statt JS-Projektion aller Ecken).
- **Baugruppen ab ~20 Körpern** als `BatchedMesh`, Normteile instanziert. *B16 gemessen: bei 20–200 Körpern nicht der
  Engpass, nicht gebaut; Schwelle ~300–400 Körper auf integrierter Grafik (viewport.md, „Nach B16“).*
- **Budgets – nur relativ (Entscheidung Manuel 04.12.2026):** Der Server hat keine Consumer-GPU, seine Zahlen
  gelten nicht absolut. Jeder Viewport-PR wird auf dem Server mit `viewport-baseline.spec.ts` auf allen drei Stufen
  (Quadro, UHD 770, Software) gegen die Ausgangsbasis gemessen und darf in keiner Zeile schlechter werden: fps und
  p95 beim Drehen, Öffnen bis zum ersten Bild, Draw Calls, Speicher. Die UHD 770 dient dabei als Stellvertreter
  schwacher Grafik: Effekte, die dort Bilder kosten, werden für integrierte GPUs abgeschaltet oder verbilligt
  (SMAA statt MSAA, AO geviertelt bzw. nur in Ruhe). Die Optik beurteilt Manuel an seinem PC.

### Optik („Studio“)
- Hintergrund als ruhiger Verlauf (Tokens `viewer-background-top/bottom`), bildbasiertes Licht aus einem
  Studio-HDRI (Poly Haven, CC0) mit PMREM, ein Schlüssellicht für Form.
- Umgebungsverdeckung (N8AO), weicher Kontaktschatten (AccumulativeShadows in Ruhe), Raster auf der Bodenebene
  mit Haupt-/Nebenlinien, das zum Horizont ausblendet und beim Blick von unten verschwindet.
- Kanten: Feature-Kanten aus der B-Rep als Fat Lines (konstante Pixelbreite, 1 px dpr-korrigiert), Silhouette
  1,5 px, verdeckte Kanten gestrichelt nur im Modus „Verdeckte Kanten“.
- Hover: dezente Aufhellung + 1-px-Kontur in `viewer-hover`; Auswahl: Füllung `selection-fill` + 2-px-Umriss
  `viewer-selection`, verdeckte Auswahl bleibt als Umriss sichtbar (Outline mit xRay).
- **Darstellungsarten** (Tasten 1–5 im Viewport, Segment in der Werkzeugleiste): Schattiert · Schattiert mit
  Kanten (Standard) · Verdeckte Kanten · Röntgen (sortiert, `depthWrite` aus, Kanten deckend) · Drahtmodell.
- Alle Farben aus Tokens, beide Themes; Zielbilder je Darstellungsart von Codex.

### Funktionen
**Erst sichtbar machen (B3):** Werkzeugleiste oben mittig, gruppiert *Ansicht* (Darstellungsart, Projektion,
Fit) · *Analyse* (Schnitt, Messen, Überhang, Wandstärke) · *Baugruppe* (Explosion, Montage, Druckplatte) ·
*Ausgabe* (Bildschirmfoto); jede mit Tooltip + Kürzel; Viewport-Kontextmenü; Auswahl-Leiste; ViewCube mit
Startansicht-Knopf und Projektionsumschalter; Kürzelübersicht `?` aus dem Register.

**Dann ergänzen (B4):**
| Funktion | Ausprägung |
|---|---|
| Ansichten merken | benannte Ansichten je Projekt (Kamera, Darstellungsart, Schnitt, ausgeblendete Körper), Strg+1…9 |
| Ortho/Perspektive | gibt es (Taste 5) – sichtbar im ViewCube, Einstellung merkt sich die Wahl |
| Isolieren/Ausblenden | reine Ansichtsaktion ohne neue Revision (heute SolidCraft-Änderung); I / H / Alt+H |
| Schnitt | bis 3 Ebenen, echte Kappe (Stencil), Schraffur und Schnittkontur (BVH), 3D-Griff, Flip |
| Messen | Messmodus mit Fang auf Ecke, Kantenmitte, Kreismittelpunkt, Fläche; Messlinie im Raum, mehrere Messungen, Kopieren |
| Anmerkungen | Notiz-Pins mit Hinweislinie und Verdeckungsprüfung |
| Druckbarkeit am Modell | dauerhafte Einfärbung Überhang (Winkel gegen Druckrichtung, 3 Stufen) und dünne Wände (Wandstärken-Karte), Legende, an/aus |
| Bildschirmfoto | PNG in Fensterauflösung oder 2×/4×, transparenter Hintergrund optional, in Zwischenablage oder Datei; Präsentationsansicht (Paneele aus, Drehteller) |
| Navigation | Voreinstellungen PartBuddy (heute) · Fusion · SolidWorks · Onshape · Blender · Slicer; Touchpad: Wischen schwenkt, Pinch zoomt, Umschalt+Wischen dreht; 3D-Maus über `@3dconnexion/3dconnexionjs` (Lizenz vorher prüfen), Rückfall WebHID |

**Grenze:** keine Schichtvorschau, keine Werkzeugwege, keine Stützstrukturen – nur Ansehen, Prüfen, Bedienen.

## 14. Richtungsentscheidungen (Manuel, 04.12.2026)

1. **Renderer:** WebGL bleibt, neuer Look über Nachbearbeitung; WebGPU-Probe bei jedem three-/Chromium-Sprung neu.
2. **Grundton:** warm `sand`; Akzent `#1f5fd1`.
3. **Schrift:** Inter 4.x wird mitgeliefert (OFL).
4. **Rechtsklick im Viewport:** kurzer Klick (< 4 px) öffnet das Kontextmenü, Rechts-Ziehen schwenkt.
5. **Leistung:** nur relativ am Server gegen die Ausgangsbasis (keine absoluten Budgets); Optik beurteilt Manuel.
