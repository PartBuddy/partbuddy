# CAD-Inspiration Dezember 2026: was PartBuddy von KI-CAD und manuellem CAD lernen kann

Stand 04.12.2026. Alle Angaben zu fremden Tools stammen aus den unten verlinkten Seiten, abgerufen am 04.12.2026.
Angaben zu PartBuddy stammen aus dem Code auf `main` (9abc4970) und aus `docs/feature-catalog.md`.

## 0. Ausgangslage – Korrektur der Annahme

Die Annahme war: „Nutzer können heute nichts selbst erstellen oder bearbeiten, nur die KI kann das.“ Für
**Bearbeiten** stimmt das nicht, für **Erstellen** schon:

| Kann der Nutzer heute ohne KI … | Stand | Wo im Code |
|---|---|---|
| Kanten runden oder fasen | ja | `renderer/src/viewer/actionKinds.ts` (`actionsFor`), `main/solidcraft/actions.ts` (`commandOf`) |
| Ebene Fläche extrudieren, bohren, aushöhlen | ja | ebenda (`extrude`, `hole`, `shell`) |
| Maß an Kante, Zylinder oder zwischen zwei parallelen Flächen ändern, auch per Zieh-Pfeil | ja, wenn ein Parameter das Maß treibt (F15) | `viewer/DimensionHud.tsx`, `viewer/DimensionArrow.tsx`, ADR 0017 |
| Parameter in der Tabelle ändern, mit Regler im Bereich `[min..max]` und Geister-Vorschau | ja | `shell/ParametersSection.tsx`, `shell/parameterRange.ts`, Kanal `designProbeParameter` |
| Funktionsblöcke an einer Fläche (Gewinde, Einpressmutter, Schnapphaken, Text, Logo …) | ja, per Formular (F1) | `viewer/BlockPanel.tsx`, `viewer/LogoPanel.tsx` |
| Gelenke bewegen | ja, Regler (G1, G4) | `viewer/JointPanel.tsx` |
| Rückgängig/Wiederholen, Schritt zurückrollen, unterdrücken | ja | `shell/DesignActions.tsx`, `shell/Timeline.tsx` (`rollTo`, `suppress`) |
| Alles in SolidCraft selbst öffnen | ja („Open in SolidCraft“) | `shell/DesignActions.tsx` |
| **Ein neues Teil aus dem Nichts anlegen** (Quader, Zylinder …) | **nein** | – |
| **Körper verschieben, drehen, ausrichten, vereinen/abziehen** | **nein** | – |
| **Eine Skizze selbst zu einem Körper machen** | **nein** – Skizzen gehen nur als Bild + Liste an den Assistenten (F9/F10, bewusst „kein zweiter CAD-Sketcher“) | `assistant/SketchPad.tsx`, `assistant/sketchModel.ts` |
| **Fläche ohne Parameter verschieben/drehen** (v. a. an Importteilen) | **nein** | – |
| **Werte eines früheren Schritts in der Zeitleiste ändern** | **nein** (nur zurückrollen/unterdrücken) | `shared/contract.ts` `timelineCommandSchema` |

Die größte Lücke ist also **das Erstellen und das Anordnen von Körpern**, nicht das Bearbeiten. Gut für den Aufwand:
SolidCraft hat für fast alles schon Befehle, die PartBuddy an anderer Stelle bereits nutzt (`solid.box`, `solid.cylinder`,
`solid.sphere`, `solid.cone`, `solid.move`, `solid.align`, `solid.combine`, `solid.mirror`, `solid.pattern`,
`solid.transform_face`, `solid.offset_face`, `solid.press_pull`, `sketch.*` bis hin zu `sketch.finish_auto_constrain`).
Das passt zum Leitsatz im Feature-Katalog: „Direct where it is unambiguous, the assistant where intent is needed“ und
„Where SolidCraft already has a command for a task, PartBuddy offers that command“.

## 1. Tool-Übersicht

### KI-CAD

