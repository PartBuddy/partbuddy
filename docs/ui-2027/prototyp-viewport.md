# UI 2027 – Viewport-Prototyp „Studio“

Stand 04.12.2026. Eigene Seite im Klickdummy, zeigt den Studio-Look aus [konzept.md](konzept.md) Abschnitt 13 an
echten PartBuddy-Daten und misst ihn gegen eine flache Fassung, die etwa der heutigen App entspricht.

## Starten

```
pnpm --filter @partbuddy/clickdummy dev
http://localhost:5173/viewport.html?model=baugruppe&look=neu&theme=hell&mode=2
```

| Parameter | Werte |
|---|---|
| `model` | `klein` (cable-clip) · `baugruppe` (11 Fixtures: 8 Vorlagen, cable-clip, RoundedCup, SnapArm, in Reihen auf dem Boden) · `gross100k` / `gross500k` (Torusknoten p 2, q 3, Maßstab 30, Rohr 6; 800×64 bzw. 2000×128, im Browser erzeugt) |
| `look` | `neu` (Studio) · `flach` (ohne Nachbearbeitung, MSAA am Kontext, harter PCF-Schatten) |
| `theme` | `hell` · `dunkel` |
| `mode` | 1 Schattiert · 2 Schattiert mit Kanten (Standard) · 3 Verdeckte Kanten · 4 Röntgen · 5 Drahtmodell |
| `select` | `1`: eine Fläche (klein) bzw. ein Körper (Baugruppe, Knoten) ausgewählt, eine Fläche im Hover |

Messung (Produktions-Build, echte GPU über ANGLE/D3D11, 1920×1032, dpr 1,5):

```
PB_VIEWPORT_MESSUNG=<ordner> PB_GPU=high|low|software pnpm --filter @partbuddy/clickdummy exec playwright test --project=viewport2027
```

Code: `prototypes/clickdummy/src/viewport2027/`, Spec `prototypes/clickdummy/e2e/viewport2027.spec.ts`.

## Was er zeigt

- **Hintergrund** als Verlauf `viewer-background-top/bottom`, kein Tone Mapping (`flat`), damit Token-Farben exakt bleiben.
- **Licht:** PMREM aus `RoomEnvironment` mit 256 px je Würfelseite (App: 64), um X gedreht für Z oben; ein Schlüssellicht
  von vorne links oben, schwaches Himmelslicht. Nichts aus dem Netz.
- **AO:** N8AO 2.1.0, halbe Auflösung, Qualität Medium, Radius 0,2 R (2–30 mm), Stärke 3 × `viewer-ao-intensity`.
- **Kontaktschatten:** drei `AccumulativeShadows` + `RandomizedLight` (8 Lichter, 48 Bilder zeitlich verteilt) in einer um
  X gedrehten Gruppe. `alphaTest` 1,2 statt 0,75, sonst bleibt nur der Kernschatten unter dem Teil (siehe Mängel).
- **Raster:** drei `Grid`, Zelle 1-2-5-gestuft ≈ R/6, Hauptlinie alle 5 Zellen, Ausblendung ab 4,5 R; Farben = Token-RGBA über
  `viewer-background-bottom` gemischt (Grid kennt kein Alpha). Nur Vorderseite: von unten verschwindet es.
- **Kanten:** B-Rep-Kanten als `LineSegments2` (1 CSS-px, bleibt bei jeder dpr gleich breit), Silhouette als Inverted Hull
  1,5 px (aus der App kopiert), verdeckte Kanten gestrichelt mit `GreaterDepth`.
- **Auswahl:** Füllung `selection-fill` + `OutlineEffect` mit xRay (2 px, verdeckt in gedämpfter Farbe); Hover: Füllung
  `viewer-hover` 22 % + 1-px-Kontur der Flächenkanten. Im flachen Look Umriss als Fat Line.
- **Antialiasing:** Kontext ohne MSAA, Composer `multisampling: 4` (neu) bzw. MSAA am Kontext (flach).
- **Bewegungsmodus:** solange die Kamera sich ändert, AO aus und Schattensumme pausiert; liegt der mittlere Bildabstand
  (8 Bilder oder 250 ms) über 20 ms, springt die dpr in einem Schritt auf den geschätzten passenden Wert (min. 0,5);
  300 ms (mindestens zwei Bildabstände) nach der letzten Änderung alles zurück. `frameloop="demand"`.
  Gilt in beiden Looks gleich, damit der Vergleich nur den Look misst.

## Messung (04.12.2026, 1920×1032, dpr 1,5, Produktions-Build)

Gemessen 17:51–18:06, als kein `electron.exe` lief (vorher 17:05–17:11 auf eine fremde Testrunde gewartet). Weil eine
parallele Sitzung gerade `src/v2027/` im Klickdummy anlegt und der volle Build daran scheitert, lief die Messung gegen
einen Build nur von `viewport.html` (gleiche Vite-Version, ohne Tailwind). Je Zeile: GPU-ms = Ruhebild, nach jedem Bild mit
1-px-`readPixels` auf die GPU gewartet (Median von 30); fps/p95 = Bildabstände beim 2,5-s-Drehen mit der Maus
(headless auf 60 Hz begrenzt); Draw Calls/Dreiecke = Ruhebild, alle Durchgänge. Rohdaten samt Zeit bis zum ersten Bild,
Heap und Ausreißern: `docs/ui-2027/.lokal/prototyp-messung/messung-<gpu>.json`.

