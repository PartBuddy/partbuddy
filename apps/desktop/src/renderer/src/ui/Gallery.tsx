import { IconAlertTriangle, IconArrowBackUp, IconDownload, IconEye, IconPencil, IconSettings, IconTrash, IconX } from '@tabler/icons-react';
import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { ListBox, ListBoxItem, Tab, TabList, TabPanel, Tabs, ToggleButton as AriaToggleButton } from 'react-aria-components';

import { Button, IconButton, IconToggle, ToggleButton, linkClass, type ButtonVariant } from './Button';
import { TipContent, tooltipClass } from './Tooltip';
import { Checkbox, chipToggleClass, Radio, RadioGroup, SegmentedControl, Select, Slider, Switch } from './Choice';
import { Menu, MenuItem, MenuSection, menuPopoverClass } from './Menu';
import { dialogTitleClass, modalClass } from './Dialog';
import { badgeClass, Busy, EmptyState, ErrorState, Skeleton, StatusDot, type Tone } from './Feedback';
import { NoticeCard } from './NoticeCard';
import { listRowClass, tabClass, tabListClass } from './Navigation';
import { NumberField, SearchField, TextArea, TextField } from './Field';

/**
 * Every control in every state, for the UI upgrade's screenshots (`?gallery`, e2e/ui-gallery.spec.ts).
 * Hover, pressed and focus cannot be held by a test at once, so `Force` sets React Aria's state
 * attributes on the control; the styles key on exactly these attributes.
 */
type Forced = 'hover' | 'pressed' | 'focus' | 'focused' | 'focus-within';

/** `target` picks the element inside that carries the state (the input of a field, the group of a unit field). */
function Force({ state, target = '[data-rac]', children }: { state: Forced; target?: string; children: ReactNode }) {
  const box = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const apply = () => {
      const control = box.current?.querySelector(target);
      if (!control) return;
      const attribute = { hover: 'data-hovered', pressed: 'data-pressed', focus: 'data-focus-visible', focused: 'data-focused', 'focus-within': 'data-focus-within' }[state];
      control.setAttribute(attribute, 'true');
      if (state === 'pressed') control.setAttribute('data-hovered', 'true');
    };
    apply();
    // Collections (menus, lists) render their items in a second pass.
    const later = setTimeout(apply, 200);
    return () => {
      clearTimeout(later);
    };
  });
  return (
    <span ref={box} className="contents">
      {children}
    </span>
  );
}

const STATES = ['Default', 'Hover', 'Focus', 'Pressed', 'Selected', 'Disabled', 'Busy', 'Read-only', 'Invalid'] as const;

