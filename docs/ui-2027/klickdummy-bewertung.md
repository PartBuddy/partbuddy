# Klickdummy 2027 – Bewertung gegen die Zielbilder

Grundlage: 33 Fotos aus `fotos/klickdummy/`, Zielbilder aus `zielbilder/`, axe WCAG 2.2 AA (0 Verstöße).
Raster 1–5, 5 = Niveau der besten Profi-Desktop-Werkzeuge 2027. Bestanden = alle Punkte ≥ 4.
Punkt 7 entfällt (Standbilder), Punkt 11 nur bei Bereichen mit 3D-Ansicht.
Harte Ausschlüsse: keine Monospace-Schrift gefunden; englische Texte nur in der Befehlssuche (→ Punkt 8 ≤ 2).

| Bereich | 1 Hier. | 2 Auff. | 3 Kontext | 4 Konsist. | 5 Zust. | 6 Dichte | 8 Texte | 9 A11y | 10 Treue | 11 3D | Min | Ergebnis |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Arbeitsbereich (hell/dunkel, Fläche, Auswahl) | 4 | 3 | 4 | 3 | 3 | 4 | 4 | 3 | 2 | 2 | 2 | nicht bestanden |
| Arbeitsbereich leer | 4 | 4 | 4 | 3 | 3 | 3 | 4 | 4 | 4 | 3 | 3 | nicht bestanden |
| Assistent (arbeitet, Rückfrage, Kontingent) | 4 | 4 | 3 | 4 | 3 | 4 | 3 | 4 | 3 | – | 3 | nicht bestanden |
| Druckprüfung | 3 | 4 | 4 | 3 | 4 | 3 | 4 | 4 | 2 | 2 | 2 | nicht bestanden |
| Start (inkl. leer, lädt, Fehler) | 4 | 4 | 4 | 3 | 3 | 4 | 4 | 4 | 3 | – | 3 | nicht bestanden |
| Befehlssuche | 4 | 4 | 4 | 2 | 4 | 4 | 2 | 4 | 3 | – | 2 | nicht bestanden |
| Einstellungen (inkl. Suche) | 4 | 4 | 4 | 4 | 3 | 4 | 4 | 4 | 3 | – | 3 | nicht bestanden |
| Erststart | 4 | 4 | 2 | 4 | 3 | 4 | 4 | 3 | 3 | – | 2 | nicht bestanden |
| Formular (Vorlage anpassen) | 4 | 4 | 4 | 4 | 4 | 4 | 3 | 4 | 3 | – | 3 | nicht bestanden |
| Dialog + Löschen-Dialog | 5 | 4 | 4 | 4 | 4 | 5 | 5 | 4 | 4 | – | 4 | **bestanden** |
| Kontextmenü (Baum) | 4 | 4 | 4 | 4 | 4 | 4 | 4 | 4 | 3 | – | 3 | nicht bestanden |
| Menü + Tooltip | 4 | 4 | 4 | 4 | 4 | 4 | 4 | 4 | 4 | – | 4 | **bestanden** |
| Toast | 4 | 4 | 3 | 3 | 4 | 3 | 4 | 4 | 3 | – | 3 | nicht bestanden |

## Nachbesserungen je nicht bestandenem Punkt

### Arbeitsbereich
- **2 Auffindbarkeit:** Die Ansichtsleiste hat 13 kleine Icons ohne Beschriftung (Gitter, Tabelle, Dreieck), deren Bedeutung man nicht erkennt. Gruppen beschriften oder auf 5–6 Kernwerkzeuge kürzen wie im Zielbild (Ansicht, Schnitt, Messen, Ebenen, Foto). Es fehlt der ViewCube: Statt Haus- und Zoom-Knopf gehört oben rechts ein Würfel mit Oben/Vorne/Rechts hin.
- **4 Konsistenz:** In `flaeche-*` ist im Baum „Haken“ gewählt, hervorgehoben ist aber die Rückwand (Grundplatte). Baumauswahl und Modell-Hervorhebung müssen dasselbe Element zeigen. Im Zustand „arbeitet“ steht oben weiter der grüne Chip „Druckbereit“, obwohl im Chat „Druckprüfung läuft“ angezeigt wird. Die Statusleiste wiederholt den ersten Vorschlag als unterstrichenen Link („An Bambu Studio senden“, „Anhalten“). Das ist ein dritter Stil neben Knopf und Chip und sollte weg.
- **5 Zustände:** Während der Prüfung braucht der Chip den Zustand „Prüft …“ (Spinner, neutral). Ist „Exportieren“ im leeren Projekt deaktiviert, gehört ein Grund in einen Tooltip.
- **9 Barrierefreiheit:** Viele Texte sind 12–13 px groß (Reiter, Statusleiste, Baum), die Icons der Ansichtsleiste sind hellgrau auf Weiß. Die Flächen-Hervorhebung ist im Dunkelmodus ein blasses Blaugrau ohne kräftige Kante. Mindestens 13/14 px verwenden, Icons in voller Textfarbe zeichnen und die Auswahl mit einer 2-px-Akzentkante versehen.
- **10 Treue:** Gegenüber dem Zielbild fehlen der Abschnitt „Parameter“ unter dem Baum (Plattenhöhe, Hakenweite), die gewählte Fläche mit Bearbeitungsleiste direkt am Modell (Stift, Pfeil, Kopieren, Löschen mit Linie zur Fläche) und der Prüf-Chip unten im Viewport („Druckbereit · 2 Hinweise“). Das dunkle Zielbild arbeitet mit schwebenden Panels, das Foto nur mit eingefärbtem hellem Layout.
- **11 3D:** Das Modell ist ein kantiger Block mit gefasten statt gerundeten Ecken und harten schwarzen Umrisslinien, an der Fase oben sieht man Linien-Artefakte. Der „Haken“ ist eine flache Wanne mit Schlitz und kein Haken. Im Zielbild ist das Teil weich verrundet und hat eine Kehle zwischen Platte und Haken. Im Dunkelmodus fehlen Bodenschatten und Ambient Occlusion, das Teil schwebt.

