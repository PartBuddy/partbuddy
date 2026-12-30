# UI 2027 – Fahrplan

Zwei Stränge aus kleinen, einzeln mergebaren PRs. Strang A fasst nur `ui/`, `shell/`, `home/`, `assistant/`,
`print/`, `notes/`, `i18n/` und `packages/design-tokens` an, Strang B nur `viewer/`, `workers/`,
`packages/geometry`. Laufen sie parallel, dann in eigenen Worktrees. Je PR: eslint, Typen, Unit-Tests, betroffene
E2E-Flows, Fotos hell/dunkel, Bewertung durch einen unabhängigen Subagenten (Raster in
[konzept.md](konzept.md) bzw. Auftrag), bei B zusätzlich die Messwerte gegen die Ausgangsbasis in
[viewport.md](viewport.md). Die Spalte „Zeilen“ verweist auf die IDs in [elemente.md](elemente.md).

## Strang A – Oberfläche

| PR | Inhalt | Zeilen | hängt ab von |
|---|---|---|---|
| A0 | Sofort-Fehler: Kontextanzeige `AgentChip.tsx:283` (i18n-Objekt), fehlender Schlüssel `assistant.working.opencode`, Startseite zeigt bei Ladefehler „Dein erstes Teil“, Skizze geht ohne Rückfrage verloren | AS, HO | – |
| A0b | Aufnahme-Spec vollständig: `audit.spec.ts` um die 23 Bereiche ohne Foto ergänzen (Absturz, Toast, Größenregler, Abbruch-/Fehlerzeilen, Abschlussprüfung, Quellenkarte, wartende Nachricht, SVG-Hinweis, Chat-Ablagezone, Gelenk-Panel, Körper bewegen, Leistungsanzeige, Export trotz Befund, Galerie, Normteil-Panel), damit jeder PR Vorher/Nachher-Fotos hat | Foto-Lücken in bereiche.md | – |
| A1 | Token-Schicht: neue Werte in `tokens.css` (Skalen, Ebenen, Bewegung, Zustände, Viewport-Farben), Inter 4.1 mitliefern, Kontrasttest auf alle Paare, `design-system.md` ersetzt, Monospace entfernt | alle „Einzelwert/Token“ | – |
| A2 | Befehlsregister + ein Kürzel-Handler + vollständige Kürzelübersicht aus dem Register | SH Kürzel, VW Kürzel | A1 |
| A3 | `Tooltip` (auch an gesperrten Elementen, mit Grund und Kürzel), `KeyHint`, `Button`/`IconButton` mit allen Zuständen und `isPending`; native `title` raus | quer | A2 |
| A4 | `Menu`, `ContextMenu` (Symbolzeile, Gruppen, Grund), Typeahead, Umschalt+F10 | SH/HO Menüs | A3 |
| A5 | `Dialog`/`AlertDialog`, `Toast` (7 s, Aktion, Fortschritt), Fehlertexte ohne Rohtext | quer | A3 |
| A6 | Formular-Bausteine (TextField, NumberField mit Einheit, Select, Segment, Checkbox, Radio, Switch, Slider) mit Fehler/Hilfe | DR, SH Einstellungen | A3 |
| A7 | `EmptyState`, `Skeleton`, Fehlerzustand mit Wiederholen – überall eingesetzt | quer | A3 |
| A8 | Befehlssuche Strg+K (Befehle, Einstellungen, Projekte, Modell, Hilfe; de/en; Synonyme) | neu | A2, A4 |
| A9 | Zustandsmodell `offers()` für alle Orte (Chat-Leiste, Leerzustände, Statusleiste, Befehlssuche) | AS Kontext | A8 |
| A10 | Layout: Projekt-Paneel mit Tabs, Paneele einklappbar/ziehbar/gespeichert, F6-Reihum, Mindestgröße 1024 × 640, Chatbreite an echter Projektbreite | SH Layout | A1 |
| A11 | Titelleiste und Statusleiste | SH | A3–A5 |
| A12 | Startseite (Eingabe „Was willst du bauen?“, Raster/Liste, Kachel-Kontextmenü, Ladezustand) | HO | A4, A7 |
| A13 | Erststart | SH | A6 |
| A14 | Einstellungen (Suche, Gruppen, neue Viewport-Einstellungen) | SH | A6 |
| A15 | Assistent-Panel: Verlauf, Werkzeugzeilen, Rückfrage, Fehler mit nächstem Schritt, Warteschlange | AS | A5, A7, A9 |
| A16 | Strukturbaum, Zeitleiste, Parameter, Teile-Details | SH | A4, A6, A10 |
| A17 | Druck: Prüfung, Material, Profile, Katalog, Toleranz-Assistent, Export | DR | A4–A6 |
| A18 | Notizen und Versionen | NO, SH | A5, A6 |
| A19 | Texte: Glossar verbindlich, de/en-Abgleich aller Schlüssel, Kürzelschreibweise | alle Texte | – |

Nachträge W1 (Restpunkte aus A6, A8, A17–A19): Zahlenfeld mit einem Auf/Ab-Zeichen über zwei Hälften wie im Zielbild;
Befehlssuche mit fetten Treffern, gesperrte Menüzeilen lesbarer; Text-Umschalter und Chips ohne hellblaue Fläche,
Textaktionen im Chip-Menü unterstrichen (`Button variant="text"`); Tastennamen in Hilfetexten aus dem Register
(Darstellungsart, Projektion, Maß-Hinweis); ChatGPT „Abo“/„subscription“ wie Claude; Befunde höchstens 25 Wörter;
Prüfkörperbild ohne Hintergrund. Bewusst offen: Minus-Lücke in Eingabefeldern (Inters Tabellenziffern-Bindestrich,
React Arias Parser liest nur „-“), Ungültig-Look für Segment/Schalter/Suche (kein Aufrufer kann sie ungültig machen).
Nachgezogen (A6/A8-Reste): negative Werte in Zahlenfeldern ohne Tabellenziffern, damit das Minus an der Zahl steht;
Segment, Schalter und Suche nehmen `error` (roter Rahmen bzw. rote Füllung wie die Checkbox, Fehlertext verknüpft);
Stepper-Spalte 24 px (`w-control-sm`), Tippen und Pfeiltasten im Feld als gleichwertiger Weg; Treffer-Test um
Groß-/Kleinschreibung, Umlaute und Treffer in der anderen Sprache ergänzt. Testfenster öffnen 4000 px links aller
Bildschirme, damit `setSize` auf Fotogröße nicht kurz in einen hineinwächst.

Nachträge W2 (Restpunkte aus A11–A14): Kachelmenü der Startseite mit Kürzeln an den Zeilen wie im Zielbild `start.webp`
(ohne Symbolzeile, Papierkorb zuletzt); Pfeiltasten im Kachelraster; Strg+F zur Projektsuche; Reihenfolge-Knopf nennt die
geltende Richtung (HO-009); Neu/Öffnen mit Kürzel im Tooltip (HO-011). Einstellungssuche zeigt die gefundenen Zeilen
selbst mit ihren Bedienelementen und fetten Treffern; Oberflächengröße als Zahlenfeld in 10-%-Schritten; Version kopieren;
Projektordner „Im Explorer zeigen“; ohne Selbst-Update kein Update-Schalter (SH-347). Erststart: Toleranz-Assistent nur
noch in den Einstellungen, Neustart-Zustand mit einem Hauptknopf und E2E. Leisten bei 125/150 % geprüft, nichts bricht.
Schon vorher erledigt: Begriffe der Druckprüfung (A17/A19b), „My printer“ (A17), ruhige Fläche hinter dem Erststart und
ungefüllte Assistentenzeile (A19a). Offen: HO-060 (Fortschritt/Abbrechen beim Vorlagenbau braucht den Hauptprozess),
Vorlagen bei 1440×900 mit zwei Kachelreihen unter dem Falz (Entscheidung).
Nachgezogen (A11/A19b-Reste): Zugang heißt für Claude und ChatGPT „Abo“/„subscription“, das Verbrauchte im Englischen
„usage limit“ statt „plan“ (wie „Kontingent“; „Plan“ bleibt dem Plan des Assistenten); Kürzel im Namen gespeicherter
Ansichten aus dem Register; `i18nKeys.test.ts` hält jeden Befund (`check.finding.*`) bei höchstens 25 Wörtern;
negative Gelenkwerte mit echtem Minus.
Nachgezogen (A12/A14-Reste): „Im Finder zeigen“ auf dem Mac (`revealKey`; auch die Logdatei, eigener Text entfällt,
Ordner-Lupe als Symbol); die Kachel bleibt bei offenem Menü blau umrandet; ohne Selbst-Update steht der Updates-Satz
gedämpft unter dem Namen wie ein Hilfetext. Pfeiltasten, Kürzel im Kachelmenü, Version kopieren, Projektordner zeigen
und SH-347 waren schon mit W2 da; HO-060 bleibt offen.

