# Design system

The design system builds on [React Aria Components](https://react-spectrum.adobe.com/react-aria/)
(unstyled, accessible primitives) styled with Tailwind CSS v4 utilities that can only express design
tokens. No primitive is rebuilt that React Aria provides. Source of truth for all values:
[`packages/design-tokens`](../packages/design-tokens/src/tokens.css). Screenshots:
[docs/screens](screens/). Logo, app icon, brand colours and voice: [brand guide](brand.md).

![Main view, light theme, 1440 px](screens/main-1440-light.png)

## Principles

* **Calm density.** CAD work is long and detailed: 13 px body text, 28 px rows and controls, thin
  borders instead of cards and shadows, no decorative gradients.
* **One accent.** The accent colour marks actions, selection and focus only. Status colours
  (success, warning, danger, info) mark states and always come with text or an icon.
* **The model is the hero.** Panels frame the 3D view; overlays in the view are small and anchored
  to its edges.
* **Honest states.** Every state is designed: empty, loading, error, offline, SolidCraft not running,
  local server not reachable, model without tool calling, context too small, local model still
  reading the prompt. Mock or computed values say where they come from.
* **Domain language from the workflow.** Verification levels R, L, TG, SC, SL, PD; nominal
  dimensions and print compensation shown apart; assumptions labelled as such.

## Tokens

All tokens are CSS custom properties prefixed `--cs-`. Tailwind's default palette, spacing, radii,
fonts and shadows are removed (`tailwind-theme.css`), so a utility class either maps to a token or
produces nothing. ESLint rejects hex colour literals in UI code.

### Colour (light / dark)

Since the UI 2027 round (A1, decision 2026-12-04) the colours come from 12-step scales of
[Radix Colors](https://www.radix-ui.com/colors) 3.0.0 (MIT): a warm neutral (`sand`), an accent scale
built from the brand blue `#1f5fd1` (Radix indigo's lightness and chroma, the brand hue, step 9 = brand)
and grass / amber / tomato / cyan for states. `packages/design-tokens/tools/colors.mjs` generates the
values; where a Radix step misses a pair of `contrast-pairs.js`, it moves the step in OKLCH lightness until
it passes. Text only uses steps 11 and 12.

| Token | Light | Dark | Use |
| --- | --- | --- | --- |
| `canvas` / `surface` / `surface-sunken` / `surface-raised` | `#f9f9f8` / `#ffffff` / `#f1f0ef` / `#ffffff` | `#111110` / `#191918` / `#111110` / `#222221` | App background, panels, wells, floating layers |
| `surface-hover` / `surface-pressed` / `surface-selected` | `#e9e8e6` / `#e2e1de` / `#deeaff` | `#2a2a28` / `#31312e` / `#20304d` | Rows and controls |
| `border` / `border-hover` / `border-strong` | `#dad9d6` / `#bcbbb5` / `#898883` | `#3b3a37` / `#62605b` / `#6f6d67` | Dividers / hovered outlines / control outlines (3:1) |
| `text` / `text-muted` / `text-subtle` / `text-disabled` | `#21201c` / `#63635e` / `#64645e` / `#8d8d86` | `#eeeeec` / `#b5b3ad` / `#9a9992` / `#6f6d66` | Text hierarchy (all but disabled ≥ 4.5:1 on every surface and row) |
| `accent` / `accent-hover` / `accent-pressed` | `#1f5fd1` / `#1152c3` / `#0146b6` | `#2f6ad6` / `#3670dd` / `#2661cc` | Primary action, selection, focus |
| `accent-text` / `accent-subtle` / `accent-border` | `#255fc6` / `#ecf2fe` / `#a0c1f9` | `#8db6ff` / `#122549` / `#2d5297` | Accent text, selected backgrounds |
| `focus` | `#1f5fd1` | `#2f6ad6` | Focus ring (2 px with 2 px gap, ≥ 3:1) |
| `scrollbar` / `scrollbar-hover` | `#898883` / `#6f6e69` | `#82807a` / `#a8a7a0` | Scrollbar thumb, ≥ 3:1 on every surface (`::-webkit-scrollbar` rules in `styles.css`) |
| `success`, `warning`, `danger`, `info` (+ `-subtle`, `-border`), `danger-solid` | see tokens | see tokens | States only, always with text or an icon |
| `viewer-*` | see tokens | see tokens | 3D view (strand B of UI 2027 renews these) |
| `brand-ink`, `brand-paper`, `brand-accent`, `brand-accent-on-ink` | fixed | fixed | Logo and brand graphics only ([brand guide](brand.md#colour)) |

Contrast is verified by a test (`packages/design-tokens/test/contrast.test.js`) for every text and
control pair in both themes against WCAG 2.2 AA (4.5:1 text, 3:1 non-text). The test found and
forced two fixes during Phase 1: white text on the dark accent (4.0:1) and control borders below 3:1.

### Space, size, type, shape, motion

| Group | Tokens |
| --- | --- |
| Space (4 px grid; layout steps in 8 px) | `space-1` 4 · `space-2` 8 · `space-3` 12 · `space-4` 16 · `space-5` 24 · `space-6` 32 · `space-7` 48 |
| Controls | `control-sm` 24 · `control-md` 28 · `control-lg` 32 · `control-xl` 40 (start page question) · `row-height` 28 · `titlebar` 40 · `statusbar` 24 |
| Type | Inter 4 (variable, SIL OFL 1.1, bundled through `@fontsource-variable/inter` 5.3.2, the family of the wordmark) everywhere, also for names, numbers and code blocks: no monospace in the app (`--cs-font-mono` resolves to the UI face); sizes 11 / 12 / 13 / 15 / 18 px; weights 400 / 500 / 600; numbers use tabular figures |
| Radii | `sm` 2 (chips, inline code) · `md` 4 (controls) · `lg` 8 (cards, panels) · `xl` 12 (popovers, menus, dialogs) · `full` |
| Elevation | `shadow-1` (tooltips, raised controls), `shadow-2` (popovers, overlays in the view), `shadow-3` (dialogs); in dark a 1 px `border` outline carries the layer instead of a shadow |
| Motion | `duration-instant` 70 ms (press), `fast` 120 ms, `normal` 180 ms with a standard easing; panels and cards 240 ms on `easing-spring` (critically damped, no overshoot, `animate-panel-in`); camera moves 320 ms (`duration-camera`); overlays enter with `easing-enter` (decelerate, rising `motion-offset` 4 px) and leave with `easing-exit` (`animate-pop-in/out`, `animate-fade-in/out`, `animate-dialog-in`); all motion off under `prefers-reduced-motion` |
| States | `surface-pressed`, `accent-pressed`, `danger-solid` (+ `-hover`, `-pressed`, white text ≥ 4.5:1); disabled controls fade to `opacity-disabled` (0.45) |
| Focus | One ring for every control: `focus-visible:focus-ring` (2 px `focus`, 2 px off), `focus-ring-inset` inside lists and menus |

The UI face is bundled with the app, so Windows and macOS look alike; Segoe UI Variable remains the fallback.

## Icons

[Tabler Icons](https://tabler.io/icons) (MIT, 24 px grid, 2 px stroke) for the UI at 14 and 16 px.
CAD operations (timeline, selection actions, structure, dimension tool) use the glyphs of
[Zoo Design Studio](https://github.com/KittyCAD/modeling-app) (MIT) through `CadIcon`; they are
generated by `tools/icons/build-zoo-icons.mjs` from one pinned commit
([ADR 0023](adr/0023-cad-icons-from-zoo.md)). Primitives (box, cylinder) and bodies stay Tabler. Icon-only
buttons always have an accessible name and a tooltip with the shortcut.

CAD terms follow common CAD software in both languages:

| English | German |
| --- | --- |
| Sketch | Skizze |
| Extrude | Extrusion |
| Revolve | Rotation |
| Sweep | Austragung |
| Loft | Loft |
| Fillet | Verrundung |
| Chamfer | Fase |
| Hole | Bohrung |
| Shell | Schale |
| Mirror | Spiegeln |
| Linear pattern / circular pattern | Lineares Muster / Kreismuster |
| Split | Teilen |
| Thread | Gewinde |
| Combine | Kombinieren |
| Plane | Ebene |
| Body | Körper |
| Dimension | Bemaßung (tool), Maß (single value) |

## Layout and docking

[dockview](https://dockview.dev) (MIT) provides the panel layout, themed through its CSS variables
mapped onto the tokens.

```text
┌ Title bar: product · project / part · verification · SolidCraft status · model menu · palette · settings ┐
├ Projects ───┬ 3D view ─────────────────────────────────┬ Assistant ───────────┤
│             │  view cube (top right)                   │  messages            │
├ Timeline ───┤  selection bar (bottom centre)           │  tool calls          │
│             │  state banners (top left)                │  clarification card  │
│             ├ Parameters │ Notes │ Checks and print ───┤  composer + context  │
└ Status bar: units · mesh · hovered/selected face · data source ─────────────────────────────┘
```

* Default widths: navigation 240 px, assistant 420 px (drag its left edge between 320 and 760 px;
  the 3D view keeps at least 480 px); the 3D view takes the rest.

### 3D view look ("calm", chosen 2026-11-05; CAD round 2026-11-07)

Chosen by Manuel from a side-by-side of two looks (classic metal on a gradient, calm matte on a
flat ground), with the tone kept neutral rather than warm. The viewport CAD round of 2026-11-07
brought it to the level of Onshape and Fusion:

* One flat background (`viewer-background`), no gradient. A neutral cool grey matte part
  (`viewer-body`, roughness 0.8, no metalness) set apart from it; dark theme a step dimmer so it
  does not glare. Model edges as 1.6 px near-black lines (`viewer-edge`, at least 3:1 on the part),
  silhouettes of curved faces as 1.4 px rims drawn by the back faces pushed outward in screen space
  (one draw call per body, `viewer/silhouette.ts`); faces sit behind the lines with polygonOffset.
* Light: sky light from above, a key light from the front left, a fill from the right, a soft room
  environment, and a light straight overhead whose faint contact shadow lies only under the part.
  The long side shadow on the floor is gone (it read as a game). The shadow map renders on change.
* Grid cells follow the part's size (1, 2 or 5 times a power of ten, about a sixth of its radius),
  a section line every five cells, fading out at six radii.
* Display modes: shaded with edges, shaded, hidden edges (dashed in `viewer-hidden-edge` behind
  the faces), X-ray, wireframe and as printed (the filament's gloss and the layer lines of the printer profile along
  the print direction, `viewer/layerLines.ts`, without edges); Shift+1 to 6. The section plane shows faint in `viewer-section`.
* Plate view: the bed in `viewer-bed` with a `viewer-bed-edge` outline and its size on two edges;
  a part that does not fit tinted with `viewer-misfit`. The bar at the bottom (plate of plates,
  build volume, misfits) replaces the selection dock while it is open, as does the assembly player
  (play, step, timeline, named steps, where the order came from). The part of the playing step is
  tinted like a selection. Changes of view glide (about a third of a second), none under
  `prefers-reduced-motion`.
* A new body is not tinted. Faces a step changed glow briefly in the change colour (a calm blue,
  `viewer-changed`) and fade out within about 1.5 s; pointing at the "faces changed" chip shows
  them again. Hover and selection tint the face, the outline carries the strong colour.
* Line widths shrink with the part on screen down to half, so a part zoomed far out keeps clean
  lines. Nothing in the view selects text when dragged.
* View cube: the CubeNavigationAid of Bentley's iTwin.js AppUI (MIT, `viewer/navCube.ts`,
  notice in `navCube.LICENSE`), chosen by Manuel on 2026-11-07 over drei's cube, three-viewport-gizmo
  and a Codex design. Its look since 2026-12-31 is the "fine solid" Manuel chose in place of the card: a
  sharp-edged cube of 80 px without a box round it, in the greys of the part (`viewer-cube-face-lit` to
  `-dim` by a fixed light from above), its edges a fine line (`viewer-cube-edge-*`, `viewer-cube-line`), a
  soft shadow under it (`viewer-cube-shadow`), the names in sentence case (HTML over the canvas, so always
  crisp); each face has 3 × 3 cells for corners, edges and centre that light up in the accent
  (`viewer-cube-hot`, `-hot-face`) and turn the view. The start view, the projection and "camera follows"
  stand left of it only while the pointer or the keyboard focus is on them or the cube; the "Display" menu
  always holds them, as a finger cannot hover. In a contrast theme it is drawn in that theme's colours.
* World axes: red X and green Y through the origin, an axis triad in the lower left, the view cube
  in the upper right. View tools as one horizontal bar at the top left, above the live chips, so
  nothing overlaps at narrow widths; menus open below it.
  Standard views have cube icons with the viewed face filled. The selection hint lives in the
  status bar, not on the part.
* Selection dock (UI upgrade step 11): everything about a selection sits in one panel docked at
  the bottom centre of the view, never on the part: kind, body, name and measures, the dimension
  field, the actions and Note, the distance between two picks and the wish to the assistant. The
  ghost of a tried value still shows on the part. Dimension labels keep clear of the dock, the
  view tools and the live chips (`data-view-overlay`).
* Timeline (UI upgrade step 14): one icon per step with its name and kind in a tooltip, faded
  when rolled back, crossed when suppressed. The rollback bar sits after the last active step;
  drag it, or move it with the arrow keys and press Enter, and the design rolls back once on
  release (a rebuild can take minutes). A normal part fits without a scrollbar.
* Overhang view (UI upgrade step 12, view tools): faces coloured by how far they lean over when the
  part is printed along +Z on its lowest point: up to 35° from the vertical in the body colour,
  35–45° amber (borderline), beyond 45° red (needs support), faces on the bed green. Curved faces
  shade per vertex. A legend lists the area per class. The print direction will come from M7's
  orientation; until then it is +Z.
* Before/after (UI upgrade step 13): while a value or action is tried, a slider "Now – Preview"
  weighs the part against the ghost of the result. After a change of the geometry, PartBuddy keeps
  the bodies from before it (until the next revision); "Before/after" in the change chip opens a
  slider from the old state to the new one. Each side stays solid for the first half of the way
  (`viewer/blend.ts`), so the ends show one state alone and the middle both.
* Dimensions in their own colour (`viewer-dimension`): extension lines that start off the part and
  run past the dimension line, arrowheads of a fixed screen size, leaders with the arrow on the rim
  for radii and diameters, labels as slim pills (parameter name subtle, value bold).
* Panels can be resized and re-arranged; floating panels are off in the MVP. Keyboard docking is a
  paid dockview feature, so panel moves get own commands in the command palette.
* Tabs have no inline close buttons (nested interactive controls fail WCAG checks); panels are
  closed and reopened through the View menu and the command palette.

## Components

| Need | React Aria component | Notes |
| --- | --- | --- |
| Buttons, icon buttons | `ui/Button`: `Button`, `IconButton`, `ToggleButton`, `IconToggle`; `ui/Tooltip`: `Tip` | Variants primary, secondary, quiet, danger; sizes sm 24 / md 28; `isPending` shows a spinner over the kept label; icon-only buttons take `label` (name and tooltip) and `shortcut`; selected toggles use `accent-subtle`; `pressable` and `linkClass` for custom pressables, `textActionClass` for actions beside a message (notices, status bar) in the text colour; every state in `?gallery` |
| Menus (model menu, settings) | `MenuTrigger`, `Menu`, `MenuSection` with single selection per section; classes from `ui/Overlay` (`popoverClass`, `menuItemClass`, `menuItemTwoLineClass`, `menuHeaderClass`, `menuSeparatorClass`, `POPOVER_OFFSET`) | Menus close on selection; they rise in from the trigger and close at once |
| Text fields | `TextField`/`NumberField` with `ui/Field` (`inputClass`, `textAreaClass`, `fieldLabelClass`, `UnitInput`, `FieldMessage`) | Focus ring over the border, invalid with linked error text, read-only sunken; units inside the frame |
| Choices | `ui/Choice`: `CheckMark`, `RadioMark`, `SwitchMark`, `choiceRowClass`, `chipToggleClass`, `segmentClass`, `SelectField`, `SliderBar` | Rows ≥ 24 px; the chosen list entry carries a check; a chosen choice row keeps no fill (its mark says it), the chosen segment is raised out of a sunken track in the text colour, never filled with the accent (A19a) |
| Tabs and list rows | `ui/Navigation`: `tabListClass`, `tabClass` (horizontal underline, vertical fill), `listRowClass` | Labels keep their weight when chosen |
| Badges and status | `ui/Feedback`: `badgeClass(tone)`, `dotTone`, `StatusDot`, `Busy`, `EmptyState` | Busy bar stands still under reduced motion |
| Command palette | `Autocomplete`, `SearchField`, `Menu` in a `Modal` | Ctrl+K (react-hotkeys-hook) |
| Lists (projects, timeline, notes) | `ListBox`, `GridList` | Rows with actions use `GridList` |
| Parameters | `NumberField` (locale-aware unit formatting), `Slider` for favourites | Range shown below each value |
| Clarification card | `RadioGroup`, `RadioField`, `RadioButton`, `Text slot="description"` | Recommended option first and marked |
| Dialogs | `ModalOverlay`, `Modal`, `Dialog`, `Heading` with `ui/Dialog` (`overlayClass`, `modalClass`, `dialogTitleClass`, `DialogClose`) | Focus trapped, Esc closes; the window behind dims (`overlay`), the first start stands on a calm `canvas` page (`page`); dismissable dialogs show a close button; every state of every control is pictured in the gallery (`?gallery`, `e2e/ui-gallery.spec.ts`) |
| Disclosure (tool calls) | `Disclosure`, `DisclosurePanel` | Collapsed by default |
| Progress | `ProgressBar` (determinate for prompt progress, indeterminate for loading) | Always labelled |
| Toasts | Own `notify()` API over React Aria Toast | Toast is alpha in React Aria; wrapped so it can be swapped |

## States

| State | Where | Design |
| --- | --- | --- |
| Empty | Projects, notes, print profile | Title, one sentence why, one next action |
| Loading | Projects, model | Indeterminate progress with label; skeletons only where layout is known |
| Error | Model file unreadable | Plain-language title and the technical cause in the body |
| SolidCraft not running | 3D view, assistant | Last revision greyed with a warning banner; assistant explains it cannot change the design |
| Rebuilding | 3D view | "Rebuilding in SolidCraft" progress at the top left; old geometry stays visible |
| Local server not reachable | Assistant, model menu | Danger banner with endpoint and next step; composer disabled |
| Context too small | Assistant, model menu | Warning with actual and required context and how to raise it |
| Model without tool calling | Assistant, model menu | Warning: can answer, cannot change the design |
| Local model reading a long prompt | Assistant | Determinate prompt progress with a Stop button |
| Offline (cloud) | Assistant, model menu | Same pattern as "not reachable", with the provider name |

## Keyboard

* All interactive elements are reachable by Tab in reading order; React Aria provides arrow-key
  navigation inside lists, menus, radio groups and sliders.
* Ctrl+K opens the command palette; Esc closes overlays; Enter submits dialogs.
* The 3D view: orbit with the mouse around the point under the cursor, zoom toward the cursor,
  view cube for standard views. Keys: F fit, Shift+F fit selection, 0 iso, 1 front, 3 right, 7 top,
  Ctrl with 1, 3, 7 the opposite side, 5 orthographic or perspective, M dimensions, Shift+1 to 5
  display modes.

## Accessibility (WCAG 2.2 AA)

* Contrast verified by test for every token pair (see above).
* Focus visible: 2 px focus ring in `focus` colour on every control.
* Status never by colour alone: dots and badges always carry text.
* Accessible names for icon buttons, the 3D view (`role="img"` with a label), sliders and pins.
* Automated check: axe-core (`@axe-core/playwright`) with WCAG 2.0, 2.1 and 2.2 A/AA rules runs in
  CI on the main view and reports no violations at the end of Phase 1. Automated checks do not cover
  every criterion; a manual screen-reader pass (NVDA) is planned for the MVP.
* Target size: interactive targets are at least 24 × 24 px (WCAG 2.2, 2.5.8).

## Localisation

* i18next with ICU MessageFormat (`i18next-icu`) for plurals and numbers; German and English from
  the start, English as fallback.
* Numbers and units through `Intl.NumberFormat` (`12,5 mm` in German, `12.5 mm` in English).
* German UI uses the informal "du", as is common in current German desktop software; this is a
  product decision that can be changed in the message files.
* No text in images; layout allows about 30 % longer German strings (buttons do not have fixed
  widths).
