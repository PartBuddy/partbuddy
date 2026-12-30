# UI 2027 – Klickdummy

Stand 04.12.2026. Setzt [konzept.md](konzept.md) mit den Werten aus [tokens-2027.css](tokens-2027.css) und den
gewählten Zielbildern aus [zielbilder-bewertung.md](zielbilder-bewertung.md) um (Grundgerüst A, Popover/Marker/
Einstellungen aus B, Assistenten-Zeile, Tastenkappen-Fußzeile und Inline-Banner aus C).

## Starten

```
pnpm --filter @partbuddy/clickdummy dev
http://localhost:5173/v2027.html
```

Die Zustandsleiste oben (nur Klickdummy) schaltet Ansicht, Zustand, Hell/Dunkel, Kontrast, Sprache und Fenstergröße
(1024 × 640, 1280 × 800, 1920 × 1080). Dieselben Werte gehen über die URL, z. B.
`v2027.html?view=workspace&state=face&theme=dark&lang=en&bar=0`:

| Parameter | Werte |
|---|---|
| `view` | `start` · `workspace` · `settings` · `firstrun` |
| `state` | Start: `projects` `empty` `loading` `error` `search` · Arbeitsbereich: `done` `empty` `working` `question` `quota` `face` `body` `checkWarn` |
| `theme` / `contrast` / `neutral` | `light`·`dark` / `more` / `sand` (Standard)·`gray` |
| `open` / `dialog` / `toasts` | `check`·`palette` / `saveVersion`·`deleteForever`·`template` / `1` |
| `lang` / `frame` / `zoom` / `bar` | `de`·`en` / `1024x640`… / `0.5`–`2` / `0` blendet die Zustandsleiste aus |

Code: `prototypes/clickdummy/src/v2027/`, Texte `src/v2027/i18n/{de,en}.json`. Die 3D-Ansicht ist die des
[Viewport-Prototyps](prototyp-viewport.md) (`src/viewport2027/`, unverändert eingebunden) mit dem Wandhalter-Fixture.

Fotos und axe (WCAG 2.2 AA, Chromium headless, 1440 × 900, hell und dunkel):

```
PB_V2027_FOTOS=../../docs/ui-2027/.lokal/klickdummy-fotos pnpm --filter @partbuddy/clickdummy exec playwright test --project=v2027
```

Ohne `PB_V2027_FOTOS` laufen nur die Logikprüfungen (`offers()`, Rangfolge der Suche).

## Was er zeigt

**Ansichten:** Startseite (Projekte, leer, lädt, Ladefehler, Suche), Arbeitsbereich (leeres Projekt, Assistent
arbeitet, Rückfrage, Kontingent erreicht, fertig mit Kontextangeboten, Auswahl Fläche, Auswahl Körper, Druckprüfung
warnt mit Popover am Chip), Einstellungen (Dialog mit Suche, Abschnitte, Tastenkürzel aus dem Register), Erststart
(vier Schritte).

**Komponenten (React Aria 1.22.1):** Projektmenü mit Untermenüs, Kontextmenü (Baum und 3D-Ansicht, Symbolzeile,
Gruppen, Kürzel, Material-Untermenü, deaktivierte Einträge mit Grund), Dialog und AlertDialog, Toasts (Rückgängig,
Fortschritt mit Abbrechen, Fehler mit Aktionen; 7 s, Hover pausiert), Tooltip (Name + Tastenkappen, an gesperrten
Knöpfen mit Grund), Formular „Vorlage anpassen“ (TextField, NumberField mit Einheit, Select, Segment, Checkbox, Switch,
Slider – mit Hilfe und Fehler), Leer-/Lade-/Fehlerzustand, Befehlssuche Strg+K bzw. Strg+Umschalt+P.

**Logik:** Befehlsregister `commands.ts` (85 Befehle mit Kürzel, Synonymen de/en, Grund für Gesperrtes; Kürzel,
Menüs, Tooltips, Suche und Angebote lesen nur von dort), Rangfolge exakter Alias > Präfix > Wortanfang > unscharf (nur ab einem Wortanfang) >
Synonym, Häufigkeit/Zuletzt als Gleichstandsregel; Präfixe `>` `#` `?`. Kontextangebote aus der reinen Funktion
`offers(state, ort)` nach der Tabelle in konzept.md §6 mit den Obergrenzen je Ort.

**Layout:** Paneele einklappbar auf 48-px-Leisten, ziehbar mit Grenzen (Projekt 200–420, Assistent 320–640),
Doppelklick bzw. Eingabe auf der Kante = Standardbreite, Pfeiltasten am Griff; unter 1280 px bleibt nur das zuletzt
benutzte Paneel offen, unter 1024 px beide als Leiste. F6/Umschalt+F6 springt Projekt → 3D-Ansicht → Assistent →
Statusleiste. Strg+= / Strg+− / Strg+0 UI-Zoom (10-%-Schritte). Rechtsklick < 4 px öffnet das Kontextmenü,
Rechts-Ziehen bleibt Schwenken; Menütaste und Umschalt+F10 gehen auch.