**PB_GPU=high – erkannt: `ANGLE (NVIDIA, NVIDIA Quadro RTX 4000 … Direct3D11)`**

| Modell | Look | fps | p95 ms | GPU-ms | Draw Calls | Dreiecke |
|---|---|---|---|---|---|---|
| klein | neu | 60 | 17,7 | 5,2 | 18 | 31.712 |
| klein | flach | 60 | 17,8 | 1,5 | 6 | 31.698 |
| baugruppe | neu | 60 | 17,7 | 3,6 | 48 | 278.506 |
| baugruppe | flach | 60 | 17,8 | 1,9 | 36 | 278.492 |
| gross100k | neu | 60 | 17,6 | 3 | 17 | 204.820 |
| gross100k | flach | 60 | 17,7 | 1,6 | 5 | 204.806 |
| gross500k | neu | 60 | 17,8 | 3,9 | 17 | 1.024.020 |
| gross500k | flach | 60 | 17,8 | 2,5 | 5 | 1.024.006 |

**PB_GPU=low – erkannt: `ANGLE (Intel, Intel(R) UHD Graphics 770 … Direct3D11)`** – `--force_low_power_gpu` wählt die UHD 770 wirklich.

| Modell | Look | fps | p95 ms | GPU-ms | Draw Calls | Dreiecke |
|---|---|---|---|---|---|---|
| klein | neu | 55,6 | 20,5 | 48,3 | 18 | 31.712 |
| klein | flach | 60 | 17,7 | 6,2 | 6 | 31.698 |
| baugruppe | neu | 55,6 | 22,3 | 50,4 | 48 | 278.506 |
| baugruppe | flach | 60 | 17,6 | 13,7 | 36 | 278.492 |
| gross100k | neu | 54,8 | 21,7 | 47,8 | 17 | 204.820 |
| gross100k | flach | 60 | 17,7 | 8,7 | 5 | 204.806 |
| gross500k | neu | 54,8 | 22,9 | 48,8 | 17 | 1.024.020 |
| gross500k | flach | 60 | 17,6 | 11,4 | 5 | 1.024.006 |

**PB_GPU=software – erkannt: `ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)), SwiftShader driver)`**

| Modell | Look | fps | p95 ms | GPU-ms | Draw Calls | Dreiecke |
|---|---|---|---|---|---|---|
| klein | neu | 0,8 | 1.811,6 | 1.608,2 | 18 | 31.712 |
| klein | flach | 11,4 | 106 | 222,4 | 6 | 31.698 |
| baugruppe | neu | 0,8 | 2.321,3 | 1.728,3 | 48 | 278.506 |
| baugruppe | flach | 3,6 | 443,4 | 421,8 | 36 | 278.492 |
| gross100k | neu | 1,6 | 1.282,9 | 1.278,5 | 17 | 204.820 |
| gross100k | flach | 8,1 | 196,8 | 221,3 | 5 | 204.806 |
| gross500k | neu | 1 | 1.411 | 1.537,2 | 17 | 1.024.020 |
| gross500k | flach | 2,1 | 704,7 | 582,1 | 5 | 1.024.006 |

Software: beim Drehen entstehen nur 5–30 Bilder in 2,5 s; die Werte sind grob. Der weiche Schatten braucht hier
70–110 s, bis er fertig summiert ist; das erste Bild 1,7–8 s. Der Lauf meldete am Ende einen Playwright-Trace-Fehler
(`ENOENT` im gemeinsamen `test-results`, vermutlich eine parallele Sitzung im Klickdummy) – die Messdatei ist vollständig.

Dreiecke: Die Silhouette (Inverted Hull) zeichnet jeden Körper ein zweites Mal – beim Knoten 2 × 512 000. Beim Drehen
fallen im neuen Look die Composer-Durchgänge mit AO weg (z. B. Baugruppe 48 → 37 Draw Calls).

## Kosten des neuen Looks gegenüber flach

- **Quadro RTX 4000:** +1,4–3,7 ms je Ruhebild (1,5–2,5 → 3,0–5,2 ms), unabhängig von der Dreieckszahl; Drehen bleibt bei
  60 fps ohne Ausreißer. Kein Handlungsbedarf.
- **UHD 770:** +35–42 ms je Ruhebild (6,2–13,7 → 47,8–50,4 ms), fast nur Pixelkosten bei 2880×1548. Aufgeschlüsselt am
  Modell klein (Entwicklungsstand, je 20 Bilder): ohne Composer 4,5 ms · Composer allein 9 ms · + MSAA 4× 19,5 ms ·
  + N8AO ohne MSAA 27 ms · N8AO + MSAA 48 ms. N8AO-Qualität „performance“ statt „medium“ spart nur ~3 ms,
  8-Bit- statt Half-Float-Puffer ~4 ms. Beim Drehen ist AO aus, der Composer mit MSAA kostet aber noch ~19,5 ms –
  die dpr fällt auf 0,75 (einmal, ein Neuaufbau aller Render-Targets ≈ 140–170 ms Ruckler), danach 60 fps. Ergebnis:
  55 fps, p95 20,5–22,9 ms, 3 Bilder über 33 ms je Geste. Budget aus Abschnitt 13 (p95 ≤ 16,7 ms) verfehlt.