Nachträge W3 (Restpunkte aus A15a/A15b): Panelkopf mit „Neuer Chat“ (Befehl `assistant.newChat`, legt das Gespräch
in `chats/` des Projekts ab, Hinweis mit Rückgängig; Claude-Code-Sitzung endet, bleibt aber mit dem abgelegten Chat
fortsetzbar; Eckdaten bleiben) und „Frühere Chats“ (Menü, holt einen zurück, der offene wird abgelegt); verworfene
wartende Nachricht mit Rückgängig; „SolidCraft starten“ neben „Verbinde zuerst SolidCraft“ (AS-163); „Automatisch je
Arbeitsschritt“ im Assistent-Menü zugeklappt mit den Modellen in der Zeile, passt bei 900 px ohne Scrollen; Maßstab
„1 Kästchen (optional) =“ (AS-299); Pfeiltasten wählen und verschieben in der Skizze (AS-342). Schon erledigt in A15b:
„Details“ an der Kontingentkarte. Bewusst offen: „Eigener Wert“ bleibt Freitext (Rückfragen tragen keine Einheit),
Senden bei 100 % Kontingent bleibt frei.

Nachträge W4 (Restpunkte aus A16 und B8): Skizzen und Schritte lassen sich umbenennen (F2, Menü; `timeline.rename`) und
löschen (letzte, rote Menüzeile; `timeline.delete` – eine Skizze nimmt die Schritte mit, die auf ihr bauen), Körper
löschen als Entfernen-Schritt (`solid.remove`); Löschen steht im Arbeitsprotokoll und geht mit Rückgängig zurück. Die
Symbolzeile zeigt höchstens drei Befehle, Kopieren/Duplizieren gibt es nicht (Begründung in konzept.md, Abschnitt 7).
Parameter: Kommentar, Formelname, Bereich und Formel im Haus-Tooltip der Zeile statt im nativen `title` (auch per
Tastatur). Werte-Popover: Eingaben mit Seitennummer („Abstand 2“), Querschnitt, Bogenlänge, Halbachsen übersetzt; ein Wert,
der einem Parameter folgt, nennt dessen Beschriftung statt des Formelnamens. B8: H und I gehören im Baum der Zeile,
ein im Baum gewählter ausgeblendeter Körper steht als blasser Geist in der Ansicht (viewport.md „Nachtrag W4“).
Ein ausgeblendeter Körper bekommt keinen Verschiebe-Griff. Bewertung (unabhängiger Subagent, Fotos `.lokal/w4-fotos/`,
Runde 1 → 2): Menüs 3 → 4, Umbenennen 4 → 4, Geist 2 → 4 (Kanten statt nur Fläche), Hell/Dunkel/1024 3 → 4, Tooltip
3 → 3, Werte-Popover 2 → 2, Texte 3 → 3; danach Popover mit der Parameter-Beschriftung als leise zweite Zeile statt
rechts umgebrochen (nicht nachbewertet). Widersprüche: ~~Tooltip ohne Spitze und Symbolzeilen-Symbole 12 statt 20 px sind
Hausbausteine (A3/A4)~~ (W4 Menüs und Dialoge unten), „Steht schon am Ende“ als zweite Menüzeile ist A4 – nicht in W4 geändert. Offen: ~~keine Entf-Taste
zum Löschen (Zielbild `kontextmenue.webp` zeigt sie) und kein Kopf „Gefährlich“, keine Warnung, wie viele Schritte das
Löschen einer Skizze mitnimmt (das Protokoll sagt „Feature gelöscht“)~~ (Entf und Warnung W7b, Kopf „Gefährlich“ Nachbewertung 07.12.2026).