**Regeln:** Inter Variable über `@fontsource-variable/inter` 5.3.0 (Inter 4.1, SIL OFL 1.1), keine Monospace-Schrift,
Zahlen in Tabellen, Feldern, Zeiten und Statusleiste mit `tabular-nums`; Icons nur Tabler; keine Hex-Werte im
Komponentencode; `prefers-reduced-motion` kürzt alles auf 120-ms-Überblendungen. Die Vorschaubilder der Kacheln sind
Ausschnitte aus den Codex-Zielbildern (`public/v2027/`).

Ausgewählte Fotos als WebP in [fotos/klickdummy/](fotos/klickdummy/): jede Ansicht hell und dunkel, je Komponente eins
(`menue`, `kontextmenue-baum`, `dialog`, `alertdialog`, `toast`, `tooltip`, `formular`, `befehlssuche`, `start-laedt`,
`arbeitsbereich-leer`, `einstellungen-suche`). Alle 50 Aufnahmen liegen in `.lokal/klickdummy-fotos/`.

## axe-Ergebnis

axe-core 4.14 mit den Tags WCAG 2.0/2.1/2.2 A und AA über alle 25 Aufnahmen in hell und dunkel: **0 Verstöße**
(Liste: `.lokal/klickdummy-fotos/axe.md`). Behoben auf dem Weg dorthin: Reiter ohne Paneel (Startseite jetzt
Umschaltgruppe), Symbolknöpfe ohne Namen (Raster/Liste), Tastenkappen mit `aria-label` an `span`, Name/Inhalt-Abweichung
in Menüzeilen, Kontrast der leisen Tastenkappen im Dunkeln. axe prüft nicht: Fokusreihenfolge, Bedienung per Tastatur
und den Inhalt der 3D-Ansicht.

## Bekannte Abweichungen zum Zielbild

- **Kein ViewCube.** Oben rechts stehen nur Startansicht und Zoom auf Auswahl; der Würfel braucht Codex-Grafiken
  (konzept §8), der Viewport-Prototyp hat keinen.
- **Auswahl-Leiste** schwebt fest unten mittig statt an der Auswahl; Nummern-Marker und Maße am Modell (58°, 0,9 mm,
  Druckprüfung A/B) fehlen – beides braucht Bildschirmpositionen aus der 3D-Ansicht.
- **Modell:** Wandhalter-Fixture (ein Körper) statt des Codex-Hakens; der Baum zeigt vier Mock-Körper. „Fläche“ wählt
  die größte Fläche (Rückwand), nicht den Hakenboden; „Körper“ legt einen leeren Platzhalter vor den Halter, damit der
  Prototyp ihn ganz auswählt. Die Kamera bekommt eine um 25 % größere Box, weil der Prototyp im Paneelrahmen zu eng
  einpasst.
- **Druckprüfungs-Popover:** Pfeil am Chip nur klein; das Popover deckt die Ansichtsleiste ab.
- **Gesperrte Menüeinträge** nennen den Grund als zweite Zeile im Eintrag, nicht als seitlichen Tooltip wie in
  kontextmenue B (React Aria zeigt an gesperrten Menüeinträgen keinen Tooltip).
- **Befehlssuche:** Tab füllt keine Parameter, „Zuletzt“ ist nicht einzeln löschbar; Einstellungen/Projekte/Körper
  erscheinen erst mit Suchtext.
- **Viele Befehle** melden nur „im Klickdummy nicht nachgebaut“ (Schnitt, Messen, Explosion …); echt sind Darstellungsart
  1–5, Projektion, Paneele, Zoom, Thema, Kontrast, Sprache, Dialoge, Toasts, Zustandswechsel.
- **Fensterknöpfe** ohne Wirkung; Kachel-Vorschaubilder sind im Dunkelmodus hell (Codex-Ausschnitte).
- **Zahlen:** `tabular-nums` nur in Feldern, Listen, Zeiten, Chips und Statusleiste, nicht global – Inter setzt mit
  `tnum` auch den Bindestrich breit („Akkuschrauber - Halter“).
- **Kein StrictMode** auf der Seite: dessen doppelte Effekte lassen die CameraControls des Prototyps auf einer
  verworfenen Instanz.
- **Fotos:** Unter SwiftShader stehen CSS-Animationen, solange die 3D-Ansicht rechnet; die Spec wartet auf das Ende der
  Schattensumme und schaltet Animationen für die Aufnahmen ab. Mit echter GPU tritt das nicht auf.