- **Software (SwiftShader):** neu 1,3–1,7 s je Ruhebild gegenüber 0,22–0,58 s flach; Drehen ~1 fps gegenüber 2–11 fps.
- **Erstes Bild:** etwa gleich, streut stark (Quadro neu 0,28–0,62 s / flach 0,20–0,44 s; UHD 0,35–0,69 s / 0,27–0,84 s).
  Dazu summiert sich der weiche Schatten über 48 Bilder: 0,77 s (Quadro) bzw. 2,1–2,3 s (UHD), bis das Ruhebild fertig ist.
- **JS-Heap:** 14–89 MB ohne Muster zwischen den Looks (Garbage Collection dominiert); als Vergleich nicht brauchbar.

## Offene Mängel

1. **UHD 770 zu teuer im Ruhebild (48 ms):** Hover löst in Ruhe ein volles Bild mit AO aus → Hover nur ~20 Bilder/s.
   Vorschlag: Integrierte GPU = Ausgewogen mit SMAA statt MSAA und AO nur einmal je Kamera-Ruhe rechnen und für Hover
   wiederverwenden (N8AO `accumulate` oder eigene AO-Textur), zusätzlich AO bei dpr 1.
2. **Ruckler beim Absenken der dpr (~160 ms):** jeder dpr-Wechsel baut Composer- und AO-Puffer neu. Besser: auf
   integrierter GPU gleich mit der Bewegungs-dpr starten oder die Puffer in fester Größe halten und nur den Viewport
   verkleinern.
3. **Software-Rendering unbrauchbar mit Composer** (siehe Tabelle); auch flach verfehlt 30 fps bei 100k deutlich, weil
   hier mit dpr 1,5 gemessen wird. Bei Bildern über 1 s kehrt der Bewegungsmodus mitten in der Geste kurz in die Ruhe
   zurück (Obergrenze 2 s) und rechnet dann AO. Software muss die Stufe „Leistung“ bekommen (kein Composer, dpr 1, kein Schatten).
4. **Silhouette verdoppelt die Dreiecke** (Inverted Hull). Ersatz durch einen Bildraum-Kantenpass (Normale/Tiefe/IDs,
   referenzen.md A4) prüfen.
5. **Weicher Schatten:** drei `AccumulativeShadows` ist Y-oben (gedrehte Gruppe), braucht `alphaTest` ≈ Lichtsumme
   und startet bei jedem Rendern der Komponente neu (darum `memo`); die Pause in der Bewegung setzt drei-intern
   `frames` herab (Abkürzung im Code markiert). Bei flachen Teilen (klein) liegt der Schatten fast ganz unter dem Teil.
   Im Röntgen-Modus ausgeblendet (dunkle Flecken durch transparente Körper).
6. **Keine Batch-/Instanz-Zeichnung:** 3–4 Draw Calls je Körper (Fläche, Silhouette, Kanten, ggf. verdeckte Kanten).
7. **Auswahl-Umriss verdeckt** (xRay) im hellen Theme sehr blass; Farbe gegen Codex-Zielbild abgleichen.
8. **Raster:** Token-Alpha nur angenähert (Mischung über `viewer-background-bottom`), Ausblendung fest bei 4,5 R statt
   `--cs-viewer-grid-fade`.
9. **Nicht geprüft:** Kantenflackern während der Bewegung (nur Ruhefotos), Studio-HDRIs von Poly Haven (nur
   RoomEnvironment), WebGPU-Vergleich, Picking/echter Hover.

## Fotos

Aus dem Lauf `PB_GPU=high` (alle 26 PNG unter `.lokal/prototyp-messung/fotos-high/`):

| | |
|---|---|
| ![klein hell](fotos/prototyp/klein-hell.webp) | ![klein dunkel](fotos/prototyp/klein-dunkel.webp) |
| ![Baugruppe hell](fotos/prototyp/baugruppe-hell.webp) | ![Baugruppe dunkel](fotos/prototyp/baugruppe-dunkel.webp) |
| ![Baugruppe flach](fotos/prototyp/baugruppe-flach.webp) | ![Knoten 500k](fotos/prototyp/gross500k-hell.webp) |
| ![Auswahl Körper](fotos/prototyp/baugruppe-auswahl-hell.webp) | ![Auswahl Fläche dunkel](fotos/prototyp/klein-auswahl-dunkel.webp) |
| ![Verdeckte Kanten](fotos/prototyp/baugruppe-modus3.webp) | ![Röntgen](fotos/prototyp/baugruppe-modus4.webp) |
| ![Drahtmodell](fotos/prototyp/baugruppe-modus5.webp) | |
