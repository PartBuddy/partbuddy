# Selbst gestalten: anlegen, anordnen, spiegeln, Flächen ziehen, Schritte ändern

Stand 04.12.2026. Anlass: CAD-Recherche ([cad-inspiration-2026-12.md](../research/cad-inspiration-2026-12.md)).
Manuel hat alle vier Ideen gewählt. Gebaut wird erst nach seinem Go.

## Grundsatz

Alles läuft über den Weg, den die Direktaktionen heute schon gehen:

1. Der Nutzer wählt etwas aus. `actionsFor` in `renderer/src/viewer/actionKinds.ts` bietet nur Aktionen an, die zur Auswahl passen.
2. Das Maß kommt über `viewer/DimensionHud.tsx` (Pfeiltasten, Zieh-Pfeil). Die Werte rastet `snapSize` auf Linien und Schichten des Druckers.
3. Die Vorschau entsteht in `ActionService.preview` (`main/solidcraft/actions.ts`): Probe-Batch, der am Ende absichtlich scheitert, damit nichts bleibt.
4. Übernommen wird mit `ActionService.apply`. Das ergibt einen Schritt im Verlauf, Rückgängig geht über SolidCraft.
5. Danach laufen Druckprüfung und Ampel wie nach jeder Änderung.

Neu ist dabei fast nur zweierlei: weitere Fälle in `DesignAction` (`shared/contract.ts`) und `commandOf`, und Aktionen
für ganze Körper statt für Flächen und Kanten. Eigene Geometrie-Logik gibt es nicht, nur SolidCraft-Befehle. Die
Signaturen stehen im Abgleich `docs/audits/2026-11-12-vollaudit/02-solidcraft-abgleich.md` (Stand 0.40.1). Vor jedem
PR werden sie mit `describe_command` gegen 0.54.1 geprüft.

Tests je PR (Vorgabe „gezielt testen“): eslint, Typen, Unit-Tests für `actionsFor` und `commandOf`, dazu die
betroffenen E2E-Flows gegen den Fake-SolidCraft. Ein Vertragstest mit echtem SolidCraft läuft erst vor dem Release.

## Reihenfolge

### 1. Spiegeln und Muster (S–M, 1–2 PRs)

- **Bedienung:** Körper oder Fläche wählen, dann „Spiegeln“ an XY, XZ oder YZ bzw. an einer gewählten ebenen Fläche.
  „Muster“ gibt es linear (Richtung, Anzahl, Abstand) und rund (Achse, Anzahl). Anzahl und Abstand werden im Maßfeld eingestellt.
- **Befehle:** `solid.mirror` mit `bodies` und `plane`, `combine` wahlweise; `solid.pattern.rectangular` und `solid.pattern.circular`.
- **Andocken:** `actionsFor` lernt Körper-Auswahlen (heute kommen nur Kanten und Flächen vor). `commandOf` bekommt `mirror` und
  `pattern`. Die Leiste `SelectionActions.tsx` zeigt Tabler-Icons, nichts selbst Gezeichnetes.
- **Prüfen:** Steht ein Funktionsblock im Muster (Mutterntasche, Gewinde), rechnet der Muster-Schritt die Reststege nach
  (Audit S-18: mindestens zwei Linien). Sonst wird er abgelehnt, mit Satz im Composer.

### 2. Grundkörper anlegen (M, 2 PRs)

- **Bedienung:** Knopf „Körper“ in der Werkzeugleiste mit Quader, Zylinder, Kugel und Kegel.
  - Ohne Auswahl landet der Körper mitten auf dem Bett (Z = 0), so groß wie das Raster gerade zeigt.
  - Mit einer gewählten ebenen Fläche steht er dort auf und wird mit dem Körper vereint.
  - Danach sind seine Maße sofort im Maßfeld aktiv.
- **Befehle:** `solid.box`, `solid.cylinder`, `solid.sphere`, `solid.cone`, jeweils `operation: new|join` und `body_name`.
- **Parameter:** Jeder Grundkörper bekommt benannte Parameter (`parameters.add`, z. B. „Quader 1 Länge“), damit
  Tabelle, Regler und Maßfeld sofort greifen. Bereiche schreibt `[min..max]` in den Kommentar, wie bei `parameterRange.ts`.