### Arbeitsbereich leer
- **4 Konsistenz / 6 Dichte:** Derselbe Aufruf steht dreimal da: „Im Chat beschreiben“ links, die Vorschläge im Assistenten und ein Link in der Statusleiste. Einer davon reicht als Hauptaktion (links oder im Chat), der Link in der Statusleiste fällt weg. Der Platzhalter „Beschreib eine Änderung …“ passt in einem leeren Projekt nicht und sollte „Beschreib dein Teil …“ lauten.
- **5 Zustände:** Die Ansichtsleiste ist ohne Körper voll aktiv. Werkzeuge, die einen Körper brauchen, sollten deaktiviert sein und den Grund nennen. Für „Exportieren“ fehlt der Grund ebenfalls.
- **11 3D:** Der leere Viewport ist eine graue Fläche ohne Druckbett und Raster. Raster und Druckplatte sollten auch leer sichtbar sein, damit man die Größe einschätzen kann.

### Assistent
- **3 Kontext:** Im Zustand „arbeitet“ ist „Fortschritt zeigen“ überflüssig, weil der Fortschritt schon zu sehen ist. „Anhalten“ steht doppelt (Eingabefeld und Statusleiste). Im Zustand „Kontingent“ hat „An Bambu Studio senden“ keinen Bezug zur Lage.
- **5 Zustände:** Bei der Rückfrage hat „Eigener Wert“ kein Eingabefeld. Das Zielbild zeigt ein Feld mit „mm“ direkt in der Zeile. Im Zustand „arbeitet“ drehen sich zwei Spinner gleichzeitig („In Arbeit“ und „Druckprüfung läuft“). Es sollte nur ein laufender Schritt markiert sein.
- **8 Texte:** „Umlenken“ ist unklar, besser „Anweisung ändern“. „oben am Chip stehen die Details“ (Druckprüfung) ist Entwicklerjargon, besser „Details siehst du oben unter ‚Druckbereit‘“.
- **10 Treue:** Das Feld „Eigener Wert“ fehlt. Die Zeit steht als „12 s“ statt „00:12“. Ein Knopf „Stoppen“ direkt unter der Schrittliste fehlt, stattdessen steht „Anhalten“ unten im Eingabefeld.

### Druckprüfung
- **1 Hierarchie / 6 Dichte:** Das Popover steht mittig über dem Modell und verdeckt genau die Stellen, um die es geht. Außerdem überlappt es links die Ansichtsleiste (bei x≈488 ist ein Icon angeschnitten). Wie im Zielbild als Panel rechts andocken, damit das Modell frei bleibt.
- **4 Konsistenz:** „Am Modell zeigen“ und „Beheben lassen“ sind gleich gewichtet, im Zielbild ist „Am Modell zeigen“ als Akzent-Umriss hervorgehoben. Nummer-Badge und Warn-Dreieck stehen doppelt vor jedem Befund, eines davon reicht.
- **10 Treue / 11 3D:** Es fehlen die gelb eingefärbten Problemzonen am Modell mit Maßlinien („0,9 mm“, „58°“) und die Zeile „Geprüfte Ebenen“ mit Haken-Chips und Tooltip.

### Start
- **4 Konsistenz:** Im Dunkelmodus sind die Vorschaubilder hell und weiß gerendert und blenden. Sie brauchen dunkle Renderings. Die Vorschau „Akkuschrauber-Halter“ (gerundeter Haken) passt nicht zum Modell im Arbeitsbereich (kantige Wanne).
- **5 Zustände:** Das Lade-Skelett hat Listenform, obwohl die Kachelansicht aktiv ist. Es sollte die Form der Kacheln haben. In „lädt“ und „Fehler“ verschwindet der Abschnitt „Vorlagen“, obwohl er nicht vom Projektordner abhängt. Er sollte stehen bleiben.
- **10 Treue:** Die Vorschaubilder sind oben angeschnitten (Akkuschrauber-Halter, Kabelclip). Das ganze Teil sollte mit Rand im Bild sein. Der Werkzeugleiste fehlen die Gruppenbeschriftungen („Projekt“, „Verwaltung“) aus dem Zielbild.

