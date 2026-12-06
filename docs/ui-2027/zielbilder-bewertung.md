# Zielbilder 2027 – Bewertung

Gutachten der Codex-Zielbilder (`.lokal/codex/<auftrag>/A|B|C.png`) nach dem Raster 1–5; Punkt 7 und 10 entfallen, Punkt 11 nur bei Aufträgen mit 3D-Ansicht im Mittelpunkt (sonst –). „formular“ ist nicht bewertet: dort liegen nur Prompts, keine Bilder.

## arbeitsbereich-hell

| Variante | 1 Hier. | 2 Auff. | 3 Kont. | 4 Kons. | 5 Zust. | 6 Dichte | 8 Texte | 9 Barr. | 11 3D | Mittel | Min |
|---|---|---|---|---|---|---|---|---|---|---|---|
| **A** | 5 | 4 | 5 | 4 | 4 | 4 | 4 | 4 | 4 | 4,22 | 4 |
| B | 5 | 4 | 5 | 4 | 4 | 5 | 3 | 4 | 4 | 4,22 | 3 |
| C | 3 | 5 | 4 | 3 | 4 | 3 | 3 | 4 | 4 | 3,67 | 3 |

**Beste Variante: A.** A ist das ruhigste und vollständigste Fenster: alle verlangten Bereiche, Texte und Statusleisten-Einträge stimmen, die gewählte Fläche ist klar blau, die Auswahlleiste hängt sichtbar an der Fläche. B ist gleich stark aufgebaut, hat aber den Tippfehler „Flächi F12“; C erschlägt mit einem CAD-Menüband (Blech, Zwangsbedingung …), das der Auftrag nicht verlangt.

Bei der Umsetzung zu korrigieren:
- Titel „PartBuddy 2027“ → „PartBuddy“ (keine Jahreszahl im Produktnamen).
- Druckprüfungs-Chip „Druckbereit · 2 Hinweise“ sitzt unten links in der 3D-Ansicht; er gehört in die Titelleiste (von dort öffnet laut Auftrag „druckpruefung“ das Popover).
- Parameter doppelt: als Reiter „Parameter“ und zusätzlich als Abschnitt unter dem Baum – eins von beiden.
- Ansichtsleiste nur Symbole: Darstellungsart ohne Aufklapp-Pfeil, keine Tooltips/Beschriftung sichtbar (vgl. viewport-leisten C).
- Ansichtswürfel ohne Home- und Projektionsknopf.
- Suchfeld-Text abgeschnitten („Suchen oder Befehl …“ passt nicht ganz) – Feld breiter oder kürzerer Platzhalter.

## arbeitsbereich-dunkel

| Variante | 1 Hier. | 2 Auff. | 3 Kont. | 4 Kons. | 5 Zust. | 6 Dichte | 8 Texte | 9 Barr. | 11 3D | Mittel | Min |
|---|---|---|---|---|---|---|---|---|---|---|---|
| A | 4 | 4 | 4 | 3 | 4 | 4 | 4 | 4 | 4 | 3,89 | 3 |
| **B** | 5 | 3 | 4 | 4 | 4 | 5 | 4 | 4 | 4 | 4,11 | 3 |
| C | 3 | 4 | 4 | 3 | 4 | 3 | 3 | 4 | 4 | 3,56 | 3 |

**Beste Variante: B.** B ist die einzige Variante mit wirklich dunkler 3D-Ansicht und zeigt den Arbeitszustand (Streaming-Text, „Baut Haken … 12 s“, „Anhalten“) am klarsten. A und C setzen einen hellen Viewport in das dunkle Fenster, C hat zudem „Verunden“ statt „Verrunden“ im Menüband.