function Row({ name, cells }: { name: string; cells: Partial<Record<(typeof STATES)[number], ReactNode>> }) {
  return (
    <tr className="border-t border-border">
      <th scope="row" className="py-2 pr-4 text-left text-sm font-medium text-text-muted">
        {name}
      </th>
      {STATES.map((state) => (
        <td key={state} className="px-2 py-2">
          {cells[state] ?? null}
        </td>
      ))}
    </tr>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-lg font-semibold text-text">{title}</h2>
      <table className="border-collapse">
        <thead>
          <tr>
            <th />
            {STATES.map((state) => (
              <th key={state} scope="col" className="px-2 pb-1 text-left text-xs font-medium text-text-subtle">
                {state}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </section>
  );
}

/* eslint-disable no-restricted-syntax -- filament colours as the design stores them */
const SLOTS = [
  { slot: 1, colour: '#d9541e', title: 'Orange, PETG', bodies: 'Gehäuse, Halter links, Halter rechts' },
  { slot: 2, colour: '#2b2e33', title: 'Schwarz, PLA matt', bodies: 'Deckel' },
  { slot: 3, colour: '#f4f3ef', title: 'Weiß', bodies: 'Logo' },
  { slot: 4, colour: null, title: 'Ohne eigene Farbe, TPU', bodies: 'Dichtung' },
];
/* eslint-enable no-restricted-syntax */
const noop = () => undefined;

function buttonRow(variant: ButtonVariant, label: string) {
  const make = (extra: object = {}) => (
    <Button variant={variant} onPress={noop} {...extra}>
      {label}
    </Button>
  );
  return (
    <Row
      key={variant}
      name={variant}
      cells={{
        Default: make(),
        Hover: <Force state="hover">{make()}</Force>,
        Focus: <Force state="focus">{make()}</Force>,
        Pressed: <Force state="pressed">{make()}</Force>,
        Disabled: make({ isDisabled: true, disabledReason: 'Erst eine Fläche wählen' }),
        Busy: make({ isPending: true }),
      }}
    />
  );
}

function Actions() {
  const icon = (extra: object = {}) => (
    <IconButton command="design.undo" onPress={noop} {...extra}>
      <IconArrowBackUp className="size-icon-sm" aria-hidden />
    </IconButton>
  );
  const toggle = (extra: object = {}) => (
    <IconToggle command="view.dimensions" label="Bemaßung" {...extra}>
      <IconPencil className="size-icon-sm" aria-hidden />
    </IconToggle>
  );
  const textToggle = (extra: object = {}) => (
    <ToggleButton size="sm" {...extra}>
      Nur offene
    </ToggleButton>
  );
  return (
    <Section title="Actions">
      {buttonRow('primary', 'Als Projekt öffnen')}
      {buttonRow('secondary', 'Vergleichen')}
      {buttonRow('quiet', 'Alle anzeigen')}
      {buttonRow('danger', 'Papierkorb leeren')}
      <Row
        name="small"
        cells={{
          Default: (
            <Button size="sm" onPress={noop}>
              <IconDownload className="size-icon-sm" aria-hidden />
              Exportieren
            </Button>
          ),
          Disabled: (
            <Button size="sm" isDisabled>
              <IconTrash className="size-icon-sm" aria-hidden />
              Löschen
            </Button>
          ),
        }}
      />
      <Row
        name="icon"
        cells={{
          Default: icon(),
          Hover: <Force state="hover">{icon()}</Force>,
          Focus: <Force state="focus">{icon()}</Force>,
          Pressed: <Force state="pressed">{icon()}</Force>,
          Disabled: icon({ isDisabled: true }),
        }}
      />
      <Row
        name="icon secondary md"
        cells={{
          Default: (
            <IconButton label="Einstellungen" size="md" tone="secondary" onPress={noop}>
              <IconSettings className="size-icon" aria-hidden />
            </IconButton>
          ),
          Hover: (
            <Force state="hover">
              <IconButton label="Schließen" size="md" tone="secondary" onPress={noop}>
                <IconX className="size-icon" aria-hidden />
              </IconButton>
            </Force>
          ),
        }}
      />
      <Row
        name="icon toggle"
        cells={{
          Default: toggle(),
          Hover: <Force state="hover">{toggle()}</Force>,
          Focus: <Force state="focus">{toggle({ defaultSelected: true })}</Force>,
          Pressed: <Force state="pressed">{toggle()}</Force>,
          Selected: toggle({ defaultSelected: true }),
          Disabled: toggle({ isDisabled: true }),
        }}
      />
      <Row
        name="text toggle"
        cells={{
          Default: textToggle(),
          Hover: <Force state="hover">{textToggle()}</Force>,
          Focus: <Force state="focus">{textToggle()}</Force>,
          Selected: textToggle({ defaultSelected: true }),
          Disabled: textToggle({ isDisabled: true }),
        }}
      />
      <Row
        name="link"
        cells={{
          Default: (
            <a href="#gallery" className={`text-sm ${linkClass}`}>
              Mehr anzeigen
            </a>
          ),
        }}
      />
      <Row
        name="tooltip"
        cells={{
          Default: (
            <span className="inline-flex items-center gap-2 text-xs">
              <IconEye className="size-icon-sm text-text-muted" aria-hidden />
              <span className={tooltipClass}>
                <TipContent label="Wiederholen" reason="Nichts zum Wiederholen" command="design.redo" />
              </span>
            </span>
          ),
        }}
      />
    </Section>
  );
}

/**
 * The form controls of A6 in the states of the target picture `formular.webp`: every field with its label, the
 * stepper, the error tied to the field and the reason of a locked one.
 */
function Forms() {
  const locked = { isDisabled: true, disabledReason: 'Profil ist schreibgeschützt' };
  const name = (extra: object = {}, error?: string) => <TextField label="Name" defaultValue={error ? '' : 'Gehäuse'} error={error} size="md" className="w-field-select" {...extra} />;
  const nozzle = (extra: object = {}) => <NumberField label="Düsendurchmesser" defaultValue={0.4} minValue={0.1} maxValue={2} step={0.05} unit="mm" formatOptions={{ maximumFractionDigits: 2 }} className="w-field-select" {...extra} />;
  const material = (extra: object = {}) => (
    <Select label="Material" value="matt" items={[{ id: 'matt', label: 'PLA Matt' }, { id: 'petg', label: 'PETG transparent, hochtemperaturbeständig' }]} onChange={noop} size="md" className="w-field-select" {...extra} />
  );
  const orientation = (extra: object = {}) => (
    <SegmentedControl aria-label="Ausrichtung" value="auto" options={[{ id: 'auto', label: 'Automatisch' }, { id: 'lying', label: 'Liegend' }, { id: 'standing', label: 'Stehend' }]} onChange={noop} size="md" {...extra} />
  );
  const supports = (extra: object = {}) => (
    <Checkbox defaultSelected {...extra}>
      Stützen erlauben
    </Checkbox>
  );
  const radios = (extra: object = {}) => (
    <RadioGroup aria-label="Ausrichtung" defaultValue="lying" orientation="horizontal" listClassName="flex gap-3" {...extra}>
      <Radio value="lying" row={false}>
        Liegend
      </Radio>
      <Radio value="standing" row={false}>
        Stehend
      </Radio>
    </RadioGroup>
  );
  const toggle = (extra: object = {}) => <Switch aria-label="Stützen erlauben" defaultSelected {...extra} />;
  const plate = (extra: { value?: number; isDisabled?: boolean; disabledReason?: string } = {}) => (
    <Slider
      label="Plattenhöhe"
      defaultValue={Math.min(120, extra.value ?? 80)}
      minValue={40}
      maxValue={120}
      className="w-field-select"
      {...(extra.isDisabled ? locked : {})}
      field={<NumberField aria-label="Plattenhöhe" defaultValue={extra.value ?? 80} minValue={40} maxValue={120} unit="mm" size="sm" stepper={false} isDisabled={extra.isDisabled ?? false} className="w-field-number" isInvalid={Boolean(extra.value)} />}
      hint="Bereich 40–120 mm"
      {...(extra.value ? { error: 'Wert muss zwischen 40 mm und 120 mm liegen' } : {})}
    />
  );
  const search = (extra: object = {}) => <SearchField aria-label="Suchen" placeholder="Suchen" clearLabel="Leeren" className="w-field-select" {...extra} />;
  return (
    <Section title="Forms">
      <Row
        name="text field"
        cells={{
          Default: name(),
          Hover: <Force state="hover" target="input">{name()}</Force>,
          Focus: <Force state="focused" target="input">{name()}</Force>,
          Disabled: name(locked),
          'Read-only': name({ isReadOnly: true }),
          Invalid: name({}, 'Name fehlt'),
        }}
      />
      <Row
        name="number with unit"
        cells={{
          Default: nozzle(),
          Hover: <Force state="hover" target="[role=group]">{nozzle()}</Force>,
          Focus: <Force state="focus-within" target="[role=group]">{nozzle()}</Force>,
          Disabled: nozzle(locked),
          Invalid: nozzle({ error: 'Wert muss zwischen 0,1 mm und 2 mm liegen' }),
        }}
      />
      <Row
        name="number below zero"
        cells={{
          Default: <NumberField label="Versatz" defaultValue={-12.5} minValue={-100} maxValue={100} step={0.5} unit="mm" formatOptions={{ maximumFractionDigits: 1 }} className="w-field-select" />,
          Disabled: <NumberField label="Winkel" defaultValue={-45} minValue={-360} maxValue={360} unit="°" className="w-field-select" {...locked} />,
          Invalid: <NumberField label="Versatz" defaultValue={-12.5} unit="mm" className="w-field-select" error="Wert muss zwischen 0 mm und 100 mm liegen" />,
        }}
      />
      <Row
        name="select"
        cells={{
          Default: material(),
          Hover: <Force state="hover" target="button">{material()}</Force>,
          Focus: <Force state="focus" target="button">{material()}</Force>,
          Disabled: material(locked),
          Invalid: material({ error: 'Material fehlt im Drucker' }),
        }}
      />
      <Row
        name="segmented"
        cells={{
          Default: orientation(),
          Hover: <Force state="hover" target="[role=radio]:nth-child(2)">{orientation()}</Force>,
          Focus: <Force state="focus" target="[role=radio]">{orientation()}</Force>,
          Pressed: <Force state="pressed" target="[role=radio]:nth-child(3)">{orientation()}</Force>,
          Disabled: orientation(locked),
          Invalid: orientation({ error: 'Stehend kippt bei dieser Höhe' }),
        }}
      />
      <Row
        name="checkbox"
        cells={{
          Default: supports({ defaultSelected: false }),
          Hover: <Force state="hover" target="label">{supports({ defaultSelected: false })}</Force>,
          Focus: <Force state="focus" target="label">{supports()}</Force>,
          Pressed: <Force state="pressed" target="label">{supports({ defaultSelected: false })}</Force>,
          Selected: supports(),
          Disabled: supports(locked),
          'Read-only': supports({ isIndeterminate: true }),
          Invalid: supports({ defaultSelected: false, error: 'Ohne Stützen kippt der Überhang' }),
        }}
      />
      <Row
        name="radio"
        cells={{
          Default: radios({ defaultValue: null }),
          Hover: <Force state="hover" target="label">{radios({ defaultValue: null })}</Force>,
          Focus: <Force state="focus" target="label">{radios()}</Force>,
          Pressed: <Force state="pressed" target="label">{radios({ defaultValue: null })}</Force>,
          Selected: radios(),
          Disabled: radios(locked),
          Invalid: radios({ defaultValue: null, error: 'Eine Lage wählen' }),
        }}
      />
      <Row
        name="switch"
        cells={{
          Default: toggle({ defaultSelected: false }),
          Hover: <Force state="hover" target="label">{toggle({ defaultSelected: false })}</Force>,
          Focus: <Force state="focus" target="label">{toggle()}</Force>,
          Selected: toggle(),
          Disabled: toggle(locked),
          Invalid: toggle({ error: 'Ohne Stützen kippt der Überhang' }),
        }}
      />
      <Row
        name="slider"
        cells={{
          Default: plate(),
          Focus: <Force state="focus" target=".react-aria-SliderThumb, [role=slider]">{plate()}</Force>,
          Disabled: plate({ isDisabled: true }),
          Invalid: plate({ value: 140 }),
        }}
      />
      <Row
        name="search"
        cells={{
          Default: search(),
          Hover: <Force state="hover" target="input">{search()}</Force>,
          Focus: <Force state="focused" target="input">{search()}</Force>,
          Disabled: search(locked),
          Invalid: search({ defaultValue: 'x', error: 'Mindestens 2 Zeichen' }),
        }}
      />
      <Row
        name="text area"
        cells={{
          Default: <TextArea label="Notiz" defaultValue="Nur die Bohrung prüfen" rows={2} className="w-field-select" />,
          Focus: (
            <Force state="focused" target="textarea">
              <TextArea aria-label="Notiz" rows={2} placeholder="Was ist hier zu beachten?" className="w-field-select" />
            </Force>
          ),
        }}
      />
      <Row
        name="chip toggle"
        cells={{
          Default: <AriaToggleButton className={chipToggleClass}>Gewinde</AriaToggleButton>,
          Hover: (
            <Force state="hover" target="button">
              <AriaToggleButton className={chipToggleClass}>Gewinde</AriaToggleButton>
            </Force>
          ),
          Selected: (
            <AriaToggleButton className={chipToggleClass} defaultSelected>
              Gewinde
            </AriaToggleButton>
          ),
          Disabled: (
            <AriaToggleButton className={chipToggleClass} isDisabled>
              Gewinde
            </AriaToggleButton>
          ),
        }}
      />
    </Section>
  );
}

function Menus() {
  const menu = (focused?: string) => (
    <Force state="focused" target={focused === 'rename' ? '[role=menuitem]' : focused ? '[role=menuitem] ~ [role=menuitem]' : 'none'}>
      <div className={menuPopoverClass}>
        <Menu aria-label="Projekt">
          <MenuSection heading="Bearbeiten">
            <MenuItem id="rename" icon={<IconPencil className="size-icon-sm" aria-hidden />} label="Umbenennen …" command="tree.rename" onAction={noop} />
            <MenuItem id="export" icon={<IconDownload className="size-icon-sm" aria-hidden />} label="3MF für den Slicer" description="Mit Farben, Material und Platte" onAction={noop} />
            <MenuItem id="locked" icon={<IconEye className="size-icon-sm" aria-hidden />} label="Mit Nachbar verbinden" reason="Erst zwei Körper wählen" />
          </MenuSection>
          <MenuSection>
            <MenuItem id="delete" icon={<IconTrash className="size-icon-sm" aria-hidden />} label="In den Papierkorb …" danger onAction={noop} />
          </MenuSection>
        </Menu>
      </div>
    </Force>
  );
  return (
    <Section title="Menus and popovers">
      <Row name="menu" cells={{ Default: menu(), Hover: menu('rename'), Focus: menu('export') }} />
    </Section>
  );
}

function DialogsAndFeedback() {
  const tones: Tone[] = ['neutral', 'accent', 'success', 'warning', 'danger', 'info'];
  return (
    <Section title="Dialogs and feedback">
      <Row
        name="dialog"
        cells={{
          Default: (
            <div className={`${modalClass('sm')} flex flex-col`}>
              <div className="flex items-center gap-2 border-b border-border py-2 pr-2 pl-5">
                <h3 className={`mr-auto py-1 ${dialogTitleClass}`}>Version speichern</h3>
                <IconButton command="app.closeOverlay" label="Schließen" onPress={noop}>
                  <IconX className="size-icon-sm" aria-hidden />
                </IconButton>
              </div>
              <p className="px-5 py-4 text-sm text-text-muted">Speichert den Stand des Teils mit diesem Namen.</p>
              <div className="flex justify-end gap-2 border-t border-border px-5 py-3">
                <Button onPress={noop}>Abbrechen</Button>
                <Button variant="primary" onPress={noop}>
                  Speichern
                </Button>
              </div>
            </div>
          ),
        }}
      />
      <Row
        name="alert dialog"
        cells={{
          Default: (
            <div className={`${modalClass('sm')} flex flex-col`}>
              <div className="flex items-center gap-2 border-b border-border py-2 pr-2 pl-5">
                <IconAlertTriangle className="size-icon shrink-0 text-danger" aria-hidden />
                <h3 className={`mr-auto py-1 ${dialogTitleClass}`}>Notiz löschen?</h3>
              </div>
              <p className="px-5 py-4 text-sm text-text">Gelöschte Notizen lassen sich nicht wiederherstellen.</p>
              <div className="flex justify-end gap-2 border-t border-border px-5 py-3">
                <Button onPress={noop}>Abbrechen</Button>
                <Button variant="danger" onPress={noop}>
                  Löschen
                </Button>
              </div>
            </div>
          ),
        }}
      />
      <Row
        name="badges"
        cells={{
          Default: (
            <span className="flex flex-wrap gap-1">
              {tones.map((tone) => (
                <span key={tone} className={badgeClass(tone)}>
                  {tone}
                </span>
              ))}
              <span className={badgeClass('accent', true)}>Empfohlen</span>
            </span>
          ),
        }}
      />
      <Row
        name="status"
        cells={{
          Default: (
            <span className="flex flex-col gap-1">
              <StatusDot tone="success" label="SolidCraft verbunden" />
              <StatusDot tone="warning" label="Kontext fast voll" />
              <StatusDot tone="danger" label="Nicht druckbar" />
            </span>
          ),
          Busy: <Busy label="Druckplatte wird berechnet" />,
        }}
      />
      <Row name="empty" cells={{ Default: <div className="w-dialog-sm"><EmptyState title="Noch keine Notizen" body="Wähle eine Fläche und hefte eine Notiz daran." /></div> }} />
      <Row
        name="states"
        cells={{
          Busy: <div className="w-dialog-sm"><Skeleton label="Lädt" rows={3} /></div>,
          Invalid: <div className="w-dialog-sm"><ErrorState text="Die Versionen ließen sich nicht lesen." detail="EBUSY: resource busy or locked" onRetry={noop} /></div>,
        }}
      />
      <Row
        name="toast"
        cells={{
          Default: (
            <div className="flex w-toast flex-col gap-2">
              <NoticeCard notice={{ tone: 'success', text: '„Halter“ liegt im Papierkorb.', action: { label: 'Rückgängig', run: noop } }} onClose={noop} />
              <NoticeCard notice={{ tone: 'progress', text: 'Exportiert halter.3mf …' }} onClose={noop} />
              <NoticeCard notice={{ tone: 'info', text: 'In Bambu Studio geöffnet. Stell dort je Platz Farbe und Filament ein:', slots: SLOTS }} onClose={noop} />
              <NoticeCard notice={{ tone: 'warning', text: 'Halter ist nicht geschlossen.', action: { label: 'Reparieren', run: noop } }} onClose={noop} />
              <NoticeCard notice={{ tone: 'danger', text: 'Das hat nicht geklappt. Die Datei ist gesperrt.', detail: 'EBUSY: resource busy or locked' }} onClose={noop} />
            </div>
          ),
        }}
      />
    </Section>
  );
}

function Navigation() {
  const tabs = (orientation: 'horizontal' | 'vertical', forced?: 'hover' | 'focus') => (
    <Force state={forced ?? 'hover'} target={forced ? '[role=tab] ~ [role=tab]' : 'none'}>
      <Tabs orientation={orientation} defaultSelectedKey="printer" className={orientation === 'vertical' ? 'w-settings-nav' : ''}>
        <TabList aria-label="Profile" className={tabListClass(orientation)}>
          <Tab id="printer" className={tabClass(orientation)}>
            Drucker
          </Tab>
          <Tab id="material" className={tabClass(orientation)}>
            Material
          </Tab>
          <Tab id="off" isDisabled className={tabClass(orientation)}>
            Slicer
          </Tab>
        </TabList>
        {/* The tab names its panel (aria-controls); the demo shows the tabs only. */}
        <TabPanel id="printer" className="sr-only">
          Drucker
        </TabPanel>
      </Tabs>
    </Force>
  );
  const rows = (forced?: 'hover' | 'focus') => (
    <Force state={forced ?? 'hover'} target={forced ? '[role=option] ~ [role=option]' : 'none'}>
      <ListBox aria-label="Drucker" selectionMode="single" defaultSelectedKeys={['a']} className="flex w-field-dock flex-col rounded-md border border-border bg-surface p-1">
        <ListBoxItem id="a" className={listRowClass}>
          Mein Drucker
        </ListBoxItem>
        <ListBoxItem id="b" className={listRowClass}>
          Werkstatt
        </ListBoxItem>
      </ListBox>
    </Force>
  );
  return (
    <Section title="Navigation">
      <Row name="tabs" cells={{ Default: tabs('horizontal'), Hover: tabs('horizontal', 'hover'), Focus: tabs('horizontal', 'focus') }} />
      <Row name="side tabs" cells={{ Default: tabs('vertical'), Hover: tabs('vertical', 'hover'), Focus: tabs('vertical', 'focus') }} />
      <Row name="list rows" cells={{ Default: rows(), Hover: rows('hover'), Focus: rows('focus') }} />
    </Section>
  );
}

/** The gallery page; later families add their sections here. */
export function Gallery() {
  return (
    <main className="flex min-h-full flex-col gap-6 bg-canvas p-6" data-testid="ui-gallery">
      <div className="flex w-max min-w-full flex-col gap-6 rounded-lg border border-border bg-surface p-5">
        <Actions />
        <Forms />
        <Menus />
        <DialogsAndFeedback />
        <Navigation />
      </div>
    </main>
  );
}
