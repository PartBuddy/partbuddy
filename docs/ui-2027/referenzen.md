# UI 2027 – Referenzen

Live recherchiert am 04.12.2026 (WebSearch, Scrapling). Fotos sind direkt auf Herstellerbilder verlinkt, nicht kopiert. Teil A: Oberfläche. Teil B: 3D-Viewport (Technik und Werkzeuge).

# Teil A: Oberfläche


Live recherchiert am 04.12.2026. Jede Quelle trägt ihr Lesedatum. Wo nur ein Suchauszug vorlag und die Seite selbst nicht gelesen wurde, steht „(Suchauszug)“. Wo nichts Belastbares zu finden war, steht „kein Beleg gefunden“. Bilder sind direkt auf Herstellerseiten verlinkt, nicht kopiert.

**Abgleich mit der Vorarbeit** (`docs/audits/vorbilder-2026-11-09.md`): Die Motion-Tokens (Fluent, M3, Carbon), die Tooltip-Verzögerungen (Radix 700/300 ms, Fluent v9 250/250 ms, VS Code 500 ms), Sonner, NN/g-Antwortzeiten und WCAG 2.5.8 bleiben gültig und werden hier nicht wiederholt, nur verwiesen. Neu oder korrigiert:
- **Toast-Dauer Fluent:** Der Code-Standard von Fluent UI v9 ist `timeout` 3000 ms (Vorarbeit). Die Gestaltungsrichtlinie von Fluent 2 nennt dagegen **7 Sekunden** für Toasts ohne Aktion (siehe 8). Beides stimmt, gilt aber für verschiedene Ebenen; maßgeblich ist die Richtlinie.
- **Cursor-Doku:** `cursor.com/docs/agent/overview.md` leitete am 04.12.2026 auf `docs.grok.com/build/agents-window/…` („Grok Build“) weiter. Die Cursor-Links der Vorarbeit sind deshalb nicht mehr stabil.
- **Onshape AI Advisor** läuft inzwischen als Panel in der App, nicht nur im Learning Center (siehe 7).
- **Plasticity-Doku:** Die Seiten zu Outliner und UI-Übersicht liefern am 04.12.2026 einen 404-Fehler. Für Plasticity gibt es deshalb nur Suchauszüge.

---

## 1. Befehlssuche / Command Palette