| Tool | Was es gut macht | Wie Mensch und KI zusammenarbeiten | Quelle |
|---|---|---|---|
| **Zoo Design Studio + Zookeeper** (Agent seit Jan./Feb. 2026) | Echte B-Rep-Teile mit Feature-Baum und Parametern; eigene Sprache KCL und eigener Kern | Nutzer wechselt frei zwischen Klicken und Code; der Agent kennt die **Auswahl**, baut **Schritt für Schritt** statt in einem Wurf, erzeugt **Varianten** auf Wunsch, macht Design-Reviews. Gleiche Werkzeuge per MCP für fremde Agenten | [Z1], [Z2] |
| **AdamCAD / CADAM** | Text **und Bild** → OpenSCAD im Browser (WASM); BOSL/BOSL2; Export STL/SCAD/DXF; GPL-3.0, 5,5k Sterne | Das Modell zieht die Maße als **Regler** heraus; Regler ändern das SCAD lokal **ohne neuen KI-Aufruf**; Folge-Prompts für Größeres | [A1], [A3] |
| **Adam AI für Onshape** (App Store, März 2026, offene Beta) | Erzeugt keine Geometrie, **räumt auf**: feste Zahlen werden benannte Variablen, Features bekommen sprechende Namen, doppelte Features werden zusammengelegt | Nutzer modelliert, KI macht danach das Modell änderbar | [A2] |
| **Backflip AI** | Mesh/Scan (Aug. 2026), **Zeichnung** und **Foto** (Sept. 2026) → parametrisches CAD mit Extrusion/Revolve/Muster; Fusion-Add-in | „Fast mode“ liefert **vier Vorschläge** zur Wahl, „thinking mode“ einen; Nutzer kann **bekannte Maße** mitgeben. Test: Foto eines Flaschenöffners → Modell nach knapp 10 min; Add-in baute ein Teil nur teilweise nach | [B1], [B2] |
| **Leo AI** | Ingenieur-Copilot: Rechnungen, Teilesuche; seit März 2026 **ganze Baugruppen aus Text**, bevorzugt aus dem eigenen Teilelager | KI rechnet und sucht Normteile, baut daraus die Baugruppe | [L1] |
| **Autodesk Fusion – Autodesk Assistant** (März 2026) | **Text-zu-Befehl** mit erhaltenem Verlauf: „Box mit Maßen“, „Rundung an scharfe Kanten“, „gewähltes Profil extrudieren“, Volumen abfragen | Angedocktes Panel rechts; Autodesk empfiehlt, den Assistenten **erst Schritte vorschlagen** zu lassen; Text-zu-Geometrie („Luftfritteuse“) noch als Konzept | [F1], [F3] |
| **Fusion AutoConstrain** (seit Feb. 2025, API Jan. 2026) | KI schlägt Bemaßung/Bedingungen für eine Skizze vor, bis sie voll bestimmt ist | **Mehrere Vorschläge** als Kacheln, „Generate More“, einzelne Bedingungen löschen → „Refresh“ füllt neu | [F2] |
| **Onshape AI Advisor** (in der App seit Okt. 2025) | Hilfe-KI auf Basis der Onshape-Lernunterlagen | Erklärt und berät, **ohne Zugriff auf die Modelldaten** und ohne zu bauen | [O1] |
| **Layerling** (Sept. 2026) | Kostenlose Tinkercad-Alternative im Browser für druckbare Teile, ohne Konto, Export STL/OBJ/STEP | **MCP-Server**: Claude oder Codex arbeiten direkt im Editor, während der Nutzer zuschaut – und selbst weiterklickt | [Y1] |

### Manuelle und hybride Bearbeitung

| Tool | Was es gut macht | Mensch-KI | Quelle |
|---|---|---|---|
| **Shapr3D** (26.220 vom 25.11.2026) | Direktes + parametrisches Modellieren; neu: **Grundkörper-Menü** (Box, Kugel, Zylinder, Kegel), **Parameter Cards** (Tool aktivieren → wichtigste Maße als Regler direkt im Bild, alles landet im Verlauf, alter Schritt öffnet mit derselben Karte), Gewinde **für 3D-Druck** (90°-Profil, Spiel, Auslauffase), Schale mit runden Ecken, direkter Export an Bambu Studio/OrcaSlicer (26.161), Mehrfarb-Übergabe an Slicer (26.170) | keine KI | [S1], [S2] |
| **Plasticity** (2026.2, Okt. 2026) | Direktes Bearbeiten auf Parasolid; neu **Assets**: Bauteile als Bibliothek, per Drag ins Bild, Platzieren startet automatisch; „live constraints“ (nur Studio) | keine KI | [P1] |
| **Onshape Move Face** | Flächen verschieben, drehen, versetzen; „besonders praktisch ohne Verlauf, also bei **Importteilen**“; angrenzende Rundungen neu anlegen | keine KI | [O2] |
| **Tinkercad** (Neuerungen Ende 2025) | Klötzchenprinzip: Körper + Lochkörper gruppieren; neu **Schnittmenge-Gruppen**, glatte Kurven, Skizzen-Arbeitsbereich mit Drehen | keine KI | [T1] |