### Befehlssuche
- **4 Konsistenz:** „Schnitt an dieser Fläche“ und „Schnittansicht“ haben das Stift-Icon (Bearbeiten). Hier gehört ein Schnitt-Icon hin. Die Kategorie-Spalte springt: „Analyse“ steht bei x≈771 statt x≈819, sobald ein Tastenkürzel daneben steht. Die Spalte braucht eine feste Breite.
- **8 Texte (harter Ausschluss):** Unter jedem Befehl stehen englische Zweitzeilen („Section at this face“, „Flip section plane“). Beim Projekt „Scharnierbox“ steht sogar die Übersetzung „Hinge box“ eines Benutzernamens. Die englischen Begriffe nur als unsichtbare Suchbegriffe behalten und nicht anzeigen. Das Zielbild zeigt sie ebenfalls, dort gilt dieselbe Nachbesserung.
- **10 Treue:** Die Gruppen „Einstellungen“ und „Im Modell“ fehlen, und das Kürzel Alt S steht am zweiten statt am ersten Treffer.

### Einstellungen
- **5 Zustände:** Während der Suche bleibt „Allgemein“ links markiert, die Markierung sollte dann aufgehoben sein. Der Suchbegriff „dunkel“ ist im Treffer nicht hervorgehoben.
- **10 Treue:** Beim Farbschema fehlt die Option „System“. Der Abschnitt „3D-Ansicht“ (Navigation wie, Qualität, Projektion) steht nicht fortlaufend auf derselben Seite, darunter bleibt eine große Leerfläche. Im Suchfeld fehlt der Hinweis Strg K. „Zurücksetzen“ ist nicht als gefährliche Aktion (rot) gekennzeichnet.

### Erststart
- **3 Kontext:** Bei „ChatGPT (Codex) · Nicht installiert“ fehlt der nächste Schritt. Im Zielbild steht dort der Link „Herunterladen“, im Foto ist es eine Sackgasse.
- **5 Zustände:** „Angemeldet als Pro“ hat keinen grünen Statuspunkt. Die gewählte Karte hat nur einen blauen Rand und keine Tönung wie im Zielbild.
- **9 Barrierefreiheit:** Die Knöpfe „Zurück“ und „Weiter“ sind nur etwa 28 px hoch, die Texte 12–13 px. Im Zielbild sind die Knöpfe etwa 40 px hoch und die Schrift deutlich größer.
- **10 Treue:** In der Titelleiste fehlen die Fensterknöpfe (Minimieren, Maximieren, Schließen). Statt der Anbieter-Logos stehen allgemeine Icons (Funkeln, Sprechblase). Hinter dem Dialog fehlt die abgeblendete App.

### Formular
- **8 Texte:** Unter „Material: PLA“ steht „PETG biegt sich etwas, bevor es bricht“, der Hinweis passt nicht zum gewählten Wert. „So heißt der Ordner auf der Platte“ ist im 3D-Druck-Umfeld mehrdeutig (Druckplatte?), besser „auf deinem Rechner“.
- **10 Treue:** Das Zielbild ist eine Zustandsmatrix (Standard, Hover, Fokus, Ungültig, Deaktiviert mit Grund „Profil ist schreibgeschützt“, jeweils hell und dunkel). Das Foto zeigt nur Fokus und Ungültig im hellen Modus. Hover, Deaktiviert mit Grund und das dunkle Formular fehlen.

### Kontextmenü
- **10 Treue:** Die Material-Farbfelder PLA, PETG und ABS sind fast gleich grau und unterscheiden sich nicht, es fehlt außerdem der Haken beim aktuellen Material. Die Zeile „Material …“ ist bei offenem Untermenü nicht hinterlegt, und „…“ zusammen mit dem Untermenü-Pfeil ist doppelt (ohne „…“ wie im Zielbild-Untermenü).

### Toast
- **3 Kontext:** Die Meldung „Haken gelöscht“ erscheint, während „Haken“ im Baum noch gewählt und im Modell hervorgehoben ist. Das widerspricht sich.
- **4 Konsistenz / 6 Dichte:** Die vier Toasts liegen über der Vorschlagsspalte des Assistenten, links ragen die Kanten der Knöpfe dahinter hervor. Die Toasts gehören wie im Zielbild unten rechts in den Viewport. Die Aktions-Links sind weiß unterstrichen statt in Akzentfarbe.
- **10 Treue:** Die dauerhaften Status-Banner oben („SolidCraft antwortet nicht – Neu starten“) fehlen. Im Zielbild steht das Wort „Rückgängig“ direkt im Satz, im Foto in einer eigenen Zeile.

## Hinweis zum axe-Ergebnis
0 Verstöße bedeutet nicht, dass alles barrierefrei ist. axe prüft weder die 3D-Leinwand noch Zustände, die erst durch Bedienung entstehen (Hover, Popover), und auch nicht die Zielgrößen bei 12–13-px-Text. Die Abzüge bei Punkt 9 kommen deshalb aus der Sichtprüfung der Fotos.
