# UI 2027 – 3D-Viewport: Audit und Ausgangsbasis

Teil 1 aus dem Code (Funktionen, Technik, Lücken, Umbau-Risiken), Teil 2 die gemessene Ausgangsbasis auf diesem Rechner. Zielbild und Budgets: [konzept.md](konzept.md#13-viewport-zielbild), Verfahren und Referenzen: [referenzen.md](referenzen.md#teil-b-3d-viewport).

# Teil 1: Funktionen und Technik


Stand: `main` 1cdd26f6 (04.12.2026). Nur aus dem Code gelesen, nichts gestartet. three 0.187.0,
@react-three/fiber 9.8.2, drei 10.7.9, three-mesh-bvh 0.9.18, Electron 45.3.2.
Die Overlay-Bedienelemente (Leisten, Dock, Panels) inventarisiert ein eigenes Teil; hier stehen sie nur, soweit
eine Funktion an ihnen hängt.

Pfadkürzel: `V/` = `apps/desktop/src/renderer/src/viewer/`, `R/` = `apps/desktop/src/renderer/src/`,
`G/` = `packages/geometry/src/`, `E/` = `apps/desktop/e2e/`, `T/` = `apps/desktop/test/`.
Farben: Token hell / dunkel aus `packages/design-tokens/src/tokens.css:166-201, 243-263`.

---

## Funktionen von heute

### 1. Kamera und Navigation
- **Was:** drei `CameraControls` (camera-controls) mit `dollyToCursor`; beim Drücken setzt `CursorNavigation` den
  Drehpunkt auf den Modellpunkt unter dem Cursor (Onshape/Fusion-Art), leerer Raum behält den letzten Drehpunkt.
  `V/Viewer.tsx:838-871`, `:1174`.
- **Finden:** direkt im Bild. Maus: links drehen, rechts schieben, Rad zoomt zum Cursor, Mitte = Dolly
  (camera-controls-Standard, im Code nirgends umbelegt: kein `mouseButtons`/`touches`). Tasten: keine zum Drehen/Schieben.
- **Güte:** Touchpad hat keinen eigenen Zweig: Chromium liefert Zwei-Finger-Wischen und Pinch als `wheel` → beides
  zoomt; Schieben nur per Rechts-Ziehen. Drehpunkt-Wechsel nur in Ruhe (`controls.active`, `:851`). Jede Bewegung
  meldet `regress()` → `AdaptiveDpr` senkt kurz die Auflösung (`:861-864`). Kein Trägheits-/Geschwindigkeits-Setting.
- **Aussehen:** Kamerafahrten gleiten, unter „Bewegung reduzieren“ sofort (`animateCamera`, `V/ViewCube.tsx:10-12`).
  Sichtfeld 32°, near 0,5 / far 5000 mm (`V/Viewer.tsx:60, 914`), Z oben (`:54`).

### 2. ViewCube
- **Was:** HTML-Würfel nach Bentleys iTwin.js CubeNavigationAid (MIT), 6 Flächen × 3×3 Zellen (Fläche, Kante, Ecke =
  26 Richtungen); Klick dreht die Ansicht um das aktuelle Ziel, Abstand bleibt. `V/ViewCube.tsx:93-146`,
  Geometrie `V/navCube.ts`, Kopplung pro Frame `ViewCubeSync` (`:64-77`).
- **Finden:** immer sichtbar oben rechts (72 px Würfel in 104 px Box). Nur die Flächenmitten sind per Tab erreichbar.
- **Güte:** `shortcut:` kein Ziehen am Würfel, keine 90°-Drehpfeile, kein Home (`V/ViewCube.tsx:20-21`). Audit B-21
  (kleine/verzerrte Labels) mit 72 px und `text-md` angegangen.
- **Aussehen:** Verlauf `surface-raised → surface-sunken`, 1-px-Rand `border-strong`, Hover `accent/35`, Systemschrift.

### 3. Achsenkreuz und Ursprungsachsen
- **Was:** drei `GizmoHelper` + `GizmoViewport` unten links (nur positive Achsen, nicht klickbar); dazu rote X- und
  grüne Y-Linie durch den Ursprung auf dem Boden. `V/Viewer.tsx:1186-1190`, `:376-383`.
- **Finden:** immer sichtbar.
- **Güte:** `GizmoHelper` übernimmt mit `renderPriority={1}` das Zeichnen der ganzen Szene (zweiter Render-Durchgang).
- **Aussehen:** Achsfarben `--cs-viewer-axis-x/y/z` (#d24545/#3c9a4c/#3f6fd6), Beschriftung weiß, Maßstab 40,
  Ursprungslinien 1 px, Deckkraft 0,45, Länge = Raster-Ausblendradius.

### 4. Standardansichten, Einpassen, automatisches Rahmen
- **Was:** Iso/Vorne/Hinten/Rechts/Links/Oben/Unten, Alles einpassen, Auswahl einpassen (mind. 12 mm Umgebung).
  Beim Öffnen eines Dokuments rahmt `FrameDesign` und rahmt nach, solange das Teil wächst/schrumpft
  (`needsReframe`: > 5 % hinaus oder < 40 % Radius), bis der Nutzer die Kamera bewegt.
  `V/Viewer.tsx:708-831`, `V/framing.ts:12-18`, `V/camera.ts:14-22, 47-88`.
- **Finden:** Knöpfe Fit/Auswahl/Iso in der Ansichtsleiste; Tasten `F`, `Shift+F`, `0`, `1` vorne, `3` rechts,
  `7` oben, `Ctrl+1/3/7` Gegenseite (Blender-Ziffernblock, `V/ViewTools.tsx:37-39, 279-311`); Chat-Befehl
  „Ansicht von oben“ (`:314-323`); ViewCube.
- **Güte:** Der Kommentar `V/ViewTools.tsx:328` nennt „Tasten 1–9“, belegt sind nur 1/3/7/0. Auswahl-Einpassen
  nutzt eine Kugel, damit die Blickrichtung bleibt (`V/Viewer.tsx:823-825`).
- **Aussehen:** animierte Fahrt, Fokusversatz wird zurückgesetzt (`centrePivot`, `:762-764`).

### 5. Kamera folgt Änderungen / Fokus auf Befund
- **Was:** Optional fährt die Kamera nach jedem Schritt auf die geänderten Flächen (mind. 40-mm-Umgebung,
  `FollowChanges`, `V/Viewer.tsx:919-936`); ein Druckprüfungs-Befund, ein Strukturbaum-Fokus oder ein Gelenk-Stopp
  fährt auf eine Box (mind. 30 mm, `FocusRequest`, `:939-954`).
- **Finden:** Schalter im Änderungs-Chip (`V/LiveBar.tsx`), Klick auf Befund im Prüf-Chip der Statusleiste
  (`R/print/PrintCheckChip.tsx:134-183`), Fokus im Strukturbaum.
- **Güte:** `fitToBox` mit 12 px Polster; folgt nur bei eingeschaltetem Schalter.

### 6. Projektion perspektivisch / orthografisch
- **Was:** Wechsel tauscht die Kamera (`makeDefault`), Position/Ziel bleiben, der Ortho-Zoom wird aus dem
  Perspektiv-Abstand berechnet, so bleibt die Bildgröße gleich. `V/Viewer.tsx:880-916`.
- **Finden:** Knopf in der Ansichtsleiste, Taste `5`.
- **Güte:** Zustand nur im Speicher (`R/state/store.ts:297`), nicht in den Einstellungen; Ortho near/far ±10 000 mm.

### 7. Darstellungsarten
- **Was:** fünf Arten: schattiert mit Kanten (Standard), schattiert, verdeckte Kanten gestrichelt, Röntgen (30 %),
  Drahtmodell. `V/ViewTools.tsx:56-105`, Zeichnung `V/Viewer.tsx:241-271`.
- **Finden:** Menü „Darstellung“ (1 Klick + Wahl), `Shift+1…5`.
- **Güte:** Röntgen: transparent ohne Tiefenschreiben und ohne Sortierung → Überlagerungsfehler bei mehreren Körpern
  möglich; Kanten dort nur 1-px-`lineBasic`. Drahtmodell blendet Flächen aus, sie bleiben pickbar. Verdeckte Kanten
  über `depthFunc: GreaterDepth` (`:324-339`). Nicht gespeichert. *(Stand vor B7, siehe „Nach B7“ am Ende.)*
- **Aussehen:** Kanten `--cs-viewer-edge` (#1f2328 / #0c0e10) 1,6 px × Linienmaßstab, verdeckte Kanten
  `--cs-viewer-hidden-edge` gestrichelt, 70 % Deckkraft, Strichlänge nach Teilegröße (0,4–8 mm).

### 8. Silhouetten und Kanten
- **Was:** B-rep-Kanten als dicke Linien (drei `Line` → `LineSegments2`, `V/Viewer.tsx:369-373`); Umrisse gekrümmter
  Flächen per „Inverted Hull“: Rückseiten um feste Pixelzahl entlang der Normalen nach außen geschoben, ein Draw Call
  je Körper (`V/silhouette.ts`, `V/Viewer.tsx:342-366`).
- **Finden:** in „schattiert mit Kanten“ und „verdeckte Kanten“, nicht bei Schnitt.
- **Güte:** Linienbreite schrumpft mit der Teilegröße auf dem Schirm (0,5–1,0 ab 220 px Radius, `V/framing.ts:36-38`,
  `LineScale` `V/Viewer.tsx:1010-1024`). Glatte Zylindernähte werden ausgelassen (`G/renderMesh.ts:53-57`).
  Mit Schnitt fallen Silhouette und dicke Kanten weg (1-px-Linien, `:263-271`). drei `Outlines` ist laut
  `docs/engineering-notes.md:140` unbrauchbar.
- **Aussehen:** Silhouette 1,4 px, Farbe wie Kanten; im Baum gewählter Körper: Kanten in Auswahlfarbe, 2,5 px,
  Silhouette 1,6-fach.

### 9. Picking, Hover, Auswahl
- **Was:** Ecke (8 px) vor Kante (6 px) im Bildschirmraum, dann Fläche per BVH-Raycast; verdeckte Ecken/Kanten
  werden per Strahl verworfen, bei Schnitt die weggeschnittene Seite. `V/Viewer.tsx:453-582`, `V/picking.ts`.
- **Finden:** Hover beim Überfahren, Klick wählt, `Ctrl/Shift/Cmd`+Klick ergänzt/entfernt, `Alt`+Klick wählt genau
  die Fläche/Kante (auch auf Logos), `Esc` oder Klick ins Leere leert. Ziehen > 4 px ist Drehen, kein Klick.
- **Güte:** Hover läuft je Animationsframe. *Bis B4* projizierte er **alle** B-rep-Ecken und **alle** Kantensegmente
  aller Körper in JS, und jede Hover-Änderung baute in **jedem** Körper den ganzen Farbpuffer neu (Puffer-Upload aller
  Körper je Frame der 120-ms-Überblendung). *Seit B4:* Ecken/Kanten kommen aus einem BVH je Körper
  (`PointsBVH`/`LineSegmentsBVH` aus three-mesh-bvh, lazy beim ersten Hover), abgefragt mit einem kleinen Frustum um den
  Zeiger (`pickFrustum`, `nearVertices`/`nearSegments`); der Test je Ecke/Segment ist derselbe wie beim Vollscan.
  Hover/Auswahl-Tönung im Vertex-Shader (`V/faceTint.ts`): Byte-Attribut `faceTint` (4 Byte je Ecke: Hover/Auswahl
  zu Beginn und am Ende der Überblendung) und ein Überblend-Uniform; eine Änderung schreibt nur die Ecken der
  betroffenen Flächen und lädt diesen Bereich hoch, nur in den Körpern, deren gehoverte/gewählte Flächen sich ändern. Unit-Tests `T/picking.test.ts` (Vergleich Vollscan ↔ BVH an 1200
  Zufallspositionen auf Gewinde + Rändel), `T/faceTint.test.ts`, `T/camera.test.ts`.
- **Aussehen:** Hover: Fläche 35 % zu `--cs-viewer-hover` (#6f9ce8) getönt, Kante 3 px; Auswahl: Fläche 40 % zu
  `--cs-viewer-selection` (#1f5fd1 / #4d86ec), in sRGB gemischt und vor die Tonkurve gestellt (`selectionFill`), plus 2,5-px-Umriss aus den Randkanten, Kante 3,5 px, Ecke 11-px-Punkt
  ohne Tiefentest. Überblendung 120 ms im Shader (Audit M-12 erledigt), unter `prefers-reduced-motion` sofort.

### 10. Messen
- **Was:** Eine Kreiskante zeigt Radius/Ø (`circleOf`, `V/measure.ts:41-61`, genutzt `V/SelectionInfo.tsx:53`); zwei
  Picks zeigen Abstand und Winkel – sofort lokal (≈) aus dem Spiegel, dann exakt von SolidCraft
  (`MeasureLine`, `V/SelectionActions.tsx:338-372`). Parallele Flächen: Ebene zu Ebene.
- **Finden:** zwei Elemente mit `Ctrl/Shift` wählen → Zeile im Auswahl-Dock. Kein eigenes Messwerkzeug.
- **Güte:** Fang nur Ecke/Kante/Fläche (Pick-Reihenfolge); kein Kantenmitten- oder Kreismittelpunkt-Fang, keine
  Messlinie im Raum, Ergebnis nur als Text. Lokaler Wert nimmt die Klickpunkte, nicht die nächsten Punkte.
  Tests `T/measure.test.ts`.

### 11. Maßlinien (Bemaßung am Modell) und Ziehpfeile
- **Was:** Maße der gewählten bzw. neuesten Funktion, oder alle, als technische Maßlinien mit Hilfslinien und Pfeilen
  konstanter Pixelgröße (`V/DimensionLines.tsx:12-21, 84ff`); Label als drei `Html`, Klick öffnet Feld → Probe in
  SolidCraft als Geisterbild → Enter übernimmt; Formeln gehen an den Assistenten. Ziehpfeil am Feld setzt den Wert
  in mm (Alt: Zehntel). `V/Dimensions.tsx:379-452`, `V/DimensionArrow.tsx:20-91`.
- **Finden:** Knopf „Maße“ + „Alle Maße“ in der Ansichtsleiste, Taste `M`.
- **Güte:** Label-Layout je Frame: Anker hinter dem Teil (Raycast) → ausgeblendet, Überlappung → verschoben oder
  weggelassen, Panels werden ausgespart (`V/Dimensions.tsx:283-376`, Test `T/labelLayout.test.ts`). Nicht platzierbare
  Maße landen im Strukturpanel (`LooseDimensions`, `:459`).
- **Aussehen:** `--cs-viewer-dimension` (#2462d6 / #7fa9f4), Maßlinie 1,25 px, Hilfslinie 1 px bei 65 %, Pfeil 9×6 px.

### 12. Geisterbild-Vorschau (Dock, Parameter, Maße)
- **Was:** Eine Probe von SolidCraft (getaggtes 3MF) wird als halbtransparenter Körper über das Teil gelegt, das Teil
  blendet ab. `Ghost` `V/DimensionHud.tsx:35-62`, Gewichte `V/blend.ts`.
- **Güte:** Parsen im Haupt-Thread (`parseTagged3mf` + `toCreasedNormals` in `useMemo`), nicht im Worker; Geometrie
  wird freigegeben.
- **Aussehen:** Auswahlfarbe, Deckkraft 0,85 × 0,5, `depthWrite` aus, `polygonOffset` −1/−4 gegen Flimmern.

### 13. Schnitt
- **Was:** eine Schnittebene entlang X/Y/Z oder an einer gewählten ebenen Fläche, Lage per Schieber oder mm-Feld,
  Seite umkehrbar. Körper per `clippingPlanes`, Innenseite als flache Fläche in Schnittfarbe (Rückseiten-Trick),
  dazu eine halbtransparente Ebenenmarke. `V/section.ts`, `V/ViewTools.tsx:108-215`, `V/Viewer.tsx:256-262, 280-297`.
- **Finden:** Knopf „Schnitt“ in der Ansichtsleiste → Panel darunter. Kein Kürzel.
- **Güte:** keine echte Kappe (offene Schalen, Netzkörper und Innenwände hohler Teile erscheinen falsch in
  Kappenfarbe), keine Schraffur, keine Schnittkontur, nur eine Ebene, kein Griff im 3D. Schließt Explosion,
  Platte und Montage aus (`R/state/store.ts:308`). Schnitt wirft keinen Schatten. Tests `T/section.test.ts`.
- **Aussehen:** `--cs-viewer-section` (#e0915f / #c97a4a), Ebene 10 %, Rahmen 60 %.

### 14. Explosionsansicht
- **Was:** Teile fahren entgegen ihrer Fügerichtung aus der Montagereihenfolge auseinander (Faktor 1,4 je mm
  Eigenmaß + 8 % Lücke, gestapelt je Gruppe); gestrichelte Wege; Kamera rahmt nach dem Schieber nach.
  `V/explode.ts`, `V/motion.tsx:303-321`, `V/Viewer.tsx:300-318`.
- **Finden:** Knopf in der Ansichtsleiste, nur bei > 1 Körper; startet bei 60 %, Schieber im Panel.
- **Güte:** im Explosionszustand keine Auswahl, keine Pins, keine Maße (`moved`, `V/Viewer.tsx:1054, 1144`).
  Reihenfolge aus Box-Heuristik, wenn der Assistent keine liefert (`shortcut:` `V/assemblyOrder.ts:9`).
  Tests `T/explode.test.ts`, `T/assembly.test.ts`.
- **Aussehen:** Wege in Kantenfarbe, 1 px, Strich 2 / Lücke 1,5 mm; Gleiten ~⅓ s (`V/motion.tsx:253-254`).

### 15. Montage-Abspieler
- **Was:** spielt die Montage Schritt für Schritt (1,6 s je Schritt), Kamera folgt dem Schritt, übrige Teile treten
  zurück. `V/AssemblyPlayer.tsx`, `V/motion.tsx:283-345`.
- **Finden:** Knopf „Montage“ (> 1 Körper) → Leiste unten statt Auswahl-Dock; Vor/Zurück, Zeitleiste, Schrittliste.
- **Güte:** Quelle „Assistent“ oder „vorgeschlagen“ wird angezeigt. Keine Auswahl während der Wiedergabe.
- **Aussehen:** inaktive Teile 60 % Richtung Hintergrund (`dimmedTint`), aktiver Schritt `accent-subtle` in der Liste.

### 16. Bewegliche Teile und Videoaufnahme
- **Was:** je Gelenkwert ein Schieber, Abspielen einzeln/nacheinander/gemeinsam, Stopp bei Kollision aus der Prüfung;
  Video der Ansicht per `MediaRecorder` (MP4/H.264, sonst WebM, max. 1920 px, 8 Mbit/s, ≤ 30 s).
  `V/JointPanel.tsx:44-62, 221-250`, `V/recording.ts`, Abgriff `RecordingTap` `V/Viewer.tsx:1033-1038`.
- **Finden:** Knöpfe „Gelenke“ und Abspielen in der Ansichtsleiste (nur mit Gelenken) → Panel; Aufnahme-Knopf darin.
- **Güte:** Video zeigt nur das 3D-Bild ohne Overlays. Leerer Encoder → Fehler statt leerer Datei.

### 17. Verschiebe-Griff
- **Was:** drei `PivotControls` am Mittelpunkt eines im Baum gewählten Körpers; Ziehen bewegt den Körper live, Loslassen
  rastet (1 mm, Alt 0,1 mm, 15°) und baut einen Move in SolidCraft. Felder dazu im Dock (`MoveFields`).
  `V/MoveHandle.tsx:51-116`, `V/movePull.ts`.
- **Finden:** versteckt: nur nach Körper-Wahl **im Strukturbaum**, zusammengebaute Ansicht, Körper ohne Gelenk.
- **Aussehen:** 90 px fest, ohne Tiefentest, drei-Standardfarben mit Annotationen.

### 18. Platzieren auf Flächen (Logo, Block, Bohrung)
- **Was:** quer/hoch ab Flächenmitte in Feldern, Zentrieren-Knöpfe, zwei Ziehpfeile auf dem Teil, Geisterbild.
  `V/facePosition.tsx:46-146`, `V/LogoPanel.tsx:23-30`, `V/BlockPanel.tsx`, `V/DimensionArrow.tsx:27-37`.
- **Finden:** ebene Fläche wählen → Aktion im Dock. Gewähltes Logo zeigt seine Kontur (`LogoOutline`, `V/Viewer.tsx:687`).

### 19. Druckplatte
- **Was:** legt alle Teile auf das Bett des Druckers (Nest-Worker, konvexe Hüllen, Drehungen probiert; passt etwas
  nicht, zweiter Lauf ohne Rand), blättert zwischen Platten, markiert Teile, die nicht passen.
  `V/motion.tsx:128-173, 347-389`, `R/workers/nest.worker.ts`, `V/nesting.ts`, `V/PlateBar.tsx`.
- **Finden:** Segment „Zusammengebaut | Platte“ in der Ansichtsleiste, nur bei > 1 Körper.
- **Güte:** `shortcut:` konvexe Hüllen, nichts schachtelt in Hohlräume (`V/nesting.ts:8`). Kein Raster/Ursprung auf
  der Platte (Audit B-24), Bettmaße als `Html`-Labels. Keine Auswahl auf der Platte. Tests `T/nesting.test.ts`,
  `T/platePieces.test.ts`.
- **Aussehen:** Bett `--cs-viewer-bed`, Rand `--cs-viewer-bed-edge` 1,2 px, Nicht-Passer 60 % zu `--cs-viewer-misfit`.

### 20. Druckfläche
- **Was:** „Auf dieser Fläche drucken“ setzt SolidCrafts `body.print_face`; die Platte legt das Teil darauf.
  `V/PrintFaceButton.tsx`.
- **Finden:** eine ebene Fläche wählen → Knopf im Dock. Keine Anzeige der gesetzten Druckfläche im 3D.

### 21. Notiz-Pins
- **Was:** nummerierte Pins an Punkten des Modells, Karte mit Text und Aktionen; fremde Notizen in Warnfarbe bis zur
  Annahme. `R/notes/NotePins.tsx:116-165`.
- **Finden:** Fläche wählen → Text ins Dock-Feld → „Als Notiz“ (`V/DimensionHud.tsx:461-490`); Pins immer sichtbar.
- **Güte:** drei `Html`, eine DOM-Ebene je Pin, hängt erst einen Frame nach dem Mount an. Keine Verdeckungsprüfung
  wie bei den Maß-Labels.
- **Aussehen:** `--cs-viewer-note` (#c2410c / #f28b4b).

### 22. Live-Ansicht (Spiegel von SolidCraft)
- **Was:** jede Revision exportiert SolidCraft je Körper als getaggtes 3MF (`quality: 'standard'`,
  `apps/desktop/src/main/solidcraft/mirror.ts:523-528`), ein Worker parst und leitet Kanten ab, die Ansicht tauscht
  das Modell in einem Schritt; geänderte Flächen leuchten 0,9 s und blenden 0,7 s aus.
  `V/useMirror.ts:81-156`, `R/workers/geometry.worker.ts`, `V/LiveBar.tsx:11-40`.
- **Finden:** automatisch; Chip „n Flächen geändert“ mit „Kamera folgt“-Schalter; „Wird neu aufgebaut“-Hinweis;
  offline wird die Ansicht halb transparent und grau (`V/Viewer.tsx:1243`).
- **Güte:** immer kompletter Neuaufbau aller Körper je Revision (kein Diff auf GPU-Ebene). Statusleiste zeigt Körper/
  Flächen, Tooltip Dreiecke und Spiegel+Parse-Zeit (`R/shell/StatusBar.tsx:36-43`). Skizzen werden mitgespiegelt
  (`Sketch`, `V/Viewer.tsx:628-684`).
- **Aussehen:** Änderungstönung 35 % zu `--cs-viewer-changed`; Skizzen frei/bestimmt/Konstruktion
  (#4338ca/#2a3038/#b45309 gestrichelt), aktive Skizze 2,25 px.

### 23. Schrittvorschauen (Arbeitsprotokoll)
- **Was:** nach jeder neuen Revision ein Bild 224 × 140 (WebP 0,8) aus der eigenen Ansicht, mittig zugeschnitten,
  600 ms nach dem Mount, zwei Frames Abstand. `V/StepPreviews.tsx`.
- **Finden:** unsichtbar, die Bilder erscheinen auf den Karten im Chat.
- **Güte:** extra `gl.render` und `drawImage` direkt danach (liest den Canvas, bevor er geleert wird).

### 24. Vorschaubilder der Startseite
- **Was:** zweiter, dauerhaft gehaltener `WebGLRenderer` (480 × 360, transparent, `preserveDrawingBuffer`) zeichnet
  die Geometrie der Ansicht aus der Iso-Ecke. `V/thumbnail.ts`, genutzt `R/home/useProjectPreview.ts:30`.
- **Güte:** eigener Look (fest grau #b9bfc8, Kanten 55 %), keine Tokens, keine Silhouette; zweiter WebGL-Kontext.

### 25. Druckprüfung am Modell
- **Was:** Befunde (Überhang, dünne Wand …) stehen im Prüf-Chip der Statusleiste; Hover/Fokus färbt die betroffenen
  Flächen in der Änderungsfarbe (`stepHighlight`), Klick fährt die Kamera hin.
  `R/print/PrintCheckChip.tsx:134-183`, Färbung `V/Viewer.tsx:176-181`.
- **Güte:** keine dauerhafte Einfärbung am Modell (kein Überhang-Winkel-Shading, keine Wandstärken-Karte).
  Die Analyse selbst liegt in `G/overhang.ts`, `G/printCheck.ts`.

### 26. Qualitätsstufen, Grafik-Info, Statistik
- **Was:** drei Profile (Leistung / Ausgewogen / Qualität) schalten dpr, Mindest-dpr beim Bewegen, MSAA und
  Schattengröße (`V/quality.ts`); Grafik-Block zeigt Backend, Adapter, Hardware/Software (`V/graphicsInfo.ts`,
  `R/shell/SettingsDialog.tsx:480-505`); Statistik-Overlay fps/Frame-ms/Draw Calls/Dreiecke (`V/ViewportStats.tsx`).
- **Finden:** Einstellungen → Gruppe „Ansicht“ (Segment, GPU-Wahl, Software-Rendering, Statistik-Schalter).
- **Güte:** **keine Automatik**: Standard ist immer „Ausgewogen“ (`apps/desktop/src/shared/settings.ts:24`), auch bei
  erkanntem SwiftShader. Profilwechsel baut den Canvas samt WebGL-Kontext neu (`key={profileName}`,
  `V/Viewer.tsx:1080`). GPU-Wahl/Software greift erst nach Neustart.

### 27. Ansichtsbericht an den Assistenten
- **Was:** nach Ruhe der Kamera (300 ms) gehen Kamera, Auswahl und Änderungen an den Hauptprozess für das Werkzeug
  `partbuddy_view`. `V/Viewer.tsx:964-996`, `V/viewState.ts`. Unsichtbar.

### 28. Ausblenden/Isolieren
- **Was:** im Strukturbaum: Ausblenden (Leertaste), Isolieren, Alle zeigen. `R/shell/StructurePanel.tsx:191-217`.
- **Güte:** läuft über SolidCraft (`design.visibility` → neue Revision, `:131-133`), ist also eine Konstruktions-
  änderung, keine reine Ansichtsaktion; im Viewport selbst kein Kontextmenü dafür. *(Stand vor B8, siehe „Nach B8“ am Ende.)*

---

## Technik von heute

**Renderer und Canvas** (`V/Viewer.tsx:1076-1105`)
- R3F `<Canvas>` mit `WebGLRenderer` (WebGL 2), `frameloop="demand"` (zeichnet nur nach `invalidate`, #484).
- `gl={{ antialias }}` je Profil, `dpr` [1,1] bzw. [1,2], `performance.min` 0,5/1 + `AdaptiveDpr`.
- toneMapping/colorSpace nicht gesetzt → R3F-Standard: `ACESFilmicToneMapping`, `SRGBColorSpace`
  (fiber 9.8.2, `events-*.esm.js:1745-1752`). Die Silhouette rechnet ohne `tonemapping_fragment`, die übrigen
  Materialien mit → Kanten- und Silhouettenfarbe sind nicht exakt gleich behandelt; Hintergrund (Clear Color)
  wird nicht tonegemappt.
- `localClippingEnabled = true`, `shadowMap.autoUpdate = false` (Schatten nur bei Änderung), `role="img"` +
  `aria-label`, Test-Haken `canvas.__r3f = get` (`:1103`).
- Kamera-Controls: drei `CameraControls`; Achsenkreuz über `GizmoHelper` (zweiter Durchgang je Frame).

**Licht und Umgebung** (`V/SceneLook.tsx`, `V/Viewer.tsx:589-615, 1107-1113`)
- `RoomEnvironment` → `PMREMGenerator` (64-px-Würfel, im Leerlauf gebaut), Intensität 0,45, um X gedreht für Z oben.
- `hemisphereLight` (Token sky/ground, 0,45), Key `directionalLight` 0,85 von vorne links oben, Fill 0,3 von rechts.
- `ContactLight`: Licht fast senkrecht von oben (0,35), Schattenkamera passt genau ums Teil.
- Material Körper: `meshStandardMaterial`, Vertex-Farben, Rauheit 0,8, Metall 0, `polygonOffset` 1/1.

**Schatten**
- PCF (`shadows="percentage"`, Audit X-04: three 0.187 kennt `PCFSoftShadowMap` nicht mehr), Map 1024 bzw. 2048,
  bei „Leistung“ aus. `shadow-radius={8}` ist bei PCF vermutlich wirkungslos (nicht geprüft).
- Boden: `ShadowMaterial`-Ebene unter dem Teil (Deckkraft 0,12 hell / 0,35 dunkel). drei `ContactShadows` geht mit
  Z oben nicht (`docs/engineering-notes.md:140-142`). Kein Schatten bei Schnitt, Explosion, Platte, Montage.
- Neuzeichnen der Schattenkarte über `ShadowRefresh` (Körper, Schnitt, Darstellungsart) und den Animator.

**Nachbearbeitung:** keine. Kein `EffectComposer`, keine postprocessing-Bibliothek, kein SSAO, kein SMAA/FXAA/TAA.

**Kanten- und Silhouettenverfahren:** B-rep-Kanten im Worker aus den Flächen-Tags abgeleitet (`G/edges.ts`), als
`LineSegments2` (Bildschirmbreite); Silhouette als Inverted Hull in eigenem GLSL (`V/silhouette.ts`); verdeckte
Kanten mit `GreaterDepth`; Hervorhebungen als eigene drei `Line`.

**Qualitätsstufen** (`V/quality.ts:15-20`)

| Stufe | dpr | min. dpr beim Bewegen | MSAA | Schattenkarte |
|---|---|---|---|---|
| Leistung | 1 | 0,5 | aus | aus |
| Ausgewogen (Standard) | 1–2 | 0,5 | an | 1024 |
| Qualität | 1–2 | 1 | an | 2048 |

Erkennung: nur Anzeige (`readGraphics` liest `UNMASKED_RENDERER_WEBGL`, `isSoftware` erkennt SwiftShader/llvmpipe/
„Microsoft Basic“), keine automatische Stufenwahl.

**Geometriepfad**
1. SolidCraft exportiert je Körper ein getaggtes 3MF (Dreieck → B-rep-Fläche); Tessellierung macht SolidCraft
   (`quality: 'standard'`), ebene Flächen seit 0.40.0-rc.4 nur als Rand vernetzt (Würfel = 12 Dreiecke).
2. Worker (`R/workers/geometry.worker.ts`): `parseTagged3mf` (Regex-Parser, `G/tagged3mf.ts`), `buildRenderMesh`:
   Ecken je Fläche getrennt (glatte Normalen nur innerhalb einer Fläche), Kanten-Ketten, B-rep-Ecken; Puffer werden
   übertragen (transferable).
3. UI-Thread (`G/viewerModel.ts:32-67`): eine `BufferGeometry` **je Körper** (alle Flächen zusammengeführt, Flächen
   nur über Vertex-Farbe unterschieden), `computeVertexNormals`, BVH `computeBoundsTree({ indirect: true })`, eine
   Kanten-Geometrie je Körper.
4. **Draw-Call-Treiber ist die Körperzahl**, nicht die Flächenzahl. Je Körper (aus dem JSX abgeleitet, nicht
   gemessen): schattiert mit Kanten 3 (Fläche, Silhouette, dicke Kanten), verdeckte Kanten 4, schattiert 1,
   Röntgen 2, Drahtmodell 1, mit Schnitt 3. Fest dazu: Raster 1, Ursprungsachsen 2, Bodenschatten 1, Achsenkreuz
   (eigene kleine Szene), je Hover/Auswahl eine Linie, je Maß mehrere Linien + Pfeile. Schattenkarte zusätzlich je
   werfendem Körper, aber nur bei Änderung.

**Picking:** `Mesh.prototype.raycast = acceleratedRaycast` global (`V/Viewer.tsx:55`), BVH je Körper,
`firstHitOnly` außer bei Schnitt; Ecken/Kanten im Bildschirmraum (siehe Funktion 9). Drehpunkt-Raycast ebenso.

**Speicherfreigabe**
- Alte Revision: `disposeViewerModel` (Geometrie + Kanten) nach dem Tausch (`V/useMirror.ts:119, 153`); der BVH
  bleibt bis zur Garbage Collection an der Geometrie (kein `disposeBoundsTree`).
- Silhouette-Material, Geisterbild-Geometrie, PMREM-Umgebung werden freigegeben; JSX-Materialien gibt R3F beim
  Unmount frei. Wechsel von Darstellungsart/Schnitt/Blende erzeugt per `key` neue Materialien (`V/Viewer.tsx:242`).
- `FatEdges` kopiert alle Kantenkoordinaten je Körper und Revision in ein JS-Array (`Array.from`, `:370`).
- Thumbnail-Renderer und seine zwei Materialien leben bis zum Prozessende (Absicht, `V/thumbnail.ts:42-47`).
- Audit P-06: Renderer-Heap 35 → 63 MB, GPU-Prozess 241 → 354 MB über 60 min (`docs/audits/ui-ux-audit-2026-11-09.md:98`).

**Raster und Druckplatte:** drei `Grid` (eigenes GLSL), XY-Ebene, `infiniteGrid`, Zelle 1-2-5-gestuft ≈ Radius/6
(`V/framing.ts:24-29`), Hauptlinie alle 5 Zellen, Ausblendung ab max(120 mm, 6 Radien), Stärke 1,5; Farben
`--cs-viewer-grid`/`-grid-section`. Druckbett als `meshStandardMaterial`-Ebene + Linie + `Html`-Maße, ohne Raster.

**Transparenz:** Röntgen (0,3), Geisterbilder (≤ 0,85, `renderOrder` 3), Abblenden des Teils unter einem
Geisterbild, Schnittebene (0,1, `renderOrder` 3), verdeckte Kanten (0,7). Keine Sortierung innerhalb eines Körpers,
kein OIT.

**Messpunkte, die es schon gibt**
- `V/ViewportStats.tsx`: fps (Frames der letzten Sekunde, in Ruhe 0), Frame-ms (CPU vom ersten `useFrame` bis nach
  dem letzten Render, **keine GPU-Zeit**), Draw Calls und Dreiecke summiert über Ansicht + Achsenkreuz.
  Einschalten: Einstellungen → Ansicht → Statistik.
- `E/viewport-shots.spec.ts` (opt-in `PARTBUDDY_VIEWPORT_SHOTS=<Ordner>`): Bilder hell/dunkel (Iso, Auswahl, Platte,
  Explosion, Montage) und beim 2-s-Drehen Frames, Render-ms, Draw Calls und Dreiecke je Frame nur der Hauptszene
  (umwickelt `gl.render`), Vorlagen Wandhalter (1 Körper) und Gehäuse (6 Körper) → `measures.json`.
- `E/audit-performance.spec.ts` (opt-in `PARTBUDDY_AUDIT` + `PARTBUDDY_E2E_SOLIDCRAFT=1`): fps und p95-Frame-ms beim
  Drehen, JS-Heap und `getAppMetrics` je Prozess (inkl. GPU) im Dauerlauf, React-Commits. Läuft mit SwiftShader →
  Untergrenze (21,8 fps, p95 63 ms laut Audit P-04).
- `E/app.spec.ts:95, 153`: Frame-Zähler (`gl.info.render.frame`) und Kontext-Antialias/Schatten je Profil.
- Statusleiste: Dreiecke und Spiegel+Parse-ms im Tooltip (`R/shell/StatusBar.tsx:36-43`).
- Fehlt: GPU-Zeit (Timer-Query), GPU-Speicher (`renderer.info.memory` wird nirgends gezeigt), Zeit bis zum ersten
  Bild einer Revision im 3D (nur Spiegel+Parse).

**Modelle für eine Messung**

| Klasse | Modell | Körper | Dreiecke |
|---|---|---|---|
| klein | Vorlage `wallHolder` (`apps/desktop/src/shared/templates.ts:350`) | 1 | nicht ermittelt (gering; ebene Flächen als Rand vernetzt) |
| mittel/Detail | Vorlage `sign` (Schild mit extrudiertem Schriftzug) | 1 | nicht ermittelt; Schrift erzeugt viele Kanten/Segmente → gut für den Hover-Pfad |
| mittel, 2 Teile | Vorlagen `hingedBox` (Box + Deckel, Scharnier) bzw. `slideStop` (Grundplatte + Anschlag, Schiene) | 2 | nicht ermittelt |
| Baugruppe | Vorlage `housing` (Gehäuse, Deckel, 4 × M3-Schraube via `parts.insert`) | 6 | nicht ermittelt |
| groß | `docs/ui-2027/.lokal/modelle/knot-100k.stl` / `knot-500k.stl` (binär, git-ignoriert) | 1 Netzkörper | 102 400 / 512 000 (aus Dateigröße) |
| groß, CAD | `docs/ui-2027/.lokal/modelle/01-fluxclick-v2.step` (0,9 MB) | unbekannt | nicht ermittelt |

Hinweis: STL kommt über `file.insert_mesh` als Netzkörper mit **einer** Fläche (`docs/engineering-notes.md:83-87`) –
also keine B-rep-Kanten, keine Silhouetten-Last aus Kanten, aber volle Dreieckslast und ein großer Farbpuffer
für Hover. Für viele Körper/Kanten taugt nur der STEP-Import oder ein Skript-Bau. Fixtures mit Spiegel-3MF liegen in
`packages/geometry/fixtures/` (größte: `sharp-RoundedCup.3mf` 1,2 MB, `sharp-RawCup.3mf` 0,6 MB).

---

**Umsetzung B6** (Bedienung sichtbar, Details in [bereiche.md](bereiche.md)): Werkzeugleiste oben mittig in Gruppen mit Überlauf „Mehr“ statt Umbruch, Kontextmenü der 3D-Ansicht (Rechtsklick < 4 px, Menütaste, Umschalt+F10; Rechtsziehen schwenkt weiter), Auswahl-Leiste an der Auswahl, ViewCube mit 24-px-Zonen, Startansicht und Projektion. Alle Funktionen 1–28 bleiben erreichbar; Iso und Projektion sitzen jetzt am Würfel, „Zusammengebaut/Platte“ ist der Schalter „Druckplatte“.

## Lücken gegenüber professionellen CAD-Viewports

| Punkt | Stand | Beleg |
|---|---|---|
| Orthografisch/perspektivisch | vorhanden | Taste 5/Knopf, Bildgröße bleibt (`V/Viewer.tsx:880-916`) |
| Ansichten und Kamera merken | teilweise | nur `lastView` im Speicher für den Projektionswechsel (`V/Viewer.tsx:874`); keine benannten Ansichten, nichts je Dokument gespeichert; Projektion und Darstellungsart nicht in den Einstellungen (`apps/desktop/src/shared/settings.ts:22-24`) |
| Isolieren/Ausblenden | teilweise | nur im Strukturbaum und als SolidCraft-Änderung (`R/shell/StructurePanel.tsx:131, 191-217`); keine reine Ansichtsaktion, nichts im Viewport |
| Schnittebene mit Kappe | teilweise | eine Ebene, Achse oder Fläche, Schieber + mm (`V/ViewTools.tsx:108-215`); „Kappe“ = Rückseiten in Schnittfarbe (`V/Viewer.tsx:256-262`), keine Schraffur, keine Kontur, kein 3D-Griff |
| Messen mit Fang | teilweise | Fang Ecke 8 px > Kante 6 px > Fläche (`V/picking.ts:63`); Radius aus Kreiskante; Abstand/Winkel zweier Picks; kein Kantenmitten-/Kreismittelpunkt-Fang, keine Messlinie im Raum, kein Messmodus |
| Anmerkungen im Raum | teilweise | Notiz-Pins mit Text (`R/notes/NotePins.tsx`), Maß-Labels; keine Hinweislinien, kein 3D-Text, keine Verdeckungsprüfung der Pins |
| Überhänge/dünne Wände am Modell | teilweise | nur Hover/Klick auf einen Befund färbt Flächen (`R/print/PrintCheckChip.tsx:158-176`); kein Überhang-Shading nach Winkel, keine Wandstärken-Karte |
| Darstellungsarten | vorhanden | schattiert, mit Kanten, verdeckte Kanten, Röntgen, Draht (`V/ViewTools.tsx:56`) |
| Hover-/Auswahl-Hervorhebung | vorhanden | Tönung (Shader, `V/faceTint.ts`) + Umriss + 120-ms-Überblendung; Kosten siehe Funktion 9 und „Messung nach B4“ |
| Weiche Kontaktschatten | teilweise | Overhead-PCF auf `ShadowMaterial`-Ebene (`V/SceneLook.tsx:58-115`); hart-ish (PCF), bei „Leistung“ aus |
| Umgebungsverdeckung (AO) | fehlt | keine Nachbearbeitung |
| Bildbasierte Beleuchtung | teilweise | `RoomEnvironment` 64 px, fest (`V/Viewer.tsx:589-615`); keine HDRI, keine Wahl |
| Kantenglättung | teilweise | nur MSAA über den Kontext, bei „Leistung“ keine (`V/quality.ts`); kein SMAA/FXAA/TAA |
| Raster mit Horizont-Ausblendung | vorhanden | drei `Grid` infinite mit Fade (`V/Viewer.tsx:1160-1172`); nicht auf der Druckplatte, kein Raster-Fang |
| Bildschirmfoto/Präsentation | vorhanden (B13) | PNG der Ansicht 1×/2×/4× gekachelt, transparent wählbar, Zwischenablage oder Datei (`V/screenshot.ts`); Präsentation mit Drehteller und Vollbild (`V/Presentation.tsx`); Linien von Raster, Skizzen und Schnittrahmen wachsen mit dem Faktor (W5) |
| Navigationsvoreinstellungen | vorhanden (B14) | Einstellung „Maus wie in“: PartBuddy, Fusion, SOLIDWORKS, Onshape, Blender, Slicer (`V/navigation.ts`); Belegung je Druck samt Umschalt/Strg, Raddrehung für Fusion/SOLIDWORKS umgekehrt; Kürzelübersicht zeigt die gewählte |
| 3D-Maus | vorhanden (B15) | SpaceMouse über eine eigene WebHID-Anbindung (kein 3Dconnexion-SDK): drehen um den Drehpunkt, schieben, zoomen, zwei Tasten; Einstellung mit Verbinden, Tempo, Umkehren; nicht an einem Gerät geprüft |
| Touchpad-Gesten | vorhanden (B14) | Zwei-Finger-Wischen schiebt, Umschalt+Wischen dreht, Pinch zoomt; Maus/Touchpad per Heuristik (`wheelSource`), Schalter „Touchpad-Gesten“; nicht auf echter Hardware geprüft |

---

## Umbau-Risiken: WebGPURenderer mit WebGL2-Rückfall

Grundsatz: `WebGPURenderer` arbeitet in **beiden** Backends (WebGPU und WebGL2-Rückfall) nur mit Node-Materialien.
Klassische Materialien (`MeshStandard`, `MeshBasic`, `LineBasic`, `LineDashed`, `Shadow`, `Points`) werden
automatisch umgesetzt; eigenes GLSL (`ShaderMaterial`) und `onBeforeCompile` nicht. Der Rückfall rettet GLSL also
nicht. Was „zu prüfen“ heißt, ist aus dem Code nicht entscheidbar und muss an three 0.187 nachgesehen werden.

| Fundstelle | Was | Folge |
|---|---|---|
| `V/silhouette.ts:10-54`, `V/Viewer.tsx:342-366` | eigenes `ShaderMaterial` mit `#include`-Chunks (Inverted Hull) | bricht; in TSL neu (Vertex-Offset als `positionNode`), Uniform-Pflege `resolution/width/opacity` anpassen |
| `V/Viewer.tsx:1160-1172` drei `Grid` | `shaderMaterial` mit GLSL | bricht; eigenes TSL-Raster oder Ersatz |
| drei `Line` (`LineMaterial` aus three-stdlib, GLSL): `V/Viewer.tsx:294, 314, 372, 379-380, 421, 662-680, 690`; `V/motion.tsx` (`PlateBed` Rand); `V/DimensionLines.tsx`; intern in drei `PivotControls` (`V/MoveHandle.tsx:75`) | dicke Linien für Kanten, Hervorhebung, Skizzen, Maße, Griff | bricht überall; Ersatz `Line2NodeMaterial`/`LineSegments2` aus `three/webgpu` über eine eigene `Line`-Komponente; `PivotControls` ersetzen oder nachbauen |
| `V/Viewer.tsx:427` drei `PointMaterial` | `onBeforeCompile` | bricht; `PointsNodeMaterial` oder Sprite |
| `V/Viewer.tsx:589-615` | `PMREMGenerator(gl)` + `RoomEnvironment`, `environmentRotation` | auf den `PMREMGenerator` aus `three/webgpu` umstellen; Drehung prüfen |
| `V/Viewer.tsx:1087, 1096-1097`, `V/SceneLook.tsx:45-47, 85-95` | `shadows="percentage"`, `gl.shadowMap.autoUpdate/needsUpdate`, `shadow-radius` | zu prüfen, ob WebGPU die Renderer-Schalter für Schatten-Neuzeichnen kennt (sonst je Licht `shadow.autoUpdate`); PCF-Weichheit anders |
| `V/Viewer.tsx:1093`, `clippingPlanes` an `:253, 260, 269, 336` | lokales Clipping | zu prüfen (WebGPU-Pfad hat eigenes Clipping-Modell, `localClippingEnabled` evtl. ohne Wirkung) |
| `V/Viewer.tsx:336` | `depthFunc: GreaterDepth` | geht, kehrt sich aber um, falls ein umgekehrter Tiefenpuffer eingeschaltet wird |
| `V/Viewer.tsx:246-248`, `V/DimensionHud.tsx:57` | `polygonOffset` | zu prüfen (Depth-Bias im WebGPU-Backend) |
| `V/Viewer.tsx:1081` | `gl={{ antialias }}` | Fabrik nötig: `gl={async (p) => { const r = new WebGPURenderer({ ...p, antialias }); await r.init(); return r; }}`; synchrones `gl.render` vor `init` ist unzulässig |
| `V/Viewer.tsx:1186-1190` drei `GizmoHelper` | übernimmt das Rendern (`renderPriority`, `autoClear`, `clearDepth`, Scissor) | zu prüfen; Sprites mit `CanvasTexture` gehen |
| `V/ViewportStats.tsx:17-33` | `gl.info.autoReset`, `info.render.calls/triangles` | Feldnamen und Reset-Verhalten im WebGPU-`Info` abgleichen |
| `V/StepPreviews.tsx:55-67`, `V/recording.ts:31-33` + `V/Viewer.tsx:1033-1038` | Canvas direkt nach `gl.render` per `drawImage` lesen | zu prüfen: WebGPU übergibt asynchron; ggf. `renderAsync` + Kopie im selben Task |
| `V/thumbnail.ts:50-58` | eigener `WebGLRenderer` mit `preserveDrawingBuffer` | kann WebGL bleiben (dann zwei Backends im Prozess) oder umziehen |
| `R/shell/SettingsDialog.tsx:480-487`, `V/graphicsInfo.ts:3` | Backend-Erkennung nur `webgl2`/`none` | um `webgpu` und Adapter aus `GPUAdapter.info` erweitern; Software-Erkennung anpassen |
| `E/viewport-shots.spec.ts:46-48, 60-95`, `E/app.spec.ts:95, 153-156`, `E/view.ts:61, 84` | `getContext().readPixels`, `getContextAttributes().antialias`, `getContext('webgl2')` | Tests brechen; Messung neu schreiben |
| Testumgebung | alle E2E laufen mit SwiftShader (`docs/engineering-notes.md:144-145`) | WebGPU ist dort ohne Zusatzschalter nicht verfügbar → CI misst nur den WebGL2-Rückfall, nie WebGPU |
| R3F-Standard `ACESFilmic` + `SRGB` | Ton/Farbe | bei eigener Renderer-Fabrik ausdrücklich setzen, sonst kippen alle Token-Farben |
| unkritisch | drei `CameraControls`, `AdaptiveDpr`, `Html`, `OrthographicCamera`/`PerspectiveCamera`; three-mesh-bvh (CPU); `toCreasedNormals`; Vertex-Farben; `lineDashedMaterial` | laufen weiter (DOM bzw. CPU bzw. auto-umgesetzt) |

Eigenes GLSL gibt es genau einmal (`V/silhouette.ts`); keine Nachbearbeitung, also kein `EffectComposer` umzubauen.
Der größte Brocken ist drei `Line` (≈ 10 Fundstellen plus `PivotControls`).

# Teil 2: Ausgangsbasis (gemessen)

Gemessen 04.12.2026 mit [viewport-baseline.spec.ts](../../apps/desktop/e2e/viewport-baseline.spec.ts) an `main` 1cdd26f6: echte App, headless SolidCraft, Fenster 1920×1032 außerhalb des Bildschirms, Qualitätsstufe „Ausgewogen“ (Standard). **Nur relativ zu lesen** (Entscheidung 04.12.2026): der Server hat keine Consumer-GPU; jeder Viewport-PR wird mit derselben Spec auf allen drei Stufen gemessen und darf in keiner Spalte schlechter werden.

Spalten: *Öffnen* = Klick auf Vorlage/Import bis zum ersten Bild (enthält den SolidCraft-Bau); *fps, p95, max, >33* = Bildabstände per requestAnimationFrame beim 2,5-s-Drehen; *GPU-ms* = Renderzeit je Bild mit GPU-Synchronisation; *Calls/Dreiecke* je Bild; *Renderer-MB* = Arbeitsspeicher des Renderer-Prozesses. Modelle: Vorlagen Wandhalter (1 Körper), Schild (Schrift), Gehäuse (6 Körper + 4 Normteile), Scharnierbox (2), Torusknoten als STL mit 102 400 / 512 000 Dreiecken, fluxclick (Import-STEP, Baugruppe).

**Quadro RTX 4000**

| Modell | Öffnen s | fps | p95 ms | max ms | >33 ms | GPU-ms | Calls | Dreiecke | Renderer-MB |
|---|---|---|---|---|---|---|---|---|---|
| wallHolder | 3,4 | 65,9 | 15,5 | 30 | 0 | 4,1 | 8 | 48.601 | 302 |
| sign | 5,0 | 66 | 15,5 | 15,7 | 0 | 4,3 | 7 | 35.654 | 299 |
| housing | 10,9 | 54,8 | 15,5 | 939,5 | 2 | 3,9 | 22 | 318.828 | 544 |
| hingedBox | 10,9 | 65,3 | 15,6 | 60,8 | 1 | 3,6 | 10 | 193.742 | 437 |
| gross100k | 8,5 | 64,9 | 15,6 | 60,8 | 1 | 3,4 | 6 | 204.816 | 473 |
| gross500k | 10,0 | 64,5 | 15,6 | 121,3 | 1 | 6 | 6 | 1.024.016 | 1383 |
| fluxclick | 11,9 | 64,9 | 15,5 | 76,2 | 1 | 4,2 | 44 | 358.265 | 552 |

**Intel UHD 770**

| Modell | Öffnen s | fps | p95 ms | max ms | >33 ms | GPU-ms | Calls | Dreiecke | Renderer-MB |
|---|---|---|---|---|---|---|---|---|---|
| wallHolder | 3,3 | 65,8 | 15,6 | 30,1 | 0 | 5,5 | 8 | 48.600 | 300 |
| sign | 8,0 | 66 | 15,6 | 15,9 | 0 | 5,4 | 8 | 35.654 | 318 |
| housing | 11,8 | 36,1 | 30,4 | 1727,4 | 7 | 11 | 22 | 318.391 | 449 |
| hingedBox | 11,9 | 65,1 | 15,6 | 60,7 | 1 | 10,4 | 10 | 193.742 | 475 |
| gross100k | 13,7 | 65,4 | 15,6 | 45,3 | 1 | 6,4 | 6 | 204.816 | 627 |
| gross500k | 28,1 | 65,1 | 15,6 | 75,4 | 1 | 9 | 6 | 1.024.016 | 1121 |
| fluxclick | 15,8 | 64,9 | 15,6 | 60,2 | 1 | 7,2 | 44 | 358.265 | 387 |

**Software (SwiftShader)**

| Modell | Öffnen s | fps | p95 ms | max ms | >33 ms | GPU-ms | Calls | Dreiecke | Renderer-MB |
|---|---|---|---|---|---|---|---|---|---|
| wallHolder | 6,7 | 20 | 60,7 | 121,2 | 141 | 58,8 | 7 | 48.500 | 307 |
| sign | 7,9 | 14,7 | 106 | 136,4 | 157 | 70,6 | 8 | 35.654 | 187 |
| housing | 15,8 | 4 | 560,6 | 696,9 | 324 | 229,9 | 22 | 318.446 | 211 |
| hingedBox | 21,9 | 5,5 | 409,1 | 454,5 | 190 | 163,9 | 11 | 193.933 | 199 |
| gross100k | 4,0 | 10,7 | 121,2 | 333,3 | 152 | 93,6 | 6 | 204.816 | 704 |
| gross500k | 32,2 | 2,6 | 818,1 | 893,9 | 301 | 415,4 | 6 | 1.024.016 | 276 |
| fluxclick | 23,6 | 3 | 727,3 | 787,9 | 320 | 316,6 | 44 | 358.266 | 195 |

**Auffällig:** Gehäuse ruckelt beim ersten Drehen (max 0,9 s Quadro, 1,7 s UHD 770, dort nur 36 fps) – vermutlich Shader-/Puffer-Aufbau beim ersten Bewegen (Hover-Neuaufbau, siehe Teil 1); der 500k-Knoten belegt 1,1–1,4 GB im Renderer; Software-Rendering ist ab ~200k Dreiecken unbedienbar (≤ 5 fps). Rohdaten und Fotos: `docs/ui-2027/.lokal/app-basis/` (nicht im Repo).


## Messung nach B1

Gemessen 04./05.12.2026 mit derselben Spec am Zweig `feat/ui-2027-b1-quality` (Qualitätsstufe „Automatisch“, Electron 45.3.2). „Automatisch“ wählte auf der Quadro **Qualität**, auf der UHD 770 **Ausgewogen** (also wie vorher), in Software **Leistung**.

**Vorher neu gemessen.** Der Bildtakt am Server hat sich seit der Ausgangsbasis oben geändert: rAF-Median 20 statt 15,1 ms (~50 statt 66 Hz), auch mit unverändertem Code. Kontrolllauf mit `main`-Stand (Electron 45.3.2, Ausgewogen): ebenfalls ~50 fps. Ursache ist die Umgebung (Sitzung getrennt), nicht B1. Deshalb steht hier „vorher“ für eine am selben Abend neu gemessene Basis (Electron 45.3.2, Stufe Ausgewogen per `PARTBUDDY_BASELINE_QUALITY=balanced`); die Tabellen oben sind mit diesen Werten nicht mehr vergleichbar. Fett = schlechter als vorher, Einordnung unter den Tabellen. Rohdaten: `docs/ui-2027/.lokal/b1-kontrolle-e4532/`, `b1-messung-e4532/`, `b1-flux/`, `b1-open/`.

**Quadro RTX 4000 → Qualität**

| Modell | Öffnen s | fps | p95 ms | max ms | GPU-ms | Calls | Renderer-MB |
|---|---|---|---|---|---|---|---|
| wallHolder | 3,4 → **4,3** | 53,8 → **49,9** | 19,1 → **21,5** | 19,7 → **22,5** | 2,4 → **6,1** | 8 → 7 | 303 → 300 |
| sign | 6,1 → 5,4 | 50 → 50,3 | 21,6 → 21,6 | 23,2 → 22,1 | 4,8 → **6,5** | 8 → 8 | 295 → 287 |
| housing | 12,2 → 11,6 | 48,6 → 53,2 | 21,7 → 19,1 | 94,8 → 90,8 | 6,8 → 6,2 | 21,7 → 21,7 | 462 → 452 |
| hingedBox | 12,6 → **13,7** | 53,3 → **49,5** | 19,1 → **21,5** | 73,8 → 73 | 4,7 → **6,6** | 10 → 10 | 473 → **479** |
| gross100k | 11,7 → 9,3 | 48,9 → **48,5** | 21,6 → 21,6 | 74,4 → **75,3** | 5 → **6,1** | 6 → 6 | 561 → **770** |
| gross500k | 6,8 → **24,7** | 52,8 → **50** | 19,1 → **21,5** | 112,7 → 94,2 | 4,9 → **8,3** | 6 → 6 | 2215 → 856 |
| fluxclick | 16,3 → 8,2 | 48,7 → **48,4** | 21,7 → 21,6 | 93,1 → 73,4 | 5,6 → **6,1** | 44 → 44 | 377 → **525** |


**Intel UHD 770 → Ausgewogen**

| Modell | Öffnen s | fps | p95 ms | max ms | GPU-ms | Calls | Renderer-MB |
|---|---|---|---|---|---|---|---|
| wallHolder | 3,4 → **3,4** | 52,1 → **46** | 21,1 → **21,3** | 23,8 → **538** | 6,2 → 3,5 | 7 → 7 | 304 → 302 |
| sign | 7,1 → 5,4 | 53,9 → **53,6** | 19,1 → **19,6** | 19,4 → **22,3** | 3,5 → **3,6** | 8 → 8 | 290 → **328** |
| housing | 12,9 → 11,5 | 40,8 → 42,3 | 21,6 → 21,5 | 1247,3 → 1191,8 | 12 → 6,4 | 21,6 → 21,6 | 438 → 431 |
| hingedBox | 12 → **14,6** | 51,1 → 52,9 | 21,1 → 19,2 | 74,5 → **94,5** | 11 → 9,9 | 11 → 10 | 483 → **490** |
| gross100k | 11,8 → **11,9** | 53 → **48,6** | 19,1 → **21,6** | 74,5 → 56 | 4,9 → **6,8** | 6 → 6 | 655 → 473 |
| gross500k | 8,2 → **10,7** | 51,3 → 53,2 | 20,1 → 19,1 | 55,3 → **73,5** | 8,6 → 7,7 | 6 → 6 | 842 → 779 |
| fluxclick | 13,4 → 11,2 | 49,5 → 50,5 | 21,5 → 21,5 | 76 → 55 | 7,5 → **8** | 44 → 44 | 438 → 296 |


**Software (SwiftShader) → Leistung**

| Modell | Öffnen s | fps | p95 ms | max ms | GPU-ms | Calls | Renderer-MB |
|---|---|---|---|---|---|---|---|
| wallHolder | 5 → 4,6 | 23,3 → 46,7 | 50,1 → 33,4 | 66,6 → 50,1 | 68 → 28,2 | 7 → 6 | 303 → 301 |
| sign | 10,5 → 9,5 | 20 → 26,7 | 66,7 → 50,1 | 83,2 → **204,2** | 53,8 → 38,2 | 8 → 7 | 281 → **304** |
| housing | 20,9 → 19,3 | 4,2 → 6,6 | 550 → 233,4 | 700 → 416,6 | 238,9 → 130,5 | 21,6 → 20,6 | 217 → **220** |
| hingedBox | 20,8 → 20,2 | 5,1 → 7,5 | 450 → 283,3 | 600 → 366,7 | 167,9 → 111,8 | 11 → 10 | 214 → 213 |
| gross100k | 17,6 → 17 | 12,5 → 35,5 | 100 → 37,5 | 116,7 → 66,8 | 86,8 → 31,7 | 6 → 5 | 205 → **307** |
| gross500k | 7,9 → **49,8** | 2,8 → 10,9 | 750,1 → 116,7 | 916,6 → 200 | 348,3 → 97,2 | 6 → 5 | 268 → **283** |
| fluxclick | 14,7 → **16,9** | 3,8 → 6,3 | 566,6 → 166,8 | 600 → 350 | 259,6 → 162,1 | 44 → 43 | 203 → **206** |


**Einordnung der Abweichungen**
- **Software:** fps 1,3–3,9× höher, p95 um 25–85 % niedriger, GPU-ms um 30–70 % niedriger: der Zweck von „Leistung“. Fett bleiben eine Einzelspitze (sign max 204 ms), Renderer-MB +3 bis +100 MB (Streuung, siehe Quadro) und Öffnen (siehe unten).
- **Quadro (Qualität):** fps und p95 liegen in allen Läufen im selben Band; p95 springt je Lauf zwischen 19,1 und 21,6 ms (zwei Takt-Lagen), daher die fetten Paare in beide Richtungen. GPU-ms steigt um bis zu 3,7 ms (volle Auflösung beim Drehen, Schattenkarte 2048) – gewollt, solange der Takt hält. Renderer-MB streut zwischen Läufen gleicher Stufe um ±200 MB (gross500k vorher 2215, nachher 856; gross100k in anderen Läufen 656).
- **UHD 770 (Ausgewogen wie vorher):** gleiche Stufe, also nur Streuung; wallHolder max 538 ms ist ein einzelner Hänger beim ersten Drehen.
- **Öffnen:** enthält den SolidCraft-Import und streut stark (gross500k: 7–50 s). Abwechselnd gemessen (Quadro, nur gross500k) Ausgewogen 35,4 / 24,3 s gegen Automatisch 24,3 / 24,2 s – kein Einfluss von B1.

**Electron bleibt bei 45.3.2.** 45.6.1 (03.12.) sperrt `minimumReleaseAge` (7 Tage) bis 10.12.2026; die neueste zulässige Version 45.5.0 wurde gemessen und verworfen: fluxclick auf der UHD 770 hing beim ersten Drehen in 3 von 6 Läufen 3–4 s (max 3060–4237 ms, fps 30), mit 45.3.2 in 0 von 5 Läufen (max ≤ 173 ms), bei gleicher Stufe. Nach dem 10.12. 45.6.1 mit derselben Probe (`b1-flux`: nur fluxclick, UHD, 3 Läufe) prüfen.


## Messung nach B2

Gemessen 05.12.2026 (02:34–06:49) am Zweig `feat/ui-2027-b2-post` mit [viewport-baseline.spec.ts](../../apps/desktop/e2e/viewport-baseline.spec.ts), vorher = `main` 4e6dfd58 mit derselben Spec in derselben Nacht. **Die Spec misst seit B2 ganze Bilder:** GPU-ms = vom ersten bis zum letzten Callback der Render-Schleife mit GPU-Synchronisation am Ende (vorher nur der Szenen-Render, Nachbearbeitung wäre nicht mitgezählt worden), neu sind *Ruhebild* (letztes Bild nach fünf kurzen Drehungen, also das erste Bild mit AO) und *Hover* (Bilder beim Überfahren in Ruhe); dazu je Modell ein Foto im dunklen Theme. Die Zahlen sind deshalb nur mit dieser Nacht vergleichbar, nicht mit den Tabellen oben.

**Was je Stufe läuft**
- **Qualität** (Automatik bei dedizierter GPU): `EffectComposer` (`postprocessing` 6.39.6 / `@react-three/postprocessing` 3.2.2) mit `multisampling: 4`, N8AO 2.1.0 in voller Auflösung (Medium, Radius 0,2 R begrenzt auf 2–30 mm, Stärke 4,5), Kontext ohne MSAA, dpr fest (kein AdaptiveDpr-Absenken).
- **Ausgewogen** (integrierte GPU): wie Qualität, AO in halber Auflösung. **Abweichung vom Auftrag: MSAA 4× statt SMAA.** SMAA war auf der UHD 770 bei gleicher Auflösung nicht billiger (GPU-ms beim Drehen 15–18 ms wie MSAA) und ließ an den 1-px-Kanten Zahnmuster stehen, die MSAA glättet.
- **Leistung** (Software): wie bisher, kein Composer; Bilder pixelgleich zu vorher.
- **Bewegungsmodus:** solange camera-controls `update` meldet und 300 ms danach (mindestens zwei Bildabstände) ist N8AO aus; `frameloop="demand"` bleibt; die Auflösung bleibt (Composer-Stufen `minDpr` 1).
- **Hover in Ruhe:** N8AO läuft im Akkumulationsmodus; vor jedem Bild vergleicht `depthKey.ts` Kamera, Puffergröße und alle tiefenschreibenden Meshes (Geometrie-Version, Lage, Material, Schnittebenen). Bleibt der Schlüssel gleich (nur Farben, Fat Lines), zeigt N8AO sein gespeichertes Ergebnis ohne neu zu rechnen (Probe: Ruhebild 11 Renders, Hover-Bild 6).
- **Ton und Hintergrund:** Der Composer zeichnet die Szene über transparentem Grund; ein eigener Effekt wendet three's ACES-Kurve auf Farbe/Deckung an und legt das Ergebnis über die Token-Hintergrundfarbe. So bleiben Körper-, Raster- und Hintergrundfarben wie im direkten Weg (gemessen: Hintergrund und Körper hell/dunkel pixelgleich, AO dunkelt nur ab). N8AO als eigener Pass statt über den Wrapper: der Wrapper hängt eine Vollbild-Kopie an, die auf der Quadro ~2 fps kostete.
- Silhouette, Kanten, Auswahl unverändert; der Achsenkreuz-Helfer zeichnet mit Composer nur noch das Kreuz (Priorität 1,5).

Spalten: fps/p95 als Spanne über die Läufe (vorher 1–2, nachher 1–2), übrige Werte Mittel bzw. Median. Rohdaten, Fotos und alle Zwischenläufe (SMAA-Fassung, Variante ohne Composer beim Drehen, Variante ohne AO): `docs/ui-2027/.lokal/b2-messung/` (`vorher`, `vorher2`, `final1`, `final2`; Leistung aus `nachher`), Vergleichsfotos (×2-Ausschnitte und Vollbilder je Stufe, hell/dunkel): `docs/ui-2027/.lokal/b2-vergleich/`.

**Quadro RTX 4000, Automatisch = Qualität** (Läufe vorher 2, nachher 2)

| Modell | fps | p95 ms | GPU-ms Drehen | Ruhebild ms (Median) | Ruhebilder > 100 ms | Hover ms |
|---|---|---|---|---|---|---|
| wallHolder | 49,5–50,6 → 49,8–53,5 | 21,4–21,4 → 20–21,4 | 4,5 → 5,2 | 4,6 → 17,1 | 0/10 → 0/10 | 7,5 → 6,7 |
| sign | 53,5–54,2 → 49,9–52,6 | 19,1–20,4 → 19,7–21,4 | 3,5 → 6,8 | 3,5 → 14 | 0/10 → 0/10 | 3,7 → 5,8 |
| housing | 49,7–52,6 → 49,8–53,1 | 21–21,5 → 19,5–21,4 | 6,9 → 5,6 | 6,2 → 16,1 | 0/10 → 0/10 | 6,5 → 9,8 |
| hingedBox | 49,4–52,5 → 49,6–53,2 | 21–21,4 → 19,3–21,2 | 5,9 → 5,7 | 5,5 → 16,9 | 0/10 → 0/10 | 6,5 → 8,4 |
| gross100k | 51,3–52,3 → 50,5–52,9 | 21,1–21,1 → 19,4–21,4 | 4,6 → 6,5 | 4,3 → 15,4 | 0/10 → 0/10 | 6,2 → 11,2 |
| gross500k | 49,9–51,5 → 48,5 | 21,2–21,5 → 21,7 | 6,9 → 8,5 | 7,4 → 15,4 | 0/10 → 0/5 | 8,1 → 12,3 |
| fluxclick | 49,7–52,8 → 48,7–53,2 | 20,8–21,5 → 19,4–21,6 | 6,4 → 6,2 | 5,8 → 14 | 0/10 → 0/10 | 6,8 → 5,8 |

**Quadro RTX 4000, Ausgewogen erzwungen** (Läufe vorher 2, nachher 1)

| Modell | fps | p95 ms | GPU-ms Drehen | Ruhebild ms (Median) | Ruhebilder > 100 ms | Hover ms |
|---|---|---|---|---|---|---|
| wallHolder | 49,2–51,2 → 50,2 | 21,1–21,6 → 21,2 | 4,5 → 7 | 7 → 11,8 | 0/10 → 0/5 | 7,6 → 10,9 |
| sign | 48,9–49,7 → 50,1 | 21,7–21,7 → 21,4 | 5,5 → 6,9 | 4,8 → 14,1 | 0/10 → 0/5 | 7,5 → 10,5 |
| housing | 49,8–50,3 → 48,2 | 21,3–21,6 → 21,6 | 5,2 → 9,1 | 6,6 → 14,6 | 0/10 → 0/5 | 6,8 → 9,6 |
| hingedBox | 50,3–54 → 48,9 | 19,1–21,4 → 21,6 | 4,8 → 8,9 | 5,9 → 14,1 | 0/10 → 0/5 | 6,3 → 8,7 |
| gross100k | 50,4–54,1 → 50 | 19,1–21,2 → 21,3 | 3,5 → 7,2 | 5,5 → 13,3 | 0/10 → 0/5 | 6,5 → 11 |
| gross500k | 53,6–54 → 49,8 | 19,1–19,2 → 21,5 | 4,8 → 9,5 | 6,4 → 13,4 | 0/10 → 0/5 | 8,1 → 8,6 |
| fluxclick | 48,4–51,3 → 54,1 | 21,5–21,7 → 19,1 | 6,3 → 7,5 | 8,8 → 13 | 0/10 → 0/5 | 6,5 → 10,6 |

**UHD 770, Automatisch = Ausgewogen** (Läufe vorher 2, nachher 2)

| Modell | fps | p95 ms | GPU-ms Drehen | Ruhebild ms (Median) | Ruhebilder > 100 ms | Hover ms |
|---|---|---|---|---|---|---|
| wallHolder | 49–49,1 → 49,8–50,5 | 21,5–21,5 → 21,2–21,5 | 5,6 → 13,4 | 11,2 → 23,5 | 0/10 → 1/10 | 9 → 21,4 |
| sign | 48,6–48,6 → 48,7–49,4 | 21,5–21,6 → 21,5–21,6 | 6 → 14,5 | 11,7 → 22,4 | 0/10 → 0/10 | 10,6 → 19,2 |
| housing | 51–51,2 → 50,1–50,9 | 21,2–21,5 → 21,2–21,4 | 8,9 → 16,5 | 15,1 → 26,7 | 0/10 → 0/10 | 15,7 → 25,1 |
| hingedBox | 46,1–47,6 → 49,7–53,3 | 21,3–21,4 → 19,2–21,3 | 7,7 → 15,4 | 14,2 → 25,1 | 0/10 → 2/10 | 11,8 → 18,9 |
| gross100k | 49,3–53,6 → 49,5–50,6 | 19,1–21,4 → 21,3–21,5 | 6,7 → 14,4 | 13 → 24,5 | 0/10 → 3/10 | 10,8 → 19,1 |
| gross500k | 48,7–49,9 → 48,7–49,6 | 21,5–21,6 → 21,6–21,6 | 10,3 → 18 | 17,2 → 28,1 | 0/10 → 1/10 | 18 → 23,6 |
| fluxclick | 50–53,6 → 50,5–53,8 | 19,1–21,5 → 19,1–21,3 | 7,8 → 16 | 14,9 → 25 | 0/10 → 0/10 | 13,2 → 22,2 |

**UHD 770, Qualität erzwungen** (Läufe vorher 1, nachher 2)

| Modell | fps | p95 ms | GPU-ms Drehen | Ruhebild ms (Median) | Ruhebilder > 100 ms | Hover ms |
|---|---|---|---|---|---|---|
| wallHolder | 48,9 → 49,2–53,4 | 21,5 → 19,1–21,4 | 8,1 → 13 | 10,7 → 27,1 | 0/5 → 2/10 | 11,5 → 19 |
| sign | 51,7 → 52,1–53,8 | 21,1 → 19,1–21,1 | 8 → 13,4 | 10,9 → 29,4 | 0/5 → 4/10 | 7,3 → 17,2 |
| housing | 48,8 → 49,3–53,6 | 21,5 → 19,1–21,6 | 15 → 17,5 | 17,2 → 36,5 | 0/5 → 3/10 | 16,5 → 20,9 |
| hingedBox | 51,5 → 49,5–53,8 | 21,2 → 19,1–21,5 | 12,3 → 16,5 | 14,2 → 32,1 | 0/5 → 2/10 | 11,8 → 17,5 |
| gross100k | 48,8 → 51,4–53,1 | 21,5 → 19,2–21,3 | 11,6 → 14,3 | 13 → 28,3 | 0/5 → 4/10 | 11 → 18,5 |
| gross500k | 48,6 → 53,4 | 21,6 → 19,3 | 17,3 → 14 | 17,3 → 18,9 | 0/5 → 0/5 | 17,8 → 18,9 |
| fluxclick | 49,2 → 53,5–64,7 | 21,6 → 15,6–19,1 | 13,4 → 13,6 | 11,3 → 29 | 0/5 → 0/10 | 12,7 → 22,8 |

**Software (SwiftShader), Automatisch = Leistung** (Läufe vorher 1, nachher 1)

| Modell | fps | p95 ms | GPU-ms Drehen | Ruhebild ms (Median) | Ruhebilder > 100 ms | Hover ms |
|---|---|---|---|---|---|---|
| wallHolder | 46,3 → 45,9 | 33,4 → 33,4 | 30,8 → 30,8 | 45,5 → 40,3 | 0/5 → 0/5 | 36,3 → 33,1 |
| sign | 31,3 → 33,1 | 50,1 → 49,9 | 36,3 → 35,8 | 49,3 → 50,7 | 0/5 → 0/5 | 40,9 → 53,1 |
| housing | 8,3 → 8,3 | 166,6 → 166,7 | 123,4 → 124,2 | 161,1 → 159,3 | 5/5 → 5/5 | 163,8 → 143,9 |
| hingedBox | 9,4 → 9,3 | 149,9 → 133,4 | 110,4 → 109,2 | 134,3 → 134,1 | 5/5 → 5/5 | 127,1 → 114,7 |
| gross100k | 35,5 → 34,6 | 33,4 → 50 | 32,8 → 32,1 | 49,3 → 47,4 | 0/5 → 0/5 | 43,4 → 44,9 |
| gross500k | 10,3 → 10,8 | 183,4 → 116,7 | 101,8 → 98,4 | 125,1 → 121 | 5/5 → 5/5 | 134,4 → 121,1 |
| fluxclick | 6,5 → 6,5 | 166,7 → 166,7 | 159,5 → 158,1 | 184,2 → 179,3 | 5/5 → 5/5 | 174,9 → 186,3 |

**Einordnung**
- **fps/p95 beim Drehen:** in allen Zeilen im selben Band wie vorher (Bildtakt springt je Lauf zwischen ~19 und ~21,5 ms p95). Außerhalb der Vorher-Spanne liegen Quadro/Qualität sign (53,5–54,2 → 49,9–52,6) und gross500k (ein gültiger Lauf, 48,5), Quadro/Ausgewogen erzwungen gross500k (53,6–54 → 49,8, ein Lauf) und housing (48,2); die UHD-Zeilen (Automatik und Qualität erzwungen) liegen gleich oder besser. Mit je einem bis zwei Läufen ist nicht belegt, ob das Taktlage oder Kosten sind – offener Punkt.
- **GPU-ms beim Drehen** steigt (UHD Ausgewogen 5,6–10,3 → 13,4–18 ms): vorher senkte AdaptiveDpr beim Drehen auf dpr 0,5, jetzt bleibt die Auflösung (Auftrag: keine Puffer-Neubauten). Headless bei ~20-ms-Takt unsichtbar; an einem 60-Hz-Bildschirm wäre gross500k auf der UHD (18 ms) knapp.
- **Ruhebild/Hover** steigen gewollt (AO, Composer): Quadro ~5 → 14–17 ms, UHD ~11–17 → 22–28 ms (Ausgewogen) bzw. 27–37 ms (Qualität). Hover rechnet kein AO neu, kostet aber auf der UHD 19–25 ms (Composer, MSAA-Auflösung, AO-Zusammensetzen).
- **Ausreißer:** einzelne Ruhebilder 300–520 ms nur auf der UHD 770 mit AO (Ausgewogen 0–3 von 10, Qualität 2–4 von 10); in einer eigenen Probe (8 Drehungen, UHD, Qualität) 25–30 ms ohne Ausreißer. Ursache offen (paralleler Electron-Lauf einer anderen Sitzung während der Messung nicht ausgeschlossen).

**Bewertung (unabhängiger Subagent, Runde 1, nur Fotos + Messwerte + Zielbild):** 4 Konsistenz 3 · 6 Dichte und Ruhe 3 · 10 Treue zum Zielbild 3 · 11 Viewport 2. Mängel nach Gewicht: (1) `qualitaet-uhd770-housing-dunkel-nachher.png` zeigt eine senkrechte Naht (links ohne, rechts mit AO) – vermutlich ein während des Ruhebild-Wechsels aufgenommenes Foto, nicht nachgeprüft; (2) GPU-ms beim Drehen etwa verdoppelt; (3) fps-Regel in einzelnen Quadro-Zeilen nicht belegt; (4) Ruhebild-Ausreißer UHD; (5) AO-Körnung in Schlitzen/Fugen bei Qualität (volle Auflösung), einzelne Pixelfehler im fluxclick-Knopf; (6) Achsenlinien in hell blasser, in dunkel kräftiger als vorher (Mischung vor statt nach der Tonkurve); (7) Leistung ohne AO (gewollt) – deutlicher Unterschied zwischen den Stufen; (8) Kanten schwarz und Bodenschatten fehlt (B3/B5). Eine zweite Runde entfiel (Vorgabe: keine weiteren Läufe, also keine neuen Fotos).

**Offen für die nächsten Schritte:** Wiederholungsläufe Quadro für die fps-Zeilen; Ursache der UHD-Ausreißer; AO-Körnung (Denoise-Radius/Samples in Qualität); Achsenlinien-Mischung; Bewegungs-dpr ohne Puffer-Neubau (feste Puffer, kleinerer Viewport) für die UHD; Hover-Kosten auf der UHD (Composer-Pässe zusammenlegen).


## Messung nach Studio-Look

Gemessen 05.12.2026 (18:31–19:50) am Zweig `feat/ui-2027-studio-look` (B2 übernommen und nachgebessert, dazu B3 und B5) mit [viewport-baseline.spec.ts](../../apps/desktop/e2e/viewport-baseline.spec.ts), vorher = `main` 9aab7c93 mit derselben Spec, abwechselnd vorher/nachher je Karte, zwei Runden, Stufe „Automatisch“ (Quadro → Qualität, UHD 770 → Ausgewogen). Der Bildtakt lag an diesem Abend bei ~66 Hz (rAF-Median 15,1 ms), also wieder wie in der Ausgangsbasis, nicht bei ~50 Hz wie bei B1/B2: die Zahlen sind nur untereinander vergleichbar. Rohdaten: `docs/ui-2027/.lokal/studio-messung/` (`final1/2-vorher|nachher`; Proben `diag-*`, `probe-*`), Fotos: `docs/ui-2027/.lokal/studio-fotos/`.

**Neu in der Spec:** je Drehung die Zahl der Bilder, das langsamste und seine Stelle (`turns`) sowie ein *Aufwachbild* (`wake`: ein Bild ohne Änderung nach 1,5 s Ruhe und eines direkt danach); `PARTBUDDY_BASELINE_TEMPLATES` grenzt die Vorlagen für Proben ein. Fotos kommen aus der neuen opt-in-Spec [viewport-photos.spec.ts](../../apps/desktop/e2e/viewport-photos.spec.ts) (wartet, bis die Ansicht nicht mehr zeichnet).

**Was sich geändert hat**
- **B2 nachgebessert.** *Ursache der Ruhebild-Ausreißer:* Das erste Bild, nachdem die GPU ≥ 0,3 s nichts gezeichnet hat, braucht auf der UHD 770 mit GPU-Synchronisation 150–450 ms, auch wenn es nichts Neues zeigt (Aufwachbild 200 ms vorher wie nachher, das Bild direkt danach 8–20 ms); auf der Quadro nicht. Unter B2 kam die Umgebungsverdeckung 300 ms nach der letzten Kamerabewegung, also genau nach so einer Pause. Kein Shader-Bau (Programmzahl unverändert). *Abhilfe:* Die Verdeckung kommt jetzt im Bild nach dem `sleep` von camera-controls (Dämpfung fertig, keine Taste gedrückt) und summiert sich über 12 Bilder in Folge (N8AO `accumulate`, 16 Proben je Bild) – kein Leerlauf davor, keine Körnung; danach zeigt jedes Bild, das nur Farben ändert, die gespeicherte Summe. *Naht:* in keinem der neuen Fotos (die Fotos warten, bis nichts mehr gezeichnet wird; die B2-Naht war vermutlich ein Foto während eines langsamen Aufwachbilds). *Ausgewogen (integrierte GPU) beim Drehen:* direkt auf die Leinwand ohne Composer (kein MSAA, keine Verdeckung), die Programme dafür baut `compileAsync` in Ruhe vor; mit Composer verlor die UHD 770 beim Drehen bei 66 Hz Bilder (fps 58–64, p95 bis 30 ms), 8-Bit- statt Half-Float-Puffer brachten nichts.
- **B3 Studio-Look.** Hintergrundverlauf aus den neuen Tokens `--cs-viewer-background-top/-bottom` (im Composer im Ton-Effekt gemischt, im direkten Weg als sRGB-Textur, beide ohne Tonkurve), weicher Kontaktschatten (Körper von unter dem Boden orthografisch gezeichnet, zweimal weichgezeichnet, als Abdunklung auf dem Boden; nur bei Änderung der Körper neu, 256 bzw. 512 Texel; nicht bei Schnitt, Röntgen, Draht, Explosion/Platte/Montage) statt PCF-Schattenkarte und Schattenebene, Raster- und Körperfarben nach `tokens-2027.css` (Raster dunkel heller als dort, sonst unsichtbar), Raster-Linien 0,8/1,1 statt 0,5/0,9. Licht bleibt `RoomEnvironment` (kein Download, keine HDRI nötig).
- **B5 Kanten und Auswahl.** Kanten 1,5 CSS-px (vorher 1,6) und leicht zur Kamera versetzt (`polygonOffset` −1/−2: an Bohrungsrändern und schräg gesehenen Flächen brachen sie sonst auf), Silhouette 1,5 px (vorher 1,4), beide in CSS-Pixeln, also bei jeder dpr gleich breit; der Umriss einer gewählten Fläche oder Kante erscheint zusätzlich dort, wo der Körper davor liegt, schwach in Auswahlfarbe, zur Körperfarbe hin gemischt (zweite Fat Line mit `GreaterDepth`, leicht zur Kamera versetzt, damit sie nicht mit der sichtbaren Linie flimmert; +1 Draw Call je Auswahl, kein Bildraum-Pass).
- **Leistung** (Software) unverändert ohne Composer; neu nur der Verlauf als Hintergrundtextur.

**Quadro RTX 4000, Automatisch = Qualität** (Läufe vorher 4, nachher 2)

| Modell | fps | p95 ms | GPU-ms Drehen | Calls | Ruhebild ms (Median) | Ruhebilder > 100 ms | Hover ms | Aufwachbild ms |
|---|---|---|---|---|---|---|---|---|
| wallHolder | 65,8–66 → 65,6 | 15,5–15,6 → 15,5–15,6 | 3,9 → 5,7 | 14 → 15 | 4,3 → 6,3 | 0/20 → 0/10 | 4,5 → 6,9 | 5 → 10,6 |
| sign | 65,8–66 → 65,8–66 | 15,5–15,6 → 15,5–15,6 | 4,1 → 6 | 14 → 15 | 4,5 → 7,3 | 0/20 → 0/10 | 4,5 → 5,2 | 5 → 6,3 |
| housing | 65,8–66 → 65,4–66 | 15,5 → 15,5–15,6 | 5,5 → 5,4 | 27,7 → 28,7 | 5,8 → 7,9 | 0/20 → 0/10 | 6,1 → 5,8 | 6 → 13,4 |
| hingedBox | 65,6–66 → 65,8–66 | 15,5–15,6 → 15,5–15,6 | 5,3 → 5,3 | 16 → 17 | 5,2 → 7,2 | 0/20 → 0/10 | 5,6 → 5 | 6,1 → 4,8 |
| gross100k | 65,8–66 → 65,6–66 | 15,5 → 15,5–15,6 | 4,7 → 6,2 | 12 → 13 | 4,9 → 6,4 | 0/20 → 0/10 | 5,4 → 7,3 | 5,8 → 10,4 |
| gross500k | 65,8–66 → 65,1–66 | 15,5–15,6 → 15,5–15,6 | 6,1 → 4,9 | 12 → 13 | 5,7 → 6,7 | 0/20 → 0/10 | 6,6 → 5,7 | 6,2 → 15,4 |
| fluxclick | 65,8–66 → 65,3–65,8 | 15,5–15,6 → 15,5–15,6 | 5,3 → 5,9 | 50 → 51 | 5,7 → 6,5 | 0/20 → 0/10 | 6,1 → 5,1 | 6 → 6,6 |

**UHD 770, Automatisch = Ausgewogen** (Läufe vorher 4, nachher 2)

| Modell | fps | p95 ms | GPU-ms Drehen | Calls | Ruhebild ms (Median) | Ruhebilder > 100 ms | Hover ms | Aufwachbild ms |
|---|---|---|---|---|---|---|---|---|
| wallHolder | 65,1–66 → 64,9 | 15,6 → 15,5 | 5,8 → 6,5 | 13,8 → 15 | 10 → 12,2 | 0/20 → 0/10 | 9 → 12,6 | 210,4 → 45,8 |
| sign | 65,4–65,8 → 65,1–65,6 | 15,6 → 15,5–15,6 | 5,9 → 6,7 | 14 → 15 | 8,9 → 21,2 | 0/20 → 0/10 | 8,6 → 11,3 | 211,1 → 474,9 |
| housing | 64,3–66 → 63,3–64,1 | 15,5–15,6 → 15,6 | 7,6 → 9,6 | 27,7 → 28,7 | 12,3 → 21,7 | 0/20 → 0/10 | 13,9 → 16,1 | 204 → 522,9 |
| hingedBox | 60,6–66 → 65,6 | 15,5–30,3 → 15,5–15,6 | 8,6 → 8,6 | 16 → 17,5 | 11,4 → 27,5 | 0/20 → 0/10 | 10,3 → 17,2 | 213,1 → 416,2 |
| gross100k | 57–66 → 62–66 | 15,5–30,4 → 15,6–30,1 | 6,4 → 6,4 | 12 → 13 | 11,5 → 22,4 | 0/20 → 0/10 | 10,1 → 19,8 | 215,7 → 66 |
| gross500k | 55,6–64,1 → 60,2–61,2 | 15,6–30,5 → 30,2–30,3 | 10,4 → 9,8 | 12 → 13 | 12,4 → 24 | 0/20 → 0/10 | 14,4 → 23,9 | 207,2 → 24,9 |
| fluxclick | 63,9–66 → 62,8–65,8 | 15,5–15,6 → 15,5–30 | 8,1 → 8,3 | 50 → 51 | 12,4 → 18,1 | 0/20 → 0/10 | 11,7 → 13,4 | 215 → 508,2 |

Spalten wie „Messung nach B2“; *Aufwachbild* = Median des ersten Bilds ohne Änderung nach 1,5 s Ruhe. Vorher = 4 Läufe `main` (`lauf1/2-vorher`, `final1/2-vorher`, alle am selben Abend), nachher = 2 Läufe des Endstands der Leistung (`final1/2-nachher`). Danach nur noch Linienbreiten und -versatz geändert (Kanten 1,1 → 1,5 px, verdeckter Auswahl-Umriss), kein neuer Lauf. Zwischenstand `lauf1/2-nachher` (Ausgewogen noch mit Composer beim Drehen): UHD fps 58,2–64,5, p95 in 9 von 14 Zeilen 30 ms – Anlass für das direkte Zeichnen beim Drehen.

**Einordnung**
- **Quadro (Qualität):** fps und p95 beim Drehen in allen Zeilen im Band von vorher (65,1–66 fps, p95 15,5–15,6 ms). GPU-ms beim Drehen bis +1,9 ms, Ruhebild +1–3 ms (Nachbearbeitung, Verdeckung), Hover 5–7 ms (vorher 4,5–6,6; die Verdeckung wird dabei nicht neu gerechnet). Draw Calls +1 (Kontaktschatten).
- **UHD 770 (Ausgewogen):** p95 in 6 von 7 Zeilen im Band von vorher; fps in hingedBox, gross100k, gross500k, fluxclick im Band, in wallHolder (64,9 gegen 65,1–66), sign (65,1–65,6 gegen 65,4–65,8) und housing (63,3–64,1 gegen 64,3–66) knapp darunter, bei gleichem p95. gross500k: p95 30,2–30,3 in beiden Läufen (vorher 15,6–30,5), fps 60,2–61,2 (vorher 55,6–64,1). Mit 2 Läufen nicht sicher von Streuung zu trennen – offener Punkt, kein klarer Rückschritt, aber auch kein Gleichstand. GPU-ms beim Drehen +0–2 ms (vorher senkte AdaptiveDpr beim Drehen auf dpr 0,5, jetzt volle Auflösung ohne MSAA).
- **Ruhebilder > 100 ms: 0 von 70 je Karte** (B2: bis 3/10 auf der UHD). Das Ruhebild ist jetzt das letzte von 12 aufsummierten Verdeckungsbildern: Quadro 6–8 ms, UHD 12–28 ms (B2: 22–28 ms).
- **Aufwachbild:** auf der UHD vorher wie nachher 150–520 ms (Median vorher ~210, nachher streut stark zwischen 25 und 520 ms), auf der Quadro 5–15 ms. Der erste Bildwechsel nach Leerlauf (z. B. Beginn einer Drehung, `turns` Bild 0) bleibt so langsam; das trifft `main` genauso und ist kein Ruhebild. Im rAF-Takt (fps/max) zeigt es sich nur vereinzelt.
- **Leistung (Software)** nicht neu gemessen: kein Composer wie vorher, neu nur der Verlauf als Hintergrundtextur.

**Bewertung (unabhängiger Subagent, Fotos vorher/nachher + ×2-Ausschnitte gegen Prototyp, Zielbilder und Profi-Niveau; Kriterium: Note Runde 1 → Runde 2 → Nachprüfung):** Kantenqualität 3 → 3 → 4 · Tiefenwirkung 4 → 4 → 4 · Ruhe 3,5 → 4 → 4 · Lesbarkeit der Form 4 → 4 → 4 · Auswahl-Erkennbarkeit 2,5 → 4 → 4 · Hell/Dunkel 3 → 4 → 4. Nach Runde 1: Raster dunkel heller und kräftiger, Kontaktschatten stärker und breiter, verdeckter Auswahl-Umriss zur Körperfarbe gemischt (dunkel war er satt blau); nach Runde 2: Kanten 1,5 px und zur Kamera versetzt (Bohrungsränder brachen auf). Ein Befund aus Runde 1 (Auswahl schlägt durch die Wand) war laut Gutachter selbst unbelegt, die Doppellinien an den Scharnierrollen sind Geometrie (vorher genauso).

**Offen:** Kontaktschatten im dunklen Thema kaum sichtbar; die Kante zwischen fast gleich ausgerichteten Flächen am Wandhalter bleibt dünn; kleine Lücke an einem Bohrungsrand, leichte Körnung der Verdeckung im Bohrungsinneren (Quadro); Auswahl-Umriss wirkt eher 1 als 2 px, ~~Füllung blasser als im Zielbild~~ (Nachtrag Auswahlfüllung); Unterseite in der Ansicht von unten flach; UHD-Zeilen housing/gross500k mit mehr Läufen nachmessen; Software-Stufe nicht neu gemessen; das Aufwachbild nach Leerlauf auf der UHD 770 (vorher wie nachher) – nicht in der Hand der App.

## Nachtrag Studio-Look (Nachmessung)

Gemessen 06.12.2026 (21:49–22:20), UHD 770 (`PARTBUDDY_E2E_GPU=low`), Stufe „Automatisch“ (= Ausgewogen), housing und gross500k (`knot-500k.stl`), mit [viewport-baseline.spec.ts](../../apps/desktop/e2e/viewport-baseline.spec.ts). Einen Schalter, der nur den Studio-Look abschaltet, gibt es nicht; *alt* ist deshalb `9755be19` (= `ae974c98^`, vor dem Studio-Look) mit derselben Spec, *neu* `main` e34b7369 – der Vergleich enthält also auch B4–B8 und W4–W6. Abwechselnd alt/neu, zwei Reihen à 3 Runden (alt 6 Läufe, neu 3 vor und 3 nach der Korrektur unten), dazu ein Lauf Stufe „Leistung“. Bildtakt den ganzen Abend ~66 Hz (rAF-Median 15,1 ms in allen Läufen). Rohdaten: `docs/ui-2027/.lokal/studio-nach/messung/`.

**Neu in der Spec:** `pacing` meldet die Stelle der längsten Lücke (`slowAt`) und wie viele Shader-Programme die Drehung gebaut hat (`compiled`). Das Fenster wird nur noch vergrößert (`setSize`), nicht mehr verschoben; die App hält ein Testfenster selbst neben allen Bildschirmen (gilt auch für [viewport-photos.spec.ts](../../apps/desktop/e2e/viewport-photos.spec.ts)).

**Befund und Korrektur:** Neu hatte in jedem Lauf genau eine Lücke von 76–91 ms im 3./4. Bild der ersten Drehung, dazu 1–2 neu gebaute Programme (Körpermaterial mit Flächentönung und Fat-Line-Material). Ursache: Ausgewogen zeichnet beim Drehen direkt auf die Leinwand; die Programme dafür baute `compileAsync` nur, wenn der Bewegungszustand wechselte – zum ersten Mal beim Einhängen der Ansicht, als das Modell noch nicht geladen war. Jetzt prüft [PostEffects.tsx](../../apps/desktop/src/renderer/src/viewer/PostEffects.tsx) in Ruhe nach jedem Composer-Bild, ob neue Programme entstanden sind (Modell, Revision, Darstellungsart), und baut dann deren Gegenstück für den direkten Weg vor. Danach `compiled` 0 und keine Lücke über 33 ms in 6 von 6 Zeilen.

| Modell | Zustand | fps | p95 ms | längste Lücke ms | GPU-ms Drehen | Ruhebild ms | Hover ms | Aufwachbild ms |
|---|---|---|---|---|---|---|---|---|
| housing | alt (6) | 63,5–66 | 15,5–15,6 | 15,6–182 | 6,4–8,8 | 11,4–14,9 | 11,7–16,1 | 202–235 |
| housing | neu vor Korrektur (3) | 64,9–65,1 | 15,5–15,6 | 76 | 9,1–9,4 | 23–23,7 | 12,5–23 | 21–509 |
| housing | neu (3) | 65,6–65,8 | 15,5–15,6 | 30–31 | 7,6–9,2 | 18–26,3 | 13–21,2 | 20–509 |
| housing | Leistung (1) | 66 | 15,5 | 15,7 | 4,1 | 9,9 | 8,7 | 200 |
| gross500k | alt (6) | 65,8–66 | 15,5–15,6 | 15,7–31 | 8,1–10,5 | 10,3–12,4 | 10,2–18,2 | 46–220 |
| gross500k | neu vor Korrektur (3) | 64,7–65,6 | 15,5–15,6 | 31–91 | 9,9–10,5 | 20,3–24,4 | 12,1–14,4 | 479–528 |
| gross500k | neu (3) | 65,6–65,8 | 15,6 | 30–30,3 | 7,7–10,4 | 17,5–22,4 | 14–20,9 | 495–497 |
| gross500k | Leistung (1) | 66 | 15,6 | 15,8 | 4,9 | 10 | 10,8 | 185 |

**Einordnung**
- **Drehen:** Mit der Korrektur liegen fps und p95 im Band von alt; die 0,2–1 fps der B3-Messung waren die eine Kompilier-Lücke je Sitzung, kein Dauerkosten-Effekt. GPU-ms beim Drehen im Rauschen (alt 6,4–10,5, neu 7,6–10,4). Alt hat vereinzelt ebenfalls eine lange Lücke zu Beginn der ersten Drehung (housing 137/182 ms in 2 von 6 Läufen, ohne neue Programme: Aufwachbild).
- **Ruhebild** ~2× alt (Verdeckung über 12 Bilder, wie in B3 gewollt), **Hover** gleich bis +5 ms.
- **Aufwachbild** (erstes Bild nach 1,5 s Leerlauf) neu meist ~500 ms statt ~200 ms, auch das erste Bild einer Drehung nach Leerlauf (`turns`, Bild 0: neu 410–510, alt 180–240 ms). Vermutlich der Composer mit MSAA-Puffern auf der aus dem Leerlauf geweckten GPU (nicht weiter untersucht); im rAF-Takt beim Drehen nicht sichtbar. Offen, keine kleinste Änderung dafür.
- **Leistung** (erstmals neu gemessen): das günstigste Profil, GPU-ms beim Drehen 4–5 ms, Ruhebild ~10 ms, fps am Bildtakt.

**Optik** (Quadro, [viewport-photos.spec.ts](../../apps/desktop/e2e/viewport-photos.spec.ts), Fotos `docs/ui-2027/.lokal/studio-nach/fotos-*`):
- **Auswahl-Umriss:** Die Ursache für „wirkt 1 px“ war die schwarze Körperkante (zur Kamera versetzt, −1/−2), die die Mitte des 2,5-px-Umrisses überdeckte – im 3×-Ausschnitt ein blau-schwarzer Strichsaum. Der Umriss ist jetzt selbst versetzt (−2/−4) und durchgehend blau. Ein stärkerer Versatz (−2/−16, verdeckter Umriss −2/−24) brachte in Runde 2 nichts und im dunklen Thema wieder Strichel, daher verworfen.
- **Füllung:** `selectionTint` 0,25 → 0,4 (Token-Farbe, nur Mischanteil): hell klarer blau, Schattierung bleibt lesbar.
- **Kontaktschatten dunkel:** nicht geändert. Er ist schon Schwarz mit Deckkraft 0,95 auf `--cs-viewer-background-bottom` #161615; dunkler geht nicht, sichtbarer nur mit hellerem Boden (Token-Änderung). Das Zielbild `arbeitsbereich-dunkel.webp` zeigt ebenfalls keinen Bodenschatten.
- **Bohrungsrand:** Die Lücke an der zur Kamera abgewandten Seite des Bohrungsrands (wallHolder) ist noch da; **dünne Kante am Wandhalter** ist die normale 1,5-px-Kante zwischen zwei fast gleich geneigten Flächen, keine Lücke. Beides nicht geändert. Nachtrag 08.12.2026: Die Lücke ist der Durchblick durch die Bohrung auf den Hintergrund, kein Renderfehler (siehe „Nachtrag Studio-Look-Reste“).

**Bewertung** (unabhängiger Subagent, Fotos vorher/nachher gegen Zielbilder; Treue/Klarheit/Dichte/Lesbarkeit, vorher → nachher): Auswahl hell 2/2/4/2 → 3/3/4/3, Auswahl dunkel 2/2/4/2 → 3/3/4/3, Auswahl von hinten 2/2/3/2 → 2/2/3/2, Kontaktschatten dunkel 1/2/4/2 (unverändert), Kanten/Bohrungsränder 2/3/2/3 (unverändert). Ziel 4 nicht erreicht; Runde 2 (stärkerer Versatz) ohne Gewinn, zurückgenommen.

**Offen:** Aufwachbild ~500 ms auf der UHD 770; Kontaktschatten dunkel (Token-Frage). Umriss an Nachbarwänden, Umriss dunkel, verdeckter Umriss und Kantenfarbe: erledigt im Nachtrag unten. `viewport-look-shots.spec.ts` (W6) lief am 07.12.2026 auf `feat/ui-2027-edges-outline` (Quadro) durch.

## Nachtrag Kanten und Auswahl-Umriss (B3-Reste)

07.12.2026, Zweig `feat/ui-2027-edges-outline` (von `main` b9b3c6af).

**Kanten:** Die Modellkanten im Look „Schattiert mit Kanten“ (und Röntgen) haben ein eigenes Token `--cs-viewer-feature-edge`, das auf die Palette zeigt: hell `--cs-color-text-muted` (#63635e), dunkel `--cs-color-border` (#3b3a37). Sie sind 1,25 statt 1,5 px breit. Die Silhouette bleibt bei `--cs-viewer-edge` (fast schwarz) und 1,5 px. „Verdeckte Kanten“ (Strichzeichnung) und Drahtmodell bleiben schwarz wie im Zielbild `darstellungsarten.webp`.

**Auswahl-Umriss im Bildraum** ([selectionOutline.ts](../../apps/desktop/src/renderer/src/viewer/selectionOutline.ts)):
- Die gewählte Fläche wird als eigene kleine Geometrie in eine Maske gezeichnet (RG8, 4× MSAA, ohne Tiefentest). Rot heißt: Hier ist die Fläche sichtbar, verglichen mit der Tiefe des Composers. Grün heißt: Hier liegt die Fläche.
- Im Composer läuft vor der Tonung ein Effekt im selben Pass. Er legt einen 2,5 px breiten Ring um beide Maskenränder: 12 Abtastpunkte auf einem Kreis, Maximum minus Minimum.
- Der sichtbare Ring bekommt das neue Token `--cs-viewer-selection-outline`: hell = Auswahlfarbe, dunkel = `--cs-color-accent` (#2f6ad6, tiefer als die Füllung). Der verdeckte Ring bekommt dieselbe Farbe, 35 % zur Körperfarbe gemischt (vorher 55 %).
- Ohne gewählte Fläche zeichnet der Effekt nichts, sein Shader springt über eine Uniform sofort zurück.
- Die alten Fat-Lines bleiben für Bilder ohne Composer: das Profil „Leistung“ und das Drehen in „Ausgewogen“. In Composer-Bildern deckt der Ring sie ab.
- Runde 2: Die Maske bekam MSAA, vorher hatte der verdeckte Umriss auf Schrägen Treppen.

**Messung** ([viewport-baseline.spec.ts](../../apps/desktop/e2e/viewport-baseline.spec.ts)):
- Neu ist `PARTBUDDY_BASELINE_SELECT=1`: Vor dem Messen wird geklickt, was in der Mitte der Ansicht liegt. Damit kosten Drehen, Ruhe und Hover den Ring mit.
- Verglichen wurde *alt* b9b3c6af (temporärer Worktree, gleiche Spec) mit *neu*, Stufe „Automatisch“ (Quadro = Qualität, UHD 770 = Ausgewogen), im Wechsel alt/neu/neu/alt, je 2 Läufe.
- Bildtakt durchgehend 66 Hz, rAF-Median 15,1 ms in allen Läufen.
- fluxclick: Der Klick trifft den Zuggriff der gewählten Zylinderfläche, die Drehung zieht dann statt zu drehen. Deshalb wurde fluxclick beim Drehen ohne Auswahl gemessen (je 2 Läufe); mit Auswahl nur Hover.
- Rohdaten: `docs/ui-2027/.lokal/kanten-messung/`.

| GPU | Modell | fps alt → neu | p95 ms | GPU-ms Drehen | Ruhebild ms | Hover ms |
|---|---|---|---|---|---|---|
| Quadro | wallHolder | 66 → 65,8 | 15,5–15,6 → 15,6 | 5,8 → 6,1 | 7,3–12,8 → 7,7–7,8 | 5,6–5,7 → 9,5–9,7 |
| Quadro | hingedBox | 65,8–66 → 65,6–65,8 | 15,5–15,6 → 15,5 | 4,7–4,8 → 4,7–5 | 7,3–9,3 → 7,5–7,8 | 5–5,8 → 6,1–6,2 |
| Quadro | fluxclick (ohne Auswahl) | 65,6–66 → 65,8 | 15,6 → 15,6 | 5–7,1 → 5,4–6,1 | 7–7,2 → 8,1–8,2 | 6,1–6,3 → 6,3–6,5 |
| Quadro | knot-100k | 66 → 65,8–66 | 15,5 → 15,6 | 6,4–7,3 → 5,1–7,9 | 6,3–6,6 → 7–7,5 | 5,6–9,9 → 6–7,4 |
| Quadro | knot-500k | 65,6–66 → 65,6–66 | 15,5–15,6 → 15,6 | 5,8–5,9 → 5,9–6,2 | 7,7–8,2 → 8–8,5 | 7–11,7 → 6,8–7,1 |
| UHD 770 | wallHolder | 65,4–65,8 → 65,2–65,6 | 15,5–15,6 → 15,6 | 7,9–8,3 → 8,1–8,2 | 18,7–19,1 → 14,7–24,9 | 21,7–22 → 21,9–22,6 |
| UHD 770 | hingedBox (9 Läufe je Stand) | 61,1–66 → 60,4–65,8 | 15,5–15,6 → 15,5–15,6 | 7,2–9,4 → 6,7–9,4 | 22,2–29 → 24,1–31,3 | 12,5–25,2 → 14,8–26,9 |
| UHD 770 | fluxclick (ohne Auswahl) | 65,4–65,6 → 65,6–65,8 | 15,6 → 15,5–15,6 | 8,3–8,6 → 8,3–8,6 | 21,5–24,9 → 22,3–23,1 | 12,4–13,6 → 22,9–23,9 |
| UHD 770 | knot-100k | 65,4–65,6 → 65,2–65,6 | 15,6 → 15,5–15,6 | 8,8–9,1 → 7,7–8,8 | 23,7–24,5 → 30,2–30,7 | 12,9–19,1 → 25,5–25,7 |
| UHD 770 | knot-500k | 65,6 → 65,2–65,4 | 15,5–15,6 → 15,5–15,6 | 10,8–10,9 → 10,9–11,4 | 19,8–25,6 → 23,5–34,8 | 22–23,2 → 17,3–30,1 |

**Einordnung**
- **Drehen:** GPU-ms, p95 und rAF-Median liegen im Band von alt. Der größte Anstieg ist +0,5 ms (knot-500k UHD, Höchstwert). Auf der UHD dreht „Ausgewogen“ direkt auf die Leinwand, dort zeichnet der Ring gar nicht.
- **hingedBox auf der UHD:** Die fps-Spanne kommt von einer einzelnen Lücke von 360–425 ms im 3.–5. Bild der ersten Drehung. Sie trat alt in 4 von 9 Läufen auf, neu in 6 von 9; ohne MSAA in der Maske in 1 von 2. Es gibt keine neu gebauten Programme, und alt zeigt dieselbe Lücke. Das ist das bekannte Aufwachbild (siehe oben), kein Dauerkostenpunkt. Deshalb wurde nichts auf eine Stufe beschränkt.
- **Ruhe/Hover:** Auf der Quadro kostet der Ring mit Auswahl 0–0,5 ms je Bild, beim wallHolder mit großer gewählter Fläche ~4 ms im Hover (5,7 → 9,6; das war die Taktlage der GPU, nicht der Ring, siehe „Nachtrag Hover-Kosten des Auswahl-Rings“). Auf der UHD schwanken Ruhe- und Hover-Bilder zwischen ~13 und ~30 ms auch innerhalb eines Stands; knot-100k Ruhe +6 ms in beiden Läufen. Bei fluxclick ohne Auswahl (Ring aus) wechselt der Hover-Median ebenfalls zwischen ~13 und ~23 ms, das ist also Rauschen.

**Bewertung** (Subagent, alt/neu blind als A/B gegen die Zielbilder; Treue/Klarheit/Dichte/Lesbarkeit, alt → neu Runde 2):

| Kategorie | alt → neu |
|---|---|
| Kanten hell | 2/3/2/3 → 4/4/4/4 |
| Kanten dunkel | 3/3/3/3 → 4/4/4/4 |
| Auswahl hell | 2/2/3/2 → 4/5/4/5 |
| Auswahl dunkel | 2/2/3/2 → 4/4/4/4 |
| Auswahl von hinten hell | 2/3/4/2 → 4/4/4/4 |
| Auswahl von hinten dunkel | 3/3/4/3 → 4/4/4/4 |

Runde 1 hatte von hinten 3/3/3/4 wegen der Treppen.

**Offen** (Gutachter):
- Blassblaue Ausläufer an der Nachbarwand des hingedBox: Das ist der verdeckte Teil der Fläche hinter dem Wandrand, alt zeigt sie genauso. Nachtrag W9: Seit dem Ring im Bildraum (B3, #718) ist das nur noch ein blasser Umriss ohne Füllung, nachgeprüft mit Fotos (Quadro) und 4/4/4/4 bewertet. Seit 08.12.2026 entfällt der verdeckte Umriss bei größtenteils sichtbaren Flächen (Entscheidung „Nur ganz verdeckt“, siehe „Nachtrag Studio-Look-Reste“).
- ~~Die Füllung ist grau-lavendel statt klar hellblau wie im Zielbild.~~ Erledigt, siehe „Nachtrag Auswahlfüllung und B13-Prüfung“ unten.
- ~~Der Umriss im Dunkeln leuchtet weniger als im Zielbild.~~ Erledigt, siehe „Nachtrag Umriss nach innen“ unten.
- ~~Bohrungsringe von hinten wirken wie Kapseln, und die Kante, auf die man genau von der Seite schaut, wird doppelt breit (beides Folge der festen Ringbreite).~~ Erledigt, ebenda.
- Die Doppellinie am Saum des fluxclick ist echte Geometrie (Nut). Mit grauer Kante neben schwarzer Silhouette wird sie sichtbar.
- Fotos: `docs/ui-2027/.lokal/kanten-fotos/` (`alt`, `neu2` = Runde 1, `neu3` = Runde 2).

### Nachtrag Umriss nach innen (B3-Reste)

07.12.2026, Zweig `fix/ui-2027-outline-ring` (von `main` 44690b61).

**Ursachen**
- *Kapseln und doppelte Breite:* Der Ring lag mittig auf dem Maskenrand, 1,25 px nach innen und 1,25 px nach außen. Ist die Maske nur wenige Pixel breit, verschmelzen die Ringe beider Ränder. Eine Fläche genau von der Seite wird so zu einem Strich von Breite plus 2,5 px. Eine schräg gesehene Bohrung (Loch in der Maske) läuft zu, und von hinten wird der dünne Ring der Bohrungswand zu einem Wulst. Die Fat-Lines liegen ebenfalls mittig auf den Kanten und hätten das Gleiche gezeichnet.
- *Dunkel matt:* Der Ring läuft vor der ACES-Tonung. `#2f6ad6` kam als (42, 112, 210) heraus, mit wenig Sättigung.

**Lösung** ([selectionOutline.ts](../../apps/desktop/src/renderer/src/viewer/selectionOutline.ts))
- Der Ring liegt zu drei Fünfteln innen: Minimum auf einem Kreis von 8 Abtastpunkten mit 1,5 px Radius. Zu zwei Fünfteln liegt er außen: Maximum aus 4 Abtastpunkten im Abstand von 1 px. Der Ring ist Maximum minus Minimum.
- Die Bohrung bleibt offen, eine Fläche genau von der Seite wird Breite plus 2 px statt plus 2,5 px, also so breit wie jede andere Kante. Der äußere Pixel deckt die äußere Hälfte der Körperkanten. Ganz nach innen (Runde 1) blitzte die Silhouette daneben durch, und eine verdeckte Fläche von der Seite wurde zur Haarlinie.
- Mit 13 Texturzugriffen kostet der Ring so viel wie vorher (12 + 1).
- Die Fat-Lines einer gewählten Fläche (`outlineLines`) blendet PostEffects in Composer-Bildern aus; der Ring würde sie nicht mehr abdecken. Sie bleiben für die Bilder ohne Composer. Das Ausblenden läuft vor `AoReuse`: Eine Auswahl ändert den Tiefenschlüssel nicht mehr.
- Das Token `--cs-viewer-selection-outline` dunkel ist jetzt `#0068ff`. Nach der Tonung ergibt das (24, 111, 227), das Zielbild liegt bei (20–44, 90–115, 201–247).

**Messung** (`PARTBUDDY_BASELINE_SELECT=1`, wallHolder + hingedBox, Rohdaten `docs/ui-2027/.lokal/outline-messung/`):
- *Quadro, im Wechsel alt/neu/neu/alt, Zwischenstand mit 12 + 4 Abtastpunkten:* fps 65,8–66, p95 15,5, GPU-ms Drehen 3–6,3 in beiden Ständen. Ruhe 4,5–5,4 ms neu gegen 5,1–8,9 alt, Hover 3,9–11,1 gegen 3,6–5,8.
- *UHD 770, Endstand im Wechsel mit alt:* Die Ruhebilder springen zwischen ~15 und ~31 ms. Beim hingedBox lag alt bei 15,7 / 16,1 / 25 / 26,8 ms, neu bei 24–28,5 ms. Die Spannen überlappen, das ist das bekannte Rauschen. fps und p95 sind gleich.

**Bewertung** (Subagent, alt/neu blind als A/B gegen die Zielbilder; Treue/Klarheit/Dichte/Lesbarkeit, Runde 2, hell | dunkel):

| Kategorie | alt → neu |
|---|---|
| Bohrungswand von hinten | 2/2/2/3 → 3/3/3/4 \| 2/2/2/3 → 4/3/3/4 |
| Fläche genau von der Seite | 4/4/4/4 → 4/4/4/4 \| 3/4/4/4 → 4/4/4/4 |
| Fläche von unten (Bohrungsellipsen) | 4/4/4/4 → 4/4/4/4 \| 3/4/4/4 → 4/4/4/4 |
| Fläche schräg | 4/4/4/4 → 3/3/4/4 \| 4/4/4/4 → 3/3/4/3 |
| hingedBox | 4/4/4/4 → 4/3/4/4 \| 4/4/4/4 → 4/3/4/4 |
| hingedBox von unten | 3/3/3/3 → 3/4/3/4 (beide) |
| fluxclick Ø 2 mm | 3/4/3/4 → 4/4/4/4 \| 4/4/3/4 → 4/4/4/4 |
| fluxclick von unten | 4/4/4/4 → 3/3/4/4 (beide) |

In Runde 1 (nur nach innen) hatte der Gutachter alt bei Bohrung von hinten, Seite und fluxclick von unten noch mit 2–3 bewertet, neu mit 4/4/4/4. Insgesamt bevorzugt er neu („schmal und satt“).

**Offen** (Gutachter Runde 2):
- Bohrungswand von hinten: Ober- und Unterkante des Rings liegen fast übereinander. Das ist die echte Projektion des kurzen Zylinders, liest sich aber noch als kräftiger Ring (3–4). Untersucht im „Nachtrag Studio-Look-Reste“.
- Fläche schräg und hingedBox: Dunkle Kantenpunkte am Blau, vor allem innen am Bohrungsrand und an den Scharnier-Aussparungen. Das ist die Kante der Nachbarfläche, die auf deren Seite liegt.
- hingedBox von unten: Die verdeckte Linie ist ihm zu kräftig (gilt alt wie neu, `hiddenSelectionFade`).
- fluxclick von unten: eine dunkle Kerbe an der Endkappe.
- Fotos: `docs/ui-2027/.lokal/outline-fotos/` (`alt`, `neu1` = Runde 1, `neu3` = Runde 2, `neu4` = Endstand mit 8 + 4 Abtastpunkten, optisch gleich `neu3`).

### Nachtrag Hover-Kosten des Auswahl-Rings

07.12.2026, Zweig `perf/ui-2027-hover-ring` (von `main` 750e7d37).

**Befund:** Die ~4 ms mehr beim Überfahren (wallHolder, Quadro, 5,7 → 9,6 ms) stammen nicht vom Ring. Der Hover-Median der
Baseline wechselt in *beiden* Ständen zwischen zwei Lagen, ~3–6 ms und ~9,3 ms (alt: 3,4 / 3,2 / 9,2 / 9,5 / 9,4 ms). Die
Hover-Bilder kommen nur alle 60 ms, gemessen wird bis zum GPU-Sync. Die Lage hängt deshalb am Taktzustand der GPU, nicht
an der Arbeit im Bild. Belastbar ist die GPU-Zeit (Timer-Query) über 150 Bilder am Stück mit gewählter Fläche, ohne
Kamerabewegung, also mit derselben Arbeit wie ein Hover-Bild. Zerlegt mit Schaltern im Diagnose-Build (UHD 770, hingedBox):
Ring aus 9,2 ms, Ring an 10,24 ms. Der Ring kostet dort ~1 ms je Bild:
- ~0,6 ms: Die Maske wurde jedes Bild neu gezeichnet und ihr MSAA aufgelöst, obwohl sich Tiefe, Kamera und Fläche beim
  Überfahren nicht ändern.
- ~0,4 ms: Der Ring-Shader las auch dort 13-mal die Maske, wo weit und breit keine Fläche liegt (der größte Teil des Bilds).

Auf der Quadro kostet der Ring ~0,2–0,4 ms, der Rest ist Rauschen.

**Änderung** ([selectionOutline.ts](../../apps/desktop/src/renderer/src/viewer/selectionOutline.ts)):
- Die Maske wird nur neu gezeichnet, wenn sich ihr Schlüssel ändert. Der Schlüssel ist der `depthKey` der Szene (Kamera,
  Puffergröße, Tiefe schreibende Meshes) plus die umrissenen Flächen. Ein neuer Tiefenpuffer oder eine neue Größe zeichnen
  sie ebenfalls neu. PostEffects reicht dafür die Szene mit (`setView` statt `setCamera`).
- Der Shader liest zuerst die 5 äußeren Punkte. Ist dort keine Fläche (Grün 0, Rot liegt nie über Grün), ist der Ring 0, und
  er springt vor den 8 inneren Punkten zurück. Das Ergebnis ist bitgleich.
- Grenze (`shortcut:` im Code): Fat-Lines fehlen im Schlüssel, wie bei der Umgebungsverdeckung. Eine Hover-Linie ragt etwa
  1 px über die Silhouette eines Körpers. Wurde die Maske gezeichnet, während eine zu sehen war, bleibt dieses Pixel bis
  zur nächsten Änderung.

**Messung** (`PARTBUDDY_BASELINE_SELECT=1`, Stufe Automatisch, alt = 750e7d37 im Wechsel alt/neu/neu/alt; Rohdaten
`docs/ui-2027/.lokal/hover-messung/`, Diagnose `probe1–3`). GPU-ms Hover = Median der Timer-Query über 150 Bilder am Stück, je
Lauf 6 Blöcke:

| GPU | Modell | GPU-ms Hover alt → neu | Hover-Median ms (Baseline) | fps / p95 | GPU-ms Drehen |
|---|---|---|---|---|---|
| Quadro | wallHolder (5 Läufe je Stand) | 2,86–2,94 → 2,69–2,71 (ein neu-Lauf 4,67, ganzer Lauf langsamer, Drehen ebenso) | 3,2–9,5 → 5,4–9,3 | 65,8–66 → 65,6–66 / 15,5–15,6 | 4,2–6,1 → 4,1–6,1 |
| Quadro | hingedBox | 3,52 → 3,47 / 4,17 (Taktlage) | 4,7–7,2 → 6,2 | 65,8 / 15,6 | 2,5–3,9 → 2,8–4,6 |
| UHD 770 | wallHolder | 9,35–9,41 → 9,31–9,33 | 11,3–23,9 → 11,2–20 | 65,6–65,8 → 64,7–65,1 / 15,5–15,6 | 6,9–7,7 → 7,7–7,9 |
| UHD 770 | hingedBox | 10,27 → 9,22–9,26 | 14,9–24,7 → 14,3–22,1 | 65,6 → 65,8–66 / 15,5–15,6 | 8,4–8,6 → 8,4–8,7 |

- hingedBox auf der UHD: −1 ms je Hover-Bild (−10 %), gleich auf mit „Ring aus“. Beim wallHolder füllt die gewählte Fläche
  einen großen Teil des Bilds. Dort braucht der Ring alle 13 Punkte, und es bleibt beim Stand von alt.
- Ruhebild, Drehen und p95 liegen im Band von alt. Beim wallHolder auf der UHD lagen die fps neu bei 64,7–65,1 statt
  65,6–65,8. Dort dreht „Ausgewogen“ direkt auf die Leinwand, ohne Composer, und die geänderte Stelle läuft gar nicht.

**Optik:** Fotos hell/dunkel mit gewählter Fläche (wallHolder Bohrung/Fläche aus vier Richtungen, hingedBox, fluxclick;
`.lokal/hover-messung/fotos/alt|neu`), pixelweise verglichen: gleich. 17 von 18 Aufnahmen weichen höchstens 4 Tonstufen ab, kein Pixel um mehr als 8
(Rauschen der Verdeckung). Die Ausnahme ist „wallHolder Fläche“ (~350 Pixel an Kanten). Diese Aufnahme schwankt schon
zwischen zwei Läufen desselben Stands um 386–641 Pixel, weil die Kamerafahrt der Ansicht „0“ nicht immer gleich endet.

**Endlosschleife aus #736** (durchsichtige Scheibe am Schnittgriff): Andere Ursache, nur dokumentiert. three zeichnet ein
durchsichtiges, doppelseitiges Material in zwei Durchgängen (Rück-, dann Vorderseite) und setzt dafür in *jedem* Render
zweimal `material.needsUpdate` (`WebGLRenderer.renderObject`, `forceSinglePass === false`). `depthKey` zählt die
`material.version` jedes Tiefe schreibenden Meshes. Der Schlüssel ändert sich so jedes Bild, `AoReuse` beginnt die
Verdeckung neu und ruft `invalidate()` auf. Nachgestellt mit der durchsichtig geschalteten Scheibe: Version +2 je Bild,
~730 Renders/s im Ruhezustand; undurchsichtig 0. Das betrifft jedes sichtbare Mesh mit `transparent` + `DoubleSide` +
`depthWrite`. Abhilfe, falls wieder eins gebraucht wird: am Material `forceSinglePass` setzen oder `depthWrite={false}`.

## Nachtrag Auswahlfüllung und B13-Prüfung

Stand 07.12.2026, Fotos Quadro (`PARTBUDDY_E2E_GPU=high`) unter `docs/ui-2027/.lokal/w8-fotos/`.

**Auswahlfüllung** ([faceTint.ts](../../apps/desktop/src/renderer/src/viewer/faceTint.ts) `selectionFill`): Die Füllung
war die Körperfarbe, in three's linearem Farbraum zu 40 % zur Auswahlfarbe gemischt, danach durch die ACES-Tonkurve.
Linear gemischt geht das Blau im Grau unter (Grün kaum über Rot), und die Tonkurve nimmt weitere Sättigung. Das ergab
hell #b2b9d0, also grau-lavendel. Jetzt wird wie in CSS gemischt (sRGB), auf die Helligkeit des Körpers angehoben und wie
die Dünnwandfarbe um die Tonkurve vorgestellt (`beforeTone`). Das Anheben endet dort, wo eine beleuchtete Fläche die
Farbe durch die Tonkurve nicht mehr erreicht; sonst kippt sie ins Cyan. Das ist hell bei etwa 65 % der Körperhelligkeit,
dunkel bei voller. In der Bildmitte gemessen: hell (179,186,207) → (144,171,219), dunkel (151,167,200) → (137,163,210).
Gutachter (Treue/Klarheit/Dichte/Lesbarkeit, vorher → nachher): hell 2/3/4/3 → 4/3/4/4, dunkel 2/3/4/3 → 4/4/4/4.
Offen: In Kehlen dunkelt die Umgebungsverdeckung die Füllung ins Marineblau ab. Die Füllung ist etwas satter als im
Zielbild.

**Neuaufbau-Zeit im Menükopf** der Zeitleiste: in Sekunden auf eine Nachkommastelle in den Ziffern der Sprache
(„Neuaufbau 0,4 s“, unter 100 ms „Neuaufbau < 0,1 s“), statt „Neuaufbau 40 ms“. Die Notiz im Menükopf steht jetzt im
gedämpften statt im leisen Textton; der leise Ton war im dunklen Menü schwer lesbar. Gutachter (Menükopf, hell und dunkel): 3/3/3/3 → 4/4/4/4.

**B13-Prüfung** (temporäre Spec auf Basis von `viewport-photos.spec.ts`, nicht eingecheckt; wallHolder, housing,
hingedBox; Stufe Automatisch = Qualität und Leistung; hell und dunkel):
- **4×-Bildschirmfoto, AO-Nähte: vorhanden, deutlich.** Gemessen als mittlerer Farbsprung über die Kachelgrenze gegen den
  Sprung daneben: hingedBox hell, Mitte waagrecht 53 gegen 5; housing dunkel bei 3/4 der Höhe 33 gegen 0,7. Schon im
  verkleinerten Bild sichtbar: Die Verdeckung bricht an der Kachelkante ab, weil N8AO je Kachel nur sieht, was in der
  Kachel liegt. Ohne AO (Profil „Leistung“) gibt es keine Naht. Eine Lösung wären überlappende Kacheln mit einem Rand von
  etwa dem AO-Radius mal Faktor. Bei 4× ist das rund ein Viertel der Kachel, also 2–4× so viele Kacheln. Das ist keine
  kleine Änderung und hier nicht umgesetzt.
- **Profil „Leistung“, dunkel:** Bild und 4× sind sauber. Es gibt weder Kontaktschatten noch Verdeckung (so gewollt),
  dadurch wirkt das Bild flacher.
- **Präsentation:** Ansicht ohne Werkzeuge, Würfel und Titelleiste; der Hinweis blendet aus. Das E2E-Fenster meldet
  danach `isFullScreen() === false`: Neben den Bildschirmen schaltet es nur „als ob“. Eine Meldung (Toast), die vor
  dem Start kam, bleibt im Präsentationsbild stehen. Raster und Ursprungsachsen bleiben sichtbar (B13). S tut während
  der Präsentation nichts.

## Nachtrag Studio-Look-Reste (08.12.2026)

Zweig `fix/ui-2027-studio-rests` (von `main` 6f205b56, danach `main` 341280cf eingemischt). Drei offene Punkte nach
#734: blassblaue Ausläufer der Auswahl an einer Nachbarwand, Bohrungswand von hinten, Lücke am Bohrungsrand des
Wandhalters. Fotos Quadro (`PARTBUDDY_E2E_GPU=high`), hell und dunkel, unter `docs/ui-2027/.lokal/studio-reste-fotos/`:
- `vorher2` gegen `final2` (Endstand ohne die Kostenbedingung) und `final3` (Endstand, mit `final2` bildgleich bis auf
  höchstens 50 Pixel je Foto).
- `diag-*`: Proben.
- `gutachten1` bis `gutachten3b`: blinde Sätze, Schlüssel daneben.
- `reste-photos.spec.ts` (Grundlage `outline-photos.spec.ts`, dazu Nahansichten über Umschalt+F und eine Bildzählung in
  Ruhe) und `diag-photos.spec.ts`. Beide sind nicht eingecheckt.

**Entscheidung (Manuel, 08.12.2026): „Nur ganz verdeckt“.** Ist eine gewählte Fläche größtenteils sichtbar, entfällt ihr
verdeckter Umriss, wie in Fusion 360 und Onshape. Eine ganz oder fast ganz verdeckte Fläche behält ihn, damit man sie
findet. Vorausgegangen waren zwei blinde Runden, die sich im Grundsatz widersprachen. Die erste sagte, Profi-CAD zeige
keine Röntgenumrisse. Die zweite fand den durchgehenden verdeckten Umriss klarer als die Strichel, die beim Ausblenden
zunächst übrig blieben.

**Ursachen**
- *Ausläufer an der Nachbarwand:* Die Maske des Rings zeichnet die Fläche in Grün ohne Tiefentest. Der Ring legt deshalb
  um jeden verdeckten Teil einen blassen Umriss (`hiddenColor`), auch direkt neben dem sichtbaren Teil:
  - beim hingedBox hinter der rechten Wand und hinter der linken Scharnierrolle,
  - beim Wandhalter als „Röhre“ der ganzen Bohrung hinter der Platte.

  Das ist die B5-Regel, kein Fehler der Maske.
- *Strichel an Silhouetten (beim Ausblenden sichtbar geworden):* Die Toleranz des Masken-Tiefentests war
  `2·fwidth(vViewZ)`. Dreht sich eine gewölbte Fläche weg, wächst die Neigung der Fläche selbst auf Millimeter. Dann
  galten Pixel der Bohrungsröhre hinter der Platte als „sichtbar“. Aus demselben Grund war die hingedBox-Wand von unten
  ein kräftiger blauer Strich, obwohl sie hinter dem Boden liegt. Das Gleiche gilt für die Vorderfläche des Wandhalters
  von unten und genau von der Seite: Sie ist dort von der Kamera abgewandt.
- *Lücke am Bohrungsrand:* Kein Renderfehler. Es ist der Durchblick durch die Durchgangsbohrung auf den Hintergrund:
  eine Sichel zwischen vorderem und hinterem Bohrungsrand, in der Iso-Ansicht etwa 1 px breit.
  - Die Kantenlinien, rot gefärbt und ohne Silhouette, laufen geschlossen um die Bohrung (`diag-rand/diag-4-rot`).
  - In der Nahansicht ist die Lücke eine weiße Sichel (`vorher/wallHolder-rand-nah`).
  - Die hellen Pixel haben den Ton des Hintergrunds (~235), nicht den der Fläche (~200). Ein größerer Polygonversatz der
    Körper ändert nichts.
- *Bohrungswand von hinten:* Hell ist ebenfalls der Durchblick auf den Hintergrund.
  - Der Ring wirkte oben dreifach: sichtbarer Ring, dazu der verdeckte Ring des Wandteils hinter der Senkungskante.
  - Die Füllung ist im Bohrungsinneren marineblau. Das macht die Umgebungsverdeckung in der Kehle (bekannt, siehe
    „Nachtrag Auswahlfüllung“).
  - Die schwarzen Pünktchen im Ring der Nahansicht bleiben auch ohne Silhouette und ohne Modellkanten (`diag-punkte`).
    Vermutlich ist es Körnung der Verdeckung; belegt ist das nicht.

**Lösung** ([selectionOutline.ts](../../apps/desktop/src/renderer/src/viewer/selectionOutline.ts))
- *Sichtbarer Anteil der Fläche:* Der Ring zeichnet den verdeckten Teil nur noch mit dem Gewicht
  `1 − smoothstep(0.1, 0.4, Anteil)`. Der Anteil ist Rot geteilt durch Grün im Mittelwert der Maske.
- *Woher der Mittelwert kommt:* Die Gesichter werden ein zweites Mal gezeichnet, in eine kleine Maske (256 × 256,
  Half-Float, mit Mipmaps). Der Ring liest deren letzte Stufe.
  - Das geschieht nur, wenn die große Maske neu entsteht. Beim Überfahren und in Ruhe kommt kein Aufruf hinzu.
  - Die Mipmaps der bildschirmgroßen Maske taugten dafür nicht. Auf der Quadro (ANGLE) ging die Bohrung auf dem Weg zur
    letzten Stufe verloren, wohl wegen der ungeraden Stufengrößen. Stufe 16 statt der letzten lieferte dort 0. In 8 Bit
    wird der Mittelwert einer kleinen Fläche 0.
- *Toleranz des Tiefentests:* Die Toleranz nimmt jetzt die kleinere der beiden Neigungen: die der Fläche und die der
  gezeichneten Tiefe. Die gezeichnete Tiefe wird über ±2 px gemessen, also über eine Kantenlinie auf der Fläche hinweg.
  Deren eigene Tiefe ist flach; mit `fwidth` der Szenentiefe bekam die Bohrungswand von hinten Bänder.
- *Kosten der Toleranz:* Die vier zusätzlichen Tiefenwerte liest der Test nur dort, wo sich die Fläche wegdreht, also bei
  einer Neigung über 0,1 % der Entfernung je Pixel. Ohne diese Bedingung kostete das Drehen des hingedBox mit seiner großen
  gewählten Wand auf der Quadro 6,1–6,2 statt 4,5–5,6 ms (`messung-a`). Mit ihr lagen alt und neu in einer Probe bei
  5,8–6,4 ms (`messung-probe`).
- *Folge, gewollt:* Die hingedBox-Wand von unten und die Vorderfläche des Wandhalters von unten und von der Seite sind
  jetzt blass verdeckt statt kräftig blau. Sie liegen wirklich hinter dem Teil.
- *Unit-Test:* [selectionOutline.test.ts](../../apps/desktop/test/selectionOutline.test.ts) zählt jetzt nur die Zeichnungen
  in die große Maske und prüft, dass danach die kleine folgt.

**Bewertung** (unabhängiger Subagent, blind A/B mit der Vorgabe oben; Treue/Klarheit/Dichte/Lesbarkeit, `main` →
neu; Szenen 04, 06, 07, 09 und 10 in einer Nachprüfung des Endstands, die übrigen aus der Runde davor):

| Szene | hell | dunkel |
|---|---|---|
| hingedBox Iso, Nachbarwand | 2/3/2/4 → 4/4/4/5 | 2/3/2/4 → 4/4/4/5 |
| hingedBox nah | 3/4/3/5 → 4/4/4/5 | 3/4/3/5 → 4/4/4/5 |
| hingedBox von unten (hinter dem Boden) | 3/5/4/3 → 5/4/4/4 | 3/5/4/3 → 5/4/4/4 |
| Bohrung vorn-schräg | 2/3/2/3 → 4/3/4/4 | 2/3/2/3 → 4/3/4/4 |
| Bohrung nah | 2/3/2/3 → 4/4/4/4 | 2/3/2/3 → 4/4/4/4 |
| Bohrung von hinten | 3/3/2/3 → 4/3/3/4 | 4/3/4/4 → 3/3/3/3 |
| Bohrung von hinten nah | 4/4/3/4 → 4/4/4/4 | 4/4/3/4 → 4/4/4/4 |
| Vorderfläche von unten | 3/4/4/4 → 5/4/4/4 | 3/4/3/4 → 4/4/3/4 |
| Vorderfläche von der Seite | 3/4/4/4 → 5/4/4/4 | 3/4/3/4 → 4/4/3/4 |
| Vorderfläche Iso, fluxclick, fluxclick von unten | gleich (5/5/5/5, 4/4/4/4, 4/4/4/4) | gleich |

Die betroffenen Szenen erreichen 4 bis auf:
- Klarheit 3 bei der kleinen Bohrung: Der Griff deckt sie zu.
- Bohrung von hinten: Ober- und Unterkante der kurzen Wand bilden ein Doppelband. Dunkel ist sie schlechter als
  vorher, weil der verdeckte Ring den Spalt zwischen beiden Kanten zuvor füllte.
- Dichte 3 dunkel bei Vorderfläche von unten und von der Seite, wie vorher.

**Messung** ([viewport-baseline.spec.ts](../../apps/desktop/e2e/viewport-baseline.spec.ts), `PARTBUDDY_BASELINE_SELECT=1`, wallHolder und
hingedBox, Stufe Automatisch; *alt* = `main` 341280cf im zweiten Worktree, im Wechsel alt/neu/neu/alt/alt/neu, je 3
Läufe; Rohdaten `.lokal/studio-reste-fotos/messung/`):

| GPU | Modell | fps alt → neu | p95 ms | GPU-ms Drehen | Ruhebild ms | Hover ms |
|---|---|---|---|---|---|---|
| Quadro | wallHolder | 65,4–65,8 → 64,3–65,8 | 15,6 → 15,6 | 6 → 6,1–6,2 | 6,9–8,6 → 6,3–7,5 | 4,6–9,4 → 5,4–9,1 |
| Quadro | hingedBox | 65,6–65,8 → 65,6–66 | 15,6 → 15,6 | 5,7–6,4 → 5,8–6,4 | 7,6–8,2 → 7–7,8 | 3,6–5,7 → 4,9–6,1 |
| UHD 770 | wallHolder | 65,4–65,8 → 65,6–65,8 | 15,6 → 15,5–15,6 | 7,4–7,9 → 7–7,7 | 13,6–17,1 → 13,1–14,7 | 12,3–17,5 → 10,8–18 |
| UHD 770 | hingedBox | 64,3–65,6 → 65,1–65,8 | 15,6 → 15,6 | 8,1–8,4 → 8,1–8,5 | 27–27,6 → 15,6–22,1 | 14,7–23 → 12,8–21,8 |

- **Drehen:** fps, p95 und GPU-ms liegen im Band von alt. Auf der UHD dreht „Ausgewogen“ ohne Composer, dort läuft die
  Änderung gar nicht. Ein neu-Lauf wallHolder Quadro hatte 64,3 fps bei gleichem p95. In `messung-a` hatte alt dort
  64,9 fps.
- **Ruhe und Überfahren:** im Band von alt. Auf der UHD springen die Ruhebilder zwischen ~14 und ~27 ms, wie in den
  früheren Nachträgen; hingedBox neu lag dabei niedriger als alt. Beim Überfahren bleibt die Maske stehen (#737); die
  kleine Maske entsteht nur mit ihr neu.

Bilder in Ruhe mit gewählter Fläche (hingedBox, 3 s nach 1,5 s Wartezeit, `ruhe-*`, `final3`): Quadro 10 → 5–10, UHD 770 5 → 5. Die
kleine Maske löst keine Bilder aus. Die verbleibenden Bilder kommen schon auf `main` vor.

**Offen**
- ~~Bohrung von hinten: das Doppelband der kurzen Wand (dunkel 3/3/3/3).~~ Siehe „Nachtrag Bohrung von hinten“.
- ~~Marineblaue Füllung und schwarze Krümel in Bohrungen (Verdeckung auf der Auswahl).~~ Ebenda.
- ~~Der Zieh-Griff verdeckt kleine Bohrungen.~~ Siehe „Nachtrag Zieh-Griff an kleinen Flächen“.
- ~~Verdeckte Umrisse im Dunkelthema zu hell. Die Bohrungsellipsen einer verdeckten Fläche wirken wie Löcher in der
  sichtbaren Seite. Beides kann über `hiddenSelectionFade` laufen oder darüber, dass innere Ränder verdeckter Flächen
  entfallen.~~ Siehe „Nachtrag Dunkel: Würfel und verdeckter Umriss“.
- Bilder ohne Composer zeigen den verdeckten Umriss weiter als Fat-Line, unabhängig vom Anteil: das Profil „Leistung“
  und das Drehen in „Ausgewogen“.

## Nachtrag Bohrung von hinten (08.12.2026)

Zweig `fix/ui-2027-bore-back` (von `main` 31029875, danach `main` 733101f7 eingemischt). Offen nach #757 waren: das Doppelband der Bohrungswand von hinten,
die marineblaue Füllung mit schwarzen Krümeln in Bohrungen und die zu hellen verdeckten Umrisse im Dunkelthema. Die
Entscheidung „Nur ganz verdeckt“ bleibt unverändert. Fotos Quadro (`PARTBUDDY_E2E_GPU=high`), hell und dunkel, unter
`docs/ui-2027/.lokal/bohrung-fotos/`:
- `diag-ao`: Fotos mit und ohne Umgebungsverdeckung (`-ohneAO`).
- `neu1` bis `neu7`: Zwischenstände; `neu7` ist der Endstand (`neu5`: Stand mit linearem Abzug, `neu6`: Boden 0,5).
  Verglichen wird mit `studio-reste-fotos/final3` (= `main`).
- `gutachten1` bis `gutachten3`: blinde Sätze, Schlüssel daneben.
- `bohrung-photos.spec.ts` liegt nur im Worktree und ist nicht eingecheckt. Grundlage ist `reste-photos.spec.ts`, dazu
  kommt ein Schalter für Fotos ohne Verdeckung.

**Ursachen**
- *Marineblaue Füllung und Krümel: belegt, es ist die Umgebungsverdeckung.* Mit abgeschalteter Verdeckung (`diag-ao`) ist
  die Bohrungswand nah hellblau statt marineblau, und die schwarzen Krümel in der Bohrung vorn-schräg sind weg. N8AO
  dunkelt die Szene mit `pow(ao, 4.5)` ab. In der engen Bohrung liegt der Wert nahe 0, und die Potenz macht aus dem
  Rauschen der Verdeckung schwarze Punkte.
- *Doppelband von hinten: zwei Ursachen.*
  - Die marineblaue Füllung lag zwischen den beiden Ringen. Ohne Verdeckung wird die Lücke heller, ist aber noch zu sehen.
  - Der Rest kommt von den Pixeln zwischen den Ringen. Oben ist die kurze Wand etwa 6 px breit, der Ring reicht je
    Seite 1,9 px hinein. Die Pixel dazwischen sind nur teilweise Ring. Gemischt wird linear vor der ACES-Tonkurve, und
    diese Mischung kommt dunkler und satter heraus als Ring und Füllung (Spalte x 607, dunkel: Ring (20,94,191),
    Lücke (10,80,182)). Vor #757 füllte der verdeckte Ring die Lücke mit einem helleren Ton.

**Lösung** ([selectionOutline.ts](../../apps/desktop/src/renderer/src/viewer/selectionOutline.ts),
[PostEffects.tsx](../../apps/desktop/src/renderer/src/viewer/PostEffects.tsx))
- *Verdeckung auf der Auswahl begrenzt:* N8AOs Abschlussshader liest die Maske des Rings. Wo sie eine gewählte Fläche
  sichtbar zeigt (Rot), geht die Verdeckung nicht tiefer als 0,4 (`OCCLUSION_FLOOR`), als weiches Maximum über 0,2.
  Werte über 0,5 bleiben unverändert. Damit bleibt die flache Verdeckung großer Wände wie auf `main`. Nur die tiefe in
  Bohrungen, die Marineblau und Krümel macht, wird angehoben.
  - Erst wurden linear 75 % der Verdeckung abgezogen (`neu5`). Das nahm der hingedBox-Wand und dem fluxclick-Zylinder die
    Tiefe, und beide fielen hinter `main` zurück (Runde 2). Ein Boden von 0,5 (`neu6`) hob die Ecke der hingedBox-Wand
    noch sichtbar an. Bei 0,4 weichen hingedBox Iso und nah höchstens 43 Pixel um mehr als 32 Tonstufen von `main` ab,
    fluxclick gar nicht.
  - Der Eingriff ist eine Textersetzung an zwei Stellen von N8AO 2.1.0 (`liftOcclusion`). Fehlt eine davon, bleibt die
    Verdeckung voll, und es kommt eine Warnung.
  - N8AO baut den Shader neu, wenn sich die halbe Auflösung oder die Kameraart ändert. Seine Materialien teilen dabei
    ein Uniform-Objekt. Ob ein Material schon angepasst ist, entscheidet deshalb der Shadertext.
  - Ein Unit-Test prüft beides und dazu, dass die Ankerstellen im installierten N8AO stehen.
- *Maske vor der Verdeckung:* Die Maske zeichnet jetzt ein eigener Pass vor N8AO (`maskPass`), nicht mehr `update` des
  Effekts danach. Sonst hätte die Verdeckung im Bild eines Auswahlwechsels die Maske des vorigen gelesen. Dieses Bild
  wird oft nicht wiederholt, weil die Verdeckung dann gespeichert ist. Der Schlüssel, der das Neuzeichnen spart (#737),
  bleibt.
- *Naht zwischen zwei Ringen:* Wo der Ring nur teilweise deckt, liest der Shader 8 weitere Punkte im Abstand Ringbreite +
  1,5 px. Liegen auf zwei gegenüberliegenden Seiten beide außerhalb der Fläche, ist der Pixel ganz Ring. Das sind nur
  die weichen Innenkanten der Ringe, eine Linie von etwa 1 px; im Inneren großer Flächen kommt kein Lesezugriff hinzu.
  Ein erster Versuch mit dem Abstand der Ringbreite selbst traf die Lücke nicht.
- *Verdeckte Umrisse im Dunkelthema:* nicht geändert. Das ging nicht billig mit: Jede Änderung an `hiddenSelectionFade`
  hätte eine eigene Gutachterrunde gebraucht, und die Werte haben schon zwischen hell und dunkel gependelt (B3, B5).

**Bewertung** (unabhängiger Subagent, blind A/B, Vorgabe „Nur ganz verdeckt“; Treue/Klarheit/Dichte/Lesbarkeit,
`main` → neu, hell und dunkel jeweils gleich bewertet).

Runde 3, Endstand `neu7` (Boden 0,4), nur die sieben Szenen, die sich ändern:

| Szene | Runde 3 |
|---|---|
| hingedBox Iso | gleich 4/5/4/4 |
| hingedBox nah | 4/5/3/4 → 4/5/4/4 (neu knapp vorn) |
| Bohrung vorn-schräg | 2/3/2/3 → 3/3/3/3 |
| Bohrung nah | 2/3/2/3 → 3/4/3/4 |
| Bohrung von hinten | 2/3/2/3 → 3/3/3/3 („bei A ist der Ring durchgehend“) |
| Bohrung von hinten nah | 2/4/2/3 → 3/4/3/4 |
| fluxclick Ø 2 mm | gleich 4/4/4/4 |

- Keine Szene ist schlechter als `main`. Die Bohrungen sind in allen vier besser.
- Gegenüber `neu5` ist die Bohrung nah im oberen Drittel wieder etwas dunkler („noch marineblau und schwer“). Die
  Krümel bleiben weg, bis auf einzelne Punkte in „von hinten nah“. Die Bohrungsnoten liegen in Runde 3 insgesamt einen
  Punkt tiefer als in Runde 2, auch für `main`. Das ist ein strengerer Maßstab dieser Runde, kein Rückschritt.
- Behalten wird `neu7`: Es hält „keine Szene schlechter“. `neu5` hat die helleren Bohrungen, verliert aber hingedBox
  und fluxclick.

Runden 1 und 2 (alle Szenen; Runde 2 = linearer Abzug `neu5`):

| Szene | Runde 2 | Runde 1 (`neu2`, ohne Naht-Füllung) |
|---|---|---|
| hingedBox Iso | 4/5/4/5 → 4/4/4/4 | 4/5/4/4 → 4/4/4/4 |
| hingedBox nah | 4/5/4/5 → 4/4/4/4 | 3/4/3/4 → 4/4/5/4 |
| hingedBox von unten | gleich 3/2/4/2 | gleich 3/4/4/3 |
| Bohrung vorn-schräg | 2/3/2/3 → 3/4/3/3 | 2/3/2/3 → 3/4/3/3 |
| Bohrung nah | 2/4/2/3 → 4/4/3/4 | 2/3/2/3 → 4/4/3/4 |
| Bohrung von hinten | 3/4/2/3 → 4/4/4/3 | gleich 3/3/2/3 |
| Bohrung von hinten nah | 2/3/1/3 → 4/4/3/4 | 2/3/2/3 → 4/4/3/4 |
| Vorderfläche Iso | gleich 5/5/5/5 | gleich 5/5/5/5 |
| Vorderfläche von unten | gleich 4/3/4/4 (dunkel 3/3/3/4) | gleich 4/4/4/4 (dunkel 4/4/3/4) |
| Vorderfläche von der Seite | gleich 3/3/3/2 | gleich 3/4/3/3 |
| fluxclick Ø 2 mm | 4/4/4/4 → 4/3/4/4 | 4/4/4/4 → 4/4/5/3 (keiner bevorzugt) |
| fluxclick von unten | gleich 3/3/4/3 | gleich 4/4/4/4 |

- In Runde 2 waren die Bohrungsszenen klar besser: hellblau statt marineblau, die Krümel bis auf einzelne weg, und von
  hinten war der Ring oben geschlossen („Doppellinie mit dunkler Lücke“ → „Ring geschlossen“).
- Das Ziel ≥ 4 in allen vier Werten erreichte schon `neu5` nicht ganz (Runde 2):
  - Bohrung vorn-schräg 3/4/3/3: Der Zieh-Griff deckt die Bohrung fast zu, und am rechten Rand liegt eine ausgefranste
    Doppelkontur.
  - Bohrung nah, Dichte 3: Der Ring ist außen treppig, unten rechts doppelt.
  - Bohrung von hinten, Lesbarkeit 3: Der Griff deckt die halbe Bohrung, links unten sitzt eine dunkle Sichel.
- **Etwas schlechter in Runde 2:** Mit dem linearen Abzug verloren die große hingedBox-Wand und der fluxclick-Zylinder
  Schattierung. Der Gutachter bevorzugte dort `main` („satter, räumlicher“), die Klarheit des fluxclick-Zylinders fiel
  auf 3. Das hat Runde 3 mit dem Boden behoben.
- Die gleich bewerteten Szenen sind bildgleich (höchstens 20 Pixel weichen um mehr als 16 Tonstufen ab). Ihre Noten schwanken zwischen
  den Runden um einen Punkt; das ist die Streuung des Gutachters.

**Messung** ([viewport-baseline.spec.ts](../../apps/desktop/e2e/viewport-baseline.spec.ts), `PARTBUDDY_BASELINE_SELECT=1`,
wallHolder und hingedBox, Stufe Automatisch; *alt* = `main` 31029875 im zweiten Worktree, im Wechsel
alt/neu/neu/alt/alt/neu, je 3 Läufe; Rohdaten `.lokal/bohrung-fotos/messung2`, Nachmessung hingedBox Quadro `messung3`):

| GPU | Modell | fps alt → neu | p95 ms | GPU-ms Drehen | Ruhebild ms | Hover ms |
|---|---|---|---|---|---|---|
| Quadro | wallHolder | 65,8–66 → 65,6–66 | 15,6 → 15,5–15,6 | 3,8–9,1 → 4,1–5,7 | 4,7–7,3 → 6,1–6,8 | 3,3–9,9 → 4,1–9,8 |
| Quadro | hingedBox | 63,7–65,8 → 65,2–65,8 | 15,6–17,1 → 15,6–16,3 | 4,1–5,1 → 5,2–5,8 | 5,3–6,5 → 5,7–7,8 | 3,4–5,4 → 2,4–5,9 |
| Quadro | hingedBox (`messung3`) | 66 → 65,8–66 | 15,6 → 15,6 | 5,9–6,1 → 5,4–5,8 | 7,7–9,3 → 7,1–8,5 | 4–6,4 → 5,5–6 |
| UHD 770 | wallHolder | 65–65,6 → 65,4 | 15,6 → 15,6 | 7,7–8 → 7,6–8,4 | 15,6–22,5 → 14,2–22,7 | 17–22 → 19,8–22,9 |
| UHD 770 | hingedBox | 65,2–65,6 → 65,2–65,6 | 15,6 → 15,6 | 8,3–8,6 → 8,3–8,8 | 27–30 → 21,3–27,4 | 13,6–23,8 → 12,3–23,3 |

- Drehen, Ruhe und Überfahren liegen im Band von alt. In `messung2` lag die GPU-Zeit beim Drehen des hingedBox auf der
  Quadro neu höher (5,2–5,8 gegen 4,1–5,1 ms). In der Nachmessung war es umgekehrt (5,4–5,8 gegen 5,9–6,1 ms). Das ist
  Streuung: Beim Drehen ist die Verdeckung aus, und die 8 zusätzlichen Punkte liest nur die Innenkante des Rings.
- Bilder in Ruhe mit gewählter Fläche (hingedBox, 3 s nach 1,5 s Wartezeit, Quadro): `main` 5, Endstand 5.
- Stichprobe nach dem Boden (`messung4`, Quadro hingedBox, je 2 Läufe im Wechsel gegen `main` 733101f7): fps
  64,7–65,6 → 65,6–66, p95 15,6 → 15,6, GPU-ms Drehen 5,3–5,6 → 4,7–5, Ruhebild 5,3–7,4 → 5,7–8,4, Hover 3,9–5 →
  5,1–5,2 ms. Die Kurve kostet nichts messbar; sie läuft nur in Ruhe im Abschlussshader.

**Offen**
- Bohrungsszenen auf 4: ~~Zieh-Griff über kleinen Bohrungen~~ (Nachtrag Zieh-Griff), treppiger Außenring und Doppelkontur an schrägen
  Bohrungsrändern. Oben in der Bohrung nah ist die Füllung noch dunkel; ein höherer Boden hellt sie auf, hebt aber die
  Ecken großer Wände mit an (`neu6`).
- ~~Verdeckte Umrisse im Dunkelthema zu hell (unverändert, siehe oben).~~ Siehe „Nachtrag Dunkel: Würfel und verdeckter Umriss“.
- `bohrung-fotos/messung` ist unbrauchbar: Ein abgebrochener Lauf lief im Hintergrund weiter, parallel zu Fotos und
  Neubauten. Gültig ist `messung2`.

## Nachtrag Zieh-Griff an kleinen Flächen (08.12.2026)

Zweig `fix/ui-2027-drag-grip` (von `main` 4ff150ad). Wählt man eine kleine Bohrungswand, sitzt der Zieh-Griff des Maßfelds
(`DimensionArrow`, 24 px) auf dem angeklickten Punkt der Wand und deckt die Bohrung halb oder ganz zu.

**Lösung** ([dimensionOf.ts](../../apps/desktop/src/renderer/src/viewer/dimensionOf.ts) `gripShift`,
[DimensionArrow.tsx](../../apps/desktop/src/renderer/src/viewer/DimensionArrow.tsx))
- Der Griff eines Radius oder Durchmessers kennt die Punkte der eigenen Kanten seiner Fläche (`outline`, aus `faceOutline`).
- Passt dieser Umriss auf dem Bildschirm in drei Griffbreiten (72 px), rückt der Griff entlang seines Pfeils, bis sein Rand
  4 px hinter dem Umriss liegt. Bei einer Bohrung zeigt der Pfeil von der Achse weg, der Griff sitzt also auf der Wand
  neben dem Loch, nie in ihm; bei einem Zapfen in der Luft daneben. So machen es Fusion und Onshape.
- Größere Flächen (Bohrung nah, fluxclick Ø 2 mm, die lange Rundung) behalten den Griff am Klickpunkt. Kanten- und
  Abstandsgriffe sowie die Logo-Pfeile haben keinen Umriss und bleiben unverändert.
- Verschoben wird nur das HTML-Element per `translate`, im selben `useFrame` wie die Drehung des Pfeils. Fuß, Richtung
  und Ziehrechnung (`draggedValue`) bleiben gleich; es kommt kein Bild hinzu (Ruhe hingedBox: `main` 10, neu 0 Bilder in 3 s).

**Bewertung** (unabhängiger Subagent, blind A/B, eine Runde; Treue/Klarheit/Dichte/Lesbarkeit, `main` → neu, hell und
dunkel gleich; Fotos Quadro `docs/ui-2027/.lokal/griff-fotos/` `vorher`, `neu1`, `gutachten1` mit Schlüssel):

| Szene | Wert |
|---|---|
| Bohrung vorn-schräg | 3/2/3/3 → 4/4/4/4 |
| Bohrung von hinten | 3/2/3/3 → 4/4/4/4 |
| Bohrung nah, von hinten nah | gleich 4/4/5/4, 4/5/5/4 |
| hingedBox Wand, fluxclick Ø 2 mm | gleich (bildgleich) |

**Offen**
- ~~Der Pfeil im Griff zeigt an der langen Rundung (fluxclick) waagrecht statt quer zu ihr; der Griff hat hell keinen
  dunklen Rand und verschmilzt auf großen blauen Flächen.~~ Siehe „Nachtrag Zieh-Griff-Reste“.
- Kleine ebene Flächen beim Abstandsmaß bekommen keinen Umriss (nur Radius und Durchmesser).

## Nachtrag Zieh-Griff-Reste (08.12.2026)

Zweig `fix/ui-2027-drag-grip-rests` (von `main` 517d24eb). Code wie oben, dazu
[ViewportMenu.tsx](../../apps/desktop/src/renderer/src/viewer/ViewportMenu.tsx) `selectionBarRect`.

- **Pfeil quer zur Rundung** (`acrossView`): Der Griff eines Zylinders zieht entlang der radialen Richtung, die senkrecht
  auf Achse und Blickrichtung steht, also auf dem Bildschirm quer über den Zylinder, auf der Seite, zu der die Radiale
  durch den Klickpunkt neigt (sonst nach oben). Die Radiale durch den Klickpunkt allein zeigte an der langen Rundung fast
  auf das Auge, auf dem Bildschirm blieb von ihr nur die Perspektive übrig (waagrecht, längs der Rundung); an einer
  schrägen Bohrung am Bildrand lief sie längs der Bohrung. Wird der Zylinder in 30° um seine Achse angesehen, liegt jede
  Radiale auf dem Bildschirm, dann bleibt die des Klickpunkts. Icon und Ziehen nutzen dieselbe Richtung; `draggedValue`
  rechnet unverändert (jede Radiale ändert den Radius gleich), `handleOf` liefert dazu die Achse (`axis`).
- **Rand im Hellen:** weißer Rand 2 px und Außenring 1,5 px in Kantenfarbe (`ring-offset-2 ring-offset-on-accent
  ring-[1.5px] ring-(--cs-viewer-edge)`), wie der Fuß der Schnittebenen-Griffe (B10). Abstand zu Umriss und Leiste
  deshalb 8 statt 4 px (4 px frei hinter dem Ring; Gutachter Runde 2: der Ring berührte den Lochrand).
- **Griff bleibt im Bild und frei** (`gripShift`, Parameter `room`): Läge der verschobene Griff außerhalb der Ansicht oder
  unter der Leiste an der Auswahl, geht er auf der anderen Seite am Umriss vorbei; passt auch das nicht, rückt er senkrecht
  von der Leiste weg und zuletzt in die Ansicht. Das gilt auch für Griffe großer Flächen, die sonst am Klickpunkt bleiben
  (fluxclick-Rundung von hinten steckte halb unter der Leiste). Die Leiste wird dafür vor dem Griff gesetzt
  (`useFrame`-Priorität −1).
- **Bohrungen immer daneben:** Auch eine Bohrung, die groß im Bild ist, bekommt den Griff auf der Wand neben dem Loch
  (`hole`: die Radiale zeigt vom Auge weg, man sieht die Innenwand). Vorher sprang er beim Heranzoomen ab 72 px auf die
  ferne Wand mitten im Loch (Gutachter: „blau auf blau“).
- **E2E** [app.spec.ts](../../apps/desktop/e2e/app.spec.ts) „the drag arrow of a small hole sits beside it and still
  changes the diameter when pulled“: Bohrung des Kabelhalters wählen (Fake-SolidCraft), verschobenen Griff entlang seines
  Pfeils ziehen, das Feld zeigt einen größeren, ganzzahligen Durchmesser.

**Bewertung** (unabhängiger Subagent, blind A/B, zwei Runden; Treue/Klarheit/Dichte/Lesbarkeit, Runde 2 `main` → neu;
Fotos Quadro `docs/ui-2027/.lokal/griff2-fotos/` `vorher`, `neu3`/`neu4` (Runden), `neu5` (Endstand), `gutachten1`/`2`
mit Schlüssel, Spec `griff2-photos.spec.ts`; Szenen hell und dunkel gleich, wo nicht anders angegeben):

| Szene | Wert |
|---|---|
| Bohrung vorn-schräg | 4/4/5/4 → 4/5/3/5 (Ring am Lochrand; danach Abstand 8 px, nicht neu bewertet) |
| Bohrung am linken Bildrand | kein Griff (aus dem Bild) → 4/5/4/5 |
| Bohrung nah | 2/2/3/3 → 5/5/5/5 |
| Bohrung von hinten, von hinten nah | 4/4/4/4, 3/2/3/4 → 4/5/4/5, 5/5/5/5 |
| fluxclick lange Rundung | 2/4/4/4 → 4/5/4/5 |
| fluxclick Rundung von hinten | 4/4/2/4 → 4/5/5/5 |
| fluxclick große Eckrundung (gewählt, blau) | 4/3/4/4 → 4/5/4/5 |
| hingedBox Scharnier, nah (gewählt, blau) | 1/3/4/4 → 5/5/4/5 |

Ruhe (hingedBox, Scharnier gewählt, 3 s nach dem Einschwingen): `main` 5–10, neu 0–10 Bilder je Lauf; mit
ausgeblendetem Griff und ohne Auswahl 0. Das Zeichnen in Ruhe kommt also nicht neu hinzu, schwankt aber schon auf `main`.

**Offen**
- Ruhebilder mit gewähltem Zylinder (siehe oben): Ursache nicht gefunden, auch auf `main`.
- Weicht der Griff auf die andere Seite aus (Bildrand, Leiste), zieht man ihn zum Vergrößern in Richtung Loch: die
  Ziehrichtung bleibt die des Pfeils, der Doppelpfeil sagt nicht, welche Seite „größer“ ist.
- Beim Drehen um 30° neben der Achse springt die Pfeilrichtung von der Klick-Radialen auf die quer liegende.
- Die lange Rundung bekommt ihren Griff am Klickpunkt, nicht in der Mitte des Streifens (Gutachter).

## Messung nach B4

Gemessen 05.12.2026 (21:12–23:49) am Zweig `feat/ui-2027-b4-hover-picking` mit [viewport-baseline.spec.ts](../../apps/desktop/e2e/viewport-baseline.spec.ts), vorher = `main` ae974c98 (Studio-Look) mit derselben Spec, abwechselnd vorher/nachher je Karte, Stufe „Automatisch“. Endstand = 2 Läufe je Zustand und Karte (`endstand/`), dazu 3 Läufe UHD 770 nur Dateimodelle mit der Zwischenstufe „Textur“ (`uhd-gross/`) und 2 Läufe mit der Textur-Stufe (`final/`). Der Bildtakt sprang an diesem Abend zwischen ~66 und ~50 Hz (rAF 15,1 bzw. 20 ms), auch innerhalb einer Runde; Spannen mit 48–52 fps sind solche Läufe, in beiden Zuständen gleich häufig. Rohdaten: `docs/ui-2027/.lokal/b4-messung/`, Fotos: `docs/ui-2027/.lokal/b4-fotos/`.

**Neu in der Spec:** Beim Überfahren (24 Mausbewegungen) wird jeder `requestAnimationFrame`-Rückruf gestoppt: *Pick ms/Bew.* = Summe der Rückrufe, die nichts zeichnen (Picking, Farb-Überblendung), geteilt durch 24; *Pick max* = der langsamste davon; *Arbeit ms/Bew.* = alle Rückrufe samt Zeichnen und GPU-Sync, geteilt durch 24. Nicht erfasst: React-Arbeit außerhalb von rAF (vorher der erste Farbpuffer-Neubau je Hover-Wechsel im Effekt). Die Foto-Spec hat ein Hover-Foto (Mitte der Ansicht überfahren).

**Was sich geändert hat**
- **Picking:** Ecken/Kanten kommen aus einem BVH je Körper (`PointsBVH`/`LineSegmentsBVH`, beim ersten Hover gebaut), abgefragt mit einem Frustum um den Zeiger (Pick-Radius + 1 px, Ebenen um die Verdeckungs-Toleranz geweitet). Der Test je Kandidat ist der alte; Vergleichstest an 1200 Zufallspositionen in 6 Ansichten auf Gewinde (1920 Segmente) + Rändel (2400 Segmente): identische Kandidatenlisten (Index, Abstand, Punkt), >150 Positionen mit Treffern.
- **Tönung:** Hover/Auswahl nicht mehr im Farbpuffer, sondern im Vertex-Shader aus einem Byte-Attribut je Ecke (Zustand zu Beginn/Ende der Überblendung) und einem Überblend-Uniform; ein Hover-Wechsel schreibt nur die Ecken der beiden betroffenen Flächen und lädt diesen Bereich einmal hoch (vorher: Farbpuffer aller Körper neu, je Bild der 120-ms-Überblendung hochgeladen). Nur Körper mit geänderter Hover-/Auswahlfläche rendern neu in React. Zwischenstufe mit Float-Textur je Fläche (`texelFetch` im Vertex-Shader) verworfen: auf der UHD 770 beim Drehen der Knoten GPU-ms tendenziell +1 ms (gross500k 8,5–9,8 → 9,9–11,2, Attribut 9,6–10,6; 3 Läufe bei 50 Hz) und in einem Lauf bei 66 Hz 60 statt 66 fps; mit dem Attribut fps/p95 im Band (Endstand-Tabelle).

**Quadro RTX 4000, Automatisch = Qualität** (Endstand, je 2 Läufe)

| Modell | fps | p95 ms | GPU-ms Drehen | Hover ms | Pick ms/Bew. | Pick max ms | Arbeit ms/Bew. |
|---|---|---|---|---|---|---|---|
| wallHolder | 51,7–65,8 → 49,3–65,8 | 15,6–21,1 → 15,5–21,3 | 5,5–6,4 → 5,6–5,9 | 4,3–9,3 → 1,7–9,1 | 0,5–0,7 → 0,1–0,2 | 0,9–1,2 → 0,3–0,8 | 6,2–18,9 → 3,2–9,1 |
| sign | 51,4–65,8 → 49,2–65,6 | 15,6–21,1 → 15,6–21,2 | 6–6,2 → 6–6,7 | 2,9–5,9 → 5–5,9 | 1,1–1,5 → 0,5–0,6 | 3–4,1 → 2,9–3,8 | 17,4–25,4 → 23,7–24,9 |
| housing | 49,9–66 → 51–66 | 15,6–21,4 → 15,6–21,3 | 4,8–9,5 → 4,9–8,3 | 6,2–8,7 → 3,3–3,8 | 4,2–5 → 0,4–0,7 | 5,1–9,8 → 1,6–2,3 | 16–18,5 → 7,5 |
| hingedBox | 50,6–66 → 50,6–65,8 | 15,5–21,2 → 15,6–21,3 | 5,5–9,5 → 4,6–9,5 | 5,7–6,2 → 5,7–8,4 | 4,5–4,6 → 0,5–0,6 | 7,7–8,3 → 1,1–1,3 | 24–34,8 → 27,3–30,3 |
| fluxclick | 48,8–65,8 → 49,8–66 | 15,5–21,5 → 15,6–21,4 | 4,2–9 → 6,6–9,1 | 5,4–9,9 → 5,6–6,9 | 4,8–6,5 → 0,5–0,6 | 7–7,7 → 1,3–2 | 28–32,1 → 15,9–17,7 |
| gross100k | 49,4–66 → 48,9–66 | 15,6–21,4 → 15,6–21,5 | 4–6,4 → 6,4–7,2 | 10,4–10,9 → 5,6–9,8 | 0,4–0,5 → 0,1–0,2 | 0,5–0,7 → 0,3–0,6 | 15,7–19,5 → 12,5–15,8 |
| gross500k | 49,9–66 → 50,8–66 | 15,6–21,3 → 15,6–21,2 | 5,4–8,4 → 5,1–7,5 | 7,2–7,5 → 0–5,8 | 1,9–2,4 → 0,1–0,2 | 1,5–2,6 → 0,2–0,5 | 21–22 → 0,1–10,6 |

**UHD 770, Automatisch = Ausgewogen** (Endstand, je 2 Läufe, beide bei ~66 Hz)

| Modell | fps | p95 ms | GPU-ms Drehen | Hover ms | Pick ms/Bew. | Pick max ms | Arbeit ms/Bew. |
|---|---|---|---|---|---|---|---|
| wallHolder | 62,6–64,7 → 64,9–65,4 | 15,6–15,7 → 15,6 | 7,3–11,6 → 7,2–7,3 | 11,6–33,9 → 13,2–21,1 | 0,9–1 → 0,2–0,3 | 1,6–2 → 0,5–0,8 | 40,6–61,4 → 40,3–42,3 |
| sign | 63,1–65,3 → 64,7–65,6 | 15,6 → 15,6 | 7,2–11,2 → 7 | 12,2–37,5 → 12,3–15,9 | 0,5–1,7 → 0,6–0,7 | 1–2,6 → 2,9–4,1 | 52,7–69,7 → 44,2–59,3 |
| housing | 60,8–64,7 → 62,2–62,9 | 15,6–30 → 15,8–30 | 7,7–7,8 → 8–10,2 | 19,6–23,6 → 21,6–22,8 | 4,4–5,2 → 0,4–0,5 | 9,8–10,6 → 1,1–1,7 | 30,8–34,2 → 27,5–34,4 |
| hingedBox | 61,3–65,4 → 62,9–65,6 | 15,6 → 15,6 | 8,3–8,8 → 8,3–8,7 | 12–24,6 → 12,5–24,5 | 3–5,8 → 0,4–0,7 | 4,5–12,8 → 0,8–1,4 | 59–63 → 56,6–64,4 |
| fluxclick | 65,3–65,6 → 65,6 | 15,5 → 15,5–15,6 | 7,8–8,4 → 8–8,3 | 22,4–22,6 → 11,7–22,2 | 3,2–6,8 → 0,5–0,6 | 2,7–10,9 → 1,3–1,5 | 66,2–81,2 → 41,8–46,6 |
| gross100k | 66 → 63,1–65,4 | 15,6 → 15,6 | 7,8–8,1 → 7,2–8 | 10,9–11,8 → 10,6–15,4 | 0,5–1 → 0,2 | 0,5–0,8 → 0,4–0,5 | 40,6–44 → 37,2–41,2 |
| gross500k | 60,5–63,7 → 61,2–65,6 | 15,6–30,2 → 15,6–30,2 | 8,4–10,3 → 9,6–10,7 | 13,9–14 → 13,5–21,4 | 2,6–4 → 0,3 | 3,2–3,3 → 0,6–0,7 | 50,3–56,6 → 46,3–46,6 |

Spalten fps, p95, GPU-ms wie „Messung nach B2“ (Drehen); *Hover ms* = Median der GPU-synchronisierten Bilder beim Überfahren. gross500k nachher Hover 0 / Arbeit 0,1: in einem Lauf blieb der Zeiger auf der einen Fläche des Knotens, es wurde nichts gezeichnet (richtig so; vorher wurde trotzdem gezeichnet).

**Einordnung**
- **Picking je Mausbewegung** (das Ziel von B4): 4–7 ms → 0,4–0,7 ms bei den Modellen mit vielen Kanten (housing, hingedBox, fluxclick), auf beiden Karten; der langsamste Rückruf 5–13 ms → 1–2,3 ms. Bei sign bleibt *Pick max* ~3–4 ms: das ist der einmalige BVH-Aufbau beim ersten Hover (sign hat wenige, aber lange Schrift-Kanten), danach 0,5–0,7 ms.
- **Arbeit je Mausbewegung** (Picking + Zeichnen): Quadro fluxclick 28–32 → 16–18 ms, housing 16–18,5 → 7,5 ms; auf der UHD 770 bestimmt das Zeichnen (Composer, ~12–22 ms je Bild) die Summe, dort fluxclick 66–81 → 42–47 ms, sonst im Band.
- **Drehen:** fps und p95 in allen Zeilen im Band von vorher (Quadro: beide Zustände mit Läufen bei 50 und 66 Hz; UHD: gross500k 60,5–63,7 → 61,2–65,6, gross100k 66 → 63,1–65,4 bei gleichem p95 15,6). GPU-ms Drehen im Rauschen (±1–3 ms je Lauf vorher wie nachher). Kein Rückschritt erkennbar.
- **Aussehen pixelgleich:** [viewport-photos.spec.ts](../../apps/desktop/e2e/viewport-photos.spec.ts) vorher/nachher (Quadro; wallHolder, sign, housing, hingedBox, fluxclick; hell und dunkel; Ruhe, Hover, Auswahl, Auswahl von hinten): 40 Fotopaare, in allen Hover-/Auswahl-Fotos höchstens 1 von 255 Unterschied je Kanal. Einzige Abweichung: im fluxclick-Ruhefoto ein Tooltip der Werkzeugleiste (Zeigerposition), nicht die Ansicht. Daher kein Gutachter.
- **Funktion:** E2E `app.spec.ts` mit `-g` (Ansicht zeichnet nur bei Änderung, Ecken/Kanten + Strg-Klick, geänderte Flächen hervorheben, Bohrungswand, Notizen, Verschieben, Esc/Menü, Strukturbaum-Auswahl, Darstellungsarten + Schnitt): 9/9 grün. Alt-Klick auf Logos und Messen laufen nur in den Vertragstests (vor Release).

**Offen:** BVH-Aufbau beim ersten Hover einmalig bis ~4 ms (sign) – bei Bedarf beim Laden im Leerlauf bauen; React-Arbeit außerhalb von rAF misst die Spec nicht; UHD-Zeilen mit nur 2 Läufen, Bildtakt-Sprünge 50/66 Hz machen fps-Vergleiche über Runden hinweg unsicher.

## Nach B7 (Darstellungsarten)

**Was sich geändert hat** ([Viewer.tsx](../../apps/desktop/src/renderer/src/viewer/Viewer.tsx))
- **Röntgen sortiert:** Körpermaterial zweiseitig; three zeichnet transparente zweiseitige Materialien in zwei Durchgängen
  (Rückseiten, dann Vorderseiten), Körper sortiert three nach dem Mittelpunkt ihrer Hüllkugel. Deckkraft 0,3 → 0,4
  (Gutachter: zu blass). Kanten als Fat Lines wie bei „Schattiert mit Kanten“ statt 1-px-`lineBasic`.
- **Verdeckte Kanten:** gestrichelte Fat Line (0,8 × Kantenbreite) statt 1-px-`lineDashedMaterial`, `GreaterDepth`,
  zur Kamera versetzt (`polygonOffset` −2/−6), damit Kanten auf der Oberfläche den „dahinter“-Test nicht bestehen –
  sonst zerfielen die sichtbaren Kanten in graue Striche (Gutachter Runde 1).
- **Drahtmodell:** Fat Lines statt 1-px-Linien. Mit Schnitt bleiben 1-px-Linien (wie bisher).
- **Tasten** Umschalt+1…5 und Speichern in den Einstellungen gab es schon (A2, A14).
- [viewport-baseline.spec.ts](../../apps/desktop/e2e/viewport-baseline.spec.ts): `PARTBUDDY_BASELINE_DISPLAY` misst eine
  Darstellungsart.

**Messung** 06.12.2026, Quadro RTX 4000, Stufe Ausgewogen, je 2 Läufe, vorher = `main` d0558030 (fps / p95 ms /
Draw Calls, Mittel der Läufe; Stand vor der Deckkraft- und Versatz-Korrektur, die keine Draw Calls ändert):

| Modell | Art | vorher | nachher |
|---|---|---|---|
| housing | schattiert mit Kanten | 65,9 / 15,6 / 28,6 | 66,0 / 15,6 / 28,7 |
| housing | Röntgen | 65,7 / 15,6 / 21,8 | 65,2 / 15,6 / 27,7 |
| housing | verdeckte Kanten | 66,0 / 15,6 / 34,6 | 65,9 / 15,6 / 34,5 |
| housing | Drahtmodell | 64,8 / 15,6 / 15,9 | 65,3 / 15,6 / 15,9 |
| wallHolder | Röntgen | 65,2 / 15,6 / 12 | 64,5 / 15,6 / 14 |
| wallHolder | verdeckte Kanten | 65,2 / 15,5 / 16 | 65,1 / 15,6 / 16 |
| wallHolder | Drahtmodell | 66,0 / 15,6 / 12 | 65,3 / 15,6 / 11 |

fps und p95 in allen Arten am Bildtakt; Röntgen kostet die zweiten Durchgänge (housing +6, wallHolder +2 Draw Calls).

**Bewertung** (unabhängiger Subagent, Runde 1, gegen Zielbild `zielbilder/darstellungsarten.webp`): Röntgen Form 3 ·
Kanten 4 · Treue 3; verdeckte Kanten 4 · 2 · 2; Drahtmodell 3 · 3 · 4. Behoben: Zerfall der sichtbaren Kanten, Röntgen
zu blass. **Offen:** „Verdeckte Kanten“ im Zielbild als Linienzeichnung auf fast weißen, ungeschatteten Flächen (heute
schattiert, damit nah an „Schattiert mit Kanten“); Röntgen-Kanten hinter Flächen leicht gedämpft (wie im Zielbild, aber
nicht wörtlich „deckend“); Draht ohne Tiefenstaffelung, Moiré an fast deckungsgleichen Kanten (Geometrie); Strichlänge
in Weltmaß, nicht in Pixeln.

## Nach B8 (Ausblenden/Isolieren)

Entscheidung Manuel 06.12.2026 (wie Onshape/SolidWorks): Auge, Leertaste, „Ausblenden“ (H), „Isolieren“ (I) und „Alle
einblenden“ (Alt+H) wirken nur auf die Ansicht – keine Revision, sofort, der Körper wird weiter geprüft, exportiert und
gedruckt. Gilt für alle gewählten Körper (Ansicht oder Baum), im Baum und im 3D-Menü gleich; ein anderes Projekt zeigt
wieder alle (`viewHidden` im Store, an die Dokument-ID gebunden). Ausgeblendete Körper werden nicht gezeichnet, nicht
gepickt, werfen keinen Schatten und zählen beim Einpassen nicht; ihre Auswahl fällt weg.

Die bisherige SolidCraft-Sichtbarkeit (`design.visibility`: nicht gespiegelt, geprüft, exportiert, gedruckt) heißt jetzt
„Nicht drucken“ / „Wieder drucken“ (Baum-Kontextmenü, Gruppe Struktur; nicht an Normteilen). Die Zeile zeigt
„wird nicht gedruckt“, das Auge wird zum durchgestrichenen Drucker und druckt den Körper wieder. Der Assistent nutzt
`browser.visibility` unverändert. Skizzen blenden weiter über SolidCraft aus.

**Offen:** keine Ansicht ausgeblendeter Körper als Geist; H/I im fokussierten Baum gehen an die Tippsuche; nicht je
Projekt gespeichert (kommt mit B9 „Ansichten merken“).

**Nachtrag W4:** Im fokussierten Baum gehören H und I der Zeile (`commands` an `TreeItem`): H blendet diesen Körper
aus, I isoliert ihn, auf einer Skizze blendet H sie aus; die Tippsuche nimmt die übrigen Buchstaben. Bewusst nicht
„alle Buchstaben mit Befehl“: F, M, D, O, S, P und die Ziffern wirken auf die ganze Ansicht, und Namen mit diesen
Anfängen („Deckel“, „Fuß“, „Platte“) wären per Tippsuche nicht mehr erreichbar. Ein ausgeblendeter Körper, der im Baum
gewählt ist, steht als blasser Geist in der Auswahlfarbe in der Ansicht (`HiddenPick`, Deckkraft 0,3 wie Röntgen,
nicht gepickt, kein Schatten) – wie SolidWorks einen im Baum gewählten ausgeblendeten Körper zeigt. Ein Schalter
„ausgeblendete immer als Geist“ ist nicht gebaut.

## Nach B9 (Ansichten merken)

Benannte Ansichten je Projekt in `views.json` neben der Konstruktion (wie die Teileliste; „Version als Projekt“
nimmt sie mit): Kamera (Standort, Ziel), Projektion, Darstellungsart, Schnitt und die in der Ansicht ausgeblendeten
Körper, höchstens 9. Menü „Ansichten“ (Lesezeichen) in der Werkzeugleiste: die Ansichten mit **Alt+1…9** (Strg+1/3/7
sind die Gegenansichten), „Aktuelle Ansicht speichern“ (als „Ansicht N“), „Gespeicherte Ansichten bearbeiten …“
(Dialog: umbenennen, löschen). Ist die Leiste zu schmal, wandert das Menü als „Aktuelle Ansicht speichern“ unter
„Mehr“; Tasten und Befehlssuche bleiben. Eine Konstruktion ohne Projekt behält ihre Ansichten, solange sie offen ist.

**Offen:** keine automatische Markierung, wenn die Kamera einer gespeicherten Ansicht entspricht (Onshape tut das);
kein Vorschaubild je Ansicht; Speichern fragt nicht nach dem Namen (Umbenennen im Dialog).

## Nach B10a (Schnitt: Kappe, Schraffur, Kontur)

B10 ist geteilt: **B10a** (hier) die Darstellung, **B10b** bis zu drei Ebenen und der Griff im 3D.

- **Kappe als Geometrie statt Stencil:** die Schnittkontur je Körper kommt aus dem BVH (nur Dreiecke, die die Ebene
  schneidet, `V/sectionCap.ts`), wird zu geschlossenen Schleifen verbunden, nach gerade/ungerade verschachtelt
  (Loch, Insel im Loch) und in der Ebene trianguliert. Kein Stencil-Puffer in Leinwand und Composer nötig; hohle
  Teile zeigen ihre Wände, eine offene Schale bekommt die Kontur, aber keine Kappe. Ersetzt den Rückseiten-Trick.
- **Schraffur** im Bildschirmraum, 7 CSS-px Abstand, 45°, je zweiter Körper 135° (Gutachter: in der Ebene sah 45°
  aus der Iso-Ansicht senkrecht aus und wuchs mit dem Zoom). Eigener Shader-Schlüssel je Richtung.
- **Kontur** als Fat Line in Kantenfarbe, in allen Darstellungsarten (Röntgen und Draht nur Kontur). Kanten unter
  Schnitt sind jetzt Fat Lines mit Clipping statt 1-px-Linien. Ebenenmarke im Dunkelmodus halb so deckend.
- Mess-Spec: `PARTBUDDY_BASELINE_SECTION=1` öffnet den Schnitt (quer zu Z, Mitte).

**Messung** 06.12.2026, Quadro, Ausgewogen, je 2 Läufe, vorher = `main` fd740fc7 (fps / p95 ms / Draw Calls):

| Modell | ohne Schnitt vorher → nachher | mit Schnitt vorher → nachher |
|---|---|---|
| wallHolder | 65,4 / 15,5 / 15 → 65,3 / 15,6 / 15 | 64,9 / 15,6 / 16 → 64,7 / 15,5 / 17 |
| housing | 66,0 / 15,5 / 28,7 → 66,0 / 15,6 / 28,6 | 64,7 / 15,6 / 30,7 → 64,5 / 15,6 / 26,8 |
| hingedBox | 65,8 / 15,6 / 17 → 66,0 / 15,6 / 17 | 64,4 / 15,6 / 19 → 64,4 / 15,6 / 21 |

**Bewertung** (unabhängiger Subagent, vorher → nachher): Lesbarkeit 2 → 4, Kappe/Schraffur 1–2 → 3, Kontur/Kanten
2 → 4, Hell/Dunkel 3 → 3; danach Schraffur dichter, kräftiger, bildschirmfest und je Körper gedreht, Ebene dunkel
schwächer (nicht nachbewertet). **Offen:** Schraffur „schwimmt“ beim Drehen (bildschirmfest); ~~Scharnierhülsen im
Spalt ungeprüft~~ (Nachtrag B10-Reste); Tangentialkanten an Rundungen hart (nicht B10).

## Nach B10b (Schnitt: bis 3 Ebenen, Griff)

- **Bis zu drei Ebenen:** `section` plus `extraSections` (höchstens 2) im Store; das Panel hat eine Zeile je Ebene
  (Achse, Fläche, Seite, Lage, mm), „Ebene hinzufügen“ auf der nächsten freien Achse, weitere Ebenen per ✕ weg.
  Zusammen nehmen sie nur die Ecke auf den Schnittseiten aller Ebenen weg (`clipIntersection`, wie SolidWorks);
  Picking und Maße folgen (`keeps(planes, …)`: sichtbar, wenn eine Ebene den Punkt behält). Die Kappe einer Ebene
  ist an den anderen Ebenen (umgedreht) beschnitten: sie zeigt sich nur, wo auch die anderen schneiden.
- **Griff im 3D:** je Ebene drei `PivotControls` mit nur der Normalachse (wie der Verschiebe-Griff, 70 px, ohne
  Drehen/Skalieren) in der Mitte der Körper auf der Ebene; Ziehen verschiebt den Schnitt sofort.
- Benannte Ansichten (B9) speichern die weiteren Ebenen mit (`extraSections`, optional).
- Messung: keine neue nötig – eine Ebene zeichnet wie in B10a, jede weitere fügt je Körper Kappe und Kontur hinzu.

**Offen:** Ebenenmarken mehrerer Ebenen überdecken sich groß; ~~Griffe zweier Ebenen am selben Punkt liegen
übereinander~~ (W6, parallele Ebenen: Nachtrag B10-Reste); kein Kürzel für „Ebene hinzufügen“.

**Nachtrag B10-Reste** (07.12.2026):

- **Ursache Griffe:** Die Griffe stehen seit W6 in der Ecke, die die anderen Ebenen wegnehmen; jeder Pfeil zeigte aber
  zur weggeschnittenen Seite, also genau auf die anderen Griffe zu, und die Nummer stand am Fuß links oben. So endete
  Pfeil 2 an Nummer 1 (Fotos `.lokal/b10-fotos/vorher/`). Parallele Ebenen schneiden keine Ecke: ihre Griffe lagen auf
  einer Linie, von oben gesehen auf einem Punkt.
- **Lösung:** Der Pfeil zeigt zur behaltenen Seite, wie die Blickpfeile einer Schnittlinie in der Zeichnung (dreht sich
  mit „Seite wechseln“); die Nummer steht mittig 16 px hinter der Pfeilspitze und geht beim Ziehen mit
  (`SectionHandle.tsx`). Weil die anderen Griffe auf der weggeschnittenen Seite stehen, zeigen Pfeil und Nummer immer
  von ihnen weg. Parallele Ebenen rücken ihre Griffe quer in der Ebene um je eine Viertel-Boxbreite auseinander
  (`handlePoint(planes, index, box)`, `V/section.ts`).
- **Hülsen im Spalt** (hingedBox, Quadro, hell/dunkel): Schnitt quer zu Y durch die Scharnierachse und quer zu X durch
  eine Kasten- und eine Deckelhülse. Kappe je Körper, Schraffur je Körper gedreht, Kontur um jede Schleife; der Bolzen
  (Kasten) liegt als eigene Kappe in der Bohrung der Deckelhülse, Radial- und Axialspalt bleiben offen. Kein Fehler.
- **Bewertung** (unabhängiger Subagent, blind A/B, `.lokal/b10-fotos/runde1/`, Treue/Klarheit/Dichte/Lesbarkeit alt →
  neu): zwei Ebenen 3/4/3/4 → 3/4/4/4, gedreht 3/3/3/4 → 3/5/4/4; drei Ebenen 3/3/2/4 → 3/4/4/4, gedreht 2/2/2/3 →
  3/4/4/3; parallel von oben 2/1/3/2 → 2/4/5/5, parallel Iso 3/1/1/2 → 3/5/4/4. Neu in allen Szenen vorn, Klarheit
  überall ≥ 4; keine zweite Runde, weil die Vorschläge des Gutachters über die kleinste Lösung hinausgehen.

**Offen (B10-Reste):** Treue bleibt 3 (Gutachter: ~~kein Fußpunkt auf der Ebene~~, die Nummer liegt oft auf dem Bauteil;
~~keine Hervorhebung von Ebenenrahmen und Panel-Zeile beim Überfahren~~); ~~blickt man fast entlang der Normale, ist der
Pfeil nur ein Stummel bzw. Punkt ohne Ersatzgriff~~; ~~dünne Pfeile vor der blauen Ebene im Dunkeln~~ (Nachtrag B10-Treue).

**Nachtrag B10-Treue** (07.12.2026):

- **Fußpunkt:** Jeder Griff steht auf einer Scheibe in seiner Ebene (9 px, Ebenenblau, Rand in Flächenfarbe wie die
  Nummer; `SectionHandle.tsx`). Sie verankert den Pfeil sichtbar auf der Ebene und ist zugleich ein Griff: Ziehen
  verschiebt die Ebene entlang des Pfeils auf dem Bildschirm, entlang der Normale gesehen hebt „nach oben“ sie zum
  Betrachter. Dort tritt die Nummer seitlich neben die Scheibe (weg von der Mitte, wo die anderen Griffe stehen).
  Die Scheibe ist undurchsichtig: durchsichtig und ohne Tiefentest ließ sie die Ansicht jedes Bild neu zeichnen.
- **Überfahren:** `sectionHover` im Store verbindet Griff, Ebene und Panel-Zeile in beide Richtungen: die Ebenenmarke
  wird doppelt so deckend mit doppelt breitem Rand, die Zeile hinterlegt, der Pfeil breiter, Scheibe und Nummer größer
  (Nummer mit Akzentring). drei's Pfeil hält Zeigerereignisse an; ein unsichtbarer, etwas weiterer Zylinder um den Pfeil
  trifft deshalb zuerst und meldet das Überfahren.
- **Dunkel:** Pfeile 5 px statt 4 (drei's Vorgabe); ein helleres Blau (Akzenttext, dann Auswahlblau) las sich über dem
  grauen Bauteil blasser als das Ebenenblau und wurde verworfen.
- **Verworfen:** Griffe auf den Rand der Ebenenmarke (wie im Zielbild) – auf der eingepassten Ansicht standen sie am
  Bildrand, unter Würfel und Werkzeugleiste.
- **Bewertung** (unabhängiger Subagent, blind A/B, `.lokal/b10b-fotos/runde2/`, Treue/Klarheit/Dichte/Lesbarkeit alt →
  neu): eine Ebene 2/3/5/4 → 4/4/4/4; zwei 2/3/4/3 → 4/4/4/4, gedreht 2/3/4/3 → 4/4/4/4; drei 2/3/4/3 → 4/4/3/4,
  gedreht 1/2/3/2 → 3/3/3/3; parallel 2/3/4/3 → 4/4/4/4, von oben 1/2/4/2 → 3/3/4/3; Griff überfahren 1/1/4/3 →
  5/5/4/4, Zeile überfahren 1/1/4/3 → 5/5/4/4; entlang der Normale 1/2/4/2 → 3/3/4/3. Neu in allen zehn Szenen vorn.
  Runde 1 brachte die Nummer neben die Scheibe und das Ebenenblau zurück; keine dritte Runde (höchstens zwei).

**Offen (B10-Treue):** ~~Entlang der Normale zeigt die Scheibe keine Richtung (Gutachter: Ring mit Punkt bzw. Kreuz wie
die Vektorschreibweise), fast entlang der Normale wirkt Scheibe plus Stummelpfeil wie eine Hantel; Nummern berühren
teils die Pfeilspitze~~ und liegen auf Bauteilkanten; ~~im Dunkeln hat die Scheibe keinen hellen Rand~~ (Nachtrag B10-Richtung).

**Nachtrag B10-Richtung** (07.12.2026):

- **Ursache:** Entlang der Normale fällt der Pfeil auf seinen Fuß; die Scheibe allein sagt nicht, wohin er zeigt, und
  bis gut 30° daneben bilden Scheibe, Stummel und Spitze eine Hantel. Der Rand der Scheibe war Flächenfarbe, im Dunkeln
  also fast schwarz auf fast schwarzem Grund (1,03 : 1). Die Nummer stand 20 px hinter der Spitze im Raum, auf dem
  Bildschirm verkürzt um den Blickwinkel – schräg gesehen rückte sie an die Spitze.
- **Lösung** (`SectionHandle.tsx`, `arrowSeen`/`labelGap` in `V/section.ts`): Innerhalb ~32° um die Normale (ab dort tritt
  auch die Nummer zur Seite) entfällt der Pfeil (`disableAxes`) samt Trefferzylinder; die Scheibe wird 1,3× größer und
  trägt Tablers `IconCircleDot` (Pfeil zeigt zum Betrachter) bzw. `IconCircleX` (vom Betrachter weg) als Html in
  Weiß – die Vektorschreibweise aus dem vorhandenen Icon-Paket, kein neuer Lizenzeintrag. Der Rand ist jetzt Weiß
  (`--cs-color-text-on-accent`, Hell unverändert) mit einem Außenring in Flächenfarbe, der ihn im Dunkeln vom hellgrauen
  Bauteil absetzt: Rand gegen Grund 1,03 → 17,1 : 1, gegen die Scheibe 3,5 → 5,1 : 1. Die Nummer steht so weit hinter der
  Spitze, dass ihre Mitte auf dem Bildschirm mindestens 16 px (halbe Nummer + 4 px) davon bleibt, höchstens eine
  Pfeillänge. In Ruhe 0 Bilder (entlang der Normale und gedreht gemessen).
- **Bewertung** (unabhängige Subagenten, blind A/B, `.lokal/b10c-fotos/runde1/` und `runde2/`, Treue/Klarheit/Dichte/
  Lesbarkeit alt → neu): entlang der Normale weg 2/2/5/3 → 5/5/4/5, zu 2/2/5/3 → 5/4/4/4; leicht schräg (Hantel)
  3/2/3/3 → 4/4/4/4; drei gedreht hell 2/2/4/4 → 4/4/4/3, dunkel 2/2/3/4 → 5/4/4/5; parallel von oben 2/2/4/4 → 5/4/3/4
  (Runde 2, Dunkelszenen mit Außenring). Neu in allen Szenen vorn; Runde 1 brachte den dunklen Außenring.

**Offen (B10-Richtung):** ~~Im Hellen hebt sich der weiße Rand auf hellgrauem Bauteil nur schwach ab (Lesbarkeit 3); die
Nummer steht teils weit vom Griff (Marke 3 gedreht, parallel von oben vier runde Marken in einer Reihe, Dichte 3)~~ und
liegt weiter auf Bauteilkanten; ~~Punkt und Kreuz sind bei 100 % nur 4–5 px groß~~ (Nachtrag B10-Nummern).

**Nachtrag B10-Nummern** (08.12.2026):

- **Ursache:** Ohne Pfeil (entlang der Normale) trat die Nummer 90 px in der Ebene zur Seite und stand damit frei im Raum
  bzw. in einer Reihe mit den Scheiben; mit Pfeil stand sie hinter der Spitze, verdeckte den Griff und las sich, als
  zeige der Pfeil auf sie. Der Außenring der Scheibe war Flächenfarbe, im Hellen also Weiß um Weiß. Tablers
  `IconCircleDot`/`IconCircleX` zeichnen in der Scheibe noch einen Kreis, Punkt und Kreuz blieben 4–5 px.
- **Lösung** (`SectionHandle.tsx`, `badgeOffset` in `V/section.ts` statt `labelGap`): Die Nummer sitzt immer am Rand der
  Scheibe, 3 px Luft, auf dem Bildschirm quer zum Pfeil; ohne Pfeil geradeaus. Die Seite wählt sie weg von den anderen
  Füßen (jeder Griff meldet seinen Fuß auf dem Bildschirm, die näheren drücken stärker; der Weg aus den Körpern
  entscheidet bei Gleichstand). Gesetzt wird ein CSS-`translate` am Html, also exakt in Pixeln und ohne neues Bild.
  Außenring von Scheibe und Nummer in Kantenfarbe (`--cs-viewer-edge`, Nummer `ring-1`): im Dunkeln fast wie bisher, im
  Hellen setzt er den weißen Rand vom hellgrauen Bauteil und von Kanten ab. Punkt und Kreuz sind jetzt Tablers
  `IconPointFilled` und `IconX` (Strich 3) ohne eigenen Kreis – der weiße Rand ist der Kreis –, 10 bzw. 12 px.
- **Bewertung** (unabhängige Subagenten, blind A/B, `.lokal/b10d-fotos/runde1/` und `runde2/`, Treue/Klarheit/Dichte/
  Lesbarkeit alt → neu, Runde 2): entlang der Normale weg hell 3/3/4/2 → 4/4/4/5, zu dunkel 3/3/4/3 → 4/4/4/4; drei
  gedreht hell 3/2/3/3 → 4/4/3/3, dunkel 3/2/3/3 → 4/4/3/4; parallel von oben hell 3/2/2/2 → 4/5/4/5, dunkel 3/2/2/3 →
  4/5/4/5; drei hell 3/3/3/4 → 4/4/3/4; zwei gedreht hell 3/3/3/4 → 4/4/3/3. Neu in allen acht Szenen vorn. Runde 1
  (Nummer nur ohne Pfeil am Fuß) ließ „1“ und „2“ an der Spitze; Runde 2 brachte sie an den Fuß, quer zum Pfeil und weg
  von den anderen Füßen. Keine dritte Runde (höchstens zwei).

**Offen (B10-Nummern):** ~~Ziel ≥ 4 überall nicht ganz erreicht: Dichte 3 in den Szenen mit drei bzw. zwei gedrehten
Ebenen, Lesbarkeit 3 in drei gedreht und zwei gedreht hell~~. Gutachter: Nummern liegen weiter teils auf Bauteil- und
Schnittkanten (die Seite weicht den anderen Füßen aus, nicht freier Fläche); ~~in Kantenansicht wird die Scheibe zum Strich,
Fuß und Pfeil lesen sich dann wie eine Maßlinie (ein Mindestumriss am Fuß wie bei Onshape/Fusion fehlt); die Scheibe hat
einen dunklen Außenring, der Pfeil nicht; Nummer fast so schwer wie die Scheibe~~ (Nachtrag B10-Kante).

**Nachtrag B10-Kante** (08.12.2026):

- **Ursache:** Die Fuß-Scheibe lag in der Ebene. Von der Kante gesehen war sie ein Strich bzw. gar nicht da, schräg eine
  dünne Ellipse; übrig blieb ein Pfeil ohne Ansatzpunkt, der sich mit dem Strich wie eine Maßlinie las (Fotos
  `.lokal/b10e-fotos/vorher/`). Die Nummer war mit 24 px, Schatten und dunklem Ring fast so schwer wie die Scheibe, ihr
  Rand im Dunkeln Flächenfarbe und ging in schwarzen Schnittkanten unter.
- **Lösung** (`SectionHandle.tsx`): Die Scheibe samt weißem Rand und dunklem Außenring ist ein drei-`Billboard`, also von
  jeder Seite rund auf dem Bildschirm wie der Griff-Fuß bei Onshape und Fusion; ihre Mitte bleibt der Punkt auf der
  Ebene. Der Pfeil bekommt einen dunklen Ring in Kantenfarbe (1 px; 1,5 px wie an der Scheibe ließ die Spitzen
  klecksig wirken): ein Zylinder und ein Kegel hinter drei's Schaft und Spitze (`ArrowRing`), mit dem Pfeil breiter, ohne
  Pfeil (entlang der Normale) weg. Die Nummer ist leichter als der Griff: 20 px, weißer Rand (`border-on-accent`, hell
  unverändert) als Halo, der Kanten darunter unterbricht, ohne Schatten und dunklen Ring, 5 px Luft zum Fuß statt 3.
  Der Punkt entlang der Normale (zum Betrachter) ist 12 px statt 10. In Ruhe 0 Bilder (entlang der Normale und gedreht).
- **Verworfen:** eine Seitenwahl nach freier Fläche (Bild auslesen je Bild, zu teuer); der Halo und die 5 px Luft
  reichten bis auf parallel von oben.
- **Bewertung** (unabhängige Subagenten, blind A/B, `.lokal/b10e-fotos/runde1/` und `runde2/`, Treue/Klarheit/Dichte/
  Lesbarkeit alt → neu, Runde 2): neu von der Kante hell 2/3/5/4 → 5/5/5/5, dunkel 2/3/5/3 → 5/5/5/4; drei gedreht hell
  2/2/3/2 → 5/4/4/5, dunkel 2/2/3/2 → 5/4/4/4; drei hell 3/3/4/3 → 5/5/4/5; zwei gedreht hell 2/3/4/3 → 5/5/4/5;
  parallel von oben dunkel 4/3/3/3 → 4/4/3/4, hell 4/4/3/4 gleich; entlang der Normale weg hell 4/4/4/4 und zu dunkel
  4/4/5/4 gleich (pixelgleich bzw. nur der Punkt). Neu in allen Szenen vorn oder gleich, keine schlechter. Runde 1
  brachte den weißen Rand der Nummer im Dunkeln, 5 px Luft, den dünneren Pfeilring und den größeren Punkt.

**Offen (B10-Kante):** ~~Parallel von oben liegen die Nummern weiter auf der Schnittlinie (Dichte 3): ohne Pfeil stehen
sie in Richtung weg von den anderen Füßen, und das ist dort die Linie selbst. Die Rahmenlinie der Ebenenmarke läuft
von der Kante gesehen sichtbar durch die Scheibe (die Marke ist durchsichtig und kommt danach).~~ (Nachtrag B10-Spur)

**Nachtrag B10-Spur** (08.12.2026):

- **Ursache:** Parallel von oben liegt die Linie, auf der die Nummern saßen, nicht in einer Ebene: beide Ebenen sind
  von vorn zu sehen, haben also keine Spur. Es ist die Mitte der Körper (beim Klappkasten der Spalt zwischen Kasten und
  Deckel). Jeder Fuß ist die Körpermitte, entlang der Normalen verschoben; parallele Füße rücken quer auseinander. Die
  Linie von Fuß zu Fuß läuft so durch die Mitte, und „weg von den anderen Füßen“ führte genau auf sie. Bei zwei Ebenen
  von oben stand die „2“ quer zum Pfeil auf der Spur ihrer eigenen, hochkant gesehenen Ebene.
- **Lösung** (`badgeOffset` mit Linien, `middleLines` in `V/section.ts`; `SectionHandle.tsx`): Die Nummer meidet Linien
  auf dem Bildschirm, die aus Ebenen und Kamera ohnehin bekannt sind: die Spur jeder Ebene, die fast hochkant zu sehen
  ist (|n · Auge| < 0,1), und, ohne Pfeil, die Linien zu anderen Füßen, die durch die Körpermitte laufen (auf 6 px).
  Liegt der übliche Platz (quer zum Pfeil bzw. weg von den Füßen) näher als 13 px an einer solchen Linie, dreht sie in
  45°-Schritten zum freien Platz, der am weitesten von den anderen Füßen wegführt, nie zur Spitze; Gleichstand nach
  oben. Sonst bleibt alles wie bisher. Bilder auslesen entfällt, gerechnet wird je Bild ein Dutzend Vektoren.
- **Rahmenlinie:** Scheibe, weißer Rand und Außenring sind jetzt `transparent` bei voller Deckung. So kommen sie im
  durchsichtigen Durchgang nach der Ebenenmarke (renderOrder 497–499 gegen 0) und decken deren Rahmen. Außerdem
  verschwindet der bläuliche Schleier auf dem weißen Rand, den Ebenenfläche und Spaltlinie bisher teils darüber legten.
  In Ruhe 0 Bilder, entlang der Normale und gedreht gemessen (die alte Sorge stammte von der durchsichtigen Scheibe).
- **Verworfen:** Ebenen schon ab |n · Auge| < 0,35 als Linie zu werten (flach gesehene Kappen liegen als Band quer zum
  Pfeil). Das hob „zwei gedreht“ auf 4/4/4/4 (Runde 2), schob in „drei gedreht“ aber die „1“ auf eine Zylinderrille
  (Klarheit 4 → 3). Ebenso verworfen: die Fußlinien ohne Rücksicht auf die Mitte zu meiden. Dann rückte in „drei
  gedreht“ die „3“ auf die Zylinderkante (Dichte 3 → 2, Runde 1).
- **Bewertung** (unabhängige Subagenten, blind A/B, `.lokal/b10f-fotos/runde1/` und `runde2/`, Treue/Klarheit/Dichte/
  Lesbarkeit alt → neu): parallel von oben hell und dunkel 4/3/2/4 → 4/4/4/4; zwei von oben hell und dunkel 4/3/2/4 →
  4/4/3/4; entlang der Normale weg hell und dunkel 4/5/3/4 → 4/5/4/4 (Rand ohne Schleier). Gleich: drei hell und dunkel
  4/4/3/4 (Rand sauberer); zwei gedreht hell und dunkel 4/4/3/4; von der Kante 4/5/4/4; leicht schräg und schräg von
  oben 4/5/4/4; entlang der Normale zu 4/4/4/4. Drei gedreht 4/4/3/4: Nummern pixelgleich zu vorher, nur der Rahmen
  am Fuß fehlt (Endstand mit `nachher3/` gegen `vorher/` verglichen). Keine Szene schlechter.

**Offen (B10-Spur):** Ziel ≥ 4 nicht überall erreicht. Dichte 3 bleibt in „zwei von oben“: die „1“ steht schräg über
dem Kreuz, auf der Schraffur. Ebenso in „drei“, „zwei gedreht“ und „drei gedreht“: dort liegen die Nummern auf
Bauteilkanten wie Zylinderrillen und Schnittbändern, die keine Ebenenspur sind. Das ginge nur mit Kenntnis der Kanten
auf dem Bildschirm. Gutachter-Vorschläge, nicht umgesetzt: eine feste Vorzugsseite (rechts oben) für alle Nummern; ein
dunkler Haarring um die Nummer im Hellen (in B10-Kante bewusst entfernt); die Nummer als helle Plakette mit blauer Ziffer.

**Nachtrag B10-Freifläche** (11.12.2026):

- **Ursache Nachhängen:** `useFrame` las `camera.matrixWorldInverse` vom Vorbild (die Kamera aktualisiert sie erst beim Rendern) und die
  Füße der anderen aus der `feet`-Map vom vorigen Bild: beim Drehen hing die Seitenwahl ein Bild nach.
- **Änderung:** `camera.updateMatrixWorld()` zu Beginn, die Füße der anderen werden aus `points` mit der Kamera des Bildes
  selbst projiziert (`SectionHandle.tsx`). Die Nummer ist 19 statt 20 px mit 1,5 px Rand (leichter; 17 px las sich zu klein).
- **Verworfen:** Freiflächensuche über projizierte Körperkanten und Schnittumrisse, mit Ausweichen vor Fremdpfeilen und
  Fußnähe. Dichte stieg (zwei-oben, drei, parallel-oben 2–3 → 4–5), aber die Nummern rückten 35–60 px vom Griff und
  schwebten ohne Bezug (Klarheit 3 bzw. 2, blinder Gutachter, `.lokal/b10-2026-12-11/`); auf den Ring von höchstens 1,3-fach
  beschränkt blieb Klarheit 3 in zwei-oben und parallel-oben. Zuordnung geht vor Freifläche.
- **Belegt, nicht geändert:** Pfeil mit dunklem Ring und runder Fuß von der Kante gesehen (Foto vergrößert): seit #754
  erledigt, liest sich als Griff, nicht als Maßlinie.
- **Offen:** Nummern liegen in zwei-oben und parallel-oben weiter am Schnittrand (Halo trägt das); eine Freiflächensuche
  bräuchte verdeckte Kanten und Silhouetten (größerer Umbau) und eine Regel gegen schwebende Nummern.

## Nach B11 (Messen)

- **Werkzeug „Messen“** (Werkzeugleiste, Gruppe Analyse, Taste **D**): Klicks setzen Messpunkte statt auszuwählen,
  jeder zweite schließt eine Messung. Esc verwirft erst den angefangenen Punkt, dann das Werkzeug samt Messungen.
- **Fang** aus dem vorhandenen Hover-Picking (`snapOf`, `V/measure.ts`): Ecke wie sie ist, Kreiskante → Mittelpunkt,
  gerade Kante → Mitte (innerhalb 15 % der Länge um sie), sonst Punkt auf Kante/Fläche. Marke am Zeiger und an
  gesetzten Punkten mit Tabler-Symbolen je Fangart; fertige Messungen enden in kleinen Punkten (End-Marken).
- **Messlinie im Raum** (Fat Line, über dem Teil gezeichnet) mit Beschriftung über der Mitte: „33,3 mm · ΔX 30,4 ·
  ΔY 13,6“ (Achsenanteile unter 0,05 mm entfallen), Kopieren und Entfernen; mehrere Messungen bleiben stehen.
- Werte aus dem Spiegel (Tessellierung): Ecken und Kantenmitten exakt, Kreismitten aus der Kreisanpassung.

**Offen:** kein Winkelwerkzeug im Messmodus (Winkel weiter über zwei gewählte Flächen/Kanten im Auswahl-Dock); kein
Fang auf Kanten-Endpunkte ohne B-rep-Ecke; Messungen gehen beim Beenden verloren (nicht in benannten Ansichten).

## Nach B12 (Druckbarkeit am Modell)

- **Schalter „Druckbarkeit“** (Werkzeugleiste, Gruppe Analyse, Taste **O**): färbt je Ecke ein, wie der Körper
  gedruckt wird (`laidBodies`: auf seiner Druckfläche, ein Print-in-Place-Stück auf einem Bett). Überhang aus der Karte
  der Druckprüfung (`overhangMapOf`, aus `bodyMeasures` herausgezogen, damit Prüfung und Farbe dieselben Zahlen haben):
  Grenze gelb, Stütze rot; dünne Wände aus den Befunden `thinWall` violett (gewinnt). Normteile und offene Körper nicht.
- **Legende** mit den Winkeln des Materials (Grenze = Stütze − 10°) und der dünnsten Wand der Düse (`minimumWall`).
- Neue Tokens `--cs-viewer-overhang-borderline/-support`, `--cs-viewer-thin-wall` (hell/dunkel).
- Kein neuer Zeichenpfad (nur Ecken-Farben, keine Draw Calls), daher keine fps-Messung; die Klassen rechnet ein `useMemo`
  einmal je Revision, Profil und Befund.
- Werkzeugleiste: „Druckbarkeit“ klappt nach „Druckplatte“ unter „Mehr“ (YIELD_FIRST).

**Offen:** ~~keine Wandstärken-Karte als Verlauf~~ (Nachtrag B12); ~~Auflagefläche (Bett) nicht markiert~~ (W6);
~~Rechenzeit großer Modelle (gross500k) nicht gemessen~~ (Nachtrag B12); ~~dunkel nicht fotografiert~~ (W6).

**Nachtrag B12** (Wandstärken-Karte):

- **Dicke je Ecke** (`wallThickness` in `packages/geometry/src/printCheck.ts`, neben `thinWalls`): ein Strahl je
  Render-Ecke, knapp innen in einem ihrer Dreiecke, gegen die Eckennormale ins Material bis zur ersten Fläche, die innerhalb
  30° zurückschaut (`SHARP_EDGE` der Prüfung); zwischen zwei Zylindern um eine Achse die Radiendifferenz (`coaxial`), wie
  die Prüfung misst. Weiter als die Reichweite = keine Dünnstelle. `thinWalls` selbst taugt nicht: es zählt je Dreieck
  nur bis zur Mindestwand und lässt Keilspitzen weg.
- **Farbe** (`viewer/wallTint.ts`, nur Eckenfarben, kein Draw Call, kein Shader): unter `minimumWall` voll
  `--cs-viewer-thin-wall`, knapp darüber 70 %, stufenlos bis 0 bei 2× `minimumWall`. Harte Stufen (Gutachter Runde 1)
  verworfen: eine Wand runder Stärke (2 mm bei Düse 0,6) lag auf der Stufengrenze und zerfiel in Wolken.
- **Vorrang:** dünn (Befund oder unter der Mindestwand) > Stütze > Grenze > Verlauf > Bett. Eine Wand, die nicht druckt,
  wiegt schwerer als ein Überhang, der mit Stütze druckt; der Verlauf ist nur Hinweis und weicht beiden, liegt aber über
  dem Bett, dessen Rand die Linie trägt.
- **Legende:** Zeile „Wandstärke {von}–{bis} mm“ mit breitem Verlaufsfeld (`color-mix` in linearem Licht wie die Ansicht).
- **Rechnen außerhalb des Bildtakts** (`useWallTints`): einmal je Geometrie und Düse (WeakMap), in Schritten zu 1000 Ecken
  per `requestIdleCallback` (je Schritt ≤ 12 ms); Zeit der Strahlen als `performance.mark('wall-thickness')`.
  Gemessen (Strahlen allein, ohne Leerlauf): Wandhalter 11 364 Ecken 28–35 ms, Scharnierbox Box 13 450 Ecken 32–45 ms,
  Deckel 30 677 Ecken 64–120 ms (in der App, Quadro); knot-100k 51 200 Ecken 140 ms (alles trifft: 220 ms), knot-500k
  256 000 Ecken 0,6–0,8 s (alles trifft: 1,0 s) in Node. Keine Bildtakt-Messung: kein neuer Zeichenpfad.
- **Bewertung** (unabhängiger Subagent, Fotos `.lokal/b12-fotos/`, Runde 1 → 2, Treue/Klarheit/Dichte/Lesbarkeit):
  Scharnierbox (Düse 0,6) hell 4/3/4/3 → 4/3/4/4, dunkel 4/3/4/3 → 4/4/4/4; Wandhalter (Düse 1, kein Verlauf im Bild)
  4/4/4/4 → 4/4/4/4. Runde 1 bemängelte Kleckse an Rundungen (behoben mit der 30°-Regel) und ein zu kleines, blasses
  Verlaufsfeld (breiter, 70 % statt 60 %); Runde 2 bleibt bei Wolken an den Deckelwänden hell (Klarheit 3).

**Offen (B12):** ein Strahl je Ecke: eine Dünnstelle mitten in einer großen Fläche ohne Ecke dort zeigt nur der Befund;
~~lange Dreiecke über eine Stufe der Wand mischen die Farben ihrer Ecken zu Wolken~~ (gemildert, Nachtrag B12b);
~~Keilspitzen unter 30° lesen dünn~~; ~~Böden an `minimumWall` gemessen~~; ~~volles Violett beleuchtet lavendel~~;
~~Text der Verlaufszeile aus der Flucht~~ (alles Nachtrag B12b).

**Nachtrag B12b** (Reste der Wandstärken-Karte):

- **Glätten:** `neighbourMedian` (printCheck.ts) nimmt je Ecke den Median aus ihr und ihren direkten Nachbarn, in
  derselben Leerlauf-Rechnung. Render-Ecken sind je Fläche getrennt, also nie über eine Flächenkante. Bei gerader Anzahl
  die untere Mitte (ein gemessener Wert, der dünnere). Ein Strahl, der die Gegenseite schräg trifft (am Flächenrand oft die
  Rundung dahinter), liefert keinen Wert (NaN) und übernimmt den Median der Nachbarn; vorher las die Oberkante des
  Deckelrands „keine Wand“ und die langen Dreiecke von dort verliefen ins Grau. Unit-Tests: Stufe bleibt scharf,
  Ausreißer (dünn wie dick) verschwindet, Rand ohne Wert übernimmt die Nachbarn, gefaste Wand liest bis zur Kante.
- **Keilspitzen:** Keile von 10–30° unter einer Linie (Boden: einer Schicht) und Keile am Lochrand lässt die Karte aus wie
  die Prüfung (`SHARP_EDGE`, `OPPOSITE`).
- **Böden:** Ecken, die so, wie der Körper liegt (`printDowns`, aus `laidBodies` herausgezogen), innerhalb 45° flach liegen,
  werden gegen `minimumFloor(layer)` gemessen und gefärbt, die übrigen gegen `minimumWall` (wie `thinWalls`). Neuer Rechenlauf
  je Geometrie, Düse, Schicht und Drucklage. Die Legende nennt weiter nur die Wandwerte (bei 0,4/0,2 liegen 0,9 und 0,8 mm
  nah beieinander).
- **Volles Violett:** die Ansicht tont mit ACES; eine satte Farbe kommt dabei blasser heraus als das Grau des Körpers.
  `beforeTone` (wallTint.ts) setzt die Wandfarbe um die Umkehrung der Kurve zurück, so dass eine Fläche im Bezugslicht
  (Licht 1, bei dem das Grau unverändert durchgeht) genau den Token zeigt; kein Shader, keine neue Farbe. Befund dazu: die
  Scharnieraugen bei Düse 0,6 lagen gar nicht unter der Mindestwand, sondern knapp darüber (70 % des Verlaufs, gemessen an
  den Eckenfarben); volles Violett zeigt erst Düse 0,8, dafür ein zweites Foto der Scharnierbox.
- **Verlauf:** beginnt mit 50 % statt 70 % (Gutachter Runde 1: bei Düse 0,8 las der ganze Kasten lavendel, Dichte 3).
- **Legende:** Liste als Raster mit gemeinsamer Feldspalte (subgrid), alle Texte in einer Flucht.
- **Rechenzeit** (Strahlen und Glätten, ohne Leerlauf), vorher → nachher: Wandhalter 28–35 → 34–43 ms, Scharnierbox Box
  32–45 → 53–61 ms, Deckel 64–120 → 92–142 ms (App, Quadro); knot-100k 74–97 → 95–151 ms, knot-500k 367–388 → 381–433 ms
  (Node, gleiche Maschine, direkt nacheinander gemessen). Glätten allein 6–12 ms bzw. 26–53 ms, längster Schritt ≤ 7 ms
  (warm).
- **Bewertung** (unabhängiger Subagent, Fotos `.lokal/b12b-fotos/`, Treue/Klarheit/Dichte/Lesbarkeit, Runde 1 → 2):
  Scharnierbox Düse 0,6 hell und dunkel 4/3/4/4 → 4/3/4/4; Düse 0,8 4/4/3/4 → 4/4/4/4; Wandhalter 4/5/5/5 → 4/5/5/5.

**Offen (B12b):** Klarheit 3 bei Düse 0,6: wo eine echte Stufe der Wand (Deckelrand) zwischen den Ecken liegt, franst die
Grenze aus; Eckenfarben können eine Stufe nur so fein zeigen wie das Netz. Vorschlag des Gutachters „Median je ebener
Fläche“ nicht umgesetzt: er löscht echte Stufen auf einer Fläche (das dünne Band des Deckelrands); sauber ginge es nur mit
der Dicke je Fragment (Shader/Textur). Ebenso nicht umgesetzt: Verlauf bei 15 % enden lassen (neue harte Kante bei 2×
Mindestwand). Dunkel wirkt das Verlaufsfeld der Legende fast einfarbig. Das Wandhalter-Foto zeigt keine dünne Wand.

## Nach B13 (Bildschirmfoto und Präsentation)

- **Bildschirmfoto** (Werkzeugleiste, neue Gruppe Ausgabe; Taste **S** kopiert mit der letzten Wahl): ein Klick öffnet
  Größe 1×/2×/4×, „Transparenter Hintergrund“, „In Zwischenablage kopieren“ und „Als PNG speichern …“ (Vorschlag
  `<Entwurf>.png` im `exports`-Ordner). Die Wahl liegt im localStorage des Renderers. Unter „Mehr“ kopiert die Zeile direkt.
- **Bild:** was der Viewport zeigt (Kamera, Darstellungsart, Schnitt, Farben, AO), ohne HTML-Überlagerungen; Hover,
  Auswahl, Griffe, Pins und das Achsenkreuz bleiben weg (`capture` im Store, wie `moved`). 2×/4× gekachelt mit
  `camera.setViewOffset` in Canvasgröße, je Kachel 13 Bilder (AO summiert 12), dann `clearViewOffset`; kein großer
  Composer-Puffer. Der Verlauf läuft über alle Kacheln (`viewBand` im Ton-Shader bzw. am Hintergrund-Texture).
- **Transparent:** `SceneToneMapping` schreibt mit Schalter `transparent` die Deckung als Alpha (Canvas premultiplied,
  R3F-Canvas hat Alpha); ohne Composer fällt `StudioBackground` für die Aufnahme weg. Raster und Ursprungsachsen fehlen
  im transparenten Bild, der Bodenschatten bleibt halbtransparent.
- **Linienbreiten:** Körperkanten, Silhouetten und Schnittkonturen werden mit dem Faktor breiter (`lineScale`), Raster,
  Skizzen und Schnittebenen-Rahmen nicht (drei-`Line`/`Grid` in Canvas-Pixeln) und wirken bei 4× dünner.
- **Ausgabe über den Hauptprozess:** Kanäle `design:save-image` und `design:copy-image`; der Vertrag prüft PNG-Signatur
  und höchstens 256 MB. Die Zwischenablage schreibt der Hauptprozess (`clipboard.write`), weil die Seite ohne Fokus
  ablehnt; E2E fängt sie dort ab.
- **Präsentation** (Taste **P**, Knopf in Ausgabe): Projekt- und Assistent-Paneel, Statusleiste, Werkzeugleiste,
  ViewCube und Auswahl-Leisten ausgeblendet (gemountet, nur `hidden`), der Viewport füllt das Fenster bis auf die
  Titelleiste. Drehteller um Z, eine Umdrehung in 24 s nach Zeit; Leertaste hält an/weiter, Ziehen hält an, Esc beendet
  (eigener Scope `present`, Esc-Zeile „schließt, was offen ist“). S fotografiert (Drehteller hält dafür an, die Meldung steht im Hinweis). Hinweis unten blendet nach 4 s aus;
  `prefers-reduced-motion` startet angehalten.

**Offen:** ~~kein Fenster-Vollbild~~ (W5); ~~Raster- und Skizzenlinien bei 2×/4× nicht mitskaliert~~ (W5);
~~AO-Nähte an Kachelrändern bei 2×/4×~~ (gefunden 07.12.2026, siehe „Nachtrag Auswahlfüllung und B13-Prüfung“; behoben,
Nachtrag B13); ~~Profil „Leistung“ und dunkles Thema nicht fotografiert~~ (dort); ~~offene Meldung bleibt in der
Präsentation stehen~~ (Nachtrag B13); kein Bildschirmfoto während der Präsentation (S tut dann nichts, auch kein Hinweis).

**Nachtrag B13** (Kachelnähte, Meldung in der Präsentation):

- **Nähte:** N8AO sieht je Kachel nur deren Tiefenpuffer; Proben jenseits des Rands fallen weg, an der Grenze fehlte die
  Verdeckung (hingedBox hell 4×: Sprung 122 Graustufen gegen 0,6 daneben). Jetzt zeichnet jede Kachel mit Rand
  (`overlapOf` in `shotTiles.ts`: AO-Radius × 1,25 so groß, wie er am nächsten Punkt der Modellkugel erscheint, + 24 px
  Entrauschen, höchstens ein Drittel der kürzeren Kachelseite), das Teilfrustum ist um den Rand größer, übernommen wird nur
  das Innere; letzte Reihe und Spalte rücken in das Bild zurück. Ohne AO (Profil „Leistung“, Röntgen, Draht, verdeckte
  Kanten) und bei 1× kein Rand. Bodenschatten (`SoftShadow`, Weltraum) und Ton-/Verlaufs-Shader sind kachelfest; Hover-
  und Auswahl-Umriss fehlen im Foto ohnehin.
- **Tempo:** Die Bilder zeichnet `takeShot` selbst (R3F `advance`, je Bild ein Task), nicht im Bildschirmtakt; vorher
  war ein Foto an 60 Hz gebunden (16 Kacheln × 14 Bilder). 4× hat jetzt 108 Kacheln (1216 × 976, Rand 325 px).
- **Messung** (1216 × 976, Mittel aus Sprung über die Grenze gegen 1 px daneben, schlimmstes 32-px-Fenster auf glatter
  Fläche): hingedBox hell 2× 96 → 7,5 (daneben 1,0 → 2,6, eine Kante), 4× 122 → 8,5 (Kante kreuzt); housing dunkel 2×
  4,1 → 4,0, 4× 73 → 3,9 (daneben 0,3). Gutachter (Subagent, 4 Nachher-Fotos): keine Naht, Treue 5, Klarheit 5, Dichte 4,
  Lesbarkeit 5. Dauer bis zur Zwischenablage, Quadro: 2× 1,2 → 1,1 s, 4× 3,8 → 2,0 s; UHD 770: 2× 1,2 → 4,3 s,
  4× 3,7 → 13,5 s. Die Konsole meldet je Foto Kacheln, Rand und Dauer.
- **Meldung:** `Toast` blendet die Meldung aus, solange präsentiert wird, und hält ihre Zeit an; nach Esc steht sie mit
  voller Zeit wieder da (E2E im Präsentationstest).

**Offen:** ~~UHD 770 braucht für 4× jetzt 13,5 s (mehr Pixel durch den Rand)~~ (Nachtrag B13 Tempo); der Rand ist bei 4×
gedeckelt (gewünscht wären bei hingedBox 672 px) – gemessen ohne sichtbare Naht, bei stark herangezoomten Teilen nicht geprüft.

**Nachtrag B13 Tempo** (Kacheln größer als die Ansicht):

- **Ursache** (Messung mit GPU-Sync nach jedem Bild, 1216 × 976): ein Bild kostet auf der UHD 770 rund 14 ms, davon AO
  nur ~2 ms (Bild mit wiederverwendeter AO 12 ms), Auslesen (`drawImage`) 0,1 ms je Kachel, PNG 0,1–0,4 s. Die Zeit ist
  also 108 Kacheln × 13 Bilder × Pixel; vom Kachelinhalt (1216 × 976) bleiben nach 325 px Rand nur 566 × 326 übrig.
  Die Kosten je Bild wachsen linear mit den Pixeln (2432 × 1952: ~45 ms, 3214 × 2580: ~89 ms).
- **Änderung:** Für das Foto zeichnet der Canvas mit höherer Auflösung (`dpr` des Canvas aus `capture.dpr`,
  `tileScale` in `shotTiles.ts`): so groß wie das Bild, höchstens 3840 × 2160 Pixel und die GPU-Grenze
  (`maxTextureSize`, `MAX_RENDERBUFFER_SIZE`). Der Rand bleibt an der Ansichtsgröße gedeckelt (gleiche Pixel wie vorher,
  also gleiche AO an der Grenze); deckt der Canvas das ganze Bild, entfällt er. 2× ist damit eine Kachel ohne Rand, 4×
  sechs Kacheln 3214 × 2580. Linien in CSS-Pixeln (drei `Line`, Silhouetten) teilen den Faktor durch die Skala
  (`shotScale`), das Raster (Pufferpixel) nicht. Linien ohne Faktor (Druckbett-Umriss der Platte) sind im Foto um die
  Skala breiter als vorher.
- **Hover-Rest:** Der größere Puffer hielt den Thread so lange, dass das Ausblenden von Hover/Auswahl (läuft auf
  `requestAnimationFrame`) in den 200 ms keinen Takt bekam; die Zeichenschleife danach lässt auch keinen. Ein 4×-Foto
  auf der UHD trug so in der oberen Kachelreihe noch den Hover-Ton. `takeShot` wartet jetzt zusätzlich auf einen
  Bildschirmtakt (höchstens 1 s); danach 4 Läufe auf der UHD bitgleich.
- **Messung** (Taste S bis Zwischenablage, Läufe im Wechsel alt/neu/neu/alt, Mittel; alt 4 Läufe, neu die Runde mit
  Taktwarten: UHD 4, Quadro 2 Läufe; hingedBox hell / housing dunkel):

| GPU | Faktor | alt | neu |
|---|---|---|---|
| UHD 770 | 2× | 4,3 / 4,3 s | 1,3 / 1,2 s |
| UHD 770 | 4× | 14,3 / 13,8 s | 6,9 / 6,5 s |
| Quadro | 2× | 0,85 / 0,84 s | 0,44 / 0,36 s |
| Quadro | 4× | 2,15 / 1,93 s | 1,22 / 1,02 s |

- **Nähte** (Sprung über die Grenze gegen 1 px daneben, schlimmstes 32-px-Fenster, glatt heißt: jeder Pixel der Schritte
  daneben ≤ 4 Graustufen): 4× hingedBox alt 3,4 (daneben 0,4) → neu 2,1 (1,3), housing alt 3,5 (0,5) → neu 1,5 (1,4)
  auf der UHD; Quadro 3,8 → 3,0 und 4,0 → 1,5. Neu liegt auf Höhe der Kontrolle 16 px neben den Grenzen (1,1–2,4); 2× hat
  keine Grenze mehr. Pixelvergleich neu gegen alt: mittlere Abweichung 0,07–0,18, über 32 Stufen 0,002–0,025 % der
  Pixel (Kantenpixel); alt gegen alt 0. Sichtbar unverändert (Ausschnitte verglichen), daher kein Gutachter.

## Nach B14 (Navigationsvoreinstellungen und Touchpad)

- **Einstellung** Einstellungen › 3D-Ansicht › Navigation: „Maus wie in“ (Auswahl, Standard PartBuddy) und
  „Touchpad-Gesten“ (Schalter, Standard an); beide in `settingsSchema`/`appSettings`, Zurücksetzen der Ansicht nimmt
  sie mit. Wirkt sofort (Store `navigation`, `touchpadGestures`).
- **Umsetzung** in `CursorNavigation` (`V/Viewer.tsx`): camera-controls kennt keine Modifikatoren, deshalb setzt ein
  Capture-`pointerdown` vor den Controls `mouseButtons.left/middle/right` nach Taste und gehaltenem Umschalt/Strg
  (`dragAction`, eine Taste ohne Eintrag für den Modifikator wirkt wie ohne). Der Drehpunkt unter dem Cursor gilt für
  die Taste, die gerade dreht (vorher fest links). Rad: Capture-`wheel` setzt `mouseButtons.wheel` (Touchpad-Wischen
  `TRUCK`, mit Umschalt `ROTATE`, sonst Dolly bzw. Zoom der Kamera) und kehrt für Fusion/SOLIDWORKS `deltaY` um.
- **Kontextmenü:** öffnet weiter beim Loslassen der rechten Taste ohne Bewegung (B6, `V/ViewportMenu.tsx`); bei Onshape
  (rechts dreht) also nur nach Klick, ein Rechts-Ziehen dreht. Linksklick (Auswahl, Messen) bleibt in allen
  Voreinstellungen; wo links nicht dreht, zieht ein Links-Ziehen einen Auswahlrahmen auf (Nachtrag unten).
- **Kürzelübersicht:** `shownKeys` (`R/commands/registry.ts`) ersetzt die Zeilen `view.rotate/pan/zoom` durch die
  Belegung der gewählten Voreinstellung (`navigationKeys`), auch im Filter; neues Zeichen `middleDrag`. Der Hinweis in
  der Statusleiste nennt bei einer fremden Voreinstellung deren Tasten (`viewer.hintNavigation`), bei PartBuddy den
  bisherigen Satz.
- **Touchpad-Heuristik** (`wheelSource`, Unit-Test `test/navigation.test.ts`): Strg = Pinch (Chromium); `deltaMode` ≠ 0
  = Maus; `deltaX` ≠ 0 = Touchpad, und die Geste bleibt Touchpad bis 300 ms Pause; sonst Maus. Bewusst keine
  Schrittgrößen-Regel: hochauflösende Räder (Smooth Scrolling) liefern auch krumme Schritte und würden sonst schieben
  statt zoomen; ein rein senkrechtes Wischen zoomt dafür wie vorher. Umschalt+Mausrad kommt in Chromium als `deltaX`
  und dreht damit.

| Voreinstellung | Drehen | Schieben | Zoomen (Ziehen) | Rad nach vorn | Quelle |
|---|---|---|---|---|---|
| PartBuddy | links | rechts | Mitte | hinein | camera-controls 3.1.2, Standard-`mouseButtons` (`dist/camera-controls.module.js`) |
| Fusion | Umschalt+Mitte | Mitte | Strg+Umschalt+Mitte | heraus | [Autodesk Help: Pan, zoom, orbit](https://help.autodesk.com/cloudhelp/ENU/Fusion-GetStarted/files/GUID-878489CD-3A23-4303-8450-C2F4F8E410B1.htm); Rad: [Autodesk-Forum, Antwort einer Autodesk-Mitarbeiterin](https://forums.autodesk.com/t5/fusion-electronics-forum/mouse-scroll-direction-reversed/m-p/13254439) (keine offizielle Hilfeseite gefunden), Umkehr-Option: [Fusion-Blog](https://www.autodesk.com/products/fusion-360/blog/quick-tip-pan-zoom-orbit-preferences/) |
| SOLIDWORKS | Mitte | Strg+Mitte | Umschalt+Mitte | heraus | [SOLIDWORKS-Blog](https://blogs.solidworks.com/products/solidworks/how-do-i-manipulate-my-model-view-let-me-count-the-ways/) („By default, scrolling the wheel forward … zooms out“; help.solidworks.com lädt per JS und kam leer) |
| Onshape | rechts | Strg+rechts, Mitte | – | hinein | [Onshape Help: View navigation](https://cad.onshape.com/help/Content/View/view_navigation_and_the_view_cube.htm), [Preferences](https://cad.onshape.com/help/Content/Plans/my_account_preferences.htm) |
| Blender | Mitte | Umschalt+Mitte | Strg+Mitte | hinein | [Blender Manual: Navigation](https://docs.blender.org/manual/en/latest/editors/3dview/navigate/navigation.html); Rad: `blender_default.py` (`WHEELINMOUSE` → `view3d.zoom` +1) |
| Slicer | links | rechts, Mitte | – | hinein | [Bambu Wiki: 3D scene operations](https://wiki.bambulab.com/en/software/bambu-studio/3d-scene-operations), [OrcaSlicer Wiki](https://github.com/SoftFever/OrcaSlicer/wiki/keyboard_shortcuts), [Prusa Help](https://help.prusa3d.com/article/view_1761); Rad: OrcaSlicer `GLCanvas3D::on_mouse_wheel` (Raddrehung nach vorn → `_update_camera_zoom(+)`, wie `ZoomIn`), Umkehr-Option Standard aus |

**Offen:** Touchpad-Wischen, Pinch und Umschalt+Wischen nicht auf echter Hardware geprüft (der Server hat kein
Touchpad; die Richtung des Schiebens kommt von camera-controls' `TRUCK` am Rad); ob Chromium unter Windows bei
Umschalt die Achsen eines Touchpad-Wischens tauscht, nicht geprüft; Kipp-Räder (seitlich) gelten als Touchpad; rein senkrechtes Wischen zoomt
statt zu schieben. Zoomrichtung beim Ziehen (SOLIDWORKS Umschalt+Mitte, Blender Strg+Mitte) folgt
camera-controls, nicht gegen die Programme geprüft. Pinch zoomt wie bisher über `ACTION.ZOOM` der Controls (bei
perspektivischer Kamera Brennweiten-Zoom, nicht Dolly). Keine Tasten-Navigation je Programm (nur Blender-Ziffern wie
vorher).
Rechtsklick-Menüs und Links-Ziehen ins Leere der Vorbilder nicht recherchiert.

### Nachtrag B14: Rahmenauswahl und Fusion-Zoom

- **Rahmenauswahl** (`V/frameSelect.ts`, im `Picker` von `V/Viewer.tsx`, Unit-Test `test/frameSelect.test.ts`): in
  Fusion, SOLIDWORKS, Onshape und Blender (links ohne Ziehbelegung) zieht Links-Ziehen ab der Klick-Toleranz ein Rechteck
  auf, überall in der Ansicht, nicht nur auf leerem Grund (dort dreht links nichts, was es verdrängen könnte). Nach
  CAD-Brauch (AutoCAD, SOLIDWORKS, Fusion): nach rechts gezogen ein **Fenster** (durchgezogener Rand, nimmt Körper ganz
  im Rahmen), nach links ein **Kreuzen** (gestrichelt, nimmt, was der Rahmen berührt). Gerechnet wird mit den projizierten
  Punkten des Netzes, einmal beim Loslassen (die acht Ecken der Box standen bei Schrägansicht weit neben dem Teil, ein
  Fenster um das sichtbare Teil traf es nicht); ein Kreuzen prüft seit 12.12.2026 jedes Dreieck gegen den Rahmen, ein
  L-förmiges Teil wird also nicht mehr an seiner leeren Ecke gegriffen. Ein Punkt hinter der Kamera heißt „nicht ganz
  drin“. Strg/Umschalt ergänzt (vereinigt, wie Strg-Rahmen in den Vorbildern; ein leerer Rahmen ändert dann
  nichts), gewählte Flächen zählen als ihr Körper. Esc verwirft den gezeichneten Rahmen, die Auswahl bleibt. Nicht in
  PartBuddy und Slicer (links dreht), nicht beim Messen, nicht über dem Verschiebe- oder Schnittgriff.
- **Auswahl im Store:** gewählt werden ganze Körper, nicht Flächen. Die Baumauswahl kannte nur einen Körper; neu ist
  `{ kind: 'bodies', names }` (ein Körper bleibt `{ kind: 'body' }` mit Verschiebegriff). Lesen über `treeBodies()`:
  Hervorhebung, Baumzeilen, Angebote „mehrere Körper“ (Auswahl einpassen, Explosion), Ausblenden/Isolieren. „Auswahl
  einpassen“ rahmt jetzt auch ganz gewählte Körper (vorher passte es bei einem Baumkörper alles ein). Bewusst **keine**
  Ersatzauswahl über je eine Fläche pro Körper: der Aktionsdock böte dann Flächenaktionen auf einer zufälligen Fläche an.
- **Rahmen-Aussehen:** `--cs-viewer-selection` als Rand (1 px), Füllung dieselbe Farbe zu 18 % (`color-mix`).
- **Fusion-Zoom:** Strg+Umschalt+Mitte-Ziehen zoomt (`ctrlShift` in `NAVIGATION.fusion`). Kein Konflikt: in Fusion war
  die Kombination nicht belegt (sie schob wie Mitte); in den anderen Voreinstellungen wirkt Strg+Umschalt weiter wie Strg.
  Die Kürzelübersicht nennt es unter Zoomen.

**Offen:** ~~keine Flächen-, Kanten- oder Skizzen-Rahmenauswahl~~ bewusst: der Rahmen nimmt nur Körper (Entscheidung
Manuel 07.12.2026); der Rahmen nimmt keine im Schnitt weggeschnittenen
Teile aus; kein Rahmen per Tastatur; die Vorbilder unterscheiden teils Strg (ergänzen) und Umschalt (umschalten) – hier
ergänzen beide.

## Nach B15 (3D-Maus)

- **Anbindung:** nur WebHID, **nicht** das 3Dconnexion-SDK `@3dconnexion/3dconnexionjs` (Lizenz widerrufbar, Quelltext
  Geschäftsgeheimnis, Pflichthinweis – passt nicht zum Open-Source-Repo; Entscheidung Manuel). Aus dem SDK ist nichts
  übernommen; das Berichtsformat ist aus den Quellen unten belegt, kein fremder Code kopiert (kein Eintrag in
  THIRD-PARTY-NOTICES).
- **Hauptprozess** (`main/index.ts`): `setPermissionCheckHandler` erlaubt `hid` nur dem Hauptfenster mit der eigenen
  Herkunft; alle anderen Prüfungen antworten wie Electron ohne Handler (`true`, außer `deprecated-sync-clipboard-read`,
  `shell/browser/electron_permission_manager.cc` in v45.3.2). `setDevicePermissionHandler` lässt nur HID-Geräte aus
  `SPACE_MICE` (`shared/spaceMouse.ts`) zu, `select-hid-device` wählt das erste davon (sonst Abbruch, mit Log-Zeile).
  `setPermissionRequestHandler` (nur `local-fonts`) unverändert.
- **Geräte** (`SPACE_MICE`): Logitech 0x046d C623 SpaceTraveler, C625 SpacePilot, C626 SpaceNavigator, C627
  SpaceExplorer, C628 SpaceNavigator for Notebooks, C629 SpacePilot Pro, C62B SpaceMouse Pro; 3Dconnexion 0x256f
  C62E/C62F SpaceMouse Wireless (Kabel/Empfänger), C631/C632 SpaceMouse Pro Wireless (Kabel/Empfänger), C633 Enterprise,
  C635 Compact, C636 Module, C638 Pro Wireless (Bluetooth), C63A Wireless (Bluetooth), C652 Universal Receiver nur mit
  der Sammlung Generic Desktop / Multi-axis Controller (0x01/0x08, HID Usage Tables), weil am selben Empfänger CadMouse
  oder Tastatur hängen können. Nicht zugelassen: CadMouse (C650 ff.), Keyboard/Numpad Pro, C62C, C641 (bei spacenavd
  ausgeschlossen, bei PySpaceMouse „SpaceMouse USB“ – widersprüchlich) und nuLOOQ.
- **Berichtsformat** (`R/viewer/spaceMouse.ts`, `readReport`): Bericht 1 = X, Y, Z als 16-Bit-Ganzzahlen
  (Little Endian); 12 Byte und mehr = neuere Geräte mit Rx, Ry, Rz direkt dahinter; Bericht 2 = Rx, Ry, Rz; Bericht 3 =
  Tasten als Bitmaske (Bit 0 zuerst). Andere Berichte (z. B. 23 Batterie), zu kurze oder leere werden ignoriert, Werte
  auf ±350 (logischer Bereich) begrenzt. Rohachsen: X rechts, Y zum Benutzer, Z nach unten (spacenavd tauscht und
  negiert Y/Z, PySpaceMouse negiert Y/Z – beide passen dazu).
- **Bewegung** (`cameraStep`, `SpaceMouseNavigation` in `V/Viewer.tsx`): Objektmodus, das Teil folgt der Kappe –
  verdrehen = Azimut um den Drehpunkt, kippen vor/zurück = Höhenwinkel, schieben = `truck` (Anteil der sichtbaren Höhe),
  ziehen/drücken = `dolly` (orthografisch: `zoom`); seitliches Kippen (Ry) bleibt ungenutzt (camera-controls rollt
  nicht). Alles mit `enableTransition=false`, zeitbasiert (Ausschlag × Δt, Δt höchstens 100 ms), Totzone 6 %,
  Tempo Langsam/Normal/Schnell = ×0,5/1/2. Jeder Bericht weckt die Ansicht (`frameloop="demand"`), sie zeichnet weiter,
  solange die Kappe nicht ruht. Eine Bewegung hält den Drehteller der Präsentation an. Messen und Auswahl unberührt.
- **Tasten:** zwei Tasten (Compact, Wireless, SpaceNavigator …): links `view.fit`, rechts `view.iso`; Pro-Familie
  (Menu/Fit/Top …): nur Fit → `view.fit`. Ausgelöst über `runCommand` des Registers, beim Drücken (Flanke).
- **Einstellung** Einstellungen › 3D-Ansicht › Navigation: Zustand („Keine verbunden“ / „Verbunden: Name“), Knopf
  „Verbinden …“ (`requestDevice` mit den Filtern aus `SPACE_MICE`), Tempo, „Drehen umkehren“, „Schieben umkehren“;
  in `settingsSchema`/`appSettings`, Zurücksetzen der Ansicht nimmt Tempo und Richtungen mit. Ein schon erlaubtes Gerät
  nimmt `useSpaceMouse` beim Start (`getDevices`) und beim Einstecken (`connect`) auf. Ohne `navigator.hid` geschieht
  nichts, der Knopf ist gesperrt und sagt warum.
- **Tests:** Unit `test/spaceMouse.test.ts` (Beispielberichte, Totzone, Δt und Tempo, Richtungen, Tasten,
  Gerätefilter); E2E „a 3D mouse turns the view …“ setzt ein erfundenes Gerät per `connect`-Ereignis in
  `navigator.hid` und schickt `inputreport`-Ereignisse.

| Quelle | Lizenz | Belegt |
|---|---|---|
| [Linux `drivers/hid/hid-ids.h`, `hid-lg.c`](https://github.com/torvalds/linux/tree/master/drivers/hid) | GPL-2.0 | Logitech-IDs C623 SpaceTraveller, C626 SpaceNavigator |
| [spacenavd `src/dev.c`, `src/dev_usb_freebsd.c`](https://github.com/FreeSpacenav/spacenavd) | GPL-3.0 (nur gelesen) | Geräteliste und Ausschlüsse; Berichte 1/2/3 (16 Bit LE), 6 Achsen in Bericht 1, Bericht 23 Batterie; Y/Z tauschen und negieren |
| [PySpaceMouse `pyspacemouse/devices.toml`](https://github.com/JakubAndrysek/PySpaceMouse) | MIT | Byte-Lage je Gerät, kombinierter Bericht 1 bei neueren Geräten, Bereich 350, Tastenbits (links/rechts, Pro: Menu/Fit/Top) |
| [nytamin/spacemouse `packages/core/src/products.ts`](https://github.com/nytamin/spacemouse) | MIT | Produkt-IDs, WebHID-Filter per Vendor/Produkt |

**Offen:** an keinem Gerät geprüft (keins im Haus): Vorzeichen der Achsen, Tempo, Totzone und die Tasten feilt
Manuel am Gerät nach. Ob Chromium unter Windows die SpaceMouse über WebHID freigibt, während 3DxWare (3Dconnexion-
Treiber) läuft, nicht geprüft. Der Universal Receiver hängt an der Annahme Usage 0x01/0x08. Alte Geräte, die Bericht 1
mit 12 Byte auffüllen, würden die Drehung aus Bericht 2 überschreiben (nicht belegt). Nur ein Gerät gleichzeitig; kein
Rollen, keine Dominant-Achse, keine weiteren Tasten der Pro-Familie (Top, Right, Front, 1–4 …), keine LED.

## Nach B16 (große Baugruppen)

**Ergebnis: nicht gebaut.** Bei 20–50 Körpern liegt das Drehen auf beiden Karten am Bildtakt, und ein zu einem Körper
verbundenes Modell (14–15 statt 72 Draw Calls) dreht nicht flüssiger. Wo die UHD 770 ab 25 Körpern Bilder verliert,
folgt das der Dreieckszahl, nicht den Draw Calls. `BatchedMesh` für den Flächen-Durchgang hätte nur ein Drittel der Calls
gespart (Silhouette und Kanten bleiben je Körper) und Tönung je Körper (`faceTint`), Explosion/Animation je Gruppe, Röntgen-
Sortierung und Picking je Mesh umgebaut. Instanzen für gleiche Normteile sparen Speicher und Upload, aber keine
gezeichneten Dreiecke.

**Messung** 06.12.2026 (14:51–15:24), `feat/ui-2027-b16-batched` (B15-Stand, ohne Codeänderung), [viewport-baseline.spec.ts](../../apps/desktop/e2e/viewport-baseline.spec.ts)
über `PARTBUDDY_BASELINE_FILES`, Stufe Automatisch (Quadro → Qualität, UHD → Ausgewogen), je Karte 2 Läufe,
Quadro und UHD abwechselnd. Modelle: STEP-Baugruppen aus `solidcraft-cli run` (0.54.1): eine Grundplatte und darauf
im 12-mm-Raster Quader 8 × 8 mm und Zylinder Ø 8 mm abwechselnd, Höhe 4–10 mm, je als eigener Körper (`sepN`) bzw. alle
mit der Platte verbunden (`joinN`, gleiche Form als ein Körper); `boxN` nur Quader (viele Körper, wenig Dreiecke);
`screws25` Platte mit 24 × `parts.insert` M3×8 Linsenkopf; dazu fluxclick (13 Körper). Spalten wie „Messung nach B2“;
*Calls* und *Dreiecke* je Bild über alle Durchgänge; fps/p95 als Spanne der Läufe.

| Modell | Körper | Calls | Dreiecke | Quadro fps | p95 ms | GPU-ms | UHD fps | p95 ms | GPU-ms | Ruhebild ms (UHD) |
|---|---|---|---|---|---|---|---|---|---|---|
| fluxclick | 13 | 51 | 358.307 | 66 | 15,6 | 5,9 | 65,4–65,6 | 15,6 | 8,3 | 23,4 |
| sep20 | 20 | 72 | 221.627 | 65,8–66 | 15,6 | 5,1 | 64,3–65,8 | 15,6 | 8,1 | 22,1 |
| join20 | 1 | 15 | 50.221 | 65,6–66 | 15,6 | 6,2 | 65,1–65,4 | 15,5–15,6 | 8,1 | 20 |
| screws25 | 25 | 86 | 841.433 | 66 | 15,5 | 5,4 | 61,4–62,6 | **30–30,1** | 10,7 | 25,7 |
| sep50 | 50 | 162 | 589.935 | 65,6–65,8 | 15,6 | 5,4 | 59,6–65,1 | 15,6–**30,3** | 10 | 25,4 |
| sep100 | 100 | 311 | 1.202.499 | 65,8–66 | 15,5–15,6 | 6 | 59,8 | 16,8–**30,5** | 12,4 | 22,2 |
| sep200 | 200 | 611 | 2.426.819 | 65,6–66 | 15,5–15,6 | 7,8 | 61,8–64,5 | 15,6–**30,2** | 15,7 | 31,5 |
| join200 | 1 | 14 | 222.457 | 65,3–65,8 | 15,6 | 5,4 | 65,4–65,6 | 15,6 | 8,9 | 24,3 |
| box200 | 200 | 611 | 118.481 | 65,6 | 15,6 | 5,8 | 59,6–60,8 | 15,5–15,6 | 9,6 | 25,1 |
| boxjoin200 | 1 | 14 | 24.463 | 65,6 | 15,6 | 3,4 | 62,3–64,3 | 15,6 | 7,3 | 18,2 |
| box400 | 400 | 1212 | 237.589 | 65,3–66 | 15,6 | 10,2 | **41,8–55,9** | **30,5–30,6** | **21,9** | **42,4** |

(Zeilen fluxclick bis join200 aus Serie 1, box* und eine Kontrolle sep20 aus Serie 2: sep20 dort Quadro 4,7 / UHD 8,1
GPU-ms, also dieselbe Lage.)

**Einordnung**
- **≥ 20 Körper, realistisch (13–25 Körper, 51–86 Calls):** fps und p95 am Bildtakt; sep20 gegen join20 (72 gegen 15
  Calls) gleich, GPU-ms auf der UHD gleich (8,1). Zusammenfassen brächte hier nichts Messbares.
- **Preis eines Draw Calls** (box200/box400 gegen boxjoin200, Dreiecke dort auch weniger, also Obergrenze): Quadro
  ~4–6 µs, UHD ~4 µs bei 600 und ~12 µs bei 1200 Calls. Die Quadro hält den Takt auch bei 400 Körpern (1212 Calls),
  die UHD bis 200 Körper (611 Calls) und fällt bei 400 auf 42–56 fps, p95 30 ms.
- **Was die UHD bremst, sind Dreiecke:** screws25 (86 Calls, 841k Dreiecke) springt auf p95 30 ms, box200 (611 Calls,
  118k) nicht. Kleine Körper werden fein vernetzt: dieselbe Form hat getrennt 221k (20 Körper) bzw. 2,4 M (200 Körper)
  Dreiecke, verbunden 50k bzw. 222k; eine M3-Schraube ~35k. Vermutlich, weil SolidCraft die Sehne relativ zur
  Körpergröße wählt (`quality: 'standard'`; `solidcraft-cli --help`: „a chord of 2e-4 … of each body's size“; für den
  Spiegel-Export nicht geprüft).
- **Schwelle für einen Umbau:** ab ~300–400 Körpern (> 1000 Calls) auf integrierter Grafik. Dann reicht `BatchedMesh` nur
  für die Flächen nicht (−⅓ der Calls); Silhouette und Kanten müssten mit zusammengefasst werden.

Modelle (STEP + Skript), Generator `b16-models.mjs`, Messskript `b16-measure.ps1`, Tabellen-Skript `b16-table.mjs`,
Rohdaten und Fotos: `docs/ui-2027/.lokal/b16-messung/` (`serie/`, `quader/`, `modelle/`; nicht im Repo).

**Offen:** Software-Stufe (SwiftShader) nicht gemessen – dort ist jede Baugruppe dreiecksgebunden (Ausgangsbasis:
fluxclick 3 fps). Feinheit der Vernetzung kleiner Körper und Normteile (Sehne absolut statt relativ, oder gröber für
Normteile) wäre der größere Hebel für schwache Grafik – eigener Punkt, nicht B16. Öffnen wächst mit der Körperzahl
(sep200 29 s Quadro, 38 s UHD; SolidCraft-Import und Spiegel), nicht untersucht.

## Vernetzung kleiner Körper (nach B16)

Der Spiegel exportierte jeden Körper mit `quality: 'standard'`, einer Sehne von 2·10⁻⁴ **der Größe des Körpers**
(`solidcraft-cli commands --id file.export`): eine M3-Schraube (~13 mm) bekam 2,6 µm und 15 844 Dreiecke. Jetzt
liest `mirrorActiveDesign` vorher die Bounding-Boxen (`inspect.measure`, 200 Körper ~100 ms) und gibt je Körper
`chord` = 2·10⁻⁴ der Diagonale, **nie unter 0,01 mm** (`viewChords` in `main/solidcraft/mirror.ts`). Körper ab ~50 mm
bleiben wie vorher; die Schraube hat 4 378 Dreiecke (rund 30 Segmente am Umfang). Liefert die Messung nichts, bleibt
`quality: 'standard'`. Exporte zum Drucken (`EXPORT_QUALITY`) und Vorschauen (`actions.ts`, `dimensions.ts`) unverändert.

Gemessen 06.12.2026 15:30–15:47, gleicher Tag wie B16 (vorher = Serie B16), je 2 Läufe, sep200 4 Läufe:

| Modell | Dreiecke vorher → nachher | Quadro Öffnen s | UHD fps / p95 ms | UHD GPU-ms Drehen | UHD Öffnen s |
|---|---|---|---|---|---|
| screws25 | 841k → 249k | 9,9 → 8,1 | 61–63 / 30 → 65,6 / 15,6 | 10,7 → 8,1 | 15,4 → 6,8 |
| sep200 | 2,43 M → 570k | 28,5 → 11,5–18,5 | 62–65 / 15,6–30 → 59–60 / 15,5 | 15,7 → 10,5 | 38,4 → 13,3–14,5 |
| sep20 | 222k → 54k | 5,5 → 4,0 | 64–66 / 15,6 → 63–65 / 15,6 | 8,1 → 7,4 | 5,7 → 4,4 |

Quadro dreht in allen Zeilen weiter am Bildtakt (66 fps, p95 15,5 ms). **Auf der UHD hat sep200 jetzt je Lauf ein
einzelnes Bild von 440–515 ms (4 von 4) und 59–60 fps:** dieselbe Signatur hatte vor der Änderung schon box200 (611
Draw Calls, 118k Dreiecke: 424–454 ms, 60 fps) – sep200 ist nun ebenso leicht und damit wie box200 an den Draw Calls,
nicht mehr an den Dreiecken. Ursache des einen langen Bildes zu Beginn des Drehens bei ~600 Calls offen.

**Offen:** Optik der gröberen Kleinteile nur an Dreieckszahlen beurteilt (Manuel am PC); feine Verrundungen
(r ≈ 0,2 mm) bekommen bei 0,01 mm nur wenige Segmente; Vorschauen beim Ziehen exportieren weiter fein; das lange Bild
bei ~600 Draw Calls auf der UHD.

### Nachtrag SL-1: rundere Bohrungsränder (31.12.2026)

- *Ursache:* Der eckige Rand am Wandhalter kommt vom relativen Teil der Sehne, nicht vom Mindestwert: 2·10⁻⁴ von 123 mm
  sind rund 0,025 mm. Der geplante kleinere Mindestwert (0,003 mm) ändert dort nichts.
- *Verworfen:* Mindestwert 0,003 mm. screws25 kam auf 89k → 258k Dreiecke (2,9-fach), sep200 auf 232k → 845k (3,6-fach),
  vereinbart war höchstens das 1,5-Fache.
- *Lösung:* der relative Teil halbiert, 1·10⁻⁴, der Mindestwert bleibt 0,01 mm. Feiner werden nur Körper über 50 mm.
  `EXPORT_QUALITY` unverändert.
- *Dreiecke:* screws25 und sep200 gleich. Wandhalter 19k → 32k (1,67-fach), housing 87k → 131k (1,5-fach), hingedBox
  67k → 89k, sign 11k → 15k; eine Vase Ø 200 × 300 mm 23k → 44k (1,9-fach). Diese Zahlen und die von oben stammen aus
  `solidcraft-cli` (STL je Körper).
- *Öffnen* (alt/neu/neu/alt auf der UHD, je ein Lauf auf der Quadro): screws25 5,4–5,7 → 5,5–5,8 s, sep200 11,5–12,0 →
  11,6–11,8 s, housing 6,8–6,9 → 6,8–7,3 s, Wandhalter 3,1–3,2 → 3,3–3,5 s. Drehen auf beiden Karten am Bildtakt (p95 15,6 ms).
- *Bewertung* (blind A/B, 14 Bildpaare): In den vier Paaren „Bohrung/Senkung nah von hinten“ gewinnt die neue Fassung, schon
  in Originalgröße sichtbar (Treue 3 → 4). In den zehn übrigen, auch Bohrung nah von vorn, ist kein Unterschied zu sehen.
- *Offen:* Die kleinen Innenkreise bleiben vergrößert leicht eckig.

### Nachtrag SL-7: Aufwachbild auf der UHD, geschlossen (31.12.2026)

- Das langsame erste Bild nach Leerlauf (150–520 ms im Dezember) tritt nicht mehr auf: 11–27 ms in jeder UHD-Messung, so viel
  wie das Bild direkt danach. Eine eigene Probe mit 50 ms bis 4 s Ruhe zeigt dasselbe, 14–18 ms.
- Warum es verschwand, ist nicht belegt. Seit den alten Messungen wechselte Electron von 45.3.2 auf 45.6.1; der
  Intel-Treiber ist heute 32.0.101.7088, der damalige wurde nicht notiert. Kommt es wieder, zeigt die Probe über einen eigenen
  leeren WebGL-Kontext, ob die Karte oder das Zeichnen wartet.

### Nachtrag B4-1: UHD-Zeilen mit mehr Läufen (31.12.2026)

UHD 770, Stufe Automatisch, alle Läufe am selben Tag bei 66 Hz; Spalten wie „Messung nach B4“. Die drei Vorlagen mit vier
Läufen je zur Hälfte mit alter und neuer Sehne (SL-1).

| Modell | Läufe | fps | p95 ms | GPU-ms Drehen | Hover ms | Pick ms/Bew. | Pick max ms | Arbeit ms/Bew. |
|---|---|---|---|---|---|---|---|---|
| wallHolder | 4 | 66 | 15,6 | 4,4–4,6 | 11,4–17,4 | 0,2 | 0,3–0,4 | 15,1–22,5 |
| sign | 3 | 65,8–66 | 15,5–15,6 | 4,3–5,1 | 9,8–11,1 | 0,3–0,4 | 0,6–0,7 | 32,7–50,6 |
| housing | 4 | 65,8–66 | 15,6 | 6,8–7,8 | 11,7–21,7 | 0,3 | 1–1,3 | 22,8–26,9 |
| hingedBox | 4 | 65,6–66 | 15,5–15,6 | 6,1–6,5 | 10,7–14,5 | 0,4 | 0,6–0,8 | 46,6–55 |
| fluxclick | 3 | 65,8–66 | 15,6 | 5,5–5,6 | 10,2–11 | 0,4 | 0,7–1 | 29–36,9 |
| gross100k | 3 | 65,6–66 | 15,6 | 5,7 | 10,4–18,6 | 0,1 | 0,2–0,3 | 14,7–30,4 |
| gross500k | 1 | 65,8 | 15,6 | 8,5 | 12,2 | 0,1 | 0,4 | 26,9 |

- Alle Modelle drehen am Bildtakt; die alten Ausreißer (housing und gross500k, p95 bis 30 ms) traten nicht mehr auf.
- gross500k (STL, 500.000 Dreiecke) öffnete in zwei von drei Läufen nicht innerhalb von 5 Minuten, einmal nach 109 s: kein Fehler
  der App, der Messlauf beantwortete die Frage „Bauteil oder Scan?“ nicht (ab 5 MB, seit #858). Beantwortet öffnet die Datei in
  6,7 / 7,5 / 9,8 s (UHD, drei Läufe).

## Nachtrag W5 (Viewport-Bedienung)

- **B11 Messen:** Umschalter „Abstand | Winkel“ im Messpanel. Winkel = drei Klicks (Punkt, Scheitel, Punkt), Wert am
  Scheitel (0–180°, `angleOf`), Schenkel und Bogen (`angleArc`, 0,4 × kürzerer Schenkel) als **eine** Fat Line mit
  `segments` (ein Draw Call je Winkel), Beschriftung mit Kopieren/× zwischen den Schenkeln. Messungen bleiben nach
  dem Werkzeug stehen; weg mit dem × je Messung, „Alle löschen“ im Panel, Befehl `view.measureClear` („Messungen
  entfernen“, Befehlssuche und Kontextmenü der leeren Ansicht, Gruppe Analyse) und Esc-Stufe: Esc verwirft erst den
  letzten gesetzten Punkt, dann das Werkzeug, dann – nichts gewählt – die Messungen. Ein anderes Design leert sie.
  Präsentation, Bildschirmfoto und bewegte Teile zeigen sie nicht (wie bisher).
- **B9 Ansichten:** Speichern fragt den Namen („Ansicht N“ markiert vorbelegt, Enter speichert). Jede Ansicht bekommt
  ein Vorschaubild (112 × 72 WebP als Data-URL in `views.json`, Feld `thumbnail`, max. 60 kB, aus `takeShot` 1×
  verkleinert, erst nach dem Namen aufgenommen); Menü und Bearbeiten-Dialog zeigen es. Die Ansicht, an der die Kamera
  steht (Projektion und Darstellungsart gleich, Standort/Ziel innerhalb 1/1000 des Abstands, `sameView`), ist im Menü
  abgehakt. Ältere App-Versionen lesen eine Ansicht mit Bild nicht (Schema `strict`).
- **B13:** Präsentation schaltet das Fenster in Vollbild (`window:full-screen`) und beim Beenden zurück, egal wie sie
  endet; ein schon vorher volles Fenster bleibt voll. Die Titelleiste ist dann ausgeblendet (gemountet). Das
  E2E-Fenster neben den Bildschirmen wechselt nicht wirklich (es würde auf einen Bildschirm springen), es antwortet nur
  so. Raster, Ursprungsachsen, Skizzen, Schnittrahmen und Explosionslinien werden im Bildschirmfoto mit dem Faktor
  breiter (`useShotScale`).
- **B6:** Pfeiltasten führen auf einer Würfelfläche von der Mitte zu Kanten und Ecken (benannt „Ecke Oben, Vorne,
  Rechts“), Enter dreht dorthin, der Fokus leuchtet die Kante/Ecke auf allen Flächen; Ziehen am Würfel dreht die Ansicht.
  Wörter in der Werkzeugleiste, sobald die ganze Leiste damit passt (statt fest ab 64 rem); sie weichen vor dem ersten
  Werkzeug, das unter „Mehr“ wandert. Die Auswahl-Leiste geht bei einer bildfüllenden Auswahl an den unteren Rand statt
  über Leiste/Würfel. Auf einem gewählten Logo bietet das Kontextmenü keine Änderungen des Docks mehr an (das Dock zeigt
  dort die Logo-Steuerung). Gruppenüberschriften stehen schon in „Mehr“ (B6).
- **Messung** (06.12.2026, Quadro, `viewport-baseline.spec.ts`, je ein Lauf, vorher = `main` ee7c3482): fps 66/66,
  p95 15,5–15,6 ms, Draw Calls 15→14–15, 28,7→28,7, 17→17, GPU-ms 4,7–6,1 beidseitig – ohne Messungen kein neuer
  Dauer-Draw-Call (die Messebene rendert nichts). Rohdaten `.lokal/w5-messung/`.
- **Bewertung** (unabhängiger Subagent, Fotos `.lokal/w5-fotos/`, Runde 1 → 2): Messwerkzeug 3 → 3, Messungen
  stehen 3 → 3, Name-Dialog 4, Ansichten-Menü 4, Würfel-Ecke 3 → 3, Präsentation 4, Werkzeugleiste 4 → 2 → nach
  Fix (Wörter kamen nach Verkleinern nicht zurück) ~~nicht nachbewertet~~ (nachbewertet 08.12.2026, fahrplan.md
  „Werkzeugleiste und Projektmenü“: 4/4/4/4).

- **Reste W5** (06.12.2026): Messlabels stehen 12 px über der Linienmitte (Winkel: jenseits des Bogens) mit einem
  1,5-px-Zeiger in Messfarbe zur Linie bzw. Bogenmitte; Zeiger liegen unter allen Labels (eigene `Html`-Ebene). Labels,
  die sich überdecken würden, weichen im Bildraum den kürzesten Weg aus, seitlich oder nach oben, 6 px Abstand
  (`stackLabels`, ältere behalten ihren Platz, keines wird versteckt); Werte in `accent-text` wie im Zielbild. Benannte
  Ansichten merken sich die stehenden Messungen (`measurements`, optional) und setzen sie beim Aufruf; eine Ansicht von
  vorher ohne das Feld lässt die Messungen auf dem Bildschirm stehen. Die Markierung der Ansicht, an der die Kamera
  steht, gab es schon (`sameView`, oben). Bewertung (Subagent, `.lokal/w5rest-fotos/`): Messungen hell/dunkel Treue
  3 → 4, Klarheit 2 → 3, Dichte 3 → 4, Lesbarkeit 4 → 4; Ansichten-Menü Treue 3, Klarheit 4, Dichte 4, Lesbarkeit 5
  (Haken hinter dem Namen und gefüllte Tasten im Dunkeln sind der Menübaustein A3/A4, nicht geändert).

- **Winkelbogen** (B11-Rest aus W9, 07.12.2026): Der Bogen ist ein Kreisbogen auf dem Bildschirm zwischen den Schenkeln,
  wie man sie sieht (`screenArc`). Sein Radius ist 40 px, bei kurzen Schenkeln höchstens 0,4 × der kürzere, unter 18 px
  wird er ausgeblendet. Der 3D-Bogen in der Schenkelebene (`angleArc`) ist entfallen: Sah man die Ebene von der Seite,
  war er nur ein flacher Strich. An beiden Enden sitzt die Pfeilspitze der Bemaßungen (`Arrow` aus `DimensionLines`,
  9 px, in der Messfarbe). Sie hängt mit dem Bogen in einer Gruppe am Scheitel, die zur Kamera gedreht ist; Linie,
  Bogen und zwei Pfeile sind vier Draw Calls je Winkel statt einer. Das Winkel-Label steht 12 px jenseits der
  Bogenmitte, sein Zeiger beginnt am Bogenpunkt, der ihm am nächsten ist. `stackLabels` nimmt die Linien und Bögen
  aller Messungen als Hindernisse: Ein Label sitzt nicht auf ihnen, solange es eine Lage ohne gibt. Der Zeiger eines
  Abstands beginnt außerhalb jedes Bogens (`outOfCircle`). Die Statusleiste sagt „Klick: wählen“ / „Click: select“
  wie die übrigen Gesten. Bewertung (Subagent, Fotos `.lokal/bogen-fotos/`, nah/fern, Runde 1 → 2): Messgruppe
  3/3/2/4 (dunkel Lesbarkeit 3) → 4/3/3/4 (dunkel 4/3/3/3). Danach umgesetzt, nicht nachbewertet: Der Zeiger des
  Abstands läuft nicht mehr durch den Bogen, die Grenze fürs Ausblenden ist von 12 auf 18 px gestiegen.
- **Dreieck** (Schliff 1, 07.12.2026, fahrplan.md „Nachtrag Schliff 1“): Der Bogen bleibt 4 px innerhalb jeder anderen
  Messlinie, die durch den Winkel läuft (`arcInside`; bis 10 px Radius, unter 18 px ohne Pfeile). `stackLabels` setzt
  Winkel vor Abständen; jedes Label bevorzugt seine Seite (`toward`), der Zeiger eines Abstands beginnt auf dessen
  Linie unter dem Label (`along`). Bewertung Dreieck in der Startansicht 3/3/4/4 → 4/4/4/4.
- **Stapel am Rand** (B11, 07.12.2026): Viele Messungen nah beieinander am oberen oder unteren Ansichtsrand schoben ihre
  ausweichenden Labels aus der Ansicht oder unter Werkzeugleiste und ViewCube. Ursache: `stackLabels` kannte weder die
  Ansicht noch ihre Leisten (bewusste Abkürzung seit W5). Jetzt bekommt es die Ansichtsgröße und die Flächen der
  `data-view-overlay`-Leisten (`overlayRects` aus Dimensions.tsx, wie die Bemaßungslabels): Leisten zählen als Hindernis
  wie gesetzte Labels, Lagen außerhalb der Ansicht fallen weg, die Ränder der Ansicht kommen als Lagen hinzu. So weicht
  der Stapel in die Richtung mit Platz aus. Ist innen nichts frei, nimmt das Label die Lage innen, die am wenigsten
  überdeckt (Leisten mitgezählt), statt hinauszuwandern. Liegt der Ankerpunkt selbst außerhalb, geht das Label wie bisher
  mit. Zwei Folgen im ersten Versuch, behoben: Lagen bündig neben einer Leiste schoben im Dreieck das Abstands-Label über
  das Winkel-Label (Leisten liefern deshalb keine Lagen, sie sperren nur); und ohne den Ausweg nach oben sprang das letzte
  Label eines vollen Stapels für einen freien Zeiger an den unteren Rand. Eine Lage ohne Linie oder verdeckten Zeiger darf
  jetzt höchstens 2 × (Breite + Höhe) teurer sein als die nächste freie. Das Dreieck in der Startansicht steht
  unverändert (Labels und Zeiger pixelgleich vorher/nachher); dass dort der Winkel-Zeiger die Abstandslinie kreuzt,
  bleibt. Bewertung (unabhängiger Subagent, blind A/B, Fotos `.lokal/b11-stapel-fotos/`, Treue/Klarheit/Dichte/Lesbarkeit,
  vorher → nachher): Stapel oben 2/1/3/1 → 3/3/3/5, Stapel unten 3/2/4/2 → 4/4/3/4, Dreieck 4/4/5/5 → 4/4/5/5. Offen:
  ~~oben laufen bei sechs fast deckungsgleichen Messungen Zeiger als Doppelstrich hinter gestapelten Labels~~ (Zeiger im
  Stapel, unten); Messpunkte und Linien selbst liegen über den Panels; ~~das Achsenkreuz ist kein `data-view-overlay`
  und wird von einem Label verdeckt~~ (Zeiger im Stapel).
- **Zeiger im Stapel** (B11, 07.12.2026): Sechs fast deckungsgleiche Messungen bekamen je ein Label mit eigenem Zeiger;
  im Stapel mussten die Zeiger der äußeren Labels unter den inneren durch, und wo `stackLabels` keine freie Lage fand,
  liefen zwei davon als Doppelstrich nebeneinander. Ursache: Jedes Label suchte für sich einen Platz mit eigenem Zeiger,
  auch wenn seine Messung fast auf einer anderen lag. Jetzt wie ein CAD-Sammel-Callout: Liegen beide Enden einer Messung
  (`along`) höchstens eine Labelhöhe von denen einer schon gesetzten entfernt, stapelt sich ihr Label bündig über oder
  unter deren Label (linke Kanten in einer Flucht, 6 px Abstand, nächste freie Seite, möglichst nicht auf einer Linie)
  und zeichnet keinen eigenen Zeiger (`Placement.bundled`); der Stapel hängt am Zeiger des ersten. Nur der Anker allein
  zählt nicht: Im Dreieck liegen Winkel und Abstand an fast einem Punkt und sind zwei Messungen. Nebenbei:
  `stackLabels` verwarf eine Lage genau einen Abstand neben einem Label wegen Rundungsrauschen (jetzt 1e-6 Spielraum).
  Das Achsenkreuz unten links meldet ein leeres 100-px-Feld mit `data-view-overlay` (Viewer.tsx, aus `triadMargin`),
  Labels weichen ihm aus. Dreieck pixelgleich vorher/nachher (Fotos hell und dunkel, Label- und Zeigerlagen gleich).
  Bewertung (unabhängiger Subagent, blind A/B, Fotos `.lokal/b11-zeiger-fotos/`, Treue/Klarheit/Dichte/Lesbarkeit,
  vorher → nachher): Stapel oben 2/2/2/3 → 4/4/4/5, Stapel unten 1/2/1/3 → 4/4/4/5, Dreieck 3/3/4/4 → 3/3/4/4
  (byteidentisch; derselbe Stand bekam in der Runde davor 4/4/5/5). Offen: ~~welche Zeile des Stapels zu welcher der fast
  gleichen Messungen gehört, sieht man nur am Wert~~; ~~dunkel wirkt der eine Zeiger am Ansatz an der Linie verdickt
  (Halo)~~ (beides Zuordnung im Sammel-Callout); im Dreieck kreuzt der Winkel-Zeiger weiter die Abstandslinie.
- **Zuordnung im Sammel-Callout** (B11, 08.12.2026): Im Stapel fast gleicher Messungen zeigte nur der Wert, welche Zeile zu
  welcher Messung gehört, und der eine Zeiger wirkte am Ansatz verdickt. Ursachen: Labels und Messlinien hatten keinen
  gemeinsamen Hover-Zustand; der Halo des Zeigers (`box-shadow` mit Spread) lag auch um dessen Enden und damit als Kappe
  über der Messlinie. Lösung (`MeasureTool.tsx`): Überfahren oder Fokus eines Labels hebt seine Messung hervor – Linie
  bzw. Bogen 3,5 statt 2 px über den anderen, beide End-Marken in der Messfarbe gefüllt und obenauf, Label-Rand in der
  Akzentfarbe. Das ist die Vorhervorhebung, mit der Fusion, Onshape und SolidWorks Bemaßung und Geometrie verbinden; feste
  Index-Marken an Linie und Zeile gibt es dort für Messungen nicht, sie würden den dichten Stapel zusätzlich füllen. In
  Ruhe kostet das nichts (nur ein React-Zustand, kein Bild ohne Wechsel). Der Halo des Zeigers liegt nur noch an seinen
  Längsseiten (zwei Schatten ohne Spread); kreuzt er eine Linie, unterbricht er sie sauber wie eine Überführung. Die
  umgekehrte Richtung (Linie überfahren → Label) fehlt: Linien und End-Marken nehmen keine Zeigerereignisse an, damit sie
  beim Messen das Picking nicht stören. Bewertung (unabhängiger Subagent, blind A/B, Fotos `.lokal/b11-callout-fotos/`
  samt Hover über der dritten Stapelzeile, Treue/Klarheit/Dichte/Lesbarkeit, vorher → nachher): Stapel oben 3/2/3/4 →
  4/4/3/4, Stapel unten 3/2/3/4 → 4/4/3/4, Dreieck 4/3/4/4 → 4/3/4/4. Offen: ~~Dichte bleibt 3 – zwölf überlappende
  End-Marken je Stapel wirken als schwere Perlenkette, dunkel als schwarze Scheiben (derselbe Ruhestand bekam in der
  Runde zu #743 Dichte 4)~~; End-Marken ~~liegen über der Werkzeugleiste bzw.~~ werden am Ansichtsrand abgeschnitten (siehe
  Stapel am Rand; beides End-Marken); im Ruhebild ist die Zuordnung weiter nur am Wert zu sehen; im Dreieck kreuzt der Winkel-Zeiger die
  Abstandslinie (Klarheit 3) – das liegt an der Geometrie: das Label gehört in den Winkel, der Abstand schließt das
  Dreieck dicht über dem Bogen, jeder Zeiger von dort nach außen quert ihn; hinter dem Scheitel läse es sich als
  Außenwinkel.
- **End-Marken** (B11, 08.12.2026): Im Stapel fast gleicher Messungen lagen zwölf runde Plaketten (Fang-Symbol in
  `size-icon`, Fläche `surface-raised`) überlappend an den Linienenden – eine schwere Perlenkette, dunkel schwarze
  Scheiben; dazu lagen sie über der Werkzeugleiste. Ursache: Fertige Messungen trugen dieselbe Marke wie der Fang beim
  Setzen, mit `zIndexRange` über den Leisten. Lösung (`SnapMark` in `MeasureTool.tsx`): Die Enden einer fertigen
  Messung sind in Ruhe ein 8-px-Punkt in der Messfarbe mit 1,5-px-Halo, wie Fusion und Onshape Messpunkte zeigen, und
  liegen unter den Leisten (`zIndexRange` 0 wie die Befund-Marken). Das Fang-Symbol bleibt beim Setzen (Zeiger,
  gesetzte Punkte) und erscheint als gefüllte Plakette über allem, solange das Label der Messung überfahren oder
  fokussiert ist (#750). Kein neues Bild in Ruhe (nur andere DOM-Marke). Bewertung (unabhängiger Subagent,
  blind A/B, Fotos `.lokal/b11-marken-fotos/` samt Hover über der dritten Stapelzeile, Treue/Klarheit/Dichte/Lesbarkeit,
  vorher → nachher): Stapel oben 3/2/2/4 → 3/3/4/4, Stapel unten 3/3/2/4 → 3/3/4/4, Dreieck 4/4/3/4 → 4/4/4/4 (der Bogen
  am Scheitel jetzt frei); Hover in beiden Ständen klar. Offen: Treue und Klarheit im Stapel bleiben 3 – welches
  Punktpaar zu welcher Zeile gehört, zeigt nur der Hover, und die hervorgehobene Linie geht im Bündel unter; Endpunkte
  unter der Werkzeugleiste sind verdeckt, am unteren Ansichtsrand abgeschnitten.
- **Sammel-Callout als eine Karte** (B11, 11.12.2026): Die Zeilen eines Stapels fast gleicher Messungen lagen mit 6 px
  Abstand als sechs getrennte Plaketten (Dichte 2). Jetzt liegen sie 2 px auseinander (`JOIN_GAP` in `labelLayout.ts`),
  der Stapel liest sich als eine Karte aus Zeilen; Abstand zu allem anderen bleibt 6 px. Bewertung (Subagent, Fotos
  `.lokal/b11-2026-12-11/`, T/K/L/D hell, vorher → nachher): Stapel oben 3/2/4/2 → 4/3/4/3, Stapel unten 3/2/4/2 → 4/3/4/4,
  Hover 3/3/4/2 → 4/4/4/4, Dreieck 4/3/4/3 → 5/3/4/4; Gegenprobe ohne Messung unverändert. Belegt, nicht geändert: Der
  Hinweis „Camera follows changes“ (Tooltip) liegt über allen Messungen; End-Marken in Ruhe liegen unter den Leisten
  (`zIndexRange` 0, #752), die Dichte der zwölf Marken wird nicht mehr bemängelt. Offen: Dreieck-Klarheit 3 (Winkel-Zeiger
  quert die Abstandslinie, geometrisch nicht zu vermeiden ohne Label auf dem Bogen); im Stapel am oberen Rand hängt die
  erste Zeile allein über der Linie, die übrigen fünf darunter (bräuchte gruppenweise Platzsuche); Zuordnung Linie → Zeile
  in Ruhe nur am Wert (bräuchte ein Sammel-Callout mit Zahl statt Zeilen); dunkel Home/Kamera-folgt im Würfel blass auf
  hellem Grund (Würfel, nicht B11).
- **Winkel-Label auf dem Bogen** (B11, 12.12.2026): Der Wert sitzt mittig auf dem Bogen und unterbricht ihn wie eine
  CAD-Winkelbemaßung, ohne Zeiger – wenn beide Schenkel samt Pfeilspitzen frei bleiben und keine andere Linie den Bogen
  einzwängt (`arcInside`); sonst wie bisher jenseits des Bogens. Blind (A/B, Treue/Klarheit/Dichte/Lesbarkeit): einzelner
  Winkel 3/4/4/5 → 5/5/5/4. Bewusst offen: im Dreieck (Winkel und Abstand auf denselben Punkten) liegen zwischen Scheitel
  und Abstand 22 px, das Label passt dort nicht auf den Bogen; mit vollem Bogen darüber kreuzte er die Abstandslinie
  (4/3/3/4 gegen 3/4/4/4 des bisherigen Stands, der deshalb bleibt). Kopieren und × bewertet der Gutachter dunkel als gut
  lesbar, daran ist nichts geändert.
- **Stapel als eine Karte platziert** (B11, 12.12.2026): Die Zeilen suchten ihren Platz einzeln; hatte über den Linien nur
  eine Platz, stand sie allein oben und die übrigen darunter. `stackLabels` setzt Labels fast gleicher Messungen jetzt
  als eine Karte (Zeilen in der Lage ihrer Messungen) mit einem Zeiger an der Zeile neben den Linien. Blind (A/B,
  Treue/Klarheit/Dichte/Lesbarkeit): Stapel mit geteilter Lage 3/3/4/5 → 4/4/4/5, Stapel oben und unten unverändert
  4/4/4/5. Offen: In Ruhe zeigt weiter nur der Wert (und beim Überfahren die Hervorhebung), welche Zeile zu welcher der
  deckungsgleichen Linien gehört.

**Offen:** ~~keine 90°-Pfeile am Würfel; Flächenbeschriftungen des Würfels (iTwin) wirken wie Aufkleber, „Top“ steht
gedreht~~ (Nachtrag B6-Würfel); Gruppenüberschriften in der Leiste selbst fehlen (bräuchten eine zweite Zeile wie das Zielbild); Messlabels
mit dauernd sichtbaren Knöpfen; ~~ein nach oben ausgewichenes Label führt seinen Zeiger unter dem darunter durch (dort
zwei fast parallele Striche; Abhilfe: Lagen verwerfen, deren Zeiger unter einem Label läge)~~ (Zeiger im Stapel); ~~ein hoher Stapel
ausweichender Messlabels wächst aus der Ansicht~~ (Stapel am Rand, oben); kein Fang auf
Kanten-Endpunkte; echtes Vollbild (Fensterknöpfe weg?) nicht im E2E geprüft, nur
mit Ersatzantwort – am PC von Hand prüfen; Präsentationshinweis klein.

## Nachtrag W6 (Viewport-Optik)

- **B7 Darstellungsarten** (`V/lineLook.ts`): „Verdeckte Kanten“ ist eine Linienzeichnung auf ungeschatteten, fast
  weißen Flächen (`--cs-viewer-paper`, ohne Umgebungsverdeckung); Striche der verdeckten Kanten in CSS-Pixeln
  (6/4 px, `dashScale` folgt dem Zoom). Drahtmodell mit Tiefenstaffelung (hintere Linien bis 60 % zum Hintergrund)
  und eigener Linienfarbe `--cs-viewer-wire` (dunkel waren die Kantenfarbe-Linien auf dem Hintergrund unsichtbar).
- **B10 Schnitt:** Schraffur in der Ebene statt auf dem Bildschirm (schwimmt beim Drehen nicht mehr), Abstand
  Radius/35, so gerichtet, dass die Startansicht 45° bzw. 135° sieht; zu dichte Linien gehen in ihren Mittelton über.
  Ebenenmarken nur über der weggeschnittenen Ecke und auf die Ausdehnung der Körper in der Ebene begrenzt; die Griffe
  mehrerer Ebenen stehen je in der weggeschnittenen Ecke (`handlePoint`).
- **B12:** Auflageflächen in Drucklage grün (`--cs-viewer-bed-contact`, Legende „Liegt auf dem Druckbett“), ihr Rand als
  Linie, weil die Fläche meist von der Kamera wegschaut.
- **A17 Nummern:** Befunde mit Ort tragen in der Druckprüfung eine Nummer statt des Warnzeichens; dieselbe Nummer steht
  als Marke am Modell, solange das Popover offen oder die Druckbarkeit an ist (`markPoint`: Ecke der Befundflächen
  nächst ihrer Mitte). Marken liegen unter den Panels der Ansicht.
- **A18 Versionen:** Strg+H öffnet die Versionen; im Vergleich hat ein geänderter, neuer oder verschobener Körper „Am
  Modell zeigen“ (wie in der Druckprüfung): der Dialog schließt, die Kamera rahmt die Stelle aus der jetzigen
  Blickrichtung, die Flächen um die Stelle leuchten 6 s wie die eines Arbeitsschritts (`versionPlaces.ts`).
- **Messung** (06.12.2026, `viewport-baseline.spec.ts`, Ausgewogen, je ein Lauf, alt = `main` 81424bf1 direkt vor neu,
  Modelle wallHolder, hingedBox, fluxclick, knot-100k/-500k): fps 63–66 und p95 15,5–15,6 ms in allen Arten auf
  Quadro und UHD 770 beidseitig, Draw Calls gleich. GPU-ms beim Drehen: verdeckte Kanten 10–50 % weniger (keine
  Umgebungsverdeckung mehr), Drahtmodell Quadro +0,3–0,5 ms (Tiefenstaffelung), UHD ±0,6 ms, Schnitt und
  „Schattiert mit Kanten“ im Rauschen. Rohdaten `.lokal/w6-messung/`.
- **Bewertung** (unabhängiger Subagent, Fotos `.lokal/w6-fotos/`, Runde 1 → 2, Treue/Klarheit/Dichte/Lesbarkeit):
  verdeckte Kanten 4/4/4/4 → 4/4/4/4, Draht 3/2/4/1 → 4/4/4/4, Schnitt eine Ebene 4/3/4/4 → 3/4/4/4, zwei Ebenen
  3/3/3/4 → 3/3/3/3, Druckbarkeit 2/2/4/3 → 4/4/4/4, Prüfung 3/4/4/4 → 3/2/3/4, Versionen-Knopf 3/3/4/3 → 4/4/3/4,
  Version gezeigt 2/2/3/3 → 3/2/3/3. Widerspruch: Runde 1 wollte die Marke nicht über der Legende, Runde 2 vermisst sie
  unter dem Prüf-Popover – dort lag sie schon in Runde 1 verdeckt (Lage des Popovers, vor W6).

**Offen:** ~~Prüf-Popover verdeckt die Marken, die es nennt~~ (W6b); „Am Modell zeigen“ färbt ganze Flächen
(Hausverhalten der Schritt-Hervorhebung), ~~ohne Hinweis im Bild und ohne getrennte Farben für hinzugefügt/entfernt~~
(W6b); ~~Ebenenmarke orange wie die Kappe, dunkel noch kräftig, ihre Kontur vor dem Körper liest sich wie eine Kante;
Griffe mehrerer Ebenen gleich gefärbt~~ (W6b); Teil nicht in Drucklage gezeigt (B12).

**Nachtrag W6b** (Reste von W6):

- **Marken frei vom Prüf-Popover** (`FindingMarks`, `clearShift` in `V/markPoint.ts`): das Popover hängt weiter am Chip
  (Vorgabe A17). Liegt eine genannte Marke darunter, verschiebt die Ansicht beim Öffnen und nach jedem Kamerahalt
  (`sleep`, etwa nach „Am Modell zeigen“) nur seitlich, ohne Drehen und Zoomen: die Marken gehen auf dem kürzesten Weg
  in den freien Streifen links, rechts, unter oder über dem Popover (mindestens 120 px breit, 36 px Abstand). Ein
  Zurückschieben beim Schließen gibt es nicht, wie bei „Am Modell zeigen“.
- **Ebenenmarke blau** (`--cs-viewer-section-plane` = `--cs-color-accent`, wie das Zielbild): Fläche, Rand und Griff;
  der Rand dunkel 0,55 statt 0,6 deckend. Mit mehreren Ebenen trägt jeder Griff seine Nummer als gefüllte Marke
  (`PlaneNumber`), dieselbe steht vor „Ebene n“ im Schnitt-Panel.
- **Version am Modell:** `changedPlaces` teilt die Flächen nach der nächsten Stelle in dazu und weg (eine Fläche an
  beiden zählt als dazu); weggenommenes Material leuchtet in `--cs-viewer-removed` (= `--cs-viewer-misfit`). Oben links
  steht dazu eine Legende „Seit „Name““ mit den vorhandenen Seiten, solange die Flächen leuchten.
- **Bewertung** (unabhängiger Subagent, Fotos `.lokal/w6b-fotos/`, Runde 1 → 2, Treue/Klarheit/Dichte/Lesbarkeit):
  Prüfung 3/3/3/4 → 3/3/4/4, Schnitt eine Ebene 4/4/4/4 (dunkel Lesbarkeit 3) → 4/4/4/3 hell, 4/4/4/4 dunkel, zwei
  Ebenen 4/3/4/4 (dunkel 3) → 4/4/4/4, zwei Ebenen gedreht/verdeckte Kanten 4/3/3/3 (dunkel 2) → 4/3/3/4, Version
  3/3/3/4 → 3/3/3/3 hell, 3/3/3/4 dunkel. Nach Runde 2 Text „weggenommen“ zu „an diesen Flächen weggenommen“ geändert
  (nicht nachbewertet). Bewusst nicht übernommen: hellere Ebenenfüllung (0,15 färbte die Kappe rosa), eigene
  Vergleichsfarben wie Grün/Magenta (keine Fremdfarben; Rot = misfit), Teil in den freien Bereich einpassen/zoomen.

**Offen (W6b):** Mit offenem Popover kann das Teil rechts angeschnitten sein (nur verschoben, nicht eingepasst); die
~~Nummer am Griff kann gedreht nahe am anderen Griff stehen~~ (Nachtrag B10-Reste) und geht in verdeckten Kanten etwas unter; die Rahmung beim
Zeigen einer Version folgt den Stellen, nicht den ganzen eingefärbten Flächen; Rot für „weg“ teilt die Farbe mit
„Stütze nötig“ der Druckbarkeit.

## Nachtrag Start der Ansicht unter Software-GL (nach #749)

Folge zu #748/#749 (Startseiten-Bild wartet per `gpuIdle()`/`fenceSync` auf freie GPU): Was blockierte die Ansicht
selbst nach dem Start?

- **Ursache, gemessen** (08.12.2026, SwiftShader, Muster-Teil des Test-SolidCraft, lange Tasks des Renderers ab dem
  Verbinden; CPU-Profil und Chromium-Trace über CDP): Nicht das WebGL selbst kostet, sondern das Warten darauf. Jeder
  synchrone GL-Aufruf des Renderers (Kontext anlegen, `GetString`, Erweiterungen, Link-Status) wartet, bis der
  GPU-Prozess mit dem laufenden Fensterbild fertig ist. Dessen `WindowSurfaceVk::present` dauert unter SwiftShader
  20–600 ms, in den ersten 3 s sind es 18 Stück, zusammen 1,5 s. Der Renderer wartete im Trace 0,93 s: Kontext 321,
  `GetString` 213, Link-Status 135, Erweiterungen 126, `CheckFramebufferStatus` 64 und Bild-Readback 71 ms. Die Tasks
  beim Öffnen: der Kontext von `readGraphics` 415–452 ms (davon 295 ms Warten auf ein 294-ms-Present), der Kontext der
  Ansicht 230–320 ms, die Druckprüfung (reines JS) 280–290 ms, das Umgebungslicht etwa 70 ms.
  **Beleg:** Derselbe `readGraphics`-Kontext kostet beim Laden des Renderers, wenn die GPU noch nichts zu tun hat, 3–4 ms,
  unter Last 4–22 ms. Auf der GPU sind es 3–4 statt 68–157 ms.
- **Änderung:** `main.tsx` ruft `readGraphics()` beim Laden auf, bevor React rendert. Die Ansicht findet die
  Grafikangaben dann fertig vor, das Startseiten-Bild zeichnet weiter in diesem Kontext. `usePrintCheck.ts` wartet nach
  den 250 ms Ruhe zusätzlich auf eine Leerlaufzeit, höchstens 1 s (`requestIdleCallback`). Ohne das lief die Prüfung
  unter Last vor dem Kontext der Ansicht, denn r3f legt ihn erst nach dem nächsten Frame an, und der wartet unter
  SwiftShader auf die GPU. Die Ansicht kam dann um die Dauer der Prüfung später, und das Startseiten-Bild fiel mitten in
  ihre ersten Frames: Es wartete 1,8–2,0 s, in 5 von 8 Läufen mit 2+2 Apps. Belegt ist das mit vier Profilen: Die
  Prüfung lief 4 von 4 Mal vor `createRenderer`, mit Leerlauf 4 von 4 Mal danach.
- **Messung** (alt = `main` a59cc044 im zweiten Worktree, Summe und längster der langen Tasks vom Verbinden bis +9 s,
  Median [Spanne]):

  | Lauf | Summe alt → neu (ms) | längster alt → neu (ms) |
  |---|---|---|
  | Software, nacheinander, 5 + 5 abwechselnd | 1614 [1580–1629] → 1246 [1231–1299] | 480 [466–501] → 282 [275–429] |
  | GPU (Quadro), nacheinander, 3 + 3 | 1522 [1476–1530] → 1364 [1353–1373] | 345 → 336 |
  | Software, 2 + 2 Apps gleichzeitig, 4 Runden | 3211 [2356–3338] → 2479 [1974–2718] | 861 [574–965] → 780 [444–918] |
  | Software, 3 + 3 Apps gleichzeitig, 3 Runden | 4276 [2824–4760] → 4016 [2457–6512] | 1168 [752–1601] → 1166 [766–1928] |

  Der Kontext der Ansicht entsteht nacheinander gemessen etwa 0,1 s später, bei 1,1 statt 1,0 s, weil die Prüfung nun
  in die Wartezeit auf den Frame fällt. Mit 2+2 Apps entsteht er früher, bei 1,3–1,7 statt 1,5–1,9 s.
  `viewport-baseline` (GPU, wallHolder, je ein Lauf): Ruhebild 7,3 → 7,1 ms, 65 → 66 fps, p95 15,6 ms gleich.
- **Bild:** byteidentisch. Ansicht und Startseiten-Bild ergeben unter Software 8 von 8 Mal denselben Hash wie alt, auf der
  GPU 6 von 6 Mal. Ein alter GPU-Lauf, der erste nach dem Umschalten, wich selbst ab. Das Baseline-Bild ist ebenfalls
  gleich.
- **Rohdaten:** `.lokal/startup-view/` mit Spec, A/B-Skripten, `runs.jsonl`, Trace und Auswertung.

**Offen:** Der Kontext der Ansicht kostet beim Öffnen unter Software weiter 0,2–0,45 s Warten auf die GPU, unter Last
0,4–1 s. Ihn früher anzulegen hieße, den Canvas ohne Modell zu halten (r3f legt den Kontext erst nach dem Messen an),
ein größerer Umbau. Mit 3+3 gleichzeitig startenden Apps zeichnete das Startseiten-Bild in 3 von 9 Läufen mitten in
die ersten Frames der Ansicht und wartete 1,35–1,4 s, vorher in 0 von 9. Der Grund: Das erste Bild kommt vor dem
Prüfergebnis, und `gpuIdle()` erkennt nur eine Pause zwischen zwei GPU-Schüben. Eine strengere Bedingung, nämlich eine
Marke spätestens beim zweiten Blick erreicht, half nicht: Mit 2+2 Apps ohne Leerlauf-Prüfung lag die Summe bei 4,8 s und der längste Task bei 1,7–2,0 s. ~~Die
Druckprüfung selbst blockiert als reines JS 0,2–0,3 s, unter Last bis 1,3 s, das wäre ein Fall für einen Worker.~~
(Nachtrag Druckprüfung im Worker) Auf
der GPU kostet der erste Frame der Ansicht 335–345 ms in einem Task, vermutlich Shader samt Nachbearbeitung (nicht untersucht), unverändert.

## Nachtrag Druckprüfung im Worker (nach #753)

Folge zum Offen-Punkt oben: Die Druckprüfung blockierte als reines JS den Renderer, und nach #753 kam in der CI einmal
ein Klick auf `joints-play` nicht an, vermutlich weil die Prüfung gerade lief.

- **Was teuer ist** (Node, `cable-clip`, 12 120 Dreiecke): `checkPrint` 200–235 ms, `withDesign` 14–26 ms,
  `buildViewerModel` samt BVH 6–16 ms. Die Prüfung braucht keinen SolidCraft- oder IPC-Aufruf, nur die Netze. Die
  SolidCraft-Messungen (Abstände, Gelenke) laufen wie bisher danach im Renderer und warten dort nur auf IPC.
- **Änderung:** `print/checkBodies.ts` packt die Körper als reine Daten (die Puffer, die `buildViewerModel` bekommt,
  plus Flächentabelle) und rechnet `checkPrint`, `withDesign` und `measuresOf`. `workers/printCheck.worker.ts` ruft das
  nur auf, wie `nest.worker.ts`. Der Worker baut jedes Modell mit `buildViewerModel` aus denselben Puffern nach und
  prüft damit, was die Ansicht zeigt. `usePrintCheck.ts` schickt die Anfrage und rechnet mit der Antwort weiter wie
  bisher. Den Worker legt der Hook schon beim Einhängen an: Sonst kostete das Laden seines Codes (960 kB) die erste
  Prüfung beim Start 0,8–1,3 s statt 0,3–0,7 s. Eine Prüfung, die eine neue Revision überholt, beendet den Worker,
  damit die nächste nicht dahinter wartet. Ein neuer Worker wird gleich angelegt, und das veraltete Ergebnis wird
  verworfen. Wirft die Prüfung oder lädt der Worker nicht, meldet die Ampel wie vorher „Check failed“. Beides habe ich
  mit einem absichtlich werfenden Build im E2E nachgeprüft. Das Warten auf eine Leerlaufzeit aus #753 bleibt, es hält
  nur noch das Kopieren der Puffer und die CPU des Workers aus dem Start der Ansicht heraus.
- **Gleichheit:** `test/checkBodies.test.ts` vergleicht für `cable-clip` und alle sechs Vorlagen den Weg über
  `structuredClone`, also das, was `postMessage` übergibt, mit dem direkten Aufruf. Verglichen werden Befunde samt
  Flächen sowie die Maße. Dazu kommt ein Fall mit Dünnwand-Befund (Düse 2 mm), der über Strahlen durch den
  nachgebauten BVH gefunden wird.
- **Messung** (08.12.2026, alt = `main` fdf6c116 im zweiten Worktree, abwechselnd, Median [Spanne]):

  | Lauf | alt | neu |
  |---|---|---|
  | Neue Revision, Software, 12 je Seite: lange Tasks je Revision (ms) | 370 [269–720] | 0 [0–118] |
  | dto., längster Task (ms) | 370 [269–591] | 0 [0–65] |
  | dto., Änderung bis Ampel (ms) | 778 [633–1036] | 849 [702–1058] |
  | Neue Revision, GPU (Quadro), 12 je Seite: lange Tasks je Revision (ms) | 372 [226–452] | 0 [0–0] |
  | dto., Änderung bis Ampel (ms) | 721 [561–823] | 685 [525–804] |
  | Start, Software, 5 + 5: Summe / längster Task (ms) | 1310 [1239–1703] / 297 [283–604] | 1206 [1163–1598] / 493 [444–656] |
  | Start, GPU, 3 + 3: Summe / längster Task (ms) | 1908 [1370–2132] / 428 [339–493] | 1527 [1376–1717] / 423 [394–559] |

  „Neue Revision“ heißt: 4 s nach dem Start, dann sechs `fake.change()` im Abstand von 2,5 s, und gezählt werden die
  langen Tasks bis 2,5 s nach jeder Änderung. Der alte Task war jedes Mal die Prüfung. Ein früherer Softwarelauf ohne
  Vorladen des Workers, bei ruhigerem Rechner, ergab 199 [157–402] → 0 ms und bis zur Ampel 532 → 668 ms.
  Beim Start unter Software verschwindet der Prüf-Task (283–399 ms). Dafür wartet der Kontext der Ansicht jetzt
  409–613 statt 213–317 ms auf die GPU. Die Prüfung hatte diese Wartezeit bisher gefüllt. Fertig ist der Kontext
  gleich früh, bei 1,31–1,75 s statt 1,33–1,66 s. Der längste Task beim Start ist deshalb jetzt dieses Warten, nicht
  mehr die Prüfung.
  Mit 3 + 3 gleichzeitig startenden Apps (3 Runden) zeigt sich kein Unterschied: Summe 6819 → 6958 ms, längster Task
  2216 → 2606 ms bei Spannen von 4,2–7,5 s bzw. 1,4–3,2 s. Der Rechner war in diesen Läufen zusätzlich belastet,
  Modell sichtbar nach 1–2,7 s statt 0,55 s.
- **E2E gegen den Build:** Ampel, „still measures“, Material, Toleranz-Assistent, Material aus dem Katalog: 5/5. „one
  click plays the joints …“: 3/3 und 1/1.
- **Rohdaten:** `.lokal/print-check-worker/` mit Spec für den Revisionslauf, A/B-Skripten, `runs.jsonl`, `steady.jsonl`
  und einem CPU-Profil.

**Offen:** Ein ohne Vorladen gemessener Softwarelauf zeigte unter Last einmal das Startseiten-Bild mitten in den
ersten Frames der Ansicht (`renderThumbnail` 1,3 s). Das ist der `gpuIdle()`-Punkt oben: Das Bild wartet 800 ms nach dem
Prüfergebnis, und kommt das später, fällt es eher in die Frames. Mit Vorladen kam das in 5 von 5 Läufen nicht vor.
Für die erste Prüfung nach dem Start rechnet der Worker kalt, 0,3–0,7 s statt 0,28–0,4 s im Hauptthread. Die Ampel
kommt beim Start also bis zu 0,3 s später. Linux/xvfb nicht gemessen.

**Nachtrag CI-Rot an #755** (Linux, xvfb, SwiftShader, 1280 px; zwei Tests 2 von 2 rot):
- *„one click plays the joints …“:* Der Klick erreichte `joints-play` (fokussiert), drückte ihn aber nicht. Nach dem
  Modell versteckt die Werkzeugleiste, was nicht passt, und tat das ein Werkzeug je Frame. Lokal bei 1280 × 720
  wanderte `joints-play` dabei über 4–5 Frames: x 717 → 685 → 653 → 612 → 622. Unter Software-GL dauert das
  Sekunden, und die CPU des Workers auf dem knappen Runner zieht es weiter in die Länge. Vorher hielt die Prüfung im
  Renderer den Klick des Tests so lange auf, bis die Leiste stand. Jetzt landet der Klick in der Bewegung, und Drücken
  und Loslassen treffen verschiedene Stellen. Im CI-Log fällt der Messaufruf nach dem Prüfergebnis auf das Ende des
  2,6 s langen Klicks. **Fix:** `useOverflow` (ViewTools.tsx) versteckt jetzt so viele Werkzeuge auf einmal, wie der
  Platz verlangt, und rechnet dabei mit der kleinsten Lücke. Jetzt steht die Leiste in einem Schritt (Probe 3 von 3:
  gleich bei 622, Endzustand wie vorher 5 versteckt).
- *„the main view has no WCAG 2.2 AA violations …“:* Nachgestellt mit einem um 4 s verzögerten Worker: axe meldet
  `Export` mit 3,34:1 (#8d8d86). Das ist die 120-ms-Farbblende vom gesperrten zum freien Knopf, als das Modell kam.
  1,5 s später ist der Kontrast in Ordnung. Bisher lief axe erst nach der Prüfung im Renderer und damit nach der
  Blende. `prefers-reduced-motion` hält eine schon laufende Transition nicht an. **Fix:** `axeAtRest` wartet auf das
  Ende aller endlichen Animationen.
  Lokal ließ sich das Rot nicht nachstellen. Versucht wurde es mit 1 und 2 CPUs, 6-fach gedrosseltem Renderer und einem
  um 0–3 s verzögerten Worker. Die Ursache ist deshalb aus Probe und CI-Zeitachse geschlossen, nicht im Rot gesehen.
- **Tests:** Beide Tests liefen mit 2 CPUs (Affinität) bei 1280 × 720 3 von 3 grün, der axe-Test mit verzögertem Worker
  4 von 4 grün, ohne Fix 1 von 1 rot.
  Zusammen mit Druckprüfungs-Specs, „More“-Leiste bei 1024 px, Titel- und Statusleiste bei 1024 × 640: 10 von 10.

## Nachtrag B6-Würfel (08.12.2026)

- **90°-Pfeile** (`V/ViewCube.tsx`): Schaut die Ansicht gerade auf eine Fläche (`faceOn`, `V/navCube.ts`) und liegt der
  Zeiger auf dem Würfel, stehen im Rand um ihn vier Dreiecke zu den Nachbarflächen und oben links/rechts zwei gebogene
  Pfeile (Tabler `IconCaret*Filled`, `IconRotate`, `IconRotateClockwise`), wie bei Fusion 360. Ein Dreieck dreht zur
  Fläche, die auf dem Bildschirm dort liegt (`neighbour`: die Weltachse nächst Bildschirm-oben/-rechts), über `look` wie
  ein Klick auf die Fläche. Die Pfeile drehen die Ansicht um die Blickachse, das Modell im bzw. gegen den Uhrzeigersinn:
  `camera.up` wird über 300 ms um die Blickachse gedreht (`applyCameraUp`, unter „Bewegung reduzieren“ sofort). Die
  Bahn dreht danach um das gekippte Oben. Würfelflächen, Standardansichten, Home, gespeicherte Ansichten und der
  Überblick der Bewegung stellen die Kamera vorher wieder aufrecht (`upright`: Z oben, ohne Sprung der Lage; die
  Drehung ins Ziel gleitet wie bisher). Ein Wechsel der Projektion baut eine neue Kamera und steht damit ebenfalls
  aufrecht. Per Tastatur erscheinen alle sechs, sobald eines den Fokus hat; der Fokus einer angeklickten, weggedrehten
  Fläche zeigt sie nicht. Namen „Zur Fläche darüber/darunter/links/rechts“, „Um 90° (gegen den) im Uhrzeigersinn
  drehen“ (de/en). In Ruhe nichts Neues: `data-aligned` setzt die Bildschleife nur, wenn der Würfel sich ohnehin dreht.
  `shortcut:` unter 700 px Ansichtsbreite sind sie 18 px tief (mehr Rand hat die Box dort nicht), nicht 24.
- **Beschriftung:** Großbuchstaben mit Sperrung in der Textfarbe, 15/17 px statt fettem „Front“ in 18/20 px; dazu ein
  fester Lichteinfall (oben hell, Seiten 4–8 %, unten 12 % Schatten) und im dunklen Thema 12 % zum Weiß gehobene
  Flächen, damit der Würfel nicht im Hintergrund versinkt. „Top“ liegt wie bei Fusion mit der Grundlinie an der
  Vorderkante; dass es in der Startansicht schräg steht, ist die Perspektive, nicht eine falsche Drehung (beide
  Gutachter-Runden: „TOP“ richtig, wenn die Schrift kräftig genug ist).
- **Tests:** `viewCube.test.ts` (`faceOn`, `neighbour`); E2E „the view cube has 24 px zones …“ prüft: in der
  Startansicht keine Pfeile, von vorne beim Überfahren sichtbar, Dreieck oben → Draufsicht, Pfeil rechts → `camera.up`
  ≈ −X, Home → wieder Z oben.
- **Bewertung** (unabhängiger Subagent, blind A/B gegen Fusion 360, Fotos `.lokal/b6-wuerfel-fotos/` bei 1280 px, Würfel
  84 px; Treue/Klarheit/Dichte/Lesbarkeit). Runde 1: graue kleine Großbuchstaben hell Lesbarkeit 2, dunkler Würfel
  Treue 3 → Schrift in Textfarbe und größer, dunkel gehoben. Runde 2, vorher → nachher: hell Start Ruhe 3/4/4/3 →
  4/4/4/4, Start Hover 3/4/4/3 → 4/4/4/4, vorne Ruhe 3/4/4/5 → 4/4/4/5, vorne Hover 2/3/3/5 → 4/4/4/4; dunkel Start
  Ruhe 3/3/4/4 → 4/4/4/4, Start Hover 3/3/4/3 → 4/4/4/4, vorne Ruhe 3/3/4/5 → 4/4/4/5, vorne Hover 2/3/3/4 → 4/4/4/4.
  ~~Draufsicht 3/3/4/4 (hell und dunkel), weil die Pfeile dort ohne Zeiger standen: Der Fokus der vorher angeklickten
  Fläche wurde mit dem Tastendruck „sichtbar“. Danach umgesetzt, nicht nachbewertet: nur der Fokus auf einem Pfeil
  zeigt sie (Foto ohne Pfeile).~~ (Nachtrag B6-Würfel-Reste: nachbewertet 4/4/4/5.) Offen: ~~Rand des Würfels gleich
  dick wie ein Rahmen, Kanten und Ecken in Ruhe kaum als Zonen zu sehen (Fase angedeutet); Dreiecke klein (Tabler-Caret
  in `size-icon-sm`)~~ (Nachtrag B6-Würfel-Reste); Würfel bei 120 px (Ansicht ab 700 px) nicht fotografiert.

## Nachtrag B6-Würfel-Reste (08.12.2026)

- **Draufsicht nachbewertet:** Das Foto vor dem Fix zeigte in Ruhe noch alle sechs Pfeile samt Fokusring am oberen
  Dreieck: Ein *angeklickter* Pfeil behielt den Fokus, und der nächste Tastendruck machte ihn „sichtbar“. Ein Mausklick
  gibt den Fokus jetzt ab (`event.detail > 0`), Enter und Leertaste behalten ihn. Draufsicht danach hell 4/4/4/5,
  dunkel 4/3/4/5 (vorher 2/3/3/4).
- **Tastatur:** Die sechs Pfeile sind Tab-Stopps nach der Fläche (wie bisher, nur wenn der Würfel gerade auf eine
  Fläche schaut). Neu: Eine Pfeiltaste, die über den Rand einer Fläche hinausführt, springt zum Dreieck auf dieser Seite
  (`SIDE_ARROW`); zwischen den Pfeilen gehen die Pfeiltasten im Kreis, zurück zur Fläche führt die Taste zum Würfel hin
  (`keys` je Pfeil in `ARROWS`, `focusArrow`). Enter/Leertaste lösen aus (native Knöpfe, Namen wie bisher aus
  `viewer.cube.*`, de/en). Damit der Fokus die Drehung übersteht, bleibt ein per Tastatur fokussierter Pfeil sichtbar,
  solange die Ansicht unterwegs nicht auf eine Fläche schaut (`focus-visible:flex`); vorher fiel er auf `body`.
- **Zonen in Ruhe:** Die Ecken tragen eine Fase quer über die Ecke, einen Ton dunkler als der Kantenstreifen
  (`--rim-corner`, 10 % Textfarbe), so heben sich Ecken von Kanten ab und der Rand wirkt nicht mehr wie ein Rahmen.
  Ein erster Versuch mit nach innen auslaufenden Streifen sah wie eine abgerundete Fläche mit grauen Eckquadraten aus
  (Runde 1: front 3/3/4/5, schlechter) und ist verworfen. Die Fläche leuchtet beim Überfahren ihrer Mitte jetzt ganz
  innerhalb der Fase (`group/face`-Span, dunkel 45 %) statt nur im mittleren Feld hinter dem Wort. Die Dreiecke
  werden 24 statt 14 px groß gezeichnet (über ihre flache Zone hinaus), die Drehpfeile 16 statt 14 px.
- **Projektionswechsel:** `lastView.up` hält das Oben der alten Kamera fest (beim Abbau ihrer Controls), die neue Kamera
  übernimmt es vor `setLookAt`, so bleibt eine 90°-Drehung um die Blickachse erhalten.
- **Unter 700 px:** Bei 1024 × 640 ist die Ansicht 576 px breit, bei 1280 × 800 mit beiden Leisten 560 px. Dort gilt
  also die 18-px-Tiefe (Breite 32 px, `w-6` ist im Token-Raster 32 px). Auf dem Foto
  `nachher/light-1024-front-hover.png` stören die Pfeile nicht, sie stoßen nicht an den Würfel. Der `shortcut:`
  bleibt.
- **Tests:** E2E „the view cube has 24 px zones …“ erweitert: Pfeiltaste über den Rand → Dreieck oben, Enter → Draufsicht,
  Fokus bleibt; ArrowLeft → Drehpfeil (Name geprüft), Leertaste → `camera.up` ≈ +X; ArrowDown/ArrowRight zurück zur
  Fläche; Ortho und zurück behalten `up` ≈ +X. Die Tastatur-Schritte warten auf `data-aligned`: Unter
  Software-Rendering meldet `cameraSettled` eine ruhige Kamera, bevor der letzte Frame gezeichnet ist.
- **Bewertung** (unabhängiger Subagent, blind A/B gegen Fusion 360, Fotos `.lokal/b6b-wuerfel-fotos/` bei 1280 × 800,
  1,25-fach; Treue/Klarheit/Dichte/Lesbarkeit). Runde 2, vorher (origin/main) → nachher: hell Start Ruhe 3/2/4/4 →
  4/4/4/4, Start Hover 2/2/4/4 → 4/4/4/4, vorne Ruhe 3/3/4/5 → 4/4/4/5, vorne Hover 2/3/3/4 → 4/4/4/4, Draufsicht
  2/3/2/4 → 4/4/4/5; dunkel Start Ruhe 3/2/4/4 → 4/3/4/4, Start Hover 2/2/4/4 → 4/4/4/5, vorne Ruhe 3/2/4/5 → 4/3/4/5,
  vorne Hover 2/3/3/4 → 4/4/4/5, Draufsicht 2/3/2/4 → 4/3/4/5. Keine Szene schlechter.
  **Offen:** ~~dunkel Klarheit 3 in drei Ruhe-Szenen: Fasen im Dunkeln kontrastarm. Ein kräftigerer Rand
  (`--cs-color-border-strong`) wirkte auf dem Foto wieder wie ein heller Rahmen und ist verworfen, ohne Gutachterrunde
  (Runden ausgeschöpft).~~ Siehe „Nachtrag Dunkel: Würfel und verdeckter Umriss“.

## Nachtrag Dunkel: Würfel und verdeckter Umriss (08.12.2026)

Zweig `fix/ui-2027-dark-cube-outline` (von `main` 517d24eb). Offen waren die kontrastarmen Fasen des Würfels im Dunkeln
(Nachtrag B6-Würfel-Reste) und der zu helle verdeckte Umriss im Dunkeln (Nachträge Studio-Look-Reste, Bohrung von
hinten). Die Entscheidung „Nur ganz verdeckt“ bleibt unverändert. Hell ist alles bildgleich: 0 Pixel weichen um mehr als
16 Tonstufen ab, in allen 6 Würfel- und 13 Umriss-Fotos. Fotos Quadro (`PARTBUDDY_E2E_GPU=high`, 1,25-fach) unter
`docs/ui-2027/.lokal/dunkel-fotos/`:
- `vorher` (= `main`), `neu1` und `neu2` (Zwischenstände), `final` (Endstand).
- `gutachten1`, `gutachten2`: blinde Sätze, Schlüssel daneben.
- Grundlage waren `b6b-photos.spec.ts` und `reste-photos.spec.ts`; beide sind nicht eingecheckt.

**Lösung**
- *Würfel* ([ViewCube.tsx](../../apps/desktop/src/renderer/src/viewer/ViewCube.tsx),
  [tokens.css](../../packages/design-tokens/src/tokens.css)): Fase und Kantenstreifen kommen aus eigenen Tokens:
  `--cs-viewer-cube-rim`, `--cs-viewer-cube-corner` und `--cs-viewer-cube-line`.
  - Hell gelten die bisherigen Werte; die Linie ist dort durchsichtig.
  - Dunkel lag der Rand (`--cs-color-border`) im Ton der gehobenen Fläche. Jetzt sind die Streifen eine Stufe heller
    (`#333331`), die Ecken noch heller (`#474744`). Zur Fläche hin trennt sie eine 1-px-Linie (`#1a1a19`).
  - Die Linie ist eine eigene Hintergrundebene. Als zusätzliche Stufe im Verlauf des Streifens verschob sie bei 1024 px
    auch hell dessen Kante (185 Pixel).
- *Verdeckter Umriss* ([Viewer.tsx](../../apps/desktop/src/renderer/src/viewer/Viewer.tsx)): Dunkel mischt der verdeckte
  Ring 60 % zur Körperfarbe (`hiddenSelectionFadeDark`), hell bleibt es bei 35 %. Ob das Thema dunkel ist, entscheidet
  die Hintergrundhelligkeit, wie schon bei der Schnittebene.
- *Verworfen:*
  - `neu1`: dunkle Streifen (`#262624`) und fast schwarze Ecken (`#151514`). Die Ecken wirkten wie Kerben, die
    Kantenstreifen verschwanden im Hintergrund.
  - Halbtransparentes Schwarz: Es ließ die 1-px-Kontur in `--cs-color-border-strong` als hellen Rahmen durchscheinen.
  - 70 % statt 60 % Mischung: in Runde 2 gleich bewertet. Der Gutachter riet „einen Hauch kräftiger“.

**Bewertung** (unabhängiger Subagent, blind A/B, dunkel; Treue/Klarheit/Dichte/Lesbarkeit, `main` → neu; Runde 2 =
Endstand, der Umriss dort mit 70 %):

| Szene | Runde 1 (`neu1`) | Runde 2 (`neu2`) |
|---|---|---|
| Würfel Start Ruhe | 2/3/2/4 → 3/3/3/4 | 3/2/4/3 → 3/4/3/4 |
| Würfel Start Hover | 2/4/2/4 → 3/4/3/4 | 3/3/4/3 → 3/4/3/4 |
| Würfel vorne Ruhe | 2/3/2/4 → 3/3/3/4 | 3/3/4/4 → 4/4/3/4 |
| Würfel vorne Hover | 2/3/2/4 → 3/4/3/4 | 3/3/3/4 → 4/4/3/4 |
| Würfel Draufsicht | 2/3/2/4 → 3/3/3/4 | 3/3/4/4 → 4/4/3/4 |
| Vorderfläche von unten | 2/3/2/4 → 3/3/3/3 | 2/3/2/4 → 3/4/3/3 |
| Vorderfläche von der Seite | 2/3/2/4 → 3/3/3/3 | 2/3/2/4 → 3/3/3/3 |
| hingedBox von unten | 3/3/2/3 → 3/2/3/2 (neu knapp vorn) | 2/3/2/4 → 3/3/4/3 |
| fluxclick von unten | 2/3/2/4 → 3/3/3/3 | 2/3/2/4 → 3/3/3/3 |
| Bohrung von hinten, nah, Vorderfläche Iso | gleich (Umriss pixelgleich) | gleich 4/4/4/4, 3/4/3/4, 4/4/4/4 |

- In beiden Runden zog der Gutachter neu jeder Szene vor, die sich ändert. Nach Gesamturteil ist keine Szene schlechter.
- **Klarheit erreicht 4** in allen Würfelszenen, gewertet im Endstand: Ecken und Kanten lesen sich als Fasenzonen, der
  Rand nicht mehr als Rahmen.
- **Ziel ≥ 4 in allen vier Werten nicht erreicht:**
  - Würfel, Dichte 3: Die 1-px-Linien sind auf den schrägen Flächen gepunktet und treppig. Auf der Vorderfläche wirkt das
    innere Rechteck etwas zu kräftig.
  - Umriss: Die verdeckten Bohrungsellipsen bleiben durchgezogene Ringe auf der Fläche, nur blasser.
- **Einzelwerte tiefer als `main`**, trotz Gesamtvorzug:
  - Würfel, Dichte 4 → 3 in Start Ruhe, Start Hover, vorne Ruhe und Draufsicht (Runde 2).
  - Umriss, Lesbarkeit 4 → 3: Der blassere Ring ist auf hellen Flächen kontrastarm.
- Der Endstand (`final`) ist im Würfel pixelgleich mit `neu2`. Im verdeckten Umriss ist er pixelgleich mit `neu1`, bis
  auf einen Lauf-zu-Lauf-Wechsel: Die Oberkante der Vorderfläche von unten steht mal kräftig (sichtbar), mal blass
  (verdeckt). Auf `main` (`vorher`) war sie kräftig; ob sie dort ebenso wechselt, ist nicht geprüft.

**Tests:**
- eslint und Typen sauber.
- vitest `viewCube`/`selectionOutline`: 11 grün. Design-Token-Tests: 4 grün; neue Tokens sind in beiden Dunkel-Blöcken
  gleich.
- E2E gegen den Build, 5 grün: der Würfel-Test, „edges and vertices can be picked“, „a picked hole wall“, „the bar at
  the selection“ und Axe der Hauptansicht (nur hell, einen Dunkel-Axe-Test gibt es nicht).

**Offen**
- Würfel dunkel, Dichte 3: Die Trennlinie unter der 3D-Drehung weicher zeichnen (1,5 px oder ein Verlauf statt harter
  Stufe), dazu etwas leiser. Danach ist eine Runde nötig.
- Verdeckte Bohrungsellipsen: gestrichelt zeichnen oder innere Ränder verdeckter Flächen weglassen; das ist Arbeit am
  Shader. Der Zieh-Griff bleibt neben einem blassen Umriss kräftig blau (fluxclick von unten).
- Die Oberkante der Vorderfläche von unten wechselt von Lauf zu Lauf zwischen sichtbar und verdeckt (Toleranz des
  Tiefentests an der Silhouette).

## Nachtrag Paket P2: Auswahl im Studio-Look (12.12.2026)

Reste SL-2 bis SL-6 aus `ui-2027.konzept.md`. Fotos Quadro (`PARTBUDDY_E2E_GPU=high`) unter
`docs/ui-2027/.lokal/p2-2026-12-12/`: `main` (Ausgang), je Punkt ein Ordner, `gutachten-*` mit Schlüssel. Spec
`p2-photos.spec.ts` (Grundlage `bohrung-photos.spec.ts`, dazu die Senkung von hinten und die Fläche von unten dreimal je
Lauf) liegt nur dort und ist nicht eingecheckt.

### SL-5: Auswahl-Leiste über der Senkung

- *Ursache:* Die Leiste mied nur den Kasten der gewählten Fläche. Bei einer Bohrungswand ist das der Zylinder; die Senkung
  um ihn ist eine eigene Fläche. Von hinten nah lag die Leiste mitten im Kegel.
- *Lösung* ([selectionBar.ts](../../apps/desktop/src/renderer/src/viewer/selectionBar.ts) `rimPoints`): Zu einer gewählten
  Zylinderfläche gehören ihre Nachbarn um dieselbe Achse, die höchstens viermal so groß sind (Senkung, Fase, Boden einer
  Flachsenkung). Die Leiste meidet deren Punkte dort, wo sie der Kamera zugewandt sind. Von vorn liegt die Senkung hinter
  der Platte; die Leiste bleibt dann an der Bohrung wie bisher. Die Platte selbst ist ein Nachbar auf der Achse nur bei
  mittiger Bohrung und dann weit größer als die Wand.
- *Fotos:* Leiste von hinten 16 px, von hinten nah 106 px höher; vorn, Senkung gewählt und alle Vergleichsszenen bildgleich.
- *Bewertung* (blind A/B, eine Runde, `main` → neu, T/K/D/L): von hinten hell 4/4/3/4 → 4/4/4/4, dunkel 3/4/3/4 →
  4/4/4/4 (nachgemessen: der erste Befund hatte die helle Szene übertragen); von hinten nah 3/3/3/4 → 4/4/4/4 (beide).
  Der Abstand der Leiste zum Ring wächst von hinten nah auf etwa 120 px; der Gutachter hält das für vertretbar.

### SL-3: Krümel neben dem Ring

- *Ursache, belegt:* Ein Diagnose-Build zeigte die Maske selbst (`.lokal/p2-2026-12-12/diag3`, `*-diag2`). An den
  Krümeln (Bohrung nah, rechts unten, vier „+“ im Abstand von 8 px) meldet sie *sichtbar* (Rot) mitten im verdeckten Teil
  der Bohrungsröhre hinter der Platte. Der sichtbare Ring legt um jeden solchen Pixel ein „+“: Das sind die vier
  Kreuz-Abtastungen seines äußeren Teils. Die Stellen liegen auf der Röhrenkante, die die Kamera genau streift. Dort
  bedeckt die Röhre einen Pixel nur teilweise, und mit MSAA läuft der Shader am Pixelmittelpunkt, außerhalb des Dreiecks.
  Die dorthin hochgerechnete Tiefe lag vor der Platte. Der verdeckte Ring ist es nicht: Der sichtbare Anteil der Bohrung
  liegt bei etwa 0,76, sein Gewicht ist dort 0.
- *Lösung* ([selectionOutline.ts](../../apps/desktop/src/renderer/src/viewer/selectionOutline.ts)): Die Maske vergleicht
  die Tiefe am Schwerpunkt der bedeckten Teilpixel (`centroid varying`). Die Neigung für die Toleranz kommt weiter aus der
  gewöhnlich interpolierten Tiefe, deren Ableitungen verlässlich sind.
- *Fotos:* An den Krümelstellen ist die Helligkeit 0 bis −3 statt −9 bis −14. Alle anderen Szenen sind bildgleich
  (höchstens 8 Pixel; „Fläche“ wackelt wie immer mit der Kamerafahrt).
- *Bewertung* (blind A/B, eine Runde, `main` → neu): Bohrung nah 4/4/3/4 → 4/4/4/4 (hell und dunkel), vorn-schräg
  4/4/4/4 → 4/4/4/4 (neu „einen Hauch glatter“).
- *Bildzeit* (Quadro, `PARTBUDDY_BASELINE_SELECT=1`, wallHolder und hingedBox, alt/neu/neu/alt): fps 65,6–66 → 65,8–66,
  p95 15,6–15,9 → 15,6–15,7 ms, GPU-ms Drehen 4,6–6 → 3–6,2, Ruhe 4,1–7,7 → 7,2–8, Hover 3–9,4 → 2,2–8,5. Im Band.
- *Nachgeprüft am 31.12.2026* auf `main` d6cc2d27 bei 125 % Skalierung (`.lokal/ring-2026-12-31`): Die „+“ stehen auf
  `main` noch rechts unten neben der Bohrung, nah und vorn-schräg; mit der Korrektur sind sie vorn-schräg und nah
  dunkel weg, nah hell bleibt ein blasses. Blind keine Szene schlechter; Bohrung nah auf beiden 4/4/4/3 (stufiger Ring, SL-2).

### SL-2: gleichmäßiger Ring am Bohrungsrand (31.12.2026)

- *Ursache:* Die Neigungstoleranz der Maske galt auch für Rückseiten. Hinter dem Bohrungsrand ließ sie die Röhre mal
  einen, mal drei Pixel weit als sichtbar durch; der Ring wurde stufig, breiter und doppelt.
- *Lösung* ([selectionOutline.ts](../../apps/desktop/src/renderer/src/viewer/selectionOutline.ts)): Die Neigung zählt nur
  noch für die Vorderseite. Beide Seiten bekommen dafür einen Saum fester Breite, so breit wie der innere Teil des Rings
  (`fringe`): Verglichen wird mit der fernsten Szenentiefe auf acht Punkten ringsum. Ganz ohne Saum verloren die Fläche
  von der Seite und die Bohrung von hinten ihr Blau.
- *Bewertung* (blind A/B gegen `main` vom selben Tag, 125 % Skalierung, T/K/D/L, hell und dunkel gleich): Bohrung
  4/4/4/3 → 4/4/4/4, Bohrung nah 3/4/3/3 → 4/4/3/4, hingedBox 4/4/3/3 → 4/4/3/4, hingedBox nah und Fläche unverändert
  4/4/3/4 und 4/5/4/4. Die übrigen Szenen weichen um höchstens 6 Pixel ab und wurden nicht neu bewertet.
- *Bildzeit* (Quadro, Auswahl aktiv, wallHolder und hingedBox, alt/neu/neu/alt): fps 65,8–66 → 66, p95 15,5–15,6 →
  15,6 ms, Drehen 3,9–5,4 → 3,8–4,2 ms, Ruhe 6,1–8 → 5,8–7,3 ms, Überfahren 3,8–9 → 1,9–6,9 ms. Im Rauschen. Auf der
  UHD 770 nicht gemessen; die Maske liest dort bis zu acht Tiefenwerte je Pixel der gewählten Fläche mehr.
- *Nachtrag Haarlinien:* Die dunklen Haarlinien zwischen Ring und Füllung am rechten Innenrand der Bohrung zeichnet die
  Hülle der Silhouette (`silhouette.ts`): Ohne sie sind sie weg, ohne Kanten, Verdeckung oder Ring bleiben sie. Die Hülle
  ragt 1,5 px in die Bohrung, genau so weit wie der innere Teil des Rings (2,5 × 0,6); ihr geglätteter Rand schaute hervor.
  Der Ring reicht jetzt innen 0,75 Gerätepixel weiter (`HULL_COVER`). Blind A/B: Bohrung nah hell und dunkel Klarheit 3 → 4,
  ein gestrichelter Rest bleibt; alle anderen Szenen unverändert 4/4/4/4, die Fläche und ihre Ansicht von unten knapp
  lieber mit dem schmaleren Ring. Nur Quadro bei 125 %, Bildzeit nicht gemessen (gleich viele Abtastungen).
- *Offen:* ein kleiner Haken am Fuß des
  Scharnierbogens (auch auf `main`). Dichte 3 kommt nicht vom Ring: nah füllt eine graue Fläche das Bild, bei der
  hingedBox verdeckt die Maßkarte einen Teil der gewählten Fläche.

### SL-4: verdeckter Umriss im Dunkeln, keine Änderung

- Am 12.12.2026 blind drei Mischungen zur Körperfarbe verglichen: 0,6 (`main`) gewinnt in drei von vier Szenen gegen
  0,45 („etwas zu schwach“) und 0,75 („grau, zu hell“). Die Urteile „zu blass“ (nach #790) und „zu hell“ (nach #762)
  passen zu den Nachbarstufen. In der Seitenansicht lag 0,45 vorn (4/4/4/4 gegen 4/4/4/3).
- *Widerspruch:* hingedBox von unten bekam am 12.12. 4/4/4/4, am 31.12. auf unveränderter Stufe 4/3/4/3.
- Verdeckte Bohrungsellipsen lassen sich weiter als Senkungen auf der sichtbaren Seite lesen; schwächer oder gestrichelt
  bräuchte die Maske ihre inneren Ränder als eigene Linien.

### SL-6: Oberkante der Vorderfläche von unten, keine Änderung

- Der Wechsel zwischen sichtbar und verdeckt trat am 31.12.2026 auf `main` nicht auf: Die Kante stand in allen
  Wiederholungen kräftig, hell wie dunkel. Warum sie am 08.12. wechselte, ist nicht belegt.
- *Vermutung widerlegt:* Die gemerkte Maske (ihr Schlüssel lässt Linienstärken aus) ist nicht der Grund. Mit Linienstärken
  im Schlüssel und mit in jedem Bild neu gezeichneter Maske weichen die Bilder um höchstens 3 von 255 Stufen ab.
- Gewechselt hat sie nur in einem verworfenen Versuch zu SL-2 ohne Saum.

## Montageansicht am Rollwagen (ROL-1, 12.12.2026)

An einer Kopie des Projekts mit 16 Schritten fotografiert. Behoben: Die Schrittliste scrollte nicht mit, am Ende stand
sie bei Schritt 1–6 (blind, Treue/Klarheit/Dichte/Lesbarkeit: 1/2/3/3 → 5/5/4/4). Offen, je unter 4: Die Explosion
fliegt fast nur senkrecht und Teile überdecken sich (3/3/2/3), das Teil des Schritts hebt sich nur dadurch ab, dass die
anderen zurücktreten, die Kamera lässt das Modell klein, und „Rollen von unten anschrauben“ zeigt nichts (Rollen sind
Kaufteile ohne Körper). Spielt die Montage durch, braucht ein so großes Modell mehrere Minuten, weil jedes Bild
höchstens 0,1 s weiterzählt.

### Nachtrag ROL-1: Explosion, Hervorhebung, Bildausschnitt (31.12.2026)

- *Ursachen:* Jedes Teil fuhr das 1,4-Fache seiner eigenen Länge aus, auch ein Turm auf 7-mm-Zapfen. Die Kamera rahmte
  den gemeinsamen Kasten aller Teile und Startplätze, dessen Ecken leer sind. Am Ende eines Schritts war das Teil des
  nächsten schon zu sehen.
- *Explosion* (`explode.ts`): Ein Teil fährt so weit, bis es frei steht, und geht mit allem mit, was es berührt. Lange
  Einschübe an einer offenen Seite gehen dorthin hinaus. Der Regler beginnt ganz auseinander.
- *Montage:* Das Teil des Schritts hat Tönung und Umriss der Auswahl, die anderen treten nur noch zu 35 % zurück. Die
  Kamera rahmt je Bauabschnitt die Teile selbst in die größte freie Fläche (`framing.ts` `fitBoxes`) und geht am Ende
  eines Abschnitts näher heran. Ein Schritt mit Kaufteilen ohne Körper zeigt die Unterseite, färbt die Teile mit
  Schraublöchern und trägt „Nicht im Modell“.
- *Bewertung* (blind A/B, Runde 2, T/K/D/L, `main` → neu): Schritte 2, 7, 9, 11, 15 und 16 hell und dunkel von 1–4 auf
  4–5, alle Werte mindestens 4. Explosion hell 2/2/2/3 → 3/3/3/4, dunkel 2/2/2/2 → 3/3/3/4: Ziel nicht erreicht.
  Der Sockel links hinten ist verdeckt, der links vorn fast; die Teile ballen sich rechts, die Schublade steht abseits.

### Nachtrag ROL-1: Explosion, zweiter Durchgang (31.12.2026)

- *Ursachen:* Die hintere Schubladenhälfte wich dem ganzen Wagen aus, obwohl die Schublade erst später hineinkommt. Die
  Türme hingen knapp über dem Boden und verdeckten, was dahinter liegt. Ein Turm, der 8 mm über den hinteren Sockel
  ragt, ging mit diesem mit statt mit seinem eigenen.
- *Jetzt* (`explode.ts`): Eine Untergruppe geht für sich auseinander. Hohe Teile fahren das Doppelte ihrer Höhe hoch. Ein
  Teil bleibt über dem, worauf es steht, die Schublade unten auf ihrem Boden. Die Führungslinien beginnen an der Fügefläche und haben das Blau der Maße.
- *Sichtbar* (aus den Kästen der Teile gerechnet): Sockel links hinten 33 → 89 %, Fachboden hinten 22 → 97 %.
- *Bewertung* (blind A/B gegen den Stand davor, Runde 3, T/K/D/L): hell 2/2/2/3 → 4/4/4/3, dunkel 2/2/2/2 → 4/4/4/3.
- *Offen, abgelegt:* Lesbarkeit 3, hell in drei Runden unverändert. Die Linien der hinteren Teile sind verdeckt, die der
  Schublade läuft über beide Fachböden. Bilder mit Software-Zeichnung aufgenommen, nicht mit Grafikkarte.

## Ansichtswürfel in einer Karte (30.12.2026)

Zielbild „Karte“ (Manuel, 12.12.2026): Würfel, Startansicht, „Kamera folgt“ und Projektion liegen in einer gerahmten Karte
wie die Werkzeugleiste; flache Flächen, Namen in normaler Schreibung, Hover als Tönung mit 1-px-Linie.

- *Maße:* Würfel 120 px, unter 700 px Ansichtsbreite 84 wie bisher. Schmal ist die Karte 130 px breit, die Knopfreihe
  steht dort in zwei Zeilen: Ab 135 px wandern bei 1280 px Fensterbreite mit beiden Seitenleisten „Präsentieren“ und
  „Druckplatte“ unter „Mehr“ (an einer ersten Fassung mit 180 px in der CI aufgefallen). Der Würfel hängt perspektivisch tiefer, sobald er über Eck steht; er rückt je Lage 2 px hoch oder 3 px
  herunter, damit oben und unten gleich viel Platz bleibt.
- *Projektion:* „Persp | Ortho“ wie im Zielbild; Tooltip und zugänglicher Name nennen das ganze Wort. Ausgeschrieben war
  die Karte doppelt so breit wie der Würfel.
- *Tooltips* von Flächen und Pfeilen stehen neben der Karte, nicht quer über ihrem Rand.
- *Bewertung* (blind A/B gegen `main`, 20 Szenen, hell und dunkel, 1440 und 1024, T/K/D/L): Endstand 5/5/4/4 über Eck
  und 5/5/4/5 von vorn und oben, `main` 3/4/3/4 und 3/4/3/5; die Karte ist in allen Szenen besser. In mehreren Runden behoben:
  graue Schrift auf Vollblau (dunkel), Würfelecke an der Knopfreihe, leere Karte von vorn, doppelte Kantenlinien, kleines
  „Oben“. Die schmale Karte wurde nach der Verbreiterungs-Korrektur neu bewertet (alle ≥ 4). Die letzten
  zwei Runden werteten die übliche perspektivische Verkürzung ausdrücklich nicht als Mangel.
- *Leistung* (Quadro, Stufe Ausgewogen, `main`/Karte im Wechsel, je drei Läufe): 65–66 Bilder/s beide, p95 15,6 ms
  (Karte zweimal bis 16,7), Zeichenzeit Wandhalter 2,1–3,2 / 2,1–2,5 ms, Gehäuse 2,9–3,7 / 2,9–3,9 ms. Ruhebild und
  Öffnen streuen auf beiden Ständen gleich.

## Nachtrag Würfel ohne Karte (31.12.2026)

Manuel hat aus drei Richtungen A »Feiner Körper« gewählt; das hebt die Karte (#857) auf.

- *Aussehen* (`V/CubeSolid.tsx`, `V/viewCube.css`): scharfkantiger Würfel, 80 px, ohne Karte, in den Grautönen des
  Bauteils mit festem Licht von oben und weichem Bodenschatten. Die Farben stehen in den Tokens `--cs-viewer-cube-*`; die
  vier Tokens der Karte sind entfallen. Der Würfel ist in jeder Fensterbreite gleich groß.
- *Zeichnen:* Jedes Teil trägt die Perspektive selbst. In einem gemeinsamen 3D-Raum schneidet der Browser die Teile
  aneinander und zeichnet die Schnitte ausgefranst.
- *Knöpfe* (`V/CubeTools.tsx`): Startansicht, Projektion und »Kamera folgt« stehen links neben dem Würfel unter der
  Werkzeugleiste, sichtbar beim Überfahren und bei Tastaturfokus. Alle drei stehen immer im Menü »Darstellung«, weil Touch
  kein Überfahren kennt; dort nehmen die unsichtbaren Knöpfe auch keinen Tipp an.
- *Projektion* ist ein Umschalter (an = orthografisch) statt der Wahl »Persp | Ortho«.
- *Platz:* `--view-cube-room` ist immer 132 px (die Karte war breit angelegt breiter, schmal 130 px).
- *Kontrastdesign:* Flächen, Kanten, Schrift und Markierung in den Farben des Designs.
- *Geprüft* (Software-Rendering): hell und dunkel bei 1920 px, 1280 px mit beiden Seitenleisten, Skalierung 125 % (hell)
  und 150 % (dunkel), Kontrastdesign. Nicht geprüft: Grafikkarte, echtes Touchgerät.
