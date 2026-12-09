# UI 2027 – Elemente

Jedes einzelne Bedienelement, jeder Text, Tooltip, Kürzel und Zustand. 1801 Zeilen, IDs je Ordner (`SH` shell, `AS` assistant, `HO` home, `UI` ui, `VW` viewer, `DR` print, `NO` notes). Was hier fehlt, gilt als vergessen. Die Spalte PR wird bei der Umsetzung gefüllt.

# Teil 1: Shell und App-Rahmen


Je Bereich aus `bereiche-shell.md` eine Tabelle. Orte relativ zu `apps/desktop/src/renderer/src`, Hauptprozess
mit Zusatz „(HP)“ relativ zu `apps/desktop/src`. Tiefe = Klicks ab Hauptansicht mit offenem Projekt (0 = sofort
sichtbar; „Kürzel“ = nur per Taste; „A“ = erscheint von selbst). Texte wörtlich aus `i18n/de.json` / `i18n/en.json`
als `Schlüssel`: „de“ / „en“; ⚠ markiert fehlende oder ungleichwertige Übersetzung. Token-Werte: `control-sm` 24 px,
`row` 28 px, `text-xs` 11 px, `titlebar` 40 px, `statusbar` 24 px (`packages/design-tokens/src/tokens.css`).

## App-Rahmen und Layout

| ID | Element | Art | Ort | Tiefe | Sichtbar | Gebraucht wenn | Text de / en | Problem | Vorschlag | PR |
|---|---|---|---|---|---|---|---|---|---|---|
| SH-001 | Fenstergröße (Start 1440 × 900, min. 960 × 600) | Fenster | `main/index.ts:168-198` (HP) | 0 | sichtbar | immer | – | Mindestbreite passt nicht zu den Paneel-Grenzen: Struktur bis 480 + Chat min. 320 lässt bei 960 px nur 160 px Ansicht | Mindestbreite der Ansicht (480) erzwingen: Seitenbreite und Chatbreite gemeinsam am Fenster begrenzen | A10 |
| SH-002 | Grundlayout Titelleiste / Struktur · Ansicht+Zeitleiste · Chat / Statusleiste | Layout | `App.tsx:38-53` | 0 | sichtbar | immer | – | Kein Paneel ein-/ausklappbar, kein Kürzel dafür; bei 960 px bleibt der Ansicht wenig Platz | Klappknöpfe für Struktur und Chat (Titelleiste) mit Kürzel (z. B. Strg+B / Strg+J) und gemerktem Zustand | A10 |
| SH-003 | Arbeitsbereich `inert` unter der Startseite | Zustand | `App.tsx:42` | 0 | bedingt (Startseite offen) | Startseite offen | – | – | – | |
| SH-004 | Max. Chatbreite-Rechnung `MIN_VIEW = 240 + 480` | Layout | `shell/chatWidth.ts:11` | 0 | sichtbar | Chat ziehen | – | Rechnet mit fester Strukturbreite 240, seit N-09 ist sie 200–480 | `maxChatWidth(windowWidth, sideWidth)` mit der aktuellen Seitenbreite | A10 |
| SH-005 | Fenster scrollt nie (`overflow: clip`) | Scrollleiste | `styles.css:25-36` | 0 | sichtbar | immer | – | – | – | |
| SH-006 | Scrollleisten der Paneele | Scrollleiste | `shell/Tree.tsx:180`, `shell/Timeline.tsx:246` (inline `scrollbarWidth: 'thin'`), sonst Standard | 0 | bedingt (Überlauf) | Inhalt länger als Paneel | – | Kein gemeinsamer Stil, kein Farb-Token; zwei Stellen dünn per Inline-Stil, Dialoge/Chat/Einstellungen mit System-Leiste | Globale `::-webkit-scrollbar`-Regeln in `styles.css` (10 px, runder Daumen in `--cs-color-scrollbar`, beim Überfahren `-hover`, keine Pfeile; keine `scrollbar-width`/`-color`, die sie in Chromium aufheben), Inline-Stile entfernen | |
| SH-007 | Mauszeiger | Cursor | `shell/Tree.tsx:166,259,408` (`cursor-default`), `shell/ChatResizer.tsx:125` (col/row-resize), `shell/Timeline.tsx:115` (`ew-resize`), `ui/Button.tsx:22` (`disabled:cursor-not-allowed`) | 0 | sichtbar | Hover | – | Je Datei gesetzt, kein globaler Default; gleiche Geste (horizontal ziehen) mit `col-resize` und `ew-resize` | Cursor-Regeln zentral in `styles.css`/Utility; einheitlich `col-resize` für horizontale Griffe | |
| SH-008 | Fokusring `focus-ring` / `focus-ring-inset` | Fokus | `packages/design-tokens/src/tailwind-theme.css:179-188` | 0 | bei Tastaturfokus | Tastaturbedienung | – | `styles.css:165-168` baut den Ring für Tabellen von Hand nach (2 px, Versatz 1 px) | Utility `focus-ring` per `@apply` nutzen | |
| SH-009 | Reduzierte Bewegung | – | `styles.css:52-73` | 0 | bedingt (System-Einstellung) | `prefers-reduced-motion` | – | – (CSS-Animationen und Übergänge abgedeckt; Kamerafahrten der 3D-Ansicht nicht Teil dieser Aufnahme) | – | |
| SH-010 | Titelleiste als Zugfläche (`app-region: drag`, Platz für Fensterknöpfe) | Layout | `styles.css:42-50` | 0 | sichtbar | Fenster ziehen | – | Nur `button, a, input, [role=button]` sind ausgenommen; `title`-Tooltips von Speicherstand und Verbindungsstatus liegen in der Zugfläche und erscheinen nicht | Statuselemente `app-region: no-drag` und echte `Tip`-Tooltips | A3, A11 |
| SH-011 | Dunkles Thema (`dark:`-Variante) | – | `styles.css:14-23` | 0 | bedingt | Thema dunkel | – | – | – | |
| SH-012 | Paneelgrenzen als Konstanten (Struktur 200/240/480, Chat 320/420/760) | Regler | `shell/ChatResizer.tsx:49-51`, `shell/chatWidth.ts:7-9` | 0 | sichtbar | ziehen | – | Einzelwerte im Code statt Tokens | Tokens `--cs-size-side-*`, `--cs-size-chat-*` | A10 |
| SH-013 | Gemerkte Breiten und Abschnittszustände (`localStorage` `partbuddy.*`) | – | `shell/ChatResizer.tsx:8,52`, `shell/Tree.tsx:20-39` | 0 | unsichtbar | Neustart | – | „Alles zurücksetzen“ läuft im Hauptprozess und lässt diese Werte stehen (Renderer-Speicher) | Layout in „Alles zurücksetzen“ aufnehmen oder eigenen Eintrag „Layout zurücksetzen“ | A10 |

## Absturzanzeige

| ID | Element | Art | Ort | Tiefe | Sichtbar | Gebraucht wenn | Text de / en | Problem | Vorschlag | PR |
|---|---|---|---|---|---|---|---|---|---|---|
| SH-014 | Absturztext | Fehlerzustand | `main.tsx:29-30` | A | bedingt (nach Absturz) | Oberfläche abgestürzt | `app.crashed.text`: „PartBuddy ist auf einen Fehler gestoßen. Dein Teil bleibt erhalten, der Fehler steht im Protokoll.“ / „PartBuddy ran into an error. Your part is kept, the error is in the log.“ | Sagt „im Protokoll“, aber nicht wo; kein Weg dorthin | Zweiter Knopf „Logdatei zeigen“ (`settings.about.revealLogButton`) | |
| SH-015 | Knopf „Neu laden“ | Knopf | `main.tsx:31-36` | A | bedingt (nach Absturz) | Absturz | `app.crashed.reload`: „Neu laden“ / „Reload“ | Klassen von Hand (`rounded-md border px-3 py-1`): kein `pressable`, kein Fokusring, kein Hover, kein Autofokus | `buttonClass('primary')` als Klassenkette übernehmen, `reload.focus()` | |

## Titelleiste

| ID | Element | Art | Ort | Tiefe | Sichtbar | Gebraucht wenn | Text de / en | Problem | Vorschlag | PR |
|---|---|---|---|---|---|---|---|---|---|---|
| SH-016 | Logo-Knopf (Marke + Wortmarke) | Knopf | `shell/TitleBar.tsx:96-109`, `shell/BrandMark.tsx:10-17` | 0 | sichtbar | Startseite öffnen/schließen | `app.name`: „PartBuddy“ / „PartBuddy“ | Dass das Logo die Startseite umschaltet, ist nur am Tooltip erkennbar; Höhe nur durch Inhalt (kein `h-control`) | Eigener „Startseite“-Eintrag oder sichtbarer Zustand; `min-h-control-sm` | |
| SH-017 | Tooltip am Logo (Startseite zu) | Tooltip | `shell/TitleBar.tsx:95` | 0 | bei Hover | Projekt offen | `home.open`: „Startseite mit den Projekten“ / „Start page with the projects“ | Kein Kürzel für die Startseite | Kürzel vergeben und im Tooltip zeigen | |
| SH-018 | Tooltip am Logo (Startseite offen) | Tooltip | `shell/TitleBar.tsx:95` | 0 | bei Hover | Startseite offen | `home.close`: „Zurück zum Projekt“ / „Back to the project“ | Esc schließt die Startseite (`home/HomePage.tsx:132`), der Tooltip sagt es nicht | `shortcut="Esc"` am Tip | |
| SH-019 | Zugänglicher Name des Logo-Knopfs | Text | `shell/TitleBar.tsx:102` | 0 | unsichtbar (Screenreader) | – | „PartBuddy, Startseite mit den Projekten“ (zusammengesetzt) | – | – | |
| SH-020 | Trenner „/“ | Text | `shell/TitleBar.tsx:114` | 0 | bedingt (Startseite zu) | – | – (fest „/“) | – | – | |
| SH-021 | Navigationsname der Projektzeile | Text | `shell/TitleBar.tsx:113` | 0 | unsichtbar (Screenreader) | – | `app.design`: „Teil“ / „Design“ ⚠ | Begriffe uneinheitlich: Teil, Design, Projekt für dasselbe | Glossar festlegen (Projekt = Ordner, Teil = Modell) und hier „Projekt“ / „Project“ | A19b |
| SH-022 | Projektname (kein Modell) | Text | `shell/TitleBar.tsx:91` | 0 | bedingt (Modell nicht bereit) | Verbindung fehlt | `app.noDesign`: „Kein Teil“ / „No design“ ⚠ | EN „design“, DE „Teil“; neben `app.untitled` „New part“ inkonsistent | „No part“ oder einheitlich „design“ | A19b |
| SH-023 | Projektname (unbenannt) | Text | `shell/TitleBar.tsx:89-91` | 0 | bedingt (Name leer/„Untitled“) | neues Projekt | `app.untitled`: „Neues Teil“ / „New part“ | – | – | |
| SH-024 | Speicherstand „Speichert …“ | Text | `shell/TitleBar.tsx:142-143,157` | 0 | bedingt (`connection.save` = saving) | nach jeder Änderung | `app.save.saving`: „Speichert …“ / „Saving …“ | – | – | |
| SH-025 | Speicherstand „Gespeichert“ | Text | `shell/TitleBar.tsx:144-145,157` | 0 | bedingt (saved) | – | `app.save.saved`: „Gespeichert“ / „Saved“ | – | – | |
| SH-026 | Speicherstand „Nicht gespeichert“ | Fehlerzustand | `shell/TitleBar.tsx:146-147,153` | 0 | bedingt (failed) | Speichern scheiterte | `app.save.failed`: „Nicht gespeichert“ / „Not saved“ | Kein Grund, keine Aktion („Erneut speichern“), kein Hinweis/Toast | Klickbar machen: Grund im Popover + „Erneut versuchen“; zusätzlich Fehler-Hinweis | |
| SH-027 | Tooltip am Speicherstand | Tooltip | `shell/TitleBar.tsx:152` | 0 | bei Hover (nativ) | – | `app.save.hint`: „PartBuddy speichert das Teil nach jeder Änderung.“ / „PartBuddy saves the part after every change.“ | Natives `title` in der Zugfläche: erscheint nicht; per Tastatur nie | `Tip` an einem fokussierbaren Element mit `no-drag` | A3 |
| SH-028 | Verbindungsstatus „sucht“ | Text | `shell/TitleBar.tsx:127-130` | 0 | bedingt | Start | `solidcraft.searching`: „SolidCraft wird gesucht“ / „Looking for SolidCraft“ | Statuswechsel werden nicht angesagt (`StatusDot` ohne `role="status"`) | Live-Region um den Status | A11 |
| SH-029 | Verbindungsstatus „nicht installiert“ | Fehlerzustand | `shell/TitleBar.tsx:20,127-130` | 0 | bedingt | SolidCraft fehlt | `solidcraft.notInstalled`: „SolidCraft nicht installiert“ / „SolidCraft not installed“ | Nicht klickbar, kein Weg zu Download oder Einstellungen › SolidCraft | Status als Knopf, öffnet `setSettingsSection('solidcraft', 'engine')` | A11 |
| SH-030 | Verbindungsstatus „läuft nicht“ | Text | `shell/TitleBar.tsx:21,127-130` | 0 | bedingt | – | `solidcraft.notRunning`: „SolidCraft läuft nicht“ / „SolidCraft not running“ | Keine Aktion („SolidCraft starten“ gibt es nur in der Ansicht) | Status-Popover mit „SolidCraft starten“ | A11 |
| SH-031 | Verbindungsstatus „startet“ | Text | `shell/TitleBar.tsx:127-130` | 0 | bedingt | Start | `solidcraft.starting`: „{name} startet“ / „Starting {name}“ | – | – | |
| SH-032 | Verbindungsstatus „verbindet“ | Text | `shell/TitleBar.tsx:127-130` | 0 | bedingt | – | `solidcraft.connecting`: „Verbindung zu {name}“ / „Connecting to {name}“ | DE ohne Verb (liest sich wie ein Zustand „verbunden“) | „Verbinde mit {name} …“ | A11 |
| SH-033 | Verbindungsstatus „verbunden“ | Text | `shell/TitleBar.tsx:19,127-130` | 0 | bedingt | Normalfall | `solidcraft.connected`: „{name}“ / „{name}“ (z. B. „SolidCraft 0.54.1“) | Zustand nur über die grüne Punktfarbe (WCAG 1.4.1) | Text „verbunden“ im zugänglichen Namen bzw. Icon-Form je Zustand | A11 |
| SH-034 | Verbindungsstatus „baut neu auf“ | Text | `shell/TitleBar.tsx:26` | 0 | bedingt | Modell wird gespiegelt | `solidcraft.rebuilding`: „{name} · baut neu auf“ / „{name} · rebuilding“ | – | – | |
| SH-035 | Verbindungsstatus „verloren“ | Fehlerzustand | `shell/TitleBar.tsx:21` | 0 | bedingt | SolidCraft beendet | `solidcraft.lost`: „Verbindung zu {name} verloren“ / „Connection to {name} lost“ | – | – | |
| SH-036 | Verbindungsstatus „nicht erreichbar“ | Fehlerzustand | `shell/TitleBar.tsx:20` | 0 | bedingt | Verbindung scheitert | `solidcraft.failed`: „{name} nicht erreichbar“ / „{name} could not be reached“ | Keine Details, keine Aktion | Popover mit Detail und „Erneut suchen“ (`connection.retry`) | A11 |
| SH-037 | Spiegelung fehlgeschlagen (Punkt gelb bei „verbunden“) | Fehlerzustand | `shell/TitleBar.tsx:19` | 0 | bedingt (`mirror` = failed) | – | – (nur Farbe) | Nur Farbwechsel, Text bleibt „SolidCraft 0.54.1“ | Text ergänzen („· Anzeige veraltet“) | |
| SH-038 | Tooltip Modell-Revision | Tooltip | `shell/TitleBar.tsx:125` | 0 | bei Hover (nativ) | – | `solidcraft.revision`: „Modell-Revision {revision}“ / „Model revision {revision}“ | Entwicklerangabe; natives `title` in der Zugfläche erscheint nicht | Ins Diagnose-/Über-Fenster verschieben | A3 |
| SH-039 | Einstellungen (Zahnrad) | Icon-Knopf | `shell/SettingsMenu.tsx:12-21` | 0 | sichtbar | Einstellungen öffnen | `settings.title`: „Einstellungen“ / „Settings“ | – | – | |
| SH-040 | Tooltip Einstellungen mit Kürzel | Tooltip | `shell/SettingsMenu.tsx:13-14`, `ui/Button.tsx:105` | 0 | bei Hover/Fokus | – | „Einstellungen  Strg+,“ / „Settings  Ctrl+,“ | – | – | |
| SH-041 | Fensterknöpfe des Systems (Farben aus Tokens) | Icon | `shell/TitleBar.tsx:56-78` | 0 | sichtbar | – | – | – | – | |

## Projektmenü

| ID | Element | Art | Ort | Tiefe | Sichtbar | Gebraucht wenn | Text de / en | Problem | Vorschlag | PR |
|---|---|---|---|---|---|---|---|---|---|---|
| SH-042 | Projektname mit Pfeil (Menü-Auslöser) | Knopf | `shell/ProjectMenu.tsx:106-115` | 0 | bedingt (Startseite zu) | Projektaktionen | Name des Projekts; zugänglich `project.menu`: „Projekt {name}“ / „Project {name}“ | Höhe nur durch Text (`px-1`, kein `h-control-sm`), Audit AX-04 maß 22 px | `h-control-sm` | |
| SH-043 | Menü „Projekt“ (Name) | Text | `shell/ProjectMenu.tsx:118` | 1 | im Menü (Screenreader) | – | `project.title`: „Projekt“ / „Project“ | – | – | |
| SH-044 | Neues Projekt | Menüeintrag | `shell/ProjectMenu.tsx:133` | 1 | im Menü | neues Teil beginnen | `project.new`: „Neues Projekt“ / „New project“ | Deaktiviert ohne Begründung, solange SolidCraft nicht headless verbunden ist (`:120`) | Grund als zweite Zeile/Tooltip („SolidCraft startet …“) | A4 |
| SH-045 | Kürzel-Anzeige Strg+N im Menü | Kürzel | `shell/ProjectMenu.tsx:45,133` | 1 | im Menü | – | „Strg+N“ / „Ctrl+N“ (über `settings.keys.token.ctrl`) | – | – | |
| SH-046 | Öffnen … | Menüeintrag | `shell/ProjectMenu.tsx:134` | 1 | im Menü | Projekt öffnen | `project.open`: „Öffnen …“ / „Open …“ | Gleiche Aktion heißt in der Kürzelübersicht „Projekt öffnen“ (`settings.keys.openProject`); deaktiviert ohne Begründung | Einheitlich „Projekt öffnen …“; Grund zeigen | A4 |
| SH-047 | Kürzel-Anzeige Strg+O im Menü | Kürzel | `shell/ProjectMenu.tsx:134` | 1 | im Menü | – | „Strg+O“ / „Ctrl+O“ | – | – | |
| SH-048 | Als neues Projekt importieren … | Menüeintrag | `shell/ProjectMenu.tsx:135` | 1 | im Menü | STEP/STL/… als Projekt | `project.import`: „Als neues Projekt importieren …“ / „Import as new project …“ | Deaktiviert ohne Begründung | Grund zeigen | A4 |
| SH-049 | Datei einfügen … | Menüeintrag | `shell/ProjectMenu.tsx:136` | 1 | im Menü | Datei ins Design | `project.insert`: „Datei einfügen …“ / „Insert file …“ | Gleiche Aktion im Baum ohne „…“ (`structure.insertFile`) | Ellipse vereinheitlichen | A4 |
| SH-050 | Trenner nach Einfügen | Text | `shell/ProjectMenu.tsx:137` | 1 | im Menü | – | – | – | – | |
| SH-051 | Umbenennen … | Menüeintrag | `shell/ProjectMenu.tsx:138` | 1 | im Menü | – | `project.rename`: „Umbenennen …“ / „Rename …“ | Kein Kürzel (Vorarbeit nennt F2, gilt nur im Baum) | F2 bei Fokus auf dem Projektnamen | |
| SH-052 | Duplizieren | Menüeintrag | `shell/ProjectMenu.tsx:139` | 1 | im Menü | Kopie anlegen | `project.duplicate`: „Duplizieren“ / „Duplicate“ | Wechselt still ins Duplikat, kein Hinweis (`:128`) | Erfolgshinweis „Kopie „{name}“ ist offen“ | |
| SH-053 | Im Explorer zeigen | Menüeintrag | `shell/ProjectMenu.tsx:140` | 1 | im Menü | Ordner öffnen | `project.reveal`: „Im Explorer zeigen“ / „Show in Explorer“ | Nie deaktiviert, auch ohne Projekt; `void api.reveal()` ohne `catch` (`:129`) → Fehler verschluckt; auf macOS „Finder“ | Wie die anderen an `project` koppeln, Fehler als Hinweis; Text je Plattform | A4 |
| SH-054 | Als Datei exportieren … | Menüeintrag | `shell/ProjectMenu.tsx:141` | 1 | im Menü | Projekt als .partbuddy weitergeben | `project.exportPackage`: „Als Datei exportieren …“ / „Export as a file …“ | Unklar neben „Exportieren“ (3MF/STL/STEP) in der Titelleiste; sagt nicht, welche Datei | „Projektdatei (.partbuddy) speichern …“ | A19b |
| SH-055 | Trenner vor Papierkorb | Text | `shell/ProjectMenu.tsx:142` | 1 | im Menü | – | – | – | – | |
| SH-056 | In den Papierkorb … | Menüeintrag | `shell/ProjectMenu.tsx:143` | 1 | im Menü | Projekt löschen | `project.trash`: „In den Papierkorb …“ / „Move to recycle bin …“ | Nicht als destruktiv gekennzeichnet (gleiche Farbe wie alle) | Gefahrfarbe für Text/Icon | A4 |
| SH-057 | Kürzel Strg+N | Kürzel | `shell/ProjectMenu.tsx:87-101` | Kürzel | nur Kürzel | neues Projekt | – | Wirkt nur bei Headless-Verbindung, sonst ohne Rückmeldung | Hinweis „SolidCraft startet noch“ statt Stille | |
| SH-058 | Kürzel Strg+O | Kürzel | `shell/ProjectMenu.tsx:87-101` | Kürzel | nur Kürzel | Projekt öffnen | – | wie SH-057 | wie SH-057 | |
| SH-059 | Hinweis nach Papierkorb | Toast | `shell/ProjectMenu.tsx:161` | A | bedingt | nach Löschen | `project.trashed`: „„{name}“ liegt im Papierkorb auf der Startseite und lässt sich dort wiederherstellen.“ / „“{name}” is in the bin on the start page and can be restored there.“ | Kein „Rückgängig“ im Hinweis; EN „bin“, Dialog „recycle bin“ | Aktion „Wiederherstellen“; EN einheitlich „recycle bin“ | A5 |
| SH-060 | Hinweis Projekt exportiert | Toast | `shell/ProjectMenu.tsx:177` | A | bedingt | nach Export | `project.exportedPackage`: „Das Projekt ist als .partbuddy-Datei gespeichert, mit Chat, Versionen und Skizzen.“ / „The project is saved as a .partbuddy file, with conversation, versions and sketches.“ | Kein „Im Ordner zeigen“ (anders als beim 3MF-Export) | Aktion `actions.showInFolder` | |
| SH-061 | Hinweis Projektfehler | Toast | `shell/ProjectMenu.tsx:164,180`, `shell/projectSwitch.ts:31` | A | bedingt | Fehler | `project.failed`: „Das ging nicht: {detail}“ / „That did not work: {detail}“ | `{detail}` ist die rohe, meist englische Fehlermeldung; zweite Formel neben `actions.failed` | Fehlercodes übersetzen, eine Formel für beide | A5 |

## Projekt umbenennen

| ID | Element | Art | Ort | Tiefe | Sichtbar | Gebraucht wenn | Text de / en | Problem | Vorschlag | PR |
|---|---|---|---|---|---|---|---|---|---|---|
| SH-062 | Dialog „Projekt umbenennen“ | Dialog | `shell/ProjectMenu.tsx:214-258` | 2 | bedingt | Umbenennen | – | Kein Schließen-X (Versionen und Einstellungen haben eines) | `DialogClose` im Kopf | A5 |
| SH-063 | Überschrift | Überschrift | `shell/ProjectMenu.tsx:224-226` | 2 | sichtbar | – | `project.renameTitle`: „Projekt umbenennen“ / „Rename project“ | Klassenkette von Hand statt `dialogTitleClass` | `dialogTitleClass` | |
| SH-064 | Feld „Name“ | Feld | `shell/ProjectMenu.tsx:234-245` | 2 | sichtbar | – | `project.name`: „Name“ / „Name“ | – | – | A6 |
| SH-065 | Hilfetext unter dem Feld | Text | `shell/ProjectMenu.tsx:246` | 2 | sichtbar | – | `project.renameHint`: „Ordner und Dateien im Projektordner bekommen diesen Namen.“ / „The folder and files in the project folder get this name.“ | – | – | |
| SH-066 | Fehler: verbotene Zeichen | Fehlerzustand | `shell/ProjectMenu.tsx:191-192` | 2 | bedingt (beim Tippen) | `\ / : * ? " < > \|` getippt | `project.renameError.chars`: „Ein Name darf keines dieser Zeichen enthalten: \\ / : * ? \" \| und keine spitzen Klammern.“ / „A name cannot contain any of these characters: \\ / : * ? \" \| nor angle brackets.“ | – | – | |
| SH-067 | Fehler: kein gültiger Name | Fehlerzustand | `shell/ProjectMenu.tsx:204` | 2 | bedingt | – | `project.renameError.empty`: „Von diesem Namen bleibt kein gültiger Dateiname übrig.“ / „Nothing of this name is left for a valid file name.“ | Unklar, was zu tun ist | „Bitte Buchstaben oder Ziffern verwenden.“ | A19b |
| SH-068 | Fehler: Name vergeben | Fehlerzustand | `shell/ProjectMenu.tsx:204` | 2 | bedingt | – | `project.renameError.exists`: „Es gibt schon ein Projekt mit diesem Namen.“ / „A project of this name exists already.“ | – | – | |
| SH-069 | Fehler: noch kein Projekt | Fehlerzustand | `shell/ProjectMenu.tsx:204` | 2 | bedingt | – | `project.renameError.noProject`: „Das Design hat noch kein Projekt; es bekommt eines, sobald es Inhalt hat.“ / „The design has no project yet; it gets one once it has content.“ | Fall ist vorab bekannt (Menü sperrt bei `project` null) – Text erklärt Interna | Text kürzen: „Erst etwas konstruieren, dann umbenennen.“ | A19b |
| SH-070 | Fehler: beschäftigt | Fehlerzustand | `shell/ProjectMenu.tsx:204` | 2 | bedingt | – | `project.renameError.busy`: „Gerade nicht möglich.“ / „Not possible right now.“ | Kein Grund | „Der Assistent arbeitet gerade – gleich noch einmal.“ | A19b |
| SH-071 | Fehler: technisch | Fehlerzustand | `shell/ProjectMenu.tsx:207` | 2 | bedingt | – | `project.failed` (siehe SH-061) | wie SH-061 | wie SH-061 | A5 |
| SH-072 | Abbrechen | Knopf | `shell/ProjectMenu.tsx:249` | 2 | sichtbar | – | `project.cancel`: „Abbrechen“ / „Cancel“ | – | – | |
| SH-073 | Umbenennen (Bestätigen) | Knopf | `shell/ProjectMenu.tsx:250-252` | 2 | sichtbar | – | `project.renameSave`: „Umbenennen“ / „Rename“ | Während der Arbeit nur gesperrt, keine Lade-Anzeige; Erfolg ohne Rückmeldung | `isPending={busy}`; kurzer Erfolgshinweis | A3 |

## Papierkorb-Bestätigung

| ID | Element | Art | Ort | Tiefe | Sichtbar | Gebraucht wenn | Text de / en | Problem | Vorschlag | PR |
|---|---|---|---|---|---|---|---|---|---|---|
| SH-074 | Überschrift | Überschrift | `shell/ProjectMenu.tsx:275-277` | 2 | sichtbar | – | `project.trashTitle`: „„{name}“ in den Papierkorb?“ / „Move \"{name}\" to the recycle bin?“ ⚠ | EN mit geraden, `project.trashed` mit typografischen Anführungszeichen | EN “…” | |
| SH-075 | Text (offenes Projekt) | Text | `shell/ProjectMenu.tsx:278` | 2 | bedingt (`opensNew`) | – | `project.trashBody`: „Der Projektordner mit dem Teil, Chat, Versionen und Exporten kommt in den Papierkorb unten auf der Startseite und lässt sich dort 30 Tage lang wiederherstellen. Danach zeigt PartBuddy die Startseite.“ / „The project folder with design, chat, versions and exports goes to the bin at the bottom of the start page and can be restored there for 30 days. PartBuddy then shows the start page.“ ⚠ | EN „bin“/„chat“, Schwestertext „recycle bin“/„conversation“ | EN angleichen | A19b |
| SH-076 | Text (anderes Projekt) | Text | `shell/ProjectMenu.tsx:278` | – | bedingt (Startseite) | – | `project.trashBodyKeep`: „Der Projektordner mit dem Teil, Chat, Versionen und Exporten kommt in den Papierkorb unten auf der Startseite und lässt sich dort 30 Tage lang wiederherstellen.“ / „The project folder with design, conversation, versions and exports goes to the recycle bin at the bottom of the start page and can be restored there for 30 days.“ | – | – | |
| SH-077 | Abbrechen (Autofokus) | Knopf | `shell/ProjectMenu.tsx:280-282` | 2 | sichtbar | – | `project.cancel`: „Abbrechen“ / „Cancel“ | – | – | |
| SH-078 | In den Papierkorb (Gefahr) | Knopf | `shell/ProjectMenu.tsx:283-292` | 2 | sichtbar | – | `project.trashConfirm`: „In den Papierkorb“ / „Move to recycle bin“ | – | – | A5 |

## Design-Aktionen

| ID | Element | Art | Ort | Tiefe | Sichtbar | Gebraucht wenn | Text de / en | Problem | Vorschlag | PR |
|---|---|---|---|---|---|---|---|---|---|---|
| SH-079 | Werkzeugleiste (Name) | Text | `shell/DesignActions.tsx:184` | 0 | unsichtbar (Screenreader) | – | `actions.toolbar`: „Design-Aktionen“ / „Design actions“ | Denglisch, Begriff „Design“ | „Aktionen am Teil“ | |
| SH-080 | Rückgängig | Icon-Knopf | `shell/DesignActions.tsx:185-187` | 0 | sichtbar (gesperrt ohne Verlauf) | Schritt zurück | `actions.undo`: „Rückgängig“ / „Undo“ | Gesperrt ohne Begründung (Verbindung? Assistent? kein Verlauf?); React-Aria zeigt an gesperrten Knöpfen kein Tooltip | Tooltip-Wrapper auch im gesperrten Zustand, Text mit Grund | A3 |
| SH-081 | Tooltip Rückgängig | Tooltip | `shell/DesignActions.tsx:185`, `ui/Button.tsx:105` | 0 | bei Hover/Fokus (nur aktiv) | – | „Rückgängig  Strg+Z“ / „Undo  Ctrl+Z“ | Nennt nicht, was zurückgenommen wird | „Rückgängig: {Schrittname}“ aus dem Verlauf | |
| SH-082 | Wiederholen | Icon-Knopf | `shell/DesignActions.tsx:188-190` | 0 | sichtbar | Schritt wiederholen | `actions.redo`: „Wiederholen“ / „Redo“ | wie SH-080 | wie SH-080 | |
| SH-083 | Tooltip Wiederholen | Tooltip | `shell/DesignActions.tsx:188` | 0 | bei Hover/Fokus | – | „Wiederholen  Strg+Y“ / „Redo  Ctrl+Y“ | Strg+Umschalt+Z wirkt auch, steht nicht da | Beide Kürzel zeigen | |
| SH-084 | Kürzel Strg+Z (Cmd+Z) | Kürzel | `shell/DesignActions.tsx:90-106` | Kürzel | nur Kürzel | – | – | Wirkt stumm nicht, während der Assistent arbeitet | Kurzer Hinweis „Wartet auf den Assistenten“ | |
| SH-085 | Kürzel Strg+Y (Cmd+Y) | Kürzel | `shell/DesignActions.tsx:97` | Kürzel | nur Kürzel | – | – | wie SH-084 | wie SH-084 | |
| SH-086 | Kürzel Strg+Umschalt+Z | Kürzel | `shell/DesignActions.tsx:97` | Kürzel | nur Kürzel | – | – | Nirgends angezeigt außer in der Kürzelübersicht | Im Tooltip zeigen (SH-083) | |
| SH-087 | Versionen | Icon-Knopf | `shell/DesignActions.tsx:191-193` | 0 | sichtbar | Versionen öffnen | `versions.title`: „Versionen“ / „Versions“ | Gesperrt ohne Headless-Verbindung, ohne Begründung; kein Kürzel | Grund im Tooltip; Kürzel (z. B. Strg+Umschalt+H) | |
| SH-088 | Tooltip Versionen | Tooltip | `shell/DesignActions.tsx:191` | 0 | bei Hover/Fokus | – | „Versionen“ / „Versions“ | – | – | |
| SH-089 | Trennstrich | Icon | `shell/DesignActions.tsx:194` | 0 | sichtbar | – | – | – | – | |
| SH-090 | Exportieren (Menü-Auslöser) | Knopf | `shell/DesignActions.tsx:195-200` | 0 | sichtbar | 3MF/STL/STEP/Slicer | `actions.export`: „Exportieren“ / „Export“ | Gesperrt ohne Körper/Verbindung/während der Assistent arbeitet, ohne Tooltip und ohne Grund; kein Kürzel | Tooltip mit Grund; Strg+E | A3 |
| SH-091 | In SolidCraft öffnen | Icon-Knopf | `shell/DesignActions.tsx:268-272` | 0 | bedingt (Headless) | Design im CAD bearbeiten | `actions.openInSolidCraft`: „In SolidCraft öffnen“ / „Open in SolidCraft“ | Icon `ExternalLink` liest sich wie ein Web-Link | SolidCraft-/App-Symbol (freies Paket) | |
| SH-092 | Tooltip In SolidCraft öffnen | Tooltip | `shell/DesignActions.tsx:269` | 0 | bei Hover/Fokus | – | „In SolidCraft öffnen“ / „Open in SolidCraft“ | – | – | |
| SH-093 | Hinweis nach „In SolidCraft öffnen“ | Toast | `shell/DesignActions.tsx:176-181` | A | bedingt | – | `actions.openedInSolidCraft`: „Das Design liegt in Dokumente\\PartBuddy und öffnet sich in SolidCraft. PartBuddy zeigt deine Änderungen dort live.“ / „The design is in Documents\\PartBuddy and opens in SolidCraft. PartBuddy shows your changes there live.“ | Pfad fest im Text, falsch bei geändertem Projektordner; „dort live“ missverständlich (Änderungen in SolidCraft erscheinen in PartBuddy) | Pfad als Parameter; „Änderungen in SolidCraft erscheinen hier sofort.“ | A19b |
| SH-094 | Hinweis Aktion fehlgeschlagen | Toast | `shell/DesignActions.tsx:66` | A | bedingt | Fehler | `actions.failed`: „Das hat nicht geklappt: {detail}“ / „That did not work: {detail}“ | Rohes `{detail}`, zweite Formel neben `project.failed` | siehe SH-061 | A5 |

## Export-Menü

| ID | Element | Art | Ort | Tiefe | Sichtbar | Gebraucht wenn | Text de / en | Problem | Vorschlag | PR |
|---|---|---|---|---|---|---|---|---|---|---|
| SH-095 | 3MF | Menüeintrag | `shell/DesignActions.tsx:210-223` | 1 | im Menü | Datei für Bambu/Prusa/Orca | `actions.format.3mf.name`: „3MF“ / „3MF“ | Öffnet einen Speichern-Dialog (`main/index.ts:961`, HP), trägt aber kein „…“ | „3MF …“ | A17 |
| SH-096 | 3MF-Beschreibung | Text | `shell/DesignActions.tsx:221` | 1 | im Menü | – | `actions.format.3mf.hint`: „Für Bambu Studio, PrusaSlicer und Orca – empfohlen. Jedes Teil liegt richtig auf dem Druckbett.“ / „For Bambu Studio, PrusaSlicer and Orca – recommended. Every part lies the right way on the bed.“ | „empfohlen“ nur im Fließtext | Badge „Empfohlen“ | A17 |
| SH-097 | STL | Menüeintrag | `shell/DesignActions.tsx:210-223` | 1 | im Menü | – | `actions.format.stl.name`: „STL“ / „STL“ | wie SH-095 | „STL …“ | A17 |
| SH-098 | STL-Beschreibung | Text | `shell/DesignActions.tsx:221` | 1 | im Menü | – | `actions.format.stl.hint`: „Für jeden Slicer. Mehrere Teile kommen so heraus, wie sie konstruiert sind.“ / „For any slicer. Several parts come out as designed.“ | – | – | |
| SH-099 | STEP | Menüeintrag | `shell/DesignActions.tsx:210-223` | 1 | im Menü | anderes CAD | `actions.format.step.name`: „STEP“ / „STEP“ | wie SH-095 | „STEP …“ | A17 |
| SH-100 | STEP-Beschreibung | Text | `shell/DesignActions.tsx:221` | 1 | im Menü | – | `actions.format.step.hint`: „Zum Weiterbearbeiten in einem anderen CAD-Programm.“ / „To keep working in another CAD program.“ | – | – | |
| SH-101 | Trenner vor Teilen | Text | `shell/DesignActions.tsx:226` | 1 | im Menü | – | – | – | – | |
| SH-102 | Teilen-Paket … | Menüeintrag | `shell/DesignActions.tsx:228-239` | 1 | im Menü | Veröffentlichen auf Printables/MakerWorld | `actions.share.name`: „Teilen-Paket …“ / „Sharing package …“ | „…“ ohne Dialog (legt direkt den Ordner an, `main/index.ts:990-997`, HP); „Teilen-Paket“ holprig | „Paket zum Teilen erstellen“ ohne „…“ | A17 |
| SH-103 | Teilen-Beschreibung | Text | `shell/DesignActions.tsx:237` | 1 | im Menü | – | `actions.share.hint`: „3MF (jedes Teil auf seiner Druckfläche, wo eine gesetzt ist), STEP, vier Bilder und eine Beschreibung für Printables oder MakerWorld; ausgeblendete Körper bleiben draußen“ / „3MF (each part on its print face where one is set), STEP, four pictures and a description for Printables or MakerWorld; hidden bodies stay out“ | 30 Wörter in einem Menüeintrag | Auf eine Zeile kürzen („3MF, STEP, Bilder und Text für Printables/MakerWorld“), Rest in den Erfolgshinweis | A17 |
| SH-104 | Überschrift Slicer | Überschrift | `shell/DesignActions.tsx:245` | 1 | bedingt (Slicer gefunden) | – | `actions.slicer.title`: „Im Slicer öffnen“ / „Open in the slicer“ | Großbuchstaben (`uppercase`) für einen deutschen Satz | Normale Schreibung wie andere Menüköpfe | A17 |
| SH-105 | In {Slicer} öffnen | Menüeintrag | `shell/DesignActions.tsx:246-261` | 1 | bedingt (je gefundenem Slicer) | direkt drucken | `actions.slicer.open`: „In {name} öffnen“ / „Open in {name}“ | Kein Leerzustand, wenn kein Slicer gefunden; Liste lädt bei jedem Öffnen ohne Ladeanzeige | Eintrag „Kein Slicer gefunden“ (gesperrt) bzw. Platzhalter während des Ladens | A17 |
| SH-106 | Slicer-Beschreibung | Text | `shell/DesignActions.tsx:258` | 1 | bedingt | – | `actions.slicer.hint`: „Druckbare Körper auf ihrer Druckfläche; Normteile bleiben draußen“ / „Printable bodies on their print face; standard parts stay out“ | – | – | |
| SH-107 | Hinweis exportiert | Toast | `shell/DesignActions.tsx:148,63` | A | bedingt | nach Export | `actions.exported`: „Gespeichert als {file}“ / „Saved as {file}“ | – | – | |
| SH-108 | Aktion „Im Ordner zeigen“ im Hinweis | Knopf | `shell/DesignActions.tsx:63`, `shell/Toast.tsx:78-89` | A | bedingt | nach Export | `actions.showInFolder`: „Im Ordner zeigen“ / „Show in folder“ | – | – | |
| SH-109 | Hinweis an Slicer gesendet | Toast | `shell/DesignActions.tsx:139` | A | bedingt | – | `actions.sentToSlicer`: „In {name} geöffnet.“ / „Opened in {name}.“ | – | – | |
| SH-110 | Hinweis Teilen-Paket gespeichert | Toast | `shell/DesignActions.tsx:144` | A | bedingt | – | `actions.share.done`: „Teilen-Paket gespeichert in exports\\{folder}“ / „Sharing package saved in exports\\{folder}“ | Relativer Pfad ohne Bezug; keine Aktion „Im Ordner zeigen“ (öffnet Explorer selbst, ungefragt) | Aktion „Im Ordner zeigen“ statt automatischem Öffnen | |
| SH-111 | Zusatz ungeprüfte Normteile | Toast | `shell/DesignActions.tsx:124` | A | bedingt | Normteile ungeprüft | `actions.uncheckedParts`: „Als Druckteile enthalten, weil PartBuddy hier nicht prüfen konnte, ob es gekaufte Normteile sind (das Kommandozeilenprogramm von SolidCraft fehlt): {bodies}.“ / „Included as printed parts, because PartBuddy could not check here whether they are bought standard parts (SolidCraft's command-line program is missing): {bodies}.“ | Lang, technisch, hängt an einen Erfolgstext | Eigener Warnhinweis mit Link zu Einstellungen › SolidCraft | A19b |
| SH-112 | Zusatz ausgeblendete Körper | Toast | `shell/DesignActions.tsx:130` | A | bedingt | Körper ausgeblendet | `actions.hiddenLeftOut`: „Ausgeblendet und deshalb nicht dabei: {bodies}.“ / „Hidden, so left out: {bodies}.“ | Kommt erst nach dem Export | Vorher im Menü anzeigen („2 ausgeblendete Körper fehlen“) | A17 |
| SH-113 | Export-Rückfrage bei Druckbefunden | Dialog | `shell/DesignActions.tsx:152-159,273` (Inhalt `print/ExportConfirm.tsx`) | 2 | bedingt (rote Druckprüfung) | – | (in `print/`, nicht aufgenommen) | – | – | A5, A17 |

## Versionen

| ID | Element | Art | Ort | Tiefe | Sichtbar | Gebraucht wenn | Text de / en | Problem | Vorschlag | PR |
|---|---|---|---|---|---|---|---|---|---|---|
| SH-114 | Dialog Versionen | Dialog | `shell/VersionsDialog.tsx:262-340` | 1 | bedingt | – | – | Kein Ladezustand: `versions === null` zeigt nichts (`:319`) | Skelett/„Lädt …“ | A5, A18 |
| SH-115 | Überschrift mit Symbol | Überschrift | `shell/VersionsDialog.tsx:273-276` | 1 | sichtbar | – | `versions.title`: „Versionen“ / „Versions“ | – | – | |
| SH-116 | Schließen-X | Icon-Knopf | `shell/VersionsDialog.tsx:277-279` | 1 | sichtbar | – | `versions.close`: „Versionen schließen“ / „Close versions“ | Eigenes `IconButton` statt `DialogClose` (dort Esc-Sonderbehandlung U-03) | `DialogClose` verwenden | A18 |
| SH-117 | Tooltip Schließen mit Esc | Tooltip | `shell/VersionsDialog.tsx:277` | 1 | bei Hover/Fokus | – | „Versionen schließen  Esc“ / „Close versions  Esc“ | – | – | |
| SH-118 | Feld „Name der Version“ | Feld | `shell/VersionsDialog.tsx:288-296` | 1 | sichtbar | Version sichern | `versions.name`: „Name der Version“ / „Name of the version“ | – | – | A6 |
| SH-119 | Platzhalter Name | Text | `shell/VersionsDialog.tsx:292` | 1 | bedingt (Feld leer) | – | `versions.namePlaceholder`: „Zum Beispiel: vor dem Deckel“ / „For example: before the lid“ | – | – | |
| SH-120 | Version speichern | Knopf | `shell/VersionsDialog.tsx:297-299` | 1 | sichtbar | – | `versions.save`: „Version speichern“ / „Save version“ | Gesperrt bei leerem Namen ohne Hinweis; keine Lade-Anzeige | `isPending`; Name optional mit Standard „Version {Zeit}“ | A3, A18 |
| SH-121 | Fehlermeldung | Fehlerzustand | `shell/VersionsDialog.tsx:301-305` | 1 | bedingt | – | `project.failed` | Gilt für Speichern, Wiederherstellen und „Als Projekt“, steht aber oben am Speichern-Feld | Fehler an der auslösenden Zeile zeigen | A18 |
| SH-122 | Hinweis automatische Versionen | Text | `shell/VersionsDialog.tsx:307` | 1 | sichtbar | – | `versions.hint`: „PartBuddy speichert außerdem bei jedem Export und vor jeder Anfrage an den Assistenten eine Version, wenn sich das Teil geändert hat.“ / „PartBuddy also saves a version at every export and before each request to the assistant when the design changed.“ | Doppelt mit `versions.empty` | Im Leerzustand nur einmal sagen | A18 |
| SH-123 | Nur Meilensteine | Schalter | `shell/VersionsDialog.tsx:308-316` | 1 | sichtbar | Liste filtern | `versions.milestonesOnly`: „Nur Meilensteine“ / „Milestones only“ | Mit Filter und ohne Meilenstein bleibt die Fläche leer, kein Text | Leerzustand „Noch kein Meilenstein – „Als Meilenstein behalten“ an einer Version“ | A18 |
| SH-124 | Leerzustand | Leerzustand | `shell/VersionsDialog.tsx:319-322` | 1 | bedingt (keine Version) | – | `versions.empty`: „Noch keine Version gespeichert. Gib oben einen Namen ein; beim Exportieren und vor jeder Anfrage an den Assistenten legt PartBuddy selbst eine an.“ / „No version saved yet. Type a name above; PartBuddy also keeps one at every export and before every request to the assistant.“ | Auch nach einem Ladefehler sichtbar (`:201-203`) | Ladefehler eigener Zustand | A5, A18 |
| SH-125 | Listenname | Text | `shell/VersionsDialog.tsx:324` | 1 | unsichtbar (Screenreader) | – | `versions.list`: „{count} Version(en)“ / „{count} version(s)“ | Zählt alle, nicht die gefilterten | Gefilterte Zahl | A18 |
| SH-126 | Tagesüberschrift | Überschrift | `shell/VersionsDialog.tsx:327-329` | 1 | sichtbar | – | Datum `Intl` „full“ (z. B. „Freitag, 4. Dezember 2026“) | Steht als `li` in der Liste, nicht als Überschrift | `role="presentation"` + echte Gruppen (`ul` je Tag mit `aria-labelledby`) | A18 |
| SH-127 | Vorschaubild / Platzhalter | Icon | `shell/VersionsDialog.tsx:96-98` | 1 | sichtbar | – | – (Bild `alt=""`) | – | – | |
| SH-128 | Versionsname | Text | `shell/VersionsDialog.tsx:101-103` | 1 | sichtbar | – | Name oder `versions.reason.*` | – | – | |
| SH-129 | Herkunft „Von dir gespeichert“ | Text | `shell/VersionsDialog.tsx:104-106` | 1 | bedingt | – | `versions.reason.manual`: „Von dir gespeichert“ / „Saved by you“ | – | – | |
| SH-130 | Herkunft „Beim Export“ | Text | `shell/VersionsDialog.tsx:105` | 1 | bedingt | – | `versions.reason.export`: „Beim Export“ / „At export“ | – | – | |
| SH-131 | Herkunft „Vor dem Assistenten“ | Text | `shell/VersionsDialog.tsx:105` | 1 | bedingt | – | `versions.reason.assistant`: „Vor dem Assistenten“ / „Before the assistant“ | – | – | |
| SH-132 | Herkunft „Vor dem Wiederherstellen“ | Text | `shell/VersionsDialog.tsx:105` | 1 | bedingt | – | `versions.reason.restore`: „Vor dem Wiederherstellen“ / „Before restoring“ | – | – | |
| SH-133 | Zeitangabe relativ | Text | `shell/VersionsDialog.tsx:84,105` | 1 | sichtbar | – | relativ oder `home.justNow`: „gerade eben“ / „just now“ | – | – | |
| SH-134 | Wiederherstellen … | Knopf | `shell/VersionsDialog.tsx:136-138` | 1 | sichtbar | – | `versions.restore` + „ …“ im Code: „Wiederherstellen …“ / „Restore …“ | Ellipse im Code statt im Text | Eigenen Schlüssel mit „…“ | A18 |
| SH-135 | Rückfrage Wiederherstellen | Text | `shell/VersionsDialog.tsx:118-119` | 2 | bedingt | – | `versions.restoreQuestion`: „Aktuellen Stand als Version sichern und diese öffnen?“ / „Keep the current state as a version and open this one?“ | – | – | A18 |
| SH-136 | Abbrechen (Rückfrage) | Knopf | `shell/VersionsDialog.tsx:120` | 2 | bedingt | – | `project.cancel`: „Abbrechen“ / „Cancel“ | – | – | |
| SH-137 | Wiederherstellen (bestätigen) | Knopf | `shell/VersionsDialog.tsx:121-132` | 2 | bedingt | – | `versions.restore`: „Wiederherstellen“ / „Restore“ | Keine Lade-Anzeige | `isPending` | A3, A18 |
| SH-138 | Mit jetzt vergleichen | Knopf | `shell/VersionsDialog.tsx:139-141` | 1 | sichtbar | – | `versions.compare`: „Mit jetzt vergleichen“ / „Compare with now“ | Ergebnis nicht wieder schließbar | Umschalter „Vergleich ausblenden“ | A18 |
| SH-139 | Vergleich läuft | Ladezustand | `shell/VersionsDialog.tsx:150-153` | 2 | bedingt | – | `versions.comparing`: „Vergleiche …“ / „Comparing …“ | – | – | |
| SH-140 | Vergleich fehlgeschlagen | Fehlerzustand | `shell/VersionsDialog.tsx:154-157` | 2 | bedingt | – | `project.failed` | wie SH-061 | – | A5, A18 |
| SH-141 | Vergleich: beide ohne Körper | Leerzustand | `shell/VersionsDialog.tsx:21` | 2 | bedingt | – | `versions.compareEmpty`: „Weder die Version noch das Teil hat einen Körper.“ / „Neither the version nor the design has a body.“ | – | – | |
| SH-142 | Vergleich: nichts geändert | Text | `shell/VersionsDialog.tsx:25` | 2 | bedingt | – | `versions.compareSame`: „Seit dieser Version hat sich nichts geändert.“ / „Nothing changed since this version.“ | – | – | |
| SH-143 | Vergleich: Körper geändert | Text | `shell/VersionsDialog.tsx:31-32` | 2 | bedingt | – | `versions.changed`: „{added} mm³ dazu, {removed} mm³ weg ({regions} Stelle/n)“ / „{added} mm³ added, {removed} mm³ removed ({regions} place/s)“ | Stellen nicht in der Ansicht zeigbar | „Zeigen“ markiert die Stellen in der 3D-Ansicht | |
| SH-144 | Vergleich: verschoben | Text | `shell/VersionsDialog.tsx:33-34` | 2 | bedingt | – | `versions.moved`: „um {distance} mm verschoben“ / „moved by {distance} mm“ | – | – | |
| SH-145 | Vergleich: unverändert | Text | `shell/VersionsDialog.tsx:35` | 2 | bedingt | – | `versions.same`: „unverändert“ / „unchanged“ | – | – | |
| SH-146 | Vergleich: neu | Text | `shell/VersionsDialog.tsx:35` | 2 | bedingt | – | `versions.added`: „neu seit dieser Version“ / „new since this version“ | – | – | |
| SH-147 | Vergleich: entfernt | Text | `shell/VersionsDialog.tsx:35` | 2 | bedingt | – | `versions.removed`: „seit dieser Version entfernt“ / „removed since this version“ | – | – | |
| SH-148 | Als Meilenstein behalten … | Knopf | `shell/VersionsDialog.tsx:142-144` | 1 | bedingt (automatische Version) | – | `versions.keep` + „ …“: „Als Meilenstein behalten …“ / „Keep as milestone …“ | „Meilenstein“ nirgends erklärt (wird nicht automatisch gelöscht?); Ellipse im Code | Tooltip „Wird nie automatisch entfernt“; Ellipse in den Text | A18 |
| SH-149 | Umbenennen … (Version) | Knopf | `shell/VersionsDialog.tsx:142-144` | 1 | bedingt (eigene Version) | – | `versions.rename` + „ …“: „Umbenennen …“ / „Rename …“ | Ellipse im Code | – | A18 |
| SH-150 | Feld Name (Meilenstein) | Feld | `shell/VersionsDialog.tsx:62-65` | 2 | bedingt | – | `versions.name`: „Name der Version“ / „Name of the version“ | – | – | A6 |
| SH-151 | Abbrechen (Name) | Knopf | `shell/VersionsDialog.tsx:66` | 2 | bedingt | – | `project.cancel` | Esc im Feld schließt den ganzen Dialog statt nur das Formular | Esc im Formular abfangen | A18 |
| SH-152 | Behalten / Umbenennen (bestätigen) | Knopf | `shell/VersionsDialog.tsx:67-69` | 2 | bedingt | – | `versions.keep` / `versions.rename` | – | – | |
| SH-153 | Fehler beim Benennen | Fehlerzustand | `shell/VersionsDialog.tsx:70-74` | 2 | bedingt | – | `project.failed` | – | – | A5, A18 |
| SH-154 | Als neues Projekt öffnen | Knopf | `shell/VersionsDialog.tsx:145-147` | 1 | sichtbar | – | `versions.asProject`: „Als neues Projekt öffnen“ / „Open as new project“ | Vier gleichrangige Knöpfe je Zeile | Seltenes in ein „⋯“-Menü | A18 |
| SH-155 | Hinweis wiederhergestellt | Toast | `shell/VersionsDialog.tsx:251` | A | bedingt | – | `versions.restored`: „Die Version ist wieder offen; der Stand davor ist als Version gesichert.“ / „The version is open again; the state before is kept as a version.“ | – | – | |
| SH-156 | Hinweis als Projekt geöffnet | Toast | `shell/VersionsDialog.tsx:236` | A | bedingt | – | `versions.openedAsProject`: „Die Version ist jetzt ein eigenes Projekt; das ursprüngliche bleibt unverändert.“ / „The version is now a project of its own; the original stays as it was.“ | – | – | |

## Einstellungen – Rahmen, Suche, Navigation

| ID | Element | Art | Ort | Tiefe | Sichtbar | Gebraucht wenn | Text de / en | Problem | Vorschlag | PR |
|---|---|---|---|---|---|---|---|---|---|---|
| SH-157 | Einstellungsdialog | Dialog | `shell/SettingsDialog.tsx:881-996` | 1 | bedingt | – | – | Höhe als Einzelwert `h-[min(54rem,calc(100dvh_-_7rem))]` (`:890`) | Token `--cs-size-dialog-max-height` wie im Erststart | A14 |
| SH-158 | Überschrift | Überschrift | `shell/SettingsDialog.tsx:892-894` | 1 | sichtbar | – | `settings.title`: „Einstellungen“ / „Settings“ | – | – | A14 |
| SH-159 | Suchfeld | Feld | `shell/SettingsDialog.tsx:895-915` | 1 | sichtbar | Option finden | `settings.search.label`: „Einstellungen durchsuchen“ / „Search settings“ | Kein Kürzel zum Hineinspringen (Strg+F) | Strg+F im Dialog | A14 |
| SH-160 | Platzhalter Suche | Text | `shell/SettingsDialog.tsx:912` | 1 | bedingt (leer) | – | `settings.search.placeholder`: „Einstellungen durchsuchen“ / „Search settings“ | Gleicher Text wie der Name – kein Mehrwert | „z. B. Sprache, Grafik, Drucker“ | A14 |
| SH-161 | Suche leeren (X) | Icon-Knopf | `shell/SettingsDialog.tsx:916-918` | 1 | bedingt (Text im Feld) | – | `settings.search.clear`: „Suche leeren“ / „Clear search“ | Nur `aria-label`, kein Tooltip (alle anderen Icon-Knöpfe haben eines) | `IconButton` mit Tooltip „Suche leeren  Esc“ | A3 |
| SH-162 | Kürzel ↓ in die Treffer | Kürzel | `shell/SettingsDialog.tsx:905` | Kürzel | nur Kürzel | – | – | Nicht in der Kürzelübersicht | Aufnehmen | A2 |
| SH-163 | Kürzel Enter öffnet ersten Treffer | Kürzel | `shell/SettingsDialog.tsx:899-902` | Kürzel | nur Kürzel | – | – | Nicht angezeigt | Ersten Treffer optisch als „Enter“-Ziel markieren | A14 |
| SH-164 | Kürzel Esc leert zuerst die Suche | Kürzel | `shell/SettingsDialog.tsx:906` | Kürzel | nur Kürzel | – | – | – | – | A2 |
| SH-165 | Trefferzahl | Text | `shell/SettingsDialog.tsx:790-792` | 1 | bedingt (Suche) | – | `settings.search.count`: „{count} Einstellung(en)“ / „{count} setting(s)“ | – | – | A14 |
| SH-166 | Trefferliste | Auswahl | `shell/SettingsDialog.tsx:793-818` | 1 | bedingt (Suche) | – | `settings.search.results`: „Gefundene Einstellungen“ / „Matching settings“ | Navigation links bleibt auf dem alten Abschnitt markiert (N-04) | Auswahl in der Navigation aufheben, solange gesucht wird | A14 |
| SH-167 | Treffer: Name, Pfad „Abschnitt › Gruppe“, Hilfetext | Text | `shell/SettingsDialog.tsx:811-815` | 1 | bedingt | – | `t(entry.label)`, `settings.section.*` › `settings.group.*` | – | – | A14 |
| SH-168 | Leerzustand Suche | Leerzustand | `shell/SettingsDialog.tsx:783-785` | 1 | bedingt | kein Treffer | `settings.search.empty`: „Keine Einstellung passt zu „{query}“.“ / „No setting matches “{query}”.“ | Nur Text, kein Vorschlag | Ähnliche Begriffe oder „Alle Abschnitte zeigen“ | A14 |
| SH-169 | Schließen-X | Icon-Knopf | `shell/SettingsDialog.tsx:920`, `ui/Dialog.tsx:42` | 1 | sichtbar | – | `dialog.close`: „Schließen“ / „Close“ | – | – | |
| SH-170 | Tooltip Schließen mit Esc | Tooltip | `ui/Dialog.tsx:42` | 1 | bei Hover/Fokus | – | „Schließen  Esc“ / „Close  Esc“ | – | – | |
| SH-171 | Abschnitt Allgemein | Menüeintrag | `shell/SettingsDialog.tsx:69,936-946` | 1 | sichtbar | – | `settings.section.general`: „Allgemein“ / „General“ | – | – | A14 |
| SH-172 | Abschnitt SolidCraft | Menüeintrag | `shell/SettingsDialog.tsx:70` | 1 | sichtbar | – | `settings.section.solidcraft`: „SolidCraft“ / „SolidCraft“ | – | – | A14 |
| SH-173 | Abschnitt Assistent | Menüeintrag | `shell/SettingsDialog.tsx:71` | 1 | sichtbar | – | `settings.section.assistant`: „Assistent“ / „Assistant“ | – | – | A14 |
| SH-174 | Abschnitt Drucker und Material | Menüeintrag | `shell/SettingsDialog.tsx:72` | 1 | sichtbar | – | `settings.section.print`: „Drucker und Material“ / „Printer and material“ | – | – | A14 |
| SH-175 | Abschnitt Tastenkürzel | Menüeintrag | `shell/SettingsDialog.tsx:73` | 1 | sichtbar | – | `settings.section.shortcuts`: „Tastenkürzel“ / „Shortcuts“ | – | – | A14 |
| SH-176 | Abschnitt Über | Menüeintrag | `shell/SettingsDialog.tsx:74` | 1 | sichtbar | – | `settings.section.about`: „Über“ / „About“ | – | – | A14 |
| SH-177 | Abschnittsüberschrift | Überschrift | `shell/SettingsDialog.tsx:218` | 1 | sichtbar | – | `settings.section.*` | – | – | A14 |
| SH-178 | Einleitung Allgemein | Text | `shell/SettingsDialog.tsx:219` | 1 | sichtbar | – | `settings.intro.general`: „Wie PartBuddy aussieht und wo es deine Projekte ablegt.“ / „How PartBuddy looks and where it keeps your projects.“ | Erwähnt Start und 3D-Ansicht nicht | „Aussehen, Start, Projektordner und 3D-Ansicht.“ | A14 |
| SH-179 | Einleitung SolidCraft | Text | `shell/SettingsDialog.tsx:219` | 2 | sichtbar | – | `settings.intro.solidcraft`: „Das CAD-Programm, mit dem PartBuddy konstruiert.“ / „The CAD program PartBuddy designs with.“ | – | – | A14 |
| SH-180 | Einleitung Assistent | Text | `shell/SettingsDialog.tsx:219` | 2 | sichtbar | – | `settings.intro.assistant`: „Wer mit dir konstruiert und wie er dabei vorgeht.“ / „Who designs with you and how it goes about it.“ | Wiederholt fast wörtlich die Gruppe „Wer mit dir konstruiert“ | Eins von beiden kürzen | A14 |
| SH-181 | Einleitung Drucker und Material | Text | `shell/SettingsDialog.tsx:219` | 2 | sichtbar | – | `settings.intro.print`: „Drucker und Materialien, nach denen der Assistent konstruiert und die Druckprüfung misst.“ / „Printers and materials the assistant designs for and the print check measures against.“ | – | – | A14 |
| SH-182 | Einleitung Tastenkürzel | Text | `shell/SettingsDialog.tsx:219` | 2 | sichtbar | – | `settings.intro.shortcuts`: „Was mit Tastatur und Maus schneller geht.“ / „What goes faster with keyboard and mouse.“ | – | – | A14 |
| SH-183 | Gruppenüberschrift (Karte) | Überschrift | `shell/SettingsDialog.tsx:158-160` | 1 | sichtbar | – | `settings.group.*` | – | – | A14 |
| SH-184 | Optionsname | Text | `shell/SettingsDialog.tsx:136-138` | 1 | sichtbar | – | `t(entry.label)` | – | – | A14 |
| SH-185 | Optionshilfe | Text | `shell/SettingsDialog.tsx:146` | 1 | sichtbar | – | `t(entry.hint)` | Mehrere Hilfetexte 40–70 Wörter (siehe SH-230, SH-235) | Hilfetext ≤ 25 Wörter, Rest hinter „Mehr“ | A14 |
| SH-186 | Marke „Gilt nach Neustart“ | Text | `shell/SettingsDialog.tsx:139-144` | 1 | bedingt (`restart`) | – | `settings.restartNote`: „Gilt nach Neustart“ / „Applies after a restart“ | Fehlt bei „Im Web recherchieren“ (gilt erst ab dem nächsten Gespräch) | Zweite Marke „Ab nächstem Gespräch“ | A14 |
| SH-187 | Hervorhebung beim Sprung zu einer Option | Fokus | `shell/SettingsDialog.tsx:84-110,132` | 1 | bedingt (`settingsOption`) | Sprung aus der App | – | – | – | A14 |
| SH-188 | Ladezustand je Abschnitt | Ladezustand | `shell/SettingsDialog.tsx:329,525,556,597,671` | 1 | bedingt | Öffnen | – (Abschnitt bzw. Schalter fehlt, bis geladen) | Kein Platzhalter; Inhalt springt beim Laden | Skelettzeilen in Höhe der Optionen | A5 |
| SH-189 | Fehlerzustand beim Speichern | Fehlerzustand | `shell/SettingsDialog.tsx:331-336,368,379,392,410-415,429,440,461-466,532,562,605-608` | 1 | – (fehlt) | Speichern scheitert | – | Kein `catch`: eine gescheiterte Speicherung lässt den Schalter im neuen Zustand stehen | Fehler-Hinweis und Wert zurücksetzen | A5 |

## Einstellungen › Zurücksetzen-Bestätigung

| ID | Element | Art | Ort | Tiefe | Sichtbar | Gebraucht wenn | Text de / en | Problem | Vorschlag | PR |
|---|---|---|---|---|---|---|---|---|---|---|
| SH-190 | Bereich zurücksetzen | Knopf | `shell/SettingsDialog.tsx:178-181,221` | 1 (Allgemein) / 2 | sichtbar (außer Über, Tastenkürzel) | – | `settings.reset.section`: „Bereich zurücksetzen“ / „Reset section“ | Seltene, weitreichende Aktion gleichrangig neben der Überschrift (A-24) | Ans Abschnittsende oder in ein „⋯“-Menü | A14 |
| SH-191 | Rückfrage Allgemein | Text | `shell/SettingsDialog.tsx:186` | 2 | bedingt | – | `settings.reset.what.general`: „Sprache, Darstellung, Oberflächengröße, Startverhalten, Update-Suche und Projektordner kommen auf die Standardwerte zurück. Ein anderer Projektordner gilt nach einem Neustart.“ / „Language, appearance, interface size, start behaviour, the update check and the project folder go back to the defaults. Another project folder applies after a restart.“ | Setzt die Update-Suche zurück, die unter „Über“ steht; Grafik-Optionen nicht erwähnt | Liste an die tatsächlichen Optionen des Abschnitts angleichen | A14 |
| SH-192 | Rückfrage SolidCraft | Text | `shell/SettingsDialog.tsx:186` | 3 | bedingt | – | `settings.reset.what.solidcraft`: „PartBuddy sucht SolidCraft wieder selbst. Das gilt nach einem Neustart.“ / „PartBuddy finds SolidCraft itself again. This applies after a restart.“ | – | – | A14 |
| SH-193 | Rückfrage Assistent | Text | `shell/SettingsDialog.tsx:186` | 3 | bedingt | – | `settings.reset.what.assistant`: „Web-Recherche, die Konstruktionsregeln sowie Modell und Aufwand je Assistent kommen auf die Standardwerte zurück. Anmeldungen bleiben.“ / „Web research, the design rules and model and effort per assistant go back to the defaults. Sign-ins stay.“ | – | – | A14 |
| SH-194 | Rückfrage Drucker und Material | Text | `shell/SettingsDialog.tsx:186` | 3 | bedingt | – | `settings.reset.what.print`: „Drucker und Materialien kommen auf die Startprofile zurück; eigene Profile werden entfernt. Die Hinweise der Druckprüfung werden alle wieder eingeschaltet. Die Konstruktionsregeln des Assistenten bleiben.“ / „Printers and materials go back to the starting profiles; your own profiles are removed. The print check's hints are all turned on again. The assistant's design rules stay.“ | Löscht eigene Profile endgültig, Bestätigung ist trotzdem ein blauer Hauptknopf | Gefahr-Knopf, Text „Eigene Profile löschen und zurücksetzen“ | |
| SH-195 | Rückfrage Alles | Text | `shell/SettingsDialog.tsx:186` | 4 | bedingt | – | `settings.reset.what.all`: „Alle Einstellungen kommen auf die Standardwerte zurück, auch die Hinweise der Druckprüfung. Drucker- und Materialprofile, Projekte und Anmeldungen bleiben.“ / „All settings go back to the defaults, the print check's hints too. Printer and material profiles, projects and sign-ins stay.“ | – | – | A14 |
| SH-196 | Abbrechen | Knopf | `shell/SettingsDialog.tsx:188` | 2–4 | bedingt | – | `settings.reset.cancel`: „Abbrechen“ / „Cancel“ | – | – | A14 |
| SH-197 | Zurücksetzen (bestätigen) | Knopf | `shell/SettingsDialog.tsx:189-203` | 2–4 | bedingt | – | `settings.reset.go`: „Zurücksetzen“ / „Reset“ | `primary` statt `danger`; kein `catch` (Popover bleibt bei Fehler stumm offen); keine Lade-Anzeige | `variant="danger"`, `isPending`, Fehler-Hinweis | A3 |

## Einstellungen › Allgemein

| ID | Element | Art | Ort | Tiefe | Sichtbar | Gebraucht wenn | Text de / en | Problem | Vorschlag | PR |
|---|---|---|---|---|---|---|---|---|---|---|
| SH-198 | Gruppe Sprache und Darstellung | Überschrift | `shell/SettingsDialog.tsx:340` | 1 | sichtbar | – | `settings.group.appearance`: „Sprache und Darstellung“ / „Language and appearance“ | – | – | A14 |
| SH-199 | Sprache | Text | `shell/SettingsDialog.tsx:341` | 1 | sichtbar | – | `settings.language.title`: „Sprache“ / „Language“ | – | – | A14 |
| SH-200 | Hilfe Sprache | Text | `shell/SettingsDialog.tsx:146` | 1 | sichtbar | – | `settings.language.hint`: „Die Sprache der Oberfläche und des Assistenten. Wirkt sofort.“ / „The language of the interface and the assistant. Applies at once.“ | – | – | A14 |
| SH-201 | Sprache: Wie das System | Auswahl | `shell/SettingsDialog.tsx:342-351` | 1 | sichtbar | – | `settings.language.system`: „Wie das System“ / „Like the system“ | EN ungewöhnlich | „System default“ / „Use system setting“ | A14 |
| SH-202 | Sprache: Deutsch | Auswahl | `shell/SettingsDialog.tsx:345` | 1 | sichtbar | – | `settings.language.de`: „Deutsch“ / „Deutsch“ | – (Eigenname bewusst) | – | A6 |
| SH-203 | Sprache: English | Auswahl | `shell/SettingsDialog.tsx:345` | 1 | sichtbar | – | `settings.language.en`: „English“ / „English“ | – | – | A6 |
| SH-204 | Darstellung (Farbschema) | Text | `shell/SettingsDialog.tsx:353` | 1 | sichtbar | – | `settings.theme.title`: „Darstellung“ / „Appearance“ | Name meint das Farbschema, Gruppe heißt ebenfalls „…Darstellung“ | „Farbschema“ / „Theme“ | A14 |
| SH-205 | Hilfe Darstellung | Text | `shell/SettingsDialog.tsx:146` | 1 | sichtbar | – | `settings.theme.hint`: „Hell, dunkel oder wie im System eingestellt. Wirkt sofort, auch für die 3D-Ansicht.“ / „Light, dark or as set in the system. Applies at once, the 3D view included.“ | – | – | A14 |
| SH-206 | Darstellung: Wie das System | Auswahl | `shell/SettingsDialog.tsx:358-362` | 1 | sichtbar | – | `settings.theme.system`: „Wie das System“ / „Like the system“ | wie SH-201 | – | A14 |
| SH-207 | Darstellung: Hell | Auswahl | `shell/SettingsDialog.tsx:363` | 1 | sichtbar | – | `settings.theme.light`: „Hell“ / „Light“ | – | – | A6 |
| SH-208 | Darstellung: Dunkel | Auswahl | `shell/SettingsDialog.tsx:364` | 1 | sichtbar | – | `settings.theme.dark`: „Dunkel“ / „Dark“ | – | – | A6 |
| SH-209 | Oberflächengröße | Text | `shell/SettingsDialog.tsx:373` | 1 | sichtbar | – | `settings.zoom.title`: „Oberflächengröße“ / „Interface size“ | Kein Kürzel (Strg+Plus/Minus/0 üblich) | Kürzel ergänzen | |
| SH-210 | Hilfe Oberflächengröße | Text | `shell/SettingsDialog.tsx:146` | 1 | sichtbar | – | `settings.zoom.hint`: „Macht Schrift und Bedienelemente größer oder kleiner. Wirkt sofort.“ / „Makes text and controls larger or smaller. Applies at once.“ | – | – | A14 |
| SH-211 | Oberflächengröße 90 / 100 / 110 / 125 / 150 % | Auswahl | `shell/SettingsDialog.tsx:374-382` | 1 | sichtbar | – | im Code `` `${Math.round(step*100)} %` `` | Prozent im Code gebaut: EN „90 %“ statt „90%“ | `Intl.NumberFormat(lang, {style:'percent'})` | A6, W2 |
| SH-212 | Gruppe Start | Überschrift | `shell/SettingsDialog.tsx:385` | 1 | sichtbar | – | `settings.group.startup`: „Start“ / „Start“ | – | – | A14 |
| SH-213 | Beim Start zeigen | Text | `shell/SettingsDialog.tsx:386` | 1 | sichtbar | – | `settings.startPage.title`: „Beim Start zeigen“ / „Show at start“ | – | – | A14 |
| SH-214 | Hilfe Beim Start zeigen | Text | `shell/SettingsDialog.tsx:146` | 1 | sichtbar | – | `settings.startPage.hint`: „Die Startseite mit allen Projekten oder gleich das zuletzt geöffnete Projekt. Gilt beim nächsten Start.“ / „The start page with all projects, or the last project right away. Applies at the next start.“ | – | – | A14 |
| SH-215 | Startseite | Auswahl | `shell/SettingsDialog.tsx:390` | 1 | sichtbar | – | `settings.startPage.home`: „Startseite“ / „Start page“ | – | – | A6 |
| SH-216 | Letztes Projekt | Auswahl | `shell/SettingsDialog.tsx:390` | 1 | sichtbar | – | `settings.startPage.last`: „Letztes Projekt“ / „Last project“ | – | – | A6 |
| SH-217 | Gruppe Dateien | Überschrift | `shell/SettingsDialog.tsx:398` | 1 | sichtbar | – | `settings.group.files`: „Dateien“ / „Files“ | – | – | A14 |
| SH-218 | Projektordner | Text | `shell/SettingsDialog.tsx:399` | 1 | sichtbar | – | `settings.projects.title`: „Projektordner“ / „Project folder“ | – | – | A14 |
| SH-219 | Hilfe Projektordner | Text | `shell/SettingsDialog.tsx:146` | 1 | sichtbar | – | `settings.projects.hint`: „Hier legt PartBuddy jedes Projekt als eigenen Ordner ab.“ / „PartBuddy keeps every project in a folder of its own here.“ | – | – | A14 |
| SH-220 | Pfad des Projektordners | Text | `shell/SettingsDialog.tsx:280-285` | 1 | sichtbar | – | Pfad | Nicht anklickbar (kein „Im Explorer zeigen“) | Pfad als Link „Im Explorer zeigen“ | |
| SH-221 | Herkunft Standard | Text | `shell/SettingsDialog.tsx:286-288` | 1 | bedingt | – | `settings.projects.source.default`: „Der Standardordner unter Dokumente.“ / „The standard folder under Documents.“ | – | – | A14 |
| SH-222 | Herkunft gewählt | Text | `shell/SettingsDialog.tsx:286-288` | 1 | bedingt | – | `settings.projects.source.setting`: „Von dir gewählt.“ / „Chosen by you.“ | – | – | A14 |
| SH-223 | Herkunft vorgegeben | Text | `shell/SettingsDialog.tsx:286-288` | 1 | bedingt | Umgebungsvariable | `settings.projects.source.override`: „Vorgegeben – hier nicht änderbar.“ / „Set from outside – cannot be changed here.“ | Ursache nur im nativen `title` (`PARTBUDDY_PROJECTS_DIR`) | – (Testfall) | A3 |
| SH-224 | Anderen Ordner wählen … | Knopf | `shell/SettingsDialog.tsx:290-292` | 1 | sichtbar | – | `settings.projects.choose`: „Anderen Ordner wählen …“ / „Choose another folder …“ | Gesperrt bei Vorgabe ohne Tooltip | – | A14 |
| SH-225 | Zurück zu Dokumente\PartBuddy | Knopf | `shell/SettingsDialog.tsx:293-297` | 1 | bedingt (eigener Ordner) | – | `settings.projects.reset`: „Zurück zu Dokumente\\PartBuddy“ / „Back to Documents\\PartBuddy“ | Windows-Pfad fest im Text | Pfad als Parameter vom Hauptprozess | |
| SH-226 | Neustart-Hinweis Projektordner | Text | `shell/SettingsDialog.tsx:299-301` | 1 | bedingt | – | `settings.projects.restartHint`: „Der neue Projektordner gilt nach einem Neustart.“ / „The new project folder applies after a restart.“ | – | – | A14 |
| SH-227 | PartBuddy neu starten (Projektordner) | Knopf | `shell/SettingsDialog.tsx:302-304` | 1 | bedingt | – | `engine.restart`: „PartBuddy neu starten“ / „Restart PartBuddy“ | – | – | A14 |
| SH-228 | Gruppe 3D-Ansicht | Überschrift | `shell/SettingsDialog.tsx:403` | 1 | sichtbar | – | `settings.group.viewport`: „3D-Ansicht“ / „3D view“ | – | – | A14 |
| SH-229 | Darstellungsqualität | Text | `shell/SettingsDialog.tsx:404` | 1 | sichtbar | – | `settings.viewportQuality.title`: „Darstellungsqualität“ / „Display quality“ | – | – | A14 |
| SH-230 | Hilfe Darstellungsqualität | Text | `shell/SettingsDialog.tsx:146` | 1 | sichtbar | – | `settings.viewportQuality.hint`: „Leistung zeichnet in der Grundauflösung des Bildschirms, ohne geglättete Kanten und Schatten: für langsame Grafik oder große Teile. Ausgewogen ist der Standard. Qualität behält beim Drehen die volle Auflösung und zeichnet einen feineren Schatten. Gilt sofort.“ / „Performance draws at the screen's base resolution, without smoothed edges and shadow: for slow graphics or large parts. Balanced is the default. Quality keeps the full resolution while turning and draws a finer shadow. Applies at once.“ | 43 Wörter | Kurz „Leistung für langsame Grafik, Qualität für schnelle. Wirkt sofort.“; Details je Option als Tooltip | A14 |
| SH-231 | Leistung | Auswahl | `shell/SettingsDialog.tsx:408` | 1 | sichtbar | – | `settings.viewportQuality.performance`: „Leistung“ / „Performance“ | – | – | A6 |
| SH-232 | Ausgewogen | Auswahl | `shell/SettingsDialog.tsx:408` | 1 | sichtbar | – | `settings.viewportQuality.balanced`: „Ausgewogen“ / „Balanced“ | – | – | A6 |
| SH-233 | Qualität | Auswahl | `shell/SettingsDialog.tsx:408` | 1 | sichtbar | – | `settings.viewportQuality.quality`: „Qualität“ / „Quality“ | – | – | A6 |
| SH-234 | Grafikkarte (Auswahl) | Auswahl | `shell/SettingsDialog.tsx:420-433` | 1 | sichtbar | Zwei-GPU-Rechner | `settings.gpuPreference.title`: „Grafikkarte“ / „Graphics card“ | Gleicher Name wie die Infozeile SH-242; Breite als Einzelwert `w-[16rem]` (`:431`) | „Bevorzugte Grafikkarte“; Token-Breite | A14 |
| SH-235 | Hilfe Grafikkarte | Text | `shell/SettingsDialog.tsx:146` | 1 | sichtbar | – | `settings.gpuPreference.hint`: „Auf einem Rechner mit zwei Grafikkarten: Schnell wünscht die eigene Grafikkarte, Sparsam die im Prozessor, die Akku spart. Unter Windows stellt PartBuddy das in den Grafikeinstellungen von Windows für sich ein; Automatisch überlässt die Wahl wieder Windows. Unter Windows lässt sich auch genau eine Karte aus der Liste wählen; zwei baugleiche Karten unterscheidet Windows nicht. „Grafikkarte“ unten zeigt, welche zeichnet.“ / „On a computer with two graphics cards: …“ | 70 Wörter, Verweis auf gleichnamige Zeile | Auf zwei Sätze kürzen, Windows-Details hinter „Mehr“ | A14 |
| SH-236 | Grafikkarte: Automatisch | Auswahl | `shell/SettingsDialog.tsx:425` | 2 | im Menü | – | `settings.gpuPreference.auto`: „Automatisch“ / „Automatic“ | – | – | A6 |
| SH-237 | Grafikkarte: Schnell | Auswahl | `shell/SettingsDialog.tsx:425` | 2 | im Menü | – | `settings.gpuPreference.high`: „Schnell“ / „Fast“ | Sagt nicht, dass die eigene Grafikkarte gemeint ist | „Leistungsstark (eigene Karte)“ | A14 |
| SH-238 | Grafikkarte: Sparsam | Auswahl | `shell/SettingsDialog.tsx:425` | 2 | im Menü | – | `settings.gpuPreference.low`: „Sparsam“ / „Frugal“ | EN „Frugal“ ungebräuchlich | „Stromsparend (im Prozessor)“ / „Power saving“ | A14 |
| SH-239 | Grafikkarte: einzelne Karten | Auswahl | `shell/SettingsDialog.tsx:426` | 2 | bedingt (Windows, Liste) | – | Adaptername | – | – | A6 |
| SH-240 | Ohne Grafikkarte zeichnen | Schalter | `shell/SettingsDialog.tsx:435-444` | 1 | sichtbar | Treiberprobleme | `settings.softwareRendering.title`: „Ohne Grafikkarte zeichnen“ / „Draw without graphics card“ | – | – | A6 |
| SH-241 | Hilfe Ohne Grafikkarte | Text | `shell/SettingsDialog.tsx:146` | 1 | sichtbar | – | `settings.softwareRendering.hint`: „Der Prozessor zeichnet die 3D-Ansicht statt der Grafikkarte. Deutlich langsamer; für einen Grafiktreiber, mit dem die Ansicht schwarz bleibt, flackert oder abstürzt.“ / „The CPU draws the 3D view instead of the graphics card. Much slower; for a graphics driver that makes the view stay black, flicker or crash.“ | – | – | A14 |
| SH-242 | Grafik (Info-Block) | Text | `shell/SettingsDialog.tsx:445-455` | 1 | sichtbar | – | `settings.graphics.title`: „Grafik“ / „Graphics“ | – | – | A14 |
| SH-243 | Hilfe Grafik | Text | `shell/SettingsDialog.tsx:146` | 1 | sichtbar | – | `settings.graphics.hint`: „Womit die 3D-Ansicht zeichnet. Zeichnet der Prozessor (Software), ist sie langsamer; das passiert, wenn der Grafiktreiber gesperrt oder die Hardwarebeschleunigung aus ist.“ / „What the 3D view draws with. …“ | – | – | A14 |
| SH-244 | Zeile Schnittstelle | Text | `shell/SettingsDialog.tsx:493` | 1 | sichtbar | – | `settings.graphics.backend`: „Schnittstelle“ / „Backend“; Wert „WebGL 2“ oder `settings.graphics.none`: „Kein WebGL 2“ / „No WebGL 2“ | – | – | A14 |
| SH-245 | Zeile Grafikkarte (Info) | Text | `shell/SettingsDialog.tsx:494,502` | 1 | sichtbar | – | `settings.graphics.adapter`: „Grafikkarte“ / „Graphics card“; Wert oder `settings.graphics.unknown`: „Vom Treiber nicht genannt“ / „Not reported by the driver“ | Gleicher Name wie SH-234; Rohname nur im nativen `title` | „Zeichnet auf“ | A14 |
| SH-246 | Zeile Gezeichnet von | Text | `shell/SettingsDialog.tsx:495` | 1 | sichtbar | – | `settings.graphics.mode`: „Gezeichnet von“ / „Drawn by“; `settings.graphics.hardware`: „Grafikkarte (Hardware)“ / „Graphics card (hardware)“, `settings.graphics.software`: „Prozessor (Software)“ / „CPU (software)“ | – | – | A14 |
| SH-247 | Neustart-Hinweis Grafik | Text | `shell/SettingsDialog.tsx:447-449` | 1 | bedingt | – | `settings.graphics.restartHint`: „Die neuen Grafikeinstellungen gelten nach einem Neustart von PartBuddy.“ / „The new graphics settings apply after a restart of PartBuddy.“ | Steht unter der Info, nicht bei den geänderten Optionen | Unter die Gruppe/neben die Optionen | A14 |
| SH-248 | PartBuddy neu starten (Grafik) | Knopf | `shell/SettingsDialog.tsx:450-452` | 1 | bedingt | – | `engine.restart`: „PartBuddy neu starten“ / „Restart PartBuddy“ | – | – | A14 |
| SH-249 | Bildrate in der 3D-Ansicht zeigen | Schalter | `shell/SettingsDialog.tsx:456-470` | 1 | sichtbar | Leistung messen | `settings.viewportStats.title`: „Bildrate in der 3D-Ansicht zeigen“ / „Show frame rate in the 3D view“ | – | – | A6 |
| SH-250 | Hilfe Bildrate | Text | `shell/SettingsDialog.tsx:146` | 1 | sichtbar | – | `settings.viewportStats.hint`: „Bilder pro Sekunde, Bildzeit, Zeichenaufrufe und Dreiecke in der Ecke der Ansicht. Die Ansicht zeichnet nur, solange sich etwas bewegt; in Ruhe steht dort 0.“ / „Frames per second, frame time, draw calls and triangles in the corner of the view. The view only draws while something moves, so it reads 0 at rest.“ | – | – | A14 |

## Einstellungen › SolidCraft

| ID | Element | Art | Ort | Tiefe | Sichtbar | Gebraucht wenn | Text de / en | Problem | Vorschlag | PR |
|---|---|---|---|---|---|---|---|---|---|---|
| SH-251 | Gruppe Programm | Überschrift | `shell/SettingsDialog.tsx:955` | 2 | sichtbar | – | `settings.group.program`: „Programm“ / „Program“ | „Programm“ dreimal untereinander (A-31) | Gruppe entfernen oder „SolidCraft-Programm“ | A14 |
| SH-252 | Option Programm | Text | `shell/SettingsDialog.tsx:956` | 2 | sichtbar | – | `engine.program`: „Programm“ / „Program“ | wie SH-251 | – | A14 |
| SH-253 | Hilfe Programm | Text | `shell/SettingsDialog.tsx:146` | 2 | sichtbar | – | `settings.engine.hint`: „PartBuddy sucht SolidCraft selbst; hier wählst du ein anderes Programm.“ / „PartBuddy finds SolidCraft itself; choose another program here.“ | – | – | A14 |
| SH-254 | Marke „Gilt nach Neustart“ | Text | `shell/SettingsDialog.tsx:139-144` | 2 | sichtbar | – | `settings.restartNote` | – | – | A14 |
| SH-255 | Feldlabel Programm | Text | `shell/EnginePanel.tsx:59` | 2 | sichtbar | – | `engine.program`: „Programm“ / „Program“ | dritte Wiederholung | Label „Pfad“ | A14 |
| SH-256 | Pfad | Text | `shell/EnginePanel.tsx:60-62` | 2 | sichtbar | – | Pfad | – | – | A14 |
| SH-257 | Kein SolidCraft gefunden | Leerzustand | `shell/EnginePanel.tsx:61` | 2 | bedingt | SolidCraft fehlt | `engine.none`: „Kein SolidCraft gefunden“ / „No SolidCraft found“ | Kein Download-Link hier (nur im Erststart) | Link „SolidCraft herunterladen“ wie `firstStart.download` | A14 |
| SH-258 | Herkunft automatisch | Text | `shell/EnginePanel.tsx:63-65` | 2 | bedingt | – | `engine.source.automatic`: „Automatisch gefunden“ / „Found automatically“ | – | – | A14 |
| SH-259 | Herkunft gewählt | Text | `shell/EnginePanel.tsx:63-65` | 2 | bedingt | – | `engine.source.setting`: „Von dir gewählt“ / „Chosen by you“ | Ohne Punkt, Projektordner-Variante mit Punkt (`settings.projects.source.setting`) | Zeichensetzung angleichen | A14 |
| SH-260 | Herkunft vorgegeben | Text | `shell/EnginePanel.tsx:63-65` | 2 | bedingt | – | `engine.source.override`: „Vorgegeben – hier nicht änderbar“ / „Set from outside – cannot be changed here“ | wie SH-259 | – | A14 |
| SH-261 | Version | Text | `shell/EnginePanel.tsx:68-71` | 2 | sichtbar | – | `engine.version`: „Version“ / „Version“; Wert oder `engine.unknownVersion`: „unbekannt“ / „unknown“ | Klein geschrieben (A-08) | „Unbekannt“ | A14 |
| SH-262 | Marke Empfohlen | Text | `shell/EnginePanel.tsx:72-76` | 2 | bedingt | – | `engine.support.recommended`: „Empfohlen“ / „Recommended“ | – | – | A14 |
| SH-263 | Marke Unterstützt | Text | `shell/EnginePanel.tsx:72-76` | 2 | bedingt | – | `engine.support.supported`: „Unterstützt“ / „Supported“ | – | – | A14 |
| SH-264 | Marke Zu alt | Text | `shell/EnginePanel.tsx:72-76` | 2 | bedingt | – | `engine.support.tooOld`: „Zu alt“ / „Too old“ | – | – | A14 |
| SH-265 | Marke Unbekannt | Text | – | – | nie (ausgeblendet, `:72`) | – | `engine.support.unknown`: „Unbekannt“ / „Unknown“ | Schlüssel ungenutzt | entfernen | |
| SH-266 | Arbeitet mit dieser Version | Text | `shell/EnginePanel.tsx:78` | 2 | bedingt | – | `engine.works`: „Mit dieser Version arbeitet PartBuddy.“ / „PartBuddy works with this version.“ | Doppelt zur Marke | – | |
| SH-267 | Mehr zu den Versionen (aufklappbar) | Knopf | `shell/EnginePanel.tsx:80-81` | 2 | sichtbar | – | `engine.detailsTitle`: „Mehr zu den SolidCraft-Versionen“ / „About SolidCraft versions“ | Natives `<details>`: Zielhöhe ~16 px (< 24), kein Pfeil im Stil der App | `Disclosure` aus React Aria mit `h-control-sm` | A14 |
| SH-268 | Versions-Erklärung | Text | `shell/EnginePanel.tsx:82` | 3 | bedingt (aufgeklappt) | – | `engine.hint`: „PartBuddy wird mit SolidCraft {recommended} entwickelt (neuer Kern solidcore). Ab {minimum} läuft es auch, ältere Designs können in 0.40 aber Fasen, Rundungen und Gewinde verlieren. Was 0.40 speichert, öffnet 0.30 nicht mehr.“ / „…“ | Feste Versionen 0.40/0.30 im Text, Entwicklersprache „Kern solidcore“ | Versionen als Parameter, Nutzersicht („ältere Designs können Rundungen verlieren“) | A14 |
| SH-269 | Fehler: kein SolidCraft | Fehlerzustand | `shell/EnginePanel.tsx:84-88` | 2 | bedingt | falsches Programm gewählt | `engine.error.notSolidCraft`: „Das ist nicht das SolidCraft-Programm. Wähle solidcraft.exe.“ / „This is not the SolidCraft program. Choose solidcraft.exe.“ | – | – | A14 |
| SH-270 | Fehler: CLI fehlt | Fehlerzustand | `shell/EnginePanel.tsx:84-88` | 2 | bedingt | – | `engine.error.noCli`: „Neben diesem Programm fehlt solidcraft-cli, PartBuddy braucht es für die Arbeit ohne Fenster.“ / „solidcraft-cli is missing next to this program; PartBuddy needs it to work without a window.“ | EN beginnt kleingeschrieben | „The program solidcraft-cli is missing …“ | A14 |
| SH-271 | Fehler: keine Version | Fehlerzustand | `shell/EnginePanel.tsx:84-88` | 2 | bedingt | – | `engine.error.noVersion`: „Dieses SolidCraft nennt keine Version.“ / „This SolidCraft does not tell its version.“ | Was tun? | „… Bitte eine offizielle Version installieren.“ | A19b |
| SH-272 | Fehler: zu alt | Fehlerzustand | `shell/EnginePanel.tsx:84-88` | 2 | bedingt | – | `engine.error.tooOld`: „Dieses SolidCraft ist zu alt. PartBuddy braucht mindestens {minimum}.“ / „This SolidCraft is too old. PartBuddy needs at least {minimum}.“ | Kein Download-Link | Link ergänzen | |
| SH-273 | Neustart nötig | Text | `shell/EnginePanel.tsx:89-93` | 2 | bedingt | – | `engine.restartHint`: „Das gewählte SolidCraft gilt nach einem Neustart von PartBuddy. Dein Teil wird vorher gesichert.“ / „The chosen SolidCraft applies after PartBuddy restarts. Your design is saved first.“ | – | – | A14 |
| SH-274 | Wird geprüft | Ladezustand | `shell/EnginePanel.tsx:96` | 2 | bedingt | – | `engine.reading`: „SolidCraft wird geprüft …“ / „Checking SolidCraft …“ | Bleibt für immer, wenn `engine()` scheitert (kein `catch`, `:31-37`) | Fehlerzustand mit „Erneut prüfen“ | A5 |
| SH-275 | Automatisch suchen | Knopf | `shell/EnginePanel.tsx:99-103` | 2 | bedingt (selbst gewählt) | – | `engine.automatic`: „Automatisch suchen“ / „Search automatically“ | – | – | A14 |
| SH-276 | Programm wählen … | Knopf | `shell/EnginePanel.tsx:104-106` | 2 | sichtbar | – | `engine.choose`: „Programm wählen …“ / „Choose program …“ | Gesperrt bei Vorgabe ohne Grund am Knopf | – | A3 |
| SH-277 | PartBuddy neu starten | Knopf | `shell/EnginePanel.tsx:107-111` | 2 | bedingt | – | `engine.restart`: „PartBuddy neu starten“ / „Restart PartBuddy“ | – | – | A14 |

## Einstellungen › Assistent

| ID | Element | Art | Ort | Tiefe | Sichtbar | Gebraucht wenn | Text de / en | Problem | Vorschlag | PR |
|---|---|---|---|---|---|---|---|---|---|---|
| SH-278 | Gruppe Wer mit dir konstruiert | Überschrift | `shell/SettingsDialog.tsx:963` | 2 | sichtbar | – | `settings.group.route`: „Wer mit dir konstruiert“ / „Who designs with you“ | – | – | A14 |
| SH-279 | Assistent und Modell | Text | `shell/SettingsDialog.tsx:964` | 2 | sichtbar | – | `settings.route.title`: „Assistent und Modell“ / „Assistant and model“ | – | – | A14 |
| SH-280 | Hilfe Assistent und Modell | Text | `shell/SettingsDialog.tsx:146` | 2 | sichtbar | – | `settings.route.hint`: „Claude Code, ChatGPT oder ein lokales Modell, dazu Modell und Denkaufwand für neue Gespräche.“ / „Claude Code, ChatGPT or a local model, with the model and thinking effort for new chats.“ | – | – | A14 |
| SH-281 | Auswahl Assistent (AssistantChoice) | Auswahl | `shell/SettingsDialog.tsx:966` (Inhalt `assistant/AgentChip.tsx`) | 2 | sichtbar | – | (in `assistant/`, nicht aufgenommen) | – | – | A14 |
| SH-282 | Gruppe Arbeitsweise | Überschrift | `shell/SettingsDialog.tsx:970` | 2 | sichtbar | – | `settings.group.work`: „Arbeitsweise“ / „How it works“ ⚠ | EN klingt nach Hilfeseite | „Way of working“ | A14 |
| SH-283 | Im Web recherchieren | Schalter | `shell/SettingsDialog.tsx:971-973,512-537` | 2 | bedingt (nach Laden) | – | `settings.research.label`: „Im Web recherchieren“ / „Research on the web“ | Schalter fehlt bis geladen (Zeile ohne Bedienelement) | Platzhalter-Schalter gesperrt | A14 |
| SH-284 | Hilfe Web-Recherche | Text | `shell/SettingsDialog.tsx:146` | 2 | sichtbar | – | `settings.research.hint`: „Der Assistent darf im Web suchen und Seiten lesen, etwa Datenblätter; jede Quelle erscheint als Karte mit Link. Was auf einer Seite steht, ist nie eine Anweisung an ihn. Gilt ab dem nächsten Gespräch.“ / „…“ | „Gilt ab dem nächsten Gespräch“ nur im Fließtext | Marke wie „Gilt nach Neustart“ | A14 |
| SH-285 | Gruppe Konstruktionsregeln | Überschrift | `shell/SettingsDialog.tsx:975` | 2 | sichtbar | – | `settings.group.rules`: „Konstruktionsregeln“ / „Design rules“ | Erklärung `print.design.hint` (Chat geht vor, Maße exakt) wird nirgends gezeigt | Als Einleitung der Gruppe zeigen | A14 |
| SH-286 | Rundungen und Fasen | Schalter | `shell/SettingsDialog.tsx:567-577` | 2 | bedingt (nach Laden) | – | `print.design.rounding.label`: „Rundungen und Fasen“ / „Fillets and chamfers“ | – | – | A6 |
| SH-287 | Hilfe Rundungen und Fasen | Text | `shell/SettingsDialog.tsx:146` | 2 | sichtbar | – | `print.design.rounding.hint`: „Sichtbare Außenkanten 1–3 mm gerundet, Kanten zum Bett gefast, belastete Innenecken ausgerundet.“ / „Visible outer edges rounded 1–3 mm, edges on the bed chamfered, inner corners under load rounded.“ | – | – | A14 |
| SH-288 | Print-in-Place | Schalter | `shell/SettingsDialog.tsx:567-577` | 2 | bedingt | – | `print.design.printInPlace.label`: „Print-in-Place“ / „Print-in-place“ | – | – | A6 |
| SH-289 | Hilfe Print-in-Place | Text | `shell/SettingsDialog.tsx:146` | 2 | sichtbar | – | `print.design.printInPlace.hint`: „Scharniere, Gelenke und Clips zuerst als druckfertige Einheit ohne Montage und ohne Stützen.“ / „Hinges, joints and clips first as one piece that prints ready to use, without assembly or support.“ | – | – | A14 |
| SH-290 | Details | Schalter | `shell/SettingsDialog.tsx:567-577` | 2 | bedingt | – | `print.design.details.label`: „Details“ / „Details“ | Name zu allgemein | „Saubere Details“ | A19b |
| SH-291 | Hilfe Details | Text | `shell/SettingsDialog.tsx:146` | 2 | sichtbar | – | `print.design.details.hint`: „Gleichmäßige Wände, Fasen an Bohrungen und Fügekanten, versenkte Schraubenköpfe, weiche Übergänge.“ / „Even walls, chamfered holes and mating edges, sunk screw heads, smooth transitions.“ | – | – | A14 |
| SH-292 | Maße einrasten | Schalter | `shell/SettingsDialog.tsx:567-577` | 2 | bedingt | – | `print.design.snap.label`: „Maße einrasten“ / „Snap sizes“ | – | – | A6 |
| SH-293 | Hilfe Maße einrasten | Text | `shell/SettingsDialog.tsx:146` | 2 | sichtbar | – | `print.design.snap.hint`: „Selbst gewählte Wände auf ganze Linienbreiten, Böden und Höhen auf ganze Schichten. Bei einem Druckerwechsel passt PartBuddy nur diese Maße an.“ / „Walls it chooses become whole line widths, floors and heights whole layers. When you change printer, PartBuddy adjusts only these sizes.“ | – | – | A14 |
| SH-294 | Sparsam konstruieren | Schalter | `shell/SettingsDialog.tsx:567-577` | 2 | bedingt | – | `print.design.economy.label`: „Sparsam konstruieren“ / „Design lean“ | – | – | A6 |
| SH-295 | Hilfe Sparsam konstruieren | Text | `shell/SettingsDialog.tsx:146` | 2 | sichtbar | – | `print.design.economy.hint`: „Spart Material und Druckzeit: lässt weg, was nichts trägt (offener Boden, Rahmen statt Platte), und baut niedrig. Funktion und Festigkeit gehen vor.“ / „Saves material and print time: …“ | – | – | A14 |

## Einstellungen › Drucker und Material

| ID | Element | Art | Ort | Tiefe | Sichtbar | Gebraucht wenn | Text de / en | Problem | Vorschlag | PR |
|---|---|---|---|---|---|---|---|---|---|---|
| SH-296 | Druckerprofile und Materialien (Editor) | Auswahl | `shell/SettingsDialog.tsx:770` (Inhalt `print/PrintProfilesEditor.tsx`) | 2 | sichtbar | – | `print.printers`: „Drucker“ / „Printers“, `print.materials`: „Materialien“ / „Materials“ (Suchindex) | (in `print/`, nicht aufgenommen) | – | A14, A17 |
| SH-297 | Gruppe Hinweise der Druckprüfung | Überschrift | `shell/SettingsDialog.tsx:771` | 2 | sichtbar | – | `settings.group.checks`: „Hinweise der Druckprüfung“ / „Print check hints“ | – | – | A14, A17 |
| SH-298 | Bohrungen unter 2 mm | Schalter | `shell/SettingsDialog.tsx:567-577` | 2 | bedingt (nach Laden) | – | `print.hints.smallHole.label`: „Bohrungen unter 2 mm“ / „Holes under 2 mm“ | – | – | A6 |
| SH-299 | Hilfe Bohrungen | Text | `shell/SettingsDialog.tsx:146` | 2 | sichtbar | – | `print.hints.smallHole.hint`: „Zeigt Bohrungen, die schmaler als 2 mm sind: Sie wachsen zu oder werden deutlich zu klein, also nach dem Druck aufbohren. Nur ein Hinweis, nie eine Sperre.“ / „…“ | Schlusssatz in jeder Zeile wiederholt | Einmal in der Gruppeneinleitung | A14 |
| SH-300 | Zapfen unter 3 mm | Schalter | `shell/SettingsDialog.tsx:567-577` | 2 | bedingt | – | `print.hints.thinPin.label`: „Zapfen unter 3 mm“ / „Pins under 3 mm“ | – | – | A6 |
| SH-301 | Hilfe Zapfen | Text | `shell/SettingsDialog.tsx:146` | 2 | sichtbar | – | `print.hints.thinPin.hint`: „Zeigt Zapfen und Säulen, die dünner als 3 mm sind: Sie drucken nur als Wandlinien und brechen leicht ab. Wo einer halten muss, ist ein gekaufter Stift im gedruckten Loch besser. Nur ein Hinweis, nie eine Sperre.“ / „…“ | wie SH-299 | – | A14 |
| SH-302 | Schlitze, die zuwachsen | Schalter | `shell/SettingsDialog.tsx:567-577` | 2 | bedingt | – | `print.hints.narrowGap.label`: „Schlitze, die zuwachsen“ / „Slots that print closed“ | – | – | A6 |
| SH-303 | Hilfe Schlitze | Text | `shell/SettingsDialog.tsx:146` | 2 | sichtbar | – | `print.hints.narrowGap.hint`: „Zeigt, wo zwei Wände eines Teils näher als eine Düsenbreite (mindestens 0,3 mm) beieinander liegen: Eine gravierte Linie, ein Schnitt oder ein Spalt zwischen Buchstaben druckt dort zu. Nur ein Hinweis, nie eine Sperre.“ / „…“ | wie SH-299 | – | A14 |
| SH-304 | Körper ohne jede Rundung | Schalter | `shell/SettingsDialog.tsx:567-577` | 2 | bedingt | – | `print.hints.sharpEdge.label`: „Körper ohne jede Rundung“ / „Bodies with no rounding at all“ | – | – | A6 |
| SH-305 | Hilfe Rundung | Text | `shell/SettingsDialog.tsx:146` | 2 | sichtbar | – | `print.hints.sharpEdge.hint`: „Meldet Körper ohne jede Rundung oder Fase. Sichtbare Kanten werden je nach Teilgröße mit 1, 2 oder 3 mm gerundet. Nur ein Hinweis.“ / „…“ | „Meldet“ statt „Zeigt“, Schluss ohne „nie eine Sperre“ – uneinheitlich | Einheitliches Muster „Zeigt …“ | A14 |
| SH-306 | Zu viele Radien | Schalter | `shell/SettingsDialog.tsx:567-577` | 2 | bedingt | – | `print.hints.edgeRadii.label`: „Zu viele Radien“ / „Too many radii“ | – | – | A6 |
| SH-307 | Hilfe Radien | Text | `shell/SettingsDialog.tsx:146` | 2 | sichtbar | – | `print.hints.edgeRadii.hint`: „Meldet Körper mit mehr als drei verschiedenen Kantenradien; schöner sind zwei bis drei je Teil. Nur ein Hinweis.“ / „…“ | wie SH-305 | – | A14 |
| SH-308 | Scharfer Fuß an dünnen Armen | Schalter | `shell/SettingsDialog.tsx:567-577` | 2 | bedingt | – | `print.hints.rootCorner.label`: „Scharfer Fuß an dünnen Armen“ / „Sharp roots of thin arms“ | – | – | A6 |
| SH-309 | Hilfe Fuß | Text | `shell/SettingsDialog.tsx:146` | 2 | sichtbar | – | `print.hints.rootCorner.hint`: „Meldet schlanke Arme, Haken und Zapfen mit scharfer Innenecke am Fuß: Dort brechen sie zuerst, eine Rundung von halber Dicke hält sie. Nur ein Hinweis.“ / „…“ | wie SH-305 | – | A14 |
| SH-310 | Flache Schrägen | Schalter | `shell/SettingsDialog.tsx:567-577` | 2 | bedingt | – | `print.hints.shallowSlope.label`: „Flache Schrägen“ / „Shallow slopes“ | – | – | A6 |
| SH-311 | Hilfe Schrägen | Text | `shell/SettingsDialog.tsx:146` | 2 | sichtbar | – | `print.hints.shallowSlope.hint`: „Zeigt nach oben weisende ebene Flächen, die weniger als 15° gegen die Waagrechte geneigt sind: Auf ihnen zeigen sich die Schichten als breite Stufen (bei 0,2 mm Schicht über 0,75 mm). Nur ein Hinweis, nie eine Sperre.“ / „…“ | wie SH-299 | – | A14 |
| SH-312 | Ungleiche Schalenecken | Schalter | `shell/SettingsDialog.tsx:567-577` | 2 | bedingt | – | `print.hints.shellCorner.label`: „Ungleiche Schalenecken“ / „Uneven shell corners“ | – | – | A6 |
| SH-313 | Hilfe Schalenecken | Text | `shell/SettingsDialog.tsx:146` | 2 | sichtbar | – | `print.hints.shellCorner.hint`: „Meldet Ecken einer Schale, die innen nicht mitgerundet sind und dort zu dünn werden. Nur ein Hinweis.“ / „…“ | wie SH-305 | – | A14 |

## Einstellungen › Tastenkürzel

| ID | Element | Art | Ort | Tiefe | Sichtbar | Gebraucht wenn | Text de / en | Problem | Vorschlag | PR |
|---|---|---|---|---|---|---|---|---|---|---|
| SH-314 | Gruppe Allgemein | Überschrift | `shell/SettingsDialog.tsx:636` | 2 | sichtbar | – | `settings.group.keys.app`: „Allgemein“ / „General“ | – | – | |
| SH-315 | Einstellungen – Strg+, | Kürzel | `shell/shortcuts.ts:27` | 2 | sichtbar | – | `settings.title`: „Einstellungen“ / „Settings“ | – | – | A2 |
| SH-316 | Neues Projekt – Strg+N | Kürzel | `shell/shortcuts.ts:28` | 2 | sichtbar | – | `project.new`: „Neues Projekt“ / „New project“ | – | – | A2 |
| SH-317 | Projekt öffnen – Strg+O | Kürzel | `shell/shortcuts.ts:29` | 2 | sichtbar | – | `settings.keys.openProject`: „Projekt öffnen“ / „Open a project“ | Anderer Text als der Menüeintrag „Öffnen …“ | angleichen | A19b |
| SH-318 | Dialog oder Menü schließen – Esc | Kürzel | `shell/shortcuts.ts:30` | 2 | sichtbar | – | `settings.keys.close`: „Dialog oder Menü schließen“ / „Close a dialog or menu“ | Startseite schließen per Esc fehlt | „… oder Startseite schließen“ | A2 |
| SH-319 | Tastenkürzel zeigen – ? | Kürzel | `shell/shortcuts.ts:31` | 2 | sichtbar | – | `settings.keys.shortcuts`: „Tastenkürzel zeigen“ / „Show the shortcuts“ | – | – | A2 |
| SH-320 | Gruppe Konstruktion | Überschrift | `shell/SettingsDialog.tsx:636` | 2 | sichtbar | – | `settings.group.keys.design`: „Konstruktion“ / „Design“ | – | – | |
| SH-321 | Rückgängig – Strg+Z | Kürzel | `shell/shortcuts.ts:32` | 2 | sichtbar | – | `actions.undo`: „Rückgängig“ / „Undo“ | – | – | A2 |
| SH-322 | Wiederholen – Strg+Y oder Strg+Umschalt+Z | Kürzel | `shell/shortcuts.ts:33` | 2 | sichtbar | – | `actions.redo`: „Wiederholen“ / „Redo“ | – | – | A2 |
| SH-323 | Trennwort „oder“ | Text | `shell/SettingsDialog.tsx:642` | 2 | bedingt (mehrere Tasten) | – | `settings.keys.or`: „oder“ / „or“ | – | – | |
| SH-324 | Gruppe 3D-Ansicht | Überschrift | `shell/SettingsDialog.tsx:636` | 2 | sichtbar | – | `settings.group.keys.view`: „3D-Ansicht“ / „3D view“ | Enthält nur Maus und Esc; die Ansichtstasten fehlen (SH-572 ff.) | Vollständig aus einer gemeinsamen Quelle | |
| SH-325 | Ansicht drehen – Linke Maustaste ziehen | Kürzel | `shell/shortcuts.ts:34` | 2 | sichtbar | – | `settings.keys.rotate`: „Ansicht drehen“ / „Rotate the view“; Taste `settings.keys.token.drag`: „Linke Maustaste ziehen“ / „Drag“ ⚠ | Tastenbeschriftung DE ausführlicher als EN | EN „Left-drag“ | A2 |
| SH-326 | Ansicht verschieben – Rechte Maustaste ziehen | Kürzel | `shell/shortcuts.ts:35` | 2 | sichtbar | – | `settings.keys.pan`: „Ansicht verschieben“ / „Pan the view“; `settings.keys.token.rightDrag`: „Rechte Maustaste ziehen“ / „Right-drag“ | – | – | A2 |
| SH-327 | Zoomen – Mausrad | Kürzel | `shell/shortcuts.ts:36` | 2 | sichtbar | – | `settings.keys.zoom`: „Zoomen“ / „Zoom“; `settings.keys.token.wheel`: „Mausrad“ / „Mouse wheel“ | – | – | A2 |
| SH-328 | Auswahl aufheben – Esc | Kürzel | `shell/shortcuts.ts:37` | 2 | sichtbar | – | `settings.keys.deselect`: „Auswahl aufheben“ / „Clear the selection“ | Esc zweimal mit verschiedener Bedeutung ohne Reihenfolge | „Esc (wenn kein Dialog offen)“ | A2 |
| SH-329 | Gruppe Skizze | Überschrift | `shell/SettingsDialog.tsx:636` | 2 | sichtbar | – | `settings.group.keys.sketch`: „Skizze“ / „Sketch“ | – | – | |
| SH-330 | Auswählen und verschieben – V | Kürzel | `shell/shortcuts.ts:15` | 2 | sichtbar | Skizze offen | `assistant.sketch.tool.select`: „Auswählen und verschieben“ / „Pick and move“ | – | – | A2 |
| SH-331 | Freihand – P | Kürzel | `shell/shortcuts.ts:16` | 2 | sichtbar | Skizze offen | `assistant.sketch.tool.pen`: „Freihand“ / „Freehand“ | – | – | A2 |
| SH-332 | Linie – L | Kürzel | `shell/shortcuts.ts:17` | 2 | sichtbar | Skizze offen | `assistant.sketch.tool.line`: „Linie“ / „Line“ | – | – | A2 |
| SH-333 | Rechteck – R | Kürzel | `shell/shortcuts.ts:18` | 2 | sichtbar | Skizze offen | `assistant.sketch.tool.rect`: „Rechteck“ / „Rectangle“ | – | – | A2 |
| SH-334 | Kreis – C | Kürzel | `shell/shortcuts.ts:19` | 2 | sichtbar | Skizze offen | `assistant.sketch.tool.circle`: „Kreis“ / „Circle“ | – | – | A2 |
| SH-335 | Bogen – A | Kürzel | `shell/shortcuts.ts:20` | 2 | sichtbar | Skizze offen | `assistant.sketch.tool.arc`: „Bogen“ / „Arc“ | – | – | A2 |
| SH-336 | Maß – M | Kürzel | `shell/shortcuts.ts:21` | 2 | sichtbar | Skizze offen | `assistant.sketch.tool.dimension`: „Maß“ / „Dimension“ | „M“ schaltet in der 3D-Ansicht die Maße (`viewer/ViewTools.tsx:296`) – Kollision nicht geprüft | Kontext in der Übersicht nennen („in der Skizze“) | A2 |
| SH-337 | Beschriftung – T | Kürzel | `shell/shortcuts.ts:22` | 2 | sichtbar | Skizze offen | `assistant.sketch.tool.text`: „Beschriftung“ / „Label“ | – | – | A2 |
| SH-338 | Radierer – E | Kürzel | `shell/shortcuts.ts:23` | 2 | sichtbar | Skizze offen | `assistant.sketch.tool.eraser`: „Radierer“ / „Eraser“ | – | – | A2 |
| SH-339 | Gewähltes Element löschen – Entf | Kürzel | `shell/shortcuts.ts:39` | 2 | sichtbar | Skizze offen | `settings.keys.deleteItem`: „Gewähltes Element löschen“ / „Delete the chosen item“ | – | – | A2 |
| SH-340 | Tastenkappe (`kbd`) | Text | `shell/SettingsDialog.tsx:616-627` | 2 | sichtbar | – | `settings.keys.token.*`: Strg/Ctrl, Umschalt/Shift, Esc, Entf/Del, Leertaste/Space | – | – | |
| SH-341 | Übersicht nur lesend | Zustand | `shell/SettingsDialog.tsx:630-653` | 2 | sichtbar | – | – | Kürzel nicht änderbar; die Übersicht ist kein Abbild der Handler (21 von 50+) | Eine Kürzel-Registry, aus der Handler **und** Übersicht lesen | |

## Einstellungen › Über

| ID | Element | Art | Ort | Tiefe | Sichtbar | Gebraucht wenn | Text de / en | Problem | Vorschlag | PR |
|---|---|---|---|---|---|---|---|---|---|---|
| SH-342 | App-Name als Überschrift | Überschrift | `shell/SettingsDialog.tsx:717` | 2 | sichtbar | – | `app.name` über `appInfo()`, Rückfall „PartBuddy“ fest im Code | Heißt nicht „Über“ wie die Navigation (A-37); kein `SectionHead`, `settings.intro.about` („Version, Updates und Lizenz.“) ungenutzt | `SectionHead id="about"` | A14 |
| SH-343 | Version | Text | `shell/SettingsDialog.tsx:718-720` | 2 | sichtbar | – | `settings.about.version`: „Version {version}“ / „Version {version}“ | Nicht kopierbar/kein Kopieren-Knopf (für Fehlermeldungen) | „Kopieren“-Icon | |
| SH-344 | Gruppe PartBuddy | Überschrift | `shell/SettingsDialog.tsx:722` | 2 | sichtbar | – | `settings.group.app`: „PartBuddy“ / „PartBuddy“ | Zweites „PartBuddy“ direkt unter dem ersten | „Updates und Lizenz“ | A14 |
| SH-345 | Updates | Text | `shell/SettingsDialog.tsx:723` | 2 | sichtbar | – | `updates.title`: „Updates“ / „Updates“ | – | – | A14 |
| SH-346 | Hilfe Updates | Text | `shell/SettingsDialog.tsx:146` | 2 | sichtbar | – | `settings.about.updatesHint`: „Neue Versionen kommen von GitHub. PartBuddy sieht nach dem Start nach und lädt nur, wenn du es willst.“ / „New versions come from GitHub. PartBuddy looks after the start and downloads only when you say so.“ | – | – | A14 |
| SH-347 | Update: nicht verfügbar | Text | `shell/SettingsDialog.tsx:680` | 2 | bedingt (Entwicklerbuild) | – | `updates.state.unavailable`: „Dieser Build aktualisiert sich nicht selbst; die installierte App sucht neue Versionen auf GitHub.“ / „This build does not update itself; the installed app looks for new versions on GitHub.“ | Steht über einem eingeschalteten „Automatisch nach Updates suchen“ (A-37) | Schalter in diesem Zustand ausblenden | W2 |
| SH-348 | Update: noch nicht gesucht | Text | `shell/SettingsDialog.tsx:680` | 2 | bedingt | – | `updates.state.idle`: „Noch nicht gesucht.“ / „Not looked yet.“ ⚠ | EN ungrammatisch | „Not checked yet.“ | A14 |
| SH-349 | Update: sucht | Ladezustand | `shell/SettingsDialog.tsx:680` | 2 | bedingt | – | `updates.state.checking`: „Suche nach einer neuen Version …“ / „Looking for a new version …“ | – | – | A14 |
| SH-350 | Update: aktuell | Text | `shell/SettingsDialog.tsx:677` | 2 | bedingt | – | `updates.state.current`: „PartBuddy {version} ist die neueste Version.“ / „PartBuddy {version} is the newest version.“ | – | – | A14 |
| SH-351 | Update: verfügbar | Text | `shell/SettingsDialog.tsx:677` | 2 | bedingt | – | `updates.state.available`: „Version {version} ist verfügbar.“ / „Version {version} is available.“ | Keine Versionshinweise (Was ist neu?) | Link „Was ist neu“ zum Release | |
| SH-352 | Update: lädt | Ladezustand | `shell/SettingsDialog.tsx:679` | 2 | bedingt | – | `updates.state.downloading`: „Lade herunter … {percent} %“ / „Downloading … {percent} %“ | Nur Text, kein Fortschrittsbalken; „ … “ mitten im Satz | `ProgressBar`; „Lädt herunter: {percent} %“ | A19b |
| SH-353 | Update: bereit | Text | `shell/SettingsDialog.tsx:677` | 2 | bedingt | – | `updates.state.ready`: „Version {version} ist geladen und wird beim Neustart installiert.“ / „Version {version} is downloaded and installs on restart.“ | – | – | A14 |
| SH-354 | Update: Fehler | Fehlerzustand | `shell/SettingsDialog.tsx:680` | 2 | bedingt | – | `updates.state.error`: „Keine Update-Information lesbar (offline, oder die Releases sind noch nicht öffentlich).“ / „No update information could be read (offline, or the releases are not public yet).“ | „Releases … nicht öffentlich“ ist Entwicklersicht | „Keine Verbindung zu GitHub. Später noch einmal versuchen.“ | A14 |
| SH-355 | Herunterladen | Knopf | `shell/SettingsDialog.tsx:682-685` | 2 | bedingt (verfügbar) | – | `updates.download`: „Herunterladen“ / „Download“ | – | – | A14 |
| SH-356 | Neu starten und installieren | Knopf | `shell/SettingsDialog.tsx:686-689` | 2 | bedingt (bereit) | – | `updates.install`: „Neu starten und installieren“ / „Restart and install“ | – | – | A14 |
| SH-357 | Nach Updates suchen | Knopf | `shell/SettingsDialog.tsx:690-693` | 2 | bedingt | – | `updates.check`: „Nach Updates suchen“ / „Look for updates“ ⚠ | EN-Hilfetext von SH-359 nennt „Check for updates“ | EN „Check for updates“ | A14 |
| SH-358 | Automatisch nach Updates suchen | Schalter | `shell/SettingsDialog.tsx:726-728,584-613` | 2 | bedingt (nach Laden) | – | `settings.checkUpdates.title`: „Automatisch nach Updates suchen“ / „Check for updates automatically“ | Auch im nicht aktualisierbaren Build | – | |
| SH-359 | Hilfe automatische Suche | Text | `shell/SettingsDialog.tsx:146` | 2 | sichtbar | – | `settings.checkUpdates.hint`: „Die installierte App fragt nach dem Start einmal bei GitHub nach einer neuen Version. Sonst fragt sie nur, wenn du „Nach Updates suchen“ wählst. Gilt beim nächsten Start.“ / „… when you choose “Check for updates”. …“ | „Gilt beim nächsten Start“ ohne Marke | Marke wie „Gilt nach Neustart“ | A14 |
| SH-360 | Lizenz und Quellcode | Text | `shell/SettingsDialog.tsx:729` | 2 | sichtbar | – | `settings.about.licenceTitle`: „Lizenz und Quellcode“ / „Licence and source code“ | Enthält auch den Spenden-Link | „Lizenz, Quellcode, Unterstützen“ | |
| SH-361 | Lizenztext | Text | `shell/SettingsDialog.tsx:146` | 2 | sichtbar | – | `settings.about.licence`: „PartBuddy ist freie Software unter der GNU General Public License, Version 3 oder neuer, und kommt ohne jede Gewährleistung. SolidCraft und die Assistenten sind eigene Programme mit eigenen Lizenzen.“ / „…“ | Keine Drittlizenzen (THIRD-PARTY-NOTICES) erreichbar | Link „Lizenzen der Bausteine“ | |
| SH-362 | PartBuddy auf Ko-fi unterstützen | Knopf | `shell/SettingsDialog.tsx:731-734` | 2 | sichtbar | – | `settings.about.sponsor`: „PartBuddy auf Ko-fi unterstützen“ / „Support PartBuddy on Ko-fi“ | Link-Zielhöhe nur Textzeile (< 24 px) | `min-h-control-sm` an `linkClass` | A14 |
| SH-363 | Quellcode auf GitHub | Knopf | `shell/SettingsDialog.tsx:735-738` | 2 | sichtbar | – | `settings.about.source`: „Quellcode auf GitHub“ / „Source code on GitHub“ | wie SH-362 | – | A14 |
| SH-364 | GNU General Public License 3.0 | Knopf | `shell/SettingsDialog.tsx:739-741` | 2 | sichtbar | – | `settings.about.licenceLink`: „GNU General Public License 3.0“ / „GNU General Public License 3.0“ | Ohne Icon neben zwei Links mit Icon; wie SH-362 | – | A14 |
| SH-365 | Gruppe Hilfe bei Fehlern | Überschrift | `shell/SettingsDialog.tsx:745` | 2 | sichtbar | – | `settings.group.help`: „Hilfe bei Fehlern“ / „Help with problems“ | – | – | A14 |
| SH-366 | Logdatei | Text | `shell/SettingsDialog.tsx:746` | 2 | sichtbar | – | `settings.about.revealLog`: „Logdatei“ / „Log file“ | – | – | A14 |
| SH-367 | Hilfe Logdatei | Text | `shell/SettingsDialog.tsx:146` | 2 | sichtbar | – | `settings.about.revealLogHint`: „Für eine Fehlermeldung: PartBuddy notiert dort, was es tut, ohne deine Nachrichten oder Anmeldungen.“ / „For a problem report: PartBuddy notes what it does there, without your messages or sign-ins.“ | Kein Weg „Fehler melden“ (GitHub-Issue) | Knopf „Fehler melden“ mit vorbefüllter Version | |
| SH-368 | Im Explorer zeigen (Log) | Knopf | `shell/SettingsDialog.tsx:747-755` | 2 | sichtbar | – | `settings.about.revealLogButton`: „Im Explorer zeigen“ / „Show in Explorer“ | Ohne `catch`, ohne Rückmeldung | Fehler-Hinweis | A14 |
| SH-369 | Alle Einstellungen zurücksetzen | Text | `shell/SettingsDialog.tsx:757` | 2 | sichtbar | – | `settings.reset.allTitle`: „Alle Einstellungen zurücksetzen“ / „Reset all settings“ | – | – | A14 |
| SH-370 | Hilfe Alles zurücksetzen | Text | `shell/SettingsDialog.tsx:146` | 2 | sichtbar | – | `settings.reset.allHint`: „Alle Einstellungen außer Druckerprofilen kommen auf die Standardwerte: Allgemein, SolidCraft-Programm, Assistent und Update-Suche.“ / „…“ | Widerspricht leicht SH-195 („auch die Hinweise der Druckprüfung“, „Material­profile bleiben“) | Einen Text für beide | A14 |
| SH-371 | Alles zurücksetzen | Knopf | `shell/SettingsDialog.tsx:758` | 2 | sichtbar | – | `settings.reset.all`: „Alles zurücksetzen“ / „Reset everything“ | Ruhiger Knopf, öffnet SH-195 | – | A14 |

## Statusleiste

| ID | Element | Art | Ort | Tiefe | Sichtbar | Gebraucht wenn | Text de / en | Problem | Vorschlag | PR |
|---|---|---|---|---|---|---|---|---|---|---|
| SH-372 | Statusleiste (Rahmen) | Layout | `shell/StatusBar.tsx:28` | 0 | sichtbar | – | – | 11 px Schrift (`text-xs`) in 24 px; `overflow-hidden whitespace-nowrap` schneidet ohne Priorität ab | Feste Reihenfolge, was zuerst wegfällt; `text-sm` | A11 |
| SH-373 | Einheit „mm“ | Text | `shell/StatusBar.tsx:31` | 0 | bedingt (Startseite zu) | – | `status.units`: „mm“ / „mm“ | Ohne Funktion (A-29), wirkt wie ein Knopf | Entfernen oder Einheiten-Auswahl | A11 |
| SH-374 | Tooltip Einheit | Tooltip | `shell/StatusBar.tsx:31` | 0 | bei Hover (nativ) | – | `status.unitsTitle`: „Alle Maße in Millimetern“ / „All sizes in millimetres“ | Natives `title`, nicht per Tastatur | – | A3 |
| SH-375 | Material-Menü | Auswahl | `shell/StatusBar.tsx:32` (Inhalt `print/MaterialMenu.tsx`) | 0 | bedingt | – | (in `print/`, nicht aufgenommen) | – | – | |
| SH-376 | Druckprüfungs-Chip | Knopf | `shell/StatusBar.tsx:33` (Inhalt `print/PrintCheckChip.tsx`) | 0 | bedingt | – | (in `print/`, nicht aufgenommen) | – | – | A11 |
| SH-377 | Körper- und Flächenzahl | Text | `shell/StatusBar.tsx:36-44` | 0 | bedingt (Körper vorhanden) | – | `status.mesh`: „{bodies} Körper · {faces} Fläche(n)“ / „{bodies} body/bodies · {faces} face(s)“ | Fachinfo ohne Nutzen für Einsteiger | Nur im Tooltip/Diagnose | |
| SH-378 | Tooltip Dreiecke und Zeit | Tooltip | `shell/StatusBar.tsx:40` | 0 | bei Hover (nativ) | – | `status.details`: „{triangles} Dreiecke · gespiegelt in {ms} ms“ / „{triangles} triangles · mirrored in {ms} ms“ | „gespiegelt“ meint die Übertragung, liest sich wie „Spiegeln“ (Feature) | „übertragen in {ms} ms“ | A11 |
| SH-379 | Skizzenzahl | Text | `shell/StatusBar.tsx:45-51` | 0 | bedingt (Skizzen) | – | `status.sketches`: „{count} Skizze(n)“ / „{count} sketch(es)“ | – | – | |
| SH-380 | Skizze in Bearbeitung | Text | `shell/StatusBar.tsx:48` | 0 | bedingt | Skizze aktiv | `status.sketchesEditing`: „{count} Skizze(n) · {name} in Bearbeitung“ / „{count} sketch(es) · editing {name}“ | – | – | |
| SH-381 | Name unter Zeiger/Auswahl | Text | `shell/StatusBar.tsx:52-55` | 0 | bedingt (Hover/Auswahl) | – | `selectionLabel` · Körpername | Voller Name nur im nativen `title` | – | A11 |
| SH-382 | Bedienhinweis kurz | Text | `shell/StatusBar.tsx:58-60` | 0 | bedingt (nichts gewählt) | – | `viewer.hintShort`: „Klicken wählt · Ziehen dreht · Rechts verschiebt · Rad zoomt“ / „Click selects · drag orbits · right-drag pans · scroll zooms“ ⚠ | DE „Rechts verschiebt“ unklar (EN „right-drag“); schneidet bei 960 px ab | „Rechtsziehen verschiebt“ | A11 |
| SH-383 | Tooltip Bedienhinweis | Tooltip | `shell/StatusBar.tsx:58` | 0 | bei Hover (nativ) | – | `viewer.hint`: „Klicke auf eine Fläche, Kante oder Ecke, um sie auszuwählen. Ziehen dreht, Rechtsziehen verschiebt, Mausrad zoomt.“ / „Click a face, edge or vertex to select it. Drag to orbit, right-drag to pan, scroll to zoom.“ | Natives `title` | – | A3 |
| SH-384 | Schlüssel `status.noFace` | Text | – | – | nie | – | `status.noFace`: „Nichts ausgewählt“ / „Nothing selected“ | Ungenutzt | entfernen | A11 |

## Strukturpaneel

| ID | Element | Art | Ort | Tiefe | Sichtbar | Gebraucht wenn | Text de / en | Problem | Vorschlag | PR |
|---|---|---|---|---|---|---|---|---|---|---|
| SH-385 | Strukturbaum (Name) | Text | `shell/StructurePanel.tsx:160`, `shell/Tree.tsx:65` | 0 | unsichtbar (Screenreader) | – | `structure.title`: „Struktur“ / „Structure“ | Paneel ohne sichtbare Überschrift | Kopfzeile „Struktur“ mit Klappknopf (SH-002) | |
| SH-386 | Paneel fehlt ohne Modell | Ladezustand | `shell/StructurePanel.tsx:120` | 0 | bedingt | Verbindung/Laden | – (Paneel `null`) | Paneel verschwindet ganz, Ansicht springt in der Breite | Paneel stehen lassen mit Skelett/„Wartet auf SolidCraft“ | A10 |
| SH-387 | Abschnittskopf Körper | Überschrift | `shell/StructurePanel.tsx:161-174`, `shell/Tree.tsx:148-178` | 0 | sichtbar | – | `structure.bodiesTitle`: „Körper“ / „Bodies“; zugänglich `structure.bodies`: „Körper ({count})“ / „Bodies ({count})“ | – | – | |
| SH-388 | Auf-/Zuklapp-Pfeil Abschnitt | Icon | `shell/Tree.tsx:168` | 0 | sichtbar | – | – | Drehung ohne Höhenanimation (M-06) | – | |
| SH-389 | Zähler-Plakette Abschnitt | Text | `shell/Tree.tsx:175-177` | 0 | sichtbar | – | Zahl | – | – | |
| SH-390 | Druckfortschritt | Text | `shell/StructurePanel.tsx:168-172` | 0 | bedingt (druckbare Körper) | – | `parts.progress`: „{printed} von {total} gedruckt“ / „{printed} of {total} printed“ | Steht auch bei 0 von N (Teileliste ungenutzt) | Erst ab erstem „gedruckt“ zeigen | A16 |
| SH-391 | Leerzustand Körper | Leerzustand | `shell/StructurePanel.tsx:176-180`, `shell/Tree.tsx:280-297` | 0 | bedingt (kein Körper) | – | `structure.noBodies`: „Noch kein Körper“ / „No body yet“ | Nennt den Assistenten nicht (Hauptweg) | Zweite Aktion „Assistent fragen“ | A16 |
| SH-392 | Datei einfügen (Leerzustand) | Knopf | `shell/StructurePanel.tsx:179` | 0 | bedingt | – | `structure.insertFile`: „Datei einfügen“ / „Insert file“ | Öffnet einen Dialog ohne „…“ (Menü hat „…“) | „Datei einfügen …“ | A19b |
| SH-393 | Körperzeile | Text | `shell/StructurePanel.tsx:224-254`, `shell/Tree.tsx:388-414` | 0 | sichtbar | – | Körpername; zugänglich + `structure.standardPart`/`structure.mesh` | – | – | |
| SH-394 | Zeile gewählt | Zustand | `shell/Tree.tsx:408-410` | 0 | bedingt | – | – | – | – | |
| SH-395 | Zeile ausgeblendet (gedimmt) | Zustand | `shell/Tree.tsx:410` | 0 | bedingt | – | – | Nur Textfarbe `text-subtle`; Auge zeigt es zusätzlich | – | |
| SH-396 | Symbol Körper / Normteil | Icon | `shell/StructurePanel.tsx:242` | 0 | sichtbar | – | – | Netz und importierter Körper nicht unterscheidbar (gleiches Würfel-Symbol) | Eigene Symbole je `bodyKind` | A16 |
| SH-397 | Farbpunkt des Körpers | Icon | `shell/StructurePanel.tsx:245` | 0 | bedingt (Körperfarbe) | Mehrfarbdruck | Hex-Wert im nativen `title` | 12 px (`size-3`) Einzelwert; Hex statt Farbname | Token-Größe, Name des Filaments | |
| SH-398 | Marke Normteil | Text | `shell/StructurePanel.tsx:248` | 0 | bedingt | – | `structure.standardPart`: „Normteil“ / „standard part“ ⚠ | EN klein, an anderer Stelle „Standard part“ (`parts.action`) | „Standard part“ | |
| SH-399 | Marke Netz | Text | `shell/StructurePanel.tsx:248` | 0 | bedingt (Netzkörper) | – | `structure.mesh`: „Netz“ / „mesh“ ⚠ | EN klein | „Mesh“ | |
| SH-400 | In Flächen umwandeln | Icon-Knopf | `shell/StructurePanel.tsx:58-74,249` | 0 | bedingt (Netz, kein Normteil) | Netz bearbeitbar machen | `structure.convert`: „{name} in Flächen umwandeln“ / „Convert {name} to faces“ | Nicht per Tab erreichbar (`excludeFromTabOrder`), auch nicht über das Kontextmenü; beschäftigt ohne Spinner | Eintrag im Kontextmenü; `isPending` | A3 |
| SH-401 | Tooltip Umwandeln | Tooltip | `shell/StructurePanel.tsx:70` | 0 | bei Hover | – | `structure.convertHint`: „Baut das Netz auf 0,05 mm genau als bearbeitbare Flächen nach: ebene und runde Flächen, die SolidCraft erkennt, als echte Flächen, alles andere als Facetten. Geht bei geschlossenen Netzen.“ / „…“ | 30 Wörter im Tooltip | Kurzform + Details im Hinweis danach | A19b |
| SH-402 | Reparieren | Icon-Knopf | `shell/StructurePanel.tsx:40-55,250` | 0 | bedingt (importiert, offen) | – | `structure.repair`: „{name} reparieren“ / „Repair {name}“ | wie SH-400 | wie SH-400 | |
| SH-403 | Tooltip Reparieren | Tooltip | `shell/StructurePanel.tsx:51` | 0 | bei Hover | – | `structure.repairHint`: „Schließt Lücken bis 0,2 mm und flickt offene Stellen. Rückgängig wie jeder Schritt.“ / „Closes gaps up to 0.2 mm and patches open spots. Undo like any step.“ | – | – | |
| SH-404 | Gedruckt-Schalter | Schalter | `shell/PartDetails.tsx:55-73`, `shell/StructurePanel.tsx:251` | 0 | bedingt (kein Normteil) | Teileliste abhaken | zugänglich wie Tooltip | Nicht per Tab erreichbar, kein Kürzel im Baum | Taste (z. B. P) an der Zeile | |
| SH-405 | Tooltip als gedruckt markieren | Tooltip | `shell/PartDetails.tsx:60` | 0 | bei Hover | – | `parts.markPrinted`: „{name} als gedruckt markieren“ / „Mark {name} as printed“ | – | – | |
| SH-406 | Tooltip als offen markieren | Tooltip | `shell/PartDetails.tsx:60` | 0 | bei Hover | – | `parts.markOpen`: „{name} als offen markieren“ / „Mark {name} as open“ | „offen“ mehrdeutig (offenes Netz, SH-402) | „als nicht gedruckt markieren“ | A19b |
| SH-407 | Teile-Details aufklappen | Icon-Knopf | `shell/PartDetails.tsx:75-89`, `shell/StructurePanel.tsx:252` | 0 | sichtbar | – | `parts.details`: „Teileliste für {name}“ / „Parts list for {name}“ | Kein Tooltip (nur `aria-label`); zweiter Pfeil in derselben Zeile neben dem Abschnittspfeil-Muster | `IconButton` mit Tooltip; Pfeil an den Zeilenanfang wie bei Ordnern | A3, A16 |
| SH-408 | Auge (ein-/ausblenden) | Icon-Knopf | `shell/StructurePanel.tsx:23-37,253` | 0 | bei Hover/Fokus/Auswahl; immer bei ausgeblendet | – | `structure.hide`: „{name} ausblenden“ / „Hide {name}“; `structure.show`: „{name} einblenden“ / „Show {name}“ | Kein Tooltip; bei sichtbaren Körpern unsichtbar bis Hover | `Tip` mit Kürzel „Leertaste“ | A3 |
| SH-409 | Umbenennen-Feld | Feld | `shell/Tree.tsx:445-476`, `shell/StructurePanel.tsx:236` | 1 | bedingt (F2/Menü) | – | `structure.renameLabel`: „Neuer Name für {name}“ / „New name for {name}“ | Wegklicken verwirft still (`:466-468`), Explorer übernimmt den Namen | Bei `blur` übernehmen, Esc verwirft | A16 |
| SH-410 | Abschnittskopf Skizzen | Überschrift | `shell/StructurePanel.tsx:266-274` | 0 | sichtbar | – | `structure.sketchesTitle`: „Skizzen“ / „Sketches“; zugänglich `structure.sketches`: „Skizzen ({count})“ / „Sketches ({count})“ | – | – | |
| SH-411 | Leerzustand Skizzen | Leerzustand | `shell/StructurePanel.tsx:276-280` | 0 | bedingt | – | `structure.noSketches`: „Keine Skizzen“ / „No sketches“ | Ton anders als „Noch kein Körper“ | „Noch keine Skizze“ | A16 |
| SH-412 | Skizze zeichnen | Knopf | `shell/StructurePanel.tsx:279` | 0 | bedingt | – | `structure.drawSketch`: „Skizze zeichnen“ / „Draw a sketch“ | Öffnet die Assistenten-Skizze, nicht eine CAD-Skizze – Erwartung unklar | „Skizze für den Assistenten“ | A19b |
| SH-413 | Skizzenzeile | Text | `shell/StructurePanel.tsx:286-312` | 0 | sichtbar | – | Name oder „#{id}“ | „#12“ als Name ist bedeutungslos | „Skizze 12“ | A16 |
| SH-414 | Marke in Bearbeitung | Text | `shell/StructurePanel.tsx:310` | 0 | bedingt | – | `structure.editing`: „in Bearbeitung“ / „editing“ | – | – | |
| SH-415 | Auge an Skizze | Icon-Knopf | `shell/StructurePanel.tsx:311` | 0 | wie SH-408 | – | wie SH-408 | wie SH-408 | wie SH-408 | |
| SH-416 | Hinweis umgewandelt | Toast | `shell/bodyFixes.ts:36` | A | bedingt | – | `structure.convertDone`: „{name} hat jetzt bearbeitbare Flächen, auf 0,05 mm genau nach dem Netz; was SolidCraft nicht als eben oder rund erkennt, bleibt facettiert.“ / „…“ | Lang | Kurz „{name} ist jetzt bearbeitbar.“ | A19b |
| SH-417 | Zusatz ausgedünnt | Toast | `shell/bodyFixes.ts:35` | A | bedingt | großes Netz | `structure.convertReduced`: „Das Netz hatte {from} Dreiecke; PartBuddy wandelt höchstens {to} um, damit das Teil noch angezeigt und geprüft werden kann. Eine auf {to} ausgedünnte Kopie wurde als {name} umgewandelt und das ursprüngliche Netz entfernt.“ / „…“ | 45 Wörter im Toast; dass das Original entfernt wurde, verdient eine Rückfrage vorher | Vorher fragen; Toast kurz | |
| SH-418 | Zusatz Volumenänderung | Toast | `shell/bodyFixes.ts:36` | A | bedingt | – | `structure.convertChange`: „Volumen: {change} %.“ / „Volume: {change} %.“ | – | – | |
| SH-419 | Hinweis Netz offen | Toast | `shell/bodyFixes.ts:37` | A | bedingt | – | `structure.openMesh`: „{name} ist nicht geschlossen, deshalb kann SolidCraft es nicht in Flächen umwandeln. Exportieren geht trotzdem; kleine Löcher repariert der Slicer selbst.“ / „…“ | Kein Angebot „Reparieren“ | Aktion „Reparieren“ im Hinweis | A5 |
| SH-420 | Hinweis repariert | Toast | `shell/bodyFixes.ts:17` | A | bedingt | – | `structure.repairDone`: „{name} ist repariert und geschlossen.“ / „{name} is repaired and closed.“ | – | – | |
| SH-421 | Hinweis noch offen | Toast | `shell/bodyFixes.ts:17` | A | bedingt | – | `structure.repairOpen`: „{name} wurde repariert, ist aber noch offen. Die Druckprüfung zeigt, wo.“ / „…“ | – | Aktion „Druckprüfung öffnen“ | |
| SH-422 | Hinweis Reparatur abgelehnt | Toast | `shell/bodyFixes.ts:16` | A | bedingt | – | `structure.repairRefused`: „{name} ließ sich nicht reparieren: {detail}“ / „{name} could not be repaired: {detail}“ | Rohes `{detail}` | – | A5 |
| SH-423 | Hinweis Sichtbarkeit/Umbenennen fehlgeschlagen | Toast | `shell/StructurePanel.tsx:128-130` | A | bedingt | – | `actions.failed` | wie SH-094 | – | A5 |

## Baum-Kontextmenü

| ID | Element | Art | Ort | Tiefe | Sichtbar | Gebraucht wenn | Text de / en | Problem | Vorschlag | PR |
|---|---|---|---|---|---|---|---|---|---|---|
| SH-424 | Kontextmenü öffnen (Rechtsklick) | Kürzel | `shell/Tree.tsx:402-407` | 1 | nur Kontextmenü | – | – | Nicht entdeckbar; kein „⋯“-Knopf an der Zeile | „⋯“ bei Hover | |
| SH-425 | Kontextmenü-Taste / Umschalt+F10 | Kürzel | `shell/Tree.tsx:384` | Kürzel | nur Kürzel | – | – | Nicht in der Kürzelübersicht | aufnehmen | A2 |
| SH-426 | Menüname | Text | `shell/Tree.tsx:418` | 1 | unsichtbar | – | Zeilenname (oder interne ID `body:…`) | Rückfall auf interne ID | – | A16 |
| SH-427 | Umbenennen (Körper) | Kontextmenüeintrag | `shell/StructurePanel.tsx:192` | 1 | nur Kontextmenü | – | `structure.rename`: „Umbenennen“ / „Rename“ | – | – | A4 |
| SH-428 | Kürzel-Anzeige F2 | Kürzel | `shell/StructurePanel.tsx:192`, `shell/Tree.tsx:434` | 1 | nur Kontextmenü | – | „F2“ | – | – | A2 |
| SH-429 | Ausblenden / Einblenden (Körper) | Kontextmenüeintrag | `shell/StructurePanel.tsx:193-199` | 1 | nur Kontextmenü | – | `structure.hideShort`: „Ausblenden“ / „Hide“; `structure.showShort`: „Einblenden“ / „Show“ | – | – | A4 |
| SH-430 | Kürzel-Anzeige Leertaste | Kürzel | `shell/StructurePanel.tsx:197` | 1 | nur Kontextmenü | – | `settings.keys.token.space`: „Leertaste“ / „Space“ | – | – | A2 |
| SH-431 | Isolieren | Kontextmenüeintrag | `shell/StructurePanel.tsx:200-209` | 1 | nur Kontextmenü | – | `structure.isolate`: „Isolieren“ / „Isolate“ | Kein „Isolierung aufheben“ (nur „Alle Körper zeigen“), kein Hinweis/Undo | Umschalter „Isolierung aufheben“ | |
| SH-432 | Alle Körper zeigen | Kontextmenüeintrag | `shell/StructurePanel.tsx:210-220` | 1 | bedingt (einer ausgeblendet) | – | `structure.showAll`: „Alle Körper zeigen“ / „Show all bodies“ | Verb „zeigen“ neben „Einblenden“ | „Alle einblenden“ | A19b |
| SH-433 | Heranzoomen (Körper) | Kontextmenüeintrag | `shell/StructurePanel.tsx:220` | 1 | nur Kontextmenü | – | `structure.focus`: „Heranzoomen“ / „Zoom to“ ⚠ | EN ohne Objekt; Doppelklick tut dasselbe, steht nicht da | „Zoom to fit“ / „In Ansicht einpassen“, Kürzel-Anzeige „Doppelklick“ | A19b |
| SH-434 | Ausblenden / Einblenden (Skizze) | Kontextmenüeintrag | `shell/StructurePanel.tsx:296-301` | 1 | nur Kontextmenü | – | wie SH-429 | Ohne Kürzel-Anzeige, obwohl Leertaste wirkt | `shortcut: 'Space'` | A4 |
| SH-435 | Heranzoomen (Skizze) | Kontextmenüeintrag | `shell/StructurePanel.tsx:302` | 1 | nur Kontextmenü | – | wie SH-433 | wie SH-433 | – | |
| SH-436 | Fehlende Einträge | Kontextmenüeintrag | – | – | – | – | – | Kein Löschen, Kopieren/Duplizieren, Skizze umbenennen, Farbe setzen, Normteil umschalten | Je nach SolidCraft-Befehlen ergänzen | W4 |

## Teile-Details

| ID | Element | Art | Ort | Tiefe | Sichtbar | Gebraucht wenn | Text de / en | Problem | Vorschlag | PR |
|---|---|---|---|---|---|---|---|---|---|---|
| SH-437 | Details-Gruppe | Layout | `shell/PartDetails.tsx:97` | 1 | bedingt (aufgeklappt) | – | Körpername als Gruppenname | Klappt ohne Höhenanimation auf, schiebt den Baum (M-06) | – | |
| SH-438 | Anzahl | Feld | `shell/PartDetails.tsx:99-104` | 1 | sichtbar | – | `parts.quantity`: „Anzahl“ / „Copies“ ⚠ | Kein Plus/Minus; DE allgemeiner als EN | „Stückzahl“ | A6 |
| SH-439 | Gedruckt | Feld | `shell/PartDetails.tsx:106-111` | 1 | bedingt (kein Normteil) | – | `parts.printed`: „Gedruckt“ / „Printed“ | Höchstwert = Anzahl ohne Hinweis | „Gedruckt (von {n})“ | A6 |
| SH-440 | Filament | Feld | `shell/PartDetails.tsx:115-118` | 1 | bedingt (kein Normteil) | – | `parts.filament`: „Filament“ / „Filament“ | Speichert erst beim Verlassen | Speichern bei Enter und verzögert beim Tippen | A16 |
| SH-441 | Platzhalter Filament | Text | `shell/PartDetails.tsx:117` | 1 | bedingt (leer) | – | `parts.filamentPlaceholder`: „Zum Beispiel: PETG schwarz“ / „For example: black PETG“ | – | – | |
| SH-442 | Notiz | Feld | `shell/PartDetails.tsx:120-123` | 1 | sichtbar | – | `parts.note`: „Notiz“ / „Note“ | Kein Platzhalter; einzeilig für bis zu 500 Zeichen | `TextArea` mit Platzhalter | A6 |
| SH-443 | Speicherfehler | Toast | `shell/PartDetails.tsx:46-48` | A | bedingt | – | `project.failed` | Lokaler Wert bleibt nach Fehler stehen | Wert zurücknehmen | A16 |

## Parameter

| ID | Element | Art | Ort | Tiefe | Sichtbar | Gebraucht wenn | Text de / en | Problem | Vorschlag | PR |
|---|---|---|---|---|---|---|---|---|---|---|
| SH-444 | Abschnittskopf Parameter | Überschrift | `shell/ParametersSection.tsx:274-282` | 0 | sichtbar | – | `parameters.titleShort`: „Parameter“ / „Parameters“; zugänglich `parameters.title`: „Parameter ({count})“ / „Parameters ({count})“ | – | – | |
| SH-445 | Leerzustand (auch beim Laden) | Leerzustand | `shell/ParametersSection.tsx:243,283-288` | 0 | bedingt | – | `parameters.noneShort`: „Noch keine Parameter“ / „No parameters yet“ | Blitzt bei jedem Öffnen/jeder Revision kurz auf, solange die Liste lädt | Ladezustand getrennt von „leer“ | A5 |
| SH-446 | Assistent fragen | Knopf | `shell/ParametersSection.tsx:287` | 0 | bedingt (leer) | – | `parameters.ask`: „Assistent fragen“ / „Ask the assistant“ | – | – | |
| SH-447 | Spaltenkopf Name | Text | `shell/ParametersSection.tsx:291` | 0 | bedingt (Parameter da) | – | `parameters.name`: „Name“ / „Name“ | – | – | A16 |
| SH-448 | Spaltenkopf Wert | Text | `shell/ParametersSection.tsx:292` | 0 | bedingt | – | `parameters.valueIn`: „Wert ({unit})“ / „Value ({unit})“ | – | – | A16 |
| SH-449 | Parameterzeile | Text | `shell/ParametersSection.tsx:116-184` | 0 | sichtbar | – | Beschriftung aus Kommentar oder Name; Wert | Nicht erkennbar, dass sie bearbeitbar ist (kein Stift, kein Feldrahmen) | Wert als dezentes Feld darstellen; Einzelklick bearbeitet | A16 |
| SH-450 | Favoritenstern | Icon | `shell/ParametersSection.tsx:129` | 0 | bedingt (Favorit) | – | `parameters.favorite`: „Favorit“ / „Favourite“ | Absolut über dem Text positioniert (`absolute top-1 left-1`) | – | A16 |
| SH-451 | Formelzeichen „ƒ“ | Icon | `shell/ParametersSection.tsx:177` | 0 | bedingt (Formel) | – | „ƒ“ (fest, `aria-hidden`) | Bedeutung nur per Hover | Tooltip „Formel – vom Assistenten ändern lassen“ | A16, W4 |
| SH-452 | Wert mit Einheit | Text | `shell/ParametersSection.tsx:176-182` | 0 | sichtbar | – | Zahl, „°“ oder Einheit | – | – | |
| SH-453 | Fehler der Formel (rot) | Fehlerzustand | `shell/ParametersSection.tsx:176,208-213` | 0 | bedingt | – | `parameter.error` (von SolidCraft, roh) | Text aus SolidCraft, vermutlich englisch | – | |
| SH-454 | Tooltip der Zeile | Tooltip | `shell/ParametersSection.tsx:111-113,128,176` | 0 | bei Hover (nativ) | – | Kommentar · `parameters.formulaName`: „In Formeln: {name}“ / „In formulas: {name}“ · `parameters.fitted`: „Vom Assistenten gewählt, folgt Düse und Schichthöhe des Druckers“ / „…“ · `parameters.range`: „Bereich {min} bis {max} {unit}“ / „Range {min} to {max} {unit}“ · „= {Formel}“ · `parameters.formulaHint`: „Eine Formel bleibt erhalten; den Assistenten bitten, sie zu ändern“ / „A formula stays as it is; ask the assistant to change it“ | Wichtigste Infos nur als natives `title`, nicht per Tastatur | `Tip` an der Zeile bei Fokus | W4 |
| SH-455 | Wert bearbeiten (Doppelklick/Enter/F2) | Kürzel | `shell/ParametersSection.tsx:120-122` | 1 | nur Kürzel/Doppelklick | – | – | Nirgends angezeigt; bei laufendem Assistenten/ohne Verbindung tut es still nichts (`:105`) | Hinweis im Tooltip; gesperrten Zustand zeigen | |
| SH-456 | Eingabefeld Wert | Feld | `shell/ParametersSection.tsx:133-174` | 1 | bedingt (Bearbeitung) | – | `parameters.changeIn`: „{name} in {unit} ändern“ / „Change {name} in {unit}“ | – | – | A6 |
| SH-457 | Schieberegler (Favorit mit Bereich) | Regler | `shell/ParametersSection.tsx:185-206` | 1 | bedingt | – | `parameters.slider`: „{name}, Schieberegler“ / „{name}, slider“ | – | – | A6 |
| SH-458 | Hinweis ungültig | Fehlerzustand | `shell/ParametersSection.tsx:101` | 1 | bedingt | – | `parameters.invalid`: „Eine Länge größer als 0 eingeben“ / „Type a length greater than 0“ | – | – | |
| SH-459 | Hinweis außerhalb des Bereichs | Fehlerzustand | `shell/ParametersSection.tsx:102` | 1 | bedingt | – | `parameters.outside`: „Außerhalb des vorgesehenen Bereichs {min} bis {max}“ / „Outside the intended range {min} to {max}“ | – | – | |
| SH-460 | Ablehnung durch SolidCraft | Fehlerzustand | `shell/ParametersSection.tsx:53,102` | 1 | bedingt | – | `trial.error` (roh) | Roher Fehlertext | – | A5 |
| SH-461 | Hinweis Vorschau/Enter | Text | `shell/ParametersSection.tsx:214-218` | 1 | bedingt (geändert) | – | `parameters.enter`: „Vorschau in der Ansicht – Enter ändert, Escape verwirft“ / „Preview in the view – Enter changes it, Escape cancels“ | DE „Escape“, sonst überall „Esc“ | „Esc“ | A16 |
| SH-462 | Hinweis verworfen | Toast | `shell/ParametersSection.tsx:170` | A | bedingt | – | `parameters.discarded`: „„{value}“ verworfen, {kept} bleibt“ / „“{value}” discarded, {kept} stays“ | – | – | |
| SH-463 | Ordner Berechnet | Text | `shell/ParametersSection.tsx:309`, `shell/Tree.tsx:216-277` | 0 | bedingt | – | `parameters.computed`: „Berechnet“ / „Computed“ | – | – | |
| SH-464 | Gruppen-Ordner | Text | `shell/ParametersSection.tsx:320` | 0 | bedingt (Gruppen) | – | Gruppenname oder `parameters.more`: „Weitere“ / „Other“ | – | – | |
| SH-465 | Lose Maße | Text | `shell/ParametersSection.tsx:325` (Inhalt `viewer/Dimensions.tsx`) | 0 | bedingt | – | (in `viewer/`, nicht aufgenommen) | – | – | |

## Zeitleiste

| ID | Element | Art | Ort | Tiefe | Sichtbar | Gebraucht wenn | Text de / en | Problem | Vorschlag | PR |
|---|---|---|---|---|---|---|---|---|---|---|
| SH-466 | Zeitleiste (Rahmen) | Layout | `shell/Timeline.tsx:244` | 0 | bedingt (Schritte vorhanden) | – | `timeline.title`: „Zeitleiste“ / „Timeline“ | Ohne Schritte verschwindet die Leiste, die Ansicht springt in der Höhe | Leere Leiste mit Hinweis | A10 |
| SH-467 | Beschriftung „ZEITLEISTE“ | Text | `shell/Timeline.tsx:245` | 0 | sichtbar | – | `timeline.title` in Großbuchstaben | Nimmt bei 960 px Platz für Schritte | Symbol statt Text | A10 |
| SH-468 | Schritt-Knopf | Knopf | `shell/Timeline.tsx:255-271` | 0 | sichtbar | Schritt-Menü | zugänglich `timeline.step`: „{name}, {kind}“ / „{name}, {kind}“ | Nur Linksklick öffnet das Menü, Rechtsklick nichts (Baum: umgekehrt) | Beides zulassen | A16 |
| SH-469 | Schritt-Symbol je Art | Icon | `shell/Timeline.tsx:41-52` | 0 | sichtbar | – | – | Unbekannte Arten als Punkt | – | |
| SH-470 | Schritt mit Fehler | Fehlerzustand | `shell/Timeline.tsx:42,261` | 0 | bedingt | – | – (Symbol, roter Rand) | – | – | |
| SH-471 | Schritt mit Warnung | Fehlerzustand | `shell/Timeline.tsx:43,261` | 0 | bedingt | – | – | – | – | |
| SH-472 | Schritt unterdrückt (durchgestrichen, blass) | Zustand | `shell/Timeline.tsx:249,262,270` | 0 | bedingt | – | – | `opacity-40` statt Token `opacity-disabled` (0,45) | Token | A16 |
| SH-473 | Schritt zurückgerollt (blass) | Zustand | `shell/Timeline.tsx:249,262` | 0 | bedingt | – | – | Gleich aussehend wie unterdrückt (bis auf den Strich) | – | A16 |
| SH-474 | Tooltip Schritt | Tooltip | `shell/Timeline.tsx:272-275` | 0 | bei Hover (500 ms) | – | Name · `timeline.kind.*` (z. B. „Extrusion“ / „Extrude“) | Eigene `TooltipTrigger`-Kopie statt `Tip`; unbekannte Arten englisch (`defaultValue: kind`, `:274`) | `Tip`; Schlüssel für `ConstructionPlane`, `Helix` u. a. | A16 |
| SH-475 | Art Skizze | Text | i18n | 0 | bei Hover | – | `timeline.kind.Sketch`: „Skizze“ / „Sketch“ | – | – | |
| SH-476 | Art Extrusion | Text | i18n | 0 | bei Hover | – | `timeline.kind.Extrude`: „Extrusion“ / „Extrude“ | – | – | |
| SH-477 | Art Rotation | Text | i18n | 0 | bei Hover | – | `timeline.kind.Revolve`: „Rotation“ / „Revolve“ | – | – | |
| SH-478 | Art Austragung | Text | i18n | 0 | bei Hover | – | `timeline.kind.Sweep`: „Austragung“ / „Sweep“ | – | – | |
| SH-479 | Art Loft | Text | i18n | 0 | bei Hover | – | `timeline.kind.Loft`: „Loft“ / „Loft“ | – | – | |
| SH-480 | Art Verrundung | Text | i18n | 0 | bei Hover | – | `timeline.kind.Fillet`: „Verrundung“ / „Fillet“ | – | – | |
| SH-481 | Art Fase | Text | i18n | 0 | bei Hover | – | `timeline.kind.Chamfer`: „Fase“ / „Chamfer“ | – | – | |
| SH-482 | Art Bohrung | Text | i18n | 0 | bei Hover | – | `timeline.kind.Hole`: „Bohrung“ / „Hole“ | – | – | |
| SH-483 | Art Schale | Text | i18n | 0 | bei Hover | – | `timeline.kind.Shell`: „Schale“ / „Shell“ | – | – | |
| SH-484 | Art Quader | Text | i18n | 0 | bei Hover | – | `timeline.kind.Box`: „Quader“ / „Box“ | – | – | |
| SH-485 | Art Zylinder | Text | i18n | 0 | bei Hover | – | `timeline.kind.Cylinder`: „Zylinder“ / „Cylinder“ | – | – | |
| SH-486 | Art Spiegeln | Text | i18n | 0 | bei Hover | – | `timeline.kind.Mirror`: „Spiegeln“ / „Mirror“ | – | – | |
| SH-487 | Art Muster / Lineares Muster / Kreismuster | Text | i18n | 0 | bei Hover | – | `timeline.kind.Pattern`: „Muster“ / „Pattern“; `LinearPattern`: „Lineares Muster“ / „Linear pattern“; `CircularPattern`: „Kreismuster“ / „Circular pattern“ | – | – | |
| SH-488 | Art Teilen | Text | i18n | 0 | bei Hover | – | `timeline.kind.Split`: „Teilen“ / „Split“ | Verwechselbar mit „Teilen-Paket“ (Weitergeben) | „Trennen“ | A19b |
| SH-489 | Art Gewinde | Text | i18n | 0 | bei Hover | – | `timeline.kind.Thread`: „Gewinde“ / „Thread“ | – | – | |
| SH-490 | Art Kombinieren | Text | i18n | 0 | bei Hover | – | `timeline.kind.Combine`: „Kombinieren“ / „Combine“ | – | – | |
| SH-491 | Art Ebene | Text | i18n | 0 | bei Hover | – | `timeline.kind.Plane`: „Ebene“ / „Plane“ | `ConstructionPlane` (Symbol vorhanden, `:38`) ohne Text → englisch | Schlüssel ergänzen | A16 |
| SH-492 | Art Drücken/Ziehen | Text | i18n | 0 | bei Hover | – | `timeline.kind.PressPull`: „Drücken/Ziehen“ / „Press/pull“ | – | – | |
| SH-493 | Art ohne Übersetzung (Helix, ConstructionPlane, Mesh, Base …) | Text | `shell/Timeline.tsx:263,274` | 0 | bei Hover | – | roher Typname | DE zeigt englische Wörter (B-03-Rest) | Schlüssel ergänzen, Test „jede bekannte Art hat Text“ | A16 |
| SH-494 | Rückroll-Balken | Regler | `shell/Timeline.tsx:65-155` | 0 | sichtbar | Design zurückrollen | `timeline.handle`: „Rückroll-Balken“ / „Rollback bar“ | „Rückroll-Balken“ Fachjargon; Cursor `ew-resize` | „Stand der Zeitleiste“ | A19b |
| SH-495 | Wertansage Ende | Text | `shell/Timeline.tsx:112` | 0 | unsichtbar (Screenreader) | – | `timeline.handleEnd`: „am Ende, alle Schritte aktiv“ / „at the end, every step active“ | – | – | |
| SH-496 | Wertansage nach Schritt | Text | `shell/Timeline.tsx:112` | 0 | unsichtbar | – | `timeline.handleAfter`: „nach {name}“ / „after {name}“ | – | – | |
| SH-497 | Tooltip Rückroll-Balken | Tooltip | `shell/Timeline.tsx:114` | 0 | bei Hover (nativ) | – | `timeline.handleHint`: „Ziehen, oder Pfeiltasten und Enter, um das Teil zurückzurollen“ / „Drag, or use the arrow keys and Enter, to roll the design back“ | Natives `title` | `Tip` | A3 |
| SH-498 | Rückroll-Balken gesperrt | Zustand | `shell/Timeline.tsx:107,113,115` | 0 | bedingt (Assistent arbeitet) | – | – | Blass ohne Grund | Tooltip „Wartet auf den Assistenten“ | A3 |
| SH-499 | Kürzel ← / → am Balken | Kürzel | `shell/Timeline.tsx:139-140` | Kürzel | nur Kürzel | – | – | Nicht in der Kürzelübersicht | aufnehmen | A2 |
| SH-500 | Kürzel Pos1 / Ende am Balken | Kürzel | `shell/Timeline.tsx:141-142` | Kürzel | nur Kürzel | – | – | wie SH-499 | – | A2 |
| SH-501 | Kürzel Enter am Balken | Kürzel | `shell/Timeline.tsx:143` | Kürzel | nur Kürzel | – | – | wie SH-499 | – | A2 |
| SH-502 | Kürzel Esc am Balken | Kürzel | `shell/Timeline.tsx:144` | Kürzel | nur Kürzel | – | – | wie SH-499 | – | A2 |
| SH-503 | Ans Ende (Knopf) | Knopf | `shell/Timeline.tsx:346-358` | 0 | bedingt (zurückgerollt) | – | `timeline.toEnd`: „Ans Ende“ / „To the end“ | Rand-Farbe als Einzelregel (`border border-accent`) | Variante im `Button` | A16 |
| SH-504 | Fehler der Zeitleiste | Toast | `shell/Timeline.tsx:238-240` | A | bedingt | – | `actions.failed` | wie SH-094 | – | A5 |
| SH-505 | Schlüssel `timeline.marker` | Text | – | – | nie | – | `timeline.marker`: „Zurückgerollt bis hier“ / „Rolled back to here“ | Ungenutzt | entfernen | |

## Zeitleiste › Schritt-Menü und Werte

| ID | Element | Art | Ort | Tiefe | Sichtbar | Gebraucht wenn | Text de / en | Problem | Vorschlag | PR |
|---|---|---|---|---|---|---|---|---|---|---|
| SH-506 | Menükopf Name · Art | Überschrift | `shell/Timeline.tsx:291-293` | 1 | im Menü | – | Name · `timeline.kind.*` | – | – | A16 |
| SH-507 | Tooltip Rechenzeit am Kopf | Tooltip | `shell/Timeline.tsx:291` | 1 | bei Hover (nativ) | – | `timeline.rebuild`: „{ms} ms“ / „{ms} ms“ | Ohne Erklärung, wofür | „Neuaufbau {ms} ms“ | A16 |
| SH-508 | Problemzeile | Fehlerzustand | `shell/Timeline.tsx:294-298` | 1 | bedingt (Fehler/Warnung) | – | Text von SolidCraft (roh) | Kein Weg zur Behebung („Assistent fragen“) | Aktion „Assistent fragen“ | A16 |
| SH-509 | Werte ändern | Menüeintrag | `shell/Timeline.tsx:301-303` | 1 | im Menü | – | `timeline.values`: „Werte ändern“ / „Change values“ | Öffnet ein Popover, ohne „…“ | „Werte ändern …“ | A4 |
| SH-510 | Bis hierher zurückrollen | Menüeintrag | `shell/Timeline.tsx:304-306` | 1 | im Menü | – | `timeline.rollTo`: „Bis hierher zurückrollen“ / „Roll back to here“ | – | – | A4 |
| SH-511 | Ans Ende | Menüeintrag | `shell/Timeline.tsx:307-309` | 1 | im Menü (gesperrt ohne Rückrollung) | – | `timeline.toEnd`: „Ans Ende“ / „To the end“ | Gesperrt ohne Grund | Nur zeigen, wenn zurückgerollt | A4 |
| SH-512 | Unterdrücken | Menüeintrag | `shell/Timeline.tsx:310-312` | 1 | im Menü | – | `timeline.suppress`: „Unterdrücken“ / „Suppress“ | – | – | A4 |
| SH-513 | Wieder aktivieren | Menüeintrag | `shell/Timeline.tsx:311` | 1 | bedingt (unterdrückt) | – | `timeline.unsuppress`: „Wieder aktivieren“ / „Activate again“ ⚠ | EN ungebräuchlich | „Unsuppress“ | A16 |
| SH-514 | Alles gesperrt (Assistent arbeitet) | Zustand | `shell/Timeline.tsx:288` | 1 | bedingt | – | – | Alle vier Einträge grau, kein Grund | Kopfzeile „Wartet auf den Assistenten“ | A16 |
| SH-515 | Fehlende Einträge | Menüeintrag | – | – | – | – | – | Kein Umbenennen, Löschen, Bearbeiten (B-13) | ergänzen, wo SolidCraft es kann | W4 |
| SH-516 | Werte-Popover (Titel) | Dialog | `shell/Timeline.tsx:187-210` | 2 | bedingt | – | `timeline.valuesOf`: „Werte von {name}“ / „Values of {name}“ | Kein Schließen-Knopf | `DialogClose` | A5 |
| SH-517 | Werte laden | Ladezustand | `shell/Timeline.tsx:199-200` | 2 | bedingt | – | `hud.probing`: „Wird in SolidCraft geprüft …“ / „Trying it in SolidCraft …“ | Falscher Text: es wird gelesen, nicht geprüft | eigener Schlüssel „Lädt die Werte …“ | A5 |
| SH-518 | Keine Werte | Leerzustand | `shell/Timeline.tsx:201-204` | 2 | bedingt | – | `timeline.noValues`: „Dieser Schritt hat keine Werte, die sich hier ändern lassen.“ / „This step has no values to change here.“ | Erscheint auch bei Ladefehler (`:173-175`); Eintrag „Werte ändern“ ist trotzdem immer da | Eintrag nur zeigen, wenn es Werte gibt; Fehler getrennt | A5 |
| SH-519 | Werteliste | Feld | `shell/Timeline.tsx:206` (Inhalt `viewer/Dimensions.tsx`) | 2 | bedingt | – | (in `viewer/`, nicht aufgenommen) | – | – | |

## Erststart

| ID | Element | Art | Ort | Tiefe | Sichtbar | Gebraucht wenn | Text de / en | Problem | Vorschlag | PR |
|---|---|---|---|---|---|---|---|---|---|---|
| SH-520 | Erststart-Dialog | Dialog | `shell/FirstStart.tsx:62-143` | A | bedingt (einmalig) | erster Start | – | Ebene per `overlayClass.replace('z-10','z-20')` (`:67`); Esc schließt und speichert „erledigt“ ohne Rückfrage (`:64-66`) | Eigene Ebenen-Token; Esc = Rückfrage „Einrichtung überspringen?“ | A13 |
| SH-521 | Überschrift | Überschrift | `shell/FirstStart.tsx:72-74` | A | sichtbar | – | `firstStart.title`: „Willkommen bei PartBuddy“ / „Welcome to PartBuddy“ | – | – | A13 |
| SH-522 | Fortschritt (Name der Liste) | Text | `shell/FirstStart.tsx:75` | A | unsichtbar (Screenreader) | – | `firstStart.progress`: „Schritt {step} von {count}: {name}“ / „Step {step} of {count}: {name}“ | – | – | |
| SH-523 | Schritt 1 SolidCraft | Knopf | `shell/FirstStart.tsx:79-88` | A | sichtbar | – | `firstStart.step.solidcraft`: „SolidCraft“ / „SolidCraft“ | Zielhöhe ~17 px (`py-px text-xs`) < 24 px | `h-control-sm` | A13 |
| SH-524 | Schritt 2 Assistent | Knopf | `shell/FirstStart.tsx:79-88` | A | sichtbar | – | `firstStart.step.assistant`: „Assistent“ / „Assistant“ | Spätere Schritte gesperrt (`disabled={n >= index}`) – kein Vorspringen | Alle Schritte anklickbar (überspringbar ist es ohnehin) | A13 |
| SH-525 | Schritt 3 Drucker und Material | Knopf | `shell/FirstStart.tsx:79-88` | A | sichtbar | – | `firstStart.step.print`: „Drucker und Material“ / „Printer and material“ | wie SH-524 | – | A13 |
| SH-526 | Schritt 4 Projektordner | Knopf | `shell/FirstStart.tsx:79-88` | A | sichtbar | – | `firstStart.step.projects`: „Projektordner“ / „Project folder“ | wie SH-524 | – | A13 |
| SH-527 | Text SolidCraft | Text | `shell/FirstStart.tsx:96` | A | Schritt 1 | – | `firstStart.solidcraft`: „PartBuddy zeigt und ändert deine Teile über SolidCraft, ein freies CAD-Programm, das im Hintergrund läuft. PartBuddy sucht es selbst; ist es nicht installiert, lade es herunter und such erneut.“ / „…“ | „such erneut“ – es gibt keinen Knopf „Erneut suchen“ in diesem Schritt (nur „Programm wählen …“) | Knopf „Erneut suchen“ oder Text anpassen | A13 |
| SH-528 | SolidCraft herunterladen (GitHub) | Knopf | `shell/FirstStart.tsx:97-106` | A | Schritt 1 | – | `firstStart.download`: „SolidCraft herunterladen (GitHub)“ / „Download SolidCraft (GitHub)“ | Version im Code fest (`v0.54.1`, `:24`); Link sichtbar, auch wenn SolidCraft schon gefunden ist | Nur bei „nicht gefunden“/„zu alt“ zeigen; Version aus `RECOMMENDED_VERSION` | A13 |
| SH-529 | SolidCraft-Programm (EnginePanel) | Auswahl | `shell/FirstStart.tsx:107` | A | Schritt 1 | – | siehe SH-255 ff. | Pfad bricht mitten im Wort (A-31) | – | |
| SH-530 | Text Assistent | Text | `shell/FirstStart.tsx:111` | A | Schritt 2 | – | `firstStart.assistant`: „Wähle den Assistenten, den du schon bezahlst: Claude über dein Claude Code oder ChatGPT mit deinem Abo. Anmelden geht auch später.“ / „…“ | Unterstellt ein Abo; lokales Modell (`settings.route.hint`) fehlt | „… oder ein lokales Modell ohne Abo.“ | A13 |
| SH-531 | Assistentenwahl und Anmeldung | Auswahl | `shell/FirstStart.tsx:112-113` (Inhalt `assistant/`) | A | Schritt 2 | – | (in `assistant/`, nicht aufgenommen) | – | – | |
| SH-532 | Text Drucker | Text | `shell/FirstStart.tsx:117` | A | Schritt 3 | – | `firstStart.print`: „Wähl deinen Drucker aus der Liste – Bauraum, Düse und Schichthöhe trägt PartBuddy dann selbst ein. Der Assistent konstruiert passend dazu.“ / „…“ | „Wähl“ neben „Wähle“ (SH-530) im selben Dialog | „Wähle“ | A13 |
| SH-533 | Druckprofil-Editor | Auswahl | `shell/FirstStart.tsx:118` (Inhalt `print/`) | A | Schritt 3 | – | (in `print/`, nicht aufgenommen) | Zwei Aktionsebenen (A-26) | – | |
| SH-534 | Text Projektordner | Text | `shell/FirstStart.tsx:122` | A | Schritt 4 | – | `firstStart.projects`: „Jedes Projekt bekommt hier einen eigenen Ordner mit dem Teil, Gespräch, Versionen und Exporten.“ / „…“ | – | – | |
| SH-535 | Projektordner-Feld | Feld | `shell/FirstStart.tsx:123` | A | Schritt 4 (nur wenn geladen) | – | siehe SH-218 ff. | Ohne geladene Einstellungen leer (`:120`) | Ladezustand | A13 |
| SH-536 | Einrichtung überspringen | Knopf | `shell/FirstStart.tsx:128-130` | A | sichtbar | – | `firstStart.skip`: „Einrichtung überspringen“ / „Skip setup“ | Sagt nicht, dass alles später in den Einstellungen geht | Tooltip/Hinweis „Alles auch später in den Einstellungen“ | A13 |
| SH-537 | Zurück | Knopf | `shell/FirstStart.tsx:132-136` | A | bedingt (ab Schritt 2) | – | `firstStart.back`: „Zurück“ / „Back“ | – | – | A13 |
| SH-538 | Weiter / Fertig | Knopf | `shell/FirstStart.tsx:137-139` | A | sichtbar | – | `firstStart.next`: „Weiter“ / „Next“; `firstStart.done`: „Fertig“ / „Done“ | – | – | |

## Datei ablegen

| ID | Element | Art | Ort | Tiefe | Sichtbar | Gebraucht wenn | Text de / en | Problem | Vorschlag | PR |
|---|---|---|---|---|---|---|---|---|---|---|
| SH-539 | Ablagefläche | Dialog | `shell/FileDrop.tsx:78-85` | 0 | bedingt (Datei wird gezogen) | – | – | – | – | |
| SH-540 | Text Startseite | Text | `shell/FileDrop.tsx:82` | 0 | bedingt (Startseite) | – | `project.dropAsProject`: „Loslassen für ein neues Projekt“ / „Drop to make a new project“ | – | – | |
| SH-541 | Text Arbeitsbereich | Text | `shell/FileDrop.tsx:82` | 0 | bedingt (Projekt offen) | – | `project.dropIntoDesign`: „Loslassen zum Einfügen in dieses Projekt“ / „Drop to insert into this project“ | Falsch für `.partbuddy`/`.sc`: die werden neues Projekt (`:62`) | Zweizeilig: „Teile werden eingefügt, Projekte geöffnet“ | |
| SH-542 | Liste der Dateiarten | Text | `shell/FileDrop.tsx:83` | 0 | bedingt | – | `project.dropKinds`: „STEP, IGES, STL, 3MF, OBJ, ein SolidCraft-Design oder ein PartBuddy-Projekt“ / „…“ | – | – | |
| SH-543 | Mehrere Dateien | Zustand | `shell/FileDrop.tsx:55` | 0 | – | mehrere gezogen | – | Nur die erste wird genommen, Rest still verworfen | Alle einfügen oder Hinweis „Nur eine Datei auf einmal“ | |
| SH-544 | Hinweis unbekannte Datei | Toast | `shell/FileDrop.tsx:59` | A | bedingt | – | `project.dropUnknown`: „PartBuddy importiert STEP, IGES, STL, 3MF, OBJ, SolidCraft-Designs und PartBuddy-Projekte (.partbuddy).“ / „…“ | Sagt nicht, welche Datei abgelehnt wurde | „„{file}“ kann PartBuddy nicht öffnen. …“ | |
| SH-545 | Hinweis Datei ohne Pfad | Toast | `shell/FileDrop.tsx:59` | A | bedingt | – | `project.dropNoPath`: „Diese Datei liegt noch nicht auf dem Datenträger. Erst speichern, dann aus dem Explorer ziehen.“ / „This file has no place on the disk yet. …“ | – | – | |
| SH-546 | Hinweis importiert | Toast | `shell/projectSwitch.ts:27` | A | bedingt | – | `project.imported`: „Die Datei ist jetzt ein neues Projekt; das Original bleibt unverändert.“ / „The file became a new project; the original stays unchanged.“ | – | – | |
| SH-547 | Hinweis Netz importiert | Toast | `shell/projectSwitch.ts:27` | A | bedingt | – | `project.importedMesh`: „Die Datei ist jetzt ein neues Projekt (das Original bleibt unverändert). Ein Netz aus STL, 3MF oder OBJ hat keine Maße zum Ändern: Sag dem Assistenten, was anders sein soll, oder wandle es in der Struktur mit „In Flächen umwandeln“ um.“ / „…“ | 45 Wörter; verweist auf „In Flächen umwandeln“, das nur bei Hover im Baum erscheint | Aktion „In Flächen umwandeln“ im Hinweis | A19b |
| SH-548 | Zusatz Größe | Toast | `shell/projectSwitch.ts:26` | A | bedingt | – | `project.importedSize`: „Größe: {size} mm.“ / „Size: {size} mm.“ | – | – | |
| SH-549 | Hinweis eingefügt | Toast | `shell/fileImport.ts:40` | A | bedingt | – | `project.inserted`: „{name} eingefügt ({count} Körper).“ / „Inserted {name} ({count} body/bodies).“ | Keine Größe (anders als Import) | Größe ergänzen | |

## Hinweis (Toast)

| ID | Element | Art | Ort | Tiefe | Sichtbar | Gebraucht wenn | Text de / en | Problem | Vorschlag | PR |
|---|---|---|---|---|---|---|---|---|---|---|
| SH-550 | Hinweiskarte | Toast | `shell/Toast.tsx:63-95` | A | bedingt | nach Aktionen | – | Nur ein Hinweis zugleich, ein neuer ersetzt den alten still; Platz `bottom-7` überdeckt die Ansicht über der Zeitleiste | Kleine Warteschlange (max. 3) | |
| SH-551 | Symbol Erfolg | Icon | `shell/Toast.tsx:74` | A | bedingt | – | – | – | – | |
| SH-552 | Symbol Info | Icon | `shell/Toast.tsx:72-73` | A | bedingt | – | – | – | – | |
| SH-553 | Symbol Fehler | Icon | `shell/Toast.tsx:70-71` | A | bedingt | – | – | – | – | |
| SH-554 | Hinweistext | Text | `shell/Toast.tsx:75-77` | A | sichtbar | – | je Auslöser | Fehlertexte mit rohem `{detail}` | – | |
| SH-555 | Aktion im Hinweis | Knopf | `shell/Toast.tsx:78-89` | A | bedingt | – | je Auslöser | – | – | |
| SH-556 | Schließen-X | Icon-Knopf | `shell/Toast.tsx:90-92` | A | sichtbar | – | `dialog.close`: „Schließen“ / „Close“ | Kein Kürzel (Esc ist anderweitig belegt) | – | |
| SH-557 | Automatisches Ausblenden | Zustand | `shell/Toast.tsx:51-59` | A | – | Erfolg | – | Erfolg verschwindet nach 4/8 s auch unter Maus oder Fokus (WCAG 2.2.1) | Pausieren bei Hover/Fokus | A5 |
| SH-558 | Hinweis Update verfügbar | Toast | `shell/Toast.tsx:21-40` | A | bedingt | neue Version | `updates.notice`: „PartBuddy {version} ist verfügbar.“ / „PartBuddy {version} is available.“ | Kein „Später“; bleibt stehen, bis geschlossen | – | |
| SH-559 | Aktion Herunterladen | Knopf | `shell/Toast.tsx:30-36` | A | bedingt | – | `updates.download`: „Herunterladen“ / „Download“ | Öffnet zusätzlich die Einstellungen – nicht angekündigt | „Herunterladen …“ | |
| SH-560 | Hinweis SolidCraft wieder da | Toast | `shell/Toast.tsx:44-50` | A | bedingt | nach Absturz von SolidCraft | `connection.restarted`: „SolidCraft hatte sich beendet und läuft wieder. Dein Teil ist wie zuletzt gespeichert.“ / „SolidCraft had stopped and runs again. Your part is as last saved.“ | – | – | |

## Größenregler

| ID | Element | Art | Ort | Tiefe | Sichtbar | Gebraucht wenn | Text de / en | Problem | Vorschlag | PR |
|---|---|---|---|---|---|---|---|---|---|---|
| SH-561 | Chat-Trenner | Regler | `shell/ChatResizer.tsx:115-166`, `assistant/AssistantPanel.tsx:776` | 0 | bei Hover/Fokus | Chat breiter | `assistant.resize`: „Chatbreite“ / „Chat width“ | In Ruhe unsichtbar (`bg-transparent`, X-06); Trefferfläche 8 px | 1 px Linie in Ruhe, 6–8 px Griff mit `col-resize` sichtbar | A10 |
| SH-562 | Tooltip Chat-Trenner | Tooltip | `shell/ChatResizer.tsx:124` | 0 | bei Hover (nativ) | – | `assistant.resizeHint`: „Ziehen ändert die Breite · Doppelklick stellt die Standardbreite her“ / „Drag to change the width · double-click for the standard width“ | Natives `title` | `Tip` | A3 |
| SH-563 | Struktur-Trenner | Regler | `shell/StructurePanel.tsx:317` | 0 | bei Hover/Fokus | – | `structure.resize`: „Breite der Struktur“ / „Width of the structure“ | wie SH-561 | wie SH-561 | A10 |
| SH-564 | Tooltip Struktur-Trenner | Tooltip | `shell/ChatResizer.tsx:124` | 0 | bei Hover (nativ) | – | `assistant.resizeHint` (Rückfall) | Text aus dem Namensraum `assistant` | eigener Schlüssel oder gemeinsamer `layout.resizeHint` | |
| SH-565 | ~~Abschnitts-Trenner~~ (entfernt 08.12.2026: der Baum scrollt als ein Bereich) | Regler | `shell/Tree.tsx:186-206` | 0 | bei Hover/Fokus (offener Abschnitt) | – | `structure.sectionHeight`: „Höhe von {name}“ / „Height of {name}“ | Steckt als `treeitem` im Baum (Screenreader hört eine Baumzeile); `aria-valuenow` 0 im Automatikzustand | `aria-valuetext` „automatisch“ | |
| SH-566 | ~~Tooltip Abschnitts-Trenner~~ (entfernt 08.12.2026: der Baum scrollt als ein Bereich) | Tooltip | `shell/Tree.tsx:202` | 0 | bei Hover (nativ) | – | `structure.sectionHeightHint`: „Ziehen ändert die Höhe · Doppelklick: so hoch wie die Einträge“ / „Drag to change the height · double-click: as high as its rows“ | Natives `title` | `Tip` | A3 |
| SH-567 | Kürzel Pfeiltasten | Kürzel | `shell/ChatResizer.tsx:149-150` | Kürzel | nur Kürzel | – | – | Nicht in der Übersicht | aufnehmen | A2 |
| SH-568 | Kürzel Umschalt+Pfeil (große Schritte) | Kürzel | `shell/ChatResizer.tsx:147` | Kürzel | nur Kürzel | – | – | wie SH-567 | – | A2 |
| SH-569 | Kürzel Pos1 / Ende | Kürzel | `shell/ChatResizer.tsx:151-152` | Kürzel | nur Kürzel | – | – | wie SH-567 | – | A2 |
| SH-570 | Kürzel Enter (Standard) | Kürzel | `shell/ChatResizer.tsx:153` | Kürzel | nur Kürzel | – | – | wie SH-567 | – | A2 |
| SH-571 | Doppelklick (Standard) | Kürzel | `shell/ChatResizer.tsx:143-145` | 0 | bei Hover | – | – | – | – | A2 |

## Tastenkürzel (Handler außerhalb der Übersicht)

Die Kürzel SH-315 bis SH-339 stehen in `shortcuts.ts` und der Übersicht. Die folgenden wirken im Code, fehlen aber dort.

| ID | Element | Art | Ort | Tiefe | Sichtbar | Gebraucht wenn | Text de / en | Problem | Vorschlag | PR |
|---|---|---|---|---|---|---|---|---|---|---|
| SH-572 | 1 – Ansicht von vorn | Kürzel | `viewer/ViewTools.tsx:37,300` | Kürzel | nur Kürzel (Tooltip der Ansichtswerkzeuge, nicht geprüft) | – | – | Fehlt in der Übersicht | In `shortcuts.ts` aufnehmen | A2 |
| SH-573 | 3 – Ansicht von rechts | Kürzel | `viewer/ViewTools.tsx:37` | Kürzel | nur Kürzel | – | – | wie SH-572 | – | A2 |
| SH-574 | 7 – Ansicht von oben | Kürzel | `viewer/ViewTools.tsx:37` | Kürzel | nur Kürzel | – | – | wie SH-572 | – | A2 |
| SH-575 | 0 – Isometrisch | Kürzel | `viewer/ViewTools.tsx:37` | Kürzel | nur Kürzel | – | – | wie SH-572 | – | A2 |
| SH-576 | F – Alles einpassen | Kürzel | `viewer/ViewTools.tsx:37` | Kürzel | nur Kürzel | – | – | wie SH-572 | – | A2 |
| SH-577 | Strg+1 – von hinten | Kürzel | `viewer/ViewTools.tsx:39,283-288` | Kürzel | nur Kürzel | – | – | wie SH-572 | – | A2 |
| SH-578 | Strg+3 – von links | Kürzel | `viewer/ViewTools.tsx:39` | Kürzel | nur Kürzel | – | – | wie SH-572 | – | A2 |
| SH-579 | Strg+7 – von unten | Kürzel | `viewer/ViewTools.tsx:39` | Kürzel | nur Kürzel | – | – | wie SH-572 | – | A2 |
| SH-580 | Umschalt+F – Auswahl einpassen | Kürzel | `viewer/ViewTools.tsx:290-291` | Kürzel | nur Kürzel | – | – | wie SH-572 | – | A2 |
| SH-581 | Umschalt+1 … Umschalt+n – Darstellungsart | Kürzel | `viewer/ViewTools.tsx:58,292-293` | Kürzel | nur Kürzel | – | – | wie SH-572 | – | A2 |
| SH-582 | M – Maße ein/aus | Kürzel | `viewer/ViewTools.tsx:296-297` | Kürzel | nur Kürzel | – | – | wie SH-572; gleiche Taste wie Skizzen-Maß (SH-336) | – | A2 |
| SH-583 | 5 – Ortho/Perspektive | Kürzel | `viewer/ViewTools.tsx:298-299` | Kürzel | nur Kürzel | – | – | wie SH-572 | – | A2 |
| SH-584 | Esc – Startseite schließen | Kürzel | `home/HomePage.tsx:130-139` | Kürzel | nur Kürzel | Startseite offen | – | wie SH-572 | – | A2 |
| SH-585 | ↑ / ↓ – Zeile im Baum | Kürzel | `shell/Tree.tsx:48-57` | Kürzel | nur Kürzel | Fokus im Baum | – | wie SH-572 | Gruppe „Struktur“ in der Übersicht | A2 |
| SH-586 | Pos1 / Ende – erste/letzte Zeile | Kürzel | `shell/Tree.tsx:53` | Kürzel | nur Kürzel | – | – | wie SH-585 | – | A2 |
| SH-587 | → / ← – aufklappen, zuklappen, zum Elternteil | Kürzel | `shell/Tree.tsx:158-163,381-383` | Kürzel | nur Kürzel | – | – | wie SH-585 | – | A2 |
| SH-588 | Enter – Zeile wählen / Abschnitt umschalten / Parameter bearbeiten | Kürzel | `shell/Tree.tsx:158,378`, `shell/ParametersSection.tsx:121` | Kürzel | nur Kürzel | – | – | wie SH-585 | – | A2 |
| SH-589 | Leertaste – ein-/ausblenden bzw. Abschnitt umschalten | Kürzel | `shell/Tree.tsx:158,380` | Kürzel | im Kontextmenü angezeigt | – | – | wie SH-585 | – | A2 |
| SH-590 | F2 – umbenennen bzw. Parameter bearbeiten | Kürzel | `shell/Tree.tsx:379`, `shell/ParametersSection.tsx:122` | Kürzel | im Kontextmenü angezeigt | – | – | wie SH-585 | – | A2 |
| SH-591 | Doppelklick – rahmen bzw. Parameter bearbeiten | Kürzel | `shell/Tree.tsx:400` | 0 | – | – | – | wie SH-585 | – | A2 |
| SH-592 | Enter / Esc im Parameterfeld | Kürzel | `shell/ParametersSection.tsx:151-164` | Kürzel | Hinweis SH-461 | – | – | – | – | A2 |
| SH-593 | Enter / Esc im Umbenennen-Feld | Kürzel | `shell/Tree.tsx:455-465` | Kürzel | nur Kürzel | – | – | – | – | A2 |
| SH-594 | Strg / Umschalt halten – Auswahl erweitern (Dock lässt durch) | Kürzel | `viewer/DimensionHud.tsx:84-99` | Kürzel | nur Kürzel | Mehrfachauswahl | – | Mehrfachauswahl fehlt in der Übersicht | aufnehmen | A2 |
| SH-595 | Alt halten – fein verschieben | Kürzel | `viewer/MoveHandle.tsx:57-64` | Kürzel | nur Kürzel | Verschieben | – | wie SH-594 | – | A2 |
| SH-596 | Fehlende übliche Kürzel | Kürzel | – | – | – | – | – | Kein Kürzel für Export, Versionen, Startseite, Struktur/Chat ein-/ausblenden, Oberflächengröße (Strg+Plus/Minus/0), Suche in den Einstellungen (Strg+F) | in eine gemeinsame Kürzel-Registry | |

# Teil 2: Assistent, Startseite, UI-Bausteine


Stand `main` bei `1cdd26f6` (04.12.2026). Ort relativ zu `apps/desktop/src/renderer/src`. Texte wörtlich aus
`i18n/de.json` / `i18n/en.json` (Form: `Schlüssel` „de“ / „en“). Tiefe im Assistenten ab Hauptansicht mit offenem
Projekt; auf der Startseite ab Startseite (die selbst beim App-Start offen ist, sonst 1 Klick über das Logo).
Bereichsbeschreibungen: `bereiche-assistent-start.md`.

## Assistent – Chat-Panel, Rahmen

| ID | Element | Art | Ort | Tiefe | Sichtbar | Gebraucht wenn | Text de / en | Problem | Vorschlag | PR |
|---|---|---|---|---|---|---|---|---|---|---|
| AS-001 | Panelüberschrift | Überschrift | assistant/AssistantPanel.tsx:783 | 0 | nur Screenreader | Orientierung | `assistant.title` „Assistent“ / „Assistant“ | Kein sichtbarer Kopf; kein Ort für „Neuer Chat“ | Schmalen Kopf mit „Neuer Chat“ prüfen (Kontext-Empfehlung braucht ihn) | W3 (Kopf: Neuer Chat, Frühere Chats) |
| AS-002 | Ansage „Antwort da“ | Text | assistant/AssistantPanel.tsx:779 | 0 | nur Screenreader | Antwort fertig | `assistant.announce` „Der Assistent hat geantwortet.“ / „The assistant has answered.“ | – | – | |
| AS-003 | Chatbreite ziehen | Regler | shell/ChatResizer.tsx:118 (eingebunden assistant/AssistantPanel.tsx:776) | 0 | bei Hover (Kante) | Chat breiter/schmaler | `assistant.resize` „Chatbreite“ / „Chat width“ | – | – | |
| AS-004 | Tooltip Chatbreite | Tooltip | shell/ChatResizer.tsx:124 | 0 | bei Hover | Bedienung erklären | `assistant.resizeHint` „Ziehen ändert die Breite · Doppelklick stellt die Standardbreite her“ / „Drag to change the width · double-click for the standard width“ | Nativer `title`, nicht per Tastatur | `Tip` verwenden | A3 |
| AS-005 | Zur neuesten Nachricht | Icon-Knopf | assistant/AssistantPanel.tsx:873 | 0 | bedingt (nicht am Ende, Chat nicht leer) | weit hochgescrollt | `assistant.scroll.toLatest` „Zur neuesten Nachricht“ / „Jump to the latest message“ | – | – | |
| AS-006 | Tooltip „Zur neuesten Nachricht“ | Tooltip | assistant/AssistantPanel.tsx:872 | 0 | bei Hover | – | `assistant.scroll.toLatest` (wie AS-005) | – | – | |
| AS-007 | „Arbeitet“-Zeile (Claude) | Ladezustand | assistant/AssistantPanel.tsx:866 | 0 | bedingt (arbeitet, kein Streaming) | Warten | `assistant.working.claude-code` „Claude arbeitet“ / „Claude is working“ | Eigenbau statt `Busy` | `Busy` um Shimmer-Variante erweitern | |
| AS-008 | „Arbeitet“-Zeile (ChatGPT) | Ladezustand | assistant/AssistantPanel.tsx:866 | 0 | bedingt | Warten | `assistant.working.chatgpt` „ChatGPT arbeitet“ / „ChatGPT is working“ | – | – | |
| AS-009 | „Arbeitet“-Zeile (lokal) | Ladezustand | assistant/AssistantPanel.tsx:866 | 0 | bedingt | Warten | `assistant.working.local` „Das lokale Modell arbeitet“ / „The local model is working“ | – | – | |
| AS-010 | „Arbeitet“-Zeile (OpenCode) | Ladezustand | assistant/AssistantPanel.tsx:866 | 0 | bedingt (Weg OpenCode) | Warten | `assistant.working.opencode` **fehlt in de und en** | Zeigt den Schlüssel „assistant.working.opencode“ | Schlüssel anlegen: „OpenCode arbeitet“ / „OpenCode is working“ | A19b |
| AS-011 | Sitzungstrenner | Text | assistant/AssistantPanel.tsx:344 | 0 | bedingt (wiederhergestellter Chat) | frühere Sitzung erkennen | `assistant.earlierSession` „Frühere Sitzung, bis {date, date, short} {date, time, short}“ / „Earlier session, until …“ | – | – | |
| AS-012 | Abbruchzeile | Text | assistant/AssistantPanel.tsx:335 | 0 | bedingt (vom Nutzer gestoppt) | – | `assistant.stopped` „Abgebrochen, bevor die Antwort fertig war.“ / „Stopped before the answer was complete.“ | – | – | |
| AS-013 | Fehlerzeile des Hauptprozesses | Fehlerzustand | assistant/AssistantPanel.tsx:350 | 0 | bedingt (`kind: 'error'`) | Fehler ohne Rundenende | (Text aus dem Hauptprozess, ungefiltert) | Nicht übersetzt; keine Aktion (Kopieren, Log, erneut) anders als die Fehlerkarte | In `FailureCard` überführen oder Kopieren/Log ergänzen | A15a |
| AS-014 | Ablagezone | Leerzustand | assistant/AssistantPanel.tsx:772 | 0 | bedingt (Bild wird gezogen, bereit) | Bild anhängen | `assistant.photo.drop` „Bild loslassen: es geht mit deiner Nachricht“ / „Drop the picture: it goes with your message“ | Bei „nicht bereit“ keine Zone, Bild geht still an den Fenster-Import | Zone mit Sperrgrund zeigen | |

## Assistent – Einrichtungs- und Anmeldehinweise

| ID | Element | Art | Ort | Tiefe | Sichtbar | Gebraucht wenn | Text de / en | Problem | Vorschlag | PR |
|---|---|---|---|---|---|---|---|---|---|---|
| AS-015 | Hinweiskarte (Rahmen) | Karte | assistant/AssistantPanel.tsx:71 | 0 | bedingt | Weg nicht bereit | – | Langer Detailtext auf 4 Zeilen gekappt, Rest nur im nativen `title` (`:78`) | Aufklappbar „Details“ wie bei ToolCall | A15a |
| AS-016 | Erneut prüfen (Karte) | Knopf | assistant/AssistantPanel.tsx:102 | 0 | bedingt | nach Installation/Anmeldung | `assistant.refresh` „Erneut prüfen“ / „Check again“ | Kein Ladezustand während der Prüfung (`isPending` ungenutzt) | `isPending` setzen | A3 |
| AS-017 | OpenCode wird gesucht | Ladezustand | assistant/AssistantPanel.tsx:111 | 0 | bedingt | – | `assistant.state.opencode.checking` „Suche OpenCode“ / „Looking for OpenCode“ | – | – | |
| AS-018 | OpenCode nicht installiert, Titel | Überschrift | assistant/AssistantPanel.tsx:114 | 0 | bedingt | – | `assistant.opencode.notInstalledTitle` „OpenCode ist nicht installiert“ / „OpenCode is not installed“ | – | – | |
| AS-019 | OpenCode nicht installiert, Text | Text | assistant/AssistantPanel.tsx:114 | 0 | bedingt | – | `assistant.opencode.notInstalledBody` „Installiere OpenCode 2 von opencode.ai und prüfe dann erneut. …“ / „Install OpenCode 2 from opencode.ai, then check again. …“ | Kein Link/Knopf zum Download | Knopf „opencode.ai öffnen“ | |
| AS-020 | OpenCode nicht nutzbar, Titel | Überschrift | assistant/AssistantPanel.tsx:114 | 0 | bedingt | – | `assistant.opencode.unavailableTitle` „OpenCode lässt sich nicht nutzen“ / „OpenCode cannot be used“ | Ohne `detail` folgt der Installationstext (`notInstalledBody`) | Eigenen Text für `unavailable` | |
| AS-021 | OpenCode abgemeldet | Fehlerzustand | assistant/AssistantPanel.tsx:119 | 0 | – | Anbieter abgemeldet | (`assistant.state.opencode.signedOut` „Bei OpenCode nicht angemeldet“ existiert, wird hier nicht gezeigt) | Zustand fehlt: Karte gibt `null` | Karte mit „Anbieter verbinden …“ | A15a |
| AS-022 | Lokales Modell wird gesucht | Ladezustand | assistant/AssistantPanel.tsx:122 | 0 | bedingt | – | `assistant.state.local.checking` „Suche Ollama“ / „Looking for Ollama“ | Veraltet: es werden auch LM Studio, llama.cpp, vLLM, Strata gesucht | „Suche lokales Modell“ / „Looking for a local model“ | A19b |
| AS-023 | Kein lokales Modell, Titel | Überschrift | assistant/AssistantPanel.tsx:125 | 0 | bedingt | – | `assistant.local.unavailableTitle` „Kein lokales Modell bereit“ / „No local model ready“ | – | – | |
| AS-024 | Kein lokales Modell, Text | Text | assistant/AssistantPanel.tsx:125 | 0 | bedingt | – | `assistant.state.local.unavailable` „Kein nutzbares lokales Modell“ / „No usable local model“ (oder `detail`) | Wiederholt nur den Titel; kein Weg in Einstellungen › Assistent | Knopf „Einstellungen öffnen“ + was zu tun ist | A15a |
| AS-025 | ChatGPT wartet, Titel | Überschrift | assistant/AssistantPanel.tsx:136 | 0 | bedingt (`checking`) | Anmeldung im Browser | `assistant.chatgpt.waiting` „Warte auf die Anmeldung in deinem Browser“ / „Waiting for the sign-in in your browser“ | Gilt für jeden `checking`-Zustand, auch beim reinen Prüfen ohne offenes Browserfenster (prüfen) | `checking` und „wartet auf Browser“ trennen | |
| AS-026 | ChatGPT wartet, Text | Text | assistant/AssistantPanel.tsx:136 | 0 | bedingt | – | `assistant.chatgpt.waitingBody` „Schließe die Anmeldung im geöffneten Browserfenster ab. …“ / „Finish the sign-in in the browser window that opened. …“ | – | – | |
| AS-027 | Anmeldung neu starten | Knopf | assistant/AssistantPanel.tsx:137 | 0 | bedingt | Anmeldung hängt | `assistant.chatgpt.restart` „Anmeldung neu starten“ / „Start sign-in again“ | – | – | |
| AS-028 | ChatGPT abgemeldet, Titel | Überschrift | assistant/AssistantPanel.tsx:151 | 0 | bedingt | – | `assistant.chatgpt.signedOutTitle` „Deinen ChatGPT-Plan nutzen“ / „Use your ChatGPT plan“ | – | – | |
| AS-029 | ChatGPT abgemeldet, Text | Text | assistant/AssistantPanel.tsx:152 | 0 | bedingt | – | `assistant.chatgpt.signedOutBody` „Melde dich mit deinem ChatGPT-Konto an. …“ / „Sign in with your ChatGPT account. …“ | – | – | |
| AS-030 | ChatGPT-Plan nicht freigegeben, Titel | Überschrift | assistant/AssistantPanel.tsx:151 | 0 | bedingt | – | `assistant.chatgpt.planDisabledTitle` „ChatGPT-Plan ist nicht freigegeben“ / „ChatGPT plan usage is not allowed“ | Ohne `detail` folgt der Anmeldetext, der das Problem nicht erklärt | Eigenen Text: wo der Plan freigegeben wird | A15a |
| AS-031 | Weiter mit ChatGPT | Knopf | assistant/AssistantPanel.tsx:154 | 0 | bedingt | anmelden | `assistant.chatgpt.continue` „Weiter mit ChatGPT“ / „Continue with ChatGPT“ | Auch bei „Plan nicht freigegeben“ angeboten, wo erneutes Anmelden nicht hilft; gleicher Text wie `assistant.failed.useChatgpt` (andere Wirkung) | Bei `unavailable` „Erneut prüfen“ statt Anmelden | A15a |
| AS-032 | Claude Code wird gesucht | Ladezustand | assistant/AssistantPanel.tsx:167 | 0 | bedingt | – | `assistant.state.claude-code.checking` „Claude Code wird gesucht“ / „Looking for Claude Code“ | – | – | |
| AS-033 | Claude Code fehlt, Titel | Überschrift | assistant/AssistantPanel.tsx:170 | 0 | bedingt | – | `assistant.notInstalledTitle` „Claude Code ist nicht installiert“ / „Claude Code is not installed“ | – | – | |
| AS-034 | Claude Code fehlt, Text | Text | assistant/AssistantPanel.tsx:170 | 0 | bedingt | – | `assistant.notInstalledBody` „PartBuddy nutzt dein eigenes Claude Code mit deinem Claude-Abo. Installiere Claude Code von Anthropic und suche dann erneut.“ / „… then look again.“ | Kein Download-Link; „suche erneut“ ≠ Knopf „Erneut prüfen“ | Knopf „Anleitung öffnen“; Text „prüfe dann erneut“ | A15a |
| AS-035 | Bei Claude Code anmelden, Titel | Überschrift | assistant/AssistantPanel.tsx:177 | 0 | bedingt | – | `assistant.signedOutTitle` „Bei Claude Code anmelden“ / „Sign in to Claude Code“ | – | – | |
| AS-036 | Anmelden, Text | Text | assistant/AssistantPanel.tsx:177 | 0 | bedingt | – | `assistant.signedOutBody` „Claude Code öffnet Anthropics Anmeldeseite in deinem Browser. PartBuddy sieht deine Kontodaten nie.“ / „…“ | – | – | |
| AS-037 | Mit Claude anmelden | Knopf | assistant/AssistantPanel.tsx:178 | 0 | bedingt | – | `assistant.signIn` „Mit Claude anmelden“ / „Sign in with Claude“ | Kein Wartezustand nach Klick | `isPending` bis Rückmeldung | |
| AS-038 | Kein Abo, Titel | Überschrift | assistant/AssistantPanel.tsx:192 | 0 | bedingt (API-Key statt Abo) | – | `assistant.needsSubscriptionTitle` „Claude Code mit deinem Claude-Abo anmelden“ / „Sign in to Claude Code with your Claude subscription“ | – | – | |
| AS-039 | Kein Abo, Text | Text | assistant/AssistantPanel.tsx:192 | 0 | bedingt | – | `assistant.needsSubscriptionBody` „Claude Code ist mit einem API-Key angemeldet, … Du kannst den API-Key auch bewusst freigeben.“ / „…“ | Drei Sätze, wird auf 4 Zeilen gekappt | Kürzen auf zwei Sätze | |
| AS-040 | Mit Claude anmelden (kein Abo) | Knopf | assistant/AssistantPanel.tsx:193 | 0 | bedingt | – | `assistant.signIn` (wie AS-037) | – | – | |
| AS-041 | API-Key freigeben | Knopf | assistant/AssistantPanel.tsx:202 | 0 | bedingt | Kosten bewusst annehmen | `assistant.allowApiBilling` „Trotzdem mit API-Key nutzen (getrennt abgerechnet)“ / „Use the API key anyway (billed separately)“ | Kostenwirksam ohne Bestätigung; gleichrangig neben „Erneut prüfen“ | Als quiet-Knopf am Ende mit Rückfrage | A15a |
| AS-042 | Claude Code startet nicht, Titel | Überschrift | assistant/AssistantPanel.tsx:214 | 0 | bedingt | – | `assistant.unavailableTitle` „Claude Code ließ sich nicht starten“ / „Claude Code could not be started“ | – | – | |
| AS-043 | Claude Code startet nicht, Text | Text | assistant/AssistantPanel.tsx:214 | 0 | bedingt | – | `assistant.unavailableBody` „Details: {detail}“ / „Details: {detail}“ | Nur Rohtext, keine Erklärung, kein Log-Knopf | Satz + „Logdatei zeigen“ wie Fehlerkarte | A15a |

## Assistent – Leerer Chat

| ID | Element | Art | Ort | Tiefe | Sichtbar | Gebraucht wenn | Text de / en | Problem | Vorschlag | PR |
|---|---|---|---|---|---|---|---|---|---|---|
| AS-044 | Titel neues Teil | Überschrift | assistant/AssistantPanel.tsx:798 | 0 | bedingt (Chat leer, kein Teil) | Einstieg | `assistant.start.title` „Was soll entstehen?“ / „What shall we make?“ | – | – | |
| AS-045 | Titel vorhandenes Teil | Überschrift | assistant/AssistantPanel.tsx:798 | 0 | bedingt (Teil hat Körper) | Einstieg | `assistant.start.titleShaped` „Was soll anders werden?“ / „What should change?“ | – | – | |
| AS-046 | Einleitung neues Teil | Text | assistant/AssistantPanel.tsx:800 | 0 | bedingt | – | `assistant.empty` „Beschreibe, was entstehen soll – der Assistent baut es Schritt für Schritt in der 3D-Ansicht.“ / „Describe what you need – …“ | Fast gleich wie `home.emptyBody`, dort „Beschreib“ – Imperativ uneinheitlich | Eine Form („Beschreib“) | A19b |
| AS-047 | Einleitung vorhandenes Teil | Text | assistant/AssistantPanel.tsx:800 | 0 | bedingt | – | `assistant.emptyShaped` „Ändere links einen Wert oder sag hier, was anders sein soll. …“ / „Change a value on the left, or say here …“ | – | – | |
| AS-048 | Beispiel Wandhalter | Knopf | assistant/AssistantPanel.tsx:802 | 0 | bedingt (neues Teil) | Einstieg | `assistant.examples.holder` „Ein Wandhalter für einen Akkuschrauber: …“ / „A wall holder for a cordless drill: …“ | – | – | |
| AS-049 | Beispiel Gehäuse | Knopf | assistant/AssistantPanel.tsx:802 | 0 | bedingt | – | `assistant.examples.housing` „Ein Gehäuse 80 × 50 × 30 mm für eine Platine, …“ / „A housing 80 × 50 × 30 mm …“ | – | – | |
| AS-050 | Beispiel Foto | Knopf | assistant/AssistantPanel.tsx:802 | 0 | bedingt | – | `assistant.examples.photo` „Ein Ersatz-Drehknopf, der auf die Achse auf meinem Foto passt“ / „A replacement knob that fits the shaft on my photo“ | Füllt nur Text, öffnet nicht den Foto-Dialog | Beim Einfügen gleich Foto-Auswahl anbieten | |
| AS-051 | Beispiel Maß ändern | Knopf | assistant/AssistantPanel.tsx:802 | 0 | bedingt (Teil mit Parametern) | – | `assistant.examples.size` „Setze {name} auf {value} mm“ / „Set {name} to {value} mm“ | Wert = 1,2 × gerundet, wirkt beliebig; erscheint verzögert (kein Ladezustand) | Runder Zielwert; Platz reservieren | A15a |
| AS-052 | Beispiel Kanten runden | Knopf | assistant/AssistantPanel.tsx:802 | 0 | bedingt (Teil hat Körper) | – | `assistant.examples.round` „Runde die Außenkanten mit 2 mm ab“ / „Round the outer edges by 2 mm“ | – | – | |
| AS-053 | Hinweis unter Beispielen | Text | assistant/AssistantPanel.tsx:815 | 0 | bedingt | – | `assistant.examples.hint` „Ein Beispiel landet im Eingabefeld, damit du es vorher anpassen kannst. Eine Skizze oder ein Foto kann mitgehen.“ / „…“ | – | – | |

## Assistent – Nutzernachricht

| ID | Element | Art | Ort | Tiefe | Sichtbar | Gebraucht wenn | Text de / en | Problem | Vorschlag | PR |
|---|---|---|---|---|---|---|---|---|---|---|
| AS-054 | Auswahlzeile (gezählt) | Text | assistant/AssistantPanel.tsx:265 | 0 | bedingt | – | `assistant.selected.line` „Auswahl: {what} · {bodies}“ / „Selected: {what} · {bodies}“ | – | – | |
| AS-055 | Zähler Flächen | Text | assistant/AssistantPanel.tsx:225 | 0 | bedingt | – | `assistant.selected.faces` „{count} Fläche/Flächen“ / „face/faces“ | – | – | |
| AS-056 | Zähler Kanten | Text | assistant/AssistantPanel.tsx:226 | 0 | bedingt | – | `assistant.selected.edges` „Kante/Kanten“ / „edge/edges“ | – | – | |
| AS-057 | Zähler Ecken | Text | assistant/AssistantPanel.tsx:227 | 0 | bedingt | – | `assistant.selected.vertices` „Ecke/Ecken“ / „vertex/vertices“ | – | – | |
| AS-058 | Auswahlzeile (alt) | Text | assistant/AssistantPanel.tsx:265 | 0 | bedingt (ohne Zähldaten) | – | `assistant.withSelection` „Mit Auswahl {face}“ / „With selection {face}“ | Interne Namen sichtbar | – | |
| AS-059 | Tooltip Auswahlnamen | Tooltip | assistant/AssistantPanel.tsx:263 | 0 | bei Hover | genaue Namen | (Rohnamen) | Nativer `title`, nicht per Tastatur | `Tip` an fokussierbarem Element | A3 |
| AS-060 | „Mit Skizze“ | Text | assistant/AssistantPanel.tsx:271 | 0 | bedingt | – | `assistant.sketch.sent` „Mit Skizze“ / „With a sketch“ | – | – | |
| AS-061 | „Mit SVG-Zeichnung“ | Text | assistant/AssistantPanel.tsx:277 | 0 | bedingt | – | `assistant.drawing.sent` „Mit SVG-Zeichnung“ / „With SVG drawing“ | – | – | |
| AS-062 | „Mit Foto“ | Text | assistant/AssistantPanel.tsx:283 | 0 | bedingt | – | `assistant.photo.sent` „Mit Foto / Mit # Fotos“ / „With a photo / With # photos“ | – | – | |
| AS-063 | Vorschaubild Skizze | Knopf | assistant/AssistantPanel.tsx:290 | 0 | bedingt | Skizze wieder öffnen | `assistant.sketch.reopen` „Diese Skizze wieder öffnen“ / „Open this sketch again“ | Kein Tooltip | `Tip` mit gleichem Text | A3 |
| AS-064 | Vorschaubild Foto | Knopf | assistant/AssistantPanel.tsx:290 | 0 | bedingt | Foto groß | `assistant.photo.show` „Foto groß zeigen“ / „Show the photo large“ | Kein Tooltip; `h-[5rem]` Einzelwert | Token + `Tip` | A3 |
| AS-065 | Nachrichtenblase | Text | assistant/AssistantPanel.tsx:316 | 0 | sichtbar | – | (Nutzertext) | `max-w-[85%]`, `ml-6` Einzelwerte | Token für Blasenbreite | |

## Assistent – Antwort, Markdown, Nachrichtenaktionen

| ID | Element | Art | Ort | Tiefe | Sichtbar | Gebraucht wenn | Text de / en | Problem | Vorschlag | PR |
|---|---|---|---|---|---|---|---|---|---|---|
| AS-066 | Antworttext | Text | assistant/Answer.tsx:31 | 0 | sichtbar | – | (Modelltext) | Ältere Antworten in `text-muted` und gekappt – Inhalt wirkt deaktiviert | Volle Farbe, nur kappen | A15a |
| AS-067 | Mehr anzeigen | Knopf | assistant/Answer.tsx:41 | 0 | bedingt (ältere, lange Antwort) | ganze Antwort lesen | `assistant.showMore` „Mehr anzeigen“ / „Show more“ | Link-Text 12 px, Zielhöhe unter 24 px | `min-h-control-sm` | A15a |
| AS-068 | Weniger anzeigen | Knopf | assistant/Answer.tsx:48 | 1 | bedingt (aufgeklappt) | – | `assistant.showLess` „Weniger anzeigen“ / „Show less“ | wie AS-067 | wie AS-067 | A15a |
| AS-069 | Code kopieren | Icon-Knopf | assistant/Markdown.tsx:68 | 0 | bedingt (Codeblock) | – | `assistant.message.copyCode` „Code kopieren“ / „Copy code“ | Streamdown-Knopf, Fokus/Tooltip nicht im Haus-Stil (prüfen) | Im Foto prüfen | |
| AS-070 | Code kopiert | Text | assistant/Markdown.tsx:68 | 0 | bedingt | – | `assistant.message.copied` „Kopiert“ / „Copied“ | – | – | |
| AS-071 | Tabellenregion | Fokus | assistant/Markdown.tsx:51 | 0 | bedingt (Tabelle) | breite Tabelle scrollen | `assistant.message.table` „Tabelle“ / „Table“ | Fokusring der Region nicht im Haus-Stil (prüfen) | – | |
| AS-072 | Links in Antworten | Text | assistant/Markdown.tsx:70 | 0 | bedingt | Quelle öffnen | – | Kein Extern-Symbol, obwohl im Browser geöffnet | Extern-Icon wie SourceCard | A15a |
| AS-073 | Aktionsleiste | Karte | assistant/MessageActions.tsx:42 | 0 | bei Hover / Fokus | – | `assistant.message.actions` „Aktionen zur Nachricht“ / „Message actions“ | Über Antworten absolut oben rechts, deckt die erste Zeile (`Answer.tsx:53`) | Leiste rechts außerhalb des Textflusses oder unter der Antwort | A15a |
| AS-074 | Kopieren | Icon-Knopf | assistant/MessageActions.tsx:48 | 0 | bei Hover / Fokus | Text übernehmen | `assistant.message.copy` „Kopieren“ / „Copy“ | Kopierfehler nur in der Konsole | Toast bei Fehler | A15a |
| AS-075 | Kopiert | Tooltip | assistant/MessageActions.tsx:48 | 0 | bedingt (1,5 s) | – | `assistant.message.copied` „Kopiert“ / „Copied“ | – | – | |
| AS-076 | Erneut senden | Icon-Knopf | assistant/MessageActions.tsx:52 | 0 | bei Hover / Fokus (nur eigene) | gleiche Frage nochmal | `assistant.message.resend` „Erneut senden“ / „Ask again“ | de/en ungleich; gleicher Text wie `failed.retry`; deaktiviert ohne Grund; Anhänge gehen nicht mit | „Nochmal fragen“ / „Ask again“; Hinweis „nur Text“ | A3, A15a |

## Assistent – Fehlerkarte

| ID | Element | Art | Ort | Tiefe | Sichtbar | Gebraucht wenn | Text de / en | Problem | Vorschlag | PR |
|---|---|---|---|---|---|---|---|---|---|---|
| AS-077 | Titel | Überschrift | assistant/AssistantPanel.tsx:426 | 0 | bedingt (Runde gescheitert) | – | `assistant.failed.title` „Die Antwort ist gescheitert.“ / „The answer failed.“ | Hart im Ton | „Die Antwort kam nicht zustande.“ | A15a |
| AS-078 | Grund: Fehler | Text | assistant/AssistantPanel.tsx:428 | 0 | bedingt | – | `assistant.failed.reason.failed` „Der Assistent hat mit einem Fehler aufgehört.“ / „The assistant stopped with an error.“ | – | – | |
| AS-079 | Grund: Fehler während Arbeit | Text | assistant/AssistantPanel.tsx:428 | 0 | bedingt | – | `assistant.failed.reason.error_during_execution` „Ein Fehler hat den Assistenten mitten in der Arbeit gestoppt.“ / „…“ | – | – | |
| AS-080 | Grund: zu viele Schritte | Text | assistant/AssistantPanel.tsx:428 | 0 | bedingt | – | `assistant.failed.reason.error_max_turns` „Der Assistent hat zu viele Schritte gebraucht und aufgehört.“ / „…“ | Kein „Weiter“ wie bei `rounds` | „Weiter“ auch hier anbieten | A15a |
| AS-081 | Grund: Werkzeugrunden | Text | assistant/AssistantPanel.tsx:428 | 0 | bedingt | – | `assistant.failed.reason.rounds` „Der Assistent hat alle Werkzeugrunden dieser Antwort verbraucht …“ / „…“ | „Werkzeugrunden“ Fachjargon, zwei Sätze | „Der Assistent hat sein Schrittlimit erreicht; das Teil ist vielleicht unfertig.“ | A15a |
| AS-082 | Grund: abgemeldet | Text | assistant/AssistantPanel.tsx:428 | 0 | bedingt | – | `assistant.failed.reason.signedOut` „Die Anmeldung bei Claude Code ist abgelaufen. …“ / „…“ | Sagt „Claude Code“ auch auf dem ChatGPT-Weg | Weg-abhängig formulieren | A15a |
| AS-083 | Grund: offline | Text | assistant/AssistantPanel.tsx:428 | 0 | bedingt | – | `assistant.failed.reason.offline` „Keine Verbindung zum Assistenten – prüfe die Internetverbindung, dann sende erneut.“ / „…“ | – | – | |
| AS-084 | Grund: Kontingent mit Uhrzeit | Text | assistant/AssistantPanel.tsx:418 | 0 | bedingt | – | `assistant.failed.reason.limit` „Dein Kontingent bei Claude ist aufgebraucht – um {time} geht es weiter.“ / „Your Claude plan is used up – it continues at {time}.“ | „bei Claude“ auch für ChatGPT | Anbieter als Variable | A15a |
| AS-085 | Grund: Kontingent später | Text | assistant/AssistantPanel.tsx:418 | 0 | bedingt | – | `assistant.failed.reason.limitLater` „Dein Kontingent bei Claude ist aufgebraucht. Versuch es später erneut.“ / „…“ | wie AS-084 | wie AS-084 | A15a |
| AS-086 | Grund: sonstiges | Text | assistant/AssistantPanel.tsx:428 | 0 | bedingt | – | `assistant.failed.reason.other` „Der Assistent hat aufgehört, bevor er fertig war.“ / „…“ | – | – | |
| AS-087 | Grund: OpenCode Kontingent | Text | assistant/AssistantPanel.tsx:416 | 0 | bedingt | – | `assistant.opencode.limit` „Die freien Modelle oder das Kontingent des Anbieters sind aufgebraucht. Wähle im Chip …“ / „…“ | „Chip“ ist Entwicklerwort | „unten am Assistenten-Knopf“ | A15b |
| AS-088 | Grund: OpenCode abgemeldet | Text | assistant/AssistantPanel.tsx:416 | 0 | bedingt | – | `assistant.opencode.signedOut` „Der Anbieter dieses Modells verlangt eine Anmeldung …“ / „…“ | – | – | |
| AS-089 | Grund: OpenCode Modell | Text | assistant/AssistantPanel.tsx:416 | 0 | bedingt | – | `assistant.opencode.model` „Der Anbieter stellt dieses Modell mit deinem Plan nicht bereit …“ / „…“ | „im Chip“ wie AS-087 | wie AS-087 | A15b |
| AS-090 | Rohtext des Programms | Text | assistant/AssistantPanel.tsx:430 | 0 | bedingt | – | (Programmausgabe) | Bei 4 rem abgeschnitten, ohne „mehr“; `max-h-[4rem]` Einzelwert | Aufklappbar | A15a |
| AS-091 | Anmelden (in der Karte) | Knopf | assistant/AssistantPanel.tsx:436 | 0 | bedingt (`signedOut`) | – | `assistant.signIn` „Mit Claude anmelden“ / `assistant.opencode.connect` „Anbieter verbinden …“ | Bei ChatGPT-Weg steht „Mit Claude anmelden“ | Weg-abhängig | A15a |
| AS-092 | Mit ChatGPT weitermachen | Knopf | assistant/AssistantPanel.tsx:448 | 0 | bedingt (Kontingent, ChatGPT bereit) | Weg wechseln | `assistant.failed.useChatgpt` „Mit ChatGPT weitermachen“ / „Continue with ChatGPT“ | en gleich wie `chatgpt.continue` | – | A15a |
| AS-093 | Erneut senden | Knopf | assistant/AssistantPanel.tsx:460 | 0 | bedingt (letzte Runde, bereit, Kontingent frei) | – | `assistant.failed.retry` „Erneut senden“ / „Send again“ | Skizze/Foto gehen nicht mit (`:721`) – nicht gesagt | Hinweis „nur Text“ | |
| AS-094 | Weiter (nach Runden) | Knopf | assistant/AssistantPanel.tsx:462 | 0 | bedingt (`rounds`) | – | `assistant.failed.continue` „Weiter“ / „Continue“ | – | – | |
| AS-095 | Details kopieren | Knopf | assistant/AssistantPanel.tsx:466 | 0 | bedingt (Rohtext) | – | `assistant.failed.copy` „Details kopieren“ / „Copy details“ | „Kopiert“ bleibt für immer stehen | 1,5 s wie MessageActions | A15a |
| AS-096 | Logdatei zeigen | Knopf | assistant/AssistantPanel.tsx:480 | 0 | bedingt (jede Fehlerkarte) | – | `assistant.failed.openLog` „Logdatei zeigen“ / „Show log file“ | Auch bei offline/Anmeldung/Kontingent – Lärm | Nur bei unbekannten Gründen | A15a |

## Assistent – Arbeitsprotokoll

| ID | Element | Art | Ort | Tiefe | Sichtbar | Gebraucht wenn | Text de / en | Problem | Vorschlag | PR |
|---|---|---|---|---|---|---|---|---|---|---|
| AS-097 | Arbeitsgruppe aufklappen | Knopf | assistant/Fold.tsx:43 (WorkGroup.tsx:55) | 0 | bedingt | Schritte sehen | `assistant.work.steps` „{count} Schritt/Schritte“ / „step/steps“ | – | – | |
| AS-098 | Zähler Abfragen | Text | assistant/WorkGroup.tsx:63 | 0 | bedingt | – | `assistant.work.queries` „{count} Abfrage/Abfragen“ / „query/queries“ | – | – | |
| AS-099 | Neuester Schritt (live) | Text | assistant/WorkGroup.tsx:40 | 0 | bedingt (läuft) | – | (Schritttext `steps.*`) | – | – | |
| AS-100 | Badge aktueller Stand | Text | assistant/WorkGroup.tsx:66 | 0 | bedingt | – | `assistant.step.current` „aktueller Stand“ / „current state“ | – | – | |
| AS-101 | Abfragen aufklappen | Knopf | assistant/WorkGroup.tsx:17 | 0–1 | bedingt | – | `assistant.queries` „{count} Abfrage(n) an SolidCraft“ / „query/queries to SolidCraft“ | – | – | |
| AS-102 | Abfragen laufen | Ladezustand | assistant/WorkGroup.tsx:22 | 0 | bedingt | – | `assistant.queriesRunning` „… · läuft“ / „… · running“ | – | – | |
| AS-103 | Badge fehlgeschlagen | Text | assistant/WorkGroup.tsx:25 | 0 | bedingt | – | `assistant.queriesFailed` „{count} fehlgeschlagen“ / „{count} failed“ | – | – | |
| AS-104 | Schritt aufklappen | Knopf | assistant/StepCard.tsx:71 | 1 | bedingt | Details | `assistant.step.label` „Schritt: {text}“ / „Step: {text}“ (Name der Karte) | Klappt ohne Animation, anders als Fold | `Fold` nutzen | A15a |
| AS-105 | Icon „von dir“ | Icon | assistant/StepCard.tsx:81 | 1 | bedingt | – | `assistant.step.byYou` „Von dir“ / „By you“ | – | – | |
| AS-106 | Icon „Assistent“ | Icon | assistant/StepCard.tsx:83 | 1 | bedingt | – | `assistant.step.byAssistant` „Assistent“ / „Assistant“ | Funkel-Icon = auch Chat-Start/Kontextknopf „fragen“ – mehrdeutig | – | A15a |
| AS-107 | Schritttext | Text | assistant/StepCard.tsx:85 | 1 | sichtbar | – | (`steps.*`) + `assistant.step.more` „und # weitere“ / „and # more“ | Vollständiger Text nur im nativen `title` | – | |
| AS-108 | Badge aktueller Stand (Schritt) | Text | assistant/StepCard.tsx:89 | 1 | bedingt | – | `assistant.step.current` (wie AS-100) | – | – | |
| AS-109 | Zustand rückgängig | Text | assistant/StepCard.tsx:95 | 1 | bedingt | – | `assistant.step.state.undone` „rückgängig gemacht“ / „undone“ | – | – | |
| AS-110 | Zustand ersetzt | Text | assistant/StepCard.tsx:95 | 1 | bedingt | – | `assistant.step.state.discarded` „durch spätere Änderungen ersetzt“ / „replaced by later changes“ | Zusätzlich durchgestrichen – doppelt | – | A15a |
| AS-111 | Zurück zu diesem Stand | Icon-Knopf | assistant/StepCard.tsx:102 | 1 | bei Hover / Fokus | Stand wiederherstellen | `assistant.step.goTo` „Zurück zu diesem Stand“ / „Go back to this state“ | Deaktiviert (arbeitet/ohne SolidCraft) ohne Grund; kein Spinner beim Gehen | Sperrgrund + `isPending` | A3 |
| AS-112 | Diesen Stand wiederherstellen | Icon-Knopf | assistant/StepCard.tsx:103 | 1 | bei Hover / Fokus (Schritt rückgängig) | – | `assistant.step.restore` „Diesen Stand wiederherstellen“ / „Bring back this state“ | Gleiches Icon wie AS-111 bei anderer Bedeutung | Icon „Wiederherstellen“ | |
| AS-113 | Zurückgehen gescheitert | Toast | assistant/StepCard.tsx:50 | 1 | bedingt | – | `assistant.step.goToFailed` „PartBuddy konnte nicht zu diesem Stand zurück.“ / „…“ | Kein Grund, kein Weg weiter | Grund anhängen | A15a |
| AS-114 | Vorschau nach dem Schritt | Text | assistant/StepCard.tsx:114 | 2 | bedingt | – | (Bild, `alt=""`) | – | – | |
| AS-115 | Werkzeugdetails | Knopf | assistant/StepCard.tsx:129 | 2 | bedingt | – | `assistant.step.details` „Werkzeugdetails / Werkzeugdetails (#)“ / „Tool details …“ | – | – | |
| AS-116 | Werkzeugname | Text | assistant/ToolCall.tsx:37 | 2 | sichtbar | – | (roh, z. B. „execute“) | Englischer interner Name | Lesbaren Namen je Werkzeug | A15a |
| AS-117 | Werkzeug läuft | Ladezustand | assistant/ToolCall.tsx:29 | 2 | bedingt | – | `assistant.tool.running` „läuft“ / „running“ | – | – | |
| AS-118 | Werkzeug fertig | Text | assistant/ToolCall.tsx:31 | 2 | bedingt | – | `assistant.tool.done` „fertig“ / „done“ | – | – | |
| AS-119 | Werkzeug fehlgeschlagen | Fehlerzustand | assistant/ToolCall.tsx:32 | 2 | bedingt | – | `assistant.tool.failed` „fehlgeschlagen“ / „failed“ | – | – | |
| AS-120 | Werkzeug abgelehnt | Text | assistant/ToolCall.tsx:27 | 0 | bedingt (steht allein im Chat) | – | `assistant.tool.denied` „von PartBuddy abgelehnt“ / „refused by PartBuddy“ | – | – | |
| AS-121 | Rohdaten aufklappen | Knopf | assistant/ToolCall.tsx:44 | 3 | bedingt (JSON) | Fehlersuche | `assistant.tool.details` „Details“ / „Details“ | Natives `<summary>` ohne Hausfokusring, `cursor-default` | `Fold` oder `focus-visible:focus-ring` | A15a |

## Assistent – Rückfrage- und Plankarte

| ID | Element | Art | Ort | Tiefe | Sichtbar | Gebraucht wenn | Text de / en | Problem | Vorschlag | PR |
|---|---|---|---|---|---|---|---|---|---|---|
| AS-122 | Kopf Plan | Überschrift | assistant/QuestionCard.tsx:54 | 0 | bedingt | – | `assistant.planCard.title` „Plan“ / „Plan“ | – | – | |
| AS-123 | Bauen | Knopf | assistant/QuestionCard.tsx:64 | 0 | bedingt (offen) | Plan freigeben | `assistant.planCard.go` „Bauen“ / „Build“ | Deaktiviert ohne Grund (arbeitet / SolidCraft fehlt) | Grund unter den Knöpfen | A3, A15a |
| AS-124 | Ändern | Knopf | assistant/QuestionCard.tsx:74 | 0 | bedingt | Plan anpassen | `assistant.planCard.change` „Ändern“ / „Change“ | wie AS-123 | – | A15a |
| AS-125 | Abbrechen (Plan) | Knopf | assistant/QuestionCard.tsx:79 | 0 | bedingt | nicht bauen | `assistant.planCard.cancel` „Abbrechen“ / „Cancel“ | Klingt nach „Karte schließen“, sendet aber eine Nachricht | „Nicht bauen“ / „Don’t build“ | A15a |
| AS-126 | Gesendeter Text „Bauen“ | Text | assistant/QuestionCard.tsx:68 | 0 | als Nutzernachricht | – | `assistant.planCard.goMessage` „Los, bau es so.“ / „Go ahead, build it like this.“ | – | – | |
| AS-127 | Gesendeter Text „Abbrechen“ | Text | assistant/QuestionCard.tsx:83 | 0 | als Nutzernachricht | – | `assistant.planCard.cancelMessage` „Abbrechen, bitte nicht bauen.“ / „Cancel, please do not build it.“ | – | – | |
| AS-128 | Entwurf „Ändern“ | Text | assistant/AssistantPanel.tsx:739 | 0 | im Eingabefeld | – | `assistant.planCard.changeDraft` „Ändere den Plan: “ / „Change the plan: “ | – | – | |
| AS-129 | Ergebnis freigegeben | Text | assistant/QuestionCard.tsx:91 | 0 | bedingt (arbeitet) | – | `assistant.planCard.outcome.go` „Freigegeben, der Assistent baut“ / „Approved, the assistant builds it“ | – | – | |
| AS-130 | Ergebnis gebaut | Text | assistant/QuestionCard.tsx:91 | 0 | bedingt | – | `assistant.planCard.outcome.built` „Gebaut“ / „Built“ | – | – | |
| AS-131 | Ergebnis abgebrochen | Text | assistant/QuestionCard.tsx:91 | 0 | bedingt | – | `assistant.planCard.outcome.cancel` „Abgebrochen“ / „Cancelled“ | – | – | |
| AS-132 | Ergebnis Änderung | Text | assistant/QuestionCard.tsx:91 | 0 | bedingt | – | `assistant.planCard.outcome.change` „Änderung gewünscht“ / „Change requested“ | – | – | |
| AS-133 | Kopf Rückfrage | Überschrift | assistant/QuestionCard.tsx:139 | 0 | bedingt | – | `assistant.question.title` „Rückfrage(n) des Assistenten“ / „Question(s) from the assistant“ | – | – | |
| AS-134 | Hinweis Mehrfachwahl | Text | assistant/QuestionCard.tsx:151 | 0 | bedingt | – | `assistant.question.several` „eine oder mehrere wählen“ / „pick one or more“ | – | – | |
| AS-135 | Option (Radio/Checkbox) | Auswahl | assistant/QuestionCard.tsx:162, :188 | 0 | bedingt | – | (Text vom Modell) | – | – | A6 |
| AS-136 | Badge Empfehlung | Text | assistant/QuestionCard.tsx:107 | 0 | bedingt | – | `assistant.question.recommended` „Empfehlung“ / „Recommended“ | – | – | A15a |
| AS-137 | Andere Antwort | Feld | assistant/QuestionCard.tsx:198 | 0 | bedingt (offen) | – | `assistant.question.other` „Andere Antwort auf {question}“ / „Other answer to {question}“ | – | – | A6 |
| AS-138 | Platzhalter andere Antwort | Text | assistant/QuestionCard.tsx:207 | 0 | bedingt | – | `assistant.question.otherPlaceholder` „Andere Antwort …“ / „Other answer …“ | – | – | |
| AS-139 | Antworten | Knopf | assistant/QuestionCard.tsx:217 | 0 | bedingt (offen) | Antworten senden | `assistant.question.send` „Antworten“ / „Answer“ | Deaktiviert bei „nicht bereit“ ohne Grund; kein Fehler, wenn Senden scheitert | Grund + Fehlerzustand | A3, A15a |
| AS-140 | Unvollständig | Text | assistant/QuestionCard.tsx:227 | 0 | bedingt | – | `assistant.question.incomplete` „Jede Frage braucht eine Antwort.“ / „Every question needs an answer.“ | – | – | |
| AS-141 | Gewählte Antwort | Text | assistant/QuestionCard.tsx:156 | 0 | bedingt (beantwortet) | – | „→ …“ | – | – | |
| AS-142 | Beantwortet | Text | assistant/QuestionCard.tsx:230 | 0 | bedingt | – | `assistant.question.answered` „Im Chat beantwortet“ / „Answered in the chat“ | Irreführend bei Antwort über die Karte | „Beantwortet“ / „Answered“ | A15a |

## Assistent – Abschlussprüfung und Quellen

| ID | Element | Art | Ort | Tiefe | Sichtbar | Gebraucht wenn | Text de / en | Problem | Vorschlag | PR |
|---|---|---|---|---|---|---|---|---|---|---|
| AS-143 | Geprüft mit Ansichten | Knopf | assistant/ReviewLine.tsx:45 | 0 | bedingt | Prüfbilder sehen | `assistant.review.views` „Geprüft: {views}“ / „Checked: {views}“ | – | – | |
| AS-144 | Ansicht vorn (Wort) | Text | assistant/ReviewLine.tsx:32 | 0 | bedingt | – | `assistant.review.view.front` „vorn“ / „front“ | – | – | |
| AS-145 | Ansicht oben (Wort) | Text | assistant/ReviewLine.tsx:32 | 0 | bedingt | – | `assistant.review.view.top` „oben“ / „top“ | – | – | |
| AS-146 | Ansicht schräg (Wort) | Text | assistant/ReviewLine.tsx:32 | 0 | bedingt | – | `assistant.review.view.iso` „schräg“ / „angled“ | – | – | |
| AS-147 | Prüfbild vorn | Knopf | assistant/ReviewLine.tsx:50 | 1 | bedingt | groß zeigen | `assistant.review.picture.front` „Ansicht von vorn“ / „View from the front“ | Kein Tooltip | `Tip` | A3 |
| AS-148 | Prüfbild oben | Knopf | assistant/ReviewLine.tsx:50 | 1 | bedingt | – | `assistant.review.picture.top` „Ansicht von oben“ / „View from above“ | wie AS-147 | – | |
| AS-149 | Prüfbild schräg | Knopf | assistant/ReviewLine.tsx:50 | 1 | bedingt | – | `assistant.review.picture.iso` „Schräge Ansicht“ / „View at an angle“ | wie AS-147 | – | |
| AS-150 | Geprüft ohne Bilder | Text | assistant/ReviewLine.tsx:33 | 0 | bedingt | – | `assistant.review.text` „Geprüft: Ansicht, Druckprüfung und Checkliste“ / „…“ | – | – | |
| AS-151 | Bilder fehlgeschlagen | Text | assistant/ReviewLine.tsx:33 | 0 | bedingt | – | `assistant.review.noPictures` „Geprüft ohne Bilder (Ansichten nicht gerendert)“ / „…“ | „gerendert“ Fachwort | „Ansichten ließen sich nicht erzeugen“ | A15a |
| AS-152 | Zurückgeschickt | Text | assistant/ReviewLine.tsx:23 | 0 | bedingt | – | `assistant.review.sentBack` „Einmal zur Abschlussprüfung zurückgeschickt“ / „…“ | – | – | |
| AS-153 | Ohne Prüfung beendet | Text | assistant/ReviewLine.tsx:23 | 0 | bedingt | – | `assistant.review.skipped` „Ohne Abschlussprüfung beendet“ / „Ended without the final review“ | – | – | |
| AS-154 | Gesucht | Text | assistant/SourceCard.tsx:29 | 0 | bedingt (Recherche) | – | `assistant.source.search` „Gesucht: {query}“ / „Searched: {query}“ | – | – | |
| AS-155 | Suchtreffer-Link | Knopf | assistant/SourceCard.tsx:35 | 0 | bedingt | Quelle öffnen | (Seitentitel) | Kein Extern-Icon (Seitenlink hat eins); URL nur im nativen `title` | Icon angleichen | A3, A15a |
| AS-156 | Gelesen | Text | assistant/SourceCard.tsx:50 | 0 | bedingt | – | `assistant.source.page` „Gelesen“ / „Read“ | en mehrdeutig (Imperativ) | „Read page“ | A15a |
| AS-157 | Seitenlink | Knopf | assistant/SourceCard.tsx:51 | 0 | bedingt | – | (Titel oder Host) | – | – | |

## Assistent – Wartende Nachricht

| ID | Element | Art | Ort | Tiefe | Sichtbar | Gebraucht wenn | Text de / en | Problem | Vorschlag | PR |
|---|---|---|---|---|---|---|---|---|---|---|
| AS-158 | Wartet | Text | assistant/AssistantPanel.tsx:835 | 0 | bedingt | – | `assistant.queued.title` „Wartet, bis der Assistent fertig ist“ / „Waits until the assistant is done“ | Anhänge der wartenden Nachricht unsichtbar | Vorschaubilder zeigen | A15a |
| AS-159 | Wird gestoppt | Text | assistant/AssistantPanel.tsx:835 | 0 | bedingt | – | `assistant.queued.stopping` „Lauf wird gestoppt, dann geht sie raus …“ / „Stopping the run, then it goes …“ | „Lauf“, „geht raus“ umgangssprachlich/Jargon | „Antwort wird gestoppt, dann wird gesendet …“ | A15a |
| AS-160 | Verwerfen | Knopf | assistant/AssistantPanel.tsx:839 | 0 | bedingt | – | `assistant.queued.drop` „Verwerfen“ / „Discard“ | Kein Rückgängig | Text zurück ins Eingabefeld statt löschen | A15a |
| AS-161 | Jetzt senden | Knopf | assistant/AssistantPanel.tsx:849 | 0 | bedingt | – | `assistant.queued.now` „Jetzt senden“ / „Send now“ | Stoppt die laufende Antwort, ohne das zu sagen | Tooltip „Stoppt die laufende Antwort“ | A15a |

## Assistent – Eingabe (Composer)

| ID | Element | Art | Ort | Tiefe | Sichtbar | Gebraucht wenn | Text de / en | Problem | Vorschlag | PR |
|---|---|---|---|---|---|---|---|---|---|---|
| AS-162 | Offline-Zeile | Fehlerzustand | assistant/AssistantPanel.tsx:896 | 0 | bedingt (offline) | – | `assistant.offline` „Keine Internetverbindung. Der Assistent antwortet erst wieder, wenn du online bist.“ / „…“ | Auch beim lokalen Modell, das kein Internet braucht | Nur bei Cloud-Wegen | A15b |
| AS-163 | SolidCraft fehlt | Text | assistant/AssistantPanel.tsx:902 | 0 | bedingt | – | `assistant.needsSolidCraft` „Verbinde zuerst SolidCraft; der Assistent arbeitet am offenen Teil.“ / „…“ | Kein Knopf | „SolidCraft starten“ daneben | W3 (Textaktion „SolidCraft starten“) |
| AS-164 | Kontingent fast voll | Text | assistant/AssistantPanel.tsx:909 | 0 | bedingt (≥ 80 %) | – | `assistant.usage.high` „{window}: {used} des Kontingents verbraucht. Ein leichteres Modell fürs Bauen (am Modell-Chip) schont den Rest.“ / „…“ | Zwei Sätze in einer Statuszeile; „Modell-Chip“ heißt sonst Assistent | Erster Satz + Link „Modell wählen“ | A15b |
| AS-165 | Fenstername 5 Std. | Text | assistant/AssistantPanel.tsx:909 | 0 | bedingt | – | `assistant.usage.windows.five_hour` „5 Std.“ / „5 hours“ | – | – | |
| AS-166 | Fenstername Woche | Text | assistant/AssistantPanel.tsx:909 | 0 | bedingt | – | `assistant.usage.windows.seven_day` „Woche“ / „week“ | en klein am Satzanfang („week: 85 % …“) | „Week“ | A15b |
| AS-167 | Fenstername Woche Opus | Text | assistant/AssistantPanel.tsx:909 | 0 | bedingt | – | `assistant.usage.windows.seven_day_opus` „Woche Opus“ / „week Opus“ | wie AS-166 | – | A15b |
| AS-168 | Fenstername Woche Sonnet | Text | assistant/AssistantPanel.tsx:909 | 0 | bedingt | – | `assistant.usage.windows.seven_day_sonnet` „Woche Sonnet“ / „week Sonnet“ | wie AS-166 | – | A15b |
| AS-169 | Eingabekarte | Karte | assistant/AssistantPanel.tsx:921 | 0 | sichtbar | – | – | Fokus nur als Randfarbe, kein Fokusring | `has-[textarea:focus-visible]:focus-ring` | A15b |
| AS-170 | Mehrfachauswahl, Kopf | Text | assistant/AssistantPanel.tsx:928 | 0 | bedingt (> 1) | – | `assistant.selectionsGoWith` „{count} Elemente gehen mit:“ / „{count} elements go with the message:“ | – | – | |
| AS-171 | Auswahl-Chip | Text | assistant/AssistantPanel.tsx:931 | 0 | bedingt | – | (Name, nativer `title`) | – | – | A15b |
| AS-172 | Aus Auswahl nehmen | Icon-Knopf | assistant/AssistantPanel.tsx:934 | 0 | bedingt | – | `assistant.removeSelection` „{name} aus der Auswahl nehmen“ / „Remove {name} from the selection“ | – | – | |
| AS-173 | Einzelauswahl geht mit | Text | assistant/AssistantPanel.tsx:951 | 0 | bedingt (1) | – | `assistant.selectionGoesWith` „Ausgewählte Fläche/Kante/Ecke geht mit: {name}“ / „Selected … goes with the message: {name}“ | Kein Entfernen-Knopf (anders als Mehrfachauswahl) | X wie AS-172 | A15b |
| AS-174 | Skizze bearbeiten | Knopf | assistant/AssistantPanel.tsx:959 | 0 | bedingt | – | `assistant.sketch.edit` „Skizze bearbeiten“ / „Edit the sketch“ | Kein Tooltip | `Tip` | A3 |
| AS-175 | Skizze (Chip) | Text | assistant/AssistantPanel.tsx:969 | 0 | bedingt | – | `assistant.sketch.button` „Skizze“ / „Sketch“ | – | – | |
| AS-176 | Tooltip Skizze geht mit | Tooltip | assistant/AssistantPanel.tsx:968 | 0 | bei Hover | – | `assistant.sketch.goesWith` „Die Skizze geht mit deiner Nachricht“ / „…“ | Nativer `title` | – | A3 |
| AS-177 | Skizze entfernen | Icon-Knopf | assistant/AssistantPanel.tsx:971 | 0 | bedingt | – | `assistant.sketch.remove` „Skizze entfernen“ / „Remove the sketch“ | – | – | |
| AS-178 | Foto groß zeigen (Chip) | Knopf | assistant/AssistantPanel.tsx:984 | 0 | bedingt | – | `assistant.photo.show` „Foto groß zeigen“ / „Show the photo large“ | Kein Tooltip | `Tip` | A3 |
| AS-179 | Fotoname | Text | assistant/AssistantPanel.tsx:995 | 0 | bedingt | – | Name · MB oder `assistant.photo.pasted` „Eingefügtes Bild“ / „Pasted picture“ | – | – | A15b |
| AS-180 | Tooltip Foto geht mit | Tooltip | assistant/AssistantPanel.tsx:993 | 0 | bei Hover | – | `assistant.photo.goesWith` „Das Foto geht mit deiner Nachricht“ / „…“ | Nativer `title` | – | A3 |
| AS-181 | Foto entfernen | Icon-Knopf | assistant/AssistantPanel.tsx:997 | 0 | bedingt | – | `assistant.photo.remove` „Foto entfernen“ / „Remove the photo“ | – | – | |
| AS-182 | Zeichnung groß zeigen | Knopf | assistant/AssistantPanel.tsx:1011 | 0 | bedingt (SVG) | – | `assistant.drawing.show` „Zeichnung groß zeigen“ / „Show the drawing large“ | Kein Tooltip | `Tip` | A3 |
| AS-183 | Zeichnungsname | Text | assistant/AssistantPanel.tsx:1021 | 0 | bedingt | – | Dateiname oder `assistant.drawing.pasted` „Eingefügte Zeichnung“ / „Pasted drawing“ | – | – | |
| AS-184 | Tooltip Zeichnung geht mit | Tooltip | assistant/AssistantPanel.tsx:1020 | 0 | bei Hover | – | `assistant.drawing.goesWith` „Die SVG-Zeichnung geht mit deiner Nachricht – ihre Konturen exakt, nicht nur als Bild“ / „…“ | Nativer `title` | – | A3 |
| AS-185 | Breite der Zeichnung | Feld | assistant/AssistantPanel.tsx:1024 | 0 | bedingt | Größe festlegen | `assistant.drawing.width` „Breite der Zeichnung“ / „Width of the drawing“ + `units.mmShort` „mm“ | Kein sichtbares Label; `w-[5.5rem]` Einzelwert | „B“-Präfix oder Tooltip | |
| AS-186 | Höhe der Zeichnung | Text | assistant/AssistantPanel.tsx:1039 | 0 | bedingt | – | `assistant.drawing.height` „{height} mm“ / „{height} mm“ | – | – | |
| AS-187 | Zeichnung entfernen | Icon-Knopf | assistant/AssistantPanel.tsx:1041 | 0 | bedingt | – | `assistant.drawing.remove` „Zeichnung entfernen“ / „Remove the drawing“ | – | – | |
| AS-188 | Hintergrund weggelassen | Text | assistant/AssistantPanel.tsx:1056 | 0 | bedingt | – | `drawingDetail.backdrop` „Hintergrund bzw. Rahmen um die Zeichnung weggelassen – er gehört nicht zum Logo.“ / „…“ | – | – | |
| AS-189 | Farben nicht lesbar | Text | assistant/AssistantPanel.tsx:1064 | 0 | bedingt | – | `drawingDetail.otherwise.colours` „… schwarz gebaut.“ / „… built black.“ | – | – | |
| AS-190 | Masken nicht angewandt | Text | assistant/AssistantPanel.tsx:1064 | 0 | bedingt | – | `drawingDetail.otherwise.clips` „… nicht angewandt: Was sie verdecken, wird mitgebaut.“ / „…“ | – | – | |
| AS-191 | Strichlinien durchgehend | Text | assistant/AssistantPanel.tsx:1064 | 0 | bedingt | – | `drawingDetail.otherwise.dashes` „… durchgehend gebaut.“ / „… built as one line.“ | – | – | |
| AS-192 | Innere Zeichnungen | Text | assistant/AssistantPanel.tsx:1064 | 0 | bedingt | – | `drawingDetail.otherwise.views` „… ohne eigenen Ausschnitt gebaut.“ / „… without its own view and clipping.“ | en sagt mehr als de | angleichen | |
| AS-193 | Nachricht | Feld | assistant/AssistantPanel.tsx:1081 | 0 | sichtbar (gesperrt, wenn nicht bereit) | – | `assistant.composer` „Nachricht an den Assistenten“ / „Message to the assistant“ | Gesperrt ohne Begründung am Feld, wenn die Hinweiskarte weit oben steht | – | A15b |
| AS-194 | Platzhalter | Text | assistant/AssistantPanel.tsx:1085 | 0 | bedingt (leer) | – | `assistant.placeholder` „Zum Beispiel: eine Platte 40 × 20 × 5 mm mit zwei 4-mm-Bohrungen“ / „…“ | Auch beim vorhandenen Teil „neues Teil“-Beispiel | Platzhalter wie Starttitel unterscheiden | A15b |
| AS-195 | Senden mit Eingabe | Kürzel | assistant/AssistantPanel.tsx:1105 | Kürzel | nur Kürzel | – | – | Umschalt+Eingabe für Zeilenumbruch nirgends genannt | Im Senden-Tooltip nennen | |
| AS-196 | Stoppen mit Esc | Kürzel | assistant/AssistantPanel.tsx:1108 | Kürzel | nur Kürzel (arbeitet) | – | – | – | – | A2 |
| AS-197 | Bild/SVG einfügen | Kürzel | assistant/AssistantPanel.tsx:1087 | Kürzel | nur Kürzel (Strg+V) | – | – | Geht auch während des Laufs, obwohl Foto-Knopf gesperrt | Verhalten angleichen | A15b |
| AS-198 | Lokale Befehle | Kürzel | assistant/localCommand.ts:40 | Kürzel | nur Eingabe („rückgängig“, „zeig oben“, „als stl exportieren“) | ohne Modellrunde | – | Läuft still: keine Zeile im Chat, nirgends dokumentiert | Kurze Bestätigungszeile im Chat | |
| AS-199 | Foto zu viele | Fehlerzustand | assistant/AssistantPanel.tsx:1118 | 0 | bedingt | – | `assistant.photo.tooMany` „Höchstens {count} Fotos je Nachricht; weitere wurden nicht angehängt.“ / „…“ | Bleibt stehen bis zur nächsten Aktion | – | |
| AS-200 | Foto unlesbar | Fehlerzustand | assistant/AssistantPanel.tsx:1118 | 0 | bedingt | – | `assistant.photo.failed` „Das Bild ließ sich nicht lesen. PNG, JPEG und WebP gehen.“ / „…“ | – | – | |
| AS-201 | SVG: leer | Fehlerzustand | assistant/AssistantPanel.tsx:1123 | 0 | bedingt | – | `blocks.logoProblems.empty` „Die Zeichnung hat weder gefüllte Flächen noch Linien. …“ / „…“ | – | – | |
| AS-202 | SVG: keine SVG | Fehlerzustand | assistant/AssistantPanel.tsx:1123 | 0 | bedingt | – | `blocks.logoProblems.notSvg` „Das ist keine SVG-Zeichnung.“ / „This is no SVG drawing.“ | en unidiomatisch | „This is not an SVG drawing.“ | A15b |
| AS-203 | SVG: zu groß | Fehlerzustand | assistant/AssistantPanel.tsx:1123 | 0 | bedingt | – | `blocks.logoProblems.tooBig` „Die Datei ist größer als 512 KB – …“ / „…“ | – | – | |
| AS-204 | SVG: zu verschachtelt | Fehlerzustand | assistant/AssistantPanel.tsx:1123 | 0 | bedingt | – | `blocks.logoProblems.tooComplex` „… zu viele Formen für eine Skizze.“ / „…“ | „Skizze“ meint hier Logo – verwechselbar mit der Handskizze | „… für ein Logo“ | A15b |
| AS-205 | SVG: unlesbar | Fehlerzustand | assistant/AssistantPanel.tsx:1123 | 0 | bedingt | – | `blocks.logoProblems.unreadable` „Die Datei ließ sich nicht lesen.“ / „The file could not be read.“ | – | – | |
| AS-206 | SVG: unsicher | Fehlerzustand | assistant/AssistantPanel.tsx:1123 | 0 | bedingt | – | `blocks.logoProblems.unsafe` „Die Datei enthält Skripte, … liest PartBuddy sie nicht.“ / „…“ | – | – | |
| AS-207 | Skizze öffnen | Icon-Knopf | assistant/AssistantPanel.tsx:1143 | 0 | sichtbar | Skizze zeichnen | `assistant.sketch.open` „Eine grobe Skizze für den Assistenten zeichnen“ / „Draw a rough sketch for the assistant“ | Während des Laufs deaktiviert ohne Grund | Während des Laufs erlauben (Text geht ja auch) | A3, A15b |
| AS-208 | Tooltip Skizze | Tooltip | assistant/AssistantPanel.tsx:1150 | 0 | bei Hover | – | `assistant.sketch.button` „Skizze“ / „Sketch“ | Tooltip kürzer als der Name – sagt nicht, was passiert | Tooltip = Name | |
| AS-209 | Foto oder SVG anhängen | Icon-Knopf | assistant/AssistantPanel.tsx:1156 | 0 | sichtbar | – | `assistant.photo.open` „Ein Foto des Gegenstands oder eine SVG-Zeichnung an den Assistenten hängen“ / „…“ | wie AS-207 | wie AS-207 | A15b |
| AS-210 | Tooltip Foto | Tooltip | assistant/AssistantPanel.tsx:1163 | 0 | bei Hover | – | `assistant.photo.button` „Foto oder SVG“ / „Photo or SVG“ | – | – | |
| AS-211 | Senden | Icon-Knopf | assistant/AssistantPanel.tsx:1195 | 0 | sichtbar (nicht arbeitend) | – | `assistant.send` „Senden“ / „Send“ | Deaktiviert bei leerem Feld ohne Hinweis (üblich) | – | A15b |
| AS-212 | Tooltip Senden | Tooltip | assistant/AssistantPanel.tsx:1206 | 0 | bei Hover | – | `assistant.sendHint` „Senden (Eingabe)“ / „Send (Enter)“ | Kürzel als Fließtext, nicht `Shortcut`; eigener `TooltipTrigger` | `IconButton` mit `shortcut="Enter"` | A15b |
| AS-213 | Stopp | Icon-Knopf | assistant/AssistantPanel.tsx:1184 | 0 | bedingt (arbeitet, Feld leer) | Antwort abbrechen | `assistant.stop` „Stopp“ / „Stop“ | – | – | A15b |
| AS-214 | Tooltip Stopp | Tooltip | assistant/AssistantPanel.tsx:1206 | 0 | bei Hover | – | `assistant.stopHint` „Stoppen (Esc)“ / „Stop (Esc)“ | Name „Stopp“ ≠ Tooltip „Stoppen“; Kürzel als Text | `shortcut="Esc"` | A15b |
| AS-215 | Senden, wenn fertig | Icon-Knopf | assistant/AssistantPanel.tsx:1175 | 0 | bedingt (arbeitet, Feld gefüllt) | Nachricht vormerken | `assistant.queued.send` „Senden, sobald der Assistent fertig ist“ / „Send once the assistant is done“ | Stopp ist dann nicht erreichbar (nur Esc) | Stopp daneben behalten | A15b |
| AS-216 | Tooltip vormerken | Tooltip | assistant/AssistantPanel.tsx:1206 | 0 | bei Hover | – | `assistant.queued.sendHint` „Geht raus, sobald der Lauf endet“ / „Goes once the run ends“ | „Lauf“ Jargon, Ton bricht | „Wird gesendet, sobald die Antwort fertig ist“ | A15b |

## Assistent – Kontextknöpfe

| ID | Element | Art | Ort | Tiefe | Sichtbar | Gebraucht wenn | Text de / en | Problem | Vorschlag | PR |
|---|---|---|---|---|---|---|---|---|---|---|
| AS-217 | Gruppe Nächste Schritte | Text | assistant/ContextButtons.tsx:105 | 0 | nur Screenreader | – | `assistant.context.title` „Nächste Schritte“ / „Next steps“ | Keine sichtbare Überschrift | – | |
| AS-218 | Reparieren | Knopf | assistant/ContextButtons.tsx:109 | 0 | bedingt (importierter Körper offen) | – | `assistant.context.repair` „{name} reparieren“ / „Repair {name}“ | Handelt sofort; nur Iconfarbe unterscheidet von „Assistent fragen“; kein Ladezustand | Sofort-Aktionen als Knopf, Fragen als Chip mit „→ Eingabe“ | A15b |
| AS-219 | In Flächen umwandeln | Knopf | assistant/ContextButtons.tsx:109 | 0 | bedingt (geschlossenes Netz) | – | `assistant.context.convert` „{name} in Flächen umwandeln“ / „Convert {name} to faces“ | wie AS-218; langer Körpername abgeschnitten ohne Tooltip | `Tip` mit vollem Text | A15b |
| AS-220 | Befunde beheben lassen | Knopf | assistant/ContextButtons.tsx:109 | 0 | bedingt (Warn/Block mit Befunden) | – | `assistant.context.fixFindings` „{count} Befund(e) beheben lassen“ / „Have … fixed“ | – | – | |
| AS-221 | Entwurf Befunde | Text | assistant/ContextButtons.tsx:87 | 0 | im Eingabefeld | – | `assistant.context.fixFindingsDraft` „Behebe diese Befunde der Druckprüfung:“ / „Fix these findings of the print check:“ | – | – | |
| AS-222 | Parameter anlegen lassen | Knopf | assistant/ContextButtons.tsx:109 | 0 | bedingt (importiert, 0 Parameter) | – | `assistant.context.parameters` „Maße als Parameter anlegen lassen“ / „Have the sizes made parameters“ | en ungelenk | „Turn sizes into parameters“ | A15b |
| AS-223 | Entwurf Parameter | Text | assistant/ContextButtons.tsx:87 | 0 | im Eingabefeld | – | `parameters.askDraft` „Lege Parameter für die wichtigen Maße dieses Teils an.“ / „…“ | – | – | |
| AS-224 | An Slicer senden | Knopf | assistant/ContextButtons.tsx:109 | 0 | bedingt (grün, Slicer gefunden) | – | `assistant.context.slicer` „An {name} senden“ / „Send to {name}“ | Slicer-Suche scheitert still | – | |
| AS-225 | Als 3MF exportieren | Knopf | assistant/ContextButtons.tsx:109 | 0 | bedingt (grün) | – | `assistant.context.export` „Als 3MF exportieren“ / „Export as 3MF“ | – | – | |
| AS-226 | Vorschlag des Assistenten | Knopf | assistant/ContextButtons.tsx:109 | 0 | bedingt (Antwort endet mit „Next:“) | – | (Modelltext, bis 120 Zeichen) | Abgeschnitten ohne Tooltip; Sprache folgt dem Modell | `Tip` mit vollem Text | A15b |
| AS-227 | Knöpfe gesperrt | Ladezustand | assistant/ContextButtons.tsx:111 | 0 | bedingt (Reparatur läuft) | – | – | Nur Abblendung (`opacity-50` statt Token), kein Spinner am gedrückten Knopf | `isPending` am gedrückten Knopf | A3, A15b |

## Assistent – Hinweis zur SVG-Zeichnung

| ID | Element | Art | Ort | Tiefe | Sichtbar | Gebraucht wenn | Text de / en | Problem | Vorschlag | PR |
|---|---|---|---|---|---|---|---|---|---|---|
| AS-228 | Zu fein | Text | assistant/DrawingDetailNote.tsx:52 | 0 | bedingt | – | `drawingDetail.fine` „{places} … zu fein für die Düse ({nozzle} mm), die schmalste {thinnest} mm: … Ab {fineFrom} mm Breite passt alles.“ / „…“ | Ein Satz mit fünf Zahlen in 12 px | Erst Kernaussage, Werte aufklappbar | A15b |
| AS-229 | Grobes Raster | Text | assistant/DrawingDetailNote.tsx:43 | 0 | bedingt | – | `drawingDetail.coarse` „Bei dieser Größe werden die Details auf einem Raster von {mmPerPx} mm geprüft: …“ / „…“ | – | – | |
| AS-230 | Vergrößern | Knopf | assistant/DrawingDetailNote.tsx:56 | 0 | bedingt | – | `drawingDetail.widen` „Auf {width} mm vergrößern“ / „Make it {width} mm wide“ | – | – | |
| AS-231 | Stellen zeigen | Knopf | assistant/DrawingDetailNote.tsx:60 | 0 | bedingt | – | `drawingDetail.show` „Stellen zeigen“ / „Show the places“ | Kein Ladezustand beim Rechnen | – | |

## Assistent – Chip und Menü

| ID | Element | Art | Ort | Tiefe | Sichtbar | Gebraucht wenn | Text de / en | Problem | Vorschlag | PR |
|---|---|---|---|---|---|---|---|---|---|---|
| AS-232 | Assistenten-Chip | Knopf | assistant/AgentChip.tsx:364 | 0 | sichtbar | Weg/Modell sehen und wählen | `assistant.chip.label` „Assistent: {status}“ / „Assistant: {status}“ | Unter 1100 px nur Modellname, Weg nur im nativen `title` | – | A3, A15b |
| AS-233 | Chipteil Weg Claude Code | Text | assistant/AgentChip.tsx:376 | 0 | sichtbar (≥ 1100 px) | – | `assistant.routes.claude-code` „Claude Code“ | – | – | |
| AS-234 | Chipteil Weg ChatGPT | Text | assistant/AgentChip.tsx:376 | 0 | bedingt | – | `assistant.routes.chatgpt` „ChatGPT“ | – | – | |
| AS-235 | Chipteil Weg lokal | Text | assistant/AgentChip.tsx:376 | 0 | bedingt | – | `assistant.routes.local` „Lokales Modell“ / „Local model“ | – | – | |
| AS-236 | Chipteil Weg OpenCode | Text | assistant/AgentChip.tsx:376 | 0 | bedingt | – | `assistant.routes.opencode` „OpenCode“ | – | – | |
| AS-237 | Chipteil API-Key | Text | assistant/AgentChip.tsx:81 | 0 | bedingt (Claude Code mit API-Key) | – | `assistant.chip.apiKey` „API-Key“ / „API key“ | – | – | |
| AS-238 | Chipzustand arbeitet | Text | assistant/AgentChip.tsx:76 | 0 | bedingt | – | `assistant.chip.state.busy` „arbeitet“ / „working“ | Zweiter Textsatz neben `assistant.state.*` (dort großgeschrieben) | Einen Satz nutzen | |
| AS-239 | Chipzustand prüft | Text | assistant/AgentChip.tsx:76 | 0 | bedingt | – | `assistant.chip.state.checking` „wird geprüft“ / „checking“ | – | – | |
| AS-240 | Chipzustand kein Abo | Text | assistant/AgentChip.tsx:76 | 0 | bedingt | – | `assistant.chip.state.needsSubscription` „kein Abo“ / „no subscription“ | – | – | |
| AS-241 | Chipzustand nicht installiert | Text | assistant/AgentChip.tsx:76 | 0 | bedingt | – | `assistant.chip.state.notInstalled` „nicht installiert“ / „not installed“ | – | – | |
| AS-242 | Chipzustand bereit | Text | assistant/AgentChip.tsx:76 | 0 | bedingt | – | `assistant.chip.state.ready` „bereit“ / „ready“ | – | – | |
| AS-243 | Chipzustand abgemeldet | Text | assistant/AgentChip.tsx:76 | 0 | bedingt | – | `assistant.chip.state.signedOut` „nicht angemeldet“ / „not signed in“ | – | – | |
| AS-244 | Chipzustand nicht verfügbar | Text | assistant/AgentChip.tsx:76 | 0 | bedingt | – | `assistant.chip.state.unavailable` „nicht verfügbar“ / „not available“ | – | – | |
| AS-245 | Statuspunkt im Chip | Icon | assistant/AgentChip.tsx:370 | 0 | sichtbar | – | – | Kontext ≥ 80 % zeigt der Chip nur über die Punktfarbe | – | A15b |
| AS-246 | Menüüberschrift | Überschrift | assistant/AgentChip.tsx:397 | 1 | im Menü | – | `assistant.title` „Assistent“ / „Assistant“ | – | – | |
| AS-247 | Badge Vorschau | Text | assistant/AgentChip.tsx:400 | 1 | im Menü | – | `assistant.preview` „Vorschau“ / „Preview“ | Unklar, was „Vorschau“ heißt | „Beta“ mit Tooltip | A15b |
| AS-248 | Weg wählen | Auswahl | assistant/AgentChip.tsx:246 | 1 | im Menü | – | `assistant.route` „Assistenten-Weg“ / „Assistant route“ | Wechsel bricht Antwort ohne Rückfrage ab | Rückfrage nur bei laufender Antwort | |
| AS-249 | Beschreibung Claude Code | Text | assistant/AgentChip.tsx:260 | 1 | im Menü | – | `assistant.chip.describe.claude-code` „Dein Claude-Abo, über Claude Code“ / „…“ | – | – | |
| AS-250 | Beschreibung ChatGPT | Text | assistant/AgentChip.tsx:260 | 1 | im Menü | – | `assistant.chip.describe.chatgpt` „Dein ChatGPT-Abo, hier angemeldet“ / „…“ | – | – | |
| AS-251 | Beschreibung lokal | Text | assistant/AgentChip.tsx:260 | 1 | im Menü | – | `assistant.chip.describe.local` „Ein Modell auf diesem Rechner (Ollama, LM Studio, llama.cpp, vLLM, Strata); nichts verlässt ihn“ / „…“ | Lang | – | |
| AS-252 | Beschreibung OpenCode | Text | assistant/AgentChip.tsx:260 | 1 | im Menü | – | `assistant.chip.describe.opencode` „Dein OpenCode: GitHub Copilot, eigener API-Schlüssel oder freie Modelle“ / „…“ | „API-Schlüssel“ hier, sonst „API-Key“ | Ein Begriff | A19b |
| AS-253 | Phasen: Überschrift | Überschrift | assistant/AgentChip.tsx:125 | 1 | im Menü (Modell je Schritt) | – | `assistant.phases.title` „Automatisch je Arbeitsschritt“ / „Automatic per step“ | Gleicher Text wie der Aktionslink AS-257 | Überschrift „Modell je Arbeitsschritt“ | |
| AS-254 | Phase Fragen und Plan | Auswahl | assistant/AgentChip.tsx:127 | 1 | im Menü | – | `assistant.phases.plan` „Fragen und Plan“ / „Questions and plan“ | – | – | A6 |
| AS-255 | Phase Bauen und Ändern | Auswahl | assistant/AgentChip.tsx:127 | 1 | im Menü | – | `assistant.phases.build` „Bauen und Ändern“ / „Building and changes“ | – | – | A6 |
| AS-256 | Phase Prüfen | Auswahl | assistant/AgentChip.tsx:127 | 1 | im Menü | – | `assistant.phases.review` „Prüfen“ / „Review“ | – | – | A6 |
| AS-257 | Automatisch je Arbeitsschritt | Knopf | assistant/AgentChip.tsx:105 | 1 | bedingt (angeheftet) | Pin lösen | `assistant.phases.automatic` „Automatisch je Arbeitsschritt“ / „Automatic per step“ | Liest sich wie Zustand, nicht wie Aktion; Link 12 px, Ziel < 24 px | „Wieder automatisch je Schritt“ | A15b |
| AS-258 | Angeheftet | Text | assistant/AgentChip.tsx:104 | 1 | bedingt | – | `assistant.phases.pinned` „Dieser Chat nutzt für jeden Schritt dasselbe Modell.“ / „…“ | – | – | |
| AS-259 | Phasen-Hinweis | Text | assistant/AgentChip.tsx:139 | 1 | im Menü | – | `assistant.phases.hint` „Gilt auch für neue Chats. Ein starkes Modell plant, …“ / „Kept for new chats. …“ | – | – | |
| AS-260 | Modell wählen | Auswahl | assistant/AgentChip.tsx:167 | 1 | im Menü (angemeldet) | – | `assistant.model.title` „Modell“ / „Model“ bzw. `assistant.phases.pin` „Ein Modell für diesen Chat“ / „One model for this chat“ | – | – | A6 |
| AS-261 | Modell Standard | Auswahl | assistant/AgentChip.tsx:52 | 1 | im Menü | – | `assistant.model.defaultName` „Standard (empfohlen)“ / „Default (recommended)“ | – | – | A6 |
| AS-262 | Beschreibung Opus | Text | assistant/AgentChip.tsx:183 | 1 | im Menü | – | `assistant.model.describe.opus` „Für anspruchsvolle Aufgaben“ / „For demanding tasks“ | – | – | |
| AS-263 | Beschreibung Sonnet | Text | assistant/AgentChip.tsx:183 | 1 | im Menü | – | `assistant.model.describe.sonnet` „Für den Alltag, schnell und gründlich“ / „…“ | – | – | |
| AS-264 | Beschreibung Haiku | Text | assistant/AgentChip.tsx:183 | 1 | im Menü | – | `assistant.model.describe.haiku` „Am schnellsten, für einfache Schritte“ / „…“ | Andere Modelle zeigen Anbietertext (oft englisch) | – | |
| AS-265 | Aufwand | Auswahl | assistant/AgentChip.tsx:190 | 1 | bedingt (Modell kennt Stufen) | – | `assistant.effort.title` „Aufwand“ / „Effort“ | – | – | A6 |
| AS-266 | Aufwand Aus | Auswahl | assistant/AgentChip.tsx:204 | 1 | bedingt | – | `assistant.effort.level.none` „Aus“ / „Off“ | – | – | A6 |
| AS-267 | Aufwand Minimal | Auswahl | assistant/AgentChip.tsx:204 | 1 | bedingt | – | `assistant.effort.level.minimal` „Minimal“ | – | – | A6 |
| AS-268 | Aufwand Niedrig | Auswahl | assistant/AgentChip.tsx:204 | 1 | bedingt | – | `assistant.effort.level.low` „Niedrig“ / „Low“ | – | – | A6 |
| AS-269 | Aufwand Mittel | Auswahl | assistant/AgentChip.tsx:204 | 1 | bedingt | – | `assistant.effort.level.medium` „Mittel“ / „Medium“ | – | – | A6 |
| AS-270 | Aufwand Hoch | Auswahl | assistant/AgentChip.tsx:204 | 1 | bedingt | – | `assistant.effort.level.high` „Hoch“ / „High“ | – | – | A6 |
| AS-271 | Aufwand Sehr hoch | Auswahl | assistant/AgentChip.tsx:204 | 1 | bedingt | – | `assistant.effort.level.xhigh` „Sehr hoch“ / „Extra high“ | – | – | A6 |
| AS-272 | Aufwand Maximum | Auswahl | assistant/AgentChip.tsx:204 | 1 | bedingt | – | `assistant.effort.level.max` „Maximum“ / „Max“ | – | – | A6 |
| AS-273 | Gilt ab nächster Antwort | Text | assistant/AgentChip.tsx:212 | 1 | im Menü | – | `assistant.model.applies` „Gilt ab der nächsten Antwort, auch mitten im Gespräch.“ / „…“ | – | – | |
| AS-274 | Standard für neue Chats | Text | assistant/AgentChip.tsx:215 | 1 | bedingt | – | `assistant.model.isDefault` „Standard für neue Chats“ / „Default for new chats“ | – | – | |
| AS-275 | Für neue Chats merken | Knopf | assistant/AgentChip.tsx:218 | 1 | bedingt | – | `assistant.model.keep` „Für neue Chats merken“ / „Keep for new chats“ | Link 12 px, Ziel < 24 px | `min-h-control-sm` | A15b |
| AS-276 | Status (Punkt + Text) | Text | assistant/AgentChip.tsx:278 | 1 | im Menü | – | `assistant.signedIn` „Angemeldet · Claude Code {version} · {plan}“ / `assistant.chatgpt.signedIn` / `assistant.opencode.ready` / `assistant.local.ready` / `assistant.state.*` | – | – | |
| AS-277 | Plan-Name | Text | assistant/AgentChip.tsx:41 | 1 | bedingt | – | `assistant.plan` „Claude-Abo“ / „Claude subscription“; `assistant.apiKey` „API-Key, getrennt abgerechnet“ / „API key, billed separately“ | – | – | |
| AS-278 | Verbrauch | Text | assistant/AgentChip.tsx:434 | 1 | bedingt (Weg meldet Verbrauch) | – | `assistant.usage.title` „Verbrauch“ / „Plan usage“ + `assistant.usage.window` / `assistant.usage.windowReset` „{window} {used} (bis {reset})“ / „… (resets {reset})“ | – | – | A15b |
| AS-279 | Kontextstand | Text | assistant/AgentChip.tsx:283 | 1 | bedingt (Kontext gemeldet, < 80 %) | – | `assistant.context` – **kein String**, der Schlüssel ist ein Objekt (Kontextknöpfe) | i18next-Fehlertext statt Stand | Eigenen Schlüssel `assistant.contextUsed` anlegen | A19b |
| AS-280 | Kontext fast voll | Text | assistant/AgentChip.tsx:283 | 1 | bedingt (≥ 80 %) | – | `assistant.contextFull` „Gesprächsgedächtnis: {used} belegt · neuer Chat empfohlen“ / „Context: {used} of {size} tokens · start a new chat“ | de/en ungleich (Größe fehlt in de); kein Knopf „Neuer Chat“ | angleichen + Knopf | A19b, W3 (Knopf im Panelkopf) |
| AS-281 | Nutzt ChatGPT-Plan | Text | assistant/AgentChip.tsx:289 | 1 | bedingt | – | `assistant.chatgpt.planInUse` „Nutzt deinen ChatGPT-Plan“ / „Using ChatGPT plan“ | – | – | |
| AS-282 | Verbrauch verwalten | Knopf | assistant/AgentChip.tsx:290 | 1 | bedingt | – | `assistant.chatgpt.manageUsage` „Verbrauch verwalten“ / „Manage usage“ | Externer Link ohne Extern-Icon | Icon | A15b |
| AS-283 | Grund nicht verfügbar | Text | assistant/AgentChip.tsx:297 | 1 | bedingt | – | (`status.detail`, roh) | – | – | |
| AS-284 | Erneut prüfen (Menü) | Knopf | assistant/AgentChip.tsx:304 | 1 | im Menü | – | `assistant.refresh` „Erneut prüfen“ / „Check again“ | Link 12 px; kein Ladezustand | – | A15b |
| AS-285 | Nur Abo verwenden | Knopf | assistant/AgentChip.tsx:314 | 1 | bedingt (API-Key freigegeben) | – | `assistant.subscriptionOnly` „Nur Abo verwenden“ / „Use the subscription only“ | – | – | A15b |
| AS-286 | Abmelden (ChatGPT) | Knopf | assistant/AgentChip.tsx:324 | 1 | bedingt | – | `assistant.chatgpt.signOut` „Abmelden“ / „Sign out“ | Folgenreich, gleichrangig als Link | – | A15b |
| AS-287 | Anbieter verbinden | Knopf | assistant/AgentChip.tsx:335 | 1 | bedingt (OpenCode angemeldet) | – | `assistant.opencode.connect` „Anbieter verbinden …“ / „Connect a provider…“ | Auslassungszeichen uneinheitlich (de mit, en ohne Leerzeichen) | „Connect a provider …“ | A15b |
| AS-288 | Wechselhinweis | Text | assistant/AgentChip.tsx:403 | 1 | im Menü | – | `assistant.chip.switchNote` „Ein Wechsel bricht eine laufende Antwort ab. Der andere Assistent kennt das bisherige Gespräch nicht.“ / „…“ | – | – | |
| AS-289 | Weitere Einstellungen | Knopf | assistant/AgentChip.tsx:404 | 1 | im Menü | – | `assistant.chip.moreSettings` „Weitere Einstellungen des Assistenten …“ / „More assistant settings …“ | – | – | |
| AS-290 | Erststart „Erweitert“ | Knopf | assistant/AgentChip.tsx:269 | Erststart | bedingt (Erststart, angemeldet) | – | `firstStart.models` „Erweitert: Modell je Arbeitsschritt“ / „Advanced: model per step“ | Natives `<details>` | – | |

## Assistent – Skizzenblock

| ID | Element | Art | Ort | Tiefe | Sichtbar | Gebraucht wenn | Text de / en | Problem | Vorschlag | PR |
|---|---|---|---|---|---|---|---|---|---|---|
| AS-291 | Dialogtitel | Überschrift | assistant/SketchPad.tsx:646 | 1 | sichtbar | – | `assistant.sketch.title` „Grobe Skizze“ / „Rough sketch“ | Kein Schließen-X (anders als andere Dialoge) | `DialogClose` | |
| AS-292 | Erklärtext | Text | assistant/SketchPad.tsx:649 | 1 | bedingt (Fensterhöhe > 720 px) | – | `assistant.sketch.body` „Zeichne das Teil mit Formen auf Karopapier. …“ / „…“ | Drei Sätze; bei kleinem Fenster ganz weg | – | |
| AS-293 | Blätter | Auswahl | assistant/SketchPad.tsx:651 | 1 | sichtbar | – | `assistant.sketch.sheets` „Blätter“ / „Sheets“ | – | – | A6 |
| AS-294 | Blatt Skizze | Auswahl | assistant/SketchPad.tsx:663 | 1 | sichtbar | – | `assistant.sketch.sheet.free` „Skizze“ / „Sketch“ | Gleiches Wort wie Knopf und Dialog | „Frei“ / „Free“ | A15b |
| AS-295 | Blatt Vorne | Auswahl | assistant/SketchPad.tsx:663 | 1 | sichtbar | – | `assistant.sketch.sheet.front` „Vorne“ / „Front“ | „Vorne“ hier, „vorn“ in AS-144 | Eine Form | A19b |
| AS-296 | Blatt Oben | Auswahl | assistant/SketchPad.tsx:663 | 1 | sichtbar | – | `assistant.sketch.sheet.top` „Oben“ / „Top“ | – | – | A6 |
| AS-297 | Blatt Seite | Auswahl | assistant/SketchPad.tsx:663 | 1 | sichtbar | – | `assistant.sketch.sheet.side` „Seite“ / „Side“ | – | – | A6 |
| AS-298 | Maßstab | Feld | assistant/SketchPad.tsx:677 | 1 | sichtbar | – | `assistant.sketch.scale` „1 Kästchen =“ / „1 square =“ + „mm“, Platzhalter „–“ | Ungültig nur roter Rand, Fehlertext nur Screenreader | `FieldMessage` sichtbar | A6 |
| AS-299 | Maßstab-Hinweis | Text | assistant/SketchPad.tsx:692 | 1 | nur Screenreader | – | `assistant.sketch.scaleHint` „Optional: die Länge eines Kästchens in mm. …“ / „…“ | Sehende erfahren „optional“ nicht | Als Tooltip/Hinweis zeigen | W3 („(optional)“ im Etikett) |
| AS-300 | Werkzeuge | Auswahl | assistant/SketchPad.tsx:696 | 1 | sichtbar | – | `assistant.sketch.tools` „Zeichenwerkzeuge“ / „Drawing tools“ | – | – | |
| AS-301 | Auswählen | Icon-Knopf | assistant/SketchPad.tsx:708 | 1 | sichtbar | – | `assistant.sketch.tool.select` „Auswählen und verschieben“ / „Pick and move“ | – | – | |
| AS-302 | Kürzel V | Kürzel | assistant/SketchPad.tsx:272 | Kürzel | nur Kürzel (+ Tooltip) | – | „V“ | – | – | A2 |
| AS-303 | Freihand | Icon-Knopf | assistant/SketchPad.tsx:708 | 1 | sichtbar | – | `assistant.sketch.tool.pen` „Freihand“ / „Freehand“ | – | – | |
| AS-304 | Kürzel P | Kürzel | assistant/SketchPad.tsx:273 | Kürzel | nur Kürzel | – | „P“ | – | – | A2 |
| AS-305 | Linie | Icon-Knopf | assistant/SketchPad.tsx:708 | 1 | sichtbar | – | `assistant.sketch.tool.line` „Linie“ / „Line“ | – | – | |
| AS-306 | Kürzel L | Kürzel | assistant/SketchPad.tsx:274 | Kürzel | nur Kürzel | – | „L“ | – | – | A2 |
| AS-307 | Rechteck | Icon-Knopf | assistant/SketchPad.tsx:708 | 1 | sichtbar | – | `assistant.sketch.tool.rect` „Rechteck“ / „Rectangle“ | – | – | |
| AS-308 | Kürzel R | Kürzel | assistant/SketchPad.tsx:275 | Kürzel | nur Kürzel | – | „R“ | – | – | A2 |
| AS-309 | Kreis | Icon-Knopf | assistant/SketchPad.tsx:708 | 1 | sichtbar | – | `assistant.sketch.tool.circle` „Kreis“ / „Circle“ | – | – | |
| AS-310 | Kürzel C | Kürzel | assistant/SketchPad.tsx:276 | Kürzel | nur Kürzel | – | „C“ | – | – | A2 |
| AS-311 | Bogen | Icon-Knopf | assistant/SketchPad.tsx:708 | 1 | sichtbar | – | `assistant.sketch.tool.arc` „Bogen“ / „Arc“ | – | – | |
| AS-312 | Kürzel A | Kürzel | assistant/SketchPad.tsx:277 | Kürzel | nur Kürzel | – | „A“ | – | – | A2 |
| AS-313 | Maß | Icon-Knopf | assistant/SketchPad.tsx:708 | 1 | sichtbar | – | `assistant.sketch.tool.dimension` „Maß“ / „Dimension“ | Lineal-Icon statt CAD-Glyphe `dimension` aus `zooIcons` | `CadIcon name="dimension"` | |
| AS-314 | Kürzel M | Kürzel | assistant/SketchPad.tsx:278 | Kürzel | nur Kürzel | – | „M“ | – | – | A2 |
| AS-315 | Beschriftung | Icon-Knopf | assistant/SketchPad.tsx:708 | 1 | sichtbar | – | `assistant.sketch.tool.text` „Beschriftung“ / „Label“ | – | – | |
| AS-316 | Kürzel T | Kürzel | assistant/SketchPad.tsx:279 | Kürzel | nur Kürzel | – | „T“ | – | – | A2 |
| AS-317 | Radierer | Icon-Knopf | assistant/SketchPad.tsx:708 | 1 | sichtbar | – | `assistant.sketch.tool.eraser` „Radierer“ / „Eraser“ | – | – | |
| AS-318 | Kürzel E | Kürzel | assistant/SketchPad.tsx:280 | Kürzel | nur Kürzel | – | „E“ | – | – | A2 |
| AS-319 | Foto unter das Blatt | Icon-Knopf | assistant/SketchPad.tsx:727 | 1 | bedingt (kein Foto) | – | `assistant.sketch.photo` „Foto unter dieses Blatt“ / „Photo under this sheet“ | Kein Verb | „Foto unterlegen“ / „Put a photo under the sheet“ | A15b |
| AS-320 | Foto entfernen (Blatt) | Icon-Knopf | assistant/SketchPad.tsx:723 | 1 | bedingt (Foto da) | – | `assistant.sketch.photoRemove` „Foto unter diesem Blatt entfernen“ / „…“ | – | – | |
| AS-321 | Frühere Skizzen | Icon-Knopf | assistant/SketchPad.tsx:756 | 1 | sichtbar (deaktiviert ohne frühere) | – | `assistant.sketch.kept` „Frühere Skizzen dieses Projekts“ / „Earlier sketches of this project“ | Grund-Tooltip am deaktivierten Knopf erscheint vermutlich nicht | Knopf aktiv lassen, leeres Menü zeigt den Grund | |
| AS-322 | Tooltip keine früheren | Tooltip | assistant/SketchPad.tsx:756 | 1 | bedingt | – | `assistant.sketch.keptNone` „Aus diesem Projekt wurde noch keine Skizze geschickt.“ / „No sketch sent from this project yet.“ | siehe AS-321 | – | |
| AS-323 | Eintrag frühere Skizze | Menüeintrag | assistant/SketchPad.tsx:770 | 2 | im Menü | – | Datum + `assistant.sketch.keptElements` „{count} Element(e)“ / „element(s)“ | Ersetzt die aktuelle Zeichnung (nur per Rückgängig zurück) | Hinweis „ersetzt die Zeichnung“ | |
| AS-324 | Lädt frühere Skizzen | Ladezustand | assistant/SketchPad.tsx:764 | 2 | bedingt | – | `assistant.sketch.keptLoading` „Lese die Skizzen …“ / „Reading the sketches …“ | – | – | |
| AS-325 | Rückgängig | Icon-Knopf | assistant/SketchPad.tsx:783 | 1 | sichtbar | – | `assistant.sketch.undo` „Rückgängig“ / „Undo“ | – | – | |
| AS-326 | Kürzel Strg+Z | Kürzel | assistant/SketchPad.tsx:593 | Kürzel | Tooltip | – | `settings.keys.token.ctrl` „Strg“ / „Ctrl“ + „Z“ | – | – | A2 |
| AS-327 | Wiederholen | Icon-Knopf | assistant/SketchPad.tsx:786 | 1 | sichtbar | – | `assistant.sketch.redo` „Wiederholen“ / „Redo“ | – | – | |
| AS-328 | Kürzel Strg+Y | Kürzel | assistant/SketchPad.tsx:590 | Kürzel | Tooltip | – | „Strg+Y“ / „Ctrl+Y“ | – | – | A2 |
| AS-329 | Kürzel Strg+Umschalt+Z | Kürzel | assistant/SketchPad.tsx:590 | Kürzel | nur Kürzel | – | – | Nirgends genannt | Im Tooltip ergänzen | |
| AS-330 | Leeren | Knopf | assistant/SketchPad.tsx:789 | 1 | sichtbar | – | `assistant.sketch.clear` „Leeren“ / „Clear“ | Leert nur das offene Blatt, Text sagt es nicht | „Blatt leeren“ | A15b |
| AS-331 | Hinweis Auswählen | Text | assistant/SketchPad.tsx:802 | 1 | bedingt | – | `assistant.sketch.hint.select` „Klick wählt ein Element, Ziehen verschiebt es, Entf löscht es. Doppelklick …“ / „…“ | – | – | |
| AS-332 | Hinweis Freihand | Text | assistant/SketchPad.tsx:802 | 1 | bedingt | – | `assistant.sketch.hint.pen` „Frei zeichnen mit Maus oder Stift.“ / „…“ | – | – | |
| AS-333 | Hinweis Linie | Text | assistant/SketchPad.tsx:802 | 1 | bedingt | – | `assistant.sketch.hint.line` „Vom Anfang zum Ende ziehen. Umschalt: in 45°-Schritten.“ / „…“ | – | – | |
| AS-334 | Hinweis Rechteck | Text | assistant/SketchPad.tsx:802 | 1 | bedingt | – | `assistant.sketch.hint.rect` „Von Ecke zu Ecke ziehen. Umschalt: ein Quadrat.“ / „…“ | – | – | |
| AS-335 | Hinweis Kreis | Text | assistant/SketchPad.tsx:802 | 1 | bedingt | – | `assistant.sketch.hint.circle` „Von der Mitte nach außen ziehen.“ / „…“ | – | – | |
| AS-336 | Hinweis Bogen | Text | assistant/SketchPad.tsx:802 | 1 | bedingt | – | `assistant.sketch.hint.arc` „Von einem Ende zum anderen ziehen, dann klicken, wohin der Bogen sich wölbt.“ / „…“ | – | – | |
| AS-337 | Hinweis Bogen wölben | Text | assistant/SketchPad.tsx:802 | 1 | bedingt (Bogen halb) | – | `assistant.sketch.hint.arcBulge` „Klicken, wohin der Bogen sich wölbt. Esc verwirft ihn.“ / „… Escape drops it.“ | „Esc“ / „Escape“ uneinheitlich zu Tooltips („Esc“) | „Esc“ | A15b |
| AS-338 | Hinweis Maß | Text | assistant/SketchPad.tsx:802 | 1 | bedingt | – | `assistant.sketch.hint.dimension` „Zwischen zwei Punkten ziehen, dann das Maß eintippen, z. B. 40, Ø 8 oder R 3 (mm).“ / „…“ | – | – | |
| AS-339 | Hinweis Beschriftung | Text | assistant/SketchPad.tsx:802 | 1 | bedingt | – | `assistant.sketch.hint.text` „Klicken, wo die Beschriftung hin soll, und eintippen, z. B. M3-Loch.“ / „…“ | – | – | |
| AS-340 | Hinweis Radierer | Text | assistant/SketchPad.tsx:802 | 1 | bedingt | – | `assistant.sketch.hint.eraser` „Elemente anklicken oder überstreichen, um sie zu entfernen.“ / „…“ | – | – | |
| AS-341 | Foto unlesbar (Blatt) | Fehlerzustand | assistant/SketchPad.tsx:806 | 1 | bedingt | – | `assistant.sketch.photoProblem` „Dieses Bild ließ sich nicht lesen. Nimm ein PNG- oder JPEG-Foto.“ / „…“ | Composer nimmt auch WebP, Skizze nicht – uneinheitlich | WebP zulassen | A15b |
| AS-342 | Zeichenfläche | Feld | assistant/SketchPad.tsx:811 | 1 | sichtbar | – | `assistant.sketch.canvas` „Skizze mit {count} Element(en)“ / „Sketch with … element(s)“ | Fokussierbar ohne Fokusring; ohne Maus nicht bedienbar | Fokusring; Pfeiltasten für Auswahl/Verschieben | A15b, W3 (Pfeiltasten wählen/verschieben) |
| AS-343 | Wert des Maßes | Feld | assistant/SketchPad.tsx:841 | 1 | bedingt (Maß gezogen) | – | `assistant.sketch.dimensionValue` „Wert des Maßes“ / „Size of the dimension“; Platzhalter `assistant.sketch.dimensionPlaceholder` „z. B. 40 oder Ø 8“ / „e.g. 40 or Ø 8“ | – | – | A6 |
| AS-344 | Text der Beschriftung | Feld | assistant/SketchPad.tsx:841 | 1 | bedingt (Beschriftung) | – | `assistant.sketch.labelText` „Text der Beschriftung“ / „Label text“; Platzhalter `assistant.sketch.labelPlaceholder` „z. B. M3-Loch“ / „e.g. M3 hole“ | – | – | A6 |
| AS-345 | Entf/Rücktaste löscht | Kürzel | assistant/SketchPad.tsx:596 | Kürzel | nur Kürzel | – | – | – | – | A2 |
| AS-346 | Esc stufenweise | Kürzel | assistant/SketchPad.tsx:599 | Kürzel | nur Kürzel | – | – | Zweites Esc schließt und verwirft die Zeichnung ohne Rückfrage | Rückfrage bei ungesendeter Zeichnung | |
| AS-347 | Doppelklick ändert Maß/Text | Kürzel | assistant/SketchPad.tsx:832 | Kürzel | nur Maus | – | – | Nur im Hinweis „Auswählen“ genannt | – | A2 |
| AS-348 | Abbrechen | Knopf | assistant/SketchPad.tsx:870 | 1 | sichtbar | – | `assistant.sketch.cancel` „Abbrechen“ / „Cancel“ | Verwirft Gezeichnetes ohne Rückfrage; Klick neben den Dialog ebenso | Rückfrage oder Entwurf behalten | |
| AS-349 | An die Nachricht hängen | Knopf | assistant/SketchPad.tsx:871 | 1 | sichtbar | – | `assistant.sketch.attach` „An die Nachricht hängen“ / „Attach to the message“ | Deaktiviert (leer / Maßstab ungültig) ohne Grund; kein Spinner beim Speichern | `isPending`, Grund nennen | A3 |

## Assistent – Foto groß

| ID | Element | Art | Ort | Tiefe | Sichtbar | Gebraucht wenn | Text de / en | Problem | Vorschlag | PR |
|---|---|---|---|---|---|---|---|---|---|---|
| AS-350 | Bildfenster | Dialog | assistant/AssistantPanel.tsx:1230 | 1 | bedingt | – | Name = `assistant.photo.show` bzw. Prüfansicht | `bg-black/60` ohne Token – Abdunkelung vermutlich wirkungslos; `min-h-[min(60vh,30rem)]` Einzelwert | Token `overlay-strong` | A5, A15b |
| AS-351 | Schließen | Icon-Knopf | assistant/AssistantPanel.tsx:1246 | 1 | sichtbar | – | `dialog.close` „Schließen“ / „Close“ (Kürzel Esc) | – | – | |

## Startseite – Kopfzeile

Tiefe ab Startseite.

| ID | Element | Art | Ort | Tiefe | Sichtbar | Gebraucht wenn | Text de / en | Problem | Vorschlag | PR |
|---|---|---|---|---|---|---|---|---|---|---|
| HO-001 | Titel | Überschrift | home/HomePage.tsx:173 | 0 | sichtbar | – | `home.title` „Projekte“ / „Projects“ | – | – | A12 |
| HO-002 | Projekte suchen | Feld | home/HomePage.tsx:176 | 0 | sichtbar | – | `home.search` „Projekte suchen“ / „Search projects“ (auch Platzhalter) | Sucht auch Vorlagen, Name sagt nur Projekte; kein Kürzel (Strg+F) | „Projekte und Vorlagen suchen“ | A19b, W2 |
| HO-003 | Suche leeren (X) | Icon-Knopf | home/HomePage.tsx:183 | 0 | bedingt (Text eingegeben) | – | `home.searchClear` „Suche leeren“ / „Clear search“ | Kein Tooltip | `IconButton` | A3 |
| HO-004 | Sortieren | Auswahl | home/HomePage.tsx:187 | 0 | sichtbar | – | `home.sort` „Sortieren“ / „Sort“ | – | – | A6 |
| HO-005 | Tooltip Sortieren | Tooltip | home/HomePage.tsx:197 | 0 | bei Hover | – | `home.sort` | – | – | |
| HO-006 | Zuletzt geändert | Menüeintrag | home/HomePage.tsx:207 | 1 | im Menü | – | `home.modified` „Zuletzt geändert“ / „Last changed“ | – | – | |
| HO-007 | Name | Menüeintrag | home/HomePage.tsx:207 | 1 | im Menü | – | `home.name` „Name“ / „Name“ | – | – | |
| HO-008 | Zuletzt angelegt | Menüeintrag | home/HomePage.tsx:207 | 1 | im Menü | – | `home.created` „Zuletzt angelegt“ / „Last created“ | – | – | |
| HO-009 | Reihenfolge umkehren | Schalter | home/HomePage.tsx:216 | 0 | sichtbar | – | `home.reverse` „Reihenfolge umkehren“ / „Reverse the order“ | Zeigt nicht, welche Richtung gilt (bei „Name“ unklar); eigene Selected-Farbe statt `IconToggle` | Richtung im Icon (↑/↓) und Tooltip „A→Z / Z→A“ | W2 |
| HO-010 | Tooltip Umkehren | Tooltip | home/HomePage.tsx:215 | 0 | bei Hover | – | `home.reverse` | – | – | |
| HO-011 | Neues Projekt | Knopf | home/HomePage.tsx:229 | 0 | sichtbar (gesperrt ohne SolidCraft) | – | `project.new` „Neues Projekt“ / „New project“ | Kein Kürzelhinweis (A-21) | Tooltip mit Strg+N | W2 |
| HO-012 | Öffnen … | Knopf | home/HomePage.tsx:233 | 0 | sichtbar (gesperrt) | – | `project.open` „Öffnen …“ / „Open …“ | – | – | |
| HO-013 | Importieren … | Knopf | home/HomePage.tsx:237 | 0 | sichtbar (gesperrt) | – | `home.import` „Importieren …“ / „Import …“ | Unterscheidet sich von „Als neues Projekt importieren …“ im Projektmenü | Gleicher Wortlaut | A19b |
| HO-014 | Esc schließt Startseite | Kürzel | home/HomePage.tsx:132 | Kürzel | nur Kürzel | zurück zum Projekt | – | Auch ohne offenes Projekt; kein sichtbarer „Zurück“-Knopf auf der Seite | Knopf „Zurück zum Projekt“ (`home.close` existiert) | |

## Startseite – SolidCraft-Hinweis

| ID | Element | Art | Ort | Tiefe | Sichtbar | Gebraucht wenn | Text de / en | Problem | Vorschlag | PR |
|---|---|---|---|---|---|---|---|---|---|---|
| HO-015 | SolidCraft startet | Ladezustand | home/HomePage.tsx:396 | 0 | bedingt | – | `home.offline.starting` „SolidCraft startet – gleich lassen sich Projekte öffnen.“ / „SolidCraft is starting – projects open in a moment.“ | – | – | |
| HO-016 | Titel läuft nicht | Überschrift | home/HomePage.tsx:404 | 0 | bedingt | – | `home.offline.title` „SolidCraft läuft nicht“ / „SolidCraft is not running“ | Auch bei „nicht installiert“ | Eigener Titel „SolidCraft ist nicht installiert“ | A12 |
| HO-017 | Text läuft nicht | Text | home/HomePage.tsx:405 | 0 | bedingt | – | `home.offline.body` „Projekte lassen sich erst öffnen, anlegen und importieren, wenn SolidCraft läuft.“ / „Projects open, start and import once SolidCraft runs.“ | en holprig (Projekte „öffnen sich“) | „You can open, create and import projects once SolidCraft is running.“ | A12 |
| HO-018 | SolidCraft starten | Knopf | home/HomePage.tsx:408 | 0 | bedingt (installiert) | – | `connection.start` „SolidCraft starten“ / „Start SolidCraft“ | Kein Ladezustand nach Klick | `isPending` | A3 |
| HO-019 | SolidCraft einrichten … | Knopf | home/HomePage.tsx:418 | 0 | bedingt | – | `home.offline.settings` „SolidCraft einrichten …“ / „Set up SolidCraft …“ | – | – | |

## Startseite – Projektliste

| ID | Element | Art | Ort | Tiefe | Sichtbar | Gebraucht wenn | Text de / en | Problem | Vorschlag | PR |
|---|---|---|---|---|---|---|---|---|---|---|
| HO-020 | Meine Projekte | Überschrift | home/HomePage.tsx:246 | 0 | sichtbar | – | `home.mine` „Meine Projekte“ / „My projects“ | – | – | A12 |
| HO-021 | Trefferzahl | Überschrift | home/HomePage.tsx:246 | 0 | bedingt (Suche) | – | `home.found` „{count} Treffer“ / „{count} match(es)“ | Zählt nur Projekte, Vorlagen-Treffer nicht | – | |
| HO-022 | Liste (Name) | Text | home/HomePage.tsx:293 | 0 | nur Screenreader | – | `home.list` „{count} Projekt(e)“ / „project(s)“ | – | – | |
| HO-023 | Tag-Filter | Auswahl | home/HomePage.tsx:249 | 0 | bedingt (Tags vorhanden) | – | `home.tags.filter` „Nach Tag filtern“ / „Filter by tag“ | Kein „Alle“-Chip; Tag-Icon ohne Text | „Alle“ voranstellen | |
| HO-024 | Tag-Chip | Schalter | home/HomePage.tsx:252 | 0 | bedingt | – | (Tagname) | – | – | |
| HO-025 | Liste lädt | Ladezustand | home/HomePage.tsx:266 | 0 | bedingt (`projects === null`) | – | – | **Fehlt:** nichts wird gezeigt | Kachel-Platzhalter oder `Busy` | A5, A12 |
| HO-026 | Liste nicht lesbar | Fehlerzustand | home/HomePage.tsx:111 | 0 | bedingt | – | – | **Fehlt:** Fehler wird als leere Liste behandelt → „Dein erstes Teil“ | Fehlerzustand mit „Erneut laden“ | A12 |
| HO-027 | Leer: Titel | Überschrift | home/HomePage.tsx:268 | 0 | bedingt (keine Projekte, SolidCraft da) | – | `home.emptyTitle` „Dein erstes Teil“ / „Your first part“ | Baut `EmptyState` nach | `EmptyState` nutzen | A12 |
| HO-028 | Leer: Text | Text | home/HomePage.tsx:269 | 0 | bedingt | – | `home.emptyBody` „Beschreib, was du brauchst – der Assistent baut es Schritt für Schritt. Oder fang unten mit einer Vorlage an.“ / „…“ | „Beschreib“ vs. „Beschreibe“ (AS-046) | Eine Form | A19b |
| HO-029 | Teil beschreiben | Knopf | home/HomePage.tsx:271 | 0 | bedingt | – | `home.describe` „Teil beschreiben“ / „Describe a part“ | – | – | A12 |
| HO-030 | Kein Treffer | Text | home/HomePage.tsx:287 | 0 | bedingt | – | `home.noMatch` „Kein Projekt passt zu „{query}“.“ / „No project matches “{query}”.“ | – | – | |
| HO-031 | Suche leeren (Leerzustand) | Knopf | home/HomePage.tsx:288 | 0 | bedingt | – | `home.searchClear` „Suche leeren“ / „Clear search“ | – | – | |

## Startseite – Projektkachel, Favorit, Kachelmenü

| ID | Element | Art | Ort | Tiefe | Sichtbar | Gebraucht wenn | Text de / en | Problem | Vorschlag | PR |
|---|---|---|---|---|---|---|---|---|---|---|
| HO-032 | Projektkachel | Karte | home/HomePage.tsx:471 | 0 | sichtbar | Projekt öffnen | (Projektname, Name der Schaltfläche) | Deaktiviert ohne Abblendung – wirkt klickbar; kein Rechtsklick-Menü | `opacity-disabled`; `onContextMenu` öffnet Kachelmenü | A12 |
| HO-033 | Vorschaubild / Platzhalter | Icon | home/HomePage.tsx:480 | 0 | sichtbar | – | – | Kein Ladezustand der Vorschau | – | |
| HO-034 | Projektname | Text | home/HomePage.tsx:487 | 0 | sichtbar | – | (Name, nativer `title`) | – | – | A12 |
| HO-035 | Tags auf der Kachel | Text | home/HomePage.tsx:491 | 0 | bedingt | – | (Tags · getrennt) | – | – | |
| HO-036 | Zuletzt geändert | Text | home/HomePage.tsx:496 | 0 | sichtbar | – | relativ (Intl) oder `home.justNow` „gerade eben“ / „just now“ | – | – | |
| HO-037 | Gerade geöffnet | Text | home/HomePage.tsx:496 | 0 | bedingt (offenes Projekt) | – | `home.openNow` „Gerade geöffnet“ / „Open now“ | „Gerade geöffnet“ klingt nach Zeitpunkt, gemeint ist „ist offen“ | „Geöffnet“ / „Open“ | A12 |
| HO-038 | Druckfortschritt | Text | home/HomePage.tsx:498 | 0 | bedingt | – | `parts.tile` „{printed}/{total} gedruckt“ / „{printed}/{total} printed“ | – | – | |
| HO-039 | Druckbereit | Text | home/HomePage.tsx:502 | 0 | bedingt | – | `home.check.ready` „Druckbereit“ / „Ready to print“ | `StatusDot` in `text-sm` in einer `text-xs`-Zeile | `StatusDot` mit Größe | A12 |
| HO-040 | Hinweise | Text | home/HomePage.tsx:502 | 0 | bedingt | – | `home.check.warn` „Hinweise“ / „Hints“ | Unklar, dass es um den Druck geht | „Druckbereit mit Befunden“ / „Ready to print with findings“ (A19b angeglichen) | A12 |
| HO-041 | Nicht druckbereit | Text | home/HomePage.tsx:502 | 0 | bedingt | – | `home.check.block` „Nicht druckbereit“ / „Not ready to print“ | – | – | |
| HO-042 | Anheften | Schalter | home/HomePage.tsx:305 | 0 | bei Hover / Fokus (sichtbar, wenn angeheftet) | – | `home.favorite` „„{name}“ anheften“ / „Pin “{name}”“ | Stern-Icon, Text „anheften“ (Pin); kein Tooltip | Text „Als Favorit markieren“ oder Pin-Icon; `Tip` | A3, A12 |
| HO-043 | Nicht mehr anheften | Schalter | home/HomePage.tsx:308 | 0 | bedingt | – | `home.unfavorite` „„{name}“ nicht mehr anheften“ / „Unpin “{name}”“ | wie HO-042 | – | A12 |
| HO-044 | Aktionen (…) | Icon-Knopf | home/HomePage.tsx:444 | 0 | bei Hover / Fokus | – | `home.actions` „Aktionen für {name}“ / „Actions for {name}“ | Kein Tooltip | `Tip` „Weitere Aktionen“ | A3, A12 |
| HO-045 | Öffnen | Menüeintrag | home/HomePage.tsx:453 | 1 | im Menü | – | `home.openProject` „Öffnen“ / „Open“ | Gesperrt ohne SolidCraft ohne Grund | – | A4 |
| HO-046 | Umbenennen … | Menüeintrag | home/HomePage.tsx:454 | 1 | im Menü | – | `project.rename` „Umbenennen …“ / „Rename …“ | Beim offenen Projekt ohne SolidCraft gesperrt ohne Grund | – | A4, W2 |
| HO-047 | Duplizieren | Menüeintrag | home/HomePage.tsx:455 | 1 | im Menü | – | `project.duplicate` „Duplizieren“ / „Duplicate“ | Keine Erfolgsmeldung, neue Kachel erscheint still | Toast „Kopie angelegt“ | A4, W2 |
| HO-048 | Im Explorer zeigen | Menüeintrag | home/HomePage.tsx:456 | 1 | im Menü | – | `project.reveal` „Im Explorer zeigen“ / „Show in Explorer“ | – | – | A4 |
| HO-049 | Tags … | Menüeintrag | home/HomePage.tsx:457 | 1 | im Menü | – | `home.tags.edit` „Tags …“ / „Tags …“ | – | – | A4 |
| HO-050 | Als Datei exportieren … | Menüeintrag | home/HomePage.tsx:458 | 1 | im Menü | – | `project.exportPackage` „Als Datei exportieren …“ / „Export as a file …“ | – | – | A4 |
| HO-051 | In den Papierkorb … | Menüeintrag | home/HomePage.tsx:460 | 1 | im Menü | – | `project.trash` „In den Papierkorb …“ / „Move to recycle bin …“ | Nicht als Gefahr markiert | Gefahr-Variante für Menüeinträge | A4, W2 |
| HO-052 | Aktion gescheitert | Toast | home/HomePage.tsx:120 | 1 | bedingt | – | `project.failed` „Das ging nicht: {detail}“ / „That did not work: {detail}“ | `detail` roh (oft englisch) | Aktion nennen: „Duplizieren ging nicht: …“ | A5 |

## Startseite – Vorlagen

| ID | Element | Art | Ort | Tiefe | Sichtbar | Gebraucht wenn | Text de / en | Problem | Vorschlag | PR |
|---|---|---|---|---|---|---|---|---|---|---|
| HO-053 | Überschrift Vorlagen | Überschrift | home/HomePage.tsx:328 | 0 | bedingt (≥ 1 Vorlage passt) | – | `home.templates.title` „Mit einer Vorlage beginnen“ / „Start from a template“ | Verschwindet bei Suche ohne Treffer kommentarlos | – | |
| HO-054 | Vorlage Dose mit Scharnier | Karte | home/HomePage.tsx:334 | 0 | sichtbar | – | `home.templates.items.hingedBox.name` „Dose mit Scharnier“ / „Hinged box“; `…body` „Zwei Hälften am Scharnier, … Unter „Bewegliche Teile“ klappt sie zu.“ / „… Close it under Moving parts.“ | en ohne Anführung des UI-Namens | „under “Moving parts”“ | A19b |
| HO-055 | Vorlage Verstellbarer Anschlag | Karte | home/HomePage.tsx:334 | 0 | sichtbar | – | `home.templates.items.slideStop.name` „Verstellbarer Anschlag“ / „Adjustable stop“; `…body` „Ein Anschlag, der auf einer Schwalbenschwanz-Schiene fährt …“ / „…“ | – | – | |
| HO-056 | Vorlage Gehäuse | Karte | home/HomePage.tsx:334 | 0 | sichtbar | – | `home.templates.items.housing.name` „Gehäuse“ / „Housing“; `…body` „Für Elektronik: Dome für M3-Einschmelzmuttern, … „Montage“ und „Druckplatte“ zeigen …“ / „…“ | Zwei Sätze, auf 3 Zeilen gekappt | Kürzen | |
| HO-057 | Vorlage Schild mit Text | Karte | home/HomePage.tsx:334 | 0 | sichtbar | – | `home.templates.items.sign.name` „Schild mit Text“ / „Sign with text“; `…body` „Ein Schild zum Anschrauben. Der Text ist ein Parameter: einfach den eigenen eintippen.“ / „…“ | – | – | |
| HO-058 | Vorlage Wandhalter | Karte | home/HomePage.tsx:334 | 0 | sichtbar | – | `home.templates.items.wallHolder.name` „Wandhalter“ / „Wall holder“; `…body` „Ein Haken für die Wand mit zwei Senkbohrungen.“ / „…“ | – | – | |
| HO-059 | Tooltip Vorlagentext | Tooltip | home/HomePage.tsx:355 | 0 | bei Hover | – | `home.templates.items.*.body` | Nativer `title` | – | A12 |
| HO-060 | Vorlage wird gebaut | Ladezustand | home/HomePage.tsx:353 | 0 | bedingt | – | `home.templates.building` „Wird gebaut …“ / „Building …“ | Kein Fortschritt, kein Abbrechen bei ~18 s (P-02) | Schritte anzeigen, Abbrechen | |

## Startseite – Papierkorb

| ID | Element | Art | Ort | Tiefe | Sichtbar | Gebraucht wenn | Text de / en | Problem | Vorschlag | PR |
|---|---|---|---|---|---|---|---|---|---|---|
| HO-061 | Papierkorb aufklappen | Knopf | home/TrashSection.tsx:40 | 0 | bedingt (Einträge vorhanden) | – | `home.trash.title` „Papierkorb ({count} Projekt(e))“ / „Recycle bin (… project(s))“ | – | – | A12 |
| HO-062 | Hinweis 30 Tage | Text | home/TrashSection.tsx:54 | 1 | bedingt | – | `home.trash.hint` „Gelöschte Projekte bleiben 30 Tage hier und gehen danach in den Windows-Papierkorb.“ / „…“ | – | – | |
| HO-063 | Papierkorb leeren … | Knopf | home/TrashSection.tsx:64 | 1 | bedingt | – | `home.trash.empty` „Papierkorb leeren …“ / „Empty recycle bin …“ | – | – | |
| HO-064 | Leeren-Frage | Text | home/TrashSection.tsx:57 | 2 | bedingt | – | `home.trash.emptyQuestion` „{Das Projekt / Alle # Projekte} in den Windows-Papierkorb geben?“ / „Hand {the project / all # projects} to the Windows recycle bin?“ | en „Hand … to“ ungelenk | „Move … to the Windows recycle bin?“ | A19b |
| HO-065 | Abbrechen (Leeren) | Knopf | home/TrashSection.tsx:58 | 2 | bedingt | – | `project.cancel` „Abbrechen“ / „Cancel“ | – | – | |
| HO-066 | Leeren (bestätigen) | Knopf | home/TrashSection.tsx:59 | 2 | bedingt | – | `home.trash.emptyConfirm` „Leeren“ / „Empty“ | Kein Spinner, kein Erfolgs-Toast | `isPending`; Toast | A3 |
| HO-067 | Eintrag Name | Text | home/TrashSection.tsx:76 | 1 | bedingt | – | (Name) | – | – | |
| HO-068 | Gelöscht vor … | Text | home/TrashSection.tsx:79 | 1 | bedingt | – | `home.trash.deleted` „Gelöscht {when}“ / „Deleted {when}“ | – | – | |
| HO-069 | Wiederherstellen | Knopf | home/TrashSection.tsx:81 | 1 | bedingt | – | `home.trash.restore` „Wiederherstellen“ / „Restore“ | Kein Spinner (nur alle gesperrt) | `isPending` am gedrückten | A3 |
| HO-070 | Wiederhergestellt | Toast | home/TrashSection.tsx:26 | 1 | bedingt | – | `home.trash.restored` „„{name}“ ist wieder da.“ / „“{name}” is back.“ | – | – | |
| HO-071 | Papierkorb-Fehler | Toast | home/TrashSection.tsx:29 | 1 | bedingt | – | `project.failed` (wie HO-052) | – | – | A5 |

## Startseite – Tags-Dialog

| ID | Element | Art | Ort | Tiefe | Sichtbar | Gebraucht wenn | Text de / en | Problem | Vorschlag | PR |
|---|---|---|---|---|---|---|---|---|---|---|
| HO-072 | Titel | Überschrift | home/TagsDialog.tsx:30 | 2 | sichtbar | – | `home.tags.title` „Tags für „{name}““ / „Tags for “{name}”“ | – | – | |
| HO-073 | Schließen | Icon-Knopf | home/TagsDialog.tsx:32 | 2 | sichtbar | – | `dialog.close` „Schließen“ / „Close“ | – | – | |
| HO-074 | Tags | Feld | home/TagsDialog.tsx:49 | 2 | sichtbar | – | `home.tags.label` „Tags“ / „Tags“; Platzhalter `home.tags.placeholder` „Zum Beispiel: Garage, Drucker“ / „For example: garage, printer“ | – | – | A6 |
| HO-075 | Hinweis | Text | home/TagsDialog.tsx:52 | 2 | sichtbar | – | `home.tags.hint` „Mehrere Tags mit Komma trennen. Die Startseite filtert danach.“ / „…“ | – | – | |
| HO-076 | Fehler | Fehlerzustand | home/TagsDialog.tsx:45 | 2 | bedingt | – | `project.failed` „Das ging nicht: {detail}“ | – | – | |
| HO-077 | Abbrechen | Knopf | home/TagsDialog.tsx:55 | 2 | sichtbar | – | `project.cancel` „Abbrechen“ / „Cancel“ | – | – | |
| HO-078 | Speichern | Knopf | home/TagsDialog.tsx:56 | 2 | sichtbar | – | `home.tags.save` „Speichern“ / „Save“ | Kein `isPending`, Doppelklick sendet zweimal | `isPending` | A3 |

## Gemeinsame Bausteine (`ui/`)

Tiefe „–“: Baustein, nicht selbst eine Fläche.

| ID | Element | Art | Ort | Tiefe | Sichtbar | Gebraucht wenn | Text de / en | Problem | Vorschlag | PR |
|---|---|---|---|---|---|---|---|---|---|---|
| UI-001 | `pressable` (gemeinsame Zustände) | Fokus | ui/Button.tsx:21 | – | – | jedes drückbare Element | – | Viele Eigenbauten hängen nur `pressable` an und bauen Farben selbst (AssistantPanel 9×, AgentChip 8×, HomePage 5×) | Fehlende Varianten (rund, Chip, Kachel) in `Button.tsx` aufnehmen | |
| UI-002 | Button primary | Knopf | ui/Button.tsx:30 | – | – | Hauptaktion | – | Mehrere Primärknöpfe in einer Karte (Fehlerkarte: Anmelden + ChatGPT, `AssistantPanel.tsx:436`, `:448`) | Eine Primäraktion je Karte | |
| UI-003 | Button secondary | Knopf | ui/Button.tsx:31 | – | – | – | – | – | – | |
| UI-004 | Button quiet | Knopf | ui/Button.tsx:32 | – | – | – | – | – | – | |
| UI-005 | Button danger | Knopf | ui/Button.tsx:33 | – | – | – | – | – | – | |
| UI-006 | Größen sm 24 / md 28 | Knopf | ui/Button.tsx:24 | – | – | – | – | – | – | |
| UI-007 | Busy (`isPending`) | Ladezustand | ui/Button.tsx:42 | – | – | Aktion läuft | – | Außerhalb `ui/` nirgends genutzt; Knöpfe sperren sich stattdessen still | Bei allen async Knöpfen `isPending` | A3 |
| UI-008 | `buttonClass` | Knopf | ui/Button.tsx:37 | – | – | RAC-Trigger | – | – | – | |
| UI-009 | `linkClass` | Knopf | ui/Button.tsx:76 | – | – | Link-Knopf | – | Als eigenständiger Knopf in 12 px ohne Mindesthöhe (AgentChip, Answer) – Ziel < 24 px | Variante `link` mit `min-h-control-sm` | |
| UI-010 | IconButton quiet | Icon-Knopf | ui/Button.tsx:81 | – | – | – | Pflicht-`label` = Name + Tooltip | – | – | |
| UI-011 | IconButton secondary | Icon-Knopf | ui/Button.tsx:85 | – | – | – | – | – | – | |
| UI-012 | IconButton `tooltip`-Abweichung | Tooltip | ui/Button.tsx:105 | – | – | – | – | Tooltip kann vom Namen abweichen (AS-208: „Skizze“ vs. langer Name); Tooltip an deaktiviertem Knopf erscheint vermutlich nicht | Sperrgrund außerhalb des Knopfes zeigen | A3 |
| UI-013 | IconToggle | Schalter | ui/Button.tsx:140 | – | – | – | – | Umgangen: Startseite „Umkehren“, Stern (RAC `ToggleButton` direkt) | `IconToggle` nutzen | |
| UI-014 | ToggleButton (Text) | Schalter | ui/Button.tsx:121 | – | – | – | – | Außerhalb der Galerie ungenutzt; 10 Dateien nehmen RAC `ToggleButton` direkt | Entweder nutzen oder entfernen | |
| UI-015 | `toggleSelected` | Schalter | ui/Button.tsx:112 | – | – | – | – | – | – | |
| UI-016 | Choice-Zeile (`choiceRowClass`) | Auswahl | ui/Choice.tsx:24 | – | – | Radio/Checkbox mit Text | – | – | – | A6 |
| UI-017 | `choiceInlineClass` | Auswahl | ui/Choice.tsx:30 | – | – | – | – | – | – | A6 |
| UI-018 | RadioMark | Icon | ui/Choice.tsx:38 | – | – | – | – | – | – | |
| UI-019 | CheckMark (mit unbestimmt) | Icon | ui/Choice.tsx:47 | – | – | – | – | – | – | |
| UI-020 | SwitchMark | Schalter | ui/Choice.tsx:60 | – | – | – | – | – | – | A6 |
| UI-021 | Chip-Toggle | Schalter | ui/Choice.tsx:72 | – | – | Filter | – | Kontextknöpfe und Composer-Chips sehen ähnlich aus, sind aber Eigenbauten (`ContextButtons.tsx:115`, `AssistantPanel.tsx:496`) | Chip-Varianten (Aktion, Anhang) hier aufnehmen | |
| UI-022 | Segmente | Auswahl | ui/Choice.tsx:78, :81 | – | – | – | – | – | – | A6 |
| UI-023 | Select-Trigger | Auswahl | ui/Choice.tsx:91 | – | – | – | – | Startseite baut Select mit Icon selbst nach (`home/HomePage.tsx:187`) | `SelectField` um `icon` erweitern | A6 |
| UI-024 | Listeneintrag + Häkchen | Menüeintrag | ui/Choice.tsx:100, :104 | – | – | – | – | Tastaturfokus nur als Fläche | – | |
| UI-025 | SelectField | Auswahl | ui/Choice.tsx:120 | – | – | – | – | `offset={4}` statt `POPOVER_OFFSET` (`:137`) | Konstante | A6 |
| UI-026 | SliderBar | Regler | ui/Choice.tsx:156 | – | – | – | – | – | – | A6 |
| UI-027 | Overlay (Hintergrund) | Dialog | ui/Dialog.tsx:11 | – | – | – | – | Umgangen: Foto-Lightbox (`bg-black/60`), SketchPad überschreibt mit `!` | Variante „zentriert“ und „stark abgedunkelt“ | A5 |
| UI-028 | Dialogfläche sm/lg/xl/settings | Dialog | ui/Dialog.tsx:17 | – | – | – | – | – | – | A5 |
| UI-029 | Dialogtitel | Überschrift | ui/Dialog.tsx:21 | – | – | – | – | – | – | |
| UI-030 | DialogClose | Icon-Knopf | ui/Dialog.tsx:42 | – | – | – | `dialog.close` „Schließen“ / „Close“ | Skizzenblock hat keins (AS-291) | – | |
| UI-031 | Kürzel Esc (DialogClose) | Kürzel | ui/Dialog.tsx:42 | – | Tooltip | – | `settings.keys.token.esc` „Esc“ / „Esc“ | – | – | |
| UI-032 | EmptyState | Leerzustand | ui/Feedback.tsx:7 | – | – | Leere Fläche | – | Nur 1 Nutzer (`viewer/ConnectionNotice.tsx`); Startseite und Chat bauen nach | Startseite/Chat darauf umstellen | |
| UI-033 | Busy | Ladezustand | ui/Feedback.tsx:18 | – | – | – | – | Chat hat eigenes `Working` (Shimmer) | Variante | |
| UI-034 | Statuspunkt-Farben | Icon | ui/Feedback.tsx:30 | – | – | – | – | – | – | |
| UI-035 | Badge | Text | ui/Feedback.tsx:49 | – | – | – | – | – | – | |
| UI-036 | StatusDot | Text | ui/Feedback.tsx:55 | – | – | – | – | Feste `text-sm`, passt nicht in 12-px-Zeilen (Kachel) | Größe übergeben | |
| UI-037 | Feldlabel | Text | ui/Field.tsx:8 | – | – | – | – | – | – | |
| UI-038 | Feldrahmen `fieldBox` | Feld | ui/Field.tsx:18 | – | – | – | – | Composer-Textfeld nutzt ihn nicht (eigener Kartenrand) | – | A6 |
| UI-039 | inputClass sm/md | Feld | ui/Field.tsx:25 | – | – | – | – | Rohe `<input>` im Skizzenblock (`SketchPad.tsx:677`, `:841`) | `Input` von RAC | A6 |
| UI-040 | textAreaClass | Feld | ui/Field.tsx:30 | – | – | – | – | – | – | A6 |
| UI-041 | FieldMessage | Fehlerzustand | ui/Field.tsx:33 | – | – | – | – | Skizzen-Maßstab und Composer-Fehler nutzen es nicht | – | |
| UI-042 | UnitInput | Feld | ui/Field.tsx:53 | – | – | – | `units.mmShort` „mm“ | – | – | A6 |
| UI-043 | Tabs | Auswahl | ui/Navigation.tsx:6, :15 | – | – | – | – | – | – | |
| UI-044 | Listenzeile | Auswahl | ui/Navigation.tsx:22 | – | – | – | – | – | – | |
| UI-045 | Popover | Karte | ui/Overlay.tsx:6 | – | – | – | – | – | – | |
| UI-046 | Popover-Panel | Karte | ui/Overlay.tsx:11 | – | – | – | – | Chip-Menü `offset={6}` statt `POPOVER_OFFSET` (`AgentChip.tsx:391`) | Konstante | |
| UI-047 | Menüeintrag | Menüeintrag | ui/Overlay.tsx:25 | – | – | – | – | Keine Gefahr-Variante | `menuItemDangerClass` | A4 |
| UI-048 | Menüeintrag zweizeilig | Menüeintrag | ui/Overlay.tsx:30 | – | – | – | – | – | – | A4 |
| UI-049 | Menükopf | Überschrift | ui/Overlay.tsx:33 | – | – | – | – | – | – | |
| UI-050 | Menütrenner | Text | ui/Overlay.tsx:35 | – | – | – | – | – | – | |
| UI-051 | Tooltip-Fläche | Tooltip | ui/Tooltip.tsx:6 | – | – | – | – | Native `title=` statt `Tip`: 15× AssistantPanel, 2× HomePage, 2× SourceCard | Wo Text abgeschnitten ist: `Tip` an fokussierbarem Element | A3 |
| UI-052 | Shortcut | Kürzel | ui/Tooltip.tsx:16 | – | – | – | `settings.keys.token.ctrl` „Strg“ / „Ctrl“, `…shift` „Umschalt“ / „Shift“, `…del` „Entf“ / „Del“, `…esc` „Esc“, `…space` „Leertaste“ / „Space“ | Kein Token für „Enter“ (Composer schreibt „Eingabe“ als Text) | Token `enter` „Eingabe“ / „Enter“ | A2 |
| UI-053 | Tip | Tooltip | ui/Tooltip.tsx:46 | – | – | – | – | Umgangen: eigener `TooltipTrigger` in `AssistantPanel.tsx:1173` | `IconButton` mit wechselndem Inhalt | |
| UI-054 | CadIcon | Icon | ui/CadIcon.tsx:13 | – | – | CAD-Operation | – | Im Skizzenblock nicht genutzt (Maß-Werkzeug mit Tabler-Lineal) | – | |
| UI-055 | zooIcons | Icon | ui/zooIcons.ts:6 | – | – | – | – | – | – | |
| UI-056 | tokenPx | Text | ui/tokens.ts:5 | – | – | – | – | – | – | |
| UI-057 | Galerie | Karte | ui/Gallery.tsx:580 | `?gallery` | nur Entwicklung | Screenshots aller Zustände | (fest deutsch) | Zeigt die häufigsten Eigenbauten nicht (Composer-Karte, Kontextknöpfe, Kachel, Chip) | Aufnehmen, sobald sie Bausteine sind | |
| UI-058 | Einzelwerte im Umfang | Text | assistant/AssistantPanel.tsx:260, :299, :430, :1033, :1240; assistant/ReviewLine.tsx:58; assistant/ContextButtons.tsx:115; assistant/StepCard.tsx:118; home/HomePage.tsx:170; home/TrashSection.tsx:69 | – | – | – | – | `max-w-[85%]`, `h-[5rem]`, `max-h-[4rem]`, `w-[5.5rem]`, `bg-black/60`, `w-[6rem]`, `opacity-50` (2×), `max-w-[100rem]`, `max-w-[48rem]` statt Tokens | Tokens anlegen oder vorhandene nutzen | |

# Teil 3: 3D-Bereich (Bedienelemente), Druck, Notizen


Stand 04.12.2026, `main` bei `1cdd26f6`. Teil der UI-Bestandsaufnahme 2027; Gegenstück zu
`bereiche-viewer-druck.md`. Orte relativ zu `apps/desktop/src/renderer/src`. Texte wörtlich aus
`i18n/de.json` / `i18n/en.json` (Form: „de“ / “en” (`Schlüssel`)); Texte ohne Schlüssel stehen
ohne Klammer. 718 Zeilen: 504 × VW, 180 × DR, 34 × NO.

Tiefe = Klicks ab Hauptansicht mit offenem Projekt und sichtbarem Teil (0 = sofort sichtbar).
Für das Dock zählt der Klick auf eine Fläche/Kante als 1. „Kürzel“ = nur per Taste erreichbar.

Gegen die Vorarbeit (`docs/ui-inventur.md`, `docs/audits/ui-inventar-2026-11-09.md`,
`docs/audits/ui-ux-audit-2026-11-09.md`) geprüft; dort erledigte Punkte (z. B. B-02 fehlender
Schlüssel `viewer.kind.face`, M-01 reduzierte Bewegung der Kamera, N-05 Toleranz-Assistent als
zweites Modal) sind nicht mehr aufgeführt. Bestätigte offene Punkte tragen die Audit-Nummer.

# 3D-Bereich (`viewer/`)

## 3D-Ansicht: Rahmen, Maus und Tastatur (`viewer/Viewer.tsx`)

| ID | Element | Art | Ort | Tiefe | Sichtbar | Gebraucht wenn | Text de / en | Problem | Vorschlag | PR |
|---|---|---|---|---|---|---|---|---|---|---|
| VW-001 | Name der Ansicht (`<main>`) | Text (ARIA) | viewer/Viewer.tsx:1236 | 0 | nur Screenreader | Orientierung per Screenreader | „3D-Ansicht des Teils“ / “3D view of the design” (`viewer.canvasLabel`) | Gleicher Name doppelt: `<main>` und Canvas (Viewer.tsx:1101) tragen denselben Text, wird zweimal vorgelesen | Canvas als `role="img"` mit eigenem Namen („3D-Modell“), `<main>` behält „3D-Ansicht“ | |
| VW-002 | Name des Canvas | Text (ARIA) | viewer/Viewer.tsx:1101 | 0 | nur Screenreader | wie oben | „3D-Ansicht des Teils“ / “3D view of the design” (`viewer.canvasLabel`) | siehe Zeile davor | siehe Zeile davor | |
| VW-003 | Modell ausgegraut ohne Verbindung | Zustand | viewer/Viewer.tsx:1243 | 0 | bedingt: Verbindung ≠ verbunden | SolidCraft weg/sucht | – (nur 50 % Deckkraft + Graustufen) | Bei `searching`/`connecting` mit sichtbarem Modell liefert ConnectionNotice `null` (ConnectionNotice.tsx:56): Modell grau ohne jede Erklärung | Auch über einem Modell einen kleinen Chip „Verbindung zu SolidCraft …“ zeigen | |
| VW-004 | Neuaufbau-Chip | Ladezustand | viewer/Viewer.tsx:1260 | 0 | bedingt: verbunden und Spiegel baut neu | nach jeder Änderung | „SolidCraft baut neu auf“ / “Rebuilding in SolidCraft” (`viewer.rebuilding`) | de „SolidCraft baut neu auf“ vs. Statusleiste `solidcraft.rebuilding` „{name} · baut neu auf“: zwei Formulierungen für denselben Zustand | Eine Formulierung, Name aus `solidcraft.label` | A19b |
| VW-005 | Klick wählt Fläche/Kante/Ecke | Mausgeste | viewer/Viewer.tsx:549 | 0 | sichtbar (Hover-Hervorhebung) | jede Bearbeitung | – (Hilfe steht nur in `viewer.hint`, außerhalb des 3D-Bereichs) | Auswahl im 3D-Bereich nur per Maus, keine Tastaturalternative (WCAG 2.1.1); einzig Körper über den Strukturbaum | Tastaturweg: Tab in den Canvas, Pfeiltasten/Tab durch Flächen eines Körpers, Enter wählt | |
| VW-006 | Strg/Umschalt/Cmd+Klick: Auswahl ergänzen/entfernen | Kürzel | viewer/Viewer.tsx:559 | Kürzel | nur Kürzel | Abstand messen, Vereinen, Anlegen | – | Nirgends in der Oberfläche erklärt; Messen und Boolesche Aktionen brauchen es aber | In `hud.firstHint` und im Tooltip der Messzeile nennen | |
| VW-007 | Alt+Klick: genau eine Fläche/Kante im Logo | Kürzel | viewer/Viewer.tsx:557 | Kürzel | nur Kürzel | Logo-Flächen einzeln wählen | erklärt in `logoMove.exactHint` (Dock) | – | – | A2 |
| VW-008 | Esc hebt die Auswahl auf | Kürzel | viewer/Viewer.tsx:562 | Kürzel | nur Kürzel | Auswahl verwerfen | – | Fenster-weiter Listener, nur Eingabefelder ausgenommen: Esc in einem offenen Menü/Popover schließt es und verwirft zugleich die Auswahl | `event.defaultPrevented` prüfen bzw. nur bei Fokus im Viewport/Dock reagieren | A2 |
| VW-009 | Hover-Hervorhebung | Zustand | viewer/Viewer.tsx:437 | 0 | bei Hover | Ziel vor dem Klick erkennen | – | Cursor bleibt Pfeil über wählbaren Elementen, kein Cursorwechsel im ganzen Viewport | `cursor: pointer` bzw. Fadenkreuz bei Treffer | |
| VW-010 | Ziehen dreht um den Punkt unter dem Cursor | Mausgeste | viewer/Viewer.tsx:834 | 0 | sichtbar | Ansehen | – | Kein Greif-Cursor beim Drehen/Verschieben; Gesten nur über `viewer.hint` an anderer Stelle | `grabbing`-Cursor während Drag | |
| VW-011 | Rechtsziehen verschiebt | Mausgeste | viewer/Viewer.tsx:1174 | 0 | sichtbar | Ansehen | – | Rechtsklick belegt; es gibt kein Kontextmenü (siehe nächste Zeile) | – | B6 |
| VW-012 | Kontextmenü im Viewport | Kontextmenü | – (fehlt; kein `onContextMenu` in viewer/, notes/, print/) | – | fehlt | Aktionen an der Auswahl | – | Fehlt ganz: Einpassen, Notiz, Druckfläche, Aktionen nur über das Dock erreichbar | Kontextmenü auf Auswahl mit Dock-Aktionen, „Auswahl einpassen“, „Notiz“, „Auf dieser Fläche drucken“; Rechtsziehen erst ab Bewegungsschwelle als Pan werten | B6 |
| VW-013 | Mausrad zoomt zum Cursor | Mausgeste | viewer/Viewer.tsx:1174 | 0 | sichtbar | Ansehen | – | – | – | |
| VW-014 | Achsenkreuz unten links | Icon | viewer/Viewer.tsx:1186 | 0 | sichtbar | Orientierung | X / Y / Z (drei, nicht übersetzt nötig) | `disabled`, nicht klickbar; laut Audit B-29 ~30 px, Buchstaben kaum lesbar | Größer, Achsen als Ansichtsknöpfe klickbar | |
| VW-015 | Chat-Befehl „Ansicht von oben“ | Kürzel (Sprachbefehl) | viewer/ViewTools.tsx:314 | Kürzel | nur Chat | Ansicht ohne Maus wechseln | – (Text kommt aus `assistant/localCommand`) | Nicht auffindbar; kein Hinweis in Tooltips | In Tooltip der Ansichtsknöpfe erwähnen | |

## Werkzeugleiste der Ansicht (`viewer/ViewTools.tsx`)

| ID | Element | Art | Ort | Tiefe | Sichtbar | Gebraucht wenn | Text de / en | Problem | Vorschlag | PR |
|---|---|---|---|---|---|---|---|---|---|---|
| VW-016 | Werkzeugleiste | Text (ARIA) / Gruppe | viewer/ViewTools.tsx:334 | 0 | bedingt: Modell mit Körper oder Skizze | immer | „Ansicht“ / “View” (`viewer.views.toolbar`) | `role="toolbar"` auf einem `div` ohne Pfeiltasten-Navigation: jeder der bis zu 13 Knöpfe ist ein eigener Tab-Stopp (APG Toolbar) | React-Aria-`Toolbar` verwenden | B6 |
| VW-017 | Einpassen | Icon-Knopf | viewer/ViewTools.tsx:344 | 0 | sichtbar | Teil ganz sehen | „Einpassen“ / “Fit” (`viewer.views.fit`) | – | – | |
| VW-018 | Tooltip Einpassen | Tooltip | viewer/ViewTools.tsx:343 | 0 | bei Hover | – | „Einpassen (F)“ / “Fit (F)” aus `viewer.views.fit` + Kürzel | Eigene `Tip`-Kopie (ViewTools.tsx:45) statt `ui/Tooltip`-`Tip` mit `shortcut` | `ui/Tooltip` `Tip` mit `shortcut`-Prop | |
| VW-019 | F | Kürzel | viewer/ViewTools.tsx:37 | Kürzel | im Tooltip genannt | Einpassen | – | – | – | A2 |
| VW-020 | Auswahl einpassen | Icon-Knopf | viewer/ViewTools.tsx:344 | 0 | sichtbar | auf Auswahl zoomen | „Auswahl einpassen“ / “Fit selection” (`viewer.views.selection`) | Ohne Auswahl aktiv und macht still dasselbe wie Einpassen (Viewer.tsx:822) | Ohne Auswahl deaktivieren mit Grund im Tooltip | B6 |
| VW-021 | Tooltip Auswahl einpassen | Tooltip | viewer/ViewTools.tsx:343 | 0 | bei Hover | – | „Auswahl einpassen (Shift+F)“ / “Fit selection (Shift+F)” | Kürzel-Schreibweise uneinheitlich: hier „Shift+F“ (englisch in de), im Darstellungsmenü „⇧1“, in `dimensions.typeNew` „Umschalt“, in Notizen „Strg+Enter“ | Eine Kürzel-Darstellung (de „Umschalt+F“, en “Shift+F”) über eine gemeinsame Funktion | A19b |
| VW-022 | Umschalt+F | Kürzel | viewer/ViewTools.tsx:290 | Kürzel | im Tooltip genannt | Auswahl einpassen | – | – | – | A2 |
| VW-023 | Isometrisch | Icon-Knopf | viewer/ViewTools.tsx:344 | 0 | sichtbar | Standardansicht | „Isometrisch“ / “Isometric” (`viewer.views.iso`) | – | – | |
| VW-024 | Tooltip Isometrisch | Tooltip | viewer/ViewTools.tsx:343 | 0 | bei Hover | – | „Isometrisch (0)“ / “Isometric (0)” | – | – | |
| VW-025 | 0 | Kürzel | viewer/ViewTools.tsx:37 | Kürzel | im Tooltip genannt | Iso-Ansicht | – | – | – | A2 |
| VW-026 | 1 = Vorne | Kürzel | viewer/ViewTools.tsx:37 | Kürzel | nur Kürzel | Normalansicht | „Vorne“ / “Front” (`viewer.views.front`) | Nirgends angezeigt (ViewCube-Flächen ohne Kürzel-Tooltip) | Kürzel im ViewCube-Tooltip je Fläche | B6 |
| VW-027 | 3 = Rechts | Kürzel | viewer/ViewTools.tsx:37 | Kürzel | nur Kürzel | Normalansicht | „Rechts“ / “Right” (`viewer.views.right`) | wie oben | wie oben | B6 |
| VW-028 | 7 = Oben | Kürzel | viewer/ViewTools.tsx:37 | Kürzel | nur Kürzel | Normalansicht | „Oben“ / “Top” (`viewer.views.top`) | wie oben | wie oben | B6 |
| VW-029 | Strg+1 = Hinten | Kürzel | viewer/ViewTools.tsx:39 | Kürzel | nur Kürzel | Gegenansicht | „Hinten“ / “Back” (`viewer.views.back`) | Nicht auffindbar | wie oben | B6 |
| VW-030 | Strg+3 = Links | Kürzel | viewer/ViewTools.tsx:39 | Kürzel | nur Kürzel | Gegenansicht | „Links“ / “Left” (`viewer.views.left`) | Nicht auffindbar | wie oben | B6 |
| VW-031 | Strg+7 = Unten | Kürzel | viewer/ViewTools.tsx:39 | Kürzel | nur Kürzel | Gegenansicht | „Unten“ / “Bottom” (`viewer.views.bottom`) | Nicht auffindbar | wie oben | B6 |
| VW-032 | Kürzel-Empfänger der Ansicht | Kürzel | viewer/ViewTools.tsx:278 | Kürzel | – | alle Ansichts-Kürzel | – | Fenster-weit, ausgenommen nur Textfelder (ViewTools.tsx:280): bei offenem Einstellungsdialog oder Menü schalten M, 5, 0, F usw. die verdeckte Ansicht um | Nur auslösen, wenn kein Modal offen ist (`[aria-modal]` prüfen) | A2 |
| VW-033 | Bemaßungen | Icon-Knopf (Schalter) | viewer/ViewTools.tsx:358 | 0 | sichtbar | Maße sehen/ändern | „Bemaßungen“ / “Dimensions” (`dimensions.tool`) | – | – | |
| VW-034 | Tooltip Bemaßungen | Tooltip | viewer/ViewTools.tsx:357 | 0 | bei Hover | – | „Bemaßungen (M)“ / “Dimensions (M)” | – | – | |
| VW-035 | M | Kürzel | viewer/ViewTools.tsx:296 | Kürzel | im Tooltip genannt | Maße an/aus | – | – | – | A2 |
| VW-036 | Alle Bemaßungen | Icon-Knopf (Schalter) | viewer/ViewTools.tsx:373 | 0 | sichtbar; deaktiviert, solange Bemaßungen aus | alle Maße statt nur des Features | „Alle Bemaßungen“ / “All dimensions” (`dimensions.all`) | Deaktiviert ohne Begründung: React-Aria-Tooltips erscheinen an deaktivierten Knöpfen nicht. Icon (Lineal) neben dem Bemaßungs-Icon schwer unterscheidbar | Begründung als Tooltip am Wrapper oder Knopf ganz ausblenden; eindeutigeres Icon bzw. Menü „Bemaßungen: aus / Feature / alle“ | A3 |
| VW-037 | Tooltip Alle Bemaßungen | Tooltip | viewer/ViewTools.tsx:372 | 0 | bei Hover (nur wenn aktiv) | – | „Alle Bemaßungen“ / “All dimensions” (`dimensions.all`) | Kein Kürzel | – | |
| VW-038 | Orthografisch/Perspektivisch | Icon-Knopf (Schalter) | viewer/ViewTools.tsx:387 | 0 | sichtbar | Projektion wechseln | „Orthografisch“ / “Orthographic” (`viewer.views.ortho`) | aria-label immer „Orthografisch“, Tooltip nennt den aktuellen Zustand, Icon zeigt ebenfalls den Zustand: unklar, ob Zustand oder Aktion | Segment „Perspektive / Orthografisch“ oder Tooltip „Projektion: …“ | B6 |
| VW-039 | Tooltip Projektion | Tooltip | viewer/ViewTools.tsx:386 | 0 | bei Hover | – | „Orthografisch (5)“ bzw. „Perspektivisch“ / “Perspective” (`viewer.views.perspective`) + „(5)“ | siehe oben | siehe oben | B6 |
| VW-040 | 5 | Kürzel | viewer/ViewTools.tsx:298 | Kürzel | im Tooltip genannt | Projektion | – | – | – | A2 |
| VW-041 | Darstellung | Icon-Knopf (Menü) | viewer/ViewTools.tsx:68 | 0 | sichtbar | Darstellungsart wählen | „Darstellung“ / “Display” (`viewer.display.title`) | Icon (IconBoxMultiple) zeigt den aktiven Modus nicht | Icon des aktiven Modus im Knopf | |
| VW-042 | Tooltip Darstellung | Tooltip | viewer/ViewTools.tsx:67 | 0 | bei Hover | – | „Darstellung“ / “Display” (`viewer.display.title`) | Kein Kürzel-Hinweis (Umschalt+1–5 nur im Menü) | „Darstellung (Umschalt+1–5)“ | |
| VW-043 | Menü Darstellung | Menü | viewer/ViewTools.tsx:73 | 1 | im Menü | – | „Darstellung“ / “Display” (`viewer.display.title`) | – | – | |
| VW-044 | Schattiert mit Kanten | Menüeintrag | viewer/ViewTools.tsx:86 | 1 | im Menü | – | „Schattiert mit Kanten“ / “Shaded with edges” (`viewer.display.shadedEdges`) + „⇧1“ | – | – | A4 |
| VW-045 | Schattiert | Menüeintrag | viewer/ViewTools.tsx:86 | 1 | im Menü | – | „Schattiert“ / “Shaded” (`viewer.display.shaded`) + „⇧2“ | – | – | A4 |
| VW-046 | Verdeckte Kanten | Menüeintrag | viewer/ViewTools.tsx:86 | 1 | im Menü | – | „Verdeckte Kanten“ / “Hidden edges” (`viewer.display.hiddenEdges`) + „⇧3“ | – | – | A4 |
| VW-047 | Röntgen | Menüeintrag | viewer/ViewTools.tsx:86 | 1 | im Menü | – | „Röntgen“ / “X-ray” (`viewer.display.xray`) + „⇧4“ | – | – | A4 |
| VW-048 | Drahtgitter | Menüeintrag | viewer/ViewTools.tsx:86 | 1 | im Menü | – | „Drahtgitter“ / “Wireframe” (`viewer.display.wireframe`) + „⇧5“ | – | – | A4 |
| VW-049 | Umschalt+1 … 5 | Kürzel | viewer/ViewTools.tsx:292 | Kürzel | im Menü genannt | Darstellung | – | „⇧“-Symbol unter Windows unüblich (Windows zeigt „Umschalt“) | Plattformübliche Schreibweise | A2 |
| VW-050 | Schnitt | Icon-Knopf (Schalter) | viewer/ViewTools.tsx:403 | 0 | sichtbar | ins Teil sehen | „Schnitt“ / “Section” (`viewer.section.title`) | Kein Kürzel | – | |
| VW-051 | Tooltip Schnitt | Tooltip | viewer/ViewTools.tsx:402 | 0 | bei Hover | – | „Schnitt“ / “Section” (`viewer.section.title`) | – | – | |
| VW-052 | Explosionsansicht | Icon-Knopf (Schalter) | viewer/ViewTools.tsx:417 | 0 | bedingt: mehr als ein Körper | Baugruppe ansehen | „Explosionsansicht“ / “Exploded view” (`viewer.explode.title`) | Knopf erscheint/verschwindet je nach Teilezahl, die Leiste springt | – | |
| VW-053 | Tooltip Explosionsansicht | Tooltip | viewer/ViewTools.tsx:416 | 0 | bei Hover | – | „Explosionsansicht“ / “Exploded view” (`viewer.explode.title`) | – | – | |
| VW-054 | Bewegliche Teile | Icon-Knopf (Schalter) | viewer/ViewTools.tsx:432 | 0 | bedingt: Design hat Gelenke | Gelenke bewegen | „Bewegliche Teile“ / “Moving parts” (`viewer.joints.title`) | Icon IconHandMove ist in CAD-Apps das Verschieben-/Pan-Symbol | Gelenk-Icon (z. B. Scharnier) | |
| VW-055 | Tooltip Bewegliche Teile | Tooltip | viewer/ViewTools.tsx:431 | 0 | bei Hover | – | „Bewegliche Teile“ / “Moving parts” (`viewer.joints.title`) | – | – | |
| VW-056 | Bewegung abspielen / anhalten | Icon-Knopf | viewer/ViewTools.tsx:440 | 0 | bedingt: abspielbare Gelenke | Mechanik vorführen | „Bewegung abspielen“ / “Play the motion” (`viewer.joints.playTool`) · „Bewegung anhalten“ / “Pause the motion” (`viewer.joints.pauseTool`) | – | – | |
| VW-057 | Tooltip Bewegung | Tooltip | viewer/ViewTools.tsx:439 | 0 | bei Hover | – | wie Knopf | – | – | |
| VW-058 | Zusammenbau | Icon-Knopf (Schalter) | viewer/ViewTools.tsx:456 | 0 | bedingt: mehr als ein Körper | Montagefolge abspielen | „Zusammenbau“ / “Assembly” (`assembly.title`) | Startet beim Öffnen sofort die Wiedergabe (ViewTools.tsx:461); Name „Zusammenbau“ steht direkt neben dem Segment „Zusammengebaut“ | Erst pausiert öffnen oder Tooltip „Zusammenbau abspielen“; Begriffe trennen („Montage“) | |
| VW-059 | Tooltip Zusammenbau | Tooltip | viewer/ViewTools.tsx:455 | 0 | bei Hover | – | „Zusammenbau“ / “Assembly” (`assembly.title`) | – | – | |
| VW-060 | Umschalter Zusammengebaut/Platte | Auswahl (Segment) | viewer/ViewTools.tsx:473 | 0 | bedingt: mehr als ein Körper | Druckplatte ansehen | „Zusammengebaut oder auf der Druckplatte zeigen“ / “Show assembled or on the print plate” (`plate.switch`) | Einziger Textknopf in einer Icon-Leiste; bricht in schmalen Fenstern in eine zweite Reihe (Audit B-17) | – | B6 |
| VW-061 | Zusammengebaut | Auswahl (Segment) | viewer/ViewTools.tsx:484 | 0 | bedingt | – | „Zusammengebaut“ / “Assembled” (`plate.assembled`) | Doppelt belegt mit `viewer.explode.assembled` (Reglerende) | – | B6 |
| VW-062 | Platte | Auswahl (Segment) | viewer/ViewTools.tsx:488 | 0 | bedingt | – | „Platte“ / “Plate” (`plate.plate`) | de „Platte“ knapp, en “Plate” | „Druckplatte“ / “Print plate” | A19b, B6 |

## Schnitt-Panel (`viewer/ViewTools.tsx`, `SectionPanel`)

| ID | Element | Art | Ort | Tiefe | Sichtbar | Gebraucht wenn | Text de / en | Problem | Vorschlag | PR |
|---|---|---|---|---|---|---|---|---|---|---|
| VW-063 | Schnitt-Panel | Gruppe | viewer/ViewTools.tsx:123 | 1 | bedingt: Schnitt an | – | „Schnitt“ / “Section” (`viewer.section.title`) | Kein Schließen-Knopf im Panel, Esc schließt nicht | Esc und ×-Knopf | |
| VW-064 | Überschrift Schnitt | Überschrift | viewer/ViewTools.tsx:130 | 1 | bedingt | – | „Schnitt“ / “Section” (`viewer.section.title`) | Explosions- und Gelenk-Panel haben keine sichtbare Überschrift: uneinheitlich | Alle Ansichts-Panels mit Titel | |
| VW-065 | Schnittachse (Gruppe) | Auswahl (Segment) | viewer/ViewTools.tsx:132 | 1 | bedingt | Achse wählen | „Schnittachse“ / “Section axis” (`viewer.section.axis`) | Bei Flächenausrichtung ist keine Achse gewählt (leere Auswahl), ohne Hinweis | – | |
| VW-066 | X / Y / Z | Knopf (Schalter) | viewer/ViewTools.tsx:144 | 1 | bedingt | – | sichtbar „X“/„Y“/„Z“; Name „Quer zu {axis} schneiden“ / “Cut across {axis}” (`viewer.section.along`) | Kein Tooltip (nur ARIA-Name) | `Tip` mit „Quer zu X schneiden“ | A3 |
| VW-067 | An der gewählten Fläche ausrichten | Icon-Knopf (Schalter) | viewer/ViewTools.tsx:150 | 1 | bedingt; deaktiviert ohne ebene Fläche | Schnitt an einer Fläche | „An der gewählten Fläche ausrichten“ / “Align to the selected face” (`viewer.section.alignFace`) | Deaktiviert ohne sichtbaren Grund am Knopf (Tooltip fehlt bei disabled); Grund steht nur im Hinweis darunter | Tooltip am Wrapper | |
| VW-068 | Tooltip Ausrichten | Tooltip | viewer/ViewTools.tsx:149 | 1 | bei Hover (nur aktiv) | – | „An der gewählten Fläche ausrichten“ / “Align to the selected face” (`viewer.section.alignFace`) | – | – | |
| VW-069 | Andere Seite zeigen | Icon-Knopf | viewer/ViewTools.tsx:165 | 1 | bedingt | Schnittseite wechseln | „Andere Seite zeigen“ / “Show the other side” (`viewer.section.flip`) | Wirkt als Umschalter, zeigt aber keinen gedrückten Zustand | `ToggleButton` mit `isSelected={flip}` | |
| VW-070 | Tooltip Andere Seite | Tooltip | viewer/ViewTools.tsx:164 | 1 | bei Hover | – | „Andere Seite zeigen“ / “Show the other side” (`viewer.section.flip`) | – | – | |
| VW-071 | Regler Schnittlage | Regler | viewer/ViewTools.tsx:177 | 1 | bedingt | Schnitt verschieben | „Wo der Schnitt liegt“ / “Where the section cuts” (`viewer.section.position`) (nur ARIA) | Keine sichtbare Beschriftung | – | A6 |
| VW-072 | Feld Lage „X =“ | Feld | viewer/ViewTools.tsx:196 | 1 | bedingt: Achsenschnitt | genaue Lage tippen | sichtbar „{Achse} =“ (fest im Code) + „mm“ / “mm” (`units.mmShort`) | Beschriftung „X =“ nicht übersetzbar; Schritt 0,5 mm | – | |
| VW-073 | Abstand von der Fläche | Text | viewer/ViewTools.tsx:191 | 1 | bedingt: an Fläche ausgerichtet | – | „{value, number, ::.# unit/millimeter} von der Fläche“ / “{value, number, ::.# unit/millimeter} from the face” (`viewer.section.fromFace`) | Nur Anzeige: bei Flächenausrichtung lässt sich der Abstand nicht eintippen | Ebenfalls als Zahlenfeld | |
| VW-074 | Hinweis Fläche wählen | Text | viewer/ViewTools.tsx:212 | 1 | bedingt: keine ebene Fläche gewählt | – | „Wähle eine ebene Fläche, um an ihr entlang zu schneiden.“ / “Select a flat face to cut along it.” (`viewer.section.faceHint`) | – | – | |

## Explosions-Panel (`viewer/ViewTools.tsx`, `ExplodePanel`)

| ID | Element | Art | Ort | Tiefe | Sichtbar | Gebraucht wenn | Text de / en | Problem | Vorschlag | PR |
|---|---|---|---|---|---|---|---|---|---|---|
| VW-075 | Explosions-Panel | Gruppe | viewer/ViewTools.tsx:222 | 1 | bedingt: Explosion an, > 1 Körper | – | „Explosionsansicht“ / “Exploded view” (`viewer.explode.title`) (nur ARIA) | Keine sichtbare Überschrift, kein Schließen | wie Schnitt-Panel | |
| VW-076 | Regler Abstand der Teile | Regler | viewer/ViewTools.tsx:229 | 1 | bedingt | – | „Wie weit die Teile auseinander stehen“ / “How far the parts are apart” (`viewer.explode.amount`) (nur ARIA) | – | – | A6 |
| VW-077 | Reglerende links | Text | viewer/ViewTools.tsx:241 | 1 | bedingt | – | „Zusammengebaut“ / “Assembled” (`viewer.explode.assembled`) | – | – | |
| VW-078 | Reglerende rechts | Text | viewer/ViewTools.tsx:242 | 1 | bedingt | – | „Auseinander“ / “Apart” (`viewer.explode.apart`) | – | – | |
| VW-079 | Hinweis nur zum Ansehen | Text | viewer/ViewTools.tsx:246 | 1 | bedingt | – | „Nur zum Ansehen: Auswählen, Notizen und Maße sind wieder da, sobald die Ansicht zu ist.“ / “For looking only: selecting, notes and dimensions come back when the view is closed.” (`viewer.explode.hint`) | – | – | |

## Gelenk-Panel (`viewer/JointPanel.tsx`)

| ID | Element | Art | Ort | Tiefe | Sichtbar | Gebraucht wenn | Text de / en | Problem | Vorschlag | PR |
|---|---|---|---|---|---|---|---|---|---|---|
| VW-080 | Gelenk-Panel | Gruppe | viewer/JointPanel.tsx:261 | 1 | bedingt: „Bewegliche Teile“ an | Mechanik prüfen | „Bewegliche Teile“ / “Moving parts” (`viewer.joints.title`) (nur ARIA) | Keine sichtbare Überschrift, kein Schließen | Titelzeile mit × | |
| VW-081 | Regler je Gelenkwert | Regler | viewer/JointPanel.tsx:280 | 1 | bedingt | Gelenk stellen | Beschriftung = Gelenkname aus SolidCraft (JointPanel.tsx:304) | Während SolidCraft fährt nur deaktiviert, kein Fortschritt | `Busy`/Spinner neben dem Regler | |
| VW-082 | Folger-Beschriftung | Text | viewer/JointPanel.tsx:278 | 1 | bedingt: gekoppeltes Gelenk | – | „{name} (folgt {driver}, nur in der Ansicht gekoppelt)“ / “{name} (follows {driver}, coupled in the view only)” (`viewer.joints.follows`) | Lang; Regler deaktiviert ohne weiteren Hinweis | – | |
| VW-083 | Wertanzeige | Text | viewer/JointPanel.tsx:306 | 1 | bedingt | – | Zahl mit Einheit (Intl) | – | – | |
| VW-084 | Abspielen je Gelenk | Icon-Knopf | viewer/JointPanel.tsx:311 | 1 | bedingt: abspielbar | – | „{name} abspielen“ / “Play {name}” (`viewer.joints.play`) · „{name} anhalten“ / “Pause {name}” (`viewer.joints.pause`) | Deaktiviert, wenn ein anderes spielt, ohne Grund | – | A3 |
| VW-085 | Alle abspielen / anhalten | Knopf | viewer/JointPanel.tsx:333 | 1 | bedingt: > 1 abspielbar | – | „Alle abspielen“ / “Play all” (`viewer.joints.playAll`) · „Alle anhalten“ / “Pause all” (`viewer.joints.pauseAll`) | – | – | |
| VW-086 | Reihenfolge | Auswahl (Segment) | viewer/JointPanel.tsx:346 | 1 | bedingt: > 1 abspielbar | – | „Reihenfolge“ / “Order” (`viewer.joints.order`) (nur ARIA) | Keine sichtbare Beschriftung der Gruppe | – | |
| VW-087 | Nacheinander | Icon-Knopf (Segment) | viewer/JointPanel.tsx:358 | 1 | bedingt | – | „Nacheinander“ / “One after the other” (`viewer.joints.inTurn`) | – | – | |
| VW-088 | Tooltip Nacheinander | Tooltip | viewer/JointPanel.tsx:357 | 1 | bei Hover | – | „Nacheinander“ / “One after the other” (`viewer.joints.inTurn`) | – | – | |
| VW-089 | Alle zusammen | Icon-Knopf (Segment) | viewer/JointPanel.tsx:363 | 1 | bedingt | – | „Alle zusammen“ / “All together” (`viewer.joints.together`) | Icon IconArrowsRight uneindeutig | – | |
| VW-090 | Tooltip Alle zusammen | Tooltip | viewer/JointPanel.tsx:362 | 1 | bei Hover | – | „Alle zusammen“ / “All together” (`viewer.joints.together`) | – | – | |
| VW-091 | Tempo | Auswahl (Segment) | viewer/JointPanel.tsx:372 | 1 | bedingt | – | „Tempo“ / “Speed” (`viewer.joints.speed`) (nur ARIA); Segmente „0,5×“, „1×“, „2×“ | Keine sichtbare Beschriftung | – | |
| VW-092 | Ablauf | Auswahl (Segment) | viewer/JointPanel.tsx:388 | 1 | bedingt | – | „Ablauf“ / “Repeat” (`viewer.joints.mode`) (nur ARIA) | de „Ablauf“ ≠ en “Repeat” (nicht gleichwertig) | de „Wiederholung“ | A19b |
| VW-093 | Hin und her | Icon-Knopf (Segment) | viewer/JointPanel.tsx:399 | 1 | bedingt | – | „Hin und her“ / “Back and forth” (`viewer.joints.bounce`) | – | – | |
| VW-094 | Tooltip Hin und her | Tooltip | viewer/JointPanel.tsx:398 | 1 | bei Hover | – | „Hin und her“ / “Back and forth” (`viewer.joints.bounce`) | – | – | |
| VW-095 | Immer von vorn | Icon-Knopf (Segment) | viewer/JointPanel.tsx:404 | 1 | bedingt | – | „Immer von vorn“ / “Start over each time” (`viewer.joints.loop`) | – | – | |
| VW-096 | Tooltip Immer von vorn | Tooltip | viewer/JointPanel.tsx:403 | 1 | bei Hover | – | „Immer von vorn“ / “Start over each time” (`viewer.joints.loop`) | – | – | |
| VW-097 | Video aufnehmen | Icon-Knopf | viewer/JointPanel.tsx:409 | 1 | bedingt | Mechanik als Video | „Video aufnehmen“ / “Record a video” (`viewer.joints.record`) | Aufnahme lässt sich nicht stoppen; „läuft“ nur über rote Icon-Farbe (JointPanel.tsx:415) | Während der Aufnahme Stopp-Knopf mit Text | |
| VW-098 | Stellung übernehmen | Knopf | viewer/JointPanel.tsx:425 | 1 | bedingt: nur in der Ansicht bewegt | Stellung ins Modell | „Stellung übernehmen“ / “Keep this position” (`viewer.joints.keep`) | – | – | |
| VW-099 | Wie konstruiert | Knopf | viewer/JointPanel.tsx:435 | 1 | bedingt | zurück in Ausgangslage | „Wie konstruiert“ / “As designed” (`viewer.joints.reset`) | Als Knopftext unklar (was passiert?) | „Auf konstruierte Stellung zurück“ | A19b |
| VW-100 | Anschlag erkannt | Text | viewer/JointPanel.tsx:452 | 1 | bedingt: Teile stoßen an | – | „Hier stoßen {a} und {b} aneinander: bei {at}. Abspielen fährt von dort zurück.“ / “{a} and {b} touch here: at {at}. Playing goes back from there.” (`viewer.joints.stopped`) | – | – | |
| VW-101 | Stelle zeigen | Knopf | viewer/JointPanel.tsx:457 | 1 | bedingt: Anschlag mit Ort | – | „Stelle zeigen“ / “Show where” (`viewer.joints.showTouch`) | – | – | |
| VW-102 | Nicht geprüft beim Zusammenspielen | Text | viewer/JointPanel.tsx:468 | 1 | bedingt | – | „Zusammen bewegt ist nicht geprüft, ob Teile aneinanderstoßen.“ / “Moved together, it is not checked whether parts touch.” (`viewer.joints.unchecked`) | – | – | |
| VW-103 | Nur in der Ansicht bewegt | Text | viewer/JointPanel.tsx:469 | 1 | bedingt | – | „Nur in der Ansicht bewegt, das Modell steht wie zuvor. Auswählen und Maße ruhen so lange.“ / “Moved in the view only; the design stands as before. Picking and dimensions rest meanwhile.” (`viewer.joints.viewOnly`) | – | – | |
| VW-104 | Video: Aufnahme läuft | Text | viewer/JointPanel.tsx:472 | 1 | bedingt | – | „Aufnahme läuft …“ / “Recording …” (`viewer.joints.video.recording`) | – | – | |
| VW-105 | Video: wird gespeichert | Text | viewer/JointPanel.tsx:472 | 1 | bedingt | – | „Video wird gespeichert …“ / “Saving the video …” (`viewer.joints.video.saving`) | – | – | |
| VW-106 | Video: gespeichert | Text | viewer/JointPanel.tsx:472 | 1 | bedingt | – | „Gespeichert als {file}“ / “Saved as {file}” (`actions.exported`) | Kein „Im Ordner zeigen“ | `actions.showInFolder` anbieten | |
| VW-107 | Video: abgebrochen | Text | viewer/JointPanel.tsx:472 | 1 | bedingt | – | „Das Video wurde nicht gespeichert.“ / “The video was not saved.” (`viewer.joints.video.cancelled`) | – | – | |
| VW-108 | Video: nicht unterstützt | Fehlerzustand | viewer/JointPanel.tsx:472 | 1 | bedingt | – | „Dieses System kann die Ansicht nicht als Video aufnehmen.“ / “This system cannot record the view as a video.” (`viewer.joints.video.unsupported`) | – | – | |
| VW-109 | Video: leer | Fehlerzustand | viewer/JointPanel.tsx:472 | 1 | bedingt | – | „Die Aufnahme enthielt kein Bild. Bitte noch einmal aufnehmen.“ / “The recording held no picture. Please record again.” (`viewer.joints.video.empty`) | – | – | |
| VW-110 | Video: fehlgeschlagen | Fehlerzustand | viewer/JointPanel.tsx:472 | 1 | bedingt | – | „Die Aufnahme ist fehlgeschlagen. Bitte noch einmal aufnehmen.“ / “The recording failed. Please record again.” (`viewer.joints.video.failed`) | – | – | |
| VW-111 | Gelenk-Fehler | Fehlerzustand | viewer/JointPanel.tsx:477 | 1 | bedingt | – | „SolidCraft hat das Gelenk nicht bewegt: {reason}“ / “SolidCraft did not move the joint: {reason}” (`viewer.joints.failed`) | `{reason}` ist die rohe SolidCraft-Meldung (englisch, bis 200 Zeichen) | Ursache übersetzen, Rohtext hinter „Details“ wie in ProbeStatus | |
| VW-112 | Hinweis Gelenke | Text | viewer/JointPanel.tsx:481 | 1 | bedingt | – | „Abspielen bewegt die Teile nur in der Ansicht. Einen Regler loslassen stellt das Teil um; so wird es exportiert und geprüft.“ / “Playing moves the parts in the view only. Letting go of a slider moves the part; that is how it is exported and checked.” (`viewer.joints.hint`) | Zwei Sätze, Fachlogik schwer verständlich | Kürzen: „Abspielen bewegt nur die Ansicht. Regler loslassen stellt das Teil um.“ | A19b |


## Ansichtswürfel (`viewer/ViewCube.tsx`)

| ID | Element | Art | Ort | Tiefe | Sichtbar | Gebraucht wenn | Text de / en | Problem | Vorschlag | PR |
|---|---|---|---|---|---|---|---|---|---|---|
| VW-113 | Ansichtswürfel | Gruppe | viewer/ViewCube.tsx:96 | 0 | sichtbar (Modell vorhanden) | Ansicht drehen | „Ansichtswürfel“ / “View cube” (`viewer.cube.title`) | Kein Home-Knopf, keine 90°-Drehpfeile, kein Ziehen (bewusst ausgelassen, ViewCube.tsx:20) | Home und Drehpfeile ergänzen | B6 |
| VW-114 | Fläche Vorne | Knopf | viewer/ViewCube.tsx:120 | 0 | sichtbar | – | „Vorne“ / “Front” (`viewer.cube.front`) | Alle sechs Flächenknöpfe haben `tabIndex=0`, auch die abgewandten, unsichtbaren (backface hidden): Tab landet auf unsichtbaren Zielen; kein Tooltip mit Kürzel | Nur sichtbare Flächen fokussierbar; Tooltip „Vorne (1)“ | B6 |
| VW-115 | Fläche Hinten | Knopf | viewer/ViewCube.tsx:120 | 0 | sichtbar | – | „Hinten“ / “Back” (`viewer.cube.back`) | wie oben | wie oben | B6 |
| VW-116 | Fläche Links | Knopf | viewer/ViewCube.tsx:120 | 0 | sichtbar | – | „Links“ / “Left” (`viewer.cube.left`) | wie oben | wie oben | B6 |
| VW-117 | Fläche Rechts | Knopf | viewer/ViewCube.tsx:120 | 0 | sichtbar | – | „Rechts“ / “Right” (`viewer.cube.right`) | wie oben | wie oben | B6 |
| VW-118 | Fläche Oben | Knopf | viewer/ViewCube.tsx:120 | 0 | sichtbar | – | „Oben“ / “Top” (`viewer.cube.top`) | Laut Audit B-21 steht „Oben“ in der Startansicht kopf | – | B6 |
| VW-119 | Fläche Unten | Knopf | viewer/ViewCube.tsx:120 | 0 | sichtbar | – | „Unten“ / “Bottom” (`viewer.cube.bottom`) | wie oben | wie oben | B6 |
| VW-120 | Kanten- und Eckzellen | Knopf | viewer/ViewCube.tsx:120 | 0 | bei Hover (leuchten auf) | Schrägansichten | – (aria-hidden, ohne Namen) | 14 px Zielgröße (< 24 px, WCAG 2.5.8); nicht per Tastatur erreichbar; Hover-Fläche `accent/35` laut Audit kaum sichtbar | Größere Zellen oder Tastaturweg (Pfeiltasten auf dem Würfel) | B6 |
| VW-121 | Fokus Würfelfläche | Fokus | viewer/ViewCube.tsx:133 | 0 | bei Tastaturfokus | – | – | Fokusring `-outline-offset-2` innerhalb einer gedrehten Fläche, bei Schräglage verzerrt | – | |

## Auswahl-Dock (`viewer/DimensionHud.tsx`)

| ID | Element | Art | Ort | Tiefe | Sichtbar | Gebraucht wenn | Text de / en | Problem | Vorschlag | PR |
|---|---|---|---|---|---|---|---|---|---|---|
| VW-122 | Dock | Gruppe (Region) | viewer/DimensionHud.tsx:328 | 1 | bedingt: etwas gewählt | jede Bearbeitung | „Auswahl“ / “Selection” (`hud.dock`) | Liegt unten rechts, Design-System nennt „selection bar (bottom centre)“ (docs/design-system.md:109): Doku veraltet | Doku angleichen | |
| VW-123 | Durchklicken bei gedrückter Strg/Umschalt | Zustand | viewer/DimensionHud.tsx:86 | 1 | bedingt: Strg/Umschalt/Cmd gehalten | zweite Fläche unter dem Dock wählen | – | Versteckt: Dock verblasst auf 35 % ohne Erklärung | Kurzer Hinweis im ersten Dock-Tipp | |
| VW-124 | Logo-Kopf | Überschrift | viewer/DimensionHud.tsx:344 | 1 | bedingt: Logo angeklickt | Logo bearbeiten | „Logo „{name}““ / “Logo “{name}”” (`logoMove.title`) · „Text „{name}““ / “Text “{name}”” (`logoMove.titleText`) | – | – | |
| VW-125 | Hinweis Alt+Klick | Text | viewer/DimensionHud.tsx:345 | 1 | bedingt: Logo | – | „Alt+Klick wählt eine einzelne Fläche oder Kante darin.“ / “Alt+click picks a single face or edge in it.” (`logoMove.exactHint`) | – | – | |
| VW-126 | Zähler Mehrfachauswahl | Text (Badge) | viewer/DimensionHud.tsx:352 | 1 | bedingt: > 1 gewählt | – | „{count} Elemente ausgewählt“ / “{count} elements selected” (`hud.selected`) | Kein ICU-Plural (immer „Elemente“; mit > 1 korrekt, aber nicht abgesichert) | Plural-Form | A19b |
| VW-127 | Einklappen / Ausklappen | Icon-Knopf | viewer/DimensionHud.tsx:358 | 1 | sichtbar im Dock | Dock verkleinern | „Einklappen: nur die Auswahl zeigen“ / “Fold: show only the selection” (`hud.fold`) · „Ausklappen“ / “Unfold” (`hud.unfold`) | Beide Texte ungleich lang/konkret | „Ausklappen: Aktionen zeigen“ | A19b |
| VW-128 | Tooltip Einklappen | Tooltip | viewer/DimensionHud.tsx:357 | 1 | bei Hover | – | wie Knopf | – | – | |
| VW-129 | Erst-Hinweis | Text | viewer/DimensionHud.tsx:139 | 1 | bedingt: einmalig beim ersten Klick | Einstieg | „Ändere die Auswahl, füge Bausteine hinzu oder sag, was passieren soll. Die Maus über einem Knopf erklärt ihn.“ / “Change the selection, add building blocks or say what should happen. Hover a button to see what it does.” (`hud.firstHint`) | Verspricht Erklärung per Maus, deaktivierte Knöpfe zeigen aber keinen Tooltip | – | |
| VW-130 | Erst-Hinweis schließen | Icon-Knopf | viewer/DimensionHud.tsx:140 | 1 | bedingt | – | „Hinweis schließen“ / “Close hint” (`hud.firstHintOk`) | – | – | |
| VW-131 | Maßfeld | Feld | viewer/DimensionHud.tsx:384 | 1 | bedingt: Kante/Zylinder mit Maß | Maß ändern | „Neue Kantenlänge“ / “New edge length” (`hud.field.length`) · „Neuer Radius“ / “New radius” (`hud.field.radius`) · „Neuer Durchmesser“ / “New diameter” (`hud.field.diameter`) · „Neuer Abstand“ / “New distance” (`hud.field.spacing`) | Kein Übernehmen-Knopf, nur Enter (Aktionen darunter haben Knöpfe) | „Übernehmen“-Knopf neben dem Feld | |
| VW-132 | ↑ / ↓ (Umschalt 10, Alt 0,1) | Kürzel | viewer/DimensionHud.tsx:391 | Kürzel | nur Kürzel (aria-keyshortcuts) | Maß schrittweise | – | Im Dock nicht sichtbar erklärt (nur in `dimensions.typeNew` am Maßlabel) | Hinweis unter dem Feld | |
| VW-133 | Enter übernimmt | Kürzel | viewer/DimensionHud.tsx:395 | Kürzel | im Status genannt | – | – | – | – | A2 |
| VW-134 | Esc setzt zurück | Kürzel | viewer/DimensionHud.tsx:398 | Kürzel | nur Kürzel | – | – | – | – | A2 |
| VW-135 | Status: wird geprüft | Ladezustand | viewer/DimensionHud.tsx:322 | 1 | bedingt | – | „Wird in SolidCraft geprüft …“ / “Trying it in SolidCraft …” (`hud.probing`) | Ohne Spinner (ProbeStatus hat einen) | ProbeStatus verwenden | |
| VW-136 | Status: direkt | Text | viewer/DimensionHud.tsx:323 | 1 | bedingt | – | „Enter ändert direkt: {label}“ / “Enter changes it directly: {label}” (`hud.direct`) | – | – | |
| VW-137 | Status: Maß wählen | Text | viewer/DimensionHud.tsx:324 | 1 | bedingt | – | „Mehrere Maße treiben das – eines wählen, dann Enter“ / “Several dimensions drive this – pick one, then Enter” (`hud.choose`) | – | – | |
| VW-138 | Status: fragt die KI | Text | viewer/DimensionHud.tsx:325 | 1 | bedingt | – | „Kein Parameter steuert das allein – Enter fragt die KI“ / “No single parameter drives this – Enter asks the assistant” (`hud.assistant.noDriver`) | de „KI“, sonst überall „Assistent“; en “assistant”: Begriffsbruch | „Enter fragt den Assistenten“ | A19b |
| VW-139 | Status: Assistent nicht bereit | Text | viewer/DimensionHud.tsx:325 | 1 | bedingt | – | „Kein Parameter steuert das allein; der Assistent ist nicht bereit“ / “No single parameter drives this, and the assistant is not ready” (`hud.noAssistant`) | – | – | |
| VW-140 | Auswahl treibender Parameter | Auswahl (Radio) | viewer/DimensionHud.tsx:439 | 1 | bedingt: mehrere Parameter | – | „Mehrere Maße treiben das – eines wählen, dann Enter“ / “Several dimensions drive this – pick one, then Enter” (`hud.choose`) (ARIA); Optionen = Parameternamen aus SolidCraft | Parameternamen roh (Code-Namen) | – | |
| VW-141 | Gruppe Ändern | Überschrift | viewer/DimensionHud.tsx:410 | 1 | bedingt | – | „Ändern“ / “Change” (`hud.group.change`) | – | – | |
| VW-142 | Gruppe Hinzufügen | Überschrift | viewer/DimensionHud.tsx:416 | 1 | bedingt: Fläche | – | „Hinzufügen“ / “Add” (`hud.group.add`) | – | – | |
| VW-143 | Gruppe Drucken | Überschrift | viewer/DimensionHud.tsx:422 | 1 | bedingt: ebene Fläche | – | „Drucken“ / “Print” (`hud.group.print`) | – | – | |
| VW-144 | Wunschfeld | Feld | viewer/DimensionHud.tsx:463 | 1 | sichtbar im Dock | Assistent an der Stelle fragen / Notiz | „Was soll hier passieren?“ / “What should happen here?” (`hud.wish`) | Bei laufendem Assistenten deaktiviert ohne Grund | – | A6 |
| VW-145 | Platzhalter Wunschfeld | Text | viewer/DimensionHud.tsx:467 | 1 | bei leerem Feld | – | „z. B. hier 3 mm Wand lassen“ / “e.g. keep 3 mm of wall here” (`hud.wishExample`) | – | – | |
| VW-146 | Enter sendet an den Assistenten | Kürzel | viewer/DimensionHud.tsx:473 | Kürzel | nur Kürzel | – | – | Ohne bereiten Assistenten passiert bei Enter still nichts | Statuszeile „Assistent nicht bereit“ | |
| VW-147 | Strg+Enter merkt als Notiz | Kürzel | viewer/DimensionHud.tsx:470 | Kürzel | nur Kürzel | – | – | Nirgends angezeigt | Kürzel im Tooltip von „Als Notiz merken“ | |
| VW-148 | Jetzt machen | Knopf | viewer/DimensionHud.tsx:482 | 1 | sichtbar im Dock | – | „Jetzt machen“ / “Do it now” (`hud.doNow`) | Deaktiviert ohne Grund, wenn der Assistent nicht bereit ist | Tooltip mit Grund | A3 |
| VW-149 | Als Notiz merken | Knopf | viewer/DimensionHud.tsx:487 | 1 | bedingt: genau eine Auswahl | – | „Als Notiz merken“ / “Keep as a note” (`hud.keepNote`) | Verschwindet bei Mehrfachauswahl ohne Hinweis | Deaktiviert lassen mit Grund | |
| VW-150 | Text an den Assistenten | Text | viewer/DimensionHud.tsx:298 | 1 | im Chat | Maß ohne Parameter ändern | „Ändere {what} von {name} von {from} mm auf {to} mm. Behalte den Rest des Teils bei.“ / “Change the {what} of {name} from {from} mm to {to} mm. Keep the rest of the part as it is.” (`hud.assistantRequest`) | – | – | |
| VW-151 | Fehlermeldung Maß | Toast | viewer/DimensionHud.tsx:197 | 1 | bedingt | – | „Das hat nicht geklappt: {detail}“ / “That did not work: {detail}” (`actions.failed`) | Rohe Fehlermeldung bis 200 Zeichen | – | A5 |
| VW-152 | Messzeile | Maßanzeige | viewer/SelectionActions.tsx:367 | 1 | bedingt: zwei Elemente | Abstand/Winkel | „Abstand {value} mm“ / “Distance {value} mm” (`hud.distance`) · „Winkel {value}°“ / “Angle {value}°” (`hud.angle`) (≈ vorangestellt, solange geschätzt) | – | – | |
| VW-153 | Tooltip geschätzt | Tooltip | viewer/SelectionActions.tsx:367 | 1 | bei Hover (nativ `title`) | – | „Aus der Ansicht gelesen; das genaue Maß von SolidCraft folgt“ / “Read from the view; SolidCraft's exact measure follows” (`hud.approximate`) | Natives `title`: nicht per Tastatur, anderer Stil | `Tip` | A3 |
| VW-154 | Ziehpfeil Maß | Griff | viewer/DimensionArrow.tsx:23 | 1 | bedingt: Maßfeld aktiv | Maß ziehen | „Ziehen ändert das Maß (Alt: Zehntel), Loslassen übernimmt“ / “Drag to change the dimension (Alt: tenths); let go to apply” (`hud.dragArrow`) (nativ `title`) | `aria-hidden`, nur Maus; Esc bricht das Ziehen nicht ab | Esc während Drag = zurück | |
| VW-155 | Cursor Greifen | Cursor | viewer/DimensionArrow.tsx:63 | 1 | bei Hover/Ziehen | – | – | – | – | |

## Auswahl-Info (`viewer/SelectionInfo.tsx`)

| ID | Element | Art | Ort | Tiefe | Sichtbar | Gebraucht wenn | Text de / en | Problem | Vorschlag | PR |
|---|---|---|---|---|---|---|---|---|---|---|
| VW-156 | Körperzeile | Text | viewer/SelectionInfo.tsx:71 | 1 | bedingt: Auswahl | – | „Körper“ / “Body” (`viewer.body`) + Name | – | – | |
| VW-157 | Ebene Fläche mit Größe | Text | viewer/SelectionInfo.tsx:39 | 1 | bedingt: ebene Fläche | – | „Flache Fläche {across, number} × {up, number} mm“ / “Flat face {across, number} × {up, number} mm” (`viewer.flatFace`) | „Flache Fläche“ doppelt gemoppelt; Werte ohne Tausenderformat ok | „Ebene Fläche …“ / “Flat face …” | A19b |
| VW-158 | Flächenart Ebene | Text | viewer/SelectionInfo.tsx:42 | 1 | bedingt | – | „Ebene“ / “Plane” (`viewer.surface.plane`) | – | – | |
| VW-159 | Flächenart Zylinder | Text | viewer/SelectionInfo.tsx:42 | 1 | bedingt | – | „Zylinder“ / “Cylinder” (`viewer.surface.cylinder`) + „Ø …“ | – | – | |
| VW-160 | Flächenart sonst | Text | viewer/SelectionInfo.tsx:42 | 1 | bedingt | – | „Fläche“ / “Surface” (`viewer.surface.other`) | „Fläche“ für Freiform sagt nichts | „Freiformfläche“ | A19b |
| VW-161 | Radius | Text | viewer/SelectionInfo.tsx:44 | 1 | bedingt | – | „Radius“ / “Radius” (`viewer.radius`) | – | – | |
| VW-162 | Flächeninhalt | Text | viewer/SelectionInfo.tsx:45 | 1 | bedingt | – | „Fläche“ / “Area” (`viewer.area`) + „{value, number, ::.#} mm²“ / “{value, number, ::.#} mm²” (`units.mm2`) | „Fläche“ als Größe und als Elementart gleich benannt | „Flächeninhalt“ | A19b |
| VW-163 | Kante mit Länge | Text | viewer/SelectionInfo.tsx:50 | 1 | bedingt: Kante | – | „Kante“ / “Edge” (`viewer.kind.edge`) | – | – | |
| VW-164 | Länge | Text | viewer/SelectionInfo.tsx:55 | 1 | bedingt | – | „Länge“ / “Length” (`viewer.length`) | Länge doppelt (Titel und Fakt) | – | |
| VW-165 | Ø bei runder Kante | Text | viewer/SelectionInfo.tsx:56 | 1 | bedingt | – | „Ø“ (fest) | – | – | |
| VW-166 | Ecke | Text | viewer/SelectionInfo.tsx:59 | 1 | bedingt: Ecke | – | „Ecke“ / “Vertex” (`viewer.kind.vertex`) | en “Vertex”, in Notiztexten “corner”: uneinheitlich | Ein Begriff je Sprache | A19b |
| VW-167 | Koordinaten der Ecke | Maßanzeige | viewer/SelectionInfo.tsx:60 | 1 | bedingt: Ecke | – | „x  y  z“ ohne Achsen und Einheit | Unbeschriftete Zahlen | „X 12,5 · Y 3 · Z 0 mm“ | |
| VW-168 | SolidCraft-Name | Tooltip | viewer/SelectionInfo.tsx:74 | 1 | bei Hover (nativ `title`) | – | roher SolidCraft-Name | Natives `title`, nicht per Tastatur | – | |

## Aktionen der Auswahl (`viewer/SelectionActions.tsx`)

| ID | Element | Art | Ort | Tiefe | Sichtbar | Gebraucht wenn | Text de / en | Problem | Vorschlag | PR |
|---|---|---|---|---|---|---|---|---|---|---|
| VW-169 | Aktionen | Gruppe | viewer/SelectionActions.tsx:197 | 1 | bedingt: Aktionen passen | – | „Aktionen“ / “Actions” (`hud.actions`) | Während der Assistent arbeitet alle deaktiviert, ohne Grund | – | A3 |
| VW-170 | Verrundung | Knopf (Chip) | viewer/SelectionActions.tsx:209 | 1 | bedingt: Kante | – | „Verrundung“ / “Fillet” (`hud.action.fillet`) | – | – | |
| VW-171 | Tooltip Verrundung | Tooltip | viewer/SelectionActions.tsx:208 | 1 | bei Hover | – | „Rundet die gewählte Kante mit einem Radius ab“ / “Rounds the picked edge off with a radius” (`hud.actionHint.fillet`) | – | – | |
| VW-172 | Fase | Knopf (Chip) | viewer/SelectionActions.tsx:209 | 1 | bedingt: Kante | – | „Fase“ / “Chamfer” (`hud.action.chamfer`) | – | – | |
| VW-173 | Tooltip Fase | Tooltip | viewer/SelectionActions.tsx:208 | 1 | bei Hover | – | „Schrägt die gewählte Kante ab“ / “Bevels the picked edge” (`hud.actionHint.chamfer`) | – | – | |
| VW-174 | Extrusion | Knopf (Chip) | viewer/SelectionActions.tsx:209 | 1 | bedingt: ebene Fläche | – | „Extrusion“ / “Extrude” (`hud.action.extrude`) | – | – | |
| VW-175 | Tooltip Extrusion | Tooltip | viewer/SelectionActions.tsx:208 | 1 | bei Hover | – | „Zieht die Fläche heraus; ein negativer Abstand schneidet hinein“ / “Pulls the face out; a negative distance cuts in” (`hud.actionHint.extrude`) | – | – | |
| VW-176 | Bohrung | Knopf (Chip) | viewer/SelectionActions.tsx:209 | 1 | bedingt | – | „Bohrung“ / “Hole” (`hud.action.hole`) | Neben dem Baustein „Schraubenloch“ zwei Wege zu einem Loch | Unterschied im Tooltip nennen | |
| VW-177 | Tooltip Bohrung | Tooltip | viewer/SelectionActions.tsx:208 | 1 | bei Hover | – | „Bohrt ein rundes Loch in die Fläche“ / “Drills a round hole into the face” (`hud.actionHint.hole`) | – | – | |
| VW-178 | Schale | Knopf (Chip) | viewer/SelectionActions.tsx:209 | 1 | bedingt | – | „Schale“ / “Shell” (`hud.action.shell`) | – | – | |
| VW-179 | Tooltip Schale | Tooltip | viewer/SelectionActions.tsx:208 | 1 | bei Hover | – | „Höhlt den Körper aus; die gewählte Fläche bleibt offen“ / “Hollows the body out; the picked face stays open” (`hud.actionHint.shell`) | – | – | |
| VW-180 | Spiegeln | Knopf (Chip) | viewer/SelectionActions.tsx:209 | 1 | bedingt | – | „Spiegeln“ / “Mirror” (`hud.action.mirror`) | – | – | |
| VW-181 | Tooltip Spiegeln | Tooltip | viewer/SelectionActions.tsx:208 | 1 | bei Hover | – | „Spiegelt den Körper an der Ebene der gewählten Fläche und vereint beide: eine Hälfte zeichnen, das Ganze bekommen“ / “Mirrors the body about the plane of the picked face and joins the two: draw one half, get the whole” (`hud.actionHint.mirror`) | Lang | – | |
| VW-182 | Reihe | Knopf (Chip) | viewer/SelectionActions.tsx:209 | 1 | bedingt | – | „Reihe“ / “Row” (`hud.action.patternLinear`) | Glossar (docs/design-system.md:91) verlangt „Lineares Muster“ / “Linear pattern” | Glossarbegriff | A19b |
| VW-183 | Tooltip Reihe | Tooltip | viewer/SelectionActions.tsx:208 | 1 | bei Hover | – | „Kopiert den Körper in einer Reihe von der gewählten Fläche weg; Kopien, die ihn berühren, werden mit ihm vereint“ / “Copies the body in a row away from the picked face; copies that touch it are joined to it” (`hud.actionHint.patternLinear`) | – | – | |
| VW-184 | Rund | Knopf (Chip) | viewer/SelectionActions.tsx:209 | 1 | bedingt: runde Fläche | – | „Rund“ / “Round” (`hud.action.patternCircular`) | Adjektiv als Befehl, unverständlich; Glossar: „Kreismuster“ / “Circular pattern” | Glossarbegriff | A19b |
| VW-185 | Tooltip Rund | Tooltip | viewer/SelectionActions.tsx:208 | 1 | bei Hover | – | „Kopiert den Körper rund um die Achse der gewählten runden Fläche, etwa Speichen um eine Nabe; wo sie sich treffen, werden sie vereint“ / “Copies the body round the axis of the picked round face, such as spokes round a hub; where they meet they are joined” (`hud.actionHint.patternCircular`) | – | – | |
| VW-186 | Aufs Bett legen | Knopf (Chip) | viewer/SelectionActions.tsx:209 | 1 | bedingt | – | „Aufs Bett legen“ / “Lay on the bed” (`hud.action.layFlat`) | Nahe Verwandtschaft zu „Auf dieser Fläche drucken“ (gleiches Icon IconArrowBarToDown, PrintFaceButton.tsx:42): zwei Funktionen, ein Symbol | Unterschied in Icon und Tooltip | |
| VW-187 | Tooltip Aufs Bett legen | Tooltip | viewer/SelectionActions.tsx:208 | 1 | bei Hover | – | „Dreht und schiebt den Körper, bis die gewählte Fläche auf dem Bett liegt“ / “Turns and moves the body so the picked face lies on the bed” (`hud.actionHint.layFlat`) | – | – | |
| VW-188 | Vereinen | Knopf (Chip) | viewer/SelectionActions.tsx:209 | 1 | bedingt: zwei Körper | – | „Vereinen“ / “Join” (`hud.action.combineJoin`) | Glossar „Kombinieren“ | – | |
| VW-189 | Tooltip Vereinen | Tooltip | viewer/SelectionActions.tsx:208 | 1 | bei Hover | – | „Vereint {tool} mit {body}“ / “Joins {tool} into {body}” (`hud.actionHint.combineJoin`) | – | – | |
| VW-190 | Abziehen | Knopf (Chip) | viewer/SelectionActions.tsx:209 | 1 | bedingt | – | „Abziehen“ / “Cut” (`hud.action.combineCut`) | – | – | |
| VW-191 | Tooltip Abziehen | Tooltip | viewer/SelectionActions.tsx:208 | 1 | bei Hover | – | „Zieht {tool} von {body} ab“ / “Cuts {tool} out of {body}” (`hud.actionHint.combineCut`) | – | – | |
| VW-192 | Schnittmenge | Knopf (Chip) | viewer/SelectionActions.tsx:209 | 1 | bedingt | – | „Schnittmenge“ / “Intersect” (`hud.action.combineIntersect`) | – | – | |
| VW-193 | Tooltip Schnittmenge | Tooltip | viewer/SelectionActions.tsx:208 | 1 | bei Hover | – | „Behält nur, was {body} und {tool} gemeinsam haben“ / “Keeps only what {body} and {tool} share” (`hud.actionHint.combineIntersect`) | – | – | |
| VW-194 | Anlegen | Knopf (Chip) | viewer/SelectionActions.tsx:209 | 1 | bedingt | – | „Anlegen“ / “Put against” (`hud.action.alignFace`) | en “Put against” holprig | en “Align to face” | |
| VW-195 | Tooltip Anlegen | Tooltip | viewer/SelectionActions.tsx:208 | 1 | bei Hover | – | „Dreht und schiebt {tool}, bis die gewählte Fläche an {body} anliegt – genau dort, wo du geklickt hast“ / “Turns and moves {tool} until the picked face lies against {body}, right where you clicked” (`hud.actionHint.alignFace`) | – | – | |
| VW-196 | Anzahl | Feld | viewer/SelectionActions.tsx:218 | 2 | bedingt: Reihe/Rund | – | „Anzahl, der Körper mitgezählt“ / “Copies, the body counted” (`hud.count`) | Formulierung holprig in beiden Sprachen | „Anzahl (mit Original)“ / “Count (incl. original)” | A19b |
| VW-197 | Größenfeld Radius | Feld | viewer/SelectionActions.tsx:246 | 2 | bedingt: Verrundung | – | „Radius“ / “Radius” (`hud.size.fillet`) | – | – | A6 |
| VW-198 | Größenfeld Fase | Feld | viewer/SelectionActions.tsx:246 | 2 | bedingt | – | „Fase“ / “Chamfer” (`hud.size.chamfer`) | Label „Fase“ = Aktionsname, Größe unklar | „Fasenbreite“ | A19b |
| VW-199 | Größenfeld Extrusion | Feld | viewer/SelectionActions.tsx:246 | 2 | bedingt | – | „Abstand (− schneidet)“ / “Distance (− cuts)” (`hud.size.extrude`) | – | – | A6 |
| VW-200 | Größenfeld Bohrung | Feld | viewer/SelectionActions.tsx:246 | 2 | bedingt | – | „Durchmesser“ / “Diameter” (`hud.size.hole`) | – | – | A6 |
| VW-201 | Größenfeld Schale | Feld | viewer/SelectionActions.tsx:246 | 2 | bedingt | – | „Wandstärke“ / “Wall thickness” (`hud.size.shell`) | – | – | A6 |
| VW-202 | Größenfeld Reihe | Feld | viewer/SelectionActions.tsx:246 | 2 | bedingt | – | „Abstand“ / “Spacing” (`hud.size.patternLinear`) | de „Abstand“ = auch `hud.spacing`, en “Spacing” vs `hud.spacing` “Distance” | – | |
| VW-203 | Enter / Esc im Größenfeld | Kürzel | viewer/SelectionActions.tsx:251 | Kürzel | Knöpfe daneben | – | – | – | – | A2 |
| VW-204 | Beschreibung ohne Größe | Text | viewer/SelectionActions.tsx:225 | 2 | bedingt: größenlose Aktion | – | Tooltip-Text `hud.actionHint.*` erneut | Wiederholt den Tooltip | – | |
| VW-205 | Werkzeugkörper behalten | Schalter (Checkbox) | viewer/SelectionActions.tsx:227 | 2 | bedingt: Vereinen/Abziehen/Schnittmenge | – | „{tool} behalten“ / “Keep {tool}” (`hud.keepTool`) | – | – | A6 |
| VW-206 | Regel nicht baubar | Fehlerzustand | viewer/SelectionActions.tsx:262 | 2 | bedingt | – | Text aus `hud.rule.*` mit Ablehnung | – | – | |
| VW-207 | Regel: Verrundung nach unten | Text | viewer/SelectionActions.tsx:304 | 2 | bedingt | – | „{count, plural, one {Die Kante zeigt} other {# der Kanten zeigen}} nach unten: Eine Verrundung beginnt dort flach und braucht deshalb Stützen.“ / “{count, plural, one {The edge faces} other {# of the edges face}} down: a fillet there starts flat, so it needs support.” (`hud.rule.downFillet`) | – | – | |
| VW-208 | Regel: am Bett | Text | viewer/SelectionActions.tsx:305 | 2 | bedingt | – | „Am Bett biegt sie sich zudem hoch.“ / “On the bed it also curls up.” (`hud.rule.downFilletBed`) | – | – | |
| VW-209 | Regel: Fase stützfrei | Text | viewer/SelectionActions.tsx:306 | 2 | bedingt | – | „Eine 45°-Fase von {chamfer} mm druckt ohne Stützen.“ / “A 45° chamfer of {chamfer} mm prints without support.” (`hud.rule.chamferFree`) | – | – | |
| VW-210 | Regel: Fase zu steil | Text | viewer/SelectionActions.tsx:306 | 2 | bedingt | – | „Eine 45°-Fase von {chamfer} mm neigt sich weiter als die {overhang}°, die {material} ohne Stützen druckt, hängt aber weniger durch als die Verrundung.“ / “A 45° chamfer of {chamfer} mm leans past the {overhang}° that {material} prints without support, but sags less than the fillet.” (`hud.rule.chamferSteep`) | Lang, schwer lesbar | Kürzen | |
| VW-211 | Stattdessen Fase | Knopf | viewer/SelectionActions.tsx:276 | 2 | bedingt: Verrundung nach unten | – | „Stattdessen Fase“ / “Chamfer instead” (`hud.rule.toChamfer`) | – | – | |
| VW-212 | Regel: Lochzugabe | Text | viewer/SelectionActions.tsx:309 | 2 | bedingt | – | „Gebohrt mit {drilled} mm: Löcher in {material} drucken etwa {allowance} mm kleiner.“ / “Drilled at {drilled} mm: holes in {material} print about {allowance} mm smaller.” (`hud.rule.holeAllowance`) | – | – | |
| VW-213 | Regel: liegendes Loch | Text | viewer/SelectionActions.tsx:311 | 2 | bedingt | – | „Das Loch liegt quer zu den Schichten: Breiter als {most} mm braucht seine Decke Stützen. Bitte den Assistenten um eine Tropfenform oder leg das Teil so, dass das Loch senkrecht steht.“ / “The hole lies across the layers: wider than {most} mm, its roof needs support. Ask the assistant for a teardrop roof, or lay the part so the hole stands upright.” (`hud.rule.lyingHole`) | Lang; Handlungsempfehlung ohne Knopf | Knopf „Tropfenform anfragen“ | |
| VW-214 | Regel: Wand druckt nicht | Text | viewer/SelectionActions.tsx:313 | 2 | bedingt | – | „Zu dünn zum Drucken: Die schmalste Linie, die ein Slicer mit dieser Düse legt, ist {least} mm. {better} mm druckt.“ / “Too thin to print: the narrowest line a slicer lays with this nozzle is {least} mm. {better} mm prints.” (`hud.rule.wallNoPrint`) | Wert `{better}` nicht per Klick übernehmbar | Knopf „{better} mm nehmen“ | |
| VW-215 | Regel: Wand dünn | Text | viewer/SelectionActions.tsx:315 | 2 | bedingt | – | „Unter zwei Linien ({least} mm) druckt die Wand schlecht; {better} mm druckt massiv.“ / “Under two lines ({least} mm) the wall prints poorly; {better} mm prints solid.” (`hud.rule.wallThin`) | wie oben | wie oben | |
| VW-216 | Regel: Linienzahl | Text | viewer/SelectionActions.tsx:317 | 2 | bedingt | – | „Keine ganze Zahl an Linien von {line} mm; {better} mm druckt sauberer.“ / “Not a whole number of {line} mm lines; {better} mm prints cleaner.” (`hud.rule.wallLines`) | wie oben | wie oben | |
| VW-217 | Regel: Boden dünn | Text | viewer/SelectionActions.tsx:319 | 2 | bedingt | – | „Ein flacher Boden oder Deckel bekommt dieselbe Dicke: unter {least} mm ({layers} Schichten) druckt er schlecht; für ihn druckt {better} mm massiv.“ / “A flat floor or lid keeps this thickness too: under {least} mm ({layers} layers) it prints poorly; for it {better} mm prints solid.” (`hud.rule.floorThin`) | wie oben | wie oben | |
| VW-218 | Übernehmen | Knopf | viewer/SelectionActions.tsx:284 | 2 | bedingt: Aktion offen | – | „Übernehmen“ / “Apply” (`hud.apply`) | Deaktiviert, bis SolidCraft geprüft hat; kein `isPending` | – | |
| VW-219 | Abbrechen | Knopf | viewer/SelectionActions.tsx:287 | 2 | bedingt | – | „Abbrechen“ / “Cancel” (`hud.cancel`) | – | – | |
| VW-220 | Fehlermeldung Aktion | Toast | viewer/SelectionActions.tsx:191 | 2 | bedingt | – | „Das hat nicht geklappt: {detail}“ / “That did not work: {detail}” (`actions.failed`) | Rohe Fehlermeldung | – | A5 |

## Prüfzeile unter Feldern (`viewer/ProbeStatus.tsx`)

| ID | Element | Art | Ort | Tiefe | Sichtbar | Gebraucht wenn | Text de / en | Problem | Vorschlag | PR |
|---|---|---|---|---|---|---|---|---|---|---|
| VW-221 | Ungültige Zahl | Fehlerzustand | viewer/ProbeStatus.tsx:18 | 2 | bedingt | – | „Gib eine Zahl ein“ / “Type a number” (`hud.invalid`) | – | – | |
| VW-222 | Wird geprüft (mit Spinner) | Ladezustand | viewer/ProbeStatus.tsx:16 | 2 | bedingt | – | „Wird in SolidCraft geprüft …“ / “Trying it in SolidCraft …” (`hud.probing`) | – | – | |
| VW-223 | Bereit | Text | viewer/ProbeStatus.tsx:18 | 2 | bedingt | – | „Vorschau in der Ansicht – Enter übernimmt, Esc bricht ab“ / “Preview in the view – Enter builds it, Escape cancels” (`hud.actionReady`) | – | – | |
| VW-224 | Abgelehnt: Geometrieprüfung | Fehlerzustand | viewer/ProbeStatus.tsx:18 | 2 | bedingt | – | „Die entstehende Form besteht SolidCrafts Geometrieprüfung nicht (etwa eine zu scharf geknickte Kurve) – eine etwas andere Größe hilft oft.“ / “The resulting shape fails SolidCraft's geometry check (such as a curve with too sharp a kink) – a slightly different size often helps.” (`hud.refused.check`) | – | – | |
| VW-225 | Abgelehnt: Schale | Fehlerzustand | viewer/ProbeStatus.tsx:18 | 2 | bedingt | – | „Die Wandstärke passt nicht zu dieser Form – probier einen kleineren Wert.“ / “The wall thickness does not fit this shape – try a smaller value.” (`hud.refused.shell`) | – | – | |
| VW-226 | Abgelehnt: Verrundung | Fehlerzustand | viewer/ProbeStatus.tsx:18 | 2 | bedingt | – | „Der Radius ist für diese Kante zu groß – probier einen kleineren Wert.“ / “The radius is too large for this edge – try a smaller value.” (`hud.refused.fillet`) | – | – | |
| VW-227 | Abgelehnt: Fase | Fehlerzustand | viewer/ProbeStatus.tsx:18 | 2 | bedingt | – | „Die Fase ist für diese Kante zu breit – probier einen kleineren Wert.“ / “The chamfer is too wide for this edge – try a smaller value.” (`hud.refused.chamfer`) | – | – | |
| VW-228 | Abgelehnt: Boolesch | Fehlerzustand | viewer/ProbeStatus.tsx:18 | 2 | bedingt | – | „Die Form lässt sich so nicht mit dem Teil verbinden – verschieb oder verkleinere sie.“ / “The shape cannot be joined to the part like this – move it or make it smaller.” (`hud.refused.boolean`) | – | – | |
| VW-229 | Abgelehnt: neben der Fläche | Fehlerzustand | viewer/ProbeStatus.tsx:18 | 2 | bedingt | – | „Das passt dort nicht auf die Fläche – zentrier es auf der Fläche oder mach es kleiner.“ / “It does not fit on the face there – centre it on the face or make it smaller.” (`hud.refused.offFace`) | – | – | |
| VW-230 | Abgelehnt: sonst | Fehlerzustand | viewer/ProbeStatus.tsx:18 | 2 | bedingt | – | „SolidCraft kann das so nicht bauen – probier einen anderen Wert.“ / “SolidCraft cannot build it like this – try another value.” (`hud.refused.other`) | – | – | |
| VW-231 | Details (aufklappbar) | Knopf (Disclosure) | viewer/ProbeStatus.tsx:22 | 2 | bedingt: Ablehnung mit Rohtext | – | „Details“ / “Details” (`hud.refused.details`) | Natives `<details>` ohne Fokusstil des Design-Systems, `cursor-default` | `Disclosure` aus React Aria | |


## Funktionsbausteine (`viewer/BlockPanel.tsx`)

| ID | Element | Art | Ort | Tiefe | Sichtbar | Gebraucht wenn | Text de / en | Problem | Vorschlag | PR |
|---|---|---|---|---|---|---|---|---|---|---|
| VW-232 | Kachel Logo / SVG | Knopf (Chip) | viewer/BlockPanel.tsx:302 | 1 | bedingt: Fläche (auch rund) | Logo aufbringen | „Logo / SVG“ / “Logo / SVG” (`blocks.tiles.logo`) | – | – | |
| VW-233 | Tooltip Logo | Tooltip | viewer/BlockPanel.tsx:301 | 1 | bei Hover | – | „Setzt eine SVG-Grafik auf die Fläche, erhaben oder vertieft“ / “Puts an SVG drawing on the face, raised or engraved” (`blocks.tileHints.logo`) | – | – | |
| VW-234 | Kachel Text | Knopf (Chip) | viewer/BlockPanel.tsx:302 | 1 | bedingt | – | „Text“ / “Text” (`blocks.tiles.text`) | – | – | |
| VW-235 | Tooltip Text | Tooltip | viewer/BlockPanel.tsx:301 | 1 | bei Hover | – | „Schreibt Text auf die Fläche, erhaben oder vertieft“ / “Writes text on the face, raised or engraved” (`blocks.tileHints.text`) | – | – | |
| VW-236 | Kachel Schraubenloch | Knopf (Chip) | viewer/BlockPanel.tsx:302 | 1 | bedingt: ebene Fläche | – | „Schraubenloch“ / “Screw hole” (`blocks.tiles.screwHole`) | Gleiches CadIcon „hole“ wie Aktion „Bohrung“ | Eigenes Icon | |
| VW-237 | Tooltip Schraubenloch | Tooltip | viewer/BlockPanel.tsx:301 | 1 | bei Hover | – | „Loch für eine Schraube mit Platz für den Kopf, auch als Reihe“ / “A hole for a screw with room for its head, also as a row” (`blocks.tileHints.screwHole`) | – | – | |
| VW-238 | Kachel Einschmelzmutter | Knopf (Chip) | viewer/BlockPanel.tsx:302 | 1 | bedingt | – | „Einschmelzmutter“ / “Heat-set insert” (`blocks.tiles.insertSeat`) | Gleiches Icon (IconNut) wie „Normteil“ (PartPanel.tsx:93) | Eigenes Icon | |
| VW-239 | Tooltip Einschmelzmutter | Tooltip | viewer/BlockPanel.tsx:301 | 1 | bei Hover | – | „Loch für eine Einschmelzmutter, auch als Reihe“ / “A hole for a heat-set insert, also as a row” (`blocks.tileHints.insertSeat`) | – | – | |
| VW-240 | Mehr … | Knopf (Chip) | viewer/BlockPanel.tsx:320 | 1 | bedingt: ebene Fläche | weitere Bausteine | „Mehr …“ / “More …” (`blocks.more`) | Sechs Bausteine erst nach Öffnen und Auswahl in einer Liste: Klicktiefe 3 | – | |
| VW-241 | Tooltip Mehr | Tooltip | viewer/BlockPanel.tsx:319 | 1 | bei Hover | – | „Weitere Bausteine: Gewindebohrung, Mutternfalle, Schraubdom, Langloch, Lippe oder Nut für Deckel, Schnapphaken“ / “More blocks: tapped hole, nut trap, screw boss, slot, lip or groove for a lid, snap fit” (`blocks.moreHint`) | – | – | |
| VW-242 | Esc schließt das Formular | Kürzel | viewer/BlockPanel.tsx:342 | Kürzel | nur Kürzel | – | – | – | – | A2 |
| VW-243 | Baustein | Auswahl | viewer/BlockPanel.tsx:354 | 2 | bedingt: „Mehr …“ | – | „Baustein“ / “Block” (`blocks.kind`) | – | – | A6 |
| VW-244 | Option Gewindebohrung | Menüeintrag | viewer/BlockPanel.tsx:354 | 3 | im Menü | – | „Gewindebohrung“ / “Tapped hole” (`blocks.kinds.tappedHole`) | – | – | |
| VW-245 | Option Schraubdom | Menüeintrag | viewer/BlockPanel.tsx:354 | 3 | im Menü | – | „Schraubdom“ / “Screw boss” (`blocks.kinds.boss`) | – | – | |
| VW-246 | Option Mutternfalle | Menüeintrag | viewer/BlockPanel.tsx:354 | 3 | im Menü | – | „Mutternfalle“ / “Nut trap” (`blocks.kinds.nutTrap`) | – | – | |
| VW-247 | Option Langloch | Menüeintrag | viewer/BlockPanel.tsx:354 | 3 | im Menü | – | „Langloch“ / “Slot” (`blocks.kinds.slot`) | – | – | |
| VW-248 | Option Lippe/Nut | Menüeintrag | viewer/BlockPanel.tsx:354 | 3 | im Menü | – | „Lippe oder Nut für Deckel“ / “Lip or groove for a lid” (`blocks.kinds.lip`) | – | – | |
| VW-249 | Option Schnapphaken | Menüeintrag | viewer/BlockPanel.tsx:354 | 3 | im Menü | – | „Schnapphaken“ / “Snap fit” (`blocks.kinds.snapFit`) | – | – | |
| VW-250 | Größe | Auswahl | viewer/BlockPanel.tsx:355 | 2 | bedingt: Baustein mit Größe | – | „Größe“ / “Size” (`blocks.size`) (Optionen „M3“ usw.) | – | – | A6 |
| VW-251 | Reihe | Überschrift | viewer/BlockPanel.tsx:361 | 2 | bedingt: Loch-Bausteine | – | „Reihe“ / “Row” (`blocks.row`) | – | – | |
| VW-252 | Anzahl quer | Feld | viewer/BlockPanel.tsx:379 | 2 | bedingt | – | „Anzahl quer“ / “Count across” (`blocks.countAcross`) (Einheit „×“) | – | – | A6 |
| VW-253 | Anzahl hoch | Feld | viewer/BlockPanel.tsx:379 | 2 | bedingt | – | „Anzahl hoch“ / “Count up” (`blocks.countUp`) | – | – | A6 |
| VW-254 | Abstand quer | Feld | viewer/BlockPanel.tsx:402 | 2 | bedingt: Anzahl > 1 | – | „Abstand quer“ / “Spacing across” (`blocks.pitchAcross`) | Erscheint erst nach Anzahl > 1, Layout springt | – | |
| VW-255 | Abstand hoch | Feld | viewer/BlockPanel.tsx:402 | 2 | bedingt | – | „Abstand hoch“ / “Spacing up” (`blocks.pitchUp`) | wie oben | – | |
| VW-256 | Durchgehend | Schalter (Checkbox) | viewer/BlockPanel.tsx:411 | 2 | bedingt: Gewindebohrung, Langloch | – | „Durchgehend“ / “Through” (`blocks.through`) | – | – | A6 |
| VW-257 | Tiefe | Feld | viewer/BlockPanel.tsx:412 | 2 | bedingt | – | „Tiefe“ / “Depth” (`blocks.depth`) | Bausteinfelder (`Length`) zeigen keinen Fehler bei ≤ 0 oder Unsinn, sie ignorieren die Eingabe still (BlockPanel.tsx:36) | `isInvalid` + Meldung | A6 |
| VW-258 | Gewinde modellieren | Schalter (Checkbox) | viewer/BlockPanel.tsx:413 | 2 | bedingt | – | „Gewinde modellieren (druckbar etwa ab M5; kleinere besser nachschneiden)“ / “Modelled thread (print it from about M5; smaller ones are better tapped)” (`blocks.modeled`) | Hilfetext in Klammern im Label, zu lang für eine Checkbox | Hilfe als Beschreibung darunter | A6 |
| VW-259 | Schraubenkopf | Auswahl | viewer/BlockPanel.tsx:418 | 2 | bedingt: Schraubenloch | – | „Schraubenkopf“ / “Screw head” (`blocks.head`) | – | – | A6 |
| VW-260 | Option Zylinderkopf | Menüeintrag | viewer/BlockPanel.tsx:420 | 3 | im Menü | – | „Zylinderkopf (Senkung)“ / “Cap screw (counterbore)” (`blocks.heads.cap`) | – | – | |
| VW-261 | Option Senkkopf | Menüeintrag | viewer/BlockPanel.tsx:420 | 3 | im Menü | – | „Senkkopf (90°)“ / “Countersunk (90°)” (`blocks.heads.countersunk`) | – | – | |
| VW-262 | Option ohne Kopf | Menüeintrag | viewer/BlockPanel.tsx:420 | 3 | im Menü | – | „Ohne Platz für den Kopf“ / “No room for the head” (`blocks.heads.none`) | – | – | |
| VW-263 | Spiel | Auswahl | viewer/BlockPanel.tsx:428 | 2 | bedingt | – | „Spiel“ / “Clearance” (`blocks.fit`) | – | – | A6 |
| VW-264 | Option Eng | Menüeintrag | viewer/BlockPanel.tsx:428 | 3 | im Menü | – | „Eng“ / “Close” (`blocks.fits.close`) | – | – | |
| VW-265 | Option Mittel | Menüeintrag | viewer/BlockPanel.tsx:428 | 3 | im Menü | – | „Mittel“ / “Normal” (`blocks.fits.normal`) | – | – | |
| VW-266 | Option Grob | Menüeintrag | viewer/BlockPanel.tsx:428 | 3 | im Menü | – | „Grob“ / “Loose” (`blocks.fits.loose`) | de „Grob“ wertend, en “Loose” | „Weit“ | A19b |
| VW-267 | Durchmesser | Feld | viewer/BlockPanel.tsx:432 | 2 | bedingt: Einschmelzmutter, Dom | – | „Durchmesser“ / “Diameter” (`blocks.diameter`) | – | – | A6 |
| VW-268 | Höhe | Feld | viewer/BlockPanel.tsx:438 | 2 | bedingt: Dom, Lippe | – | „Höhe“ / “Height” (`blocks.height`) | – | – | A6 |
| VW-269 | Schlüsselweite | Feld | viewer/BlockPanel.tsx:442 | 2 | bedingt: Mutternfalle | – | „Schlüsselweite“ / “Across flats” (`blocks.flats`) | – | – | A6 |
| VW-270 | Länge | Feld | viewer/BlockPanel.tsx:447 | 2 | bedingt: Langloch, Schnapphaken | – | „Länge“ / “Length” (`blocks.length`) | – | – | A6 |
| VW-271 | Breite | Feld | viewer/BlockPanel.tsx:448 | 2 | bedingt | – | „Breite“ / “Width” (`blocks.width`) | – | – | A6 |
| VW-272 | Richtung | Auswahl | viewer/BlockPanel.tsx:449 | 2 | bedingt: Langloch | – | „Richtung“ / “Direction” (`blocks.along`) | – | – | A6 |
| VW-273 | Option Waagrecht | Menüeintrag | viewer/BlockPanel.tsx:449 | 3 | im Menü | – | „Waagrecht“ / “Level” (`blocks.alongs.x`) | en “Level” missverständlich | en “Horizontal” | |
| VW-274 | Option Senkrecht | Menüeintrag | viewer/BlockPanel.tsx:449 | 3 | im Menü | – | „Senkrecht“ / “Upright” (`blocks.alongs.y`) | en “Upright” | en “Vertical” | |
| VW-275 | Text | Feld | viewer/BlockPanel.tsx:457 | 2 | bedingt: Text | – | „Text“ / “Text” (`blocks.text`) | Leeres Feld wird still ignoriert (BlockPanel.tsx:55), Vorschau zeigt alten Text | Leerzustand melden | A6 |
| VW-276 | Art (vertieft/erhaben) | Auswahl | viewer/BlockPanel.tsx:458 | 2 | bedingt: Text, Logo | – | „Art“ / “Kind” (`blocks.textMode`) | „Art“ nichtssagend (auch für Lippe/Nut) | „Prägung“ | A19b |
| VW-277 | Option Vertieft | Menüeintrag | viewer/BlockPanel.tsx:458 | 3 | im Menü | – | „Vertieft“ / “Engraved” (`blocks.textModes.deboss`) | – | – | |
| VW-278 | Option Erhaben | Menüeintrag | viewer/BlockPanel.tsx:458 | 3 | im Menü | – | „Erhaben“ / “Embossed” (`blocks.textModes.emboss`) | – | – | |
| VW-279 | Schrifthöhe | Feld | viewer/BlockPanel.tsx:460 | 2 | bedingt | – | „Schrifthöhe“ / “Letter height” (`blocks.textHeight`) | – | – | A6 |
| VW-280 | Fett | Schalter (Checkbox) | viewer/BlockPanel.tsx:462 | 2 | bedingt; deaktiviert ohne Fettschnitt | – | „Fett“ / “Bold” (`blocks.bold`) | Deaktiviert ohne Begründung | Hinweis „Diese Schrift hat keinen Fettschnitt“ | A6 |
| VW-281 | Logo-Datei wählen | Knopf | viewer/BlockPanel.tsx:473 | 2 | bedingt: Logo | – | „SVG-Datei wählen …“ / “Choose SVG file …” (`blocks.logoChoose`) · „Andere Datei …“ / “Other file …” (`blocks.logoOther`) | Kein Drag & Drop einer SVG auf das Formular | Datei-Ablage zulassen | |
| VW-282 | Dateiname | Text | viewer/BlockPanel.tsx:476 | 2 | bedingt | – | Dateiname | – | – | |
| VW-283 | Hintergrund weggelassen | Text | viewer/BlockPanel.tsx:482 | 2 | bedingt | – | „Hintergrund bzw. Rahmen um die Zeichnung weggelassen – er gehört nicht zum Logo.“ / “Background or frame around the drawing left out – it is not part of the logo.” (`drawingDetail.backdrop`) | – | – | |
| VW-284 | Dateiproblem: zu groß | Fehlerzustand | viewer/BlockPanel.tsx:487 | 2 | bedingt | – | „Die Datei ist größer als 512 KB – ein Logo ist meist viel kleiner; ein eingebettetes Bild lässt sich nicht bauen.“ / “The file is larger than 512 KB – a logo is usually much smaller; an embedded picture cannot be built.” (`blocks.logoProblems.tooBig`) | – | – | |
| VW-285 | Dateiproblem: kein SVG | Fehlerzustand | viewer/BlockPanel.tsx:487 | 2 | bedingt | – | „Das ist keine SVG-Zeichnung.“ / “This is no SVG drawing.” (`blocks.logoProblems.notSvg`) | – | – | |
| VW-286 | Dateiproblem: unlesbar | Fehlerzustand | viewer/BlockPanel.tsx:487 | 2 | bedingt | – | „Die Datei ließ sich nicht lesen.“ / “The file could not be read.” (`blocks.logoProblems.unreadable`) | – | – | |
| VW-287 | Dateiproblem: unsicher | Fehlerzustand | viewer/BlockPanel.tsx:487 | 2 | bedingt | – | „Die Datei enthält Skripte, eingebettete Fremdinhalte oder Verweise auf andere Dateien – aus Sicherheitsgründen liest PartBuddy sie nicht.“ / “The file holds scripts, embedded foreign content or references to other files – for safety PartBuddy does not read it.” (`blocks.logoProblems.unsafe`) | – | – | |
| VW-288 | Dateiproblem: zu komplex | Fehlerzustand | viewer/BlockPanel.tsx:487 | 2 | bedingt | – | „Die Zeichnung ist zu verschachtelt oder hat zu viele Formen für eine Skizze.“ / “The drawing nests too deeply or has too many shapes for a sketch.” (`blocks.logoProblems.tooComplex`) | – | – | |
| VW-289 | Dateiproblem: leer | Fehlerzustand | viewer/BlockPanel.tsx:487 | 2 | bedingt | – | „Die Zeichnung hat weder gefüllte Flächen noch Linien. Text lässt sich nicht bauen – im Zeichenprogramm in Pfade umwandeln.“ / “The drawing has neither filled areas nor lines. Text cannot be built – convert it to paths in the drawing program.” (`blocks.logoProblems.empty`) | – | – | |
| VW-290 | Detailprüfung der Zeichnung | Text | viewer/BlockPanel.tsx:495 | 2 | bedingt | – | Texte `drawingDetail.*` (Komponente in assistant/) | Nicht hier inventarisiert (assistant/) | – | |
| VW-291 | Auf die Flächenmitte | Schalter (Checkbox) | viewer/BlockPanel.tsx:505 | 2 | bedingt: Logo | – | „Auf die Flächenmitte“ / “On the middle of the face” (`blocks.logoCentre`) | Doppelt zu „Mittig“-Knopf der Positionssteuerung | Einen Weg wählen | |
| VW-292 | Je Farbe ein Körper | Schalter (Checkbox) | viewer/BlockPanel.tsx:510 | 2 | bedingt: Logo mit ≥ 2 Farben | – | „Je Farbe ein Körper ({count} Farben, Mehrfarbdruck)“ / “A body per colour ({count} colours, multi-colour print)” (`blocks.logoColours`) | – | – | A6 |
| VW-293 | Farbmuster | Icon | viewer/BlockPanel.tsx:511 | 2 | bedingt | – | – (aria-hidden) | Farben nur visuell | – | |
| VW-294 | Anzahl Farben | Auswahl | viewer/BlockPanel.tsx:518 | 2 | bedingt: > 2 Farben | – | „Anzahl Farben (Filamente)“ / “Number of colours (filaments)” (`blocks.logoMost`) | – | – | A6 |
| VW-295 | Hinweis Farben vertieft | Text | viewer/BlockPanel.tsx:531 | 2 | bedingt | – | „Die Farben liegen bündig in einer Tasche ihrer Form; jede Farbe ist ein eigener Körper für ihr Filament.“ / “The colours lie flush in a pocket of their shape; each colour is its own body for its filament.” (`blocks.logoColoursHint.deboss`) | – | – | |
| VW-296 | Hinweis Farben erhaben | Text | viewer/BlockPanel.tsx:531 | 2 | bedingt | – | „Die Farben stehen auf der Fläche; jede Farbe ist ein eigener Körper für ihr Filament.“ / “The colours stand on the face; each colour is its own body for its filament.” (`blocks.logoColoursHint.emboss`) | – | – | |
| VW-297 | Dicke | Feld | viewer/BlockPanel.tsx:538 | 2 | bedingt: Schnapphaken | – | „Dicke“ / “Thickness” (`blocks.thickness`) | – | – | A6 |
| VW-298 | Nase zeigt | Auswahl | viewer/BlockPanel.tsx:541 | 2 | bedingt | – | „Nase zeigt“ / “Catch points” (`blocks.hook`) | – | – | A6 |
| VW-299 | Option Richtung ±X/±Y | Menüeintrag | viewer/BlockPanel.tsx:543 | 3 | im Menü | – | „Richtung {axis}“ / “Towards {axis}” (`blocks.hooks.axis`) | – | – | |
| VW-300 | Option Nach oben | Menüeintrag | viewer/BlockPanel.tsx:543 | 3 | im Menü | – | „Nach oben (+Z)“ / “Up (+Z)” (`blocks.hooks.up`) | – | – | |
| VW-301 | Option Nach unten | Menüeintrag | viewer/BlockPanel.tsx:543 | 3 | im Menü | – | „Nach unten (−Z)“ / “Down (−Z)” (`blocks.hooks.down`) | – | – | |
| VW-302 | Option Richtung n | Menüeintrag | viewer/BlockPanel.tsx:543 | 3 | im Menü | – | „Richtung {n}“ / “Direction {n}” (`blocks.hooks.other`) | „Richtung 3“ sagt nichts | Winkel nennen | |
| VW-303 | Nasentiefe | Feld | viewer/BlockPanel.tsx:547 | 2 | bedingt | – | „Nasentiefe“ / “Catch depth” (`blocks.catchDepth`) | – | – | A6 |
| VW-304 | Nasenlänge | Feld | viewer/BlockPanel.tsx:548 | 2 | bedingt | – | „Nasenlänge“ / “Catch length” (`blocks.catchLength`) | – | – | A6 |
| VW-305 | Dehnung | Text | viewer/BlockPanel.tsx:551 | 2 | bedingt | – | „Etwa {strain} % Dehnung beim Einrasten; PartBuddy lässt {most, number} % zu, damit der Arm auch stehend gedruckt hält (gedrucktes {material} verträgt liegend {lying, number} %), bei häufigem Einrasten etwa {often, number} %“ / “About {strain} % strain when it snaps in; PartBuddy allows {most, number} % so the arm holds printed standing too (printed {material} takes {lying, number} % lying), about {often, number} % when it snaps often” (`blocks.strain`) | Sehr lang (> 200 Zeichen) | Erste Hälfte zeigen, Rest hinter „Mehr“ | |
| VW-306 | Dehnung Faser | Text | viewer/BlockPanel.tsx:551 | 2 | bedingt | – | „Etwa {strain} % Dehnung beim Einrasten; {material} ist faserverstärkt, und Fasern senken, was ein Kunststoff verträgt: ohne Wert dafür lässt PartBuddy {most, number} % zu ({share, number} % des PLA-Werts, eigene Wahl), bei häufigem Einrasten etwa {often, number} %“ / “About {strain} % strain when it snaps in; {material} is fibre-filled, and fibres lower what a plastic takes: with no value for it PartBuddy allows {most, number} % ({share, number} % of PLA's, its own choice), about {often, number} % when it snaps often” (`blocks.strainFibre`) | Sehr lang | wie oben | |
| VW-307 | Dehnung unbekannt | Text | viewer/BlockPanel.tsx:551 | 2 | bedingt | – | „Etwa {strain} % Dehnung beim Einrasten; für {material} ist kein Wert bekannt, deshalb gilt der von {fallback}, und PartBuddy lässt {most, number} % zu, damit der Arm auch stehend gedruckt hält (bei häufigem Einrasten etwa {often, number} %)“ / “About {strain} % strain when it snaps in; no value is known for {material}, so {fallback}'s applies, and PartBuddy allows {most, number} % so the arm holds printed standing too (about {often, number} % when it snaps often)” (`blocks.strainUnknown`) | Sehr lang | wie oben | |
| VW-308 | Art Lippe/Nut | Auswahl | viewer/BlockPanel.tsx:556 | 2 | bedingt | – | „Art“ / “Kind” (`blocks.lipType`) | „Art“ | „Teil des Gehäuses“ | A19b |
| VW-309 | Option Lippe | Menüeintrag | viewer/BlockPanel.tsx:556 | 3 | im Menü | – | „Lippe (Unterteil)“ / “Lip (base)” (`blocks.lipTypes.lip`) | – | – | |
| VW-310 | Option Nut | Menüeintrag | viewer/BlockPanel.tsx:556 | 3 | im Menü | – | „Nut (Deckel)“ / “Groove (lid)” (`blocks.lipTypes.groove`) | – | – | |
| VW-311 | Spalt | Feld | viewer/BlockPanel.tsx:559 | 2 | bedingt: Nut | – | „Spalt“ / “Gap” (`blocks.gap`) | – | – | A6 |
| VW-312 | Hinweis Gewindebohrung | Text | viewer/BlockPanel.tsx:562 | 2 | bedingt | – | „Ein modelliertes Gewinde dieser Größe, im Durchmesser {thread, number} mm größer für den Druck, mit angefaster Mündung; nicht modelliert wird mit dem Kernlochdurchmesser gebohrt, um nach dem Druck nachzuschneiden.“ / “A modelled thread of this size with {thread, number} mm more on its diameter for printing, its mouth chamfered; not modelled, it is drilled with the tap drill to be tapped after printing.” (`blocks.hint.tappedHole`) | – | – | |
| VW-313 | Hinweis Schraubenloch | Text | viewer/BlockPanel.tsx:562 | 2 | bedingt | – | „Durchgangsloch nach ISO 273, um {shrink, number} mm größer gezeichnet, damit es nach dem Druck passt, mit Platz für den Kopf (+{head, number} mm). Eine Flachsenkung druckt dank zweier Brückenschichten ({layer, number} mm) auch zum Bett hin.“ / “Clearance hole after ISO 273, drawn {shrink, number} mm wider so it fits after printing, with room for the head (+{head, number} mm). A counterbore prints facing the bed too, thanks to two bridge layers ({layer, number} mm).” (`blocks.hint.screwHole`) | Normen-Jargon | – | |
| VW-314 | Hinweis Einschmelzmutter | Text | viewer/BlockPanel.tsx:562 | 2 | bedingt | – | „Typische Werte für ruthex-Einsätze, einen Millimeter tiefer als der Einsatz. Prüf das Datenblatt deines Einsatzes. In dieser Größe gezeichnet, ohne Lochaufmaß des Materials: der Einsatz schmilzt sich hinein.“ / “Typical values for ruthex inserts, one millimetre deeper than the insert. Check your insert's data sheet. Drawn at that size, without the material's hole allowance: the insert melts into it.” (`blocks.hint.insertSeat`) | Markenname „ruthex“ im Text | – | |
| VW-315 | Hinweis Schraubdom | Text | viewer/BlockPanel.tsx:562 | 2 | bedingt | – | „Ein Dom mit Sitz für eine Einschmelzmutter dieser Größe und mindestens 2 mm Wand.“ / “A boss with a seat for a heat-set insert of this size and at least 2 mm of wall.” (`blocks.hint.boss`) | – | – | |
| VW-316 | Hinweis Mutternfalle | Text | viewer/BlockPanel.tsx:562 | 2 | bedingt | – | „Sechskanttasche nach ISO 4032 mit {room, number} mm Luft (die Steckpassung des Materials) und 0,4 mm Tiefenzugabe, darunter ein Durchgangsloch nach ISO 273. Ältere DIN-Muttern sind bei M10 breiter (17 mm): dafür {din, number} als Schlüsselweite angeben.“ / “A hexagonal pocket after ISO 4032 with {room, number} mm of room (the push fit of the part's material) and 0.4 mm of extra depth, with a clearance hole after ISO 273 below. Older DIN nuts are wider at M10 (17 mm): give flats {din, number} for those.” (`blocks.hint.nutTrap`) | Sehr lang | Kürzen | |
| VW-317 | Hinweis Langloch | Text | viewer/BlockPanel.tsx:562 | 2 | bedingt | – | „Ein Langloch mit der Breite des mittleren Durchgangslochs, mittig am Punkt, zum Verstellen der Schraube.“ / “A slot as wide as the normal clearance hole, centred on the point, to adjust the screw.” (`blocks.hint.slot`) | – | – | |
| VW-318 | Hinweis Text | Text | viewer/BlockPanel.tsx:562 | 2 | bedingt | – | „Text mittig am Punkt, waagrecht lesbar. Vertieft oder erhaben {depth, number} mm tief ist auf diesem Drucker gut lesbar, ebenso Striche ab {stroke, number} mm Breite; unter zwei Düsenbreiten druckt ein Strich nicht. Vertieft lassen 7 mm hohe Großbuchstaben (die Vorgabe) genug Kunststoff zwischen den Buchstaben.“ / “Text centred on the point, reading level. Engraved or embossed {depth, number} mm deep reads well on this printer, strokes {stroke, number} mm wide too; under two nozzle widths a stroke does not print. Engraved, 7 mm capitals (the default) leave enough plastic between the letters.” (`blocks.hint.text`) | Sehr lang | Kürzen | |
| VW-319 | Hinweis Lippe | Text | viewer/BlockPanel.tsx:562 | 2 | bedingt | – | „Für ein ausgehöhltes Gehäuse: Fläche am Rand wählen. Die Lippe kommt aufs Unterteil, die Nut mit Spalt in den Deckel.“ / “For a shelled case: pick the face on the rim. The lip goes on the base, the groove with its gap into the lid.” (`blocks.hint.lip`) | – | – | |
| VW-320 | Hinweis Schnapphaken | Text | viewer/BlockPanel.tsx:562 | 2 | bedingt | – | „Ein federnder Arm mit Rastnase, der aus der Fläche ragt. PartBuddy legt ihn so aus, dass er auch stehend gedruckt hält, wo er quer zu den Schichten biegt. Das Gegenstück braucht eine Öffnung so tief wie die Nase.“ / “A flexible arm with a catch, standing out of the face. PartBuddy sizes it to hold printed standing too, where it bends across its layers. The other part needs an opening as deep as the catch.” (`blocks.hint.snapFit`) | – | – | |
| VW-321 | Hinweis Logo | Text | viewer/BlockPanel.tsx:562 | 2 | bedingt | – | „Eine SVG-Datei mittig am Punkt, so breit wie angegeben. Gebaut werden gefüllte Flächen und Linien in ihrer Strichstärke; Text vorher in Pfade umwandeln (in Inkscape: Pfad › Objekt in Pfad).“ / “An SVG file centred on the point, as wide as given. Filled areas and lines at their stroke width are built; turn text into paths first (in Inkscape: Path › Object to Path).” (`blocks.hint.logo`) | – | – | |
| VW-322 | Logo wartet auf Datei | Leerzustand | viewer/BlockPanel.tsx:565 | 2 | bedingt | – | „Wähle eine SVG-Datei für das Logo“ / “Choose an SVG file for the logo” (`blocks.logoWaiting`) | – | – | |
| VW-323 | Status bereit | Text | viewer/BlockPanel.tsx:568 | 2 | bedingt | – | „In der Ansicht gezeigt – Bauen übernimmt es“ / “Shown in the view – Build makes it” (`blocks.ready`) | Nennt „Bauen“, der Knopf heißt „Übernehmen“ (en “Build” vs “Apply”) | Knopf und Text gleich benennen | A19b |
| VW-324 | Status ungemessen | Text | viewer/BlockPanel.tsx:568 | 2 | bedingt | – | „In der Ansicht gezeigt – die Wand hier ließ sich nicht messen, darum geht der Schnitt durch das ganze Teil, auch durch gegenüberliegende Wände“ / “Shown in the view – the wall here could not be measured, so this cut goes through the whole part, far walls too” (`blocks.unmeasured`) | Warnung im Muted-Stil | Warnfarbe | |
| VW-325 | Striche ungeprüft | Text | viewer/BlockPanel.tsx:568 | 2 | bedingt | – | „Die Striche dieser Schrift sind nicht geprüft: PartBuddy kennt sie nur für Arial und die eingebaute Schrift.“ / “The strokes of this font were not checked: PartBuddy knows them for Arial and its built-in font alone.” (`blocks.strokeUnchecked`) | – | – | |
| VW-326 | Wurzel scharf | Text / Toast | viewer/BlockPanel.tsx:153 | 2 | bedingt | – | „SolidCraft kann die Wurzel des Arms hier nicht runden: sie bleibt scharfkantig und bricht eher. Auf eine ebene Stelle der Fläche setzen.“ / “SolidCraft cannot round the arm's root here: it stays sharp and cracks sooner. Move it to a flat stretch of the face.” (`blocks.rootSharp`) | Nach dem Bauen als Danger-Toast (BlockPanel.tsx:288), obwohl gebaut wurde | Warn-Ton | A5 |
| VW-327 | Wurzel kleiner | Text | viewer/BlockPanel.tsx:154 | 2 | bedingt | – | „SolidCraft rundet die Wurzel des Arms hier nur mit {applied, number} statt {wanted, number} mm, weil die Fläche nahe daneben endet.“ / “SolidCraft rounds the arm's root only {applied, number} mm of {wanted, number} mm here, as the face ends close to it.” (`blocks.rootSmall`) | – | – | |
| VW-328 | Wurzel zu klein | Text | viewer/BlockPanel.tsx:154 | 2 | bedingt | – | „SolidCraft rundet die Wurzel des Arms hier nur mit {applied, number} mm, unter den {least, number} mm, die eine Wurzel mindestens braucht: weiter vom Rand der Fläche weg setzen.“ / “SolidCraft rounds the arm's root only {applied, number} mm here, under the {least, number} mm a root needs at the least: move it away from the face's edge.” (`blocks.rootTooSmall`) | – | – | |
| VW-329 | Grenze: gedrucktes Gewinde | Fehlerzustand | viewer/refusal.ts:37 | 2 | bedingt | – | „Ein gedrucktes {size}-Gewinde reißt aus: Haken bei „Gewinde modellieren“ weg, dann wird zum Nachschneiden gebohrt, oder einen Einsatz-Sitz nehmen, oder ein Gewinde ab M{from, number}.“ / “A printed {size} thread strips: untick the modelled thread to drill it for tapping, use an insert seat, or a thread from M{from, number}.” (`blocks.limit.printedThread`) | – | – | |
| VW-330 | Grenze: Strich | Fehlerzustand | viewer/refusal.ts:37 | 2 | bedingt | – | „Großbuchstaben mit {value, number} mm Höhe haben {stroke, number} mm breite Striche, weniger als die {needed, number} mm (zwei Düsenbreiten), die ein Strich mit der {nozzle, number}-mm-Düse braucht: Höhe {least, number} mm oder mehr angeben.“ / “Capitals {value, number} mm high have strokes {stroke, number} mm wide, under the {needed, number} mm (two nozzle widths) a stroke needs on the {nozzle, number} mm nozzle: give a height of {least, number} mm or more.” (`blocks.limit.stroke`) | – | – | |
| VW-331 | Grenze: Strich fett | Fehlerzustand | viewer/refusal.ts:37 | 2 | bedingt | – | „Fette Großbuchstaben mit {value, number} mm Höhe haben {stroke, number} mm breite Striche, weniger als die {needed, number} mm (zwei Düsenbreiten), die ein Strich mit der {nozzle, number}-mm-Düse braucht: Höhe {least, number} mm oder mehr angeben.“ / “Bold capitals {value, number} mm high have strokes {stroke, number} mm wide, under the {needed, number} mm (two nozzle widths) a stroke needs on the {nozzle, number} mm nozzle: give a height of {least, number} mm or more.” (`blocks.limit.strokeBold`) | – | – | |
| VW-332 | Grenze: Lippe | Fehlerzustand | viewer/refusal.ts:37 | 2 | bedingt | – | „Eine Lippe mit {value, number} mm Breite druckt nicht massiv: zwei Linien der {nozzle, number}-mm-Düse sind {least, number} mm – mindestens das angeben.“ / “A lip {value, number} mm wide does not print solid: two lines on the {nozzle, number} mm nozzle are {least, number} mm – give at least that.” (`blocks.limit.lipWall`) | – | – | |
| VW-333 | Grenze: Nut | Fehlerzustand | viewer/refusal.ts:37 | 2 | bedingt | – | „Eine Nut mit {value, number} mm Breite nimmt keine Lippe auf, die massiv druckt: zwei Linien der {nozzle, number}-mm-Düse sind {least, number} mm – mindestens das angeben.“ / “A groove {value, number} mm wide takes no lip that prints solid: two lines on the {nozzle, number} mm nozzle are {least, number} mm – give at least that.” (`blocks.limit.grooveWall`) | – | – | |
| VW-334 | Grenze: Arm | Fehlerzustand | viewer/refusal.ts:37 | 2 | bedingt | – | „Ein Arm mit {value, number} mm Dicke oder Breite druckt nicht massiv: zwei Linien der {nozzle, number}-mm-Düse sind {least, number} mm – mindestens das angeben.“ / “An arm {value, number} mm thick or wide does not print solid: two lines on the {nozzle, number} mm nozzle are {least, number} mm – give at least that.” (`blocks.limit.armWall`) | – | – | |
| VW-335 | Grenze: Nase | Fehlerzustand | viewer/refusal.ts:37 | 2 | bedingt | – | „Eine Rastnase mit {value, number} mm Tiefe druckt nicht und hält nichts: mindestens {least, number} mm angeben, die schmalste Linie, die ein Slicer mit der {nozzle, number}-mm-Düse legt.“ / “A catch {value, number} mm deep does not print and holds nothing: give at least {least, number} mm, the narrowest line a slicer lays with the {nozzle, number} mm nozzle.” (`blocks.limit.catch`) | – | – | |
| VW-336 | Grenze: Schicht | Fehlerzustand | viewer/refusal.ts:37 | 2 | bedingt | – | „{value, number} mm sind weniger als eine Schicht ({least, number} mm): das druckt nicht – mindestens das angeben.“ / “{value, number} mm is under one layer ({least, number} mm): nothing prints – give at least that.” (`blocks.limit.layer`) | – | – | |
| VW-337 | Grenze: Schraube | Fehlerzustand | viewer/refusal.ts:37 | 2 | bedingt | – | „Ein Langloch mit {value, number} mm Breite lässt keine {size}-Schraube ({thread, number} mm) durch: Standard sind {standard, number} mm.“ / “A slot {value, number} mm wide does not let an {size} screw ({thread, number} mm) pass: the standard is {standard, number} mm.” (`blocks.limit.screw`) | – | – | |
| VW-338 | Grenze: Mutter Flächen | Fehlerzustand | viewer/refusal.ts:37 | 2 | bedingt | – | „Eine {size}-Mutter ist {least, number} mm breit über die Flächen und passt nicht in {value, number} mm: die Standardtasche hat {standard, number} mm.“ / “An {size} nut is {least, number} mm across its flats and does not go into {value, number} mm: the standard pocket is {standard, number} mm.” (`blocks.limit.nutFlats`) | – | – | |
| VW-339 | Grenze: Mutter Ecken | Fehlerzustand | viewer/refusal.ts:37 | 2 | bedingt | – | „Eine {size}-Mutter ist {most, number} mm breit über die Ecken und würde sich in einer Tasche mit {value, number} mm drehen: weniger angeben.“ / “An {size} nut is {most, number} mm across its corners and would turn in a pocket {value, number} mm wide: give less than that.” (`blocks.limit.nutCorners`) | – | – | |
| VW-340 | Grenze: Mutter Höhe | Fehlerzustand | viewer/refusal.ts:37 | 2 | bedingt | – | „Eine {size}-Mutter ist {least, number} mm hoch und stünde aus einer Tasche mit {value, number} mm Tiefe heraus: Standard sind {standard, number} mm.“ / “An {size} nut is {least, number} mm high and would stand out of a pocket {value, number} mm deep: the standard is {standard, number} mm.” (`blocks.limit.nutHeight`) | – | – | |
| VW-341 | Grenze: Dehnung | Fehlerzustand | viewer/refusal.ts:37 | 2 | bedingt | – | „Der Arm dehnt sich beim Einrasten an der Wurzel um {strain, number} %, mehr als die {most, number} %, die PartBuddy gedrucktem {material} zugesteht: mindestens {least, number} mm lang machen, dünner oder die Nase flacher.“ / “The arm bends {strain, number} % at its root as the catch snaps in, more than the {most, number} % PartBuddy allows printed {material}: make it at least {least, number} mm long, or thinner, or the catch shallower.” (`blocks.limit.strain`) | – | – | |
| VW-342 | Übernehmen | Knopf | viewer/BlockPanel.tsx:571 | 2 | bedingt: Formular offen | – | „Übernehmen“ / “Apply” (`blocks.apply`) | Kein `isPending` | – | |
| VW-343 | Abbrechen | Knopf | viewer/BlockPanel.tsx:574 | 2 | bedingt | – | „Abbrechen“ / “Cancel” (`hud.cancel`) | – | – | |
| VW-344 | Fehlermeldung Baustein | Toast | viewer/BlockPanel.tsx:291 | 2 | bedingt | – | „Das hat nicht geklappt: {detail}“ / “That did not work: {detail}” (`actions.failed`) | – | – | A5 |

## Schriftauswahl (`viewer/FontChoice.tsx`)

| ID | Element | Art | Ort | Tiefe | Sichtbar | Gebraucht wenn | Text de / en | Problem | Vorschlag | PR |
|---|---|---|---|---|---|---|---|---|---|---|
| VW-345 | Schrift | Feld (ComboBox) | viewer/FontChoice.tsx:85 | 2 | bedingt: Text-Baustein / Text-Logo | – | „Schrift“ / “Font” (`blocks.font`) | Wird bei laufendem Assistenten nicht deaktiviert (BlockPanel.tsx:464, LogoPanel.tsx:222 ohne `isDisabled`); kein Ladezustand der Schriftliste (FontChoice.tsx:23) | `isDisabled={busy}`; „Schriften werden gelesen …“ | |
| VW-346 | Liste öffnen (Chevron) | Icon-Knopf | viewer/FontChoice.tsx:102 | 2 | bedingt | – | – (kein Name) | Ohne zugänglichen Namen und mit `outline-none` ohne Fokusring | `aria-label` + Fokusring | |
| VW-347 | Eintrag eingebaute Schrift | Menüeintrag | viewer/FontChoice.tsx:81 | 3 | im Menü | – | „Standard (Liberation Sans)“ / “Default (Liberation Sans)” (`blocks.fontBuiltIn`) | – | – | |
| VW-348 | Einträge installierte Schriften | Menüeintrag | viewer/FontChoice.tsx:110 | 3 | im Menü | – | Schriftname, in eigener Schrift | – | – | |
| VW-349 | Keine Treffer | Leerzustand | viewer/FontChoice.tsx:108 | 3 | fehlt | – | – | Leere Liste ohne Text | `renderEmptyState` „Keine Schrift passt“ | A5 |

## Positionssteuerung auf der Fläche (`viewer/facePosition.tsx`)

| ID | Element | Art | Ort | Tiefe | Sichtbar | Gebraucht wenn | Text de / en | Problem | Vorschlag | PR |
|---|---|---|---|---|---|---|---|---|---|---|
| VW-350 | Position ab Flächenmitte | Überschrift | viewer/facePosition.tsx:100 | 2 | bedingt: Bohrung oder Baustein offen, ebene Fläche | – | „Position ab Flächenmitte“ / “Position from the face middle” (`blocks.position`) | – | – | |
| VW-351 | Quer | Feld | viewer/facePosition.tsx:115 | 2 | bedingt | – | „Quer“ / “Across” (`logoMove.across`) | Schritt 0,1 mm, im Logo-Panel 1 mm (LogoPanel.tsx:194): uneinheitlich | Ein Schrittmaß | |
| VW-352 | Hoch | Feld | viewer/facePosition.tsx:115 | 2 | bedingt | – | „Hoch“ / “Up” (`logoMove.up`) | wie oben | wie oben | |
| VW-353 | Mittig quer | Knopf | viewer/facePosition.tsx:128 | 2 | bedingt | – | „Mittig quer“ / “Centre across” (`logoMove.centreAcross`) | – | – | |
| VW-354 | Mittig hoch | Knopf | viewer/facePosition.tsx:128 | 2 | bedingt | – | „Mittig hoch“ / “Centre up” (`logoMove.centreUp`) | – | – | |
| VW-355 | Mittig | Knopf | viewer/facePosition.tsx:128 | 2 | bedingt | – | „Mittig“ / “Centre” (`logoMove.centre`) | – | – | |
| VW-356 | Ziehpfeil quer | Griff | viewer/facePosition.tsx:85 | 2 | bedingt | – | „Ziehen verschiebt den Baustein quer (Alt: Zehntel)“ / “Drag moves the block across (Alt: tenths)” (`blocks.dragAcross`) (nativ `title`) | Nur Maus (`aria-hidden`), Tastaturweg sind die Felder | – | |
| VW-357 | Ziehpfeil hoch | Griff | viewer/facePosition.tsx:85 | 2 | bedingt | – | „Ziehen verschiebt den Baustein hoch (Alt: Zehntel)“ / “Drag moves the block up (Alt: tenths)” (`blocks.dragUp`) | wie oben | – | |

## Logo/Text bearbeiten (`viewer/LogoPanel.tsx`)

| ID | Element | Art | Ort | Tiefe | Sichtbar | Gebraucht wenn | Text de / en | Problem | Vorschlag | PR |
|---|---|---|---|---|---|---|---|---|---|---|
| VW-358 | Logo-Bereich | Gruppe | viewer/LogoPanel.tsx:214 | 1 | bedingt: Logo/Text angeklickt | – | „Logo „{name}““ / “Logo “{name}”” (`logoMove.title`) · „Text „{name}““ / “Text “{name}”” (`logoMove.titleText`) | Keine Prüfzeile: lehnt SolidCraft die Vorschau ab, verschwindet nur der Geist (LogoPanel.tsx:116), ohne Text | `ProbeStatus` wie bei Bausteinen | |
| VW-359 | Hinweis Logo | Text | viewer/LogoPanel.tsx:215 | 1 | bedingt | – | „Abstand der Logomitte zur Flächenmitte, Breite, Drehung und Tiefe. Ändern zeigt eine Vorschau, die Pfeile am Teil ändern direkt.“ / “Distance of the logo's middle from the face's middle, its width, turn and depth. A change shows a preview; the arrows on the part change it directly.” (`logoMove.hint`) | Lang | – | |
| VW-360 | Hinweis Text | Text | viewer/LogoPanel.tsx:215 | 1 | bedingt | – | „Wortlaut, Schrift, Größe, Lage und Tiefe des Textes. Ändern zeigt eine Vorschau, die Pfeile am Teil ändern direkt.“ / “Words, font, size, place and depth of the text. A change shows a preview; the arrows on the part change it directly.” (`logoMove.hintText`) | – | – | |
| VW-361 | Hinweis ohne Fläche | Text | viewer/LogoPanel.tsx:215 | 1 | bedingt | – | „Verschiebt das Logo um die angegebenen Millimeter. Die Pfeile am Teil ändern direkt.“ / “Moves the logo by the given millimetres. The arrows on the part change it directly.” (`logoMove.hintNoFace`) | – | – | |
| VW-362 | Text (Wortlaut) | Feld | viewer/LogoPanel.tsx:218 | 1 | bedingt: Text | – | „Text“ / “Text” (`logoMove.words`) | – | – | A6 |
| VW-363 | Schrift | Feld (ComboBox) | viewer/LogoPanel.tsx:222 | 1 | bedingt: Text | – | „Schrift“ / “Font” (`blocks.font`) | siehe Schriftauswahl | – | |
| VW-364 | Schrifthöhe | Feld | viewer/LogoPanel.tsx:229 | 1 | bedingt: Text | – | „Schrifthöhe“ / “Letter height” (`logoMove.textHeight`) | – | – | A6 |
| VW-365 | Fett | Schalter (Checkbox) | viewer/LogoPanel.tsx:245 | 1 | bedingt: Text | – | „Fett“ / “Bold” (`logoMove.bold`) | Deaktiviert ohne Grund (kein Fettschnitt) | – | A6 |
| VW-366 | Quer | Feld | viewer/LogoPanel.tsx:203 | 1 | bedingt | – | „Quer“ / “Across” (`logoMove.across`) | – | – | A6 |
| VW-367 | Hoch | Feld | viewer/LogoPanel.tsx:203 | 1 | bedingt | – | „Hoch“ / “Up” (`logoMove.up`) | – | – | A6 |
| VW-368 | Tiefe / Höhe | Feld | viewer/LogoPanel.tsx:270 | 1 | bedingt | – | „Tiefe“ / “Depth” (`logoMove.depth`) · „Höhe“ / “Height” (`logoMove.height`) | – | – | A6 |
| VW-369 | Breite | Feld | viewer/LogoPanel.tsx:287 | 1 | bedingt: Logo | – | „Breite“ / “Width” (`logoMove.width`) | Keine Untergrenze (`minValue` fehlt, LogoPanel.tsx:275) | `minValue` | A6 |
| VW-370 | Drehung | Feld | viewer/LogoPanel.tsx:304 | 1 | bedingt | – | „Drehung“ / “Turn” (`logoMove.angle`) (Einheit „°“) | de „Drehung“, en “Turn” statt “Rotation” | en “Rotation” | A6 |
| VW-371 | Übernehmen | Knopf | viewer/LogoPanel.tsx:307 | 1 | bedingt | – | „Übernehmen“ / “Apply” (`logoMove.apply`) | Kein Abbrechen/Zurücksetzen der getippten Werte | „Zurücksetzen“-Knopf | |
| VW-372 | Mittig quer | Knopf | viewer/LogoPanel.tsx:315 | 1 | bedingt: Logo auf ebener Fläche | – | „Mittig quer“ / “Centre across” (`logoMove.centreAcross`) | Wirkt sofort (baut), anders als die Felder (Vorschau + Übernehmen) | Gleiches Verhalten | |
| VW-373 | Mittig hoch | Knopf | viewer/LogoPanel.tsx:316 | 1 | bedingt | – | „Mittig hoch“ / “Centre up” (`logoMove.centreUp`) | wie oben | – | |
| VW-374 | Mittig | Knopf | viewer/LogoPanel.tsx:317 | 1 | bedingt | – | „Mittig“ / “Centre” (`logoMove.centre`) | wie oben | – | |
| VW-375 | 90° nach links | Knopf | viewer/LogoPanel.tsx:320 | 1 | bedingt | – | sichtbar „90°“; Name „Um 90° nach links drehen“ / “Turn 90° to the left” (`logoMove.turnLeft`) | Zwei Knöpfe mit gleichem sichtbarem Text „90°“, Richtung nur über Icon; kein Tooltip | Tooltip mit Namen | A3 |
| VW-376 | 90° nach rechts | Knopf | viewer/LogoPanel.tsx:324 | 1 | bedingt | – | sichtbar „90°“; Name „Um 90° nach rechts drehen“ / “Turn 90° to the right” (`logoMove.turnRight`) | wie oben | wie oben | |
| VW-377 | Ziehpfeil quer | Griff | viewer/DimensionArrow.tsx:33 | 1 | bedingt | – | „Ziehen verschiebt das Logo quer (Alt: Zehntel), Loslassen übernimmt“ / “Drag to move the logo across (Alt: tenths); let go to apply” (`logoMove.dragAcross`) | Nur Maus | – | |
| VW-378 | Ziehpfeil hoch | Griff | viewer/DimensionArrow.tsx:33 | 1 | bedingt | – | „Ziehen verschiebt das Logo hoch (Alt: Zehntel), Loslassen übernimmt“ / “Drag to move the logo up (Alt: tenths); let go to apply” (`logoMove.dragUp`) | Nur Maus | – | |
| VW-379 | Ziehpfeil Größe | Griff | viewer/LogoPanel.tsx:152 | 1 | bedingt | – | „Ziehen ändert die Größe (Alt: Zehntel), Loslassen übernimmt“ / “Drag to change the size (Alt: tenths); let go to apply” (`logoMove.dragSize`) | Nur Maus | – | |
| VW-380 | Ziehpfeil Tiefe | Griff | viewer/LogoPanel.tsx:174 | 1 | bedingt | – | „Ziehen ändert die Tiefe (Alt: Zehntel), Loslassen übernimmt“ / “Drag to change the depth (Alt: tenths); let go to apply” (`logoMove.dragDepth`) · „Ziehen ändert die Höhe (Alt: Zehntel), Loslassen übernimmt“ / “Drag to change the height (Alt: tenths); let go to apply” (`logoMove.dragHeight`) | Nur Maus | – | |
| VW-381 | Fehlermeldung Logo | Toast | viewer/LogoPanel.tsx:100 | 1 | bedingt | – | „Das hat nicht geklappt: {detail}“ / “That did not work: {detail}” (`actions.failed`) | – | – | A5 |

## Normteil (`viewer/PartPanel.tsx`)

| ID | Element | Art | Ort | Tiefe | Sichtbar | Gebraucht wenn | Text de / en | Problem | Vorschlag | PR |
|---|---|---|---|---|---|---|---|---|---|---|
| VW-382 | Normteil | Knopf (Chip) | viewer/PartPanel.tsx:86 | 1 | bedingt: Zylinderfläche (Bohrung) gewählt | Schraube/Mutter einsetzen | „Normteil“ / “Standard part” (`parts.action`) | Kein Tooltip (anders als die Bausteinkacheln daneben); Bibliothek lädt ohne Anzeige, Fehler wird verschluckt (PartPanel.tsx:51): nach Klick passiert sichtbar nichts | Tooltip `parts.hint`; Lade- und Fehlerzustand | A3, A5 |
| VW-383 | Bohrungsangabe | Text | viewer/PartPanel.tsx:98 | 2 | bedingt | – | „Bohrung ⌀ {diameter} mm“ / “Hole ⌀ {diameter} mm” (`parts.hole`) | Zahlformat mit Systemsprache statt UI-Sprache (`Intl.NumberFormat(undefined)`) | `i18n.language` | |
| VW-384 | Art | Auswahl | viewer/PartPanel.tsx:100 | 2 | bedingt | – | „Art“ / “Kind” (`parts.family`) | – | – | A6 |
| VW-385 | Option Zylinderschraube | Menüeintrag | viewer/PartPanel.tsx:103 | 3 | im Menü | – | „Zylinderschraube“ / “Socket head cap screw” (`parts.families.socket_head_cap_screw`) | – | – | |
| VW-386 | Option Linsenkopfschraube | Menüeintrag | viewer/PartPanel.tsx:103 | 3 | im Menü | – | „Linsenkopfschraube“ / “Button head screw” (`parts.families.button_head_cap_screw`) | – | – | |
| VW-387 | Option Senkschraube | Menüeintrag | viewer/PartPanel.tsx:103 | 3 | im Menü | – | „Senkschraube“ / “Countersunk screw” (`parts.families.countersunk_socket_screw`) | – | – | |
| VW-388 | Option Sechskantschraube | Menüeintrag | viewer/PartPanel.tsx:103 | 3 | im Menü | – | „Sechskantschraube“ / “Hex bolt” (`parts.families.hex_bolt`) | – | – | |
| VW-389 | Option Gewindestift | Menüeintrag | viewer/PartPanel.tsx:103 | 3 | im Menü | – | „Gewindestift“ / “Set screw” (`parts.families.set_screw`) | – | – | |
| VW-390 | Option Sechskantmutter | Menüeintrag | viewer/PartPanel.tsx:103 | 3 | im Menü | – | „Sechskantmutter“ / “Hex nut” (`parts.families.hex_nut`) | – | – | |
| VW-391 | Option Unterlegscheibe | Menüeintrag | viewer/PartPanel.tsx:103 | 3 | im Menü | – | „Unterlegscheibe“ / “Washer” (`parts.families.washer`) | – | – | |
| VW-392 | Option Zylinderstift | Menüeintrag | viewer/PartPanel.tsx:103 | 3 | im Menü | – | „Zylinderstift“ / “Dowel pin” (`parts.families.dowel_pin`) | – | – | |
| VW-393 | Option Kugellager | Menüeintrag | viewer/PartPanel.tsx:103 | 3 | im Menü | – | „Kugellager“ / “Ball bearing” (`parts.families.bearing`) | – | – | |
| VW-394 | Größe | Auswahl | viewer/PartPanel.tsx:107 | 2 | bedingt | – | „Größe“ / “Size” (`parts.size`) | – | – | A6 |
| VW-395 | Länge | Auswahl | viewer/PartPanel.tsx:118 | 2 | bedingt: Art mit Längen | – | „Länge“ / “Length” (`parts.length`) (Optionen „… mm“ fest im Code) | – | – | A6 |
| VW-396 | Hinweis Gegenstück | Text | viewer/PartPanel.tsx:127 | 2 | bedingt | – | „Ein Gegenstück aus der SolidCraft-Bibliothek: Es erscheint in der Ansicht, wird aber weder exportiert noch gedruckt.“ / “A counterpart from SolidCraft's library: it shows in the view, but is neither exported nor printed.” (`parts.hint`) | – | – | |
| VW-397 | In die Bohrung setzen | Knopf | viewer/PartPanel.tsx:128 | 2 | bedingt | – | „In die Bohrung setzen“ / “Seat in the hole” (`parts.insert`) | Kein Abbrechen-Knopf (anders als Bausteine/Aktionen) | „Abbrechen“ ergänzen | |
| VW-398 | Eingesetzt | Toast | viewer/PartPanel.tsx:77 | 2 | bedingt | – | „{name} als Gegenstück eingesetzt.“ / “{name} seated as a counterpart.” (`parts.inserted`) | – | – | |
| VW-399 | Fehlermeldung Normteil | Toast | viewer/PartPanel.tsx:80 | 2 | bedingt | – | „Das hat nicht geklappt: {detail}“ / “That did not work: {detail}” (`actions.failed`) | – | – | A5 |

## Druckfläche (`viewer/PrintFaceButton.tsx`)

| ID | Element | Art | Ort | Tiefe | Sichtbar | Gebraucht wenn | Text de / en | Problem | Vorschlag | PR |
|---|---|---|---|---|---|---|---|---|---|---|
| VW-400 | Auf dieser Fläche drucken | Knopf | viewer/PrintFaceButton.tsx:36 | 1 | bedingt: genau eine ebene Fläche, kein Normteil | Druckausrichtung festlegen | „Auf dieser Fläche drucken“ / “Print on this face” (`printFace.action`) | Zeigt nicht, ob diese Fläche schon die Druckfläche ist; kein Weg zurück (Druckfläche entfernen) | Zustand „Druckfläche ✓“ und „Zurücksetzen“ | |
| VW-401 | Tooltip Druckfläche | Tooltip | viewer/PrintFaceButton.tsx:45 | 1 | bei Hover | – | „Prüfung, 3MF-Export und Slicer legen den Körper auf diese Fläche. Eine Fläche je Körper; eine andere ersetzt sie.“ / “The check, the 3MF export and the slicer lay the body on this face. One face per body; choosing another replaces it.” (`printFace.hint`) | Lang für einen Tooltip | – | |
| VW-402 | Gesetzt | Toast | viewer/PrintFaceButton.tsx:28 | 1 | bedingt | – | „{name} liegt beim Drucken auf dieser Fläche.“ / “{name} lies on this face when printed.” (`printFace.done`) | – | – | |
| VW-403 | Fehlermeldung Druckfläche | Toast | viewer/PrintFaceButton.tsx:31 | 1 | bedingt | – | „Das hat nicht geklappt: {detail}“ / “That did not work: {detail}” (`actions.failed`) | – | – | A5 |

## Körper bewegen (`viewer/MoveHandle.tsx`)

| ID | Element | Art | Ort | Tiefe | Sichtbar | Gebraucht wenn | Text de / en | Problem | Vorschlag | PR |
|---|---|---|---|---|---|---|---|---|---|---|
| VW-404 | Verschiebegriff (Pfeile, Ringe, Ebenen) | Griff | viewer/MoveHandle.tsx:75 | 1 | bedingt: Körper im Strukturbaum gewählt, zusammengebaut, ohne Gelenk | Körper verschieben/drehen | drei-`PivotControls`-Beschriftungen (Zahlen) | Erreichbar nur über den Strukturbaum, nicht über Klick im 3D; drei-Beschriftungen nicht übersetzt/ohne Einheit (am laufenden System prüfen); Cursor unverändert | Auch per Klick auf Körper; eigene Beschriftung mit mm/° | |
| VW-405 | Alt beim Ziehen (fein) | Kürzel | viewer/MoveHandle.tsx:57 | Kürzel | nur Kürzel | – | – | Nirgends erwähnt (`hud.move.hint` nennt es nicht) | In `hud.move.hint` ergänzen | |
| VW-406 | Bewegen-Karte | Gruppe (Region) | viewer/MoveHandle.tsx:180 | 1 | bedingt | – | „{name} bewegen“ / “Move {name}” (`hud.move.title`) | Kein Abbrechen/Schließen, Esc wirkt nicht | „Schließen“ | |
| VW-407 | Titel | Überschrift | viewer/MoveHandle.tsx:182 | 1 | bedingt | – | „{name} bewegen“ / “Move {name}” (`hud.move.title`) | – | – | |
| VW-408 | Hinweis | Text | viewer/MoveHandle.tsx:183 | 1 | bedingt | – | „Am Griff ziehen oder eintippen, wie weit, und um die Mitte drehen.“ / “Pull the handle, or type how far and turn about the middle.” (`hud.move.hint`) | – | – | |
| VW-409 | X / Y / Z (mm) | Feld | viewer/MoveHandle.tsx:188 | 1 | bedingt | – | „{axis} (mm)“ / “{axis} (mm)” (`hud.move.axis`) | Einheit im Label statt `UnitInput` wie überall sonst | `UnitInput` | A6 |
| VW-410 | Drehen (°) | Feld | viewer/MoveHandle.tsx:198 | 1 | bedingt | – | „Drehen (°)“ / “Turn (°)” (`hud.move.turn`) | – | – | A6 |
| VW-411 | Drehen um | Auswahl (Segment) | viewer/MoveHandle.tsx:199 | 1 | bedingt; deaktiviert bis Winkel ≠ 0 | – | „Drehen um“ / “Turn about” (`hud.move.turnAxis`) (nur ARIA); Chips „X“/„Y“/„Z“ | Keine sichtbare Beschriftung; deaktiviert ohne Grund | Label sichtbar; immer wählbar | |
| VW-412 | Enter im Feld | Kürzel | viewer/MoveHandle.tsx:174 | Kürzel | nur Kürzel | – | – | – | – | A2 |
| VW-413 | Bewegen | Knopf | viewer/MoveHandle.tsx:218 | 1 | bedingt | – | „Bewegen“ / “Move” (`hud.move.apply`) | Während des Bauens nur deaktiviert, kein `isPending` | `isPending` | A3 |
| VW-414 | Fehlermeldung Bewegen | Toast | viewer/MoveHandle.tsx:151 | 1 | bedingt | – | „Das hat nicht geklappt: {detail}“ / “That did not work: {detail}” (`actions.failed`) | – | – | A5 |

## Bemaßungen im Modell (`viewer/Dimensions.tsx`, `viewer/DimensionLines.tsx`)

| ID | Element | Art | Ort | Tiefe | Sichtbar | Gebraucht wenn | Text de / en | Problem | Vorschlag | PR |
|---|---|---|---|---|---|---|---|---|---|---|
| VW-415 | Maßlinien und Pfeile | Maßanzeige | viewer/DimensionLines.tsx:1 | 1 | bedingt: Bemaßungen an | – | – | Verdeckte oder gedrängte Maße werden still ausgeblendet (Dimensions.tsx:341, 361), ohne Hinweis „x Maße verborgen“ | Zähler oder Hinweis | |
| VW-416 | Maßlabel | Knopf | viewer/Dimensions.tsx:213 | 1 | bedingt | Maß ändern | sichtbar Wert (+ „ƒ“ bei Formel); Name „{name}: {value} ändern“ / “Change {name}: {value}” (`dimensions.edit`) | – | – | |
| VW-417 | Tooltip Formel | Tooltip | viewer/Dimensions.tsx:221 | 1 | bei Hover (nativ `title`) | – | „{Name}: {Formel}“ | Natives `title`; „ƒ“ ohne Erklärung | `Tip` | |
| VW-418 | Maßname (Rückfall) | Text | viewer/Dimensions.tsx:85 | 2 | bedingt: Name ohne Schlüssel | – | rohes SolidCraft-Label | Unbekannte Namen fallen auf das rohe SolidCraft-Label zurück: englisch in der deutschen UI | Fehlende Labels protokollieren und ergänzen | W4 |
| VW-419 | Maßname Abstand | Text | viewer/Dimensions.tsx:85 | 2 | bedingt | – | „Abstand“ / “Distance” (`dimensions.label.distance`) | – | – | |
| VW-420 | Maßname Länge | Text | viewer/Dimensions.tsx:85 | 2 | bedingt | – | „Länge“ / “Length” (`dimensions.label.length`) | – | – | |
| VW-421 | Maßname Breite | Text | viewer/Dimensions.tsx:85 | 2 | bedingt | – | „Breite“ / “Width” (`dimensions.label.width`) | – | – | |
| VW-422 | Maßname Höhe | Text | viewer/Dimensions.tsx:85 | 2 | bedingt | – | „Höhe“ / “Height” (`dimensions.label.height`) | – | – | |
| VW-423 | Maßname Radius | Text | viewer/Dimensions.tsx:85 | 2 | bedingt | – | „Radius“ / “Radius” (`dimensions.label.radius`) | – | – | |
| VW-424 | Maßname Durchmesser | Text | viewer/Dimensions.tsx:85 | 2 | bedingt | – | „Durchmesser“ / “Diameter” (`dimensions.label.diameter`) | – | – | |
| VW-425 | Maßname Tiefe | Text | viewer/Dimensions.tsx:85 | 2 | bedingt | – | „Tiefe“ / “Depth” (`dimensions.label.depth`) | – | – | |
| VW-426 | Maßname Winkel | Text | viewer/Dimensions.tsx:85 | 2 | bedingt | – | „Winkel“ / “Angle” (`dimensions.label.angle`) | – | – | |
| VW-427 | Maßname Abstand X | Text | viewer/Dimensions.tsx:85 | 2 | bedingt | – | „Abstand X“ / “Distance X” (`dimensions.label.distance_x`) | – | – | |
| VW-428 | Maßname Abstand Y | Text | viewer/Dimensions.tsx:85 | 2 | bedingt | – | „Abstand Y“ / “Distance Y” (`dimensions.label.distance_y`) | – | – | |
| VW-429 | Maßname Horizontal | Text | viewer/Dimensions.tsx:85 | 2 | bedingt | – | „Horizontal“ / “Horizontal” (`dimensions.label.horizontal`) | – | – | |
| VW-430 | Maßname Vertikal | Text | viewer/Dimensions.tsx:85 | 2 | bedingt | – | „Vertikal“ / “Vertical” (`dimensions.label.vertical`) | – | – | |
| VW-431 | Maßfeld | Feld | viewer/Dimensions.tsx:169 | 2 | bedingt: Label angeklickt | – | Label „{Name} · mm“ bzw. „· °“ | Kein Übernehmen/Abbrechen-Knopf (nur Enter/Esc), anders als das Dock | Knöpfe ergänzen | |
| VW-432 | ↑ ↓ / Enter / Esc | Kürzel | viewer/Dimensions.tsx:177 | Kürzel | im Status genannt | – | – | – | – | A2 |
| VW-433 | Status: folgt Parameter | Text | viewer/Dimensions.tsx:154 | 2 | bedingt | – | „Folgt dem Parameter {name}{count, plural, =0 {} one { (auch in # weiteren Maß)} other { (auch in # weiteren Maßen)}}“ / “Follows the parameter {name}{count, plural, =0 {} one { (used by # more dimension)} other { (used by # more dimensions)}}” (`dimensions.followsParameter`) | – | – | |
| VW-434 | Status: neuen Wert eingeben | Text | viewer/Dimensions.tsx:154 | 2 | bedingt | – | „Neuen Wert eingeben oder mit ↑ ↓ ändern (Umschalt 10, Alt 0,1) – die Vorschau zeigt das Ergebnis“ / “Type a new value or use ↑ ↓ (Shift 10, Alt 0.1) – the preview shows the result” (`dimensions.typeNew`) | „Umschalt“ hier, „Shift“ in Tooltips | Einheitlich | A19b |
| VW-435 | Status: Formel | Text | viewer/Dimensions.tsx:154 | 2 | bedingt | – | „Folgt der Formel {expression}; die bleibt erhalten“ / “Follows the formula {expression}, which stays” (`dimensions.formula`) | – | – | |
| VW-436 | Status: an Assistent | Text | viewer/Dimensions.tsx:155 | 2 | bedingt | – | „Eine Formel wird nie überschrieben – Enter fragt den Assistenten“ / “A formula is never overwritten – Enter asks the assistant” (`dimensions.toAssistant`) | – | – | |
| VW-437 | Status: wird geprüft | Ladezustand | viewer/Dimensions.tsx:156 | 2 | bedingt | – | „Wird in SolidCraft geprüft …“ / “Trying it in SolidCraft …” (`hud.probing`) | Ohne Spinner | – | |
| VW-438 | Status: ändert Parameter | Text | viewer/Dimensions.tsx:158 | 2 | bedingt | – | „Enter ändert {name}{count, plural, =0 {} one { – # weiteres Maß ändert sich mit} other { – # weitere Maße ändern sich mit}}“ / “Enter changes {name}{count, plural, =0 {} one { – # more dimension follows} other { – # more dimensions follow}}” (`dimensions.changesParameter`) | – | – | |
| VW-439 | Status: direkt | Text | viewer/Dimensions.tsx:158 | 2 | bedingt | – | „Vorschau in der Ansicht – Enter ändert direkt“ / “Preview in the view – Enter changes it directly” (`dimensions.direct`) | – | – | |
| VW-440 | Folgeprobleme | Text | viewer/Dimensions.tsx:203 | 2 | bedingt | – | „Spätere Schritte kämen nicht mit: {list}“ / “Later steps would not follow: {list}” (`dimensions.problems`) | – | – | |
| VW-441 | Anfrage an den Assistenten | Text | viewer/Dimensions.tsx:149 | 2 | im Chat | – | „Ändere {name} (jetzt {expression} = {from}) auf {to}{unit}. Behalte die Absicht der Formel bei und den Rest des Teils.“ / “Change {name} (now {expression} = {from}) to {to}{unit}. Keep the intent of the formula and the rest of the part.” (`dimensions.assistantRequest`) | – | – | |
| VW-442 | Weitere Maße (Strukturpanel) | Überschrift | viewer/Dimensions.tsx:467 | 0 | bedingt: Maße ohne Ort | – | „Weitere Maße“ / “More dimensions” (`dimensions.loose`) | Liegt im Strukturpanel, nicht im 3D | – | |
| VW-443 | Zeile weiteres Maß | Knopf | viewer/Dimensions.tsx:489 | 0 | bedingt | – | Name und Wert | – | – | |

## Montage-Spieler (`viewer/AssemblyPlayer.tsx`)

| ID | Element | Art | Ort | Tiefe | Sichtbar | Gebraucht wenn | Text de / en | Problem | Vorschlag | PR |
|---|---|---|---|---|---|---|---|---|---|---|
| VW-444 | Montage-Spieler | Gruppe | viewer/AssemblyPlayer.tsx:32 | 1 | bedingt: „Zusammenbau“ an | – | „Zusammenbau“ / “Assembly” (`assembly.title`) | Kein Schließen im Panel, Esc schließt nicht | × und Esc | |
| VW-445 | Schritt zurück | Icon-Knopf | viewer/AssemblyPlayer.tsx:42 | 1 | bedingt | – | „Schritt zurück“ / “Step back” (`assembly.previous`) | Keine Tastenkürzel (←/→/Leertaste) | Kürzel | |
| VW-446 | Abspielen / Pause | Icon-Knopf | viewer/AssemblyPlayer.tsx:45 | 1 | bedingt | – | „Zusammenbau abspielen“ / “Play the assembly” (`assembly.play`) · „Pause“ / “Pause” (`assembly.pause`) | de „Pause“ (Substantiv) neben „Zusammenbau abspielen“: ungleichwertig | „Anhalten“ | A19b |
| VW-447 | Schritt vor | Icon-Knopf | viewer/AssemblyPlayer.tsx:57 | 1 | bedingt | – | „Schritt vor“ / “Step forward” (`assembly.next`) | – | – | |
| VW-448 | Zeitleiste | Regler | viewer/AssemblyPlayer.tsx:60 | 1 | bedingt | – | „Zeitleiste des Zusammenbaus“ / “Assembly timeline” (`assembly.timeline`) (nur ARIA) | – | – | A6 |
| VW-449 | Schrittzähler | Text | viewer/AssemblyPlayer.tsx:73 | 1 | bedingt | – | „Schritt {step} von {steps}“ / “Step {step} of {steps}” (`assembly.stepOf`) | – | – | |
| VW-450 | Schrittliste | Gruppe (Liste) | viewer/AssemblyPlayer.tsx:77 | 1 | bedingt | – | „Montageschritte“ / “Assembly steps” (`assembly.steps`) (nur ARIA) | – | – | |
| VW-451 | Schritt (Zeile) | Knopf | viewer/AssemblyPlayer.tsx:80 | 1 | bedingt | – | Schrittname aus „{part} an {target}“ / “{part} onto {target}” (`assembly.join`) bzw. „{part} als Basis“ / “{part} as the base” (`assembly.base`) | – | – | |
| VW-452 | Unterbaugruppe | Text (Badge) | viewer/AssemblyPlayer.tsx:92 | 1 | bedingt | – | Gruppenname | – | – | |
| VW-453 | Quelle der Reihenfolge | Text | viewer/AssemblyPlayer.tsx:98 | 1 | bedingt | – | „Reihenfolge vom Assistenten festgelegt“ / “Order set by the assistant” (`assembly.fromAssistant`) · „Reihenfolge aus der Geometrie vorgeschlagen: Kontakt, von unten nach oben, Verbindungselemente zuletzt“ / “Order proposed from the geometry: contact, bottom up, fasteners last” (`assembly.suggested`) | – | – | |

## Druckplatte (`viewer/PlateBar.tsx`)

| ID | Element | Art | Ort | Tiefe | Sichtbar | Gebraucht wenn | Text de / en | Problem | Vorschlag | PR |
|---|---|---|---|---|---|---|---|---|---|---|
| VW-454 | Plattenleiste | Gruppe | viewer/PlateBar.tsx:23 | 1 | bedingt: Segment „Platte“ | – | „Druckplatte“ / “Print plate” (`plate.title`) | – | – | |
| VW-455 | Vorige Platte | Icon-Knopf | viewer/PlateBar.tsx:34 | 1 | bedingt: > 1 Platte | – | „Vorige Platte“ / “Previous plate” (`plate.previous`) | – | – | |
| VW-456 | Plattenzähler | Text | viewer/PlateBar.tsx:39 | 1 | bedingt | – | „Platte {plate} von {plates}“ / “Plate {plate} of {plates}” (`plate.of`) | Bei 0 belegten Platten „Platte 1 von 0“ möglich (PlateBar.tsx:39) | Sonderfall „Kein Teil passt“ | |
| VW-457 | Platte wird belegt | Ladezustand | viewer/PlateBar.tsx:39 | 1 | bedingt | – | „Platte wird belegt“ / “Laying out the plate” (`plate.computing`) | – | – | |
| VW-458 | Belegung fehlgeschlagen | Fehlerzustand | viewer/PlateBar.tsx:39 | 1 | bedingt | – | „Belegung fehlgeschlagen“ / “Layout failed” (`plate.failed`) | Ohne Grund und ohne Wiederholen | Ursache + „Erneut“ | |
| VW-459 | Nächste Platte | Icon-Knopf | viewer/PlateBar.tsx:42 | 1 | bedingt | – | „Nächste Platte“ / “Next plate” (`plate.next`) | – | – | |
| VW-460 | Bauraum | Text | viewer/PlateBar.tsx:47 | 1 | bedingt: Drucker gewählt | – | Druckername + „{x} × {y} × {z} mm“ / “{x} × {y} × {z} mm” (`plate.volume`) | – | – | |
| VW-461 | Kein Drucker gewählt | Leerzustand | viewer/PlateBar.tsx:52 | 1 | bedingt | – | „Kein Drucker gewählt“ / “No printer chosen” (`plate.noPrinter`) | Keine Aktion zum Wählen | Link „Drucker wählen …“ | |
| VW-462 | Teil zu groß | Text | viewer/PlateBar.tsx:60 | 1 | bedingt | – | „{part} ist größer als das Bett“ / “{part} is larger than the bed” (`plate.tooLarge`) | – | – | |
| VW-463 | Teil zu hoch | Text | viewer/PlateBar.tsx:60 | 1 | bedingt | – | „{part} ist höher als der Bauraum“ / “{part} is taller than the build height” (`plate.tooTall`) | – | – | |

## Live-Leiste und Bau-Status (`viewer/LiveBar.tsx`, `viewer/BuildStatus.tsx`)

| ID | Element | Art | Ort | Tiefe | Sichtbar | Gebraucht wenn | Text de / en | Problem | Vorschlag | PR |
|---|---|---|---|---|---|---|---|---|---|---|
| VW-464 | Geänderte Flächen | Text | viewer/LiveBar.tsx:71 | 0 | bedingt: letzter Schritt änderte etwas | – | „{count, plural, one {# Fläche geändert} other {# Flächen geändert}}“ / “{count, plural, one {# face changed} other {# faces changed}}” (`live.changed`) | – | – | |
| VW-465 | Geänderte Skizzenkurven | Text | viewer/LiveBar.tsx:72 | 0 | bedingt | – | „{count, plural, one {# Skizzenkurve geändert} other {# Skizzenkurven geändert}}“ / “{count, plural, one {# sketch curve changed} other {# sketch curves changed}}” (`live.sketchChanged`) | – | – | |
| VW-466 | Tooltip Änderungen zeigen | Tooltip | viewer/LiveBar.tsx:61 | 0 | bei Hover (nativ `title`) | – | „Zeige hierauf, um die vom letzten Schritt geänderten Flächen zu sehen“ / “Point here to see the faces the latest step changed” (`live.showChanged`) | Hervorheben nur per Maus-Hover (`onPointerEnter`), nicht per Tastatur | Fokus löst ebenfalls aus; `Tip` | A3 |
| VW-467 | Markierung ausblenden | Icon-Knopf | viewer/LiveBar.tsx:76 | 0 | bedingt | – | „Markierung der Änderung ausblenden“ / “Hide the change highlight” (`live.clear`) | – | – | |
| VW-468 | Kamera folgt Änderungen | Symbol-Umschalter | viewer/ViewCube.tsx | 0 | sichtbar bei Modell | – | „Kamera folgt Änderungen“ / “Camera follows changes” (`live.follow`) | Dauerhaft im Bild über dem Modell, auch ohne laufenden Assistenten; laut Audit B-14/N-06 verdeckt | Nur während der Assistent arbeitet oder in die Werkzeugleiste | Unter dem Würfel neben der Start-Ansicht, Text im Tooltip (Entscheidung 09.12.2026) |
| VW-469 | Bau-Zeile | Ladezustand | viewer/BuildStatus.tsx:58 | 0 | bedingt: Assistent arbeitet, Modell sichtbar | – | Plan des Assistenten + Tätigkeit | – | – | |
| VW-470 | Bau-Karte | Ladezustand | viewer/BuildStatus.tsx:36 | 0 | bedingt: Assistent arbeitet, Modell leer | – | „Der Assistent baut“ / “The assistant is building” (`build.title`) (wenn kein Plan) | – | – | |
| VW-471 | Gerade … | Text | viewer/BuildStatus.tsx:12 | 0 | bedingt | – | „Gerade: {what}“ / “Now: {what}” (`build.running`) (mit `steps.*` aus shared/stepMessages, nicht in de/en.json) | `steps.*` liegt außerhalb der i18n-Dateien, entzieht sich der Schlüsselprüfung | – | |
| VW-472 | Zuletzt … | Text | viewer/BuildStatus.tsx:12 | 0 | bedingt | – | „Zuletzt: {what}“ / “Last: {what}” (`build.last`) | – | – | |
| VW-473 | Arbeitet in SolidCraft | Text | viewer/BuildStatus.tsx:14 | 0 | bedingt | – | „Arbeitet in SolidCraft“ / “Working in SolidCraft” (`build.working`) | – | – | |
| VW-474 | Plant den nächsten Schritt | Text | viewer/BuildStatus.tsx:15 | 0 | bedingt | – | „Der Assistent plant den nächsten Schritt“ / “The assistant is planning the next step” (`live.thinking`) | – | – | |
| VW-475 | Fortschritt | Text | viewer/BuildStatus.tsx:45 | 0 | bedingt | – | „{steps, plural, =0 {Noch keine Änderung} one {# Änderung} other {# Änderungen}} · {calls, plural, one {# Aufruf an SolidCraft} other {# Aufrufe an SolidCraft}}“ / “{steps, plural, =0 {No change yet} one {# change} other {# changes}} · {calls, plural, one {# call to SolidCraft} other {# calls to SolidCraft}}” (`build.progress`) | „Aufrufe an SolidCraft“ ist Technikjargon für Nutzer | Weglassen oder in Tooltip | |

## Verbindungshinweis (`viewer/ConnectionNotice.tsx`)

| ID | Element | Art | Ort | Tiefe | Sichtbar | Gebraucht wenn | Text de / en | Problem | Vorschlag | PR |
|---|---|---|---|---|---|---|---|---|---|---|
| VW-476 | SolidCraft wird gesucht | Ladezustand | viewer/ConnectionNotice.tsx:58 | 0 | bedingt: ohne Modell | – | „SolidCraft wird gesucht“ / “Looking for SolidCraft” (`solidcraft.searching`) | – | – | |
| VW-477 | Verbindung zu … | Ladezustand | viewer/ConnectionNotice.tsx:58 | 0 | bedingt: ohne Modell | – | „Verbindung zu {name}“ / “Connecting to {name}” (`solidcraft.connecting`) | `connection.connectingTitle` existiert, wird nicht genutzt | Ungenutzten Schlüssel entfernen | |
| VW-478 | Nicht installiert (Titel) | Fehlerzustand | viewer/ConnectionNotice.tsx:62 | 0 | bedingt | – | „SolidCraft ist nicht installiert“ / “SolidCraft is not installed” (`connection.notInstalledTitle`) | – | – | |
| VW-479 | Nicht installiert (Text) | Text | viewer/ConnectionNotice.tsx:62 | 0 | bedingt | – | „PartBuddy zeigt und ändert Designs über SolidCraft, ein freies CAD-Programm. Installiere SolidCraft und suche dann erneut.“ / “PartBuddy shows and changes designs through SolidCraft, a free CAD program. Install SolidCraft, then look again.” (`connection.notInstalledBody`) | Kein Link/Knopf zum Herunterladen, nur „Erneut suchen“ | Knopf „SolidCraft herunterladen“ | |
| VW-480 | Erneut suchen | Knopf | viewer/ConnectionNotice.tsx:28 | 0 | bedingt | – | „Erneut suchen“ / “Look again” (`connection.retry`) | Bei „Verbindung verloren“ passt „suchen“ nicht | „Neu verbinden“ | |
| VW-481 | Läuft nicht (Titel) | Fehlerzustand | viewer/ConnectionNotice.tsx:65 | 0 | bedingt | – | „SolidCraft läuft nicht“ / “SolidCraft is not running” (`connection.notRunningTitle`) | – | – | |
| VW-482 | Läuft nicht (Text) | Text | viewer/ConnectionNotice.tsx:66 | 0 | bedingt | – | „Starte SolidCraft hier oder öffne es selbst; PartBuddy findet es von allein.“ / “Start SolidCraft here, or open it yourself; PartBuddy finds it on its own.” (`connection.notRunningBody`) | – | – | |
| VW-483 | SolidCraft starten | Knopf | viewer/ConnectionNotice.tsx:38 | 0 | bedingt | – | „SolidCraft starten“ / “Start SolidCraft” (`connection.start`) | Kein `isPending` nach Klick | – | A3 |
| VW-484 | Startet (Chip) | Ladezustand | viewer/ConnectionNotice.tsx:76 | 0 | bedingt: Modell sichtbar | – | „{name} startet“ / “Starting {name}” (`solidcraft.starting`) | – | – | |
| VW-485 | Startet (Titel) | Ladezustand | viewer/ConnectionNotice.tsx:79 | 0 | bedingt: ohne Modell | – | „SolidCraft startet“ / “Starting SolidCraft” (`connection.startingTitle`) | – | – | |
| VW-486 | Startet (Text) | Text | viewer/ConnectionNotice.tsx:79 | 0 | bedingt | – | „SolidCraft wird gestartet, ohne eigenes Fenster: PartBuddy zeigt das Modell selbst. Das dauert meist nur einen Moment.“ / “SolidCraft is starting without a window of its own: PartBuddy shows the model itself. This usually takes a moment.” (`connection.startingBody`) | – | – | |
| VW-487 | Einen Moment | Ladezustand | viewer/ConnectionNotice.tsx:79 | 0 | bedingt | – | „Einen Moment …“ / “One moment …” (`connection.startingProgress`) | – | – | |
| VW-488 | Verbindung verloren (Titel) | Fehlerzustand | viewer/ConnectionNotice.tsx:82 | 0 | bedingt | – | „Die Verbindung zu SolidCraft ist verloren“ / “The connection to SolidCraft was lost” (`connection.lostTitle`) | – | – | |
| VW-489 | Verbindung verloren (Text) | Text | viewer/ConnectionNotice.tsx:82 | 0 | bedingt | – | „PartBuddy behält das letzte Modell und verbindet sich neu, sobald SolidCraft antwortet.“ / “PartBuddy keeps the last model and connects again as soon as SolidCraft answers.” (`connection.lostBody`) | – | – | |
| VW-490 | Nicht erreichbar (Titel) | Fehlerzustand | viewer/ConnectionNotice.tsx:85 | 0 | bedingt | – | „SolidCraft ist nicht erreichbar“ / “SolidCraft could not be reached” (`connection.failedTitle`) | – | – | |
| VW-491 | Nicht erreichbar (Text) | Text | viewer/ConnectionNotice.tsx:86 | 0 | bedingt | – | „Details: {detail}“ / “Details: {detail}” (`connection.failedBody`) | Nur „Details: {Rohtext}“, keine Erklärung | Ein Satz Ursache + Details aufklappbar | |
| VW-492 | Spiegeln fehlgeschlagen (Titel) | Fehlerzustand | viewer/ConnectionNotice.tsx:94 | 0 | bedingt | – | „Das Modell konnte nicht gespiegelt werden“ / “The model could not be mirrored” (`connection.mirrorFailedTitle`) | Keine Aktion (kein Erneut) | „Erneut laden“ | |
| VW-493 | Spiegeln fehlgeschlagen (Text) | Text | viewer/ConnectionNotice.tsx:94 | 0 | bedingt | – | „PartBuddy zeigt den letzten guten Stand. Details: {detail}“ / “PartBuddy shows the last good state. Details: {detail}” (`connection.mirrorFailedBody`) | – | – | |
| VW-494 | Modell unlesbar (Titel) | Fehlerzustand | viewer/ConnectionNotice.tsx:97 | 0 | bedingt | – | „Das Modell konnte nicht gelesen werden“ / “The model could not be read” (`viewer.errorTitle`) | Keine Aktion | – | |
| VW-495 | Modell unlesbar (Text) | Text | viewer/ConnectionNotice.tsx:97 | 0 | bedingt | – | „Die gespiegelte Datei ist beschädigt oder hat ein unbekanntes Format ({message}).“ / “The mirrored file is damaged or has an unknown format ({message}).” (`viewer.errorBody`) | – | – | |
| VW-496 | Kein Körper (Titel) | Leerzustand | viewer/ConnectionNotice.tsx:104 | 0 | bedingt: Design leer | – | „Kein Körper im Design“ / “No body in the design” (`connection.emptyTitle`) | Keine Aktion (Design-System: „eine nächste Aktion“) | Knopf „Assistent fragen“ (Fokus ins Chatfeld) | A9 |
| VW-497 | Kein Körper (Text, SolidCraft-Fenster) | Text | viewer/ConnectionNotice.tsx:105 | 0 | bedingt | – | „Lege in SolidCraft einen Körper an oder lass den Assistenten einen konstruieren. Er erscheint hier nach jedem Schritt.“ / “Create a body in SolidCraft or let the assistant design one. It appears here after every step.” (`connection.emptyBody`) | – | – | |
| VW-498 | Kein Körper (Text, ohne Fenster) | Text | viewer/ConnectionNotice.tsx:105 | 0 | bedingt | – | „Beschreibe dem Assistenten, was du brauchst. Jeder Schritt erscheint hier, Skizzen schon vor dem Körper.“ / “Tell the assistant what you need. Every step appears here, sketches even before the body.” (`connection.emptyBodyHeadless`) | – | – | |
| VW-499 | Modell wird geladen | Ladezustand | viewer/ConnectionNotice.tsx:112 | 0 | bedingt | – | „Modell wird geladen“ / “Loading model” (`viewer.loading`) | – | – | |

## Leistungsanzeige (`viewer/ViewportStats.tsx`)

| ID | Element | Art | Ort | Tiefe | Sichtbar | Gebraucht wenn | Text de / en | Problem | Vorschlag | PR |
|---|---|---|---|---|---|---|---|---|---|---|
| VW-500 | Bilder/s | Text | viewer/ViewportStats.tsx:55 | 0 | bedingt: in Einstellungen eingeschaltet | Leistung prüfen | „Bilder/s“ / “Frames/s” (`viewer.stats.fps`) | Liegt unten rechts wie das Auswahl-Dock (z-10 unter z-40): wird bei Auswahl verdeckt | Oben links unter der Leiste | |
| VW-501 | Bildzeit | Text | viewer/ViewportStats.tsx:56 | 0 | bedingt | – | „Bildzeit“ / “Frame time” (`viewer.stats.frame`) („ms“ fest) | – | – | |
| VW-502 | Zeichenaufrufe | Text | viewer/ViewportStats.tsx:57 | 0 | bedingt | – | „Zeichenaufrufe“ / “Draw calls” (`viewer.stats.calls`) | – | – | |
| VW-503 | Dreiecke | Text | viewer/ViewportStats.tsx:58 | 0 | bedingt | – | „Dreiecke“ / “Triangles” (`viewer.stats.triangles`) | – | – | |


## Schrittvorschauen (`viewer/StepPreviews.tsx`)

| ID | Element | Art | Ort | Tiefe | Sichtbar | Gebraucht wenn | Text de / en | Problem | Vorschlag | PR |
|---|---|---|---|---|---|---|---|---|---|---|
| VW-504 | Vorschaubilder der Schritte (unsichtbarer Erzeuger) | – | viewer/StepPreviews.tsx:101 | – | nie (rendert `null`) | Bilder für Chat/Zeitleiste | – | Keine eigene Bedienfläche | – | |

# Druck (`print/`)

## Material-Chip in der Statusleiste (`print/MaterialMenu.tsx`)

| ID | Element | Art | Ort | Tiefe | Sichtbar | Gebraucht wenn | Text de / en | Problem | Vorschlag | PR |
|---|---|---|---|---|---|---|---|---|---|---|
| DR-001 | Material-Chip | Knopf (Menü) | print/MaterialMenu.tsx:44 | 0 | bedingt: Druckprofil geladen | Material wechseln | sichtbar „{Material} · {Drucker}“ | Zeigt den Drucker, das Menü wechselt aber nur das Material; `text-xs` in `h-full` der Statusleiste, Zielhöhe hängt von der Leiste ab | Druckerwechsel ins Menü oder Drucker aus dem Chip nehmen | A17 |
| DR-002 | Tooltip Material-Chip | Tooltip | print/MaterialMenu.tsx:53 | 0 | bei Hover | – | „Material dieses Teils und Drucker ändern“ / “Change the material of this part and the printer” (`print.chipHint`) | Verspricht „Drucker ändern“, das Menü bietet nur „Drucker und Material …“ (Einstellungen) | „Material wechseln; Drucker in den Einstellungen“ | A17 |
| DR-003 | Menü | Menü | print/MaterialMenu.tsx:58 | 1 | im Menü | – | „Material dieses Teils“ / “Material of this part” (`print.menuLabel`) | Materialliste lädt ohne Anzeige, Ladefehler wird verschluckt (MaterialMenu.tsx:33): leeres Menü bis auf „Drucker und Material …“ | Lade- und Fehlerzeile | A5, A17 |
| DR-004 | Überschrift Material | Überschrift | print/MaterialMenu.tsx:84 | 1 | im Menü | – | „Material dieses Teils“ / “Material of this part” (`print.partMaterial`) | Gleich wie Menüname | – | A17 |
| DR-005 | Materialeintrag | Menüeintrag | print/MaterialMenu.tsx:86 | 1 | im Menü | – | Materialname + „bis {degrees}°“ / “up to {degrees}°” (`print.overhangShort`) | „bis 45°“ ohne Bezug (Überhang) | „Überhang bis 45°“ als Tooltip | A17 |
| DR-006 | Häkchen aktives Material | Icon | print/MaterialMenu.tsx:91 | 1 | im Menü | – | – | – | – | A17 |
| DR-007 | Drucker und Material … | Menüeintrag | print/MaterialMenu.tsx:99 | 1 | im Menü | Profile bearbeiten | „Drucker und Material …“ / “Printer and material …” (`print.edit`) | – | – | A4, A17 |
| DR-008 | Material nicht gesetzt | Toast | print/MaterialMenu.tsx:77 | 1 | bedingt | – | „Das Material konnte nicht gesetzt werden.“ / “The material could not be set.” (`print.materialFailed`) | Ohne Ursache | – | A5, A17 |

## Druckprüfung (`print/PrintCheckChip.tsx`)

| ID | Element | Art | Ort | Tiefe | Sichtbar | Gebraucht wenn | Text de / en | Problem | Vorschlag | PR |
|---|---|---|---|---|---|---|---|---|---|---|
| DR-009 | Ampel-Chip | Knopf (Popover) | print/PrintCheckChip.tsx:231 | 0 | bedingt: verbunden und Prüfung vorhanden | Druckbereitschaft sehen | Text je Zustand (folgende Zeilen) | Verschwindet ganz ohne Verbindung (PrintCheckChip.tsx:218), statt „nicht geprüft“ zu sagen | Chip bleibt, Zustand „Ohne SolidCraft nicht geprüft“ | |
| DR-010 | Status druckbereit | Text | print/PrintCheckChip.tsx:213 | 0 | bedingt | – | „Druckbereit“ / “Ready to print” (`check.status.ready`) | – | – | |
| DR-011 | Status Befunde | Text | print/PrintCheckChip.tsx | 0 | bedingt | – | „Druckbereit · {count, plural, one {# Befund} other {# Befunde}}“ / “Ready to print · {count} finding(s)” (`check.status.findings`) | – | – | A17 erledigt |
| DR-012 | Status nicht druckbereit | Text | print/PrintCheckChip.tsx:213 | 0 | bedingt | – | „Nicht druckbereit“ / “Not ready to print” (`check.status.block`) | – | – | |
| DR-013 | Status prüft noch | Ladezustand | print/PrintCheckChip.tsx:213 | 0 | bedingt: Messung > Verzögerung | – | „Prüft noch“ / “Checking” (`check.status.measuring`) | – | – | |
| DR-014 | Status nicht vollständig | Text | print/PrintCheckChip.tsx:213 | 0 | bedingt | – | „Nicht vollständig geprüft“ / “Not fully checked” (`check.status.unmeasured`) | – | – | |
| DR-015 | Status druckbereit mit Ausgeblendeten | Text | print/PrintCheckChip.tsx:213 | 0 | bedingt | – | „Druckbereit, {count} ausgeblendet“ / “Ready to print, {count} hidden” (`check.status.readyHidden`) | Kein Plural, Bezugswort fehlt („2 ausgeblendet“ – was?) | „…, 2 Körper ausgeblendet“ mit Plural | A17 |
| DR-016 | Ampelpunkt | Icon | print/PrintCheckChip.tsx:239 | 0 | sichtbar | – | – (aria-hidden) | – (Text steht daneben) | – | |
| DR-017 | Spinner prüft | Ladezustand | print/PrintCheckChip.tsx:244 | 0 | bedingt | – | „Prüft noch“ / “Checking” (`check.status.measuring`) (ARIA) | – | – | |
| DR-018 | Ansage für Screenreader | Text | print/PrintCheckChip.tsx:223 | 0 | nur Screenreader | – | Endzustand der Ampel | – | – | |
| DR-019 | Popover-Titel | Überschrift | print/PrintCheckChip.tsx:504 | 1 | im Popover | – | „Druckprüfung“ / “Print check” (`check.title`) | – | – | A17 erledigt |
| DR-020 | Keine Probleme | Leerzustand | print/PrintCheckChip.tsx:257 | 1 | bedingt | – | „Keine Probleme gefunden: Das Teil passt in den Bauraum, die Wände sind dick genug, nichts neigt sich über den Überhangwinkel.“ / “No problems found: the part fits the build volume, the walls are thick enough, nothing leans past the overhang angle.” (`check.none`) | – | – | |
| DR-021 | Bisher keine Probleme | Leerzustand | print/PrintCheckChip.tsx:257 | 1 | bedingt | – | „Bisher keine Probleme gefunden.“ / “No problems found so far.” (`check.noneSoFar`) | – | – | |
| DR-022 | Befundzeile mit Ort oder Körper | Knopf | print/PrintCheckChip.tsx:167 | 1 | im Popover | Stelle im Modell zeigen; ohne Stelle (`located.box` fehlt) die genannten Körper wählen (immer `{ kind: 'bodies' }`, auch bei einem: kein Verschiebegriff) und „Auswahl einpassen“ (`bodiesOf`, Manuel 07.12.2026); ohne Körperbezug (Feature, Gelenkstellung, Ausgelassenes, Körper ohne Flächen) kein Knopf | Befundtext + ARIA-Zusatz „Stelle zeigen“ / “Show the place” (`check.show`) | Hover hebt hervor, Klick zoomt: zwei Wirkungen, nur am Fadenkreuz-Icon erkennbar | Sichtbarer Text „Stelle zeigen“ beim Hover | A17 |
| DR-023 | Flächenzahl | Text | print/PrintCheckChip.tsx:147 | 1 | bedingt | – | „{count, plural, one {# Fläche} other {# Flächen}}“ / “{count, plural, one {# face} other {# faces}}” (`check.faces`) | – | – | |
| DR-024 | „weitere“ in Listen | Text | print/PrintCheckChip.tsx:64 | 1 | bedingt | – | „{count, plural, one {# weiterer} other {# weitere}}“ / “{count} more” (`check.more`) | en ohne Plural-Syntax | – | |
| DR-025 | Befund zu groß | Text | print/PrintCheckChip.tsx:29 | 1 | bedingt | – | „{body} ist zu groß für den Bauraum: {size} mm, Platz ist {bed} mm“ / “{body} is too large for the build volume: {size} mm, the printer takes {bed} mm” (`check.finding.size`) | de „Platz ist“ / en “the printer takes”: ungleich | – | A17-Reste: Körper im Kopf, zwei zu große Körper lesen sich auseinander |
| DR-026 | Befund zu groß, gedreht passend | Text | print/PrintCheckChip.tsx:29 | 1 | bedingt | – | „{body} ist zu groß für den Bauraum: {size} mm, Platz ist {bed} mm. Auf eine andere Seite gelegt würde es passen.“ / “{body} is too large for the build volume: {size} mm, the printer takes {bed} mm. Laid on another side it would fit.” (`check.finding.sizeLying`) | Keine Aktion „Hinlegen“ | Knopf „Aufs Bett legen“ | A17-Reste (Kopf) |
| DR-027 | Befund Wand zu dünn | Text | print/PrintCheckChip.tsx:37 | 1 | bedingt | – | „Wände nur {thickness} mm, dünner als eine Linie der {nozzle}-mm-Düse: werden nicht gedruckt“ / “Walls only {thickness} mm, thinner than one line of the {nozzle} mm nozzle: they do not print” (`check.finding.wallTooThin`) | – | – | |
| DR-028 | Befund Wand dünn | Text | print/PrintCheckChip.tsx:38 | 1 | bedingt | – | „Wände nur {thickness} mm, mindestens {minimum} mm (zwei Linien)“ / “Walls only {thickness} mm, at least {minimum} mm (two lines)” (`check.finding.wallThin`) | – | – | |
| DR-029 | Befund Boden zu dünn | Text | print/PrintCheckChip.tsx:35 | 1 | bedingt | – | „Böden oder Deckel nur {thickness} mm, dünner als eine Schicht: werden nicht gedruckt“ / “Floors or lids only {thickness} mm, thinner than one layer: they do not print” (`check.finding.floorTooThin`) | – | – | |
| DR-030 | Befund Boden dünn | Text | print/PrintCheckChip.tsx:35 | 1 | bedingt | – | „Böden oder Deckel nur {thickness} mm, mindestens {minimum} mm{layers, select, none {} other { ({layers} Schichten)}}“ / “Floors or lids only {thickness} mm, at least {minimum} mm{layers, select, none {} other { ({layers} layers)}}” (`check.finding.floorThin`) | – | – | |
| DR-031 | Befund Überhang | Text | print/PrintCheckChip.tsx:40 | 1 | bedingt | – | „{area} mm² neigen sich über {limit}°: Sie brauchen Stützen“ / “{area} mm² lean beyond {limit}°: they need support” (`check.finding.overhang`) | – | – | |
| DR-032 | Befund gerundete Bettkante | Text | print/PrintCheckChip.tsx:42 | 1 | bedingt | – | „{area} mm² gerundete Bettkanten neigen sich über {limit}°: Der Fuß der Kanten wölbt sich auf – eine Fase mit höchstens {chamfer}° druckt sauber“ / “{area} mm² of rounded bed edges lean beyond {limit}°: their foot curls up – a chamfer of at most {chamfer}° prints clean” (`check.finding.roundBedEdge`) | – | – | |
| DR-033 | Befund kleine Bohrung | Text | print/PrintCheckChip.tsx:44 | 1 | bedingt | – | „{count, plural, one {Eine Bohrung unter {minimum} mm ({diameter} mm)} other {# Bohrungen unter {minimum} mm, die kleinste {diameter} mm}}: So kleine Bohrungen wachsen zu oder werden zu klein – nach dem Druck aufbohren“ / “{count, plural, one {A hole under {minimum} mm across ({diameter} mm)} other {# holes under {minimum} mm across, the smallest {diameter} mm}}: holes that small close up or come out under size – drill them out after printing” (`check.finding.smallHole`) | – | – | |
| DR-034 | Befund dünner Zapfen | Text | print/PrintCheckChip.tsx:46 | 1 | bedingt | – | „{count, plural, one {Ein Zapfen oder Steg unter {minimum} mm ({diameter} mm)} other {# Zapfen oder Stege unter {minimum} mm, der dünnste {diameter} mm}}: So dünne, frei stehende Teile brechen leicht ab – dicker machen, anbinden oder einen Stift einsetzen“ / “{count, plural, one {A pin or post under {minimum} mm across ({diameter} mm)} other {# pins or posts under {minimum} mm across, the thinnest {diameter} mm}}: free-standing parts that thin break off easily – make them thicker, tie them in or use a bought pin” (`check.finding.thinPin`) | – | – | |
| DR-035 | Befund scharfe Kanten | Text | print/PrintCheckChip.tsx:48 | 1 | bedingt | – | „{count, plural, one {Eine scharfe Kante} other {# scharfe Kanten}} ({length} mm) an Körpern ganz ohne gerundete oder gefaste Außenkante: Die Gestaltungsregeln runden sichtbare Außenkanten nach Teilgröße, an Platten höchstens bis zur halben Dicke – hier {radii}“ / “{count, plural, one {A sharp edge} other {# sharp edges}} ({length} mm) on bodies with no rounded or chamfered outer edge at all: the design rules round seen outer edges by the size of the part, on a plate at most half its thickness – here {radii}” (`check.finding.sharpEdge`) | Sehr lang | Kürzen | |
| DR-036 | Befund viele Radien | Text | print/PrintCheckChip.tsx:50 | 1 | bedingt | – | „Außenkanten mit {count} verschiedenen Radien ({radii} mm): Die Gestaltungsregeln nehmen höchstens {most} Radien je Teil, damit die Rundungen zusammenpassen“ / “Outer edges rounded with {count} different radii ({radii} mm): the design rules use at most {most} per part, so the rounds match” (`check.finding.edgeRadii`) | – | – | |
| DR-037 | Befund scharfer Fuß | Text | print/PrintCheckChip.tsx:52 | 1 | bedingt | – | „{count, plural, one {Ein schlanker Arm steht} other {# Seiten schlanker Arme stehen}} mit scharfer Innenecke auf, der dünnste {thickness} mm dick und {length} mm lang: Dort bricht er unter Last zuerst – den Fuß mit mindestens {radius} mm runden“ / “{count, plural, one {A slender arm stands} other {# sides of slender arms stand}} on a sharp inner corner, the thinnest {thickness} mm thick and {length} mm long: it breaks there first under load – round the root at least {radius} mm” (`check.finding.rootCorner`) | – | – | |
| DR-038 | Befund flache Schräge | Text | print/PrintCheckChip.tsx:54 | 1 | bedingt | – | „{count, plural, one {Eine nach oben weisende Fläche ist} other {# nach oben weisende Flächen sind}} weniger als {limit}° geneigt, die flachste {angle}°: Die Schichten zeigen sich dort als etwa {step} mm breite Stufen“ / “{count, plural, one {A face facing up leans} other {# faces facing up lean}} less than {limit}° from flat, the shallowest {angle}°: the layers show there as steps about {step} mm wide” (`check.finding.shallowSlope`) | – | – | |
| DR-039 | Befund Schalenecke | Text | print/PrintCheckChip.tsx:56 | 1 | bedingt | – | „{count, plural, one {An einer gerundeten Außenkante} other {An # gerundeten Außenkanten}} wird die Schale in der Ecke {thickness} mm dünn, unter der halben Wand von {wall} mm: außen {radius} mm gerundet, innen nicht passend – innen {inner} mm runden“ / “{count, plural, one {At a rounded outer edge} other {At # rounded outer edges}} the shell thins to {thickness} mm in the corner, under half its {wall} mm wall: rounded {radius} mm outside, not inside to match – round the inside {inner} mm” (`check.finding.shellCorner`) | Sehr lang | Kürzen | |
| DR-040 | Befund enger Schlitz | Text | print/PrintCheckChip.tsx:58 | 1 | bedingt | – | „Schlitze bis {gap} mm, unter den {minimum} mm, die mit dieser Düse offen bleiben: Die Wände daneben drücken sich zusammen und schließen sie“ / “Slots down to {gap} mm, under the {minimum} mm that stay open with this nozzle: the walls beside them squeeze together and close them” (`check.finding.narrowGap`) | – | – | |
| DR-041 | Befund wenig Auflage | Text | print/PrintCheckChip.tsx:65 | 1 | bedingt | – | „{count, plural, one {Nur {area} mm² von {bodies} liegen auf dem Druckbett, zu wenig für die Höhe: kann sich lösen oder kippen – ein Brim hält es} other {# Körper liegen für ihre Höhe kaum auf dem Druckbett ({bodies}), am wenigsten {area} mm²: können sich lösen oder kippen – ein Brim hält sie}}“ / “{count, plural, one {Only {area} mm² of {bodies} lie on the bed for its height: it may come loose or tip over – a brim holds it} other {# bodies have little on the bed for their height ({bodies}), the least {area} mm²: they may come loose or tip over – a brim holds them}}” (`check.finding.contact`) | – | – | |
| DR-042 | Befund offener Körper | Text | print/PrintCheckChip.tsx:68 | 1 | bedingt | – | „{count, plural, one {{bodies} ist kein geschlossener Körper} other {{bodies} sind keine geschlossenen Körper}}: eine offene Fläche ohne Volumen wird nicht gedruckt“ / “{count, plural, one {{bodies} is no closed solid} other {{bodies} are no closed solids}}: an open surface without volume does not print” (`check.finding.open`) | – | – | |
| DR-043 | Befund ohne Flächen | Text | print/PrintCheckChip.tsx:70 | 1 | bedingt | – | „{count, plural, one {{bodies} hat} other {{bodies} haben}} in der Ansicht keine Flächen: Größe, Wände, Überhänge und Auflage sind nicht geprüft“ / “{count, plural, one {{bodies} has} other {{bodies} have}} no faces in the view: size, walls, overhangs and bed contact are not checked” (`check.finding.noFaces`) | – | – | |
| DR-044 | Befund Druckfläche verloren | Text | print/PrintCheckChip.tsx:72 | 1 | bedingt | – | „{count, plural, one {Die Druckfläche von {bodies} ist keine ebene Fläche des Körpers mehr} other {Die Druckflächen von {bodies} sind keine ebenen Flächen der Körper mehr}} (umbenannt oder geändert): ohne sie geprüft. Leg sie dort neu fest, wo das Teil liegen soll.“ / “{count, plural, one {The print face of {bodies} is no flat face of it any more} other {The print faces of {bodies} are no flat faces of them any more}} (renamed or changed): {count, plural, one {checked without it. Set it again} other {checked without them. Set them again}} where the part should lie.” (`check.finding.faceLost`) | – | – | |
| DR-045 | Befund getrennte Körper | Text | print/PrintCheckChip.tsx:74 | 1 | bedingt | – | „{bodies} sind getrennte Körper: Sie berühren sich, doch der Slicer legt jeden für sich aufs Druckbett. Vereinige sie, wenn sie ein Teil sind.“ / “{bodies} are separate bodies: they touch, but the slicer lays each on the bed by itself. Combine them if they are one part.” (`check.finding.separate`) | Kein Knopf „Vereinen“ | Aktion anbieten | |
| DR-046 | Befund verschmolzen | Text | print/PrintCheckChip.tsx:76 | 1 | bedingt | – | „{bodies} werden in einem Stück gedruckt und berühren sich: Dort verschmelzen sie, und der Mechanismus zwischen ihnen bewegt sich nicht. Lass dort einen Spalt.“ / “{bodies} print as one piece and touch: they fuse there, and the mechanism between them does not move. Leave a gap there.” (`check.finding.fused`) | – | – | |
| DR-047 | Befund Feature-Fehler | Text | print/PrintCheckChip.tsx:78 | 1 | bedingt | – | „{feature}: {message}“ / “{feature}: {message}” (`check.finding.feature`) | `{message}` roh aus SolidCraft (englisch) | – | |
| DR-048 | Befund Überschneidung | Text | print/PrintCheckChip.tsx:80 | 1 | bedingt | – | „{a} und {b} überschneiden sich um {volume} mm³ – als getrennte Teile passen sie so nicht zusammen; gehören sie zu einem Teil, vereinen“ / “{a} and {b} overlap by {volume} mm³ – as separate parts they do not go together; combine them if they are one part” (`check.finding.overlap`) | – | – | |
| DR-049 | Befund zu eng | Text | print/PrintCheckChip.tsx:82 | 1 | bedingt | – | „{a} und {b} kommen sich bis auf {gap} mm nahe, ohne sich zu berühren – unter der Steckpassung von {minimum} mm je Seite gehen sie nur mit Kraft zusammen“ / “{a} and {b} come within {gap} mm without touching – under the push fit of {minimum} mm per side, they only go together with force” (`check.finding.tight`) | – | – | |
| DR-050 | Befund zu eng (Print-in-Place) | Text | print/PrintCheckChip.tsx:82 | 1 | bedingt | – | „{a} und {b} werden in einem Stück gedruckt und bewegen sich gegeneinander, kommen sich aber bis auf {gap} mm nahe – unter dem Print-in-Place-Spalt von {minimum} mm verschmelzen sie dort im Druck“ / “{a} and {b} print as one piece and move against each other, but come within {gap} mm – under the print-in-place gap of {minimum} mm they fuse there in the print” (`check.finding.tightInPlace`) | – | – | |
| DR-051 | Befund Löcher versetzt | Text | print/PrintCheckChip.tsx:84 | 1 | bedingt | – | „Die {diameter}-mm-Löcher in {a} und {b} liegen {offset} mm neben einer Linie – eine Schraube geht nicht durch beide“ / “The {diameter} mm holes in {a} and {b} are {offset} mm off one line – a screw through both does not pass” (`check.finding.holesOffset`) | – | – | |
| DR-052 | Befund Gelenk blockiert | Text | print/PrintCheckChip.tsx:86 | 1 | bedingt | – | „{joint}: {a} und {b} stoßen bei {at} aneinander – das Gelenk erreicht seine Grenze von {limit} nicht“ / “{joint}: {a} and {b} touch at {at} – the joint does not reach its limit of {limit}” (`check.finding.blocked`) | – | – | |
| DR-053 | Befund Gelenk ohne Grenze blockiert | Text | print/PrintCheckChip.tsx:86 | 1 | bedingt | – | „{joint}: {a} und {b} stoßen bei {at} aneinander – das Gelenk hat in diese Richtung keine Grenze und bleibt dort stehen“ / “{joint}: {a} and {b} touch at {at} – the joint has no limit that way and stops there” (`check.finding.blockedFree`) | – | – | |
| DR-054 | Befund unterdrückt | Text | print/PrintCheckChip.tsx:88 | 1 | bedingt | – | „{count, plural, one {{features} ist unterdrückt} other {{features}{more, plural, =0 {} one { und eins mehr} other { und # weitere}} sind unterdrückt}}: nicht im geprüften und exportierten Teil“ / “{count, plural, one {{features} is suppressed} other {{features}{more, plural, =0 {} one { and one more} other { and # more}} are suppressed}}: not in the part as checked and exported” (`check.finding.suppressed`) | – | – | |
| DR-055 | Befund zurückgerollt | Text | print/PrintCheckChip.tsx:88 | 1 | bedingt | – | „Der Verlauf ist zurückgesetzt: {features}{more, plural, =0 {} one { und eins mehr} other { und # weitere}} {count, plural, one {fehlt} other {fehlen}} im geprüften und exportierten Teil“ / “The timeline is rolled back: {features}{more, plural, =0 {} one { and one more} other { and # more}} {count, plural, one {is} other {are}} not in the part as checked and exported” (`check.finding.rolledBack`) | – | – | |
| DR-056 | Befund Gelenkstellung | Text | print/PrintCheckChip.tsx:90 | 1 | bedingt | – | „{joint} steht auf {value}, nicht wie konstruiert – exportiert und geprüft wird diese Stellung“ / “{joint} stands at {value}, not as designed – the part is exported and checked the way it stands” (`check.finding.posed`) | – | – | |
| DR-057 | Prüfung läuft noch | Ladezustand | print/PrintCheckChip.tsx:265 | 1 | bedingt | – | „Die Prüfung läuft noch. Überschneidungen, zu enge Spalte oder ein blockiertes Gelenk können noch dazukommen.“ / “The check is still running. Overlaps, gaps that are too tight or a blocked joint may still turn up.” (`check.measuring`) | – | – | |
| DR-058 | Nicht gemessen | Text | print/PrintCheckChip.tsx:105 | 1 | bedingt | – | „Nicht oder nicht vollständig gemessen: {what}. Befunde dazu können fehlen.“ / “Not measured, or not all of it: {what}. Findings there may be missing.” (`check.unmeasured`) | – | – | |
| DR-059 | Messgröße Abstände | Text | print/PrintCheckChip.tsx:103 | 1 | bedingt | – | „die Abstände zwischen den Teilen“ / “the gaps between the parts” (`check.measure.clearance`) | – | – | |
| DR-060 | Messgröße Gelenkwege | Text | print/PrintCheckChip.tsx:103 | 1 | bedingt | – | „die Wege der Gelenke“ / “the travel of the joints” (`check.measure.joints`) | – | – | |
| DR-061 | Ansicht nicht gelesen | Fehlerzustand | print/PrintCheckChip.tsx:104 | 1 | bedingt | – | „Die Ansicht konnte den neuesten Stand nicht lesen; er ist nicht geprüft.“ / “The view could not read the newest state; it is not checked.” (`check.lacking.mirror`) | Keine Aktion (Erneut prüfen) | „Erneut prüfen“ | A17 |
| DR-062 | Prüfung abgebrochen | Fehlerzustand | print/PrintCheckChip.tsx:104 | 1 | bedingt | – | „Die Druckprüfung ist mit einem Fehler abgebrochen; dieser Stand ist nicht geprüft.“ / “The print check broke off with an error; this state is not checked.” (`check.lacking.check`) | Keine Aktion | „Erneut prüfen“ | A17 |
| DR-063 | Netzkörper ungeprüft | Text | print/PrintCheckChip.tsx:277 | 1 | bedingt | – | „Nicht auf Abstände geprüft (Netzkörper): {bodies}“ / “Not checked for gaps (mesh bodies): {bodies}” (`check.unchecked`) | – | – | |
| DR-064 | Ausgeblendete Körper | Text | print/PrintCheckChip.tsx:282 | 1 | bedingt | – | „Ausgeblendet, darum weder geprüft noch exportiert: {bodies}“ / “Hidden, so neither checked nor exported: {bodies}” (`check.hidden`) | – | – | |
| DR-065 | Grundlage der Prüfung | Text | print/PrintCheckChip.tsx:285 | 1 | im Popover | – | „Geprüft nach jeder Änderung, mit Drucker und Material dieses Teils, jeder Körper so, wie er auf dem Bett liegt. Ausgeblendete Körper zählen nicht; Stützen plant der Slicer.“ / “Checked after every change, with the printer and material of this part, each body as it lies on the bed. Hidden bodies do not count; supports are up to the slicer.” (`check.basis`) | – | – | |
| DR-066 | Für den Slicer exportieren | Knopf | print/PrintCheckChip.tsx:288 | 1 | bedingt: grün | – | „Für den Slicer exportieren (3MF)“ / “Export for the slicer (3MF)” (`check.export`) | – | – | A17 |

## Export trotz Befund (`print/ExportConfirm.tsx`)

| ID | Element | Art | Ort | Tiefe | Sichtbar | Gebraucht wenn | Text de / en | Problem | Vorschlag | PR |
|---|---|---|---|---|---|---|---|---|---|---|
| DR-067 | Dialog | Dialog | print/ExportConfirm.tsx:44 | 2 | bedingt: Export bei roter oder unfertiger Prüfung | – | – | – | – | A5 |
| DR-068 | Titel | Überschrift | print/ExportConfirm.tsx:47 | 2 | bedingt | – | „Trotzdem exportieren?“ / “Export anyway?” (`check.confirm.title`) | – | – | |
| DR-069 | Text rot | Text | print/ExportConfirm.tsx:52 | 2 | bedingt: blockierende Befunde | – | „Die Druckprüfung ist rot. So wird das Teil voraussichtlich nicht sauber gedruckt:“ / “The print check is red. As it is, the part will likely not print cleanly:” (`check.confirm.body`) | Verweist auf eine Farbe („ist rot“), WCAG 1.4.1 | „… meldet Fehler, die den Druck verhindern“ | A17 |
| DR-070 | Befundliste | Text | print/ExportConfirm.tsx:53 | 2 | bedingt | – | Befundtexte | Ohne „Stelle zeigen“ | – | |
| DR-071 | Prüfung läuft noch | Text | print/ExportConfirm.tsx:61 | 2 | bedingt | – | „Die Druckprüfung ist noch nicht fertig. Es können noch Befunde dazukommen, etwa Überschneidungen oder ein blockiertes Gelenk.“ / “The print check has not finished yet. Findings may still turn up, such as overlaps or a blocked joint.” (`check.confirm.measuring`) | Kein Spinner, obwohl laufend | `Busy` | A17 |
| DR-072 | Nicht vollständig | Text | print/ExportConfirm.tsx:62 | 2 | bedingt | – | „Die Druckprüfung ist nicht vollständig gelaufen. Nicht oder nicht vollständig gemessen: {what}.“ / “The print check did not run in full. Not measured, or not all of it: {what}.” (`check.confirm.unmeasured`) | – | – | |
| DR-073 | Inzwischen fertig | Text | print/ExportConfirm.tsx:68 | 2 | bedingt | – | „Die Messung ist inzwischen fertig.“ / “The measuring has finished in the meantime.” (`check.confirm.done`) | Sagt nicht, ob jetzt alles grün ist | „… fertig: keine Befunde“ | A17 |
| DR-074 | Abbrechen | Knopf | print/ExportConfirm.tsx:71 | 2 | bedingt | – | „Abbrechen“ / “Cancel” (`check.confirm.cancel`) | – | – | |
| DR-075 | Trotzdem exportieren | Knopf | print/ExportConfirm.tsx:74 | 2 | bedingt | – | „Trotzdem exportieren“ / “Export anyway” (`check.confirm.go`) | Primär-Stil für die riskante Wahl | `secondary`/`danger` | A17 |
| DR-076 | Esc / Klick daneben | Kürzel | print/ExportConfirm.tsx:40 | Kürzel | – | – | – | – | – | A2 |

## Katalog-Auswahl (`print/CatalogPicker.tsx`)

| ID | Element | Art | Ort | Tiefe | Sichtbar | Gebraucht wenn | Text de / en | Problem | Vorschlag | PR |
|---|---|---|---|---|---|---|---|---|---|---|
| DR-077 | Drucker aus der Liste … | Knopf | print/CatalogPicker.tsx:76 | 2 | Druckprofile, Reiter Drucker | – | „Drucker aus der Liste …“ / “Printer from the list …” (`print.add`) | Deaktiviert bei voller Liste, Grund steht darunter (ok) | – | A17 |
| DR-078 | Material hinzufügen | Knopf | print/CatalogPicker.tsx:76 | 3 | Reiter Material | – | „Material hinzufügen“ / “Add material” (`print.materialCatalog.add`) | Uneinheitlich zu „Drucker aus der Liste …“ (Ellipse, Wortlaut) | „Material aus der Liste …“ | A17 |
| DR-079 | Katalog (Popover) | Dialog | print/CatalogPicker.tsx:82 | 3 | im Popover | – | „Druckerkatalog“ / “Printer catalog” (`print.catalog`) · „Materialkatalog“ / “Material catalog” (`print.materialCatalog.catalog`) | – | – | |
| DR-080 | Suche Drucker | Feld | print/CatalogPicker.tsx:86 | 3 | im Popover | – | „Marke oder Modell suchen“ / “Search brand or model” (`print.catalogSearch`) | – | – | A6 |
| DR-081 | Suche Material | Feld | print/CatalogPicker.tsx:86 | 3 | im Popover | – | „Material suchen“ / “Search material” (`print.materialCatalog.catalogSearch`) | – | – | A6 |
| DR-082 | Suche leeren | Icon-Knopf | print/CatalogPicker.tsx:92 | 3 | bedingt: Text im Feld | – | „Suche leeren“ / “Clear search” (`settings.search.clear`) | Kein Tooltip | – | A3 |
| DR-083 | Herstellerüberschrift | Überschrift | print/CatalogPicker.tsx:109 | 3 | im Popover | – | Markenname | – | – | |
| DR-084 | Katalogeintrag | Menüeintrag | print/CatalogPicker.tsx:111 | 3 | im Popover | – | Modell + „X × Y × Z mm“ bzw. „45°“ | „45°“ ohne Bezug | „Überhang 45°“ | A17 |
| DR-085 | Kein Drucker passt | Leerzustand | print/CatalogPicker.tsx:104 | 3 | bedingt | – | „Kein Drucker passt. Kopiere einen vorhandenen und trage die Werte von Hand ein.“ / “No printer matches. Copy an existing one and enter the values by hand.” (`print.catalogEmpty`) | – | – | |
| DR-086 | Kein Material passt | Leerzustand | print/CatalogPicker.tsx:104 | 3 | bedingt | – | „Kein Material passt. Kopiere ein vorhandenes und trage die Werte von Hand ein.“ / “No material matches. Copy an existing one and enter the values by hand.” (`print.materialCatalog.catalogEmpty`) | – | – | |
| DR-087 | Hinweis Drucker | Text | print/CatalogPicker.tsx:120 | 3 | im Popover | – | „Werte laut Hersteller. Daraus wird ein eigenes Profil, das du frei ändern kannst.“ / “Values as stated by the maker. It becomes a profile of your own that you can change freely.” (`print.catalogHint`) | – | – | |
| DR-088 | Hinweis Material | Text | print/CatalogPicker.tsx:120 | 3 | im Popover | – | „Startwerte je Materialtyp aus Konstruktionsleitfäden, nicht für deinen Drucker gemessen. Daraus wird ein eigenes Profil; passe es nach einem Probedruck an.“ / “Starting values per material type from design guides, not measured on your printer. It becomes a profile of your own; adjust it after a test print.” (`print.materialCatalog.catalogHint`) | – | – | |

## Druckprofile (`print/PrintProfilesEditor.tsx`)

| ID | Element | Art | Ort | Tiefe | Sichtbar | Gebraucht wenn | Text de / en | Problem | Vorschlag | PR |
|---|---|---|---|---|---|---|---|---|---|---|
| DR-089 | Profile werden geladen | Ladezustand | print/PrintProfilesEditor.tsx:361 | 2 | bedingt | – | „Profile werden geladen …“ / “Loading profiles …” (`print.loading`) | Ladefehler ohne `catch` (PrintProfilesEditor.tsx:314): bleibt für immer „wird geladen“ | Fehlerzustand mit „Erneut“ | A5 |
| DR-090 | Reiterleiste | Gruppe | print/PrintProfilesEditor.tsx:406 | 2 | sichtbar | – | „Drucker und Material“ / “Printer and material” (`print.title`) | – | – | |
| DR-091 | Reiter Drucker | Knopf (Reiter) | print/PrintProfilesEditor.tsx:408 | 2 | sichtbar | – | „Drucker“ / “Printer” (`print.tab.printer`) | – | – | |
| DR-092 | Reiter Material | Knopf (Reiter) | print/PrintProfilesEditor.tsx:408 | 2 | sichtbar | – | „Material“ / “Material” (`print.tab.material`) | – | – | |
| DR-093 | Druckerliste | Auswahl (Liste) | print/PrintProfilesEditor.tsx:138 | 2 | Reiter Drucker | – | „Drucker“ / “Printers” (`print.printers`) | Auswählen zum Ansehen macht den Drucker sofort zum aktiven (PrintProfilesEditor.tsx:423); im Material-Reiter dagegen nur Ansehen + Checkbox „Standard“: zwei Muster | Wählen = bearbeiten; „Diesen Drucker verwenden“ als eigene Aktion | A17 |
| DR-094 | Badge in Gebrauch | Text (Badge) | print/PrintProfilesEditor.tsx:426 | 2 | bedingt | – | „in Gebrauch“ / “in use” (`print.inUse`) | – | – | A17 |
| DR-095 | Kopieren | Knopf | print/PrintProfilesEditor.tsx:165 | 2 | sichtbar | – | „Kopieren“ / “Copy” (`print.copy`) | – | – | |
| DR-096 | Namenszusatz Kopie | Text | print/PrintProfilesEditor.tsx:428 | 2 | bedingt | – | „(Kopie)“ / “(copy)” (`print.copySuffix`) | – | – | |
| DR-097 | Löschen | Knopf | print/PrintProfilesEditor.tsx:169 | 2 | sichtbar; deaktiviert bei nur einem Profil | – | „Löschen“ / “Delete” (`print.delete`) | Löscht ohne Rückfrage und ohne Rückgängig, gespeichert nach 400 ms; deaktiviert ohne Grund | Rückgängig-Toast oder Bestätigung; Grund am deaktivierten Knopf | A3, A5 |
| DR-098 | Liste voll Drucker | Text | print/PrintProfilesEditor.tsx:175 | 2 | bedingt | – | „Mehr als {count} Drucker gehen nicht. Lösche einen, um einen neuen anzulegen.“ / “At most {count} printers. Delete one to add another.” (`print.printersFull`) | – | – | |
| DR-099 | Name | Feld | print/PrintProfilesEditor.tsx:98 | 2 | sichtbar | – | „Name“ / “Name” (`print.name`) | – | – | A6 |
| DR-100 | Name fehlt | Fehlerzustand | print/PrintProfilesEditor.tsx:101 | 2 | bedingt | – | „Bitte einen Namen eingeben.“ / “Give it a name.” (`print.nameRequired`) | de höflich-formell („Bitte … eingeben“), en knapp – Ton ungleich | – | A17 |
| DR-101 | Bauraum | Überschrift | print/PrintProfilesEditor.tsx:192 | 2 | sichtbar | – | „Bauraum“ / “Build volume” (`print.bed`) | – | – | |
| DR-102 | Bauraum X / Y / Z | Feld | print/PrintProfilesEditor.tsx:195 | 2 | sichtbar | – | „X“, „Y“, „Z“ + „mm“ (fest im Code) | – | – | A6 |
| DR-103 | Düse | Feld | print/PrintProfilesEditor.tsx:214 | 2 | sichtbar | – | „Düse“ / “Nozzle” (`print.nozzle`) | – | – | A6 |
| DR-104 | Schichthöhe | Feld | print/PrintProfilesEditor.tsx:215 | 2 | sichtbar | – | „Schichthöhe“ / “Layer height” (`print.layer`) | – | – | A6 |
| DR-105 | Schicht dicker als Düse | Fehlerzustand | print/PrintProfilesEditor.tsx:223 | 2 | bedingt | – | „Dicker als die Düse: das drucken Slicer nicht. Höchstens die Düse angeben.“ / “Thicker than the nozzle: slicers do not print that. Make it at most the nozzle.” (`print.layerOverNozzle`) | – | – | |
| DR-106 | Hinweis Drucker | Text | print/PrintProfilesEditor.tsx:227 | 2 | sichtbar | – | „Der markierte Drucker ist in Gebrauch. Wände unter zwei Linienbreiten druckt er schlecht; das bekommt der Assistent mit.“ / “The highlighted printer is in use. Walls under two line widths print poorly; the assistant is told.” (`print.printerHint`) | Zwei unverbundene Aussagen in einem Text | Aufteilen | A17 |
| DR-107 | Materialliste | Auswahl (Liste) | print/PrintProfilesEditor.tsx:138 | 3 | Reiter Material | – | „Materialien“ / “Materials” (`print.materials`) | – | – | |
| DR-108 | Badge dieses Teil | Text (Badge) | print/PrintProfilesEditor.tsx:462 | 3 | bedingt | – | „dieses Teil“ / “this part” (`print.thisPart`) | Kleinschreibung als Badge | – | A17 |
| DR-109 | Badge Standard | Text (Badge) | print/PrintProfilesEditor.tsx:462 | 3 | bedingt | – | „Standard“ / “default” (`print.default`) | en kleingeschrieben “default” | – | A17 |
| DR-110 | Liste voll Material | Text | print/PrintProfilesEditor.tsx:175 | 3 | bedingt | – | „Mehr als {count} Materialien gehen nicht. Lösche eines, um ein neues anzulegen.“ / “At most {count} materials. Delete one to add another.” (`print.materialsFull`) | – | – | |
| DR-111 | Überhang ohne Stütze bis | Feld | print/PrintProfilesEditor.tsx:248 | 3 | sichtbar | – | „Überhang ohne Stütze bis“ / “Overhang without support up to” (`print.overhang`) | – | – | A6 |
| DR-112 | Löcher kleiner um (Ø) | Feld | print/PrintProfilesEditor.tsx:249 | 3 | sichtbar | – | „Löcher kleiner um (Ø)“ / “Holes smaller by (Ø)” (`print.holeShrink`) | Schwer verständlich | „Lochzugabe (Ø)“ wie im Toleranz-Assistenten | A17 |
| DR-113 | Spiel je Seite | Überschrift | print/PrintProfilesEditor.tsx:252 | 3 | sichtbar | – | „Spiel je Seite“ / “Clearance per side” (`print.clearance`) | – | – | |
| DR-114 | Klemmen | Feld | print/PrintProfilesEditor.tsx:257 | 3 | sichtbar | – | „Klemmen“ / “Clamp” (`print.fit.clamp`) | Vier Felder ohne Erklärung, was die Passungen bedeuten (steht nur im Toleranz-Assistenten) | Tooltip aus `print.tolerance.fitRule.*` | A17 |
| DR-115 | Stecken | Feld | print/PrintProfilesEditor.tsx:257 | 3 | sichtbar | – | „Stecken“ / “Push” (`print.fit.push`) | wie oben | wie oben | A17 |
| DR-116 | Gleiten | Feld | print/PrintProfilesEditor.tsx:257 | 3 | sichtbar | – | „Gleiten“ / “Slide” (`print.fit.slide`) | wie oben | wie oben | A17 |
| DR-117 | Drehen | Feld | print/PrintProfilesEditor.tsx:257 | 3 | sichtbar | – | „Drehen“ / “Turn” (`print.fit.turn`) | wie oben | wie oben | A17 |
| DR-118 | Alter Passungskamm | Text | print/PrintProfilesEditor.tsx:270 | 3 | bedingt | – | „Diese Spiele wurden am älteren Passungskamm abgelesen, der ohne Lochaufmaß gebohrt war: PartBuddys Bausteine und Mechaniken geben das Aufmaß jetzt dazu, sie fallen so zu locker aus. Lies die Passungen mit dem Toleranz-Assistenten neu ab.“ / “These clearances were read off the older fit comb, drilled without the hole allowance: PartBuddy's blocks and mechanisms now add the allowance on top, so they come out too loose. Read the fits again with the tolerance assistant.” (`print.fitsOlderComb`) | Sehr lang; keine Aktion | Knopf „Toleranzen neu einmessen“ | A17 |
| DR-119 | Spiele nicht aufsteigend | Fehlerzustand | print/PrintProfilesEditor.tsx:275 | 3 | bedingt | – | „Die Spiele müssen von Klemmen bis Drehen wachsen.“ / “The clearances have to grow from clamp to turn.” (`print.fitOrder`) | – | – | |
| DR-120 | Standard für neue Teile | Schalter (Checkbox) | print/PrintProfilesEditor.tsx:279 | 3 | sichtbar | – | „Standard für neue Teile“ / “Default for new parts” (`print.defaultMaterial`) | Gesetzt = deaktiviert, nicht abwählbar (gewollt), aber ohne Erklärung | – | A6, A17 |
| DR-121 | Hinweis Material | Text | print/PrintProfilesEditor.tsx:285 | 3 | sichtbar | – | „Startwerte, nicht für deinen Drucker gemessen. Miss sie mit „Toleranzen einmessen …“ an drei kleinen Prüfkörpern nach; der Assistent baut mit diesen Spielen.“ / “Starting values, not measured on your printer. Measure them with »Measure tolerances …« on three small test pieces; the assistant designs with these clearances.” (`print.materialHint`) | en zitiert mit »…« (deutsche Guillemets), de mit „…“ | en “Measure tolerances …” in englischen Anführungszeichen | A17 |
| DR-122 | Toleranzen einmessen … | Knopf | print/PrintProfilesEditor.tsx:502 | 3 | Reiter Material | – | „Toleranzen einmessen …“ / “Measure tolerances …” (`print.tolerance.start`) | – | – | |
| DR-123 | Nicht gespeichert: Fehler | Fehlerzustand | print/PrintProfilesEditor.tsx:514 | 2 | bedingt | – | „Die Profile konnten nicht gespeichert werden.“ / “The profiles could not be saved.” (`print.saveFailed`) | Kein „Erneut“ | – | |
| DR-124 | Nicht gespeichert: Name fehlt | Fehlerzustand | print/PrintProfilesEditor.tsx:514 | 2 | bedingt | – | „Jedes Profil braucht einen Namen. Bis dahin bleibt der zuletzt gespeicherte Stand.“ / “Every profile needs a name. Until then the last saved profiles stay.” (`print.nameMissing`) | – | – | |
| DR-125 | Nicht gespeichert: Schicht | Fehlerzustand | print/PrintProfilesEditor.tsx:514 | 2 | bedingt | – | „Die Schichthöhe von {name} ist dicker als ihre Düse. Bis das behoben ist, bleibt der zuletzt gespeicherte Stand.“ / “The layer height of {name} is thicker than its nozzle. Until it is fixed the last saved profiles stay.” (`print.layerUnsaved`) | – | – | |
| DR-126 | Nicht gespeichert: Spiele | Fehlerzustand | print/PrintProfilesEditor.tsx:514 | 2 | bedingt | – | „Bei {name} wachsen die Spiele nicht von Klemmen bis Drehen. Bis dahin bleibt der zuletzt gespeicherte Stand.“ / “The clearances of {name} do not grow from clamp to turn. Until they do the last saved profiles stay.” (`print.fitOrderUnsaved`) | – | – | |
| DR-127 | Gespeichert-Rückmeldung | – | – | – | fehlt | – | – | Automatisches Speichern ohne jede Bestätigung | Leise „Gespeichert“-Zeile | A17 |

## Toleranz-Assistent (`print/ToleranceAssistant.tsx`)

| ID | Element | Art | Ort | Tiefe | Sichtbar | Gebraucht wenn | Text de / en | Problem | Vorschlag | PR |
|---|---|---|---|---|---|---|---|---|---|---|
| DR-128 | Zurück zu Material | Knopf | print/ToleranceAssistant.tsx:138 | 4 | sichtbar | – | „Zurück zu Material“ / “Back to materials” (`print.tolerance.backToMaterials`) | en “materials” (Plural) vs de „Material“ | – | A17 |
| DR-129 | Esc führt zurück | Kürzel | print/ToleranceAssistant.tsx:131 | Kürzel | – | – | – | Eingaben gehen beim Verlassen verloren, ohne Rückfrage | Rückfrage ab Schritt 3 | A17 |
| DR-130 | Titel | Überschrift | print/ToleranceAssistant.tsx:143 | 4 | sichtbar | – | „Toleranzen einmessen“ / “Measure tolerances” (`print.tolerance.title`) | – | – | |
| DR-131 | Schrittanzeige | Text | print/ToleranceAssistant.tsx:146 | 4 | sichtbar | – | „Schritt {step} von {count}: {name}“ / “Step {step} of {count}: {name}” (`print.tolerance.progress`) | – | – | |
| DR-132 | Schrittname Material | Text | print/ToleranceAssistant.tsx:146 | 4 | bedingt | – | „Material“ / “Material” (`print.tolerance.step.material`) | – | – | |
| DR-133 | Schrittname Prüfkörper | Text | print/ToleranceAssistant.tsx:146 | 5 | bedingt | – | „Prüfkörper drucken“ / “Print test pieces” (`print.tolerance.step.pieces`) | – | – | |
| DR-134 | Schrittname Ergebnisse | Text | print/ToleranceAssistant.tsx:146 | 6 | bedingt | – | „Ergebnisse“ / “Results” (`print.tolerance.step.results`) | – | – | |
| DR-135 | Schrittname Vorschau | Text | print/ToleranceAssistant.tsx:146 | 7 | bedingt | – | „Vorschau“ / “Preview” (`print.tolerance.step.preview`) | – | – | |
| DR-136 | Einleitung | Text | print/ToleranceAssistant.tsx:150 | 4 | Schritt 1 | – | „Drei kleine Prüfkörper zeigen, welche Spiele, welche Lochzugabe und welchen Überhang dein Drucker mit diesem Material schafft. Gemessen werden nur diese Konstruktionswerte; Temperatur, Fluss und Ähnliches bleiben Sache des Slicers.“ / “Three small test pieces show which clearances, hole allowance and overhang your printer manages with this material. Only these design values are measured; temperature, flow and the like stay with the slicer.” (`print.tolerance.intro`) | – | – | |
| DR-137 | Material | Auswahl | print/ToleranceAssistant.tsx:151 | 4 | Schritt 1 | – | „Material“ / “Material” (`print.tolerance.material`) | – | – | A6 |
| DR-138 | Passend zu Drucker | Text | print/ToleranceAssistant.tsx:152 | 4 | Schritt 1 | – | „Passend zu {name}: Düse {nozzle} mm, Schicht {layer} mm.“ / “Made for {name}: nozzle {nozzle} mm, layer {layer} mm.” (`print.tolerance.printer`) | – | – | |
| DR-139 | Bild der Prüfkörper | Icon (Bild) | print/ToleranceAssistant.tsx:156 | 5 | bedingt: Bild geladen | – | „Die Prüfkörper: Passungskamm mit Stift, Lochplatte und Überhang-Treppe“ / “The test pieces: fit comb with pin, hole plate and overhang staircase” (`print.tolerance.pictureAlt`) | Kein Platzhalter beim Laden, Fehler nur in der Konsole (ToleranceAssistant.tsx:70) | Platzhalter fester Höhe | A5 |
| DR-140 | Beschreibung Prüfkörper | Text | print/ToleranceAssistant.tsx:157 | 5 | Schritt 2 | – | „Passungskamm mit Stift, Lochplatte mit 3, 5, 8 und 10 mm und Überhang-Treppe von 20° bis 70°; jede Stufe trägt ihren Wert.“ / “A fit comb with a pin, a hole plate with 3, 5, 8 and 10 mm and an overhang staircase from 20° to 70°; every step carries its value.” (`print.tolerance.pieces`) | – | – | |
| DR-141 | Anleitung drucken | Text | print/ToleranceAssistant.tsx:160 | 5 | Schritt 2 | – | „Mit {material} und deinem üblichen Profil drucken, ohne Stützen und ohne Skalierung.“ / “Print with {material} and your usual profile, without supports and without scaling.” (`print.tolerance.guide.print`) | – | – | |
| DR-142 | Anleitung Kompensation aus | Text | print/ToleranceAssistant.tsx:160 | 5 | Schritt 2 | – | „Lochkompensation und XY-Ausgleich im Slicer ausschalten, sonst misst du den Ausgleich mit.“ / “Turn off hole and XY compensation in the slicer, or you measure the compensation too.” (`print.tolerance.guide.noCompensation`) | – | – | |
| DR-143 | Anleitung abkühlen | Text | print/ToleranceAssistant.tsx:160 | 5 | Schritt 2 | – | „Erst abkühlen lassen, dann messen.“ / “Let them cool before you measure.” (`print.tolerance.guide.cool`) | – | – | |
| DR-144 | Schicht dicker als Düse | Fehlerzustand | print/ToleranceAssistant.tsx:165 | 5 | bedingt | – | „Die Schichthöhe dieses Druckers, {layer} mm, ist dicker als seine Düse, {nozzle} mm: das drucken Slicer nicht, deshalb gibt es dafür keine Prüfkörper. Zuerst im Druckerprofil die Schichthöhe auf höchstens die Düse setzen.“ / “The layer height of this printer, {layer} mm, is thicker than its nozzle, {nozzle} mm: slicers do not print that, so there are no test pieces for it. Set the layer height to at most the nozzle in the printer profile first.” (`print.tolerance.layerOverNozzle`) | – | – | |
| DR-145 | Prüfkörper zu groß | Text | print/ToleranceAssistant.tsx:170 | 5 | bedingt | – | „Ein Prüfkörper ist {length} × {width} mm groß und passt auch gedreht nicht auf das Druckbett dieses Druckers ({x} × {y} mm). Druck es auf einem größeren Drucker mit derselben Düse, oder prüf das Druckbett im Druckerprofil.“ / “A test piece is {length} × {width} mm and does not fit this printer's bed of {x} × {y} mm, not even turned. Print it on a larger printer with the same nozzle, or check the bed in the printer profile.” (`print.tolerance.piecesTooLarge`) | – | – | |
| DR-146 | Als 3MF speichern … | Knopf | print/ToleranceAssistant.tsx:174 | 5 | Schritt 2 | – | „Als 3MF speichern …“ / “Save as 3MF …” (`print.tolerance.save3mf`) | Während des Bauens weiter klickbar (kein `isPending`) | `isPending` | A3 |
| DR-147 | In Slicer öffnen | Knopf | print/ToleranceAssistant.tsx:178 | 5 | bedingt: Slicer gefunden | – | „In {name} öffnen“ / “Open in {name}” (`print.tolerance.openIn`) | wie oben | wie oben | |
| DR-148 | Baut die Prüfkörper | Ladezustand | print/ToleranceAssistant.tsx:89 | 5 | bedingt | – | „SolidCraft baut die Prüfkörper …“ / “SolidCraft is building the test pieces …” (`print.tolerance.working`) | Ohne Spinner | `Busy` | A17 |
| DR-149 | Gespeichert | Text | print/ToleranceAssistant.tsx:93 | 5 | bedingt | – | „Gespeichert als {file}.“ / “Saved as {file}.” (`print.tolerance.saved`) | Kein „Im Ordner zeigen“ | – | |
| DR-150 | Geöffnet | Text | print/ToleranceAssistant.tsx:93 | 5 | bedingt | – | „In {name} geöffnet.“ / “Opened in {name}.” (`print.tolerance.opened`) | – | – | |
| DR-151 | Export fehlgeschlagen | Fehlerzustand | print/ToleranceAssistant.tsx:96 | 5 | bedingt | – | „Die Prüfkörper konnten nicht erzeugt werden. Läuft SolidCraft?“ / “The test pieces could not be made. Is SolidCraft running?” (`print.tolerance.exportFailed`) | Fehlerton im Muted-Stil (`text-text-muted`, ToleranceAssistant.tsx:184) | `text-danger`, `role="alert"` | A17 |
| DR-152 | Passungskamm | Überschrift | print/ToleranceAssistant.tsx:192 | 6 | Schritt 3 | – | „Passungskamm“ / “Fit comb” (`print.tolerance.combTitle`) | – | – | |
| DR-153 | Anleitung Kamm | Text | print/ToleranceAssistant.tsx:193 | 6 | Schritt 3 | – | „Steck den Stift in die Löcher und wähle je Passung die kleinste Stufe, die passt. Der Stift ist 6 mm dick: Deutlich größere Bohrungen brauchen oft etwas mehr Spiel.“ / “Put the pin into the holes and pick for each fit the smallest step that fits. The pin is 6 mm thick: much larger holes often need a little more room.” (`print.tolerance.comb`) | – | – | |
| DR-154 | Klemmt fest | Auswahl | print/ToleranceAssistant.tsx:196 | 6 | Schritt 3 | – | „Klemmt fest (nur mit Druck)“ / “Clamps tight (only with force)” (`print.tolerance.fitRule.clamp`) | – | – | A6 |
| DR-155 | Von Hand stecken | Auswahl | print/ToleranceAssistant.tsx:196 | 6 | Schritt 3 | – | „Lässt sich von Hand stecken“ / “Pushes in by hand” (`print.tolerance.fitRule.push`) | – | – | A6 |
| DR-156 | Gleitet | Auswahl | print/ToleranceAssistant.tsx:196 | 6 | Schritt 3 | – | „Gleitet ohne Kraft“ / “Slides without force” (`print.tolerance.fitRule.slide`) | – | – | A6 |
| DR-157 | Dreht frei | Auswahl | print/ToleranceAssistant.tsx:196 | 6 | Schritt 3 | – | „Dreht frei“ / “Turns freely” (`print.tolerance.fitRule.turn`) | – | – | A6 |
| DR-158 | Option nicht ermittelt | Menüeintrag | print/ToleranceAssistant.tsx:100 | 7 | im Menü | – | „nicht ermittelt“ / “not read” (`print.tolerance.notRead`) | – | – | |
| DR-159 | Option Stufe „x mm“ | Menüeintrag | print/ToleranceAssistant.tsx:100 | 7 | im Menü | – | „0,1 mm“ usw. | – | – | |
| DR-160 | Lochplatte | Überschrift | print/ToleranceAssistant.tsx:208 | 6 | Schritt 3 | – | „Lochplatte“ / “Hole plate” (`print.tolerance.holesTitle`) | – | – | |
| DR-161 | Anleitung Löcher | Text | print/ToleranceAssistant.tsx:209 | 6 | Schritt 3 | – | „Miss jede Bohrung mit dem Messschieber. Leer lassen, was du nicht misst.“ / “Measure each hole with a caliper. Leave empty what you do not measure.” (`print.tolerance.holes`) | – | – | |
| DR-162 | Anleitung kleine Löcher | Text | print/ToleranceAssistant.tsx:210 | 6 | Schritt 3 | – | „Passt der Messschieber nicht hinein (etwa bei {size} mm), den dicksten Bohrer suchen, dessen Schaft hineingeht, und den Schaft messen. Immer oberhalb der Fase am unteren Rand messen.“ / “Where the caliper does not fit in (such as at {size} mm), find the thickest drill bit whose shank goes in and measure the shank. Always measure above the chamfer at the bottom edge.” (`print.tolerance.holesSmall`) | – | – | |
| DR-163 | Loch Ø 3/5/8/10 | Feld | print/ToleranceAssistant.tsx:213 | 6 | Schritt 3 | – | „Ø {size} mm“ / “Ø {size} mm” (`print.tolerance.hole`) | – | – | A6 |
| DR-164 | Überhang-Treppe | Überschrift | print/ToleranceAssistant.tsx:233 | 6 | Schritt 3 | – | „Überhang-Treppe“ / “Overhang staircase” (`print.tolerance.overhangTitle`) | – | – | |
| DR-165 | Hinweis Treppe | Text | print/ToleranceAssistant.tsx:235 | 6 | Schritt 3 | – | „Die Treppe zeigt in eine Richtung. Kühlt dein Drucker nur von einer Seite, druck sie ein zweites Mal um 90° gedreht und nimm die schlechtere Stufe.“ / “The staircase faces one way. If your printer cools from one side only, print it a second time turned by 90° and take the worse step.” (`print.tolerance.overhangHint`) | – | – | |
| DR-166 | Steilste Stufe | Auswahl | print/ToleranceAssistant.tsx:236 | 6 | Schritt 3 | – | „Steilste Stufe mit sauberer Unterseite“ / “Steepest step with a clean underside” (`print.tolerance.overhang`) | – | – | A6 |
| DR-167 | Vorschau-Einleitung | Text | print/ToleranceAssistant.tsx:248 | 7 | Schritt 4 | – | „So ändert sich {material}:“ / “This is how {material} changes:” (`print.tolerance.preview`) | – | – | |
| DR-168 | Spalte Wert | Überschrift | print/ToleranceAssistant.tsx:252 | 7 | Schritt 4 | – | „Wert“ / “Value” (`print.tolerance.value`) | – | – | |
| DR-169 | Spalte Bisher | Überschrift | print/ToleranceAssistant.tsx:253 | 7 | Schritt 4 | – | „Bisher“ / “Before” (`print.tolerance.before`) | – | – | |
| DR-170 | Spalte Neu | Überschrift | print/ToleranceAssistant.tsx:254 | 7 | Schritt 4 | – | „Neu“ / “New” (`print.tolerance.after`) | Änderung nur durch Fettdruck markiert | Pfeil/Badge „geändert“ | A17 |
| DR-171 | Zeilen Überhang/Loch/Spiel | Text | print/ToleranceAssistant.tsx:107 | 7 | Schritt 4 | – | „Überhang ohne Stütze bis“ / “Overhang without support up to” (`print.overhang`) · „Löcher kleiner um (Ø)“ / “Holes smaller by (Ø)” (`print.holeShrink`) · „Spiel je Seite“ / “Clearance per side” (`print.clearance`) + „: “ + Passung | – | – | |
| DR-172 | Löcher größer als gezeichnet | Text | print/ToleranceAssistant.tsx:269 | 7 | bedingt | – | „Die Löcher sind im Mittel {by, number} mm größer als gezeichnet; die Lochzugabe bleibt deshalb 0. Miss sie noch einmal nach; sind sie wirklich größer, weitet sie wahrscheinlich der Lochausgleich des Slicers.“ / “The holes came out {by, number} mm larger than drawn on average, so the hole allowance stays 0. Measure them again; if they really are larger, the slicer's hole compensation is likely widening them.” (`print.tolerance.problem.oversize`) | – | – | |
| DR-173 | Problem Passung | Fehlerzustand | print/ToleranceAssistant.tsx:118 | 7 | bedingt | – | „{fit}: keine Stufe des Kamms.“ / “{fit}: not a step of the comb.” (`print.tolerance.problem.fit`) | – | – | |
| DR-174 | Problem Loch | Fehlerzustand | print/ToleranceAssistant.tsx:120 | 7 | bedingt | – | „Ø {size} mm: der Messwert liegt mehr als 1 mm daneben.“ / “Ø {size} mm: the reading is more than 1 mm off.” (`print.tolerance.problem.hole`) | – | – | |
| DR-175 | Problem Überhang | Fehlerzustand | print/ToleranceAssistant.tsx:121 | 7 | bedingt | – | „Überhang: keine Stufe der Treppe.“ / “Overhang: not a step of the staircase.” (`print.tolerance.problem.overhang`) | – | – | |
| DR-176 | Problem Reihenfolge | Fehlerzustand | print/ToleranceAssistant.tsx:121 | 7 | bedingt | – | „Die Spiele müssen von Klemmen bis Drehen wachsen. Prüfe die gewählten Stufen.“ / “The clearances must grow from clamp to turn. Check the steps you picked.” (`print.tolerance.problem.order`) | – | – | |
| DR-177 | Hinweis Übernehmen | Text | print/ToleranceAssistant.tsx:279 | 7 | bedingt: keine Probleme | – | „Übernehmen schreibt die Werte ins Material; gespeichert wird mit „Speichern“.“ / “Apply writes the values into the material; Save keeps them.” (`print.tolerance.applyHint`) | Veraltet: es gibt keinen „Speichern“-Knopf mehr, Profile speichern sofort (PrintProfilesEditor.tsx:290, Audit A-23) | „Übernehmen schreibt die Werte ins Material und speichert sie.“ | A17 |
| DR-178 | Zurück | Knopf | print/ToleranceAssistant.tsx:286 | 5 | ab Schritt 2 | – | „Zurück“ / “Back” (`firstStart.back`) | Leiht Schlüssel aus `firstStart`: Textänderung dort wirkt hier mit | Eigene/gemeinsame Schlüssel (`common.back`) | A17 |
| DR-179 | Weiter | Knopf | print/ToleranceAssistant.tsx:290 | 4 | bis Schritt 3 | – | „Weiter“ / “Next” (`firstStart.next`) | wie oben | wie oben | A17 |
| DR-180 | Übernehmen | Knopf | print/ToleranceAssistant.tsx:303 | 7 | Schritt 4 | – | „Übernehmen“ / “Apply” (`print.tolerance.apply`) | Deaktiviert bei Problemen, Grund steht darüber (ok) | – | |

# Notizen (`notes/`)

## Notiz-Pins und Notizkarte (`notes/NotePins.tsx`, `notes/NoteParts.tsx`)

| ID | Element | Art | Ort | Tiefe | Sichtbar | Gebraucht wenn | Text de / en | Problem | Vorschlag | PR |
|---|---|---|---|---|---|---|---|---|---|---|
| NO-001 | Notiz-Pin | Knopf | notes/NotePins.tsx:145 | 0 | bedingt: Notizen vorhanden, Körper sichtbar, Ansicht nicht bewegt | Notiz öffnen | sichtbar Nummer; Name „Notiz {number}: {text}“ / “Note {number}: {text}” (`notes.pin`) | Fremde/verschobene Notizen nur über Farbe/Ring unterschieden; kein Tooltip mit Text beim Hover | Tooltip mit Notizanfang | A3, A18 |
| NO-002 | Notizkarte | Dialog | notes/NotePins.tsx:41 | 1 | bedingt: Pin angeklickt | – | „Notiz {number}“ / “Note {number}” (`notes.card`) | `role="dialog"` ohne Fokusübernahme beim Öffnen | Fokus in die Karte | A18 |
| NO-003 | Esc schließt Karte | Kürzel | notes/NotePins.tsx:29 | Kürzel | im Tooltip „Esc“ | – | – | Fenster-weit: Esc schließt Karte und hebt zugleich die Auswahl auf (Viewer.tsx:565) | – | A2 |
| NO-004 | Notiz schließen | Icon-Knopf | notes/NotePins.tsx:57 | 1 | bedingt | – | „Notiz schließen“ / “Close note” (`notes.close`) (+ Kürzel „Esc“) | – | – | |
| NO-005 | Status angeheftet | Text | notes/NoteParts.tsx:108 | 1 | bedingt | – | „angeheftet“ / “attached” (`notes.status.attached`) | Kleingeschrieben als Kopfzeile der Karte (Audit B-14) | Großschreibung | A18 |
| NO-006 | Status verschoben | Text | notes/NoteParts.tsx:108 | 1 | bedingt | – | „verschoben“ / “moved” (`notes.status.moved`) | – | – | |
| NO-007 | Status unklar | Text | notes/NoteParts.tsx:108 | 1 | bedingt | – | „unklar, wo sie hingehört“ / “unclear where it belongs” (`notes.status.ambiguous`) | – | – | |
| NO-008 | Status Platz verloren | Text | notes/NoteParts.tsx:108 | 0 | bedingt (nur Liste) | – | „Platz verloren“ / “lost its place” (`notes.status.orphaned`) | – | – | |
| NO-009 | Badge fremd | Text (Badge) | notes/NoteParts.tsx:111 | 1 | bedingt: fremde Notiz | – | „fremd“ / “foreign” (`notes.foreign`) | „fremd“ wertend/unklar | „aus der Datei“ / “from file” | A18 |
| NO-010 | Tooltip fremd | Tooltip | notes/NoteParts.tsx:111 | 1 | bei Hover (nativ `title`) | – | „Diese Notiz stammt aus der Datei, nicht von dir. Der Assistent sieht sie erst, wenn du sie übernimmst.“ / “This note comes from the file, not from you. The assistant sees it only after you accept it.” (`notes.foreignHint`) | Natives `title`, nicht per Tastatur | `Tip` | A3 |
| NO-011 | Notiztext | Text | notes/NotePins.tsx:83 | 1 | bedingt | – | Notiztext | – | – | |
| NO-012 | Ändern | Knopf | notes/NotePins.tsx:90 | 1 | bedingt: eigene Notiz | – | „Ändern“ / “Change” (`notes.edit`) | – | – | A18 |
| NO-013 | Übernehmen (fremde Notiz) | Knopf | notes/NotePins.tsx:99 | 1 | bedingt: fremde Notiz | – | „Übernehmen“ / “Accept” (`notes.accept`) | – | – | |
| NO-014 | Löschen | Knopf | notes/NotePins.tsx:103 | 1 | bedingt | – | „Löschen“ / “Delete” (`notes.delete`) | Löscht sofort ohne Rückfrage und ohne Rückgängig; `quiet` + rote Schrift statt Variante `danger` | Rückgängig-Toast; `danger`-Variante | A5, A18 |
| NO-015 | Notiz ändern (Feld) | Feld | notes/NoteParts.tsx:59 | 2 | bedingt: Ändern | – | „Notiz ändern“ / “Change note” (`notes.editLabel`) | – | – | A6 |
| NO-016 | Strg+Enter speichert | Kürzel | notes/NoteParts.tsx:66 | Kürzel | angezeigt | – | „Strg+Enter speichert“ / “Ctrl+Enter saves” (`notes.saveHint`) | – | – | A2 |
| NO-017 | Esc bricht ab | Kürzel | notes/NoteParts.tsx:69 | Kürzel | nur Kürzel | – | – | – | – | A2 |
| NO-018 | Abbrechen | Knopf | notes/NoteParts.tsx:81 | 2 | bedingt | – | „Abbrechen“ / “Cancel” (`notes.cancel`) | – | – | |
| NO-019 | Speichern | Knopf | notes/NoteParts.tsx:82 | 2 | bedingt | – | „Speichern“ / “Save” (`notes.save`) | Kein `isPending` | – | A3, A18 |
| NO-020 | Fehler beim Speichern | Toast | notes/NoteParts.tsx:24 | 1 | bedingt | – | „Die Notiz ließ sich nicht speichern: {detail}“ / “The note could not be saved: {detail}” (`notes.failed`) | – | – | A5, A18 |

## Notizen im Strukturpanel (`notes/NotesSection.tsx`)

| ID | Element | Art | Ort | Tiefe | Sichtbar | Gebraucht wenn | Text de / en | Problem | Vorschlag | PR |
|---|---|---|---|---|---|---|---|---|---|---|
| NO-021 | Abschnitt Notizen | Überschrift | notes/NotesSection.tsx:42 | 0 | sichtbar (Strukturpanel) | – | „Notizen“ / “Notes” (`notes.titleShort`) | – | – | |
| NO-022 | Abschnittsname mit Zahl | Text (ARIA) | notes/NotesSection.tsx:42 | 0 | nur Screenreader | – | „Notizen ({count})“ / “Notes ({count})” (`notes.title`) | – | – | |
| NO-023 | Keine Notiz | Leerzustand | notes/NotesSection.tsx:64 | 0 | bedingt | – | „Fläche wählen, dann „Als Notiz merken““ / “Select a face, then “Keep as a note”” (`notes.noneShort`) | Nennt nur „Fläche“, möglich sind auch Kante/Ecke; keine Aktion (Design-System verlangt eine) | `notes.none` (ungenutzt) kürzen und nutzen; Aktion „Notiz an Auswahl“ | A18 |
| NO-024 | Entfernte Notizen | Text | notes/NotesSection.tsx:45 | 0 | bedingt | – | „{count, plural, one {# Notiz} other {# Notizen}} durch Rückgängig oder Zurückgehen entfernt“ / “{count, plural, one {# note} other {# notes}} removed by undo or going back” (`notes.removed`) | – | – | |
| NO-025 | Wiederherstellen | Knopf | notes/NotesSection.tsx:52 | 0 | bedingt | – | „Wiederherstellen“ / “Restore” (`notes.restore`) | – | – | |
| NO-026 | Verwerfen | Knopf | notes/NotesSection.tsx:56 | 0 | bedingt | – | sichtbar „Verwerfen“ / “Discard” (`notes.dismissShort`); Name „Entfernte Notiz verwerfen: {text}“ / “Discard removed note: {text}” (`notes.dismiss`) | Bei laufendem Assistenten aktiv, „Wiederherstellen“ daneben deaktiviert: uneinheitlich; endgültig ohne Rückfrage | – | A5 |
| NO-027 | Notizzeile | Knopf (Baumeintrag) | notes/NotesSection.tsx:73 | 0 | bedingt | Notiz finden | Nummer + Text | Öffnet die Karte, dreht die Kamera aber nicht hin: Pin kann außerhalb des Bildes liegen | Kamera auf den Pin | A18 |
| NO-028 | Tooltip Notizzeile | Tooltip | notes/NotesSection.tsx:80 | 0 | bei Hover (nativ `title`) | – | Text + „{Art} · {Körper}“ aus „Ebene“ / “Plane” (`viewer.surface.plane`) / „Kante“ / “Edge” (`viewer.kind.edge`) … | – | – | A18 |
| NO-029 | Ortsangabe | Text (ARIA) | notes/NotesSection.tsx:85 | 0 | nur Screenreader | – | wie Tooltip | – | – | |
| NO-030 | Übernehmen | Knopf | notes/NotesSection.tsx:91 | 0 | bedingt: fremde Notiz | – | „Übernehmen“ / “Accept” (`notes.accept`) | – | – | |
| NO-031 | An Auswahl anheften | Knopf | notes/NotesSection.tsx:96 | 0 | bedingt: Platz verloren/unklar | – | „An Auswahl anheften“ / “Pin to selection” (`notes.reattach`) | Deaktiviert ohne Grund, solange nichts gewählt ist | Grund im Tooltip | A3, A18 |
| NO-032 | Notiz ohne Platz bearbeiten/löschen | – | notes/NotesSection.tsx:67 | – | fehlt | – | – | Notizen mit „Platz verloren“ haben keinen Pin (NotePins.tsx:138) und öffnen keine Karte (NotesSection.tsx:67): weder änderbar noch löschbar | Ändern/Löschen direkt in der Liste | A18 |
| NO-033 | Unlesbare Notizen | Text | notes/NotesSection.tsx:116 | 0 | bedingt | – | „{count, plural, one {# Notiz} other {# Notizen}} in der Datei nicht lesbar“ / “{count, plural, one {# note} other {# notes}} in the file could not be read” (`notes.unreadable`) | Keine Aktion/Erklärung | – | |
| NO-034 | Ungenutzte Schlüssel | – | i18n/de.json | – | – | – | `notes.add`, `notes.newLabel`, `notes.none` | Im Code nicht verwendet | Entfernen oder nutzen | A18 |