**VS Code** – [Benutzeroberfläche](https://code.visualstudio.com/docs/getstarted/userinterface) · 04.12.2026; Quelltext [`commandsQuickAccess.ts`](https://github.com/microsoft/vscode/blob/main/src/vs/platform/quickinput/browser/commandsQuickAccess.ts), [`workbench.contribution.ts`](https://github.com/microsoft/vscode/blob/main/src/vs/workbench/browser/workbench.contribution.ts) · 04.12.2026
- Ctrl+Shift+P öffnet die Befehle, Ctrl+P Dateien und Symbole. Mit `?` im Feld erscheinen alle Präfix-Modi. Die Palette zeigt die Tastenkürzel der Befehle und lässt sich frei verschieben.
- Bei der Sortierung kommen die zuletzt genutzten Befehle zuerst (MRU). `workbench.commandPalette.history` steht standardmäßig auf **50**, mit 0 ist der Verlauf aus. Jeder Eintrag im Verlauf hat einen Knopf „Remove from Recently Used“.
- Die Trennzeilen heißen „recently used“, „similar commands“ und „other commands“. Ähnliche Befehle findet VS Code per TF-IDF: Schwelle 0,5, höchstens 5 Treffer.
- **Mehrsprachigkeit:** Ist die Oberfläche nicht auf Englisch gestellt (`showAlias: !Language.isDefaultVariant()`), steht der englische Befehlsname als zweite Zeile unter dem Eintrag und ist ebenfalls durchsuchbar.

![VS Code Command Palette](https://code.visualstudio.com/assets/docs/editing/userinterface/commands.png)

**Raycast** – [Search Bar](https://manual.raycast.com/search-bar.md), [Aliases & Hotkeys](https://manual.raycast.com/command-aliases-and-hotkeys.md) · 04.12.2026
- Rangfolge der Treffer: 1. exakter Alias, 2. Alias-Präfix, 3. unscharfer Treffer im Titel, 4. Untertitel und Stichwörter, 5. Frecency (Häufigkeit gemischt mit Aktualität). „Reset Ranking“ löscht das Gelernte für einen Befehl.
- Aliasse werden streng per Präfix verglichen, nicht unscharf („always predictable“). Sie werden kleingeschrieben gespeichert und stehen als Badge neben dem Treffer. Alias plus Leerzeichen springt ins erste Argumentfeld; ein Befehl hat höchstens 3 Argumente, die direkt in der Suchleiste ausgefüllt werden.
- Synonyme: Apps werden auch unter Alternativnamen gefunden, etwa `iCal` → Kalender (nur Mac). Die Unschärfe ist in drei Stufen einstellbar (High/Medium/Low). Findet die Suche nichts, erscheinen „Fallback Commands“.
- Ctrl+K öffnet am gewählten Treffer das Action Panel mit Favorit, Kürzel und Alias.
- Foto: nur Link.

**Figma Actions** – [Use the actions menu](https://help.figma.com/hc/en-us/articles/23570416033943) · 04.12.2026
- Ctrl+K oder ein Knopf in der Werkzeugleiste öffnet das Menü. Ganz oben stehen die KI-Werkzeuge, darunter Suche: „align“ zeigt alle Ausrichten-Aktionen. Auch Umschalter liegen dort (Dunkelmodus, UI ein/aus, Lineale). Zur aktuellen Auswahl bietet das Menü „Find more like“ an.
- Fokusführung im Actions-Menü ist ein eigenes Barrierefreiheits-Thema ([Accessibility at Figma](https://help.figma.com/hc/articles/35063862380311) · 04.12.2026).

![Figma Actions](https://help.figma.com/hc/article_attachments/24344168905111)

**Weitere:** Linear: Ctrl+K für Aktionen und Seiten, `/` für die Suche auch nach IDs wie `LIN-123`, Folgen wie `G` dann `I`, `?` zeigt alle Kürzel ([Navigating Linear](https://linear.app/enablement/guides/navigating-linear) · 04.12.2026). Fusion: `S` öffnet die Werkzeugsuche, Treffer lassen sich per „Add to Shortcuts“ anheften ([Perform basic tasks](https://help.autodesk.com/cloudhelp/ENU/Fusion-GetStarted/files/GS-BASIC-OPERATIONS.htm) · 04.12.2026). Arc/Dia, Onshape-Suche: kein Beleg gefunden (nicht geprüft). Synonym-Wörterbücher bei Figma, Linear und Fusion: kein Beleg gefunden.

**PartBuddy übernimmt:**
- Rangfolge nach Raycast: exakter Alias > Präfix > Titel unscharf > Synonyme/Stichwörter > Frecency. Aliasse streng per Präfix, damit sie verlässlich ins Muskelgedächtnis gehen.
- Deutsch und Englisch beide durchsuchbar, der englische Name als zweite Zeile (VS-Code-Muster). Dazu eine Synonymliste je Befehl (Bohrung = Loch = hole).
- Abschnitte „Zuletzt genutzt“ (Verlauf von 50 Einträgen, einzeln löschbar) und „Passt zur Auswahl“ vor „Alle Befehle“. Kürzel stehen rechtsbündig in jeder Zeile.
- Ctrl+K als Einstieg (wie Figma, Linear und Raycast), Ctrl+Shift+P zusätzlich als Alias.

## 2. Kontextbezogene Angebote / nächste Schritte

**Shapr3D Adaptive UI** – [Adaptive user interface](https://support.shapr3d.com/hc/en-us/articles/7873882619548) · 04.12.2026
- Die Vorauswahl bestimmt die angebotenen Werkzeuge: eine Fläche → Offset Face, ein Profil → Extrude, ein Körper → Move/Rotate, Profil und Achse → Revolve, zwei Flächen verschiedener Körper → Align und Replace Face. Weitere passende Funktionen liegen hinter „More“.
- Viele Werkzeuge schließt ein Klick ins Leere ab, ohne „Done“. Die Angabe „twice or thrice“ schnelleres Arbeiten ist eine Herstellerbehauptung ohne Studie.

![Shapr3D Adaptive UI](https://support.shapr3d.com/hc/article_attachments/8611203336220)

**Fusion Marking Menu** – [Marking menu reference](https://help.autodesk.com/cloudhelp/ENU/Fusion-GetStarted/files/GUID-6514ABC1-CB75-4F0B-AB0E-316FAD36BA93.htm) · 04.12.2026
- Ein Rechtsklick öffnet ein Radialmenü mit 8 Befehlen, in Design: Repeat last, PressPull, Redo, Hole, Sketch, Move/Copy, Undo, Delete. Darunter liegt ein klassisches Kontextmenü (Navigation, Isolate, Arbeitsbereiche, gespeicherte Kürzel).
- Die Belegung wechselt mit Arbeitsbereich, Reiter und aktivem Befehl: auf dem Surface-Reiter wird Hole zu Patch, in Sheet Metal erscheint Flange. Die zweite Ebene (Sketch) öffnet sich über den unteren Sektor.
- Gesten ohne sichtbares Menü: Rechtsklick halten und ziehen, zum Beispiel „gerade nach unten“ = Line, „schnell nach rechts“ = OK im aktiven Befehl.

**Autodesk Assistant und NN/g** – [Autodesk Assistant Enters a New Era](https://www.autodesk.com/products/fusion-360/blog/autodesk-assistant-enters-a-new-era/) (17.03.2026) · 04.12.2026; [NN/g AI-Chatbots](https://www.nngroup.com/articles/ai-chatbots-design-guidelines/) (24.04.2026) · 04.12.2026
- Der Assistent ist laut Autodesk „context aware“: Vom Home-Tab aus geöffnet hilft er beim Projekt-Setup, aus einem Entwurf heraus beim Modellieren. Beim Öffnen zeigt er Beispiel-Prompts.
- NN/g: Vorgeschlagene Prompts gehören als klickbare Knöpfe angeboten, nicht als Text. Die Begrüßung passt sich an die aktuelle Seite an. Folgefragen erscheinen als Chips, die sich mit dem Gespräch ändern.

**PartBuddy übernimmt:**
- Höchstens 3 Vorschläge über dem Chat-Eingabefeld (der Ansatz aus #639/#640 bleibt), abgeleitet aus Auswahl und Projektzustand nach der Tabelle von Shapr3D: Fläche → Fase/Verrundung, Körper → Druckprüfung.
- „Mehr…“ öffnet die Befehlssuche bereits auf die Auswahl gefiltert, statt einer zweiten Liste.
- Der Rechtsklick im Viewport bekommt oben eine Leiste mit den wechselnden Hauptbefehlen, darunter das normale Kontextmenü (Fusion-Aufbau). Ein Radialmenü erst, wenn Nutzer nach Gesten fragen.
- Die Begrüßung im Chat passt zur Ansicht: anders auf der Startseite als im offenen Projekt.

## 3. Kontextmenüs

**Fluent 2** – [Menu](https://fluent2.microsoft.design/components/web/react/core/menu/usage), [Tooltip](https://fluent2.microsoft.design/components/web/react/core/tooltip/usage) · 04.12.2026
- Reihenfolge: die häufigsten Aktionen zuerst, die gefährlichsten zuletzt. Gruppen werden durch Trennlinien abgesetzt. Ein Menü ist höchstens 300 px breit, lange Beschriftungen brechen um; deshalb kurze Beschriftungen. Untermenüs nur sparsam verschachteln.
- **Deaktiviert mit Begründung:** „For disabled components, tooltips should provide the circumstances that can enable the control.“

**Windows / WinUI** – [Menus and context menus](https://learn.microsoft.com/en-us/windows/apps/design/controls/menus-and-context-menus) · 04.12.2026
- Ein Kontextmenü hängt an einem Element und zeigt sekundäre Befehle. Standardbefehle (Ausschneiden, Kopieren, Einfügen, Löschen) stehen als waagrechte Symbolzeile oben (CommandBarFlyout), der Rest als Liste darunter. Häufig genutzte Befehle sollen zusätzlich direkt sichtbar sein.

![WinUI-Kontextmenü](https://learn.microsoft.com/en-us/windows/apps/develop/ui/controls/images/contextmenu_rs2_icons.png)

**Blender** – [Menus](https://docs.blender.org/manual/en/latest/interface/controls/buttons/menus.html) · 04.12.2026
- Das Kontextmenü öffnet sich mit der rechten Maustaste oder der Menütaste; sein Inhalt hängt von der Mausposition ab. Jeder Eintrag zeigt sein Kürzel. Mit Leertaste lässt sich in jedem Popup-Menü suchen. Unterstrichene Buchstaben lösen Einträge direkt aus.
- Kuchenmenüs: Taste halten, Maus anziehen, loslassen. Ziffern und Akzeleratoren funktionieren auch; Unter-Kuchen erkennt man an einem Plus.

![Blender-Kuchenmenü](https://docs.blender.org/manual/en/latest/_images/interface_controls_buttons_menus_pie-menu.png)

**Weitere:** Onshape: Kontextmenüs gibt es überall, auch auf Tabs; eine Skizze in der Feature-Liste bietet Rename, Edit, Copy sketch, Show dimensions; leere Grafikfläche: Show all, Zoom to fit, Isometric ([Context Menus](https://cad.onshape.com/help/Content/Home/context_menus.htm) · 04.12.2026). Radix ContextMenu: volle Tastatur-Bedienung, Typeahead, langes Drücken auf Touch, `data-disabled` ([Context Menu](https://www.radix-ui.com/primitives/docs/components/context-menu) · 04.12.2026). Figma-Kontextmenü, macOS-HIG-Menüs: nicht neu geprüft.

**PartBuddy übernimmt:**
- Feste Gruppen mit Trennlinien: Bearbeiten → Ansicht (Isolieren, Zoom auf Auswahl) → Struktur (Umbenennen, Gruppieren) → Gefährliches (Löschen) zuletzt. Breite höchstens 300 px.
- Kürzel rechts in jeder Zeile. Gleiche Einträge im Baum und im Viewport. Öffnen auch mit Menütaste und Shift+F10, Typeahead im Menü.
- Deaktivierte Einträge bleiben sichtbar und nennen im Tooltip die Bedingung, etwa „Erst eine Fläche wählen“.
- Kopieren/Duplizieren/Löschen als Symbolzeile oben (WinUI-Muster).

## 4. Paneele, Fenstergrößen, Skalierung

**VS Code** – [Custom Layout](https://code.visualstudio.com/docs/configure/custom-layout) · 04.12.2026
- Es gibt eine primäre und eine sekundäre Seitenleiste; die sekundäre enthält standardmäßig den Chat. Ansichten lassen sich per Drag & Drop zwischen beiden verschieben. Das Layout bleibt über Neustarts erhalten, „Reset View Locations“ setzt es zurück.
- Ctrl+B blendet die Seitenleiste ein und aus. Das Panel lässt sich maximieren. Eine Dichte „Compact“ entfernt Abstände zwischen und in den Paneelen. Für die Activity Bar gibt es eine Kompaktgröße.
- Zoom in 20-%-Schritten, der Wert bleibt gespeichert ([Accessibility](https://code.visualstudio.com/docs/configure/accessibility/accessibility) · 04.12.2026).

![VS Code Seitenleisten](https://code.visualstudio.com/assets/docs/configure/custom-layout/secondary-side-bar.png)

**Bambu Studio 2.2** – [Release v02.02.00.60](https://newreleases.io/project/github/bambulab/BambuStudio/release/v02.02.00.60) · 04.12.2026
- Die Seitenleiste lässt sich an der Kante in der Breite ziehen. Ctrl+W setzt das Layout zurück.
- Auf kleinen Bildschirmen oder in kleinen Fenstern klappt die Gizmo-Werkzeugleiste automatisch ein; abschaltbar in den Einstellungen. Die Startseite wurde neu gegliedert.
- Shift+Tab klappt die Seitenleiste ein (Tooltip laut Forum, Suchauszug).
- Foto: nur Link.

**Windows-Skalierung und Blender** – [Screen sizes and breakpoints](https://learn.microsoft.com/en-us/windows/apps/design/layout/screen-sizes-and-breakpoints-for-responsive-design) · 04.12.2026; [Blender Preferences › Interface](https://docs.blender.org/manual/en/latest/editors/preferences/interface.html) · 04.12.2026
- Windows skaliert in Stufen von 100 bis 400 % (100/125/150/175/200/225/250/300/350/400). Maße in Vielfachen von 4 epx bleiben dabei ganzzahlig. Ab 1008 epx Breite gilt ein Fenster als „Large“.
- Nachgerechnet, wie viel Platz real bleibt: 1280×800 bei 125 % = **1024×640**; 1920×1080 bei 150 % = **1280×720**; 4K bei 150 % = 2560×1440, bei 200 % = 1920×1080.
- Blender trennt die „Resolution Scale“ (relativ zur erkannten DPI) von der Linienstärke (Thin/Default/Thick).
- Figma: Die UI-Skalierung hat eigene Kürzel, auf dem Mac ⌥⇧⌘ = / − / 0 (Windows-Belegung nicht gelesen). Die linke Leiste soll laut Forum (2024, inoffiziell) 225–500 px breit sein. Onshape: nicht geprüft.

**PartBuddy übernimmt:**
- Kleinster Zielraum **1024×640 CSS-px**: Dort klappt der Chat zu einer Symbolleiste ein, und die Gizmo-Leiste klappt automatisch zusammen (Bambu-Muster). Der Normalfall ist 1280×720.
- Paneele mit Ziehkante, Mindestbreite und Doppelklick auf Standardbreite. Das Layout wird gespeichert; „Layout zurücksetzen“ gibt es als Befehl.
- Eine eigene UI-Skalierung (Ctrl+= / Ctrl+− in 10- oder 20-%-Schritten, gespeichert), getrennt von der Viewport-Zoomstufe.
- Raster aus Vielfachen von 4 px, damit bei 125 % und 150 % nichts verschwimmt.

## 5. Bildsprache 2026/27

**Farbe und Ebenen.**
- **Fluent 2** – [Shapes](https://fluent2.microsoft.design/shapes), [Elevation](https://fluent2.microsoft.design/elevation), [Color](https://fluent2.microsoft.design/color) · 04.12.2026
  - Ecken-Tokens: None 0 (Navigation, Tab-Leisten), Small 2 px (Badges, alles unter 32 px), Medium 4 px (Buttons, Dropdowns, der Standard), Large 8 px, X-Large 12 px (Popover, Sheets). Am Bildschirmrand gibt es keine Rundung.
  - Schatten: Blur = n, Y = 0,5·n. Deckkraft hell 14 %, dunkel 28 % für den Schlüsselschatten und 14 % für den Umgebungsschatten. Zuordnung: shadow8 für Command-Dropdowns und Tooltips, shadow16 für Callouts und Hover-Karten, shadow28 für Seitennavigation, shadow64 für Dialoge.
  - Unter Windows ersetzen Konturen den Schlüsselschatten.
  - Farbe: Komponenten werden beim Interagieren dunkler (Ruhe → Hover → ausgewählt). Signalfarben nie als Dekoration.

  ![Fluent 2 Eckenradien](https://fluent2.microsoft.design/_image?href=https%3A%2F%2Ffluent2websitecdn.azureedge.net%2Fcdn%2Fdesignlanguage-shapes-cornerradius-01.Bhn65Gvq.webp&w=1536&h=440&f=png)
- **Radix Colors** – [Understanding the scale](https://www.radix-ui.com/colors/docs/palette-composition/understanding-the-scale) · 04.12.2026
  - Jede Skala hat 12 Stufen: 1–2 Hintergrund, 3/4/5 Element in Ruhe/Hover/aktiv, 6–8 Rahmen (7 auch für Fokusringe), 9–10 volle Flächen, 11–12 Text.
  - Stufe 11 und 12 garantieren auf Stufe 2 eine Kontrast-Wirkung von **APCA Lc 60 bzw. Lc 90**. Foto: nur Link.
- **Linear-Refresh** – [A calmer interface](https://linear.app/now/behind-the-latest-design-refresh) (12.03.2026), [Changelog](https://linear.app/changelog/2026-03-12-ui-refresh) · 04.12.2026
  - Die Navigation ist „a few notches dimmer“, damit der Arbeitsbereich vorne liegt. Tabs sind kompakter und gerundet, Icons seltener und kleiner, farbige Team-Icon-Hintergründe entfallen.
  - Weniger Trennlinien, weichere Kontraste („Structure should be felt not seen“).
  - Das Grau wurde wärmer und weniger gesättigt. Themes entstehen aus Basisfarbe, Akzent und Kontrast, und jedes Token lässt sich in Farbton, Chroma und Helligkeit einstellen.

  ![Linear UI-Refresh](https://webassets.linear.app/images/ornj730p/production/696c7f2b0921b5e3163710ea1b310dfb8e4e377c-3600x2080.png)
- **Apple Liquid Glass** – [Adopting Liquid Glass](https://developer.apple.com/documentation/technologyoverviews/adopting-liquid-glass) · 04.12.2026
  - Glas gehört nur auf die Navigationsebene über dem Inhalt. Eigene Hintergründe in Leisten zurücknehmen. Werkzeugleisten-Knöpfe nach Funktion gruppieren und Text und Icon nicht mischen; jedes Icon braucht ein Accessibility-Label.
  - Eckradien sind konzentrisch zum Container. Die Einstellungen „Transparenz reduzieren“ und „Bewegung reduzieren“ müssen funktionieren.
  - Änderungen zur WWDC 2026: kein Primärbeleg gefunden. Foto: nur Link.
- **Linear zu Liquid Glass** – [A Linear spin on Liquid Glass](https://linear.app/now/linear-liquid-glass) (21.10.2025) · 04.12.2026
  - Linear übernimmt Glas nach einer „ProKit“-Haltung für Profi-Werkzeuge: Unschärfe, Licht und Tiefe ja, aber **keine Lichtbrechung**, weil sie dichte Oberflächen schwerer lesbar macht.
  - Mit „Kontrast erhöhen“ bekommen die Glasflächen feste Konturen.

**Typografie (alle drei: SIL OFL 1.1, Lizenz über die GitHub-API geprüft am 04.12.2026)**
- **Inter 4.1** (16.11.2024, aktuell) – [rsms.me/inter](https://rsms.me/inter/) · 04.12.2026
  - `tnum` sind echte Tabellenziffern mit gleicher Breite in allen Strichstärken. Dazu `zero`, `ss01` (offene Ziffern), `ss02` (unterscheidbare Zeichen), `cv11` (einstöckiges a).
  - Optische Größen „text“ und „display“, Strichstärken 100–900.
- **Geist 1.9.2** (06.11.2026) – [github.com/vercel/geist-font](https://github.com/vercel/geist-font) · 04.12.2026
  - Familien Sans, Mono, Pixel und Serif.
  - `tnum` nennt nur eine Drittquelle (Suchauszug). Laut derselben Quelle fehlen der Google-Fonts-Fassung die OpenType-Features.
- **IBM Plex Sans 3.6** (npm `@ibm/plex-sans@1.3.6`, 18.11.2026; variabel `@ibm/plex-sans-variable@0.3.1`) – [github.com/IBM/plex](https://github.com/IBM/plex) · 04.12.2026. `tnum`: kein Beleg gefunden (nicht geprüft).

**Bewegung.**
- **Material 3 Expressive** – Federwerte aus dem androidx-Quelltext: [StandardMotionTokens.kt](https://github.com/androidx/androidx/blob/androidx-main/compose/material3/material3/src/commonMain/kotlin/androidx/compose/material3/tokens/StandardMotionTokens.kt), [ExpressiveMotionTokens.kt](https://github.com/androidx/androidx/blob/androidx-main/compose/material3/material3/src/commonMain/kotlin/androidx/compose/material3/tokens/ExpressiveMotionTokens.kt) · 04.12.2026

  | Schema | Räumlich schnell / Standard / langsam (Steifigkeit, Dämpfung) | Effekte (Farbe/Deckkraft) |
  |---|---|---|
  | Standard | 1400/0,9 · 700/0,9 · 300/0,9 | 3800 · 1600 · 800, Dämpfung 1,0 |
  | Expressive | 800/0,6 · 380/0,8 · 200/0,8 | wie Standard |

  „Standard“ ist laut Compose-Referenz für zweckmäßige, wiederkehrende Elemente gedacht, „Expressive“ für Hero-Momente (Suchauszug). Für die Dauer-Tokens von Fluent, M3 und Carbon siehe die Vorarbeit.

**PartBuddy übernimmt:**
- Ecken 4 px (Steuerelemente), 8 px (Karten, Paneele), 12 px (Popover, Dialoge), 2 px unter 32 px Höhe. Im Dunkelmodus trennen Konturen statt Schatten; Schatten nur für schwebende Ebenen (Tooltip ≈ shadow8, Dialog ≈ shadow64).
- Farbsystem mit 12 Stufen nach Radix, für ein warmes Neutralgrau und einen Akzent. Hell und dunkel mit gleichen Stufenrollen, Text nur auf Stufe 11/12.
- Die Navigation (Baum, Kopfzeile) eine Stufe gedämpfter als Viewport und Chat. Wenige, kleine Icons, kaum Trennlinien (Linear). Kein Glas mit Lichtbrechung; höchstens eine leichte Unschärfe hinter schwebenden Leisten, abschaltbar.
- Inter 4.1 mit `font-variant-numeric: tabular-nums` für alle Maße und Zahlen. Das passt zur Vorgabe „keine technischen Schriften“. Bewegung räumlich mit 700/0,9 (ohne Überschwingen), Effekte mit 1600/1,0.

## 6. Startseite / Projektübersicht

- **Figma File Browser** – [Guide to the file browser](https://help.figma.com/hc/en-us/articles/14381406380183) · 04.12.2026
  - „Recents“ zeigt kürzlich angesehene und mit einem geteilte Dateien; jeder Eintrag hat „Show in folder“. Die Suche reicht über Dateien, Ordner und Personen, mit Reitern und Filtern.
  - Die Listenansicht kam 2025 nach Protest zurück (Vorarbeit).

  ![Figma File Browser](https://help.figma.com/hc/article_attachments/35178509977751)
- **Onshape Documents** (Vorarbeit 09.11.2026, nicht neu geprüft): Filter links, Suche, Raster mit Vorschaubildern als Standard, Liste umschaltbar. Filter und Ansicht bleiben gespeichert. Foto: nur Link.
- **Bambu Studio 2.2**: Seitenleisten-Kategorien und Layout der Startseite wurden neu gegliedert ([Release](https://newreleases.io/project/github/bambulab/BambuStudio/release/v02.02.00.60) · 04.12.2026). Seit 1.10 steht ein Druckverlauf unten auf der Startseite (Suchauszug). Foto: nur Link.
- **Linear** hat keine Startseite im engeren Sinn: Die Seitenleiste bietet Inbox, My Issues, Workspace, Teams und Favorites zum Anheften ([Navigating Linear](https://linear.app/enablement/guides/navigating-linear) · 04.12.2026). **Fusion**: Der Assistent-Knopf sitzt auch auf dem Home-Tab, oben rechts.
- **Shapr3D** (Vorarbeit): Sortierung nach Datum oder Name, keine Projektsuche; Nutzer fordern sie.

**PartBuddy übernimmt:**
- Oben ein Eingabefeld „Was willst du bauen?“, das direkt den Assistenten startet (Fusion: Assistent auf dem Home-Tab). Darunter „Zuletzt geöffnet“ als Raster mit Vorschau.
- Umschalter Raster/Liste, Sortierung und Filter werden gespeichert (Onshape). Eine Projektsuche von Anfang an; ihr Fehlen ist bei Shapr3D eine dokumentierte Beschwerde.
- Anheften (Favoriten) und „Im Ordner zeigen“ je Projekt.

## 7. Chat-/KI-Assistent im Werkzeug

**Grok Build (bisherige Cursor-Doku)** – [Agent overview](https://docs.grok.com/build/agents-window/agent/overview.md) · 04.12.2026
- Das Seitenpaneel öffnet sich mit Ctrl+I. Die Zahl der Werkzeugaufrufe ist nicht begrenzt. Rückfragen stellt der Agent während der Arbeit; bis die Antwort kommt, arbeitet er weiter.
- **Checkpoints**: Vor größeren Änderungen legt der Agent automatisch einen an. Ein Klick in der Chat-Zeitleiste zeigt den Stand, „Restore“ setzt nur die Dateien zurück; die Nachrichten bleiben.
- **Warteschlange**: Enter reiht eine Nachricht ein, Ctrl+Enter schickt sie sofort und lenkt beim nächsten Werkzeugaufruf um. Die Warteschlange lässt sich per Ziehen umsortieren.
- Foto: nur Link.

**Autodesk Assistant (Fusion)** – [Blog 17.03.2026](https://www.autodesk.com/products/fusion-360/blog/autodesk-assistant-enters-a-new-era/) · 04.12.2026
- Der Assistent sitzt fest angedockt am rechten Fensterrand, damit „view cube, timeline, and toolbar remain unobstructed“.
- Er setzt Text in Befehle um und erhält dabei die parametrische Historie.
- Änderungen an Projekten und Rechten bestätigt der Nutzer, bevor sie angewendet werden.
- Allgemein verfügbar seit der AU 2026; schreibt und führt Fusion-API-Skripte aus (Suchauszug).
- Foto: nur Link (die Bild-URL lieferte am 04.12. einen 403-Fehler).

**Onshape AI Advisor** – [Hilfe](https://cad.onshape.com/help/Content/Home/ai_advisor.htm) · 04.12.2026
- Panel links, Prompt-Feld darunter, Antwort oben im Panel. Jeder Absatz endet mit Quellen-Links; bei mehreren Quellen blättert man mit < und >, zusätzlich gibt es eine Liste „References“.
- Der Advisor antwortet auch oben auf der Hilfe-Suchseite. Er kennt nur Onshape-Wissen; das Wissen wird alle drei Wochen mit jedem Release aktualisiert ([Blog](https://www.onshape.com/en/blog/ai-advisor-artificial-intelligence-cad-engineering-software) · 04.12.2026).

![Onshape AI Advisor](https://cad.onshape.com/help/Content/Resources/Images/concepts/ai-advisor-01.png)

**Weitere:**
- NN/g (24.04.2026): Beim Streamen nicht ans Ende scrollen; die Ansicht bleibt am Anfang der neuen Antwort. Details klappen in der Antwort auf, statt eine neue Nachricht zu erzeugen. Das Chatfenster ist in der Größe veränderbar.
- Figma: Die KI-Werkzeuge stehen oben im Actions-Menü (siehe 1).
- Shapr3D: kein Modellier-Assistent, nur Generative Render und ein Hilfe-Chatbot (Suchauszug von [shapr3d.com/ai-approach](https://www.shapr3d.com/de-de/ai-approach)).

**PartBuddy übernimmt:**
- Ein Checkpoint je Assistentenschritt: „Bis hier zurück“ setzt das Modell zurück, der Chat bleibt stehen.
- Warteschlange mit Enter = anstellen und Ctrl+Enter = sofort umlenken, solange der Assistent arbeitet.
- Scroll-Anker am Anfang der neuen Antwort. Werkzeugaufrufe als eingeklappte Zeilen mit Status; Details klappen an Ort und Stelle auf.
- Panel rechts, so dass ViewCube und Baum frei bleiben. Rückfragen als klickbare Auswahl, nicht als Fließtext. Belege (Regel, Druckprüfung) als Fußnoten-Links wie bei Onshape.

## 8. Dialoge, Toasts, Tooltips, Formulare

**Fluent 2** – [Dialog](https://fluent2.microsoft.design/components/web/react/core/dialog/usage), [Toast](https://fluent2.microsoft.design/components/web/react/core/toast/usage), [Tooltip](https://fluent2.microsoft.design/components/web/react/core/tooltip/usage) · 04.12.2026
- **Dialog**: Es gibt drei Typen, modal, nicht-modal und Alert.
  - Ein modaler Dialog schließt per Klick daneben, mit Esc oder über einen Knopf in der Fußzeile. Ein Alert schließt nur über die Knöpfe und ist nur bei möglichem Datenverlust erlaubt.
  - Kopf- und Fußzeile bleiben stehen, der Inhalt scrollt. Formulare in Dialogen kurz halten.
  - Der Fokus geht beim Öffnen aufs erste interaktive Element und beim Schließen zurück zum Auslöser. Modale Dialoge und Alerts halten den Fokus fest.
- **Toast**: Ohne Aktion läuft er nach **7 s** ab, Hover pausiert den Ablauf. Toasts ohne Aktion bekommen keinen Tastaturfokus. Fortschritts-Toasts verschwinden, wenn die Arbeit fertig ist. Nie Spinner und Balken zugleich. Immer an derselben Stelle, meist oben oder unten rechts.
- **Tooltip**: 4 px Abstand zum Ziel, angebunden per `aria-describedby`, kein Ersatz für System-Rückmeldung (siehe auch 3: Begründung bei deaktivierten Elementen).

**W3C APG Tooltip** – [Tooltip Pattern](https://www.w3.org/WAI/ARIA/apg/patterns/tooltip/) · 04.12.2026
- Der Tooltip erscheint bei Fokus oder Hover „after a small delay“ und verschwindet mit Esc; er bekommt nie selbst den Fokus. Inhalt mit Fokuszielen gehört in einen nicht-modalen Dialog.
- Das Muster ist noch „work in progress“. Foto: nur Link.

**Radix Toast** – [Toast](https://www.radix-ui.com/primitives/docs/components/toast) · 04.12.2026
- Ein Tastenkürzel springt in den Toast-Bereich. Wischen schließt.
- Typ `foreground` für Folgen einer Nutzeraktion (sofort angesagt), `background` für Hintergrundaufgaben.
- Standarddauer: im gelesenen Text nicht enthalten. Für die Sonner-Werte siehe die Vorarbeit.

**Formulare:** Über Fluents „kurz halten“ hinaus kein neuer Beleg gefunden.

**PartBuddy übernimmt:**
- Toasts unten rechts, 7 s, Hover pausiert. Mit Aktion (etwa „Rückgängig“) bleiben sie bis zum Klick oder 10 s und sind per Kürzel erreichbar. Druck- und Exportfortschritt laufen als Fortschritts-Toast, der sich selbst schließt.
- Tooltips mit Kürzel und, wenn deaktiviert, mit der Bedingung. Verzögerung 500 ms, danach 300 ms Folge-Fenster (VS Code / Radix, siehe Vorarbeit).
- Alert-Dialoge nur bei Datenverlust (Projekt löschen, ungespeicherte Änderungen), alles andere als Toast oder Inline-Hinweis. Fokus zurück zum Auslöser.

## 9. Analysen zu Desktop-UI-Trends 2026/27

1. **Linear, „A calmer interface for a product in motion“** (12.03.2026, Herstellertext, [Link](https://linear.app/now/behind-the-latest-design-refresh) · 04.12.2026): Dichte Werkzeuge werden ruhiger, nicht leerer. Die Navigation tritt zurück, es gibt weniger Linien und Icons und ein wärmeres Grau.
2. **Linear, „A Linear spin on Liquid Glass“** (21.10.2025, [Link](https://linear.app/now/linear-liquid-glass) · 04.12.2026): Für Profi-Werkzeuge gilt die ProKit-Haltung statt Aqua, also Tiefe ohne Lichtbrechung.
3. **NN/g, „AI Chatbots: Design Guidelines“** (24.04.2026, [Link](https://www.nngroup.com/articles/ai-chatbots-design-guidelines/) · 04.12.2026): Grundlage ist eine Nutzerstudie, nicht Meinung. Ein Einstiegspunkt, Fähigkeiten zeigen, kontextbezogene Vorschläge, kein Autoscroll, veränderbare Größe.
4. **daisyUI, „18 UI design trends for 2026“** ([Link](https://trends.daisyui.com/ui-design-trends-2026/) · 04.12.2026) und **UX Collective / Joe Smiley** (26.01.2026, [Link](https://uxdesign.cc/the-most-popular-experience-design-trends-of-2026-3ca85c8a3e3d) · 04.12.2026): Meinungsbeiträge, weniger belastbar.
   - daisyUI: „Data-Dense Utilitarian UI“ kehrt zurück; Glas wird „calmer and more selective, with opaque reading zones“.
   - Smiley: Bei Glas WCAG-Kontrast halten, eine Transparenz-Einstellung anbieten, vor echten Hintergründen hell und dunkel testen.

Gemeinsamer Nenner: ruhige, dichte Profi-Oberflächen; Tiefe nur, wo sie Ebenen erklärt; KI kontextbezogen und mit sichtbaren Vorschlägen statt eines leeren Eingabefelds.

## 10. Barrierefreiheit in dichten Profi-Werkzeugen

- **WCAG-Stand**: WCAG 2.2 bleibt der gültige Standard. WCAG 3.0 ist ein Working Draft vom 10.09.2026 ([w3.org/TR/wcag-3.0](https://www.w3.org/TR/wcag-3.0/) · 04.12.2026) und kein Standard.
- **2.4.11 Focus Not Obscured (AA)** – [Understanding](https://www.w3.org/WAI/WCAG22/Understanding/focus-not-obscured-minimum.html) · 04.12.2026
  - Ein fokussiertes Element darf von eigenen Ebenen nicht vollständig verdeckt werden. Ausdrücklich genannt sind nicht-modale Chat-Popover sowie Kopf- und Fußleisten, die stehen bleiben.
  - Als Abhilfe nennt das W3C `scroll-padding`.
- **1.4.11 Non-text Contrast (AA)** – [Understanding](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html) · 04.12.2026: 3:1 für Bedienelemente, Zustände und Grafiken. Der Wert ist eine harte Schwelle, ohne Rundung; 2,999:1 reicht nicht. Die Zielgröße von 24 px aus SC 2.5.8 und `forced-colors` stehen in der Vorarbeit.
- **VS Code** ([Accessibility](https://code.visualstudio.com/docs/configure/accessibility/accessibility) · 04.12.2026): Zoom in 20-%-Schritten, gespeichert. High-Contrast-Theme auf allen Plattformen, Accessible View, Accessibility Signals (Töne/Ansagen), Tab-Trapping umschaltbar.

  ![VS Code Zoom](https://code.visualstudio.com/assets/docs/configure/accessibility/accessibility/zoomed-in.png)
- **Figma** ([Accessibility at Figma](https://help.figma.com/hc/articles/35063862380311) · 04.12.2026): Der verstärkte Kontrast ist umschaltbar, die UI-Größe (Leisten, Paneele, Menüs) hat eigene Kürzel. F6 springt zwischen den Bereichen bis zur Werkzeugleiste, danach wählen Pfeiltasten. Auf der Zeichenfläche wählt man per Tastatur aus.
- **Kontrast im Dunkelmodus**: Radix garantiert APCA Lc 60/90 für die Textstufen (siehe 5). Apple-Glas zeichnet bei „Kontrast erhöhen“ feste Konturen, Linear übernimmt das. Fluent verschiebt Signalfarben im Dunkelmodus in Sättigung und Helligkeit.

**PartBuddy übernimmt:**
- F6 springt reihum durch die Bereiche Baum → Viewport → Chat → Statusleiste (Figma-Muster). In jedem Bereich gibt es einen sichtbaren Fokusring auf Stufe 7, mit mindestens 3:1.
- Ein nicht-modaler Chat und schwebende Leisten dürfen den Fokus nie verdecken; Listen bekommen `scroll-padding`.
- Ein Schalter „Kontrast erhöhen“ macht aus Schatten und Glas Konturen. Dazu UI-Zoom (siehe 4) und `prefers-reduced-motion`, das Federn auf Überblenden reduziert.
- Ziele mindestens 24×24 px, im Baum Zeilenhöhe ≥ 24 px. Text nur auf den Stufen 11/12 und gegen 4,5:1 geprüft (WCAG 1.4.3, nicht neu gelesen).

# Teil B: 3D-Viewport


Am 04.12.2026 live recherchiert, alle Links tragen dieses Lesedatum. Versionen stammen aus der npm-Registry, aus GitHub-Releases bzw. der GitHub-API und aus den Release Notes der Hersteller. Wo nur ein Suchauszug vorlag, steht „(Suchauszug)“. Wo sich nichts Belastbares fand, steht „kein Beleg gefunden“. Bilder sind direkt beim Hersteller verlinkt, nicht kopiert.

Ergänzt `viewport-funktionen.md` (Stand der App) und `tools/webgpu-probe/README.md`. Die Messung dort vom 16.11.2026 lautet: **WebGPU ist auf beiden Karten langsamer als WebGL**, nämlich Quadro RTX 4000 mit 4,0 statt 1,3 ms und UHD 770 mit 13,3 statt 9,8 ms, jeweils bei 1,056 Mio. Dreiecken. Deshalb wurde WebGPU nicht übernommen (Entscheidung des Product Owners). Alles unten geht von dieser Entscheidung aus.

---

## Versionen, live geprüft am 04.12.2026

| Paket / Werkzeug | PartBuddy | Aktuell stabil | Vorab | Quelle |
|---|---|---|---|---|
| three | 0.187.0 | **0.187.0** (r187, 30.10.2026) | r188 in Arbeit, Migrationsleitfaden 187→188 hat schon Einträge | [npm](https://registry.npmjs.org/three/latest), [Release r187](https://github.com/mrdoob/three.js/releases/tag/r187), [Migration Guide](https://github.com/mrdoob/three.js/wiki/Migration-Guide) |
| @types/three | – | 0.187.0 | – | npm dist-tags |
| @react-three/fiber | 9.8.2 | **9.8.2** | 10.0.0-alpha.6 (17.10.2026), canary | [npm](https://registry.npmjs.org/-/package/@react-three/fiber/dist-tags), [v10 alpha.6](https://github.com/pmndrs/react-three-fiber/releases/tag/v10.0.0-alpha.6) |
| @react-three/drei | 10.7.9 | **10.7.9** (25.09.2026) | 11.0.0-alpha.8 (03.12.2026) | [Releases](https://github.com/pmndrs/drei/releases) |
| three-mesh-bvh | 0.9.18 | **0.10.0** (24.11.2026) | – | [npm](https://registry.npmjs.org/three-mesh-bvh/latest), [v0.10.0](https://github.com/gkjohnson/three-mesh-bvh/releases/tag/v0.10.0) |
| electron | 45.3.2 | **45.6.1** (03.12.2026, Chromium 156.0.8078.129) | 46.0.0-alpha.16 | [npm](https://registry.npmjs.org/-/package/electron/dist-tags), [v45.6.1](https://github.com/electron/electron/releases/tag/v45.6.1) |
| postprocessing | – | **6.39.6**, Peer `three >=0.168 <0.188` | 7.0.0-beta.16 | [npm](https://registry.npmjs.org/postprocessing/latest) |
| @react-three/postprocessing | – | **3.2.2** (bringt `n8ao ^2.0.0` mit) | – | [npm](https://registry.npmjs.org/@react-three/postprocessing/latest) |
| n8ao | – | **2.1.0** | – | [npm](https://registry.npmjs.org/n8ao/latest) |
| camera-controls | über drei | 3.1.2 | – | npm dist-tags |
| @3dconnexion/3dconnexionjs | – | 0.8.1 (04.11.2025) | – | [npm](https://www.npmjs.com/package/@3dconnexion/3dconnexionjs) |
| Autodesk Fusion | – | v.2707.1.23 (30.11.2026) | – | [Nov-2026-Update](https://www.autodesk.com/products/fusion-360/blog/november-2026-product-update-whats-new/) |
| Onshape | – | SaaS ohne Versionsnummer, Hilfe zuletzt geändert am 20.11.2026 | – | [Hilfe](https://cad.onshape.com/help) |
| Shapr3D | – | 26.220 (25.11.2026) | – | [Changelog](https://support.shapr3d.com/hc/en-us/articles/7536511116188-Changelog) |
| Plasticity | – | 26.2.13 (04.12.2026) | – | GitHub-API `nkallen/plasticity` |
| SolidWorks | – | 2027 SP0 (20.11.2026), Linie 2026 bei SP5.2 | – | [Customer Bulletins](https://www.solidworks.com/sw/support/customerbulletins.html) |
| Bambu Studio | – | 2.9.2 (v02.09.02.62, 24.11.2026) | – | GitHub-API `bambulab/BambuStudio` |
| OrcaSlicer | – | 2.5.3 (28.11.2026) | – | GitHub-API `OrcaSlicer/OrcaSlicer` |
| Blender | – | 5.3.0 (10.11.2026), 5.3.1 als RC | – | [download.blender.org](https://download.blender.org/release/Blender5.3/) |

**Folgen für PartBuddy:**
- Electron 45.3.2 → 45.6.1 ist ein reines Patch-Update.
- three-mesh-bvh 0.10.0 bricht die API: `MeshBVHHelper` und `maxLeafTris` sind entfernt, `ndcToCameraRay` hat eine neue Signatur.
- drei 10.7.9 bringt intern weiter `three-mesh-bvh ^0.8.3` mit. Seit 0.10.0 warnt die Bibliothek, wenn mehrere Kopien geladen sind.
- postprocessing 6.39.6 erlaubt nur three unter 0.188. Ein Update auf r188 wartet deshalb auf ein postprocessing-Release.

---

# Teil A – Technik

## A1. three.js: WebGLRenderer und WebGPURenderer

**[Handbuch WebGPURenderer](https://github.com/mrdoob/three.js/blob/dev/manual/pages/webgpurenderer.html)** · 04.12.2026
- WebGPU ist das Standard-Backend, WebGL 2 springt automatisch ein. `forceWebGL: true` erzwingt WebGL 2, das Handbuch nennt dafür Tests oder den bewussten Ausschluss von WebGPU.
- Vor dem ersten Rendern muss `await renderer.init()` laufen. Bei `setAnimationLoop` geschieht das automatisch.
- `ShaderMaterial`, `RawShaderMaterial`, `onBeforeCompile` und `EffectComposer` werden **nicht** unterstützt. Alles muss nach TSL bzw. auf Node-Materialien umgestellt werden.
- Wörtlich: „The renderer itself is still in an experimental state“. `WebGLRenderer` bleibt gepflegt und gilt als „recommended choice for pure WebGL 2 applications“, bekommt aber keine größeren Neuerungen mehr.

**[Handbuch Post-Processing mit WebGPURenderer](https://github.com/mrdoob/three.js/blob/dev/manual/pages/webgpu-postprocessing.html)** · 04.12.2026
- `RenderPipeline` ersetzt den `EffectComposer`. In r183 wurde `PostProcessing` in `RenderPipeline` umbenannt (Migrationsleitfaden).
- MRT ist eingebaut, Effekte werden automatisch zusammengelegt, alle Ziele sind standardmäßig RGBA16F.
- Fertige Nodes: `GTAONode`/`ao`, `SSAONode`, `TRAANode`, `SMAANode`, `FXAANode`, `OutlineNode`, `SSRNode`, `SSGINode` und `oitPass`. Jedes hat ein offizielles Beispiel (`webgpu_postprocessing_ao`, `_smaa`, `_fxaa`, `_traa`, `_outline`, `_ssr_*`, `webgpu_oit`).

**Breaking Changes r186 → r188** ([Migration Guide](https://github.com/mrdoob/three.js/wiki/Migration-Guide), [r187](https://github.com/mrdoob/three.js/releases/tag/r187)):
- **r186:** `PCFSoftShadowMap` ist für WebGPU entfernt; `PCFShadowMap` ist jetzt selbst weich. `Object3D.dispose()` ist neu. Bei `GTAONode` wirken `distanceExponent` und `distanceFallOff` nicht mehr. `Source` heißt jetzt `TextureSource`.
- **r187:**
  - PMREM baut auf Cube-Render-Targets auf, `CubeUVReflectionMapping` ist entfernt. Materialien sehen dadurch etwas anders aus.
  - `WebGLRenderer.setViewport` und `setScissor` skalieren bei gebundenem Render Target nicht mehr mit der Pixel Ratio.
  - TSL wandelt Typen implizit um. Eigene Lichter registrieren sich über `registerNode`.
  - `GTAOPass` hat die kombinierte Depth/Normal-Textur verloren.
  - `GTAONode` rechnet orthografische Kameras jetzt richtig.
- **r188 (in Arbeit):**
  - Multi-Bounce-AO schwächt jede AO auf hellen Flächen ab: `scale` bzw. `intensity` erhöhen.
  - `AmbientLight` und `HemisphereLight` spiegeln jetzt auch. Das betrifft PartBuddys Fülllicht.
  - `LightProbe` ist veraltet.

![webgpu_postprocessing_ao](https://threejs.org/examples/screenshots/webgpu_postprocessing_ao.jpg)

**PartBuddy übernimmt:**
- `WebGLRenderer` bleibt, gestützt auf die Messung vom 16.11.2026 und den Status „experimental“ im Handbuch. Die Probe wird bei jedem three-Minor-Update und jedem Chromium-Sprung neu gefahren.
- Bei r188 das Fülllicht (`hemisphereLight` 0,45) neu abstimmen, weil es dann spiegelt.
- Neue Shader nur dort in GLSL schreiben, wo es nicht anders geht. Silhouette, Raster und Kanten sind laut Probe ohnehin die Umbaukosten eines späteren WebGPU-Wechsels.

## A2. @react-three/fiber und drei unter WebGPU

**[R3F v9, Canvas-Doku](https://github.com/pmndrs/react-three-fiber/blob/master/docs/API/canvas.mdx)** · 04.12.2026
- Schon in 9.8.2 geht `gl={async (props) => { const r = new THREE.WebGPURenderer(props); await r.init(); return r }}`. Dazu gehört `extend(THREE)` aus `three/webgpu`.
- Ein Renderer aus einer Fabrikfunktion gehört R3F und wird von R3F freigegeben.

**[R3F 10.0.0-alpha.6](https://github.com/pmndrs/react-three-fiber/releases/tag/v10.0.0-alpha.6)** · 04.12.2026
- `WebGPURenderer` ist jetzt Standard. WebGL-Apps wechseln auf `@react-three/fiber/legacy`, und `gl={…}` am Standard-Import wirft einen Fehler.
- Die TSL-Hooks und `useRenderPipeline` liegen in `@react-three/tsl`.
- Das Paket ist Alpha, es gibt also kein stabiles Release mit WebGPU als Standard.

**[drei v11, Migrationsleitfaden (Zweig alpha)](https://github.com/pmndrs/drei/blob/alpha/devDocs/MIGRATION_V10_TO_V11.md)** · 04.12.2026
- **Gemeinsam für beide Renderer** (Root-Export) laut Leitfaden: `Environment`, `Grid`, `Html`, `Gizmos`, `Line`, die Controls und `Bvh` (unter `/external`). `Edges` liegt im Quellbaum unter `src/core`. `Grid` und `Line` haben dort aber zusätzlich je eine Fassung unter `src/legacy` und `src/webgpu`.
- **Getrennte Fassungen** für WebGL und WebGPU: `Outlines`, `ContactShadows`, `AccumulativeShadows`, `MeshTransmissionMaterial` und weitere.
- Wörtlich: „`implemented` … means only that a file exists under `src/webgpu/`. It is not a claim that the component works.“ Der Arbeitsstand wird [im Tracker #2603](https://github.com/pmndrs/drei/issues/2603) geführt.
- Nur WebGL bleibt `Stars`.
- Dass drei 10.7.9 (stabil) unter `WebGPURenderer` läuft, ist **nicht belegt**. Laut einem Forenbeitrag ging `ContactShadows` dort nicht ([Forum](https://discourse.threejs.org/t/drei-contact-shadow-with-webgpu/85689), Suchauszug).

**PartBuddy übernimmt:**
- Bei fiber 9.8.2 und drei 10.7.9 bleiben. v10 und v11 kommen erst nach einem Beta-Release auf den Prüfstand.
- Die WebGPU-Probe misst weiter über die Fabrikfunktion in `gl`, ohne Umstellung auf R3F v10.
- Eigene Viewport-Teile so schneiden, dass ein späterer Wechsel nur Material und Effekte trifft, nicht die Szenenlogik.

## A3. Electron 45 und WebGPU unter Windows

**[Electron 45](https://www.electronjs.org/blog/electron-45-0)** (21.10.2026) · 04.12.2026
- Mit 45.0 kam Chromium 156.0.8078.48, aktuell ist 45.6.1 mit Chromium **156.0.8078.129**.
- Zu WebGPU sagt der Beitrag nichts. Ob Electron WebGPU anders als Chrome freischaltet: kein Beleg gefunden.

**[Chrome: WebGPU-Fehlersuche](https://developer.chrome.com/docs/web-platform/webgpu/troubleshooting-tips)** (Stand 17.10.2025) · 04.12.2026
- Unter Windows ist WebGPU ab Chrome 113 an.
- WebGPU braucht einen Secure Context. PartBuddys Schema `partbuddy://` ist mit `secure: true` registriert (`apps/desktop/src/main/index.ts:110`).
- Steht eine GPU auf der Sperrliste, hilft `enable-unsafe-webgpu`; die WebGPU-Probe setzt den Schalter.
- **Windows:** Chrome nimmt immer den Adapter der übrigen Chrome-Arbeit, auf Laptops meist die iGPU. `powerPreference` wirkt dort nicht. Electron bietet dafür `--force_high_performance_gpu` ([Command-Line-Switches](https://github.com/electron/electron/blob/main/docs/api/command-line-switches.md)).

**Software-Rückfall** ([Chrome „New in WebGPU 136“](https://developer.chrome.com/blog/new-in-webgpu-136), [blink-dev „Intent to Remove: SwiftShader Fallback“](https://groups.google.com/a/chromium.org/g/blink-dev/c/yhFguWS_3pM), Suchauszüge)
- Stand April 2025 lieferte Chrome keine WebGPU-Fallback-Adapter aus; `isFallbackAdapter` war immer `false`.
- Für WebGL ersetzt unter Windows WARP den SwiftShader, beginnend mit Chrome 139. Laut einem Beitrag vom Januar 2026 sind beide unter Windows standardmäßig aus.
- Ob es Ende 2026 einen WebGPU-Software-Adapter gibt: kein Beleg gefunden.
- Bekanntes Problem: Bei MSIX/AppX konnte die Code Integrity von Windows `vk_swiftshader.dll` ablehnen und damit den GPU-Prozess beenden ([electron#52700](https://github.com/electron/electron/issues/52700), geschlossen am 07.08.2026).

**PartBuddy übernimmt:**
- Auf 45.6.1 gehen.
- `isSoftware` (SwiftShader, llvmpipe, „Microsoft Basic“) um **WARP** erweitern und dann automatisch die Stufe „Leistung“ wählen.
- Den Schalter für die starke GPU als Einstellung anbieten. Bisher setzt `gpuPreference.ts` nur die Windows-Grafikeinstellung.

## A4. Verfahren

### Umgebungsverdeckung (AO)

**[N8AO 2.1.0](https://github.com/N8python/n8ao)** (ISC) · 04.12.2026
- Gemessen auf Apple M5 Max bei 1080p: Medium **0,70 ms**, Ultra **2,0 ms**.
- `halfRes` macht es 2- bis 4-mal schneller. Das tiefenbewusste Hochskalieren kostet etwa 0,1 ms.
- `accumulate` sammelt Samples, solange die Kamera steht.
- Transparente Objekte werden doppelt gezeichnet.
- Wörtlich: „N8AO is not yet compatible with WebGPU“.
- In `@react-three/postprocessing` 3.2.2 eingebaut.

**three GTAO**
- `GTAOPass` für WebGL, Beispiel [`webgl_postprocessing_gtao`](https://threejs.org/examples/webgl_postprocessing_gtao.html).
- `GTAONode` für WebGPU. In r187 wurde dort falsche Selbstverschattung behoben und die Ortho-Ansicht korrigiert.
- Messwerte zu den Kosten: kein Beleg gefunden.

**SSAO:** `SSAOEffect` in postprocessing 6.39.6 und `SSAONode` in three. Belastbare Kostenvergleiche zwischen GTAO, SSAO und N8AO: kein Beleg gefunden.

![GTAO](https://threejs.org/examples/screenshots/webgl_postprocessing_gtao.jpg)

**PartBuddy übernimmt:**
- N8AO über `@react-three/postprocessing` im Profil „Ausgewogen“ (`halfRes`, Medium) und „Qualität“ (Full-Res, `accumulate` in Ruhe). Bei „Leistung“ ist es aus.
- Während der Bewegung wird AO abgeschaltet, nach einer kurzen Ruhe wieder an. Das ist das Muster von xeokits FastNavPlugin, siehe A5.
- Röntgen und Geisterbilder bekommen keine AO, weil N8AO Transparenz doppelt zeichnet.

### Weiche Kontaktschatten

**[drei AccumulativeShadows](https://github.com/pmndrs/drei/blob/master/docs/staging/accumulative-shadows.mdx)** · 04.12.2026
- Planarer Shadow-Catcher, „zero performance impact after all frames have accumulated“.
- `frames` steht standardmäßig auf 40. `temporal` verteilt die Arbeit über die Zeit.
- Gedacht für den Einsatz mit `RandomizedLight`.
- Der Catcher zeigt in **Y nach oben**.

**[drei ContactShadows](https://github.com/pmndrs/drei/blob/master/docs/staging/contact-shadows.mdx)** · 04.12.2026
- Laut Doku „rather expensive“. Bei statischen Szenen kann man es mit `frames={1}` auf ein einziges Bild beschränken.
- Ebenfalls Y nach oben. PartBuddy hält deshalb fest, dass es mit Z oben nicht geht (`engineering-notes.md:140`).

Vorbild in three: [`webgl_shadow_contact`](https://threejs.org/examples/webgl_shadow_contact.html), außerdem `webgpu_shadow_contact`.

![Contact shadow](https://threejs.org/examples/screenshots/webgl_shadow_contact.jpg)

**PartBuddy übernimmt:**
- `AccumulativeShadows` mit `RandomizedLight` in einer Gruppe mit `rotation-x={Math.PI/2}`, damit es zu Z oben passt. Es läuft neu an, sobald Revision, Schnitt oder Explosion sich ändern.
- Damit fällt der harte PCF-Bodenschatten weg.
- Bei „Leistung“ gibt es `ContactShadows frames={1}` oder keinen Schatten.

### Kanten und Silhouetten

| Verfahren | Kosten | Qualität | Quelle |
|---|---|---|---|
| B-rep-Feature-Kanten als `LineSegments2` (heute) | 1 Draw Call je Körper | exakt, unabhängig vom Zoom | three [`webgl_lines_fat`](https://threejs.org/examples/webgl_lines_fat.html), WebGPU `webgpu_lines_fat` |
| `EdgesGeometry` nach Knickwinkel (drei `Edges`) | einmal auf der CPU, in r187 per Map beschleunigt | gut bei STL ohne B-rep | [drei Edges](https://github.com/pmndrs/drei/blob/master/docs/abstractions/edges.mdx), r187 #34805 |
| Inverted Hull (heute, drei `Outlines`) | 1 Draw Call je Körper | Lücken an scharfen Ecken, Dicke über `angle` | [drei Outlines](https://github.com/pmndrs/drei/blob/master/docs/abstractions/outlines.mdx) |
| Kanten im Bildraum aus Normalen, Tiefe und **Surface-IDs** | 1 Vollbild-Pass plus ID-Puffer | saubere Silhouette und Flächengrenzen, Dicke in Pixeln | [Omar Shehata, „Better outline rendering using surface IDs“](https://omar-shehata.medium.com/better-outline-rendering-using-surface-ids-with-webgl-e13cdab1fd94); WebGPU: `webgpu_postprocessing_sobel` |
| `OutlineEffect` (Auswahl) | 1 Maskenpass plus Kantenfilter | zeigt auch verdeckte Teile (`xRay`) | postprocessing 6.39.6 |

![Fat lines](https://threejs.org/examples/screenshots/webgl_lines_fat.jpg)

**PartBuddy übernimmt:**
- B-rep-Kanten als `LineSegments2` bleiben, sie sind der Kern der CAD-Optik.
- Netzkörper aus STL bekommen `EdgesGeometry` mit etwa 30° Knickwinkel im Worker, damit sie nicht kantenlos bleiben.
- Prüfen, ob die Inverted-Hull-Silhouette durch einen Pass im Bildraum (Normale/Tiefe) ersetzt werden kann. Das spart einen Draw Call je Körper, braucht aber den Composer.

### Kantenglättung

- **postprocessing 6.39.6:** Das README verlangt `antialias: false` am Renderer. MSAA kommt dann über `new EffectComposer(renderer, { multisampling: 4 })` (WebGL 2, belegt in `index.d.ts`). `SMAAEffect` und `FXAAEffect` sind enthalten.
- **WebGPU-Stack:** `SMAANode`, `FXAANode` und `TRAANode`. TRAA braucht Velocity-MRT und Jitter ([Handbuch](https://github.com/mrdoob/three.js/blob/dev/manual/pages/webgpu-postprocessing.html)).
- Seit r186 nutzt three für Vollbild-Passes kein MSAA mehr (#33936).
- Ob TAA dünne Linien verwischt oder flimmern lässt: kein Beleg gefunden. Einschätzung: TAA braucht bewegte Kamera und Ruhe-Frames, das passt schlecht zu `frameloop="demand"`. MSAA glättet Linien schon beim Rastern.

![SMAA](https://threejs.org/examples/screenshots/webgpu_postprocessing_smaa.jpg)

**PartBuddy übernimmt:**
- Mit dem Composer kommt MSAA 4× über `multisampling`; `antialias` am Kontext wird abgeschaltet.
- „Leistung“ nutzt SMAA statt MSAA.
- Kein TAA.

### Bildbasierte Beleuchtung

- **three r187:** PMREM baut auf Cube-Render-Targets auf, die Qualität ist laut Leitfaden besser.
- **[Poly Haven](https://polyhaven.com/license), Lizenz CC0:** „effectively Public Domain“, eine Namensnennung ist nicht nötig. Studio-HDRIs laut API (`api.polyhaven.com/assets?t=hdris&c=studio`, 96 Treffer):

| Asset | Downloads | Kontrast | Vorschau |
|---|---|---|---|
| `studio_small_09` | 716 792 | mittel | ![](https://cdn.polyhaven.com/asset_img/thumbs/studio_small_09.png?width=256&height=256&format=webp&v=54291356) |
| `studio_small_08` | 601 549 | niedrig | ![](https://cdn.polyhaven.com/asset_img/thumbs/studio_small_08.png?width=256&height=256&format=webp&v=7e0dab4f) |
| `brown_photostudio_02` | 788 162 | mittel | ![](https://cdn.polyhaven.com/asset_img/thumbs/brown_photostudio_02.png?width=256&height=256&format=webp&v=4542fee3) |
| `photo_studio_01` | 359 315 | mittel | ![](https://cdn.polyhaven.com/asset_img/thumbs/photo_studio_01.png?width=256&height=256&format=webp&v=9fbcddff) |

Dateigrößen der 1k-HDR wurden nicht geprüft, es gab keine Downloads.

**PartBuddy übernimmt:**
- `RoomEnvironment` bleibt als Standard, weil es nichts herunterladen muss.
- Zusätzlich `studio_small_08` (wenig Kontrast, neutral für Druckteile) und `studio_small_09` als 1k-HDR im Paket, wählbar wie in Plasticity mit seinen 8 eingebauten HDRIs.
- Den Eintrag in `THIRD-PARTY-NOTICES` trotz CC0 anlegen, als Herkunftsnachweis.

### Raster mit Horizont-Ausblendung

- **drei `Grid`** (heute im Einsatz, [Doku](https://github.com/pmndrs/drei/blob/master/docs/gizmos/grid.mdx)) hat `infiniteGrid`, `fadeDistance` und `fadeStrength`. Im v11-Alpha gibt es eine Fassung unter `/legacy` und eine unter `/webgpu`; ob die WebGPU-Fassung funktioniert, ist nicht belegt.
- **[Ben Golus, „The Best Darn Grid Shader (Yet)“](https://bgolus.medium.com/the-best-darn-grid-shader-yet-727f9278b9d8):** die Referenz für Rasterlinien ohne Moiré bei flachem Blickwinkel.

**PartBuddy übernimmt:**
- drei `Grid` bleibt.
- Bei flachem Blickwinkel auf Moiré prüfen und bei Bedarf die Linienbreite nach Golus per `fwidth` begrenzen.
- Raster auch auf die Druckplatte legen.

### Auswahl- und Hover-Hervorhebung

- **postprocessing:** `OutlineEffect` zusammen mit `Selection`/`Select` in `@react-three/postprocessing`. Mit `xRay` werden verdeckte Teile in eigener Farbe gezeigt.
- **three:** `OutlineNode` für WebGPU (Beispiel `webgpu_postprocessing_outline`) und `OutlinePass` für WebGL.
- **APS Viewer mit WebGPU:** Geisterobjekte erscheinen nur als Kanten, nicht als halbtransparente Fläche ([Viewer Settings](https://help.autodesk.com/cloudhelp/ENU/ADSKVIEWER-Help/files/AutodeskViewerTools/ADSKVIEWER_Help_AutodeskViewerTools_ViewerSettings_html.html)).

![Outline](https://threejs.org/examples/screenshots/webgl_postprocessing_outline.jpg)

**PartBuddy übernimmt:**
- Auswahl über `OutlineEffect` mit `xRay`, damit ausgewählte Teile hinter anderen sichtbar bleiben.
- Hover bleibt die günstige Tönung von heute.
- Geisterbilder als reine Kanten zeigen, nach dem Vorbild von APS.

### Ordnungsunabhängige Transparenz (Röntgen)

- **three [`webgpu_oit`](https://threejs.org/examples/webgpu_oit.html):** Weighted Blended OIT über `oitPass()`, neu im WebGPU-Stack. Ein WebGL-Beispiel gibt es nicht.
- **Verfahren:** McGuire und Bavoil, [„Weighted Blended Order-Independent Transparency“, JCGT 2013](https://jcgt.org/published/0002/02/09/).
- **Depth Peeling:** Ein aktuelles three-Beispiel dafür: kein Beleg gefunden.

![OIT](https://threejs.org/examples/screenshots/webgpu_oit.jpg)

**PartBuddy übernimmt:**
- Unter WebGL Röntgen ohne OIT: Körper nach Abstand sortieren, `depthWrite: false`, nur Vorderseiten, dazu die Kanten deckend. Das kostet nichts extra.
- WBOIT erst mit einem späteren WebGPU-Wechsel.

### Schnittebene mit Kappe

- **three [`webgl_clipping_stencil`](https://threejs.org/examples/webgl_clipping_stencil.html)** und `webgpu_clipping_stencil`: Rück- und Vorderseiten zählen in den Stencil, dann zeichnet eine Kappenebene nur dort, wo der Stencil gesetzt ist. Kosten: zwei zusätzliche Passes je Körper und Ebene plus eine Kappenebene.
- **three-mesh-bvh, Beispiel [„Clipped edges“](https://gkjohnson.github.io/three-mesh-bvh/clippedEdges.html):** Die Schnittkontur entsteht als Linien über eine BVH-Abfrage.
- Vorbilder für die Bedienung: SolidWorks und Fusion (siehe B6).

![Stencil-Kappe](https://threejs.org/examples/screenshots/webgl_clipping_stencil.jpg)

**PartBuddy übernimmt:**
- Eine echte Stencil-Kappe ersetzt die Rückseiten in Schnittfarbe.
- Kappenfarbe vom Körper, Schraffur als Shader-Muster im Bildraum (abschaltbar wie „Show Hatch“ in Fusion).
- Die Schnittkontur als Linie kommt aus three-mesh-bvh.

### Messen mit Fang

- **[xeokit DistanceMeasurementsPlugin](https://xeokit.github.io/xeokit-sdk/docs/class/src/plugins/DistanceMeasurementsPlugin/DistanceMeasurementsPlugin.js~DistanceMeasurementsPlugin.html):** `snapToVertex` und `snapToEdge`, dazu eine **PointerLens** (Lupe am Zeiger). Auf Touch rastet ein langes Antippen ein.
- **three-mesh-bvh:** `closestPointToPoint` und `shapecast`, Beispiel [„Distance comparison“](https://gkjohnson.github.io/three-mesh-bvh/distancecast.html).
- Vorbild für die Bedienung: Bambu Studio (siehe B7).

**PartBuddy übernimmt:**
- Lupe am Zeiger beim Fang.
- Neue Fangpunkte: Kantenmitte und Kreismittelpunkt.
- Ein eigener Messmodus mit Messlinie im Raum und X/Y/Z-Anteilen.

## A5. Leistung und Budgets

| Quelle | Zahl | Einordnung |
|---|---|---|
| PartBuddy-Probe, 16.11.2026 | 1,056 Mio. Dreiecke: WebGL 1,3 ms (RTX 4000) bzw. 9,8 ms (UHD 770) je Frame | eigene Messung, maßgeblich |
| [three-mesh-bvh README](https://github.com/gkjohnson/three-mesh-bvh) | 500 Strahlen gegen ein Modell mit 80 000 Polygonen bei 60 fps | Herstellerangabe; 0.10.0 hat Worker-Builds mit `range` und BatchedMesh-BVH |
| [QSViewer (three-Forum, 23.08.2026)](https://discourse.threejs.org/t/optimized-rendering-of-large-3d-bim-models/93709) | 78 000 Objekte, 37 Mio. Dreiecke, 60 fps, mit BatchedMesh, Instancing, LOD und BVH | Community, Hardware nicht genannt |
| [That Open Fragments](https://github.com/ThatOpen/engine_fragment) | „millions of elements in seconds“ | Werbeaussage ohne Messung |
| [xeokit: Performance-Tipps](https://xeokit.io/blog/viewer-performance-tips), [Trade-offs](https://xeokit.io/blog/xeokit-performance-and-memory-trade-offs) | FastNavPlugin blendet beim Bewegen Kanten, SAO, PBR und Transparenz aus, rendert mit Faktor 0,5 und stellt nach 0,5 s wieder her. `reuseGeometries: false`, also Batching statt Instancing, ist „for most models“ schneller | Herstellerangabe ohne absolute fps |
| APS Viewer | Speichergrenze 600 MB am Desktop ([Release Notes v2.17](https://aps.autodesk.com/blog/viewer-release-notes-v217), Stand 2017); WebGPU als zuschaltbare Option, schaltet dann „Large model experience“ mit ein ([Settings](https://help.autodesk.com/cloudhelp/ENU/ADSKVIEWER-Help/files/AutodeskViewerTools/ADSKVIEWER_Help_AutodeskViewerTools_ViewerSettings_html.html)) | Zahl veraltet |
| Onshape | kein Beleg gefunden | – |

- **three r187 zu `BatchedMesh`:** Sortierfehler und Speicherleck behoben. Im WebGPU-Pfad werden aufeinanderfolgende Draws mit demselben Geometriebereich zusammengelegt (#35259).
- **[`webgl_batch_lod_bvh`](https://threejs.org/examples/webgl_batch_lod_bvh.html):** Vorbild für BatchedMesh mit LOD und BVH.

**PartBuddy übernimmt:**
- Baugruppen ab etwa 20 Körpern in ein `BatchedMesh` je Darstellungsart überführen. Gleiche Normteile wie Schrauben laufen als Instanzen. Picking geht über `computeBatchedBoundsTree`.
- Ein Bewegungsprofil wie xeokits FastNav: AO und Schatten aus, `dpr` 0,5 (das gibt es schon), nach 0,5 s Ruhe wiederherstellen.
- Budget-Vorschlag für „Ausgewogen“ auf UHD 770: ≤ 16 ms je Frame bei 1 Mio. Dreiecken. Heute liegt der Wert bei 9,8 ms, für AO und Composer bleiben also etwa 6 ms. Gemessen wird mit `ViewportStats` plus GPU-Timer-Query.

## A6. 3D-Maus (3Dconnexion)

- **[@3dconnexion/3dconnexionjs 0.8.1](https://www.npmjs.com/package/@3dconnexion/3dconnexionjs):** die offizielle JS-Anbindung an die Navigation Library. Sie braucht **3DxWare 10** (Windows ≥ 10.8.12, macOS ≥ 10.6.1) und läuft über WebSocket/WAMP (Autobahn|JS 0.8.2). Lizenz: „SEE LICENSE IN LicenseAgreementSDK.txt“, also proprietär. Eine ältere Fassung der SDK-Lizenz ist laut Suchauszug „royalty-free, revocable, non-sublicensable“.
- **Onshape:** Der WebSocket-Dienst wurde laut 3Dconnexion-Forum für Browser-Apps „like Onshape“ gebaut (Suchauszug, [Forum](https://forum.3dconnexion.com/viewtopic.php?p=46678)). Das Forum ist am 04.12.2026 hinter einer Bot-Schutzseite.
- **WebHID:** Electron unterstützt es über das Session-Event `select-hid-device` und `setDevicePermissionHandler` ([Electron Devices](https://github.com/electron/electron/blob/main/docs/tutorial/devices.md)). Laut Forum (Suchauszug) kommen bei laufendem 3DxWare **keine** Input-Reports per WebHID an. Freie Alternativen: `spacemouse-webhid` (MIT), [SatMouse](https://github.com/kelnishi/SatMouse).

**PartBuddy übernimmt:**
- Zuerst 3DconnexionJS, denn wer eine SpaceMouse hat, hat meist auch 3DxWare. Die Achsen gehen auf `camera-controls`.
- Vorher die Lizenzdatei aus dem Paket lesen und die Weitergabe prüfen.
- WebHID nur als Rückfall, wenn kein Treiber läuft.

---

# Teil B – Viewport-Referenzen

## B1. ViewCube und Achsen-Gizmo

- **[Fusion ViewCube](https://help.autodesk.com/cloudhelp/ENU/Fusion-GetStarted/files/GS-VIEWCUBE.htm):** Fläche gibt Ortho, Ecke gibt Iso, dazu ein Home-Knopf. Das Rechtsklick-Menü hat „Go Home“, Orthographic / Perspective / **Perspective with Ortho Faces**, „Set current view as Home / as Front“ und eine Würfelgröße von Automatic bis Tiny.
- **[Onshape](https://cad.onshape.com/help/Content/View/view_navigation_and_the_view_cube.htm):** Pfeile am Würfel drehen um 15°, mit Shift um 90°, mit Ctrl um 5°. Die Pfeiltasten tun dasselbe. Ecke gibt Trimetrisch. Das Würfelmenü enthält auch die Darstellungsarten.
- **[Shapr3D](https://support.shapr3d.com/hc/en-us/articles/13079128172956):** Fläche, Kante und Ecke geben Ortho, Schräg- und Iso-Ansicht. Doppelklick führt zur Iso-Grundansicht zurück, Ctrl+1…7 wählen die Standardansichten.

![Onshape ViewCube-Menü](https://cad.onshape.com/help/Content/Resources/Images/concepts/view-cube-menu4-01.png)

**PartBuddy übernimmt:**
- Drehpfeile am ViewCube mit Stufen 15°, Shift 90° und Ctrl 5°.
- Rechtsklick-Menü am Würfel mit Projektion, „als Startansicht setzen“ und Würfelgröße.
- „Perspektive mit Ortho-Flächen“: beim Klick auf eine Würfelfläche automatisch ortho schalten.

## B2. Navigation und Voreinstellungen

| Programm / Preset | Orbit | Pan | Zoom |
|---|---|---|---|
| Fusion (Standard) | Shift+MMB | MMB | Mausrad bzw. Ctrl+Shift+MMB |
| Fusion: „SolidWorks“ | MMB | Ctrl+MMB | Shift+Mausrad |
| Fusion: „Inventor“ (nur Windows) | F4+LMB | F2+LMB | F3+LMB |
| Fusion: „Tinkercad“ | RMB | MMB | Mausrad |
| SolidWorks 2026 | MMB; Mittelklick auf Ecke, Kante oder Fläche setzt den Drehpunkt | Ctrl+MMB | Shift+MMB; Mausrad zoomt zum Zeiger |
| Blender (Standard) | MMB; Alt+MMB rastet auf Ansichten | Shift+MMB | Mausrad bzw. Ctrl+MMB |
| Onshape (Standard) | RMB; Alt+RMB = Drehteller | Ctrl+RMB oder MMB | Mausrad |
| Bambu Studio | LMB | RMB | Mausrad |
| Plasticity | MMB; Alt+MMB rastet auf Achsen und schaltet ortho | RMB | Mausrad (stufig), Ctrl+MMB (stufenlos) |

Quellen: [Fusion Presets](https://help.autodesk.com/cloudhelp/ENU/Fusion-GetStarted/files/GUID-878489CD-3A23-4303-8450-C2F4F8E410B1.htm) (6 Stück: Fusion, Alias, Inventor, SolidWorks, Tinkercad, PowerMill), [SolidWorks 2026](https://help.solidworks.com/2026/english/SolidWorks/sldworks/r_Middle_Mouse_Button.htm), [Blender](https://docs.blender.org/manual/en/latest/editors/3dview/navigate/navigation.html), [Onshape](https://cad.onshape.com/help/Content/View/view_navigation_and_the_view_cube.htm), [Bambu Studio](https://wiki.bambulab.com/en/software/bambu-studio/3d-scene-operations), [Plasticity](https://doc.plasticity.xyz/plasticity-essentials/operating-the-3d-viewport). Die Navigation von OrcaSlicer: kein Beleg gefunden.

- **Shapr3D** bietet die meisten Presets ([Doku](https://support.shapr3d.com/hc/en-us/articles/7873881091356)): Alias, CATIA, NX, Blender, Plasticity, Fusion 360, Onshape, Rhino, SketchUp und SolidWorks. Eine Seitenleiste zeigt die gewählte Belegung als Grafik.
- **Blender** hat „Orbit Around Selection“, „Zoom to Mouse Position“ und „Auto Perspective“ ([Navigation-Einstellungen](https://docs.blender.org/manual/en/latest/editors/preferences/navigation.html)). Dazu kommen die Keymap-Presets Blender, 2.7x und Industry Compatible.

**PartBuddy übernimmt:**
- Presets „PartBuddy“, „Fusion“, „SolidWorks“, „Onshape“, „Blender“ und „Slicer (Bambu/Orca)“. Das ist ein Mapping auf `mouseButtons` und `touches` von `camera-controls`, Belegung wie in der Tabelle.
- Eine Vorschau der Belegung als Grafik im Einstellungsdialog, wie bei Shapr3D. Die Grafik kommt aus einem freien Paket oder von Codex.
- Die Schalter „Zoom zum Zeiger“ und „Drehen um Auswahl/Klickpunkt“ (Mittelklick wie in SolidWorks).
- Touchpad: Zwei-Finger-Wischen schwenkt, Pinch zoomt. Heute zoomen beide, siehe `viewport-funktionen.md`.

## B3. Darstellungsarten

- **[Fusion](https://help.autodesk.com/cloudhelp/ENU/Fusion-GetStarted/files/GS-NAVIGATION-BAR.htm):** 6 Visual Styles von Shaded bis Wireframe mit verdeckten Kanten. Effekte zum Zuschalten: AO, Bodenschatten, Bodenspiegelung, Objektschatten, Advanced Transparency. Shift+N zeigt Komponentenfarben.
- **[Onshape](https://cad.onshape.com/help/Content/View/camera_and_render_options.htm):** Shaded, Shaded without edges, Shaded with hidden edges, Hidden edges removed, Hidden edges visible und Translucent. Jede Art lässt sich per „Set as default“ als Standard setzen.
- **[Blender](https://docs.blender.org/manual/en/latest/editors/3dview/display/shading.html):** Solid mit Cavity und Outline. **X-Ray** (Alt+Z) hat einen Deckkraft-Regler.
- **Shapr3D** ([Changelog](https://support.shapr3d.com/hc/en-us/articles/7536511116188-Changelog)): X-Ray mit Regler seit 26.90. Zebra und Curvature Map sind eigene Darstellungsarten.

**PartBuddy übernimmt:**
- Die Röntgen-Deckkraft wird ein Regler, nicht mehr fest 0,3.
- Effekte (AO, Bodenschatten) als eigene Schalter, getrennt von der Darstellungsart.
- Die Darstellungsart wird gespeichert und lässt sich als Standard setzen.
- Komponentenfarben per Taste umschaltbar.

## B4. Ansichten merken, ortho und perspektivisch

- **[Onshape Named Views](https://cad.onshape.com/help/Content/View/named_views.htm):** Shift+V öffnet sie. Gespeichert werden Perspektive, Zoom, Orientierung **und der aktive Schnitt**. Passt die Kamera zu einer gespeicherten Ansicht, wird diese automatisch markiert.
- **Shapr3D:** Saved Views speichern auch Schnittebene und „Section Only“ (26.30/26.80). Umbenennen geht seit 26.220.
- **Fusion:** Ortho, Perspektive und Perspective with Ortho Faces (B1). Zu den Named Views lieferte die Hilfeseite einen 404-Fehler; laut Suchauszug gibt es im Browser einen Ordner „Named Views“.

**PartBuddy übernimmt:**
- Benannte Ansichten je Dokument mit Kamera, Projektion, Schnitt und Darstellungsart.
- Automatische Markierung, wenn die aktuelle Kamera einer gespeicherten Ansicht entspricht.
- Die Projektion in den Einstellungen speichern.

## B5. Isolieren und Ausblenden

- **[Plasticity](https://doc.plasticity.xyz/plasticity-essentials/focus-and-isolate-objects):** Isolieren lässt sich schachteln. „.“ isoliert innerhalb der Isolation weiter, oben steht eine Anzeige wie „2 Isolated“, Alt+. hebt alles auf, „/“ zoomt auf die Auswahl.
- **[Blender Local View](https://docs.blender.org/manual/en/latest/editors/3dview/navigate/local_view.html)**.
- Isolieren in Fusion, SolidWorks und Onshape: kein Beleg gefunden (nicht geprüft).

**PartBuddy übernimmt:**
- Isolieren als reine Ansichtsaktion im Viewport (Taste und Kontextmenü), ohne Änderung in SolidCraft.
- Eine sichtbare Anzeige „n isoliert“ mit Aufheben-Knopf.
- Isolation lässt sich schachteln.

## B6. Schnitt mit Kappe

- **[SolidWorks 2026](https://help.solidworks.com/2026/english/SolidWorks/sldworks/hidd_dve_dynamic_section.htm):** bis zu 3 Ebenen oder ein Zonen-Schnitt. Optionen „Show section cap“ und „Keep cap color“, eigene Kappenfarbe. Körper lassen sich ein- oder ausschließen und transparent schneiden. Ein Schnitt lässt sich als benannte Ansicht speichern.
- **[Fusion Section Analysis](https://help.autodesk.com/cloudhelp/ENU/Fusion-Model/files/SLD-SECTION-ANALYSIS.htm):** Kappenfarbe „From Component“ oder frei wählbar, „Show Hatch“, Flip. Mehrere Schnitte liegen im Browser-Ordner „Analysis“.
- **[Onshape](https://cad.onshape.com/help/Content/View/section_view.htm):** mehrere Ebenen, der Griff rastet an Fangpunkten ein, Überschneidungen werden rot, im Schnitt lässt sich messen.

![Fusion Section Analysis](https://help.autodesk.com/cloudhelp/ENU/Fusion-Model/images/animation/section-analysis.gif)

**PartBuddy übernimmt:**
- Eine Kappe in der Körperfarbe mit abschaltbarer Schraffur (Technik siehe A4).
- Bis zu 3 Ebenen. Körper lassen sich vom Schnitt ausnehmen.
- Überschneidungen zwischen Körpern im Schnitt rot markieren. Für Baugruppen und Passungen ist das wichtig.
- Der Schnitt wird in benannten Ansichten mitgespeichert.

## B7. Messen

- **[Bambu Studio Messwerkzeug](https://wiki.bambulab.com/en/software/bambu-studio/measurement_tool)** (ab 1.9, laut Wiki von Orca und Prusa übernommen): Fang an Punkt, Kante, Fläche und Kreis, Shift+LMB setzt einen freien Punkt. Angezeigt werden Abstand plus X/Y/Z, Winkel sowie Radius und Durchmesser.
- **[Blender Measure](https://docs.blender.org/manual/en/latest/editors/3dview/toolbar/measure.html):** Ctrl rastet ein. Mit Shift misst es Fläche zu Fläche, ausdrücklich auch für die Wandstärke. Ein Klick auf die Mitte macht aus der Linie einen Winkelmesser.
- **Shapr3D:** X/Y/Z-Deltas (5.910) und größter Abstand (5.880). Seit 26.220 lassen sich Schnellmessungen als Anmerkung anheften.

![Bambu Messen](https://wiki.bambulab.com/software/bambu-studio/measurement_tool/measurement_1_en.png)

**PartBuddy übernimmt:**
- Zu jedem Abstand auch X/Y/Z, bei Kreisen Radius und Durchmesser.
- Messen Fläche zu Fläche als „Wandstärke hier“.
- Eine Messung lässt sich als Anmerkung anheften, wie bei Shapr3D.
- Ein Klick auf einen Wert kopiert ihn, wie bei Fusion.

## B8. Anmerkungen

- **Shapr3D 26.220:** angeheftete Messungen, siehe B7.
- **SolidWorks:** Ein Schnitt lässt sich als „Drawing annotation view“ speichern (B6).
- Übrige Werkzeuge: kein Beleg gefunden.

**PartBuddy übernimmt:**
- Notiz-Pins und angeheftete Maße kommen in eine gemeinsame Liste.
- Pins werden blass, wenn sie verdeckt sind.

## B9. Analyse-Overlays

- **[Blender Mesh Analysis](https://docs.blender.org/manual/en/latest/modeling/meshes/mesh_analysis.html):** **Overhang** mit Min/Max-Winkel und wählbarer Achse, **Thickness** per Raycast, Intersections, Distortion und Sharp. Die Skala geht von Rot (hoch) bis Blau.
- **[Bambu Support-Painting](https://wiki.bambulab.com/en/software/bambu-studio/support-painting-update):** Bei automatischem Support wird die Fläche unter dem Schwellwinkel farbig markiert.
- **[Fusion Inspect](https://help.autodesk.com/cloudhelp/ENU/Fusion-Model/files/SLD-INSPECT-TOOLS.htm):** Zebra, Draft, Curvature Map (Gaussian/Principal), Curvature Comb, Minimum Radius, Accessibility.
- Überhang-Overlays in Fusion Additive und OrcaSlicer: kein Beleg gefunden.

![Blender Overhang](https://docs.blender.org/manual/en/latest/_images/modeling_meshes_mesh-analysis_overhang.png)

**PartBuddy übernimmt:**
- Überhang-Shading nach Winkel zur Druckrichtung (Schwelle aus dem Druckprofil, z. B. 45°) als Shader-Overlay im Viewport, live beim Drehen auf der Platte.
- Eine Wandstärkenkarte per BVH-Raycast entlang der Normalen, im Worker berechnet, Skala Rot bis Blau wie in Blender.
- Zebra und Krümmung nicht, weil sie Slicer- bzw. Flächen-CAD-Themen sind (Basics vor Features).

## B10. Bildschirmfoto und Präsentation

- **[Fusion Capture Image](https://help.autodesk.com/cloudhelp/ENU/Fusion-Render/files/GUID-BF31CE62-D1A2-4FE0-9EBA-692EF841EE9A.htm):** PNG, JPG oder TIFF mit frei wählbarer Auflösung, lokal oder in die Cloud. Den transparenten Hintergrund belegt nur ein Suchauszug.
- **[Blender Viewport Render](https://docs.blender.org/manual/en/latest/editors/3dview/viewport_render.html):** Standbild oder Animation aus der aktuellen Ansicht, die Overlays vorher abschalten.
- **[Plasticity Render Mode](https://doc.plasticity.xyz/plasticity-essentials/render-mode):** 8 eingebaute HDRIs und ein AO-Regler.
- Drehteller: in keinem der acht Werkzeuge belegt.

![Plasticity Render Mode](https://doc.plasticity.xyz/_next/static/media/render-mode-preview-1.ac32ae8c.png)

**PartBuddy übernimmt:**
- „Bild der Ansicht“ als PNG in 1×, 2× oder 4×, wahlweise mit transparentem Hintergrund und ohne Raster/Gizmo. Gerendert wird offscreen mit AO und Kontaktschatten voll akkumuliert.
- Ein Präsentationsmodus mit Studio-HDRI und ausgeblendeten Overlays.
- Ein Drehteller-Video über den vorhandenen Recorder (`V/recording.ts`) wäre ein Alleinstellungsmerkmal, denn kein Referenzwerkzeug hat es.

Weitere offizielle Bilder: [OrcaSlicer Baugruppenansicht](https://github.com/OrcaSlicer/OrcaSlicer_WIKI/raw/main/images/assembly/assembly_view.png?raw=true), [Bambu Studio README](https://user-images.githubusercontent.com/106916061/179006347-497d24c0-9bd6-45b7-8c49-d5cc8ecfe5d7.png), [Onshape Schnitt-Fang](https://cad.onshape.com/help/Content/Resources/Images/concepts/sectionview-snap.png). SolidWorks: Foto nur als Link.