- **Andocken:** `commandOf` und eine neue `DesignAction` `primitive`. Die Platzierung kommt aus `viewer/picking.ts`
  (Punkt und Normale der Fläche), die Werkzeugleiste ist `viewer/ViewTools.tsx`.

### 3. Körper verschieben, drehen, ausrichten, kombinieren (M, 2 PRs)

- **Bedienung:** Einen Körper wählen, dann erscheint ein Verschiebe- und Drehgriff.
  - Den Griff stellen wir nicht selbst her. Wir nehmen `PivotControls` aus `@react-three/drei` 10.7.9, das schon installiert ist (MIT).
  - Gefangen wird an ganzen Millimetern, mit Alt an Zehnteln, beim Drehen in 15°-Schritten.
  - Die Zahl lässt sich auch eintippen.
  - Beim Loslassen probiert PartBuddy die Bewegung in SolidCraft und übernimmt sie dann.
- **Ausrichten:** „Auf das Bett legen“ und „an Fläche ausrichten“ (zwei Flächen wählen) laufen über `solid.align`
  mit `snap: face_center` und weiteren Fangarten.
- **Kombinieren:** Zwei Körper wählen, dann „Vereinen“, „Abziehen“ oder „Schnittmenge“ über `solid.combine`. Ein Werkzeugkörper wird nur mit Häkchen „behalten“ (`keep_tools`).
- **Grenzen:** Körper in einer Komponente mit Gelenk bewegt der Griff nicht. Dafür ist der Gelenk-Regler da (G1). Die
  Montagefolge (ADR 0026) bleibt unangetastet.

### 4. Fläche direkt verschieben, neigen, versetzen (M, 1 Probe + 2 PRs)

- **Probe zuerst:** `solid.offset_face`, `solid.replace_face` und `solid.press_pull` an den NIST-Importteilen aus dem
  Repair-Vorhaben und an eigenen Teilen mit Rundungen ausprobieren (Onshape-Nutzer melden, dass dort Rundungen
  kollabieren). Ob `solid.transform_face` in 0.54.1 Drehen kann, klärt `describe_command`. Ohne Drehen gibt es nur Versetzen und Verschieben.
- **Bedienung:** Eine Fläche wählen. Ist sie nicht parametergetrieben, zeigt das Maßfeld „Fläche versetzen“ mit dem vorhandenen
  Zieh-Pfeil (`viewer/DimensionArrow.tsx`). Ist sie parametergetrieben, ändert das Maßfeld wie heute den Parameter.
- **Prüfen:** Mindestwand nach dem Versetzen (Audit S-17); die Druckprüfung zeigt Restwände unter zwei Linien.
- Nebenbei erledigt sich der Punkt „Maßfeld an Kanten ausbauen“ aus dem geparkten Vorhaben `bewegung`.

### 5. Schritt nachträglich ändern (M, 2 PRs)

- **Bedienung:** In `shell/Timeline.tsx` einen Schritt doppelklicken. Eine Karte zeigt seine Zahlenfelder (Radius, Tiefe,
  Abstand …) mit Vorschau. „Übernehmen“ baut alles ab dort neu.
- **Befehle:** `timeline.inspect {feature}` liefert die Felder der Definition, `timeline.edit {feature, set}` ändert sie.
  Das klappt auch für feste Zahlen, die der Assistent gesetzt hat. Idee 6 (aufräumen) ist dafür also nicht Voraussetzung.
- **Andocken:** `timelineCommandSchema` in `shared/contract.ts` bekommt `inspect` und `edit` (heute nur `rollTo` und `suppress`).
  Die Felder sind eine kleine Freigabeliste je Feature-Art, nicht beliebiges JSON.
- **Risiko:** Spätere Schritte können still entfallen (Audit-Zeile `timeline.edit`). Die Vorschau zählt deshalb die Körper und Features
  vor und nach der Änderung und warnt, wenn etwas fehlt.

## Was der Assistent davon merkt

Jede Direktaktion steht heute im Verlauf. Vor Schritt 2 wird geprüft, ob der Assistent beim nächsten Zug davon erfährt
(Arbeitsprotokoll ADR 0018, `main/agents/workLog.ts`). Neue Körper müssen Namen tragen, die er wiederfindet.

## Nicht in diesem Plan

Skizze direkt zum Körper (widerspricht F9), Parameter-Voreinstellungen (ADR 0021 verworfen), mehrere Entwürfe
(Vorhaben `entwurfsbild`). Begründungen stehen im Recherchebericht.