Bei der Umsetzung zu korrigieren:
- Titelleiste fast leer: kein Speicherstatus, kein Modell-Chip, keine Fensterknöpfe – muss dem hellen Fenster entsprechen.
- Die Nutzernachricht fehlt; der Chat beginnt mit der Antwort.
- Eingabefeld ohne Platzhalter, nur Büroklammer und „Anhalten“.
- Untere Werkzeugleiste mit Verschieben/Drehen/Skalieren/Kreis/Fase: fremd gegenüber der verlangten Ansichtsleiste (Darstellung, Schnitt, Messen, Explosion, Bildschirmfoto).
- Modell weicht vom hellen Bild ab (drei Rippen unter dem Haken).
- Ansichtswürfel ohne Home-/Projektionsknopf; Statusleiste nur ein Eintrag.
- Für die Neuerzeugung im Prompt ausdrücklich „dunkle 3D-Ansicht (#111110 → Raster)“ und „gleiche Titelleiste wie hell“ verlangen.

## start

| Variante | 1 Hier. | 2 Auff. | 3 Kont. | 4 Kons. | 5 Zust. | 6 Dichte | 8 Texte | 9 Barr. | Mittel | Min |
|---|---|---|---|---|---|---|---|---|---|---|
| A | 5 | 4 | 5 | 4 | 4 | 4 | 4 | 4 | 4,25 | 4 |
| B | 4 | 4 | 4 | 3 | 4 | 3 | 5 | 4 | 3,88 | 3 |
| **C** | 4 | 5 | 5 | 4 | 4 | 4 | 5 | 4 | 4,38 | 4 |

**Beste Variante: C.** C führt mit der Assistenten-Zeile und dem klaren Knopf „Assistent starten“ am direktesten in die Hauptaufgabe, alle Kacheln, Vorlagen und Kontextmenü-Einträge stimmen. A ist ruhiger, trägt aber „PartBuddy 2027“; B überlagert den Papierkorb-Knopf mit dem Vorlagenbereich und schwebt das Kontextmenü über die Kopfzeile.

Bei der Umsetzung zu korrigieren:
- Reiter „Start“ mit Schließen-X in der Titelleiste – die Startseite ist kein schließbares Dokument.
- Befehlsleiste mit Gruppenbeschriftungen („Projekt“, „Verwaltung“) ist für eine Startseite zu schwer; einfache Knöpfe genügen.
- Akzentblau mehrfach: aktiver Reiter „Zuletzt geöffnet“, Kachelrahmen, Ansichtsumschalter, Primärknopf – Reiter neutral gestalten.
- Gehäuse Sensor und Scharnierbox ohne Druckstatus – „Nicht geprüft“ o. ä. anzeigen, damit jede Kachel denselben Aufbau hat.
- Tastenkappen uneinheitlich: „Strg D“ als eine Kappe, anderswo „Strg“ + „K“ getrennt.

## assistent

| Variante | 1 Hier. | 2 Auff. | 3 Kont. | 4 Kons. | 5 Zust. | 6 Dichte | 8 Texte | 9 Barr. | Mittel | Min |
|---|---|---|---|---|---|---|---|---|---|---|
| **A** | 4 | 4 | 5 | 4 | 4 | 4 | 5 | 4 | 4,25 | 4 |
| B | 4 | 4 | 5 | 4 | 4 | 3 | 5 | 4 | 4,13 | 3 |
| C | 4 | 4 | 5 | 4 | 5 | 3 | 5 | 4 | 4,25 | 3 |

**Beste Variante: A.** A zeigt die drei Zustände ohne Beiwerk und mit klarer Gewichtung: Werkzeugzeilen mit Statussymbol und Dauer, die Rückfrage mit markierter Empfehlung und eigenem Wert, das Kontingent-Ende mit einem eindeutigen nächsten Schritt. B legt 3D-Modelle hinter die Panels, C gibt jedem Panel eigene Fensterknöpfe und einen irreführenden Fortschrittsbalken.

Bei der Umsetzung zu korrigieren:
- Arbeitszustand: alle drei Zeilen sind erledigt, keine läuft – eine laufende Zeile mit Spinner zeigen.
- Knopf heißt „Stoppen“, im Arbeitsbereich „Anhalten“ – ein Wort wählen; das Symbol sieht wie ein Kontrollkästchen aus (gefülltes Stopp-Quadrat).
- Zeitformate gemischt: Kopf „00:12“, Zeilen „2 s“.
- „Antworten“ und „Zu ChatGPT wechseln“ wirken schmal-fett (nicht Inter Semibold).
- Platzhalter „Nachricht eingeben …“ weicht vom Arbeitsbereich ab („Beschreib eine Änderung oder frag etwas …“).
- Fehlerzustand: Eingabe bleibt aktiv, obwohl Claude gesperrt ist – sperren oder Modellauswahl hervorheben.

## befehlssuche

| Variante | 1 Hier. | 2 Auff. | 3 Kont. | 4 Kons. | 5 Zust. | 6 Dichte | 8 Texte | 9 Barr. | Mittel | Min |
|---|---|---|---|---|---|---|---|---|---|---|
| A | 4 | 5 | 4 | 4 | 4 | 4 | 3 | 4 | 4,00 | 3 |
| **B** | 4 | 5 | 4 | 4 | 4 | 4 | 4 | 4 | 4,13 | 4 |
| C | 4 | 5 | 4 | 4 | 4 | 3 | 4 | 4 | 4,00 | 3 |

**Beste Variante: B.** B hat die sauberste Palette: Fokusring am Suchfeld, klar abgesetzte Abschnitte, deaktivierte Zeile mit Grund, alle Zeilen korrekt. A schreibt „Schmapper Ø 4“, C ist als Palette gleich gut, steht aber vor einem lauten Menüband mit fremden Funktionen.

Bei der Umsetzung zu korrigieren:
- Hauptfenster wird nicht abgedunkelt (verlangt war „über dem abgedunkelten Fenster“) – gilt für alle drei.
- Fußzeile mit Tasten als Fließtext; Tastenkappen wie in C verwenden (↑↓, Enter, Tab, >).
- Hintergrund mit Englisch/Denglisch: „Features“, „Bosse (4)“, Menüleiste „Datei … Hilfe“, Dateiendung „.pb“ – im echten Fenster nicht übernehmen.
- Zeilensymbole für Schnittansicht/Schnittkappe generisch – an die Ansichtsleisten-Symbole angleichen.

## einstellungen

| Variante | 1 Hier. | 2 Auff. | 3 Kont. | 4 Kons. | 5 Zust. | 6 Dichte | 8 Texte | 9 Barr. | Mittel | Min |
|---|---|---|---|---|---|---|---|---|---|---|
| A | 4 | 5 | 4 | 4 | 4 | 4 | 4 | 4 | 4,13 | 4 |
| **B** | 5 | 5 | 4 | 5 | 4 | 5 | 5 | 4 | 4,63 | 4 |
| C | 4 | 5 | 4 | 4 | 4 | 3 | 5 | 4 | 4,13 | 3 |

**Beste Variante: B.** B ist am ruhigsten: gruppierte Karten, Hinweistexte in Du-Form, Segmente neutral und Akzentblau nur für die aktive Sektion. A färbt jedes aktive Segment blau und hat im Hintergrund „wirwird“; C steht vor einem Menüband mit Blech/Simulation.

Bei der Umsetzung zu korrigieren:
- Suchfeld im Dialog zeigt „Strg K“ – kollidiert mit der Befehlssuche; weglassen oder Strg F.
- Aktives Segment (weiß auf Hellgrau) hat zu wenig Kontrast – Rahmen bzw. Schatten deutlicher.
- Hintergrund kaum abgedunkelt.
- Ansichtswürfel und Werkzeugleiste im Hintergrund nutzen andere Werkzeuge als der Arbeitsbereich (Skizze, Rechteck, Kreis).

## erststart

| Variante | 1 Hier. | 2 Auff. | 3 Kont. | 4 Kons. | 5 Zust. | 6 Dichte | 8 Texte | 9 Barr. | Mittel | Min |
|---|---|---|---|---|---|---|---|---|---|---|
| A | 5 | 4 | 5 | 4 | 4 | 4 | 4 | 4 | 4,25 | 4 |
| B | 4 | 4 | 4 | 4 | 4 | 4 | 5 | 4 | 4,13 | 4 |
| **C** | 5 | 4 | 5 | 4 | 4 | 4 | 5 | 4 | 4,38 | 4 |

**Beste Variante: C.** C stellt den Status jeder Karte rechtsbündig und eindeutig dar und hat die klarste Fußzeile (Überspringen links, Zurück/Weiter rechts). A ist fast gleichwertig, hat aber einen Darstellungsfehler im Hintergrund („Kaʙelhalter“); B legt den Dialog über eine benutzbare 3D-Ansicht mit Werkzeugen, was beim ersten Start keinen Sinn ergibt.

Bei der Umsetzung zu korrigieren:
- Schritt 1 „SolidCraft“ ist nicht als erledigt (Haken) markiert.
- Hintergrund ist eine Projektliste mit Menüband (Ansicht, Ausrichtung, Raster) – beim ersten Start gibt es keine Projekte; ruhige Fläche verwenden.
- Herstellerzeichen (Anthropic-„A\“, OpenAI-Knoten): Nutzungsrechte prüfen oder neutrale Symbole.
- Weiter-Knopf ist blau gefüllt, die gewählte Karte zusätzlich blau hinterlegt – Kartenhintergrund neutral lassen, nur Rahmen/Radio blau.

## druckpruefung

| Variante | 1 Hier. | 2 Auff. | 3 Kont. | 4 Kons. | 5 Zust. | 6 Dichte | 8 Texte | 9 Barr. | 11 3D | Mittel | Min |
|---|---|---|---|---|---|---|---|---|---|---|---|
| **A** | 5 | 4 | 5 | 4 | 5 | 4 | 5 | 4 | 4 | 4,44 | 4 |
| B | 5 | 4 | 5 | 4 | 4 | 5 | 5 | 4 | 4 | 4,44 | 4 |
| C | 4 | 5 | 3 | 4 | 4 | 3 | 4 | 4 | 3 | 3,78 | 3 |

**Beste Variante: A.** A erfüllt alle verlangten Teile einschließlich des erklärenden Tooltips an der Prüfebene „PD“, die betroffenen Flächen sind am Modell markiert und beschriftet (58°, 0,9 mm). B ist gleich stark und am Chip verankert, der Tooltip erklärt aber nichts; C zeigt ein Gehäuse, während die Befunde von „Haken-Unterseite“ sprechen.

Bei der Umsetzung zu korrigieren:
- Popover hängt nicht sichtbar am Chip (kein Pfeil, eigenes X) – wirkt wie ein Seitenpanel.
- Chip zeigt „2 Hinweise“; im Arbeitsbereich heißt er „Druckbereit · 2 Hinweise“ – angleichen.
- Projektname „Hakenhalter“ statt „Akkuschrauber-Halter“.
- Befund „braucht Stütze“ (58° > 55°) in Warn-Gelb; das Overlay-Raster nennt über 55° rot – Stufe und Farbe vereinheitlichen.
- Nummern-Marker wie in B (Befund ↔ Stelle am Modell) übernehmen.

## kontextmenue

| Variante | 1 Hier. | 2 Auff. | 3 Kont. | 4 Kons. | 5 Zust. | 6 Dichte | 8 Texte | 9 Barr. | Mittel | Min |
|---|---|---|---|---|---|---|---|---|---|---|
| A | 4 | 4 | 4 | 3 | 4 | 4 | 5 | 4 | 4,00 | 3 |
| **B** | 4 | 5 | 4 | 4 | 4 | 4 | 5 | 4 | 4,25 | 4 |
| C | 4 | 5 | 5 | 4 | 5 | 3 | 4 | 4 | 4,25 | 3 |

**Beste Variante: B.** B hat beschriftete Schnellaktionen, Zeilensymbole, ein Material-Untermenü mit Farbfeldern und den Sperr-Tooltip; der gewählte Körper ist umrandet. A hat unbeschriftete Schnellsymbole und einen dekorativen Verlauf in der Baum-Auswahl; C ist inhaltlich am vollständigsten, aber Menüband und „Features“ machen es unruhig.

Bei der Umsetzung zu korrigieren:
- Menü (2) hängt im dunklen Teil am Körper in der 3D-Ansicht statt an der Baumzeile (das zeigt nur C richtig).
- Ansichtswürfel mit Abkürzungen „Z/V/R“ statt „Oben/Vorne/Rechts“.
- Untermenü nur hell, Sperr-Tooltip nur dunkel – beide Zustände in beiden Themen zeigen.
- Baumeintrag „Halterung“ doppelt (Gruppe und Kind gleich benannt).

## menue-tooltip

| Variante | 1 Hier. | 2 Auff. | 3 Kont. | 4 Kons. | 5 Zust. | 6 Dichte | 8 Texte | 9 Barr. | Mittel | Min |
|---|---|---|---|---|---|---|---|---|---|---|
| **A** | 4 | 4 | 4 | 5 | 5 | 5 | 5 | 4 | 4,50 | 4 |
| B | 4 | 4 | 4 | 3 | 4 | 4 | 4 | 4 | 3,88 | 3 |
| C | 3 | 4 | 4 | 3 | 4 | 3 | 4 | 4 | 3,63 | 3 |

**Beste Variante: A.** A ist das sauberste Komponentenblatt: Tastenkappen überall echte Kappen, Häkchen im Untermenü, Tooltip mit Kürzel, Sperr-Tooltip mit Grund, Legende. B und C schreiben Kürzel im Tooltip als Text „[Strg] [Z]“, C färbt zusätzlich Hover-Zeilen akzentblau und zeigt ein Menüband mit Blech/Sweepen/Loften.

Bei der Umsetzung zu korrigieren:
- Tastenlegende sehr knapp (Strg, Umschalt, F2) – Entf, Esc, Alt ergänzen.
- „In den Papierkorb“ ohne Kürzel „Entf“ (im Start-Kontextmenü vorhanden).
- Logo-Zeichen weicht von den anderen Bildern ab (in jedem Bild ein anderes Logo).

## dialog

| Variante | 1 Hier. | 2 Auff. | 3 Kont. | 4 Kons. | 5 Zust. | 6 Dichte | 8 Texte | 9 Barr. | Mittel | Min |
|---|---|---|---|---|---|---|---|---|---|---|
| A | 5 | 4 | 5 | 4 | 5 | 4 | 4 | 4 | 4,38 | 4 |
| B | 4 | 4 | 4 | 4 | 3 | 4 | 5 | 4 | 4,00 | 3 |
| **C** | 5 | 4 | 5 | 4 | 5 | 4 | 5 | 4 | 4,50 | 4 |

**Beste Variante: C.** C zeigt beide Dialoge mit klarer Kopf-/Körper-/Fußgliederung, abgedunkeltem Fenster und sichtbarem Fokusring auf „Abbrechen“. A ist ähnlich, hat aber ein Cursor-Artefakt im Knopf „Speichern“ und „Features“ im Hintergrund; B dunkelt nicht ab.

Bei der Umsetzung zu korrigieren:
- Werkzeugknopf „Drucken“ im Hintergrund ist mehrdeutig (Papierdruck?) – „An Drucker senden“ oder entfernen.
- Fokusring prüfen: 2 px Ring mit 2 px Abstand ist angedeutet, im Hellen aber kaum vom Rahmen unterscheidbar.
- Notizfeld mit Größengriff – bei 13-px-Formularen eher weglassen.

## toast-status

| Variante | 1 Hier. | 2 Auff. | 3 Kont. | 4 Kons. | 5 Zust. | 6 Dichte | 8 Texte | 9 Barr. | Mittel | Min |
|---|---|---|---|---|---|---|---|---|---|---|
| **A** | 4 | 4 | 4 | 4 | 4 | 4 | 5 | 4 | 4,13 | 4 |
| B | 4 | 4 | 4 | 4 | 3 | 4 | 4 | 4 | 3,88 | 3 |
| C | 4 | 4 | 4 | 4 | 5 | 3 | 4 | 4 | 4,00 | 3 |

**Beste Variante: A.** A zeigt alle vier Toasts vollständig mit Schließen-X, Fortschrittsbalken und nächsten Schritten, hell und dunkel identisch. B fehlt das Schließen an den Toasts und nennt sich „PartBuddy Studio“; C hat die besseren Inline-Banner im Panel, ist aber durch das Menüband deutlich unruhiger.

Bei der Umsetzung zu korrigieren:
- Inline-Banner stehen als eigener Block „Status“ oben im Fenster statt in einem Panel; Banner aus C (im Druckprüfungs-Panel) übernehmen.
- Banner wiederholen nur die Toasts – inline braucht eigene, panelbezogene Inhalte.
- ~~Aktionen als akzentblaue Links – als Text-Knöpfe in Textfarbe gestalten.~~ Überholt (Manuel 06.12.2026): Textaktionen
  akzentblau wie im Zielbild, Unterstrich erst beim Hovern (`textActionClass`, `Button variant="text"`).
- Fortschritts-Toast ohne „Abbrechen“.

## zustaende

| Variante | 1 Hier. | 2 Auff. | 3 Kont. | 4 Kons. | 5 Zust. | 6 Dichte | 8 Texte | 9 Barr. | Mittel | Min |
|---|---|---|---|---|---|---|---|---|---|---|
| **A** | 5 | 4 | 5 | 4 | 4 | 5 | 5 | 4 | 4,50 | 4 |
| B | 4 | 4 | 3 | 4 | 4 | 4 | 5 | 4 | 4,00 | 3 |
| C | 4 | 4 | 5 | 4 | 5 | 4 | 5 | 4 | 4,38 | 4 |

**Beste Variante: A.** A ist am ruhigsten und lesbarsten: jeder Zustand hat Text und Aktion, der Ladezustand ist ein sauberes Skelett. C ist fast gleichwertig (mit Symbol im Leerzustand), trägt aber ein Menüband; B zeigt „Noch keine Körper“ neben einem fertigen Modell.

Bei der Umsetzung zu korrigieren:
- Leerzustand „Struktur“ ohne Symbol – verlangt war Symbol + Text + Aktion (C macht es vor).
- Chat-Start ohne Eingabefeld.
- Rechtsbündige Zustandsnamen („Leer“, „Wird geladen“, „Fehler“, „Erfolg“) sind Blattbeschriftung, nicht UI – nicht übernehmen.
- Fehlerzustand ohne Ursache/Details-Link.

## viewport-leisten

| Variante | 1 Hier. | 2 Auff. | 3 Kont. | 4 Kons. | 5 Zust. | 6 Dichte | 8 Texte | 9 Barr. | 11 3D | Mittel | Min |
|---|---|---|---|---|---|---|---|---|---|---|---|
| A | 4 | 3 | 4 | 4 | 4 | 4 | 5 | 4 | 4 | 4,00 | 3 |
| B | 4 | 5 | 4 | 4 | 4 | 4 | 3 | 4 | 3 | 3,89 | 3 |
| **C** | 4 | 5 | 5 | 4 | 5 | 4 | 5 | 4 | 4 | 4,44 | 4 |

**Beste Variante: C.** C trifft die verlangten Gruppen und Wörter genau (Explosion, Montage, Druckplatte, Bildschirmfoto), zeigt das offene Darstellungs-Popover, die Schnittebene mit Maß am Modell und ein angedocktes Panel. A hat nur Symbole ohne Beschriftung; B schreibt „Screenshot“ und „Baugruppe“ statt „Bildschirmfoto“/„Montage“ und schneidet senkrecht, obwohl XY gewählt ist.

Bei der Umsetzung zu korrigieren:
- „Drahtgitter“ im Popover, im Darstellungsblatt „Drahtmodell“ – ein Wort.
- F1–F5 für Darstellungsarten: F1 ist unter Windows die Hilfe – andere Belegung.
- „Schließen Esc“ ist nur Text unter „Übernehmen“ – als Knopf gestalten.
- Auswahlleiste mit vier unklaren Symbolen (Plus, Pfeil-raus, Auge, Papierkorb) – Tooltips/Beschriftung.
- Reiter „Werkzeug/Eigenschaften“ über dem Schnittpanel verlangt niemand – prüfen.

## darstellungsarten

| Variante | 1 Hier. | 2 Auff. | 3 Kont. | 4 Kons. | 5 Zust. | 6 Dichte | 8 Texte | 9 Barr. | 11 3D | Mittel | Min |
|---|---|---|---|---|---|---|---|---|---|---|---|
| A | 4 | 4 | 4 | 4 | 3 | 5 | 5 | 4 | 4 | 4,11 | 3 |
| **B** | 5 | 4 | 4 | 4 | 5 | 4 | 5 | 4 | 4 | 4,33 | 4 |
| C | 4 | 4 | 4 | 4 | 5 | 3 | 4 | 4 | 4 | 4,00 | 3 |

**Beste Variante: B.** B zeigt alle sechs Modi gleich ausgerichtet und gut unterscheidbar; die Beschriftungen sind gleich als Auswahl-Chip gestaltet, wie sie in der App auftauchen. In A fehlen im dunklen Feld die Kanten (der Modus ist damit nicht erkennbar); C bettet das Raster in ein Fenster mit Menüband (Trimmen, Sweepen, Loften) und erfundenen Werten.

Bei der Umsetzung zu korrigieren:
- Navigationsleiste in der mittleren unteren Kachel gehört nicht in das Vergleichsblatt.
- Geometrie nicht exakt gleich: im Feld „Schattiert“ hat die Platte unten einen Fuß/Wulst, in den anderen nicht.
- Senkbohrungen sind in „Schattiert“ kaum als Senkung erkennbar.
- Die Etiketten „Schattiert mit Kanten“ etc. später identisch zum Darstellungs-Popover benennen.

## viewcube-griffe

| Variante | 1 Hier. | 2 Auff. | 3 Kont. | 4 Kons. | 5 Zust. | 6 Dichte | 8 Texte | 9 Barr. | 11 3D | Mittel | Min |
|---|---|---|---|---|---|---|---|---|---|---|---|
| A | 4 | 4 | 4 | 4 | 5 | 4 | 4 | 4 | 4 | 4,11 | 4 |
| **B** | 5 | 4 | 4 | 4 | 5 | 5 | 4 | 4 | 4 | 4,33 | 4 |
| C | 4 | 4 | 4 | 4 | 5 | 3 | 3 | 4 | 4 | 3,89 | 3 |

**Beste Variante: B.** B zeigt Würfel mit sichtbaren Kanten- und Eckzonen samt Hover, Home und Projektionsumschalter, Achsenkreuz, Verschiebe- und Drehgriff mit Ebenenflächen, in beiden Themen ruhig. A ist ähnlich, wirkt aber schwerer; C umgibt jedes Element mit Leisten und belegt „Strg K“ für „Ausrichtung“.

Bei der Umsetzung zu korrigieren:
- Drehringe falsch eingefärbt: der waagerechte Ring (Drehung um Z) muss blau sein, ist grün (gilt für alle drei Varianten).
- Wertlabel „+12,5 mm“ schwebt ohne Bezug zum gezogenen Pfeil – an die Pfeilspitze setzen.
- „Perspektive“ hier, „Perspektivisch“ in den Einstellungen – ein Wort; „Ortho“ ausschreiben oder überall kürzen.
- Die Beschriftungen „Hell“/„Dunkel“ oben sind Blattbeschriftung, kein UI.

## messen-schnitt

| Variante | 1 Hier. | 2 Auff. | 3 Kont. | 4 Kons. | 5 Zust. | 6 Dichte | 8 Texte | 9 Barr. | 11 3D | Mittel | Min |
|---|---|---|---|---|---|---|---|---|---|---|---|
| **A** | 5 | 4 | 4 | 3 | 5 | 5 | 5 | 4 | 4 | 4,33 | 3 |
| B | 4 | 4 | 4 | 3 | 5 | 4 | 4 | 4 | 4 | 4,00 | 3 |
| C | 3 | 5 | 4 | 3 | 5 | 2 | 3 | 4 | 3 | 3,56 | 2 |

**Beste Variante: A.** A zeigt alle Fangmarker (Eckpunkt, Kantenmitte, Kreismitte) mit Legende, beide Messungen und einen sauberen Schnitt mit Kappe, Schraffur, dunkler Kontur und Ebenengriff – ohne Ablenkung. B färbt die Kappe akzentblau (Akzent ist für Auswahl reserviert); C ist mit Menüband, fünf Panels und „Snappen“/„Empf. Schichthöhe“ überladen.

Bei der Umsetzung zu korrigieren:
- Schnittkappe orange-gelb – keine Palettenfarbe (Grund: der Auftrag verlangt „farbige Kappe“ ohne Farbe). Im Prompt eine Kappenfarbe festlegen, z. B. dunkleres Bauteilgrau mit Schraffur.
- Messlinie liegt waagerecht auf der Kante, trotzdem „ΔZ 12,8“ – Linie räumlich schräg führen oder Werte anpassen.
- Kreismitte-Fangmarker ohne zugehörige Messung.
- „Strg P“ als Kürzel für Schnitt widerspricht „Alt S“ aus Befehlssuche und Kontextmenü.

## druckbarkeit-overlay

| Variante | 1 Hier. | 2 Auff. | 3 Kont. | 4 Kons. | 5 Zust. | 6 Dichte | 8 Texte | 9 Barr. | 11 3D | Mittel | Min |
|---|---|---|---|---|---|---|---|---|---|---|---|
| A | 5 | 4 | 4 | 3 | 3 | 4 | 5 | 4 | 3 | 3,89 | 3 |
| B | 4 | 3 | 4 | 3 | 3 | 4 | 5 | 4 | 2 | 3,56 | 2 |
| **C** | 4 | 5 | 5 | 3 | 4 | 3 | 4 | 4 | 4 | 4,00 | 3 |

**Beste Variante: C.** C färbt am plausibelsten (rot unter dem Lagerauge, gelb an den Übergängen) und verbindet Legende, Wandstärken-Einsatz und Befundliste. A färbt Deckflächen teils grau, teils grün; B markiert die aufliegende Unterseite und senkrechte Langlochwände rot, was physikalisch falsch ist.

Bei der Umsetzung zu korrigieren:
- Druckbett fehlt in allen drei Varianten (nur Bodenraster) – im Prompt als Druckplatte des P1S beschreiben.
- Grün/Gelb/Rot sind Neonfarben statt der Statusfarben #287c3a / #a15b00 / #cd3010.
- Menüleiste plus Menüband mit Sweepen, Loft, Kollision und Reiter „KI-Design“ – nicht verlangt.
- „Features“ englisch, Roboter-Avatar im Assistenten.
- Der Wandstärken-Einsatz hat keinen Ein/Aus-Schalter; Legende schaltet nur gemeinsam.

## Gesamtübersicht

| Richtung | Mittel über 18 Aufträge | beste Variante in |
|---|---|---|
| A | 4,19 | 7 Aufträgen |
| B | 4,10 | 6 Aufträgen |
| C | 4,04 | 5 Aufträgen |

**Richtung A („Ruhig und dicht“) schneidet am besten ab**, knapp vor B („Studio“). C verliert fast überall an Dichte und Texten: das Menüband bringt Funktionen, die PartBuddy nicht hat (Blech, Sweepen, Loften, Zwangsbedingung, Simulation), und englische Begriffe wie „Features“. Für die Umsetzung: Grundgerüst aus A, schwebende Elemente (Popover am Chip, Nummern-Marker, Einstellungsdialog) aus B, Einzelstücke aus C (Assistenten-Zeile der Startseite, Darstellungs-Popover, Tastenkappen in der Paletten-Fußzeile, Inline-Banner im Panel).

**In keiner Variante alle Punkte ≥ 4 – neu erzeugen:** arbeitsbereich-dunkel, messen-schnitt, druckbarkeit-overlay.

Durchgehende Mängel, die in jedem Prompt nachgeschärft werden sollten: in jedem Bild ein anderes Logo; „PartBuddy 2027“/„PartBuddy Studio“ als Produktname; Kürzel teils als Text „[Strg] [Z]“ statt Tastenkappen; dunkles Thema mit heller 3D-Ansicht; Akzentblau für Links und Hover; Wörter zwischen den Bildern uneinheitlich (Anhalten/Stoppen, Perspektive/Perspektivisch, Drahtmodell/Drahtgitter). Keine Variante nutzt Monospace-Schrift.

## Nachtrag (04.12.2026)

Bewertet nach demselben Raster, nur nach Bild und den Absätzen „Subject“, „Real content“ und „Design system“ des Prompts. Punkt 11 entfällt beim Formular (keine 3D-Ansicht).

### formular

| Variante | 1 Hier. | 2 Auff. | 3 Kont. | 4 Kons. | 5 Zust. | 6 Dichte | 8 Texte | 9 Barr. | 11 3D | Mittel | Min |
|---|---|---|---|---|---|---|---|---|---|---|---|
| **A** | 5 | 4 | 4 | 4 | 5 | 5 | 5 | 4 | – | 4,50 | 4 |
| B | 4 | 4 | 4 | 4 | 4 | 3 | 5 | 4 | – | 4,00 | 3 |
| C | 4 | 4 | 5 | 4 | 4 | 4 | 5 | 5 | – | 4,38 | 4 |

**Beste Variante: A.** Klares Raster Steuerelement × Zustand, hell und dunkel deckungsgleich, Ungültig-Zustand mit Meldung am Namensfeld („Name fehlt“) und am Schieberegler, Deaktiviert-Spalte mit Grund im Kopf („Profil ist schreibgeschützt“). B hängt eine ungefragte 3D-Ansicht an und ersetzt im Deaktiviert-Zustand die Werte durch sechsfach wiederholte Sperrtexte; C bringt eine ungefragte Reiterleiste und zeigt den Fehler nur am Schieberegler.

Mängel von A:
- Fokusring ohne die verlangten 2 px Abstand, nur Umrandung mit leichtem Schein (C macht es an Radio, Schalter und Regler richtig).
- Ungültig-Zustand färbt auch Auswahl, Segmente und Suche rot, ohne Meldung – wirkt wie ein Sammelfehler.
- Hover beim Kontrollkästchen und Radio kaum vom Standard zu unterscheiden.
- Deaktivierte Texte hell auf hell, Kontrast knapp.
- Zahlenfeld ohne getrennte Einheit; Zeilenbeschriftungen „Ausrichtung“ und „Stützen erlauben“ doppelt (Radio bzw. Schalter).

### arbeitsbereich-dunkel-2

| Variante | 1 Hier. | 2 Auff. | 3 Kont. | 4 Kons. | 5 Zust. | 6 Dichte | 8 Texte | 9 Barr. | 11 3D | Mittel | Min |
|---|---|---|---|---|---|---|---|---|---|---|---|
| A | 4 | 4 | 4 | 5 | 5 | 4 | 4 | 4 | 4 | 4,22 | 4 |
| **B** | 5 | 4 | 4 | 5 | 4 | 5 | 5 | 4 | 5 | 4,56 | 4 |
| C | 4 | 5 | 5 | 4 | 4 | 3 | 4 | 4 | 4 | 4,11 | 3 |

Alle drei halten das Dunkelthema durch, auch in der 3D-Ansicht. **Beste Variante: B.** Ruhigste Hierarchie, sauberstes Teil mit dunklen Kanten, und die Auswahl liegt genau auf der Innenkante, die der Assistent gerade abrundet – das Bild erklärt den Vorgang selbst. A ist vollständig, aber das Assistentenfeld bleibt zur Hälfte leer und die Zeitleiste besteht aus gleichen Würfelsymbolen; C überlädt mit Menüband, Eigenschaften und Zeitleiste und nutzt das Blau für zwei gefüllte Reiter zusätzlich.

Mängel von B:
- Eingabefeld leer, ohne Platzhalter; neben „Anhalten“ fehlt ein sichtbarer Bezug zur Eingabe.
- Zwei Ladekreise übereinander (Antwortzeile und „Baut Haken … 12 s“), kein Schreibcursor im Streaming-Text.
- Struktur ohne Parameter-Bereich, Statusleiste nur „SolidCraft verbunden · mm“.
- Assistent schwebt über der 3D-Ansicht und verdeckt bei schmalerem Fenster das Teil.
- Nutzernachricht weicht vom Vorgabetext ab („runde die Innenkante ab“ ohne 2 mm).

### messen-schnitt-2

| Variante | 1 Hier. | 2 Auff. | 3 Kont. | 4 Kons. | 5 Zust. | 6 Dichte | 8 Texte | 9 Barr. | 11 3D | Mittel | Min |
|---|---|---|---|---|---|---|---|---|---|---|---|
| A | 4 | 4 | 4 | 3 | 3 | 5 | 4 | 4 | 2 | 3,67 | 2 |
| **B** | 5 | 4 | 4 | 4 | 4 | 5 | 3 | 4 | 4 | 4,11 | 3 |
| C | 3 | 5 | 5 | 4 | 4 | 2 | 3 | 4 | 4 | 3,78 | 2 |

**Beste Variante: B.** Schnittkappe in gedämpftem Terrakotta mit feiner Schraffur und dunkler Schnittkontur, Ebene mit Griff und Pfeil, Fangmarken in Bernstein, beide Werkzeugleisten kompakt unten. A färbt die Kappe zu grell orange, die Kappe passt nicht zur Ebene und beide Gehäusehälften bleiben stehen (physikalisch unmöglich), eine Fangmarke schwebt neben dem Teil, dazu „PartBuddy 2027“. C ist inhaltlich am vollständigsten (Fang-Liste, Messwerttabelle, Schnittebenen-Panel), erstickt aber im Menüband mit Fertigung, Zeichnung, Werkstatt, Kollision.

Mängel von B (Punkte unter 4: Texte):
- „Design“ und „Druck-Check“ statt deutscher Begriffe; Knopf „Drucken …“ gehört nicht in dieses Bild und streift die Slicer-Grenze.
- Kantenmitte nur als kleiner Strich, nicht als eigene Form erkennbar.
- Messlinie endet oben auf der Augenkante statt an einer klar markierten Fangstelle.
- Beim Schnitt bleibt die Rippe vor der Ebene stehen, obwohl die Kappe sichtbar ist – leichte Unstimmigkeit.
- Keine Legende der Fangmarken (A hat sie unten).

### druckbarkeit-overlay-2

| Variante | 1 Hier. | 2 Auff. | 3 Kont. | 4 Kons. | 5 Zust. | 6 Dichte | 8 Texte | 9 Barr. | 11 3D | Mittel | Min |
|---|---|---|---|---|---|---|---|---|---|---|---|
| A | 4 | 4 | 4 | 4 | 3 | 5 | 5 | 3 | 3 | 3,89 | 3 |
| **B** | 5 | 4 | 4 | 4 | 4 | 5 | 5 | 4 | 5 | 4,44 | 4 |
| C | 4 | 5 | 4 | 3 | 4 | 3 | 4 | 4 | 4 | 3,89 | 3 |

**Beste Variante: B.** Einzige mit klar erkennbarer Druckplatte (helle Platte mit Kontur und Raster); rot nur die Unterseite des Hakens, bernstein an den Fasen am Übergang zur Platte und an der Hakenspitze, grüner Saum an der aufliegenden Unterseite. Legende mit Schalter und beschrifteten Stufen. A hat kein Druckbett, nur Bodenraster, und drei unbeschriftete Farbfelder neben einem einzigen Satz. C zeigt das Bett nur angeschnitten, färbt „ok“ in der Legende grün (am Teil grau), meldet „Druckbar“ trotz roter Stützfläche und „Min. Wandstärke 1,6 mm“ trotz violetter Stelle unter 1,2 mm.

Mängel von B:
- Logo als „F“ mit blauem Punkt statt PartBuddy-Logo.
- Werkzeugleiste nur aus Symbolen, „Strg K“ ohne Bezeichnung.
- Wandstärken-Einsatz ohne eigenen Schalter und ohne Legendenzeile.
- Stufen „> 45° – 55°“ mit Leerzeichen um den Strich, uneinheitlich zur Kopfzeile „45–55°“.
- Rot und Bernstein leicht kräftiger als #e54d2e/#ffc53d.

### Ergebnis Nachtrag

| Auftrag | beste Variante | Mittel | alle Punkte ≥ 4 |
|---|---|---|---|
| formular | A | 4,50 | ja |
| arbeitsbereich-dunkel-2 | B | 4,56 | ja |
| messen-schnitt-2 | B | 4,11 | nein (Texte 3) |
| druckbarkeit-overlay-2 | B | 4,44 | ja |

Für messen-schnitt reicht ein Nachschärfen von B: Kopfleiste mit „Konstruktion“/„Druckprüfung“ statt „Design“/„Druck-Check“, kein Knopf „Drucken“, Kantenmitte als Dreieck, Fang-Legende unten.