### Parametrik-Plattformen

| Tool | Was es gut macht | Mensch-KI | Quelle |
|---|---|---|---|
| **OpenSCAD Customizer** (auch Grundlage des Thingiverse-Customizers) | Kommentar-Syntax macht aus Variablen **Regler, Auswahllisten, Häkchen, Reiter**; **Voreinstellungen** als JSON speichern | Autor legt Bereiche fest, Nutzer dreht nur | [C1] |
| **MakerWorld Parametric Model Maker** | OpenSCAD in der Website, „Customize“-Knopf an Modellen; Fusion-Dateien mit markierten Parametern (seit Juni 2025) | Nutzerwünsche im Forum: Parameter-**Voreinstellungen**, Auto-Aktualisieren statt „Generate“, Farben im 3MF, mehr Schriften, negative Werte | [M1], [M2], [M3] |

Thingiverse selbst (`thingiverse.com/customizer`) ließ sich ohne JavaScript nicht lesen; beschrieben ist es über die
OpenSCAD-Doku, die auf die Thingiverse-Kompatibilität verweist [C1].

### Nutzerstimmen

Gesammelt aus Hacker News und Reddit (nur gelesen); Zitate wörtlich, die ersten drei am 04.12.2026 über die HN-API
gegengeprüft. Zu Zoo, Backflip, Leo AI und dem Fusion Assistant fanden sich kaum echte Nutzerberichte; Bambu-Forum,
r/cad und r/fusion360 sind nicht durchsucht.

