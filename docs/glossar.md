# Glossar der Oberfläche

Ein Wort je Sache, in jedem Text der App (Usability-Offensive U-23, verbindlich seit UI 2027 A19b). Englisch in
Klammern. Der Unit-Test `test/i18nKeys.test.ts` hält `de.json` und `en.json` gleich: dieselben Schlüssel, dieselben
Platzhalter, kein ungenutzter Text.

| Wort | Bedeutet | Nicht |
|---|---|---|
| **Projekt** (project) | Der Ordner mit Teil, Chat, Versionen und Exporten | – |
| **Teil** (part) | Was gebaut wird, das offene Modell | Design, Modell (außer im Dateityp „SolidCraft-Design“) |
| **Körper** (body) | Ein geschlossener Volumenkörper im Teil | Solid |
| **Netz** (mesh) | Ein Teil aus Dreiecken (STL, 3MF, OBJ), ohne Maße zum Ändern | Mesh |
| **Fläche, Kante, Ecke** (face, edge, vertex) | Was man im Teil anklickt | corner |
| **Rahmenauswahl** (box select) | Ganze Körper per Rahmen wählen, Links-Ziehen in Mausbelegungen, in denen links nicht dreht | Fensterauswahl, Lasso |
| **Normteil** (standard part) | Gekauftes Teil aus der SolidCraft-Bibliothek (Schraube, Mutter, Lager); wird weder exportiert noch gedruckt | Kaufteil |
| **Baustein** (block) | Fertige Form, die man auf eine Fläche setzt (Schraubenloch, Text, Schnapphaken …) | Feature |
| **Lineares Muster, Kreismuster** (linear pattern, circular pattern) | Kopien eines Körpers in einer Reihe bzw. um eine Achse | Reihe, Rund |
| **Druckfläche** (print face) | Die Fläche, auf der ein Körper beim Drucken liegt | – |
| **Zeitleiste** (timeline) | Die Schritte des Teils zum Zurückrollen und Ändern | Verlauf, Rückroll-Balken |
| **Version** (version) | Ein gesicherter Stand des Teils im Fenster „Versionen“; ein Meilenstein bleibt dauerhaft | Snapshot |
| **Skizze** (sketch) | Eine Skizze im Teil (Struktur, Zeitleiste) – oder die Zeichnung an den Assistenten, dann immer „Skizze für den Assistenten“, wo beides verwechselbar ist | – |
| **Assistent** (assistant) | Claude, ChatGPT oder das lokale Modell, mit dem man konstruiert | KI, SolidCraft |
| **Modell** (model) | Nur das Sprachmodell hinter dem Assistenten (Claude Opus, lokales Modell) | – |
| **Abo** (subscription) | Claude- oder ChatGPT-Zugang, mit dem der Assistent arbeitet | Plan, Tarif |
| **Kontingent** (usage limit) | Was das Abo je Zeitfenster hergibt; „Plan“ ist dem Plan des Assistenten vorbehalten | plan |
| **API-Schlüssel** (API key) | Der getrennt abgerechnete Zugang statt des Abos | API-Key |
| **Konstruktionsregeln** (design rules) | Was der Assistent von sich aus beachtet und die Druckprüfung misst | Gestaltungsregeln |
| **3D-Ansicht** (3D view) | Der Bereich, der das Teil räumlich zeigt | Viewport, Viewer |
| **Druckprüfung** (print check) | Der Chip in der Titelleiste und sein Fenster | Ampel, Druck-Check |
| **Befund** (finding) | Eine Stelle, die die Druckprüfung meldet; ob sie den Druck verhindert, sagt der Satz dazu | Hinweis, Warnung, Problem |
| **Druckbereit** (ready to print) | Kein Befund verhindert den Druck; mit Befunden „Druckbereit · 2 Befunde“, Aufforderung „Befunde beheben lassen“ | fertig, OK, druckfertig |
| **Wandstärke** (wall) | Wie dick das Material quer zu einer Fläche ist; die Druckbarkeit zeigt dünne Stellen am Modell als Verlauf | Wanddicke |
| **Slicer** | Das Programm, das aus dem Export den Druck macht | – |

Hinweistexte: ein bis zwei Sätze mit dem Nutzen zuerst, höchstens etwa 25 Wörter. Normen, Herleitungen und
Rechenwege gehören in den Code-Kommentar, nicht in die Oberfläche. Fehlertexte sagen, was passiert ist und was
jetzt zu tun ist.

## Tasten

Tasten heißen im Text so, wie `KeyHint` sie auf den Tastenkappen zeigt (`settings.keys.token`), mit „+“ ohne
Leerzeichen verbunden: „Strg+Umschalt+F“ / “Ctrl+Shift+F”.

| Deutsch | Englisch |
|---|---|
| Strg, Umschalt, Alt | Ctrl, Shift, Alt |
| Enter, Esc, Entf, Rücktaste, Leertaste | Enter, Esc, Del, Backspace, Space |
| Pos1, Ende, ↑ ↓ ← → | Home, End, ↑ ↓ ← → |
| Klick, Doppelklick, Mausrad | Click, Double-click, Mouse wheel |

Gehört die Taste zu einem Befehl im Register (`commands/registry.ts`), kommt sie von dort: im Tooltip als `KeyHint`,
im Satz als Platzhalter über `commandKeysText` (z. B. `notes.saveHint`: „{keys} speichert“). Nie „Shift“ im Deutschen,
„Escape“ oder „Delete“ im Englischen, „⇧“ oder „Eingabe“ als Tastenname.