**B8 Projektpaneel (08.12.2026)** (Struktur, Teile-Details, Parameter, Zeitleiste, Menüs; 1280 × 800 und 1024 × 640, de
und en, hell und dunkel; Fotos `.lokal/b8-a17-fotos/`, Gutachter Runde 1 → 2 blind A/B): **Parameter**: die Vorlagen
hielten sich nicht an die Hausregel „kurze Beschriftung, der Rest nach dem Semikolon“ (`toolNotes.ts`, `labelOf`); 6 von
10 Namen im Gehäuse schnitt die Zeile mitten im Wort ab („Loch für eine M3-Einschmelzmutter (r…“). Die 16 langen
Kommentare aller Vorlagen tragen jetzt eine Beschriftung vorn („Mutternloch; für eine M3-Einschmelzmutter …“,
`shared/templates.ts`, de/en), der ganze Text steht weiter im Tooltip. Ziffern gleich breit nur noch im Wert: Inters
tabellarischer Bindestrich riss im Namen Lücken („Schraubdom - Durchmesser“). **Zeitleiste**: zurückgerollt steht in
der Fußleiste „62 Schritte zurückgerollt“ neben „Ans Ende“ (`timeline.rolledBack`); die blassen Zeilen allein lasen
sich dunkel kaum anders. Bewertung (T/K/D/L, 1024 hell; Runde 1 alter Stand, Runde 2 blind alt → neu): Struktur
4/4/4/4, Zeitleiste 4/4/4/4, Parameter 4/3/4/3 → (blind 3/3/4/3) 4/4/4/4, zurückgerollt 4/3/4/4 → (blind 3/3/4/4)
4/4/4/4, Teile-Details 4/4/3/3 (1280: 4/4/4/4), Baum- und Schrittmenü 4/4/3/3 bzw. 4/4/3/4. Nicht geändert: ~~die
**Menüs** (Symbolzeile wiederholt drei Befehle der Liste, Hausbaustein A4 und W4-Entscheidung; bei 1024 scrollt das
Baummenü und „Löschen“ steht an der Statusleiste an) liegen in `ui/Menu.tsx`, an dem parallel gearbeitet wird – offen;
**Teile-Details** bei 1024: Körper und Skizzen scrollen je für sich (Entscheidung 14.11.2026), mit offener Karte bleiben
zwei Körperzeilen in Sicht – der Gutachter wünscht einen Scrollbereich für den ganzen Baum (Entscheidung Manuel), offen.~~
(Teile-Baum und Baummenü unten; ~~das Schrittmenü der Zeitleiste wiederholt seine Symbolzeile weiter~~, Menü-Reste unten.)
Ausgelassene Schritte bleiben in `text-subtle` (A16); die Zeile in der Fußleiste trägt den Zustand.

**Teile-Baum und Baummenü (08.12.2026)** (Fotos `.lokal/teile-fotos/` vorher/nachher/nachher2, 1280 × 800 und
1024 × 640, de und en, hell und dunkel, echter SolidCraft mit der Vorlage Gehäuse; Gutachter 2 Runden blind A/B).
**Entscheidung Manuel 08.12.2026** (ersetzt die vom 14.11.2026): im Tab „Struktur“ scrollt der ganze Baum – Körper,
Skizzen, aufgeklappte Teile-Karte – als ein Bereich, die Abschnittsköpfe kleben beim Scrollen oben. `TreeSection` hat
keinen eigenen Scrollbereich und keinen Höhen-Trenner mehr (`structure.sectionHeight*` entfällt, gemerkte Höhen werden
nicht mehr gelesen); der Kopf ist `sticky`, unter ihm liegt die Paneelfläche bis an die Ränder und über das Polster des
Baums, eine Linie unter ihm erscheint nur, solange Zeilen unter ihm durchlaufen (`scroll-state(stuck: top)`). Per
Pfeiltaste erreichte Zeilen bleiben ganz unter dem Kopf sichtbar (`scroll-padding-top` eine Zeile; geprüft von „Ende“
aufwärts, keine verdeckt). Bei 1024 mit offener Karte sind jetzt alle sechs Körper und drei Skizzen zu sehen (vorher:
Karte, Deckel, halbe Schraube 1; die gewählte Zeile verdeckt). Notiz-Platzhalter de kürzer („Worauf ist zu achten?“),
damit die Karte bei 1024 einzeilig bleibt. **Baummenü**: die Liste wiederholt die Symbolzeile nicht mehr (wie das Menü
der Ansicht seit B6); Notizen haben „Löschen“ nur noch unter „Gefährlich“ statt auch in der Symbolzeile. Das Menü eines
Körpers ist bei 1024 351 statt 442 px hoch, scrollt nicht mehr und endet 79 px über der Statusleiste (vorher 12 px
darüber hinaus). Bewertung (T/K/D/L, blind alt → neu, Runde 2): Baummenü 1024 hell/dunkel 3/2/3/4 → 4/4/4/4, tiefere
Zeile 3/2/3/4 → 4/4/4/4, Teile-Karte 1024 hell/dunkel 3/2/3/4 → 4/4/4/4 (Runde 1: 4/4/3/4, Notiz zweizeilig),
gescrollt 3/2/3/4 → 4/4/4/4, 1280 gleich 4/4/4/4. Offen: ~~die Kürzel F2, Leertaste und I stehen im Menü nicht mehr
(nur im Tooltip der Symbolzeile; das Zielbild zeigt Kürzel in der Liste)~~ (Menü-Reste unten); gescrollt verschwindet die Zeile des Körpers
unter dem Kopf, die Karte sagt dann nicht mehr, zu wem sie gehört; Symbolzeile 3 statt 4 Befehle (Kopieren und
Duplizieren gibt es nicht).

Nachträge W5 (Restpunkte aus B6, B9, B11, B13; viewport.md „Nachtrag W5“): Winkel im Messmodus (drei Punkte) und
Messungen, die nach dem Werkzeug stehen bleiben, bis × / „Messungen entfernen“ / eine weitere Esc-Stufe sie löscht;
benannte Ansichten fragen den Namen, haben ein Vorschaubild und sind abgehakt, wenn die Kamera dort steht; Präsentation
im Fenster-Vollbild; Raster-, Skizzen- und Schnittrahmenlinien wachsen im 2×/4×-Bild mit; Würfel-Kanten/Ecken per
Pfeiltasten, Ziehen am Würfel; Wörter in der Leiste, sobald sie ganz passen; Auswahl-Leiste bei bildfüllender Auswahl
am unteren Rand; keine toten Dock-Änderungen auf einem Logo. Schon erledigt in B6: Gruppenüberschriften unter „Mehr“.
Reste W5: Messlabels mit Zeiger zur Linie, gegenseitig ausweichend (seitlich/oben); benannte Ansichten merken sich
die stehenden Messungen.
Bewusst offen: 90°-Pfeile am Würfel und Ziehen an ihnen, Gruppenüberschriften in der Leiste selbst (zweite Zeile,
Entscheidung), echtes Vollbild (nur Ersatzantwort im E2E).

Nachträge W6 (Viewport-Optik, viewport.md „Nachtrag W6“): verdeckte Kanten als Linienzeichnung mit Strichen in Pixeln,
Drahtmodell mit Tiefenstaffelung, Schraffur in der Schnittebene, Ebenenmarken und Griffe mehrerer Ebenen getrennt (B7,
B10); Auflagefläche in den Druckbarkeitsfarben (B12); Befund-Nummern in Prüfung und am Modell (A17); Strg+H und „Am
Modell zeigen“ im Versionsvergleich (A18). Offen: Prüf-Popover über den Marken, Färbung ganzer Flächen beim Zeigen,
Farbe der Ebenenmarke.

Nachträge W7b (W4-, B11-, A19-Reste): Löschen einer Skizze oder eines Schritts fragt vorher, wenn SolidCraft
(`timeline.dependents`, neuer Lesekanal `design:dependents`) Schritte nennt, die mitgehen oder danach fehlschlagen –
mit Anzahl, rotem „Löschen“ und dem Rückgängig-Kürzel; ohne solche Schritte löscht es sofort, ist die Abfrage
gescheitert, fragt es ohne Anzahl. Entf (`tree.delete`, im Menü sichtbar) löscht in Zeitleiste und Strukturbaum wie die
Menüzeile (Skizze, Körper, Notiz). Messlabels meiden Lagen, in denen ein Zeiger unter einem anderen Label läuft;
Kopieren/× erscheinen erst bei Hover oder Fokus neben dem Wert. Enter/Esc in Feldhinweisen kommen aus dem Register
(`fieldKeysText`). Gewählte Zeile im Dunkelmodus ruhiger (`surface-selected` #20304d, aus `colors.mjs`).
Bewertung (Subagent, Fotos `.lokal/w7b-fotos/`, Runde 1 → 2): Rückfrage 4/4/4/4 (dunkel Lesbarkeit 3), gewählte
Zeile 4/4/4/4, Messlabels Klarheit 2 → 3, mit Hover 2 → 4 (Kopieren/× deckten das Nachbarlabel; ihr Platz wird jetzt beim
Ausweichen freigehalten). Offen: langer Zeiger des Winkel-Labels, wenn es dem Abstands-Label ausweicht (Lage aus W5),
schwache Symbole von Kopieren/× im Dunkelmodus, ~~Titel der Rückfrage kleiner als im Zielbild (Baustein `AlertDialog`)~~ (W4 Menüs und Dialoge).

Nachbewertung (07.12.2026; Flächen, die nach ihren Fixes nie neu bewertet wurden; zwei unabhängige Subagenten, Fotos
`.lokal/rereview-fotos/`, Treue/Klarheit/Dichte/Lesbarkeit Runde 1 → 2): ViewCube 2/2/3/3 → 4/4/3/3 (Ränder der Flächen
als schmale Fase statt getönter Ring um ein „Aufkleber“-Feld, eine Kante/Ecke leuchtet als Fase auf, Fokusring per
`focus-ring-inset` – `outline-none` hatte den alten verschluckt; „Oben“ steht nicht auf dem Kopf, es ist nur flach
verkürzt, belegt mit der Ansicht von oben); Werkzeugleiste 2/2/4/3 → 4/3/4/4 („Zoom auf Auswahl“ mit Lupe statt
fast gleichem Rahmen, auch im Baum; Wörter fehlen bei 1920 mit offenen Seitenleisten nach Regel, die Leiste passt mit
ihnen nicht); Werte-Popover 4/3/4/4 → 4/4/4/4 (Werte mit „mm“, Parameter-Beschriftung mit Variablen-Symbol statt „=“);
Strukturbaum 4/3/4/3 → 4/3/4/4 (Art „Normteil“ blasst mit dem ausgeblendeten Körper aus; hell sind `text-muted` und
`text-subtle` fast gleich); Druckprüfung/Toleranz 3/3/3/4 → 4/3/3/4 (Prüfkörper-Bild 16 rem hoch auf die Mitte
beschnitten statt halb leer); Kontextmenüs 4/4/3/3 → 4/4/4/4 (Kopf „Gefährlich“ über Löschen in Baum und Zeitleiste
nach `kontextmenue.webp`, „Als gedruckt markieren“ zu „Nicht drucken“ unter Struktur). Offen: ~~Würfelschrift bei 1440
klein, Start-Knopf und Projektion breiter als der Würfel~~ (ausgeschriebene Wörter: frühere Entscheidung); ~~Prüfkörper-Bild
schneidet den Stift an, Exportknöpfe erst nach Scrollen~~ (beides Nachtrag Schliff 1 unten); „Am Modell zeigen“ am
Befund; Neuaufbau in ms, Skizzennamen „Sketch1“ englisch; Hover im Dunkeln (Token). Nachgezogen mit dem B14-Rest: „Alle Bemaßungen“ mit
Maßlinie statt Lineal (unterscheidbar von „Messen“), Pfeile zum Aufklappen im Baum dauerhaft.

Nachträge W9 (B11-, B14- und Studio-Look-Reste, 07.12.2026): Ein Messlabel, das ausweicht, nimmt die Lage mit dem
kleinsten Weg plus Zeigerlänge (`stackLabels`); zur Wahl stehen auch Lagen unter einem Label und neben fremden Zeigern
(mit doppeltem Abstand, damit der Zeiger sichtbar bleibt). Das Winkel-Label steht so an seinem Bogen statt mit 144 px
Zeiger rechts neben dem Abstands-Label. Kopieren/× in `text` statt `text-muted` (die dünnen Striche wirkten im Dunkeln
blass). Die Statusleiste nennt in Mausbelegungen, in denen links nicht dreht, „Linke Maustaste ziehen: Rahmenauswahl“
(Glossar). Der verdeckte Teil der gewählten Fläche an der Nachbarwand ist seit B3 (#718) nur ein blasser Umriss, keine
Fläche; nachgeprüft, nichts geändert. Bewertung (Subagent, Fotos `.lokal/w9-fotos/`, Runde 1 → 2): Messgruppe 3/3/3/4 →
3/3/3/4 (der Zeiger des Abstands ist wieder sichtbar; was drückt, ist die Zeichnung: flacher Winkelbogen ohne
Pfeilspitzen, Abstandslinie durch das Winkel-Label), Label-Knöpfe dunkel 4/4/4/5 (Symbole etwa 13,7:1), Statusleiste
4/4/4/4, verdeckter Flächenteil 4/4/4/4. ~~Offen: Winkelbogen mit festem Bildschirmradius und Pfeilspitzen wie im Zielbild.~~
Nachtrag Winkelbogen (07.12.2026, viewport.md „Nachtrag W5“, Absatz Winkelbogen): Der Bogen ist auf dem Bildschirm
rund und hat einen festen Radius von 40 px. An beiden Enden sitzt die Pfeilspitze der Bemaßungen. Labels meiden die
Linien und Bögen der Messungen. Die Statusleiste sagt „Klick: wählen“. Bewertung Messgruppe 3/3/2/4 → 4/3/3/4.
Offen: ~~Klarheit und Dichte stehen bei 3, wenn Abstand und Winkel an denselben Punkten hängen (Dreieck)~~ (Nachtrag
Schliff 1). Im Dunkeln heben sich die 2-px-Linien auf hellgrauen Flächen nur schwach ab.

Nachtrag Schliff 1 (07.12.2026; Reste aus B11 und der Nachbewertung): **Dreieck-Messung** – schneidet eine andere
Messlinie den Winkelbogen (Abstand über dem Scheitel), wird der Bogen kleiner und bleibt 4 px innerhalb (`arcInside`,
bis 10 px Radius, unter 18 px ohne Pfeilspitzen). Winkel-Labels werden vor den Abständen gesetzt und stehen an ihrem
Bogen; ein ausweichendes Label bleibt auf seiner Seite (`toward`: Winkel in den Winkel hinein, Abstand über der Linie
statt unter dem Scheitel). Der Zeiger eines Abstands beginnt auf seiner Linie unter dem Label (`along`, außerhalb der
Bögen, `outsideCircles`), sodass ein beiseite gerücktes Label senkrecht über ihr hängt. **ViewCube** ab 700 px
Ansichtsbreite 120 statt 84 px (Raum 190 statt 140 px, Container-Abfrage; darunter wie bisher, sonst wanderten bei
1280 px mit beiden Seitenleisten „Präsentation“ und „Druckplatte“ unter „Mehr“ – CI von PR #725), Flächennamen
`text-xl` halbfett (klein `text-lg`); Start-Knopf und
Projektion in der kleinen Größe, die Zeile ist rund 1,4× so breit wie der Würfel wie im Zielbild. **Prüfkörper-Bild**:
der Hauptprozess schneidet das Iso-Bild von SolidCraft auf die Teile mit 3 % Rand zu (`pictureFrame`, Alpha), angezeigt
ganz (`object-contain`) in `h-tile`; so ist der Stift drin und die Exportknöpfe stehen bei 1440 × 900 ohne Scrollen
12 px über der Fußleiste. **Benannte Ansicht** wird sofort gespeichert, ihr Vorschaubild kommt nach (`addThumbnail`):
Alt+1 direkt nach dem Speichern fand sie nicht, solange das Bild in Software-Darstellung noch über 1 s rechnete (CI
von PR #725). Bewertung (zwei Subagenten, Fotos `.lokal/schliff1-fotos/`, Runde 1 → 2): Dreieck 3/3/4/4 →
4/4/4/4 (hell und dunkel), Würfel 4/4/4/4, Toleranz 4/4/3/3 → 4/4/3/3. Offen: ~~Toleranz-Bild füllt die Breite nur
halb und die Ziffern darauf sind etwa 6 px hoch (Vorschlag: Bild und Text in zwei Spalten, Spielstufen −0,1 bis 0,5 mm
in den Text)~~ (zweispaltig in Feinschliff 2, Großansicht in A17-Reste 1024 vom 08.12.); der Zeiger des Winkels kreuzt in der Startansicht die Abstandslinie (dort ist zwischen Scheitel und
Linie kein Platz für ein Label).

**Feinschliff 2** (#726–#728): **Toleranz-Assistent** Prüfkörperbild und Druckanleitung zweispaltig (3fr/2fr, Bild
7:4), Ziffern bei 1440 × 900 gut lesbar, Exportknöpfe ohne Scrollen über der Fußleiste; der Text nennt die Spielstufen
(aus `FIT_STEPS`). Bei 1024 × 640 scrollt der Schritt weiter. **Befehlssuche** Zeilennamen mittelstark wie Zielbild und
Klickdummy, Treffer fett (700). **Schalter** ohne eigene Beschriftung: Fehler/Hinweis nicht mehr eingerückt.
`ui-gallery.spec` ohne Druckprüfung (braucht ein Projekt; `layout-shots` print fotografiert sie). **Wandstärken-Legende**
beginnt mit 15 % vollem Violett (Stufe an der Mindestwand): dunkel sind halbe Mischung und Körpergrau gleich hell, der
Verlauf allein las sich grau. Glossar: „Druckbereit“; elemente.md DR-011/-019 auf Stand. Fotos `.lokal/schliff2-fotos/`,
`.lokal/a6a8-rest/`, `.lokal/b12-legende/`. Nicht nachbewertet durch Gutachter.

**Nachbewertung A17** (07.12.2026; Druckprüfung und Toleranz-Assistent bei 1440 × 900, 1280 × 800 und 1024 × 640, hell
und dunkel, Fotos `.lokal/a17-fotos/`, Gutachter Runde 1 → 2 blind A/B): Befunde: bei 1024 × 640 und drei Befunden
lief das Popover der Druckprüfung über die Statusleiste und „Profile bearbeiten …“ lag außer Sicht; „n Befunde beheben
lassen“ stand zugleich in der Statusleiste und über dem Eingabefeld des Assistenten; im Toleranz-Assistenten kosteten
Abschnittsüberschrift und eigene Zeile für „Zurück zu den Profilen“ bei 1024 × 640 rund 100 px (Bild und Hinweise in
Schritt 2, Tabelle in Schritt 4 abgeschnitten), „Bereich zurücksetzen“ hing unter dem Assistenten. Die Exportknöpfe
stehen bei 1024 × 640 seit #733 ohne Scrollen da (bestätigt). Änderungen: Popover mit `containerPadding` 36 (endet
12 px über der Statusleiste) und stehendem Fuß; das Statusleisten-Angebot entfällt bei offenem Assistenten-Paneel;
Abschnittsüberschrift und „Bereich zurücksetzen“ entfallen, solange der Toleranz-Assistent offen ist
(`data-section-takeover`), „Zurück zu den Profilen“ rechts neben dem Titel. Entscheidungen: **Textlink statt Toast** –
ein Angebot hängt am Zustand und gehört in die stehende Leiste, Toasts melden Ereignisse (`toast-status.webp`, Muster A9);
**Material mit zwei Klicks** bleibt – das Zielbild zeigt genau diese Auswahl im Popover, mit Überhang je Eintrag; beide
Gutachter: kein Mangel. Bewertung (T/K/D/L, Runde 1 alter Stand → Runde 2 neu): Druckprüfung 4/4/3/4 → 4/4/4/4,
Toleranz 4/4/3/3 → 4/4/4/4, Statusleisten-Angebot 4/3/4/4 → 3/4/4/4; Runde 2 sah den alten Stand blind strenger
(4/3/3/4, 3/3/2/3, 4/3/3/4). Widerspruch der Runden: Runde 1 sah die Doppelung als Mangel und schlug das
Ausblenden bei offenem Chat vor; Runde 2 gab dafür Treue 3, weil bereiche.md das Angebot verlangte, und nannte als
kleinste Änderung, die Regel dort festzuhalten – nachgetragen (bereiche.md › Statusleiste). Offen: Toleranz Schritt 3
scrollt bei 1024 × 640 weiter (die Lochfelder schneidet die Fußlinie); ~~Prüfkörper-Ziffern bei 1024 nur knapp lesbar~~ (Großansicht, siehe A17-Reste 1024 vom 08.12.);
„Am Modell zeigen“ fehlt bei Befunden ohne Ort (Bauraum, getrennte Körper); zwei Befunde mit gleichem Kopf „Zu groß für
den Bauraum“ (A19); Statusleisten-Link im Block-Zustand blau statt im Fehlerton.

**Nachbewertung A17 – Reste** (07.12.2026; Fotos `.lokal/rests-fotos/`, deutsch, 1440/1280/1024, hell und dunkel, Gutachter
1 Runde blind A/B): **Suchfeld** der Titelleiste weicht in Stufen statt abzuschneiden – Text, dann „Strg K“ (von rechts
gesetzt, Umbruch auf eine verdeckte zweite Zeile), zuletzt die Lupe mit mindestens 34 px; Tooltip mit Name und Kürzel.
Vorher schnitt die lange Druckampel bei 1280 und 1024 erst „g K“, dann die Lupe selbst an. **Befundköpfe** nennen den
Körper: „Gehäuse ist zu groß für den Bauraum“ / „Deckel ist …“ (`check.finding.size`, `sizeLying`, de/en).
**Statusleisten-Link** bleibt im Akzent: das Zielbild `toast-status.webp` zeigt Aktionslinks auch im roten Fehler-Toast
blau, `textActionClass` folgt dem (Manuel 06.12.2026); den Zustand trägt die rote Ampel. Ein roter Versuch fiel beim
Gutachter durch (2/3/4/4 gegen 4/4/4/4 blau); Kontrast gemessen: Akzent 5,95 hell / 8,60 dunkel, Fehlerton wäre
5,24 / 8,36. **„Am Teil zeigen“** fehlt bei Bauraum- und Getrennt-Befunden zu Recht: die Befunde tragen keine
`places` (Vertrag `contract.ts`, `size` nur mit `body`), der Knopf hängt an `located.box` (DR-022 „Befundzeile mit
Ort“), und das Zielbild zeigt ihn nur an Befunden mit Stelle; der Körper steht jetzt im Kopf. Bewertung (T/K/D/L, alt →
neu): Titelleiste warn 2/3/3/2 → 4/4/4/4, Titelleiste block 2/3/3/3 → 4/4/4/4, Druckprüfung 3/2/3/3 → 4/4/4/4,
Statusleiste unverändert 4/4/4/4. Offen (Gutachter): ~~bei 1024 und kurzer Ampel bleibt ein leeres Feld von 75 px statt
des Lupen-Quadrats~~ (erledigt in „Reste 1024“); ~~bei 1440 mit langer Ampel nur „Strg K“ ohne Text (Zwischenstufe „Suchen“ denkbar)~~ (erledigt in „Reste 1024“); ~~„Am Teil zeigen“
für ganze Körper wünscht der Gutachter (Entscheidung Manuel)~~ umgesetzt (Manuel 07.12.2026): Befunde ohne Stelle, die
Körper nennen (Bauraum, getrennt, verschmolzen, offen, Druckfläche verloren, Paarbefunde ohne Kasten), wählen sie im
Baum und passen die Auswahl ein, das Popover bleibt offen wie beim Knopf mit Stelle (DR-022, Fotos
`.lokal/show-fotos/`); ~~Kopf „… berühren sich, sind aber getrennte Körper“ bricht
um (A19)~~ erledigt, siehe unten.

**Nachbewertung A17 – Reste 1024** (07.12.2026; Fotos `.lokal/rests1024-fotos/`, de und en, 1440/1280/1024, hell und
dunkel, Gutachter 1 Runde blind A/B): **Suchfeld** in einem Platzhalter (`@container/search`), das Feld darin umschließt
seine Stufe: Text bei 280 px, darunter das Zielbild-Wort „Suchen“/„Search“ (`commandSearch.short`) ab 168 px, dann nur
„Strg K“ ab 96 px, darunter das Lupen-Quadrat; der Rest des Platzhalters ist Leiste. Die Stufen sind fest auf die
breitere Sprache gemessen (Text en 168 px, „Strg K“ 53 px), der Umbruch-Schutz bleibt für fremde Schriften. Vorher
blieben leere Felder: 75 px (de, 1024), 91 px (en, 1024, lange Ampel), 66 px (en, 1280). **Befundkopf** „{bodies} sind
getrennte Körper“, „berühren sich“ steht in der Erklärung (de/en). **Toleranz-Assistent**: Passungen in vier Spalten
statt 2 × 2 (unten bündig, falls ein Name umbricht), die Lochplatten-Hinweise in einem Absatz, Abstände der Schritte 16 →
12 px, in Schritt 2 die Textspalte 12 → 8 px. Schritt 2 scrollt bei 1024 nicht mehr (vorher 10 px), das Bild wird ohne
Scrollbalken 417 → 426 px breit; größer geht nicht ohne Scrollen, die Textspalte ist so hoch wie das Bild. Schritt 3
scrollt bei 1024 noch 86 px (de) bzw. 54 px (en) statt 170/138: Kamm und Lochfelder stehen ganz über dem Fuß, von der
Überhang-Treppe Titel und Hinweis, ihre Auswahl erst nach Scrollen; ganz ohne Scrollen ginge nur mit weniger Text. Bei
1280 passt Schritt 3 jetzt (vorher 16 px Scrollen). Bewertung (T/K/D/L, alt → neu): Titelleiste 2/3/3/3 → 4/4/4/4,
Druckprüfung 3/4/4/3 → 4/4/4/4, Toleranz-Assistent 3/3/2/3 → 4/4/4/4. Offen: Hinweis der Überhang-Treppe läuft bei 1024
(de) unter den Fuß.

**Nachbewertung A17 – Toleranz-Schritt 3 bei 1024** (07.12.2026; Fotos `.lokal/tol3-fotos/`, de und en, 1280/1024, hell,
Gutachter 2 Runden blind A/B): Hinweise gestrafft (de/en) und jeder einzeilig: Kamm ohne „in die Löcher“, Lochplatte in
einem Schlüssel (`holes`, `holesSmall` entfällt) „Miss oberhalb der unteren Fase. Wo der Messschieber nicht passt (etwa
3 mm), miss den Schaft des dicksten Bohrers, der hineingeht.“; „Leer lassen, was du nicht misst“ entfällt (das leere Feld
sagt es). Überhang-Treppe als Zeile: Titel und Hinweis links über drei Spalten, die Auswahl in der vierten Spalte
(`role="group"` statt `fieldset`, weil eine Legende in keiner Rasterzelle steht); Hinweis beginnt „Bewerte die
Unterseite.“, die Auswahl heißt „Größter sauberer Überhang“ / „Largest clean overhang“ statt „Steilste Stufe mit sauberer
Unterseite“. Abstand der Gruppen 16 → 12 px. Schritt 3 scrollt bei 1024 × 640 nicht mehr (vorher 86 px de, 54 px en), bei
1280 weiter nicht. Bewertung C (T/K/D/L): de 5/4/5/4, en 5/4/5/4 (Ursprung de 5/4/2/3, en 5/4/2/3); laut Gutachter fehlt
nichts fürs Messen oder Drucken. Reserve bis zum Scrollen bei 1024: 6 px; ein Hinweis, der umbricht, kippt das.

**W4 Menüs und Dialoge (08.12.2026)** (Reste aus W4/W7b, A3/A4; Fotos `.lokal/w4-fotos/` vorher/nachher1/nachher2, 1280 und
1024, hell und dunkel, mit der Test-Attrappe von SolidCraft; Gutachter 2 Runden blind A/B gegen `kontextmenue.webp`,
`menue-tooltip.webp`, `dialog.webp`). Kopf „Gefährlich“ stand schon seit der Nachbewertung vom 07.12.2026 (Baum,
Zeitleiste, Notizen); nichts nachgezogen. Geändert, alles in den Bausteinen: **Gruppenköpfe** in Zeilengröße (12 px), fett
(Token `weight-menu-heading` 700, dunkel 640) und in Textfarbe statt 11 px grau (`menuHeadingClass`). **Symbole**: die
Symbolzeile zeigt sie in 20 px, Menüzeilen füllen ihren 16-px-Platz, gleich in welcher Größe der Aufrufer sie zeichnet;
neue Tokens `icon-lg` 20 und `icon-xl` 24 px (aus `tokens-2027.css`). **Tooltip** mit Spitze (`TipArrow`: ein um 45°
gedrehtes Quadrat aus Fläche und Rand, gesetzt von React Arias `OverlayArrow`; kein gezeichneter Pfad), Abstand 8 statt
4 px (`TOOLTIP_OFFSET`), Text 13 statt 12 px; auch an Menüzeilen-Hinweisen, am Senden-Knopf und an „Auf dieser Fläche
drucken“. **Rückfrage**: Titel 18 px wie unter Schritten, Warnzeichen 24 px, Text 13 px mit engerem Zeilenabstand.
Gründe und Beschreibungen in Menüzeilen brechen ausgeglichen um (`text-pretty`, kein Einzelwort mehr allein). Am
**Werte-Popover** ein Kopf wie ein Gruppenkopf (vorher 11 px blass, las sich unter den Werten) und 8 px Abstand zum
Paneel. Bewertung (T/K/D/L, alt → neu, Runde 2): Kontextmenü 3/3/4/4 → 4/4/4/4, Rückfrage 3/4/4/4 → 4/5/4/4,
Werte-Popover 3/3/4/3 → 4/4/4/4, Tooltip mit Kürzeln 3/4/3/4 → 4/4/4/4, Tooltip mit Grund 3/3/3/4 → 4/4/4/4,
Tooltip in der Symbolzeile 2/3/3/4 → 3/3/4/4, Projektmenü 3/3/3/3 → 3/3/3/3 (Runde 1 beide 3/3/2/3; das allein stehende „führt“ ist weg). Offen: ~~der Tooltip eines
Symbols der Symbolzeile verdeckt den Menükopf und hebt sich auf der gleichen Fläche schwach ab (Windows-Muster oben
beibehalten; darunter läge er auf der ersten Gruppe); Symbole der Menüzeilen in `text-muted`, das Zielbild zeigt sie in
Textfarbe~~ (Titelleiste und Symbolzeilen-Tooltip unten); ~~gesperrte Zeilen: Name (`text-muted`) und Grund (`text-subtle`) hell fast gleich (Token, siehe
Nachbewertung)~~ (Menü-Reste unten); ~~das Projektmenü wurde nur ganz gesperrt fotografiert (Attrappe ohne Projekt)~~ (Werkzeugleiste und
Projektmenü unten); Tooltip-Inhalt einzeilig
(Zielbild: Name über den Kappen, A3-Entscheidung).
**A17-Reste 1024 (08.12.2026)** (Fotos `.lokal/b8-a17-fotos/`, Gutachter Runde 1 → 2 blind A/B): **Prüfkörperbild**
öffnet per Klick groß (Haus-`Dialog` xl wie das Foto im Assistenten, Lupe unten rechts, Tooltip „Prüfkörper groß
zeigen“, Esc schließt nur das Bild): die Ziffern sind dort rund 20 px statt 8 px hoch; Schritt 2 bleibt bei 1024 × 640
ohne Scrollen, das Bild selbst unverändert (kein neuer Render). Bewertung Prüfkörper (T/K/D/L) blind alt 2/3/4/2 → neu
4/3/4/4; danach die Lupe für die Klarheit (nicht nachbewertet). **Angebote** (`useOffers.ts:94`): „Am Teil zeigen“
wählt Körper als `bodies`, auch einen einzigen; die Angebote zählten das als „nichts gewählt“ und boten bei einem
gezeigten Körper Explosion und Druckplatte statt „Auswahl einpassen“ / „Auswahl aufheben“ – ein Fehler, behoben über
`selectionKind` in `commands/offers.ts` mit Unit-Test. Die übrigen Punkte waren schon erledigt (Befundkopf „{bodies}
sind getrennte Körper“, Suchfeld-Stufen, beide in „Reste 1024“); Runde 1 bestätigte das bei 1024 (Druckprüfung
4/4/4/4). Offen: ~~in der Titelleiste verbreitert „· Prüft noch“ die Ampel während einer Prüfung um rund 95 px und schiebt
den Rest (`print/`)~~ (Titelleiste und Symbolzeilen-Tooltip unten); bei 1280 bleiben unter dem Fuß des Toleranz-Schritts 2 rund 150 px frei (Einstellungen mit fester
Höhe, Bild an die Spaltenbreite gebunden, Dichte 3 alt wie neu). Der Vertragstest „a template from the start page …
(F3)“ scheitert vorbestehend an einer Zeitleisten-Zeile, die er im Tab Parameter sucht (Tabs seit A10).

**A17-Reste Toleranz (12.12.2026):** Die Fußleiste steht auch unter einem kurzen Schritt am unteren Rand (bei 1280
blieben unter Schritt 2 rund 130 px frei, die Knöpfe sprangen je Schritt), der Tooltip der Lupe steht unter dem Bild
statt über dem Schrittzähler. Blind (A/B, Treue/Klarheit/Dichte/Lesbarkeit): Schritt 1 4/4/3/5 → 5/5/4/5, Schritt 2
4/5/4/5 → 5/5/5/5, Bild überfahren 4/4/4/5 → 5/5/5/5; Großansicht 4/5/4/4. Offen: Die Vorschau (Schritt 4) kennzeichnet
ohne abgelesene Werte nicht, dass sich nichts ändert.
**Titelleiste und Symbolzeilen-Tooltip (08.12.2026)** (Fotos `.lokal/titel-fotos/` vorher/nachher1/nachher2, 1280 und
1024, de und en, hell und dunkel, mit der Test-Attrappe; Gutachter 2 Runden blind A/B gegen `menue-tooltip.webp` und
`kontextmenue.webp`). **Prüf-Ampel**: während einer Nachmessung steht der Kreisel an der Stelle des Aufklapppfeils und
der Rahmen ist gestrichelt (ein Zeichen auch ohne Bewegung); „· Prüft noch“ neben der Befundzahl hört nur noch der
Screenreader (`sr-only`, Ansage wie bisher). Die Ampel behält so ihre Breite, Export und Suche stehen pixelgleich wie
nach der Prüfung (vorher rund 95 px breiter, die Suche schrumpfte bei 1280 auf ihr Symbol). Runde 1 (Kreisel statt
Warnzeichen) las sich als „lädt“ statt „Befund“; das Warnzeichen bleibt deshalb. **Symbolzeilen-Tooltip**: steht neben
dem Menü auf Höhe der Symbolzeile wie der Hinweis einer Menüzeile (`RowTip`), mit Spitze zum Menü; rechts, wenn dort
200 px Platz sind, sonst links (gemessen beim Zeigen/Fokus in `ToolButton`, `ui/Menu.tsx`). Runde 1 (über dem Menü)
verdeckte die Zeile, zu der das Menü gehört – schlechter als vorher. **Symbole** der Menüzeilen und der Symbolzeile in
Textfarbe wie im Zielbild. Bewertung (T/K/D/L, Runde 2 blind alt → neu): Ampel prüft mit Befund 3/4/2/4 → 4/4/4/4, prüft
ohne Befund 3/3/4/4 → 4/4/4/4, fertig 4/4/4/4 → 4/4/4/4 (pixelgleich), Menü mit Symbol-Tooltip 2/3/3/3 → 4/4/4/4.
Offen: ~~gesperrte Zeilen Name (`text-muted`) und Grund (`text-subtle`) hell weiter fast gleich – `text-subtle` ist durch
4,5 : 1 auf `surface-hover` gebunden, `text-muted` dunkler zu ziehen träfe jeden Nebentext (Token-Entscheidung)~~ (Menü-Reste unten); ~~der Kreisel
ist bei 1024 hell klein und blass, der gestrichelte Rand hell schwach~~ (Feinschliff Werkzeugleiste und Ampel unten); die Spitze zeigt auf den Menürand, beim ersten
Symbol rund 250 px vom Symbol entfernt; Wechsel „Prüft noch“ → „Druckbereit · 1 Befund“ verschiebt die Nachbarn um rund
20 px (anderer Inhalt, vertretbar).
**Menü-Reste (08.12.2026)** (Fotos `.lokal/menue-fotos/` vorher/nachher1/nachher2, Spec dort; 1280 und 1024, de und
en, hell und dunkel, mit der Test-Attrappe; Gutachter 2 Runden blind A/B gegen `kontextmenue.webp`). **Entscheidung
Manuel 08.12.2026:** gesperrte Menüzeilen unterscheiden Name und Sperrgrund über die Form, nicht über neue Farben: der
Grund steht kleiner mit einem kleinen Schloss davor (Tabler `IconLock`, `aria-hidden`; der Grund bleibt lesbarer Text),
der Name bleibt in Zeilengröße; Tokens unverändert. Umgesetzt in `MenuItem` (`ui/Menu.tsx`), damit auch in der
Befehlssuche, die denselben Baustein nutzt. Die Zeile ist 12 px (`text-sm`), der Grund deshalb weiter 11 px
(`text-xs`, „kleiner“), das Schloss 14 px (`size-icon-sm`). In der Befehlssuche verliert der Name einer gesperrten
Zeile das Medium-Gewicht und ihre Tastenkappen stehen in `text-muted` wie der Name (Runde 1: dunkel lud „Strg Z“ in
voller Stärke zum Drücken ein). **Kürzel**: die Symbolzeile zeigt unter dem Wort die Tastenkappe ihres Befehls (F2,
Leertaste, I im Baum; Umschalt F, Esc in der Ansicht), die Liste wiederholt die Symbolzeile weiter nicht; das
Baummenü wird bei 1024 18 px höher und scrollt nicht. **Schrittmenü** der Zeitleiste: die Gruppe „Bearbeiten“
(Umbenennen, Werte ändern, Unterdrücken) entfällt, sie stand schon in der Symbolzeile; 1024: 379 → 276 px.
`ChatResizer` ohne die seit #767 ungenutzte untere Kante und `measure`. Bewertung (T/K/D/L, blind alt → neu):
Baummenü 1024 hell/dunkel 3/3/4/4 → 4/4/4/4, 1280 en 3/3/4/4 → 4/4/4/4; Schrittmenü 1024 3/3/2/4 → 4/4/4/4, 1280
3/3/3/4 → 4/4/4/4; Befehlssuche gesperrt 1280 hell 4/3/4/4 → 4/4/4/4, dunkel 3/3/4/3 → (Runde 1 4/4/4/3) 4/4/4/4;
Menü der Ansicht 3/3/4/4 → 4/4/4/4. Offen: gesperrte Namen der Befehlssuche dunkel noch hell (`text-muted`, Token);
Ausblenden heißt im Baum Leertaste, in der Ansicht H (Zielbild H) – zwei Befehle des Registers; nur Befehle mit
Tasten tragen eine Kappe (Werte ändern, Unterdrücken keine).
**Werkzeugleiste und Projektmenü (08.12.2026)** (Fotos `.lokal/leiste-fotos/` vorher/nachher, Ausschnitte in `crop/`,
1280 × 800 und 1024 × 640, de und en, hell und dunkel, echter SolidCraft mit der Vorlage Gehäuse; Leiste in Ruhe, mit
Tooltip, „Mehr“ offen, Schnitt + Druckbarkeit + Messen an; Projektmenü bei offenem Projekt; Gutachter Runde 1 alter
Stand, Runde 2 blind A/B gegen `viewport-leisten.webp`, `menue-tooltip.webp`). Erste Nachbewertung der Leiste seit W5.
**Paneele der Werkzeuge**: bei 1024 × 640 lief der Stapel aus Druckbarkeit, Messen und Schnitt 16 px über die
Statusleiste (verdeckte „SolidCraft verbunden“ und die Körperzahl), „Kamera folgt Änderungen“ verschwand darunter. Die
Paneele stehen jetzt in einem eigenen Scrollbereich (`view-panels` in `ViewTools.tsx`, `min-h-0`, 12 px Rand für den
Schatten im Polster der Spalte); er endet über dem Kamera-Schalter, die Statusleiste bleibt frei. Die Paneelköpfe
(Druckbarkeit, Messen, Schnitt, gezeigte Änderungen) haben den Gruppenkopf der Menüs (12 px, `font-menu-heading`,
Textfarbe statt 11 px grau): grau las sich dunkel schwächer als die Legendenzeilen darunter. **Bemaßung** zeigt Tablers
`dimensions` (Kasten mit Maßpfeilen) statt der Zoo-Maßlinie, auch im Menü der 3D-Ansicht; die Linie war neben „Messen“
(Lineal) kaum zu unterscheiden. Bewertung (T/K/D/L, Runde 1 alt → Runde 2 blind neu): Leiste in Ruhe 4/3/4/4 → 4/4/4/4
(Runde 2 alt 4/4/4/4, das neue Symbol „leicht vorn“), Tooltip 4/4/4/5 → 4/4/4/4, „Mehr“ 4/4/4/4 → 4/4/4/4, aktive
Werkzeuge 1024 3/3/2/4 → 4/4/4/4, 1280 3/4/3/4 → 4/4/4/4, Projektmenü mit offenem Projekt 4/5/4/5 → 4/4/4/4
(unverändert). Offen (Feinschliff, nicht unter 4): der Scrollbereich schneidet das letzte Paneel hart ab und zeigt die
klassische Scrollleiste; ~~im Schnitt-Paneel zwei Symbolknöpfe ohne Text („An Fläche“ blass), das Zielbild beschriftet
sie; die Verlaufsfläche der Druckbarkeits-Legende schiebt die Texte rund 60 px nach rechts~~; der Tooltip eines mittleren
Werkzeugs verdeckt „Kamera folgt Änderungen“; ~~aktive Werkzeuge hell nur am Farbton erkennbar (Fläche 1,12 : 1 zur
Leiste), drei nebeneinander lesen sich als Block; in gesperrten Zeilen von „Mehr“ bleiben die Tastenkappen kräftig;
„Umbenennen …“ im Projektmenü ohne F2 (SH-051)~~ (Feinschliff Werkzeugleiste und Ampel unten); das Symbol „Schnitt“ (Messer) nennt Runde 1 mehrdeutig, Tabler hat
keinen Würfel mit Ebene.
**Feinschliff Werkzeugleiste und Ampel (09.12.2026)** (Fotos `.lokal/schliff-fotos/` vorher/nachher1/nachher2, Spec
`schliff-shots.spec.ts` dort; 1280 × 800 und 1024 × 640, de und en, hell und dunkel; Leiste mit echtem SolidCraft und der
Vorlage Gehäuse, Ampel mit der Test-Attrappe; Gutachter 2 Runden blind A/B gegen `viewport-leisten.webp`,
`menue-tooltip.webp`, `druckpruefung.webp`). **Aktive Werkzeuge** tragen zur hellen Akzentfläche einen 1-px-Rahmen im
Akzent (`inset-ring`), wie der Text-Umschalter mit `border-accent`: ein zweites Merkmal neben dem Farbton (WCAG 1.4.1), drei
aktive nebeneinander stehen als drei Knöpfe. Umgesetzt in `toggleSelected` (`ui/Button.tsx`), gilt damit für alle
Symbol-Umschalter (Skizzenblock, Startseite, Notizen, Galerie). **Schnitt-Paneel**: „An Fläche“ steht als Text neben dem
Symbol in der Achsenzeile (Zielbild), „Umdrehen“ als beschriftete Aktion unter dem Schieber wie „Ebene hinzufügen“; der
Name ist der sichtbare Text, der Tooltip sagt ihn ausführlich. Beides in einer Zeile mit X/Y/Z wäre bei 222 px
Paneelbreite zu schmal. **Druckbarkeits-Legende**: der Verlauf steht als Streifen unter seinem Text statt als 40-px-Feld
in der Farbfeld-Spalte; alle Texte beginnen wieder nach dem 16-px-Feld. **Mehr**: Tastenkappen gesperrter Zeilen standen
seit #768 schon in `text-muted`; sie verlieren jetzt zusätzlich ihre Füllung (Unterschied über die Form wie das Schloss,
`ui/Menu.tsx`), dunkel wirkte die gefüllte Kappe sonst wie eine zum Drücken; gilt auch in der Befehlssuche. **Prüf-Ampel**:
prüft sie ohne Befund, ist der gestrichelte Rand `border-strong` statt `border`; der Kreisel steht in Textfarbe mit
Strich 2,5 statt grau; Größe und Breite unverändert, Export und Suche stehen pixelgleich. **F2 im Projektmenü**
weggelassen: F2 ist im Arbeitsbereich „Körper umbenennen“ im Baum (`tree.rename`) und auf der Startseite „Projekt
umbenennen“ (`home.rename`); eine Kappe am Menüeintrag verspräche eine Taste, die dort etwas anderes tut. **Tooltip über
„Kamera folgt Änderungen“** nicht geändert: Runde 1 öffnete die Tooltips der Leiste nach oben; sie lagen dann über
Projektname, Rückgängig und „Gespeichert“ und schnitten die Kante der Titelleiste – blind schlechter (3/3/4/3 statt
4/3/4/4), deshalb zurück. Bewertung (T/K/D/L, Runde 2 blind alt → neu): aktive Werkzeuge 1280 3/3/4/4 → 4/4/4/4 (hell
und dunkel), 1024 3/3/3/4 → 4/4/3/4 (D: Paneele scrollen, beide Stände); „Mehr“ 1024 hell 4/3/4/4 → 4/4/4/4, 1280 dunkel
4/3/4/4 → 4/4/4/4; Ampel prüft ohne Befund 1024 hell und dunkel 4/3/4/4 → 4/4/4/4, mit Befund 4/3/4/4 → 4/4/4/4, fertig
4/4/4/4 (pixelgleich); Tooltip 4/3/4/4 → 4/3/4/4 (gleicher Stand). Offen: der Tooltip eines Werkzeugs über dem
Kamera-Schalter (K 3) – nach oben schlechter, mehr Abstand kostete bei 1024 × 640 rund 30 px Paneelhöhe; bleibt eine
Platzfrage für den Schalter (z. B. an den Würfel); bei 1024 × 640 ist der Schnitt-Hinweis erst nach Scrollen zu sehen,
der gesperrte Knopf „An Fläche“ wirkt bis dahin grundlos grau; bei 1280 schiebt ein langes Paneel den Kamera-Schalter
über das Achsenkreuz; die Verlaufszeile der Legende ist doppelt so hoch und ohne Farbfeld (Gutachter: bricht das Raster
leicht).

## Strang B – 3D-Viewport

| PR | Inhalt | Messung gegen Basis |
|---|---|---|
| B1 | Messbasis (`viewport-baseline.spec.ts`), Qualitätsstufe automatisch aus der Grafikerkennung (Software → Leistung), Electron 45.6.1 | Öffnen, fps, Speicher |
| B2 | Nachbearbeitung: `postprocessing` + MSAA im Composer/SMAA, N8AO, Bewegungsmodus (Effekte aus beim Drehen) | p95 Frame-Zeit je Karte |
| B3 | Studio-Look: HDRI (Poly Haven CC0), Hintergrundverlauf, weiche Kontaktschatten, Raster mit Haupt-/Nebenlinien | Bildvergleich mit Zielbild |
| B4 | Hover/Picking: BVH, Hover über Uniform statt Farbpuffer-Neuaufbau | Hover-Kosten je Mausbewegung |
| B5 | Kanten und Auswahl: Fat Lines dpr-korrekt, Silhouette, Auswahl-Outline mit verdeckter Kontur | Draw Calls |
| B6 | Bedienung sichtbar: neue Werkzeugleiste, Viewport-Kontextmenü, Auswahl-Leiste, ViewCube 24-px-Zonen + Startansicht + Projektion | – (nutzt A4) |
| B7 | Darstellungsarten sauber (Röntgen sortiert, verdeckte Kanten), Tasten | fps je Modus |
| B8 | Isolieren/Ausblenden als reine Ansichtsaktion | – |
| B9 | Ansichten merken (benannt, je Projekt) | – |
| B10 | Schnitt: bis 3 Ebenen, Kappe (Stencil), Schraffur, Kontur, 3D-Griff | fps mit Schnitt |
| B11 | Messmodus mit Fang (Ecke, Kantenmitte, Kreismitte), Messlinien im Raum | – |
| B12 | Druckbarkeit am Modell: Überhang nach Winkel, Wandstärken-Karte, Legende | fps mit Einfärbung |
| B13 | Bildschirmfoto (PNG 1×/2×/4×, transparent) und Präsentationsansicht | – |
| B14 | Navigations-Voreinstellungen (Fusion, SolidWorks, Onshape, Blender, Slicer) + Touchpad-Gesten | – |
| B15 | 3D-Maus (`@3dconnexion/3dconnexionjs` nach Lizenzprüfung, Rückfall WebHID) | – |
| B16 | Große Baugruppen als `BatchedMesh`, Normteile instanziert | Draw Calls, fps bei ≥ 20 Körpern |

B6 braucht `ContextMenu` aus A4; sonst sind die Stränge unabhängig.

## Reihenfolge, wenn nur eine Sitzung arbeitet
A0 → A1 → B1 → A2 → A3 → B2 → A4 → B3 → A5 → B4 → A6 → B5 → A7 → B6 → A8 → … (abwechselnd, damit sichtbarer
Fortschritt in beiden Strängen entsteht). Homepage und `site:shots` erst, wenn Manuel das neue UI für fertig erklärt.