| Befund | Zitat | Quelle |
|---|---|---|
| Regler statt Neu-Generieren, wenn es fast passt | „let me tweak, that's way better than regenerating.“ | [HN 48579777](https://news.ycombinator.com/item?id=48579777), 18.06.2026 |
| Text kann Stellen am Modell nicht eindeutig benennen – Klicken schon | „How do you know which end of the bracket I mean“ | [HN 48578393](https://news.ycombinator.com/item?id=48578393), 17.06.2026 |
| KI gut mit vollen Maßen, schlecht beim Raten | „Claude does well if you can provide all dimensions.“ | [HN 48237936](https://news.ycombinator.com/item?id=48237936), 22.05.2026 |
| Kleine Nachbesserungen per Prompt scheitern oft | „very difficult to make even minor tweaks“ | [HN 48244860](https://news.ycombinator.com/item?id=48244860), 23.05.2026 |
| Bestes Laien-Muster: Entwurf, dann fragt die KI gezielt nach Messschieber-Maßen | „it pointed to what it wanted me to measure with my calipers“ | [r/functionalprint](https://www.reddit.com/r/functionalprint/comments/1x9h2np/used_ai_to_create_a_complex_replacement_part_for/), 18.10.2026 |
| Profis bemaßen lieber selbst als zu prompten | „takes longer for me to come up with an accurate written prompt“ | [HN 47979374](https://news.ycombinator.com/item?id=47979374), 01.05.2026 |
| Lücke zwischen Tinkercad und Fusion | „a 3-D modeler halfway between TinkerCAD and fusion“ | [r/3Dprinting](https://www.reddit.com/r/3Dprinting/comments/1qxph2f/still_cant_decide_on_which_modeling_software_to/), 06.02.2026 |
| Ziehen statt Zahlen tippen (visueller OpenSCAD-Editor, 119 Punkte) | „Being able to just drag something rather than having to mess with numbers“ | [r/openscad](https://www.reddit.com/r/openscad/comments/1tawj0o/im_building_a_visual_editor_for_openscad_with/), 12.05.2026 |
| Parameter dürfen das Modell nicht zerschießen (MakerWorld) | – | [r/BambuLab](https://www.reddit.com/r/BambuLab/comments/1srhju1/help_makerworlds_parametric_model_maker/), 21.04.2026 |

Einordnung für PartBuddy: Regler, Zeigen statt Beschreiben und „erst fragen, dann bauen“ hat PartBuddy schon – das
bestätigt die Richtung. Neu gegenüber heute ist der Wunsch nach einem Werkzeug **zwischen Tinkercad und Fusion**, mit
dem man selbst Körper anlegt und zieht: genau die Lücke aus Abschnitt 0. Gegenwind: große 3D-Druck-Subs löschen
KI-Beiträge teils automatisch (laut Recherche-Agent, nicht einzeln belegt) – relevant fürs Marketing, nicht für Features.

### Was sich durchzieht

1. **Die KI baut, der Mensch justiert – ohne neuen KI-Aufruf.** CADAM-Regler, Shapr3D Parameter Cards, OpenSCAD
   Customizer: Feinarbeit läuft lokal und sofort. PartBuddy hat das mit Tabelle, Reglern und Maßfeld schon weitgehend.
2. **Auswahl ist der Kontext.** Zookeeper, Fusion Assistant und PartBuddy („Point at a face“) arbeiten auf der Auswahl.
3. **Mehrere Vorschläge statt einem.** Backflip (4 Varianten), AutoConstrain (Kacheln, „Generate More“), Zookeeper (Varianten).
4. **Erstellen beginnt bei Grundkörpern und Skizzen.** Selbst Shapr3D hat 2026 ein Grundkörper-Menü nachgerüstet;
   Tinkercad und Layerling leben davon.
5. **Direktes Bearbeiten für Importteile.** Onshape Move Face und Backflip zielen auf Teile ohne Verlauf.

## 2. Gerankte Ideen (Nutzen ÷ Aufwand, Schwerpunkt „selbst gestalten oder bearbeiten“)

Aufwand: S = bis 1 PR, M = 2–4 PRs, L = mehr. Markierungen: **Slicer-Gebiet**, **deckt sich mit …**.

### 1. Grundkörper anlegen: Quader, Zylinder, Kugel, Kegel per Klick
- **Nutzen:** Der Nutzer kann ein Teil ohne Assistent beginnen oder einen Körper ergänzen (Fuß, Steg, Distanzhülse) – die größte Lücke.
- **Inspiriert von:** Shapr3D Grundkörper-Menü (26.220), Tinkercad, Layerling.
- **Aufwand:** M. **Andocken:** neue Aktionsarten in `renderer/src/viewer/actionKinds.ts` (heute nur `fillet|chamfer|extrude|hole|shell`), Befehle in `main/solidcraft/actions.ts` `commandOf` (`solid.box`, `solid.cylinder`, `solid.sphere`, `solid.cone` nutzt PartBuddy schon), Maße über `DimensionHud.tsx`; ohne Auswahl auf dem Raster, mit Auswahl auf der gewählten ebenen Fläche (vereint mit dem Körper).
- **Gegenargument:** Klötzchenbau erzeugt Teile ohne Absicht; ein Quader mit festen Zahlen ist schlechter änderbar als das, was der Assistent baut. Abhilfe: jeder Grundkörper bekommt sofort benannte Parameter (`Länge`, `Breite` …), damit Tabelle und Maßfeld greifen. Die Druckprüfung läuft ohnehin nach jeder Änderung.

### 2. Körper verschieben, drehen, ausrichten und kombinieren
- **Nutzen:** Der Nutzer ordnet Teile selbst an (Deckel neben das Gehäuse, Steg an die Wand) und kann vereinen, abziehen oder schneiden – Grundlage jedes eigenen Gestaltens.
- **Inspiriert von:** Tinkercad (Gruppieren, Lochkörper, Schnittmenge-Gruppen), Shapr3D Align, Plasticity Project Align.
- **Aufwand:** M. **Andocken:** Verschiebe-Griff im `viewer/Viewer.tsx` – nicht selbst zeichnen, sondern `TransformControls`/`PivotControls` aus drei/three (MIT) nehmen (globale Regel „Grafiken nie selbst zeichnen“); beim Loslassen `solid.move`/`solid.align`, Kombinieren über `solid.combine`; neue Aktionen in `actionKinds.ts`/`SelectionActions.tsx`.
- **Gegenargument:** Freies Ziehen in 3D ist ungenau; ohne Fang an Flächen/Kanten und Zahleneingabe wird es frustrierend. Mehrere Körper vs. Komponenten (Gelenke, Montagefolge ADR 0026) muss sauber bleiben – Verschieben darf keine Gelenke brechen.

### 3. Spiegeln und Muster an der Auswahl
- **Nutzen:** Vier Füße, zwölf Lüftungsschlitze oder die zweite Gehäusehälfte entstehen mit einem Klick statt mit einer Chatnachricht.
- **Inspiriert von:** Shapr3D, Tinkercad; SolidCraft hat `solid.mirror`, `solid.pattern`, `sketch.pattern`.
- **Aufwand:** S–M. **Andocken:** `actionKinds.ts` (`actionsFor` um `mirror`/`pattern` für Körper und Flächen), `actions.ts` `commandOf`, Anzahl/Abstand über `DimensionHud.tsx`.
- **Gegenargument:** Muster auf Funktionsblöcke (Schraubdom mit Gewinde) sind heikel, weil die Blöcke eigene Prüfungen haben (Wandstärke, Mutterntasche); ein gespiegelter Block muss dieselben Prüfungen erneut durchlaufen.

### 4. Fläche verschieben, neigen oder versetzen – auch ohne Parameter
- **Nutzen:** Importteile (STEP vom Hersteller) und Teile ohne passenden Parameter lassen sich direkt anpassen: Bohrung weiter, Wand dicker, Fläche 5° neigen.
- **Inspiriert von:** Onshape Move Face („besonders praktisch ohne Verlauf, also bei Importteilen“), Shapr3D/Plasticity Direct Edit.
- **Aufwand:** M. **Andocken:** `viewer/DimensionArrow.tsx` (Zieh-Pfeil existiert, heute nur für parametergetriebene Maße), `actions.ts` mit `solid.transform_face`/`solid.offset_face`; Vorschau über den vorhandenen Probe-Weg (`designProbeParameter`/`ActionPreview`).
- **Gegenargument:** Onshape-Nutzer berichten, dass Rundungen an der bewegten Fläche kollabieren oder Kanten „verschwinden“ [O3]; das Verhalten von SolidCraft dafür ist ungeprüft. Vorher mit den NIST-Importteilen aus dem Repair-Vorhaben messen. **Deckt sich teilweise mit Vorhaben `bewegung` (Nebenpunkt „Maßfeld an Kanten ausbauen“, geparkt).**

### 5. Werte eines früheren Schritts ändern („Schritt-Karte“)
- **Nutzen:** Der Nutzer klickt in der Zeitleiste auf „Rundung 3“ und ändert den Radius, ohne alles danach neu bauen zu lassen oder den Assistenten zu fragen.
- **Inspiriert von:** Shapr3D Parameter Cards („Jump back into a step from ten edits ago, and the same card … are waiting“), Fusion/Onshape-Verlauf.
- **Aufwand:** M. **Andocken:** `shell/Timeline.tsx`, `shared/contract.ts` `timelineCommandSchema` (heute nur `rollTo`, `suppress`) um eine Aktion „redefine“ erweitern; SolidCraft liefert `feature.definition`, `sketch.redefine`, `sketch.edit`.
- **Gegenargument:** Spätere Schritte können auf geänderte Flächen verweisen und brechen (siehe R0: solidcore benennt Flächen anders). Für Werte, die schon Parameter sind, bringt es nichts Neues – der Mehrwert liegt bei festen Zahlen in Assistenten-Schritten. Darum sinnvoll erst nach Idee 6.

### 6. „Aufräumen“ nach jedem Bau: feste Zahlen werden benannte Parameter
- **Nutzen:** Alles, was der Assistent gebaut hat, ist danach über Tabelle, Regler und Maßfeld selbst änderbar – die vorhandenen Bearbeitungswerkzeuge greifen öfter.
- **Inspiriert von:** Adam AI für Onshape (Zahlen → Variablen, Features umbenennen).
- **Aufwand:** S–M. **Andocken:** Regel im Assistenten-Prompt (`main/agents/assistant.ts`, Regelwerk F13/`printNote`) plus eine Nachprüfung in `main/agents/review.ts`, die Schritte mit festen Maßen zählt und dem Modell zurückmeldet; Bereichsangabe `[min..max]` wie in `parameterRange.ts` gleich mitliefern lassen.
- **Gegenargument:** Mehr Parameter machen die Tabelle unübersichtlich; der Assistent soll nur die maßgebenden benennen (Favoriten gibt es schon). Kostet Tokens pro Bau. **Deckt sich mit Vorhaben `assistent-qualitaet` (aktiv).**

### 7. „Zeig mir, wie ich das selbst mache“
- **Nutzen:** Bei kleinen, eindeutigen Wünschen („Kante 2 mm runden“) antwortet der Assistent mit dem Klickweg oder führt die passende Direktaktion als Knopf vor, statt selbst zu bauen – der Nutzer lernt die eigenen Werkzeuge kennen, spart Tokens.
- **Inspiriert von:** Onshape AI Advisor (berät, baut nicht), Fusion Assistant (Text-zu-Befehl).
- **Aufwand:** S. **Andocken:** `renderer/src/assistant/localCommand.ts` (lokale Befehle ohne Modell gibt es schon für Rückgängig, Ansicht, Export – um „runden/fasen <n> mm“ an der aktuellen Auswahl erweitern), Hinweis im Prompt.
- **Gegenargument:** Nutzer, die bewusst den Assistenten fragen, wollen vielleicht nicht belehrt werden; ein Parser für freie Sprache wird schnell zur Fehlerquelle. Nur ganz enge Muster lokal ausführen.

### 8. Skizze direkt zum Körper machen (Extrudieren/Drehen ohne Assistent)
- **Nutzen:** Wer schon ein bemaßtes Rechteck oder Profil auf dem Skizzenblatt hat, bekommt sofort einen Körper und kann danach selbst oder mit dem Assistenten weitermachen.
- **Inspiriert von:** Tinkercad Skizzen-Arbeitsbereich mit Revolve, Shapr3D, Fusion AutoConstrain (KI ergänzt fehlende Bemaßung – SolidCraft hat `sketch.finish_auto_constrain`).
- **Aufwand:** M–L. **Andocken:** `assistant/sketchModel.ts` (Elemente liegen schon als Liste mit Maßen vor) → `sketch.create`/`sketch.line`/`sketch.circle`/`sketch.arc`/`sketch.dimension` → `solid.extrude`/`solid.revolve` in `main/solidcraft/actions.ts`.
- **Gegenargument:** **Widerspricht der Entscheidung F9 vom 06.11.2026** („without becoming a second CAD sketcher“). Das Skizzenblatt kennt keine Lage im Raum (nur Vorne/Oben/Seite), keine Bedingungen, Freihand-Striche sind kein Profil. Nur mit Manuels Freigabe angehen.

### 9. Parameter-Voreinstellungen („Klein / Mittel / Groß“)
- **Nutzen:** Der Nutzer speichert Wertesätze und wechselt zwischen ihnen, etwa für dieselbe Dose in drei Größen.
- **Inspiriert von:** OpenSCAD Customizer Presets (JSON), Onshape Variable Studios mit Konfigurationen, Wunsch im MakerWorld-Forum.
- **Aufwand:** S–M. **Andocken:** `shell/ParametersSection.tsx`, Speicherung im Projekt neben `sketches/`.
- **Gegenargument:** **Deckt sich mit dem am 05.11.2026 verworfenen Feature „Variants“ (ADR 0021).** Versionen (B5) decken einen Teil ab. Nur aufgreifen, wenn Manuel die Entscheidung neu öffnet.

### 10. Mehrere Entwürfe zur Wahl
- **Nutzen:** Bei vagen Aufträgen sieht der Nutzer zwei bis vier Vorschläge und wählt, statt einen Entwurf mehrfach umbauen zu lassen.
- **Inspiriert von:** Backflip „fast mode“ (vier Vorschläge), AutoConstrain-Kacheln, Zookeeper-Varianten.
- **Aufwand:** L (oder M als Bilder statt 3D). **Andocken:** `main/agents/loop.ts`/`designTool.ts`; billiger als Bildvorschau vor dem Bau.
- **Gegenargument:** Vervielfacht Tokens und Bauzeit (SolidCraft baut nacheinander); das A/B im Vorhaben Entwurfsbild zeigte bei genauem Auftrag kaum Gewinn. **Deckt sich mit Vorhaben `entwurfsbild` (geparkt, nächster Test: vager Auftrag).**

## 3. Anhang: alle weiteren Ideen

| Idee | Nutzen (1 Satz) | Inspiration | Aufwand · Andocken | Gegenargument / Markierung |
|---|---|---|---|---|
| Regler direkt im Bild für Favoriten-Parameter | Die wichtigsten Maße liegen als Regler am Teil, nicht nur in der Tabelle | Shapr3D Parameter Cards, CADAM | S · `viewer/DimensionHud.tsx`, `shell/ParametersSection.tsx` | Großteils vorhanden: Tabelle mit Reglern + Geister-Vorschau und Maßfeld mit Zieh-Pfeil; Gewinn gering |
| Eigene Bauteil-Bibliothek | Einmal gebauten Halter oder Fuß per Drag in neue Projekte ziehen | Plasticity Assets | M · `component.insert_design`, `shell/StructurePanel.tsx` | **Deckt sich mit „Not for now: a personal library of own parts“ (Feature-Katalog)** |
| Technische Zeichnung (DXF) als Skizze einlesen | Vorhandene 2D-Kontur (Laserteil, Platine) wird Grundlage des Teils | Backflip Drawing-to-CAD | S–M · `shell/fileImport.ts`, `sketch.insert_dxf` | Nische; PDF-Zeichnungen gingen nur über den Assistenten (Foto-Weg F6 existiert) |
| Foto mit „bekannten Maßen“ | Nutzer gibt zum Foto 1–2 gemessene Maße an, der Assistent skaliert danach | Backflip Photo-to-CAD (Option „known dimensions“) | S · `assistant/photo.ts`, Skizzenblatt mit Foto-Hintergrund (F10) | Teilweise vorhanden: Bemaßung auf dem Foto-Skizzenblatt geht schon |
| Mesh/STL zu bearbeitbarem CAD | Heruntergeladene STL wird änderbar | Backflip Mesh-to-CAD | L · `main/solidcraft` | Eigenes Fachgebiet, Backflip braucht dafür ein eigenes Modell; **verwandt mit Vorhaben `repair-offene-teile`** |
| Baugruppe aus dem Teilelager | Assistent nimmt bevorzugt vorhandene Normteile (Schrauben, Lager) | Leo AI („Prioritize using parts from my inventory“) | M · `main/solidcraft/standardParts.ts` | Normteile gibt es schon; ein „Lager“ des Nutzers ist neu und braucht Pflege |
| MCP-Server für PartBuddy | Claude Desktop oder Codex steuern PartBuddy von außen, Nutzer schaut zu | Layerling, Zoo MCP | M · `main/agents/` (ACP/Gate-Proxy) | Hilft nicht beim Selbst-Gestalten; Sicherheitsfläche wächst |
| Mehrfachauswahl im laufenden Werkzeug ergänzen | Vergessene Kante in die laufende Rundung aufnehmen | Shapr3D Selection improvements | S · `viewer/SelectionActions.tsx` | Prüfen, ob es schon geht |
| Gewinde-Spiel für 3D-Druck sichtbar einstellen | Nutzer stellt Spiel und Auslauffase selbst ein | Shapr3D 26.220 Thread | S · `viewer/BlockPanel.tsx` | Werte kommen heute aus dem Materialprofil (F14) – eher Anzeige als neue Funktion |
| Schnittmenge als Gestaltungsmittel | Zwei Körper überschneiden → nur der gemeinsame Teil bleibt | Tinkercad Intersect Groups | S (mit Idee 2) · `solid.combine` | Teil von Idee 2 |
| Plan mit Go/Ändern/Abbrechen vor großen Bauten | Nutzer sieht und ändert die Schritte vor dem Bau | Fusion Assistant („propose steps before it acts“), Zookeeper | – | **Vorhanden (ADR 0019)** |
| Assistent kennt die Auswahl | Anfrage bezieht sich auf die gewählte Fläche/Kante | Zookeeper, Fusion Assistant | – | **Vorhanden** („Point at a face or edge“) |
| Direkter Export an Bambu Studio/Orca | Ohne Umweg in den Slicer | Shapr3D 26.161 | – | **Vorhanden (B8)**; **Slicer-Gebiet** bei allem darüber hinaus (Mehrfarb-Zuordnung, Ausrichtung) |
| Farben je Körper in die 3MF | Mehrfarbdruck ohne Nacharbeit im Slicer | MakerWorld-Forum, Shapr3D 26.170 | S–M · Export | **Slicer-Gebiet** (Farbzuordnung ist Slicer-Arbeit), nur prüfen, ob Körperfarben schon mitgehen |
| Krümmungsanalyse | Unschöne Übergänge sichtbar machen | Shapr3D Curvature combs, Plasticity | M · Viewer-Shader | Für FDM-Funktionsteile kaum relevant; eigene Grafik wäre selbst gezeichnet |

## 4. Quellen (alle abgerufen am 04.12.2026)

- [Z1] Zoo: „Zookeeper: The Conversational CAD Agent For Parametric Modeling“, 05.02.2026 – https://zoo.dev/research/zookeeper
- [Z2] Zoo-Doku „Zookeeper“ – https://zoo.dev/docs/zoo-design-studio/zookeeper (angefragt als …/text-to-cad, umgeleitet)
- [A1] GitHub Adam-CAD/CADAM, README – https://github.com/Adam-CAD/CADAM
- [A2] Onshape-Blog „Onshape App Store Adds Adam AI“, 04.03.2026 – https://onshape.com/en/blog/adam-ai-app-store-cad-co-pilot
- [A3] Suchergebnis-Zusammenfassung zu CADAM-Reglern (themenonlab.blog, ai-tldr.dev; nur über Suche, nicht einzeln abgerufen) – https://themenonlab.blog/blog/cadam-text-to-cad-browser-claude-webassembly
- [B1] Autodesk-Blog „Backflip AI Add-In“, 19.08.2026 – https://www.autodesk.com/products/fusion-360/blog/backflip-add-in-autodesk-fusion/
- [B2] engineering.com „Welcome to the vibe-CAD era“, 30.09.2026 – https://www.engineering.com/welcome-to-the-vibe-cad-era/
- [L1] engineering.com „Leo AI can now generate full CAD assemblies“, 31.03.2026 – https://www.engineering.com/leo-ai-can-now-generate-full-cad-assemblies/
- [F1] Autodesk-Blog „Autodesk Assistant Enters a New Era“, 17.03.2026 – https://www.autodesk.com/products/fusion-360/blog/autodesk-assistant-enters-a-new-era/
- [F2] Autodesk-Blog „AutoConstrain for Fusion is here!“, 11.02.2025 – https://www.autodesk.com/products/fusion-360/blog/autoconstrain-for-fusion-is-here/
- [F3] Übersicht „Best AI CAD Tools and Text-to-CAD (October 2026)“ – https://www.llms.blog/posts/best-ai-cad-tools
- [O1] Onshape „What’s New: AI Advisor in Onshape …“, 10.10.2025 – https://www.onshape.com/en/resource-center/what-is-new/ai-advisor-configurable-variable-studios-simulation
- [O2] Onshape Tech Tip „Using the Move Face Feature“, 03.02.2026 – https://www.onshape.com/en/resource-center/tech-tips/using-move-face-feature
- [O3] Onshape-Forum „fillets and moving faces“ (nur über Suche) – https://forum.onshape.com/discussion/13750/fillets-and-moving-faces
- [Y1] All3DP „Meet Layerling, the free Tinkercad alternative Claude can drive“, 21.09.2026 – https://all3dp.com/6/meet-layerling-the-free-tinkercad-alternative-claude-can-drive/
- [S1] Shapr3D Changelog (aktualisiert 25.11.2026, Version 26.220) – https://support.shapr3d.com/hc/en-us/articles/7536511116188-Changelog
- [S2] Shapr3D „Meet Parameter Cards“, 28.09.2026 – https://www.shapr3d.com/content-library/how-parameter-cards-will-help-you-design-better
- [P1] Digital Production „Plasticity 2026.2 Gets Its Parts Together“, 21.10.2026 – https://digitalproduction.com/2026/10/21/plasticity-2026-2/
- [T1] Hackaday „A Quick Primer on Tinkercad’s New Features“, 18.11.2025 – https://hackaday.com/2025/11/18/a-quick-primer-on-tinkercads-new-features/
- [C1] OpenSCAD User Manual „Customizer“ (Wikibooks) – https://en.wikibooks.org/wiki/OpenSCAD_User_Manual/Customizer
- [M1] All3DP „Bambu Lab’s ‘Parametric Model Maker’ Brings OpenSCAD to MakerWorld“, 13.05.2024 – https://all3dp.com/4/bambu-labs-parametric-model-maker-brings-openscad-to-makerworld/
- [M2] Bambu-Forum „Parametric Model Maker Review and Feedback“ (Beitragsdatum im Abruf nicht sichtbar) – https://forum.bambulab.com/t/parametric-model-maker-review-and-feedback/75758
- [M3] Suchergebnis-Zusammenfassung zu MakerWorld (Fusion-Parameter seit Juni 2025; nur über Suche) – https://forum.bambulab.com/t/create-customizable-models-on-maker-world-using-parametric-model-maker/156334
