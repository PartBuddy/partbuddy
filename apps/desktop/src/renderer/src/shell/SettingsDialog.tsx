import {
  IconBrandGithub,
  IconCheck,
  IconCopy,
  IconCube,
  IconDeviceDesktop,
  IconFileText,
  IconFolder,
  IconFolderSearch,
  IconHeart,
  IconInfoCircle,
  IconKeyboard,
  IconMoon,
  IconPlug,
  IconPrinter,
  IconRestore,
  IconSearch,
  IconSettings,
  IconSparkles,
  IconSun,
  type Icon,
} from '@tabler/icons-react';
import { useContext, useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { Dialog as AriaDialog, DialogTrigger, Popover, Tab, TabList, TabPanel, Tabs } from 'react-aria-components';

import {
  DESIGN_RULES,
  displayModeSchema,
  navigationSchema,
  spaceMouseSpeedSchema,
  PRINT_HINTS,
  ZOOM_STEPS,
  type AppInfo,
  type AppSettingRequest,
  type AppSettings,
  type EngineInfo,
  type GeneralSettingsInfo,
  type Language,
  type PrintSettings,
  type SettingsReset,
  type Theme,
  type UpdateState,
} from '../../../shared/contract';
import { AssistantChoice } from '../assistant/AgentChip';
import { COMMAND_GROUPS, shownKeys } from '../commands/registry';
import { useCommand } from '../commands/useCommand';
import { applyLanguage } from '../i18n';
import { PrintProfilesEditor } from '../print/PrintProfilesEditor';
import { withSwitch } from '../print/settingsMerge';
import { platform, revealKey } from '../platform';
import { useStudio, type SettingsSection } from '../state/store';
import { Button, IconButton, linkClass } from '../ui/Button';
import { SegmentedControl, Select, Switch } from '../ui/Choice';
import { Dialog } from '../ui/Dialog';
import { rawMessage, showFailure } from '../ui/failure';
import { EmptyState, ErrorState, Skeleton } from '../ui/Feedback';
import { NumberField, SearchField } from '../ui/Field';
import { KeyHint } from '../ui/KeyHint';
import { tabClass, tabListClass } from '../ui/Navigation';
import { POPOVER_OFFSET, popoverPanelClass } from '../ui/Overlay';
import { adapterName } from '../viewer/graphicsInfo';
import { autoQuality } from '../viewer/quality';
import { readGraphics } from '../viewer/readGraphics';
import { connectSpaceMouse, spaceMouseSupported } from '../viewer/useSpaceMouse';
import { EnginePanel, SOLIDCRAFT_RELEASE } from './EnginePanel';
import { useLayout } from './layout';
import { filterShortcuts, searchSettings, type SettingEntry } from './settingsIndex';
import { Group, labelId, Setting, SettingsFilter } from './SettingsParts';

/** The sections as in the approved click dummy (UI 2027, A14), with SolidCraft beside the 3D view. */
const SECTIONS: { id: SettingsSection; icon: Icon }[] = [
  { id: 'general', icon: IconSettings },
  { id: 'assistant', icon: IconSparkles },
  { id: 'print', icon: IconPrinter },
  { id: 'viewport', icon: IconCube },
  { id: 'solidcraft', icon: IconPlug },
  { id: 'shortcuts', icon: IconKeyboard },
  { id: 'about', icon: IconInfoCircle },
];

/** What Down in the search field reaches first among the results: the first control. */
const FOCUSABLE = 'input:not([disabled]), button:not([disabled]), a[href], [tabindex="0"]';

const DONATE = 'https://ko-fi.com/partbuddy';
const SOURCE = 'https://github.com/PartBuddy/partbuddy';
const LICENCE = 'https://www.gnu.org/licenses/gpl-3.0.html';

/**
 * Reads what a part of the settings shows, once and again after "Try again": the value, or in its place a skeleton
 * while it loads and the failure with a retry (audit SH-188). `read` is taken from the first render.
 */
function useLoaded<T>(read: () => Promise<T>, what: string, rows = 3) {
  const { t } = useTranslation();
  const [value, setValue] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loads, setLoads] = useState(0);
  const reader = useRef(read);
  useEffect(() => {
    let live = true;
    reader.current().then(
      (next) => {
        if (live) setValue(next);
      },
      (failure: unknown) => {
        console.warn(`PartBuddy: reading ${what} failed`, failure);
        if (live) setError(rawMessage(failure));
      },
    );
    return () => {
      live = false;
    };
  }, [loads, what]);
  const placeholder =
    error !== null ? (
      <ErrorState
        compact
        text={t('settings.loadFailed')}
        detail={error}
        onRetry={() => {
          setError(null);
          setLoads((count) => count + 1);
        }}
        testId="settings-load-failed"
      />
    ) : (
      <Skeleton label={t('settings.loading')} rows={rows} testId="settings-loading" />
    );
  return { value, setValue, placeholder, failed: error !== null };
}

/** Where a single switch will stand, while its value loads: the shape of the control, announced as busy. */
function LoadingControl() {
  const { t } = useTranslation();
  return <span role="status" aria-busy="true" aria-label={t('settings.loading')} className="h-control-sm w-control-lg rounded-full bg-border motion-safe:animate-skeleton" />;
}

/** Puts a section (or all) back to the defaults after asking once; `done` reads the shown values again. */
function ResetButton({ section, done, label, quiet = false }: { section: SettingsReset; done: () => void; label: string; quiet?: boolean }) {
  const { t } = useTranslation();
  const [resetting, setResetting] = useState(false);
  return (
    <DialogTrigger>
      <Button variant={quiet ? 'quiet' : 'secondary'} className={quiet ? `-ml-2 self-start ${TAKEOVER_HIDDEN}` : ''} data-testid={`settings-reset-${section}`}>
        <IconRestore className="size-icon-sm" aria-hidden />
        {label}
      </Button>
      <Popover placement={quiet ? 'top start' : 'bottom end'} offset={POPOVER_OFFSET} className={`${popoverPanelClass} max-w-menu-wide`}>
        <AriaDialog aria-label={label} className="flex flex-col gap-3 p-4 outline-none" data-testid="settings-reset-confirm">
          {({ close }) => (
            <>
              <p className="text-sm text-text">{t(`settings.reset.what.${section}`)}</p>
              <div className="flex justify-end gap-2">
                <Button onPress={close}>{t('settings.reset.cancel')}</Button>
                <Button
                  variant="danger"
                  isPending={resetting}
                  onPress={() => {
                    setResetting(true);
                    void platform()
                      .settings.reset(section)
                      .then((info) => {
                        applyLanguage(info);
                        close();
                        done();
                      })
                      .catch((error: unknown) => {
                        showFailure(error, t);
                      })
                      .finally(() => {
                        setResetting(false);
                      });
                  }}
                  data-testid="settings-reset-go"
                >
                  {t('settings.reset.go')}
                </Button>
              </div>
            </>
          )}
        </AriaDialog>
      </Popover>
    </DialogTrigger>
  );
}

/**
 * A view that takes a section's place (the tolerance assistant, `data-section-takeover`) hides the section's heading and
 * its reset: its own head says where it is and the reset is no step of it (A17 review, 1024 × 640).
 */
const TAKEOVER_HIDDEN = 'group-has-[[data-section-takeover]]/section:hidden';

/** One section: its heading, its groups, and "Reset section" last, where a rare action belongs (audit A-24). */
function Section({ id, reset, testId, empty, children }: { id: SettingsSection; reset?: (() => void) | undefined; testId: string; empty: boolean; children: ReactNode }) {
  const { t } = useTranslation();
  return (
    <TabPanel id={id} className="group/section flex min-w-0 flex-1 flex-col gap-6 overflow-y-auto px-6 py-5 outline-none" data-testid={testId}>
      {/* Empty while searching: the results beside the tabs show the rows, each once. */}
      {empty ? null : (
        <>
          <h2 className={`text-xl font-semibold text-text ${TAKEOVER_HIDDEN}`}>{t(`settings.section.${id}`)}</h2>
          {children}
          {reset && id !== 'shortcuts' && id !== 'about' ? <ResetButton section={id} done={reset} label={t('settings.reset.section')} quiet /> : null}
        </>
      )}
    </TabPanel>
  );
}

/** A choice of two to four values as a segmented control, named by its row. */
function Segmented<T extends string>({ id, value, options, onChange, testId }: { id: string; value: T; options: { id: T; label: string; icon?: Icon }[]; onChange: (value: T) => void; testId: string }) {
  return <SegmentedControl aria-labelledby={labelId(id)} value={value} options={options} onChange={onChange} testId={testId} />;
}

/** An on/off option as a switch, named by its row. */
function Toggle({ id, isSelected, onChange, testId }: { id: string; isSelected: boolean; onChange: (on: boolean) => void; testId: string }) {
  return <Switch aria-labelledby={labelId(id)} isSelected={isSelected} onChange={onChange} testId={testId} />;
}

/** Saves one app setting and shows what the main process stored; a failed save leaves the old value and says why (audit SH-189). */
function useSaveApp(apply: (stored: AppSettings) => void) {
  const { t } = useTranslation();
  return (request: AppSettingRequest, then?: (stored: AppSettings) => void) => {
    void platform()
      .settings.setApp(request)
      .then(
        (stored) => {
          apply(stored);
          then?.(stored);
        },
        (error: unknown) => {
          showFailure(error, t);
        },
      );
  };
}

/**
 * The project folder with "choose another", "back to Documents" and "show in Explorer" (B6); also in the first-start
 * setup (B9), where the restart is a secondary button beside the dialog's own Next (`inDialog`, A13).
 */
export function ProjectsFolderField({ info, onChange, titled = true, inDialog = false }: { info: GeneralSettingsInfo; onChange: (info: GeneralSettingsInfo) => void; titled?: boolean; inDialog?: boolean }) {
  const { t } = useTranslation();
  const change = (request: Promise<GeneralSettingsInfo>) => {
    void request.then(onChange, (error: unknown) => {
      showFailure(error, t);
    });
  };
  return (
    <div className="flex flex-col gap-2">
      {titled ? <h3 className="text-sm font-semibold text-text">{t('settings.projects.title')}</h3> : null}
      <div className="flex items-start gap-2 text-sm text-text">
        <IconFolder className="mt-px size-icon-sm shrink-0 text-text-muted" aria-hidden />
        <span className="break-all" data-testid="settings-projects-folder">
          {info.projectsFolder}
        </span>
      </div>
      <p className="text-xs text-text-subtle">
        {t(`settings.projects.source.${info.projectsSource}`)}
        {/* The variable that sets it, for whoever set it (audit SH-223): written out instead of a hover-only title. */}
        {info.projectsSource === 'override' ? <span className="ml-1">(PARTBUDDY_PROJECTS_DIR)</span> : null}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button
          isDisabled={info.projectsSource === 'override'}
          disabledReason={t('settings.projects.source.override')}
          onPress={() => {
            change(platform().settings.chooseProjectsFolder());
          }}
          data-testid="settings-projects-choose"
        >
          {t('settings.projects.choose')}
        </Button>
        {info.projectsSource === 'setting' ? (
          <Button
            onPress={() => {
              change(platform().settings.resetProjectsFolder());
            }}
            data-testid="settings-projects-reset"
          >
            {t('settings.projects.reset')}
          </Button>
        ) : null}
        <Button
          onPress={() => {
            // The folder shown here, also before the restart that puts it in use; a test run opens nothing.
            void platform()
              .settings.revealProjects()
              .catch((error: unknown) => {
                showFailure(error, t);
              });
          }}
          data-testid="settings-projects-reveal"
        >
          <IconFolderSearch className="size-icon-sm" aria-hidden />
          {t(revealKey)}
        </Button>
      </div>
      {info.restartNeeded ? (
        <div role="status" className="flex flex-wrap items-center gap-2 rounded-md bg-warning-subtle px-3 py-2 text-sm text-text" data-testid="settings-restart-hint">
          <span className="flex-1">{t('settings.projects.restartHint')}</span>
          <Button variant={inDialog ? 'secondary' : 'primary'} onPress={() => void platform().relaunch()} data-testid="settings-restart">
            {t('engine.restart')}
          </Button>
        </div>
      ) : null}
    </div>
  );
}

const readGeneral = () => Promise.all([platform().settings.general(), platform().window.theme(), platform().settings.app()]);

/** Language, theme, interface size, panels, start and project folder. */
function GeneralSection() {
  const { t } = useTranslation();
  const { value, setValue, placeholder } = useLoaded(readGeneral, 'the general settings', 6);
  const saveApp = useSaveApp((app) => {
    setValue((current) => (current ? [current[0], current[1], app] : current));
  });
  if (!value) return placeholder;
  const [info, theme, app] = value;
  const setInfo = (next: GeneralSettingsInfo) => {
    setValue((current) => (current ? [next, current[1], current[2]] : current));
  };
  return (
    <>
      <Group id="appearance">
        <Setting id="language">
          <Select
            aria-label={t('settings.language.title')}
            value={info.language}
            items={(['system', 'de', 'en'] as const).map((id) => ({ id, label: t(`settings.language.${id}`) }))}
            onChange={(language: Language) => {
              void platform()
                .settings.setLanguage(language)
                .then(
                  (next) => {
                    setInfo(next);
                    applyLanguage(next);
                  },
                  (error: unknown) => {
                    showFailure(error, t);
                  },
                );
            }}
            className="w-field-select"
            testId="settings-language"
          />
        </Setting>
        <Setting id="theme">
          <Segmented
            id="theme"
            value={theme}
            options={[
              { id: 'light', label: t('settings.theme.light'), icon: IconSun },
              { id: 'dark', label: t('settings.theme.dark'), icon: IconMoon },
              { id: 'system', label: t('settings.theme.system'), icon: IconDeviceDesktop },
            ]}
            onChange={(next: Theme) => {
              setValue((current) => (current ? [current[0], next, current[2]] : current));
              void platform()
                .window.setTheme(next)
                .catch((error: unknown) => {
                  setValue((current) => (current ? [current[0], theme, current[2]] : current));
                  showFailure(error, t);
                });
            }}
            testId="settings-theme"
          />
        </Setting>
        <Setting id="zoom">
          {/* A number in 10 % steps, as in the target picture; the range is the one the main process takes. */}
          <NumberField
            aria-labelledby={labelId('zoom')}
            unit="%"
            value={Math.round(app.zoom * 100)}
            minValue={Math.min(...ZOOM_STEPS) * 100}
            maxValue={Math.max(...ZOOM_STEPS) * 100}
            step={10}
            onChange={(next) => {
              if (Number.isFinite(next)) saveApp({ key: 'zoom', value: next / 100 });
            }}
            className="w-field-number"
            testId="settings-zoom"
          />
        </Setting>
        <Setting id="layout">
          <Button
            onPress={() => {
              useLayout.getState().reset();
            }}
            data-testid="settings-layout-reset"
          >
            {t('commands.layout.reset.label')}
          </Button>
        </Setting>
      </Group>
      <Group id="startup">
        <Setting id="startPage">
          <Segmented
            id="startPage"
            value={app.startPage}
            options={(['home', 'last'] as const).map((id) => ({ id, label: t(`settings.startPage.${id}`) }))}
            onChange={(next) => {
              saveApp({ key: 'startPage', value: next });
            }}
            testId="settings-start-page"
          />
        </Setting>
      </Group>
      <Group id="files">
        <Setting id="projectsFolder" layout="block">
          <ProjectsFolderField info={info} onChange={setInfo} titled={false} />
        </Setting>
      </Group>
    </>
  );
}

const readApp = () => platform().settings.app();

/** Which 3D mouse is connected (B15), and the button that asks for one; the main process lets only 3Dconnexion's in. */
function SpaceMouseConnect() {
  const { t } = useTranslation();
  const name = useStudio((s) => s.spaceMouse);
  return (
    <div className="flex flex-wrap items-center justify-end gap-3">
      <span className="text-sm text-text-muted" data-testid="settings-space-mouse-state">
        {name ? t('settings.spaceMouse.connected', { name }) : t('settings.spaceMouse.none')}
      </span>
      <Button
        onPress={() => {
          connectSpaceMouse().catch((error: unknown) => {
            console.warn('PartBuddy: connecting the 3D mouse failed', error);
          });
        }}
        isDisabled={!spaceMouseSupported()}
        disabledReason={spaceMouseSupported() ? undefined : t('settings.spaceMouse.unavailable')}
        data-testid="settings-space-mouse-connect"
      >
        {t('settings.spaceMouse.connect')}
      </Button>
    </div>
  );
}

/**
 * The 3D view (UI 2027, A14): quality, the projection and display mode it starts with, the frame counters, the mouse
 * navigation of another program and touchpad gestures (B14), and the graphics card.
 */
function ViewportSection() {
  const { t } = useTranslation();
  const { value: app, setValue: setApp, placeholder } = useLoaded(readApp, 'the view settings', 6);
  const saveApp = useSaveApp(setApp);
  // The view mirrors quality, frame counters and navigation, also after a reset of this section.
  useEffect(() => {
    if (app) {
      const { viewportQuality, viewportStats, navigation, touchpadGestures, spaceMouseSpeed, spaceMouseInvertRotate, spaceMouseInvertPan } = app;
      useStudio.setState({ viewportQuality, viewportStats, navigation, touchpadGestures, spaceMouseSpeed, spaceMouseInvertRotate, spaceMouseInvertPan });
    }
  }, [app]);
  if (!app) return placeholder;
  return (
    <>
      <Group id="display">
        <Setting id="viewportQuality">
          <div className="flex flex-col items-end gap-1">
            <Segmented
              id="viewportQuality"
              value={app.viewportQuality}
              options={(['auto', 'performance', 'balanced', 'quality'] as const).map((id) => ({ id, label: t(`settings.viewportQuality.${id}`) }))}
              onChange={(next) => {
                saveApp({ key: 'viewportQuality', value: next });
              }}
              testId="settings-viewport-quality"
            />
            {app.viewportQuality === 'auto' ? <AutoQualityNote /> : null}
          </div>
        </Setting>
        <Setting id="projection">
          <Segmented
            id="projection"
            value={app.projection}
            options={[
              { id: 'perspective', label: t('viewer.views.perspective') },
              { id: 'orthographic', label: t('viewer.views.ortho') },
            ]}
            onChange={(next) => {
              // Shown at once as well, so the choice is seen to work.
              saveApp({ key: 'projection', value: next }, (stored) => {
                useStudio.getState().setProjection(stored.projection);
              });
            }}
            testId="settings-projection"
          />
        </Setting>
        <Setting id="displayMode">
          <Select
            aria-label={t('settings.displayMode.title')}
            value={app.displayMode}
            items={displayModeSchema.options.map((id) => ({ id, label: t(`viewer.display.${id}`) }))}
            onChange={(next) => {
              saveApp({ key: 'displayMode', value: next }, (stored) => {
                useStudio.getState().setDisplayMode(stored.displayMode);
              });
            }}
            className="w-field-select"
            testId="settings-display-mode"
          />
        </Setting>
        <Setting id="viewportStats">
          <Toggle
            id="viewportStats"
            isSelected={app.viewportStats}
            onChange={(next) => {
              saveApp({ key: 'viewportStats', value: next });
            }}
            testId="settings-viewport-stats"
          />
        </Setting>
      </Group>
      <Group id="navigation">
        <Setting id="navigation">
          <Select
            aria-label={t('settings.navigation.title')}
            value={app.navigation}
            items={navigationSchema.options.map((id) => ({ id, label: t(`settings.navigation.${id}`) }))}
            onChange={(next) => {
              saveApp({ key: 'navigation', value: next });
            }}
            className="w-field-select"
            testId="settings-navigation"
          />
        </Setting>
        <Setting id="touchpadGestures">
          <Toggle
            id="touchpadGestures"
            isSelected={app.touchpadGestures}
            onChange={(next) => {
              saveApp({ key: 'touchpadGestures', value: next });
            }}
            testId="settings-touchpad-gestures"
          />
        </Setting>
        <Setting id="spaceMouse">
          <SpaceMouseConnect />
        </Setting>
        <Setting id="spaceMouseSpeed">
          <Segmented
            id="spaceMouseSpeed"
            value={app.spaceMouseSpeed}
            options={spaceMouseSpeedSchema.options.map((id) => ({ id, label: t(`settings.spaceMouseSpeed.${id}`) }))}
            onChange={(next) => {
              saveApp({ key: 'spaceMouseSpeed', value: next });
            }}
            testId="settings-space-mouse-speed"
          />
        </Setting>
        <Setting id="spaceMouseInvertRotate">
          <Toggle
            id="spaceMouseInvertRotate"
            isSelected={app.spaceMouseInvertRotate}
            onChange={(next) => {
              saveApp({ key: 'spaceMouseInvertRotate', value: next });
            }}
            testId="settings-space-mouse-invert-rotate"
          />
        </Setting>
        <Setting id="spaceMouseInvertPan">
          <Toggle
            id="spaceMouseInvertPan"
            isSelected={app.spaceMouseInvertPan}
            onChange={(next) => {
              saveApp({ key: 'spaceMouseInvertPan', value: next });
            }}
            testId="settings-space-mouse-invert-pan"
          />
        </Setting>
      </Group>
      <Group id="graphics">
        <Setting id="gpuPreference">
          <Select
            aria-label={t('settings.gpuPreference.title')}
            value={app.gpuPreference}
            items={[...(['auto', 'high', 'low'] as const).map((id) => ({ id, label: t(`settings.gpuPreference.${id}`) })), ...app.gpuAdapters.map(({ id, name }) => ({ id, label: name }))]}
            onChange={(next) => {
              saveApp({ key: 'gpuPreference', value: next });
            }}
            className="w-field-select"
            testId="settings-gpu-preference"
          />
        </Setting>
        <Setting id="softwareRendering">
          <Toggle
            id="softwareRendering"
            isSelected={app.softwareRendering}
            onChange={(next) => {
              saveApp({ key: 'softwareRendering', value: next });
            }}
            testId="settings-software-rendering"
          />
        </Setting>
        <Setting id="graphics" layout="block">
          <GraphicsBlock />
        </Setting>
        {/* Under the options it concerns, in the same card (audit SH-247). */}
        {app.graphicsRestart ? (
          <div role="status" className="flex flex-wrap items-center gap-2 bg-warning-subtle px-4 py-3 text-sm text-text" data-testid="settings-graphics-restart">
            <span className="flex-1">{t('settings.graphics.restartHint')}</span>
            <Button variant="primary" onPress={() => void platform().relaunch()} data-testid="settings-graphics-restart-button">
              {t('engine.restart')}
            </Button>
          </div>
        ) : null}
      </Group>
    </>
  );
}

/** Which level "auto" chose and why: "Automatic – Balanced (Intel(R) UHD Graphics 770)" (UI 2027 B1). */
function AutoQualityNote() {
  const { t } = useTranslation();
  const info = readGraphics();
  const reason = info.backend === 'none' ? t('settings.graphics.none') : info.software ? t('settings.graphics.software') : info.adapter ? adapterName(info.adapter) : t('settings.graphics.unknown');
  return (
    <p className="text-sm text-text-muted" data-testid="settings-viewport-quality-auto">
      {t('settings.viewportQuality.chosen', { level: t(`settings.viewportQuality.${autoQuality(info)}`), reason })}
    </p>
  );
}

/** What the 3D view draws with (issue #484); the adapter's raw name is written out, not hidden in a title. */
function GraphicsBlock() {
  const { t } = useTranslation();
  const [info] = useState(readGraphics);
  const rows: [string, string][] = [
    [t('settings.graphics.backend'), info.backend === 'webgl2' ? 'WebGL 2' : t('settings.graphics.none')],
    [t('settings.graphics.adapter'), info.adapter ? adapterName(info.adapter) : t('settings.graphics.unknown')],
    [t('settings.graphics.mode'), info.backend === 'none' ? t('settings.graphics.none') : info.software ? t('settings.graphics.software') : t('settings.graphics.hardware')],
  ];
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm" data-testid="settings-graphics" data-software={info.software || undefined}>
      {rows.map(([label, value]) => (
        <div key={label} className="contents">
          <dt className="text-text-muted">{label}</dt>
          <dd className="break-words text-text">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

const readResearch = () => platform().agent.research();

/** Research on the web (B7): Claude Code's WebSearch and WebFetch, ChatGPT's web search. */
function ResearchToggle() {
  const { t } = useTranslation();
  const { value: allowed, setValue: setAllowed, placeholder, failed } = useLoaded(readResearch, 'the research switch');
  if (allowed === null) return failed ? placeholder : <LoadingControl />;
  return (
    <Toggle
      id="research"
      isSelected={allowed}
      onChange={(allow) => {
        setAllowed(allow);
        // A save that fails puts the switch back and says so (audit SH-189).
        void platform()
          .agent.setResearch(allow)
          .then(setAllowed, (error: unknown) => {
            setAllowed(!allow);
            showFailure(error, t);
          });
      }}
      testId="research"
    />
  );
}

const readPrint = () => platform().print.settings();

/**
 * The design rule groups (2026-11-07), or the print check's hints (BC-24): kept with the print settings,
 * which the assistant reads. One copy for all rows, so no switch saves over another with a stale one.
 */
function PrintRuleSettings({ group }: { group: 'design' | 'hints' }) {
  const { t } = useTranslation();
  const rules = group === 'design' ? DESIGN_RULES : PRINT_HINTS;
  const { value: settings, setValue: setSettings, placeholder } = useLoaded<PrintSettings>(readPrint, `the ${group} switches`, rules.length);
  if (!settings) return <div className="px-4 py-3">{placeholder}</div>;
  // On the profiles as saved now: the profile editor beside the hints saves printers and materials of its own (BC-24).
  const save = (rule: string, on: boolean) => {
    const before = settings;
    setSettings(withSwitch(settings, group, rule, on));
    void platform()
      .print.settings()
      .then((stored) => platform().print.saveSettings(withSwitch(stored, group, rule, on)))
      .then(setSettings, (error: unknown) => {
        setSettings(before);
        showFailure(error, t);
      });
  };
  return (
    <>
      {rules.map((rule) => (
        <Setting key={rule} id={`${group}.${rule}`}>
          <Toggle
            id={`${group}.${rule}`}
            isSelected={(settings[group] as Record<string, boolean>)[rule] ?? true}
            onChange={(on) => {
              save(rule, on);
            }}
            testId={`${group}-${rule}`}
          />
        </Setting>
      ))}
    </>
  );
}

/** Whether the installed app looks for a new version after the start; applies at the next start. */
function CheckUpdatesToggle() {
  const { t } = useTranslation();
  const { value: app, setValue: setApp, placeholder, failed } = useLoaded(readApp, 'the update switch');
  if (!app) return failed ? placeholder : <LoadingControl />;
  return (
    <Toggle
      id="checkUpdates"
      isSelected={app.checkUpdates}
      onChange={(next) => {
        setApp({ ...app, checkUpdates: next });
        void platform()
          .settings.setApp({ key: 'checkUpdates', value: next })
          .then(setApp, (error: unknown) => {
            setApp(app);
            showFailure(error, t);
          });
      }}
      testId="settings-check-updates"
    />
  );
}

/**
 * The overview of the shortcuts (2026-11-07), read-only, grouped by where they are used, the most used first, all
 * from the command register (A2); the field above filters by name, search words and key.
 */
function ShortcutsSection() {
  const { t } = useTranslation();
  const [filter, setFilter] = useState('');
  const navigation = useStudio((s) => s.navigation);
  // Opened before any 3D view read the settings (start page), the store still has the default navigation.
  useEffect(() => {
    readApp().then(
      (app) => {
        useStudio.setState({ navigation: app.navigation });
      },
      (error: unknown) => {
        console.warn('PartBuddy: reading the navigation for the shortcuts failed', error);
      },
    );
  }, []);
  const rows =useMemo(() => filterShortcuts(filter, (name, options) => (options ? t(name, options) : t(name)), navigation), [filter, t, navigation]);
  // Among the settings search's results only the rows found show; the overview's own filter is not needed there.
  const searched = useContext(SettingsFilter) !== null;
  return (
    <>
      {searched ? null : (
        <SearchField
          aria-label={t('settings.keys.filter')}
          value={filter}
          onChange={setFilter}
          placeholder={t('settings.keys.filterPlaceholder')}
          clearLabel={t('settings.search.clear')}
          className="w-search"
          inputTestId="shortcuts-filter"
        />
      )}
      {rows.length === 0 ? (
        <p className="px-1 text-md text-text-muted" role="status" data-testid="shortcuts-empty">
          {t('settings.keys.noMatch')}
        </p>
      ) : null}
      {COMMAND_GROUPS.filter((group) => rows.some((row) => row.group === group)).map((group) => (
        <Group key={group} id={`keys.${group}`}>
          {rows
            .filter((shortcut) => shortcut.group === group)
            .map((shortcut) => (
              <Setting key={shortcut.id} id={`key.${shortcut.id}`}>
                <span className="flex items-center gap-2 text-sm text-text-muted" data-testid={`shortcut-${shortcut.id}`}>
                  {shownKeys(shortcut, navigation).map((combo, index) => (
                    <span key={combo.join('+')} className="inline-flex items-center gap-2">
                      {index > 0 ? t('settings.keys.or') : null}
                      <KeyHint keys={combo} size="md" />
                    </span>
                  ))}
                </span>
              </Setting>
            ))}
        </Group>
      ))}
    </>
  );
}

/** The update state of the main process, followed live; null while it is read. */
function useUpdateState() {
  const [state, setState] = useState<UpdateState | null>(null);
  useEffect(() => {
    let live = true;
    const api = platform().updates;
    api.state().then(
      (current) => {
        if (live) setState(current);
      },
      (error: unknown) => {
        console.warn('PartBuddy: reading the update state failed', error);
        if (live) setState({ state: 'error' });
      },
    );
    const off = api.onState(setState);
    return () => {
      live = false;
      off();
    };
  }, []);
  return [state, setState] as const;
}

/** Updates through GitHub releases (B10): look now, download, restart and install. */
function UpdatesBlock({ state, setState }: { state: UpdateState | null; setState: (state: UpdateState) => void }) {
  const { t } = useTranslation();
  if (!state) return <LoadingControl />;
  const api = platform().updates;
  const run = (action: Promise<unknown>) => {
    action.catch((error: unknown) => {
      showFailure(error, t);
    });
  };
  return (
    // Without updates the sentence is the row's only help: muted and close under the name like the other help texts.
    <div className={`flex flex-wrap items-center gap-3 ${state.state === 'unavailable' ? '-mt-2' : ''}`} data-testid="updates" data-state={state.state}>
      <p className={`flex-1 text-sm tabular-nums ${state.state === 'unavailable' ? 'text-text-muted' : 'text-text'}`} role="status">
        {state.state === 'available' || state.state === 'ready' || state.state === 'current'
          ? t(`updates.state.${state.state}`, { version: state.version })
          : state.state === 'downloading'
            ? t('updates.state.downloading', { percent: state.percent })
            : t(`updates.state.${state.state}`)}
      </p>
      {state.state === 'available' ? (
        <Button variant="primary" onPress={() => run(api.download())} data-testid="updates-download">
          {t('updates.download')}
        </Button>
      ) : state.state === 'ready' ? (
        <Button variant="primary" onPress={() => run(api.install())} data-testid="updates-install">
          {t('updates.install')}
        </Button>
      ) : state.state !== 'unavailable' ? (
        <Button isPending={state.state === 'checking' || state.state === 'downloading'} onPress={() => run(api.check().then(setState))} data-testid="updates-check">
          {t('updates.check')}
        </Button>
      ) : null}
    </div>
  );
}

const readAppInfo = () => platform().appInfo();

/** The version, and a button that copies it with the system for a problem report. */
function VersionLine({ app }: { app: AppInfo | null }) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => {
      setCopied(false);
    }, 1500);
    return () => {
      clearTimeout(timer);
    };
  }, [copied]);
  const version = t('settings.about.version', { version: app?.version ?? '…' });
  return (
    <p className="-mt-4 flex items-center gap-1 text-md text-text-muted tabular-nums">
      <span data-testid="settings-version">{version}</span>
      {app ? (
        <IconButton
          label={copied ? t('assistant.message.copied') : t('settings.about.copyVersion')}
          onPress={() => {
            navigator.clipboard.writeText(`${app.name} ${app.version} (${app.platform})`).then(
              () => {
                setCopied(true);
              },
              (error: unknown) => {
                console.warn('PartBuddy: copying the version failed', error);
                useStudio.getState().setNotice({ tone: 'danger', text: t('assistant.message.copyFailed') });
              },
            );
          }}
          data-testid="settings-version-copy"
        >
          {copied ? <IconCheck className="size-icon-sm text-success" aria-hidden /> : <IconCopy className="size-icon-sm" aria-hidden />}
        </IconButton>
      ) : null}
    </p>
  );
}

function AboutSection({ done, updates, setUpdates }: { done: () => void; updates: UpdateState | null; setUpdates: (state: UpdateState) => void }) {
  const { t } = useTranslation();
  const { value: app } = useLoaded<AppInfo>(readAppInfo, 'the app version');
  const filter = useContext(SettingsFilter);
  const link = `inline-flex min-h-control-sm items-center gap-2 text-sm ${linkClass}`;
  return (
    <>
      {filter ? null : <VersionLine app={app} />}
      <Group id="app">
        {/* A build without updates says only that; how the installed app updates would contradict it (SH-347). */}
        <Setting id="updates" layout="block" hint={updates?.state !== 'unavailable'}>
          <UpdatesBlock state={updates} setState={setUpdates} />
        </Setting>
        {/* A build that never updates itself has nothing to switch (SH-347). */}
        {updates?.state === 'unavailable' ? null : (
          <Setting id="checkUpdates">
            <CheckUpdatesToggle />
          </Setting>
        )}
        <Setting id="licence" layout="block">
          <div className="flex flex-wrap gap-x-5 gap-y-1">
            <a href={DONATE} target="_blank" rel="noreferrer" className={link} data-testid="settings-sponsor">
              <IconHeart className="size-icon-sm" aria-hidden />
              {t('settings.about.sponsor')}
            </a>
            <a href={SOURCE} target="_blank" rel="noreferrer" className={link}>
              <IconBrandGithub className="size-icon-sm" aria-hidden />
              {t('settings.about.source')}
            </a>
            <a href={LICENCE} target="_blank" rel="noreferrer" className={link}>
              <IconFileText className="size-icon-sm" aria-hidden />
              {t('settings.about.licenceLink')}
            </a>
          </div>
        </Setting>
      </Group>
      <Group id="help">
        <Setting id="log">
          <Button
            onPress={() => {
              void platform()
                .settings.revealLog()
                .catch((error: unknown) => {
                  showFailure(error, t);
                });
            }}
            data-testid="settings-reveal-log"
          >
            <IconFolderSearch className="size-icon-sm" aria-hidden />
            {t(revealKey)}
          </Button>
        </Setting>
        <Setting id="resetAll">
          <ResetButton section="all" done={done} label={t('settings.reset.all')} />
        </Setting>
      </Group>
    </>
  );
}

/**
 * Printer and material (A17): what is in use and the profiles from the editor, then the extra checks; a link to
 * printers or materials opens the right tab.
 */
function PrintSection() {
  const { t } = useTranslation();
  return (
    <>
      <PrintProfilesEditor
        after={
          <Group id="checks" hint={t('settings.checksHint')}>
            <PrintRuleSettings group="hints" />
          </Group>
        }
      />
    </>
  );
}

/** SolidCraft: which program runs and its version; when none is found, where to get it (audit SH-257). */
function SolidCraftSection() {
  const { t } = useTranslation();
  const [info, setInfo] = useState<EngineInfo | null>(null);
  return (
    <Group id="program">
      <Setting id="engine" layout="block">
        <EnginePanel onInfo={setInfo} />
        {info && !info.path ? (
          <a href={`${SOLIDCRAFT_RELEASE}${info.recommended}`} target="_blank" rel="noreferrer" className={`inline-flex min-h-control-sm items-center self-start text-sm ${linkClass}`} data-testid="settings-solidcraft-download">
            {t('firstStart.download', { version: info.recommended })}
          </a>
        ) : null}
      </Setting>
    </Group>
  );
}

/**
 * Search results across every section: the rows found with their controls, so a hit is changed right here (click
 * dummy), grouped as in their sections and named with them; Enter in the field opens the first in its section.
 */
function SearchResults({ results, query, clear, listRef, body }: { results: SettingEntry[]; query: string; clear: () => void; listRef: RefObject<HTMLDivElement | null>; body: (id: SettingsSection) => ReactNode }) {
  const { t } = useTranslation();
  const filter = useMemo(() => ({ ids: new Set(results.map((entry) => entry.id)), query }), [results, query]);
  if (results.length === 0) {
    return (
      <div className="flex min-w-0 flex-1" role="status">
        <EmptyState
          icon={<IconSearch className="size-control-md" stroke={1.5} aria-hidden />}
          title={t('settings.search.empty', { query })}
          body={t('settings.search.emptyHint')}
          action={<Button onPress={clear}>{t('settings.search.clear')}</Button>}
          testId="settings-search-empty"
        />
      </div>
    );
  }
  const first = results[0];
  return (
    <div ref={listRef} className="flex min-h-0 min-w-0 flex-1 flex-col gap-6 overflow-y-auto px-6 py-5" data-testid="settings-search-results">
      <div className="flex flex-col gap-hairline">
        <h2 className="text-xl font-semibold text-text">{t('settings.search.results')}</h2>
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-text-muted" role="status">
          {t('settings.search.count', { count: results.length })}
          {/* Enter in the field opens the first in its section (audit SH-163). */}
          {first ? (
            <span className="inline-flex items-center gap-1">
              <KeyHint keys={['enter']} />
              {t('settings.search.enterHint', { name: t(first.label) })}
            </span>
          ) : null}
        </p>
      </div>
      <SettingsFilter.Provider value={filter}>
        {/* Sections in the order of their best hit, so the first shown is the one Enter opens. */}
        {[...new Set(results.map((entry) => entry.section))].map((id) => (
          <div key={id} className="contents" data-section={id}>
            {body(id)}
          </div>
        ))}
      </SettingsFilter.Provider>
    </div>
  );
}

/**
 * The settings after the target picture (UI 2027, A14): a search over every option in the head, sections on the
 * left, each with its options as rows in cards and its reset last. Ctrl+, opens them, Esc closes them, the arrow
 * keys move through the sections. Any place of the app opens an option directly with
 * `setSettingsSection(section, optionId)`.
 */
export function SettingsDialog() {
  const { t } = useTranslation();
  const section = useStudio((s) => s.settingsSection);
  const option = useStudio((s) => s.settingsOption);
  const setSection = useStudio((s) => s.setSettingsSection);
  const setProfilesTab = useStudio((s) => s.setProfilesTab);
  const [query, setQuery] = useState('');
  // Raised by a reset: the sections mount again and read the values afresh.
  const [revision, setRevision] = useState(0);
  const reload = () => {
    setRevision((value) => value + 1);
  };
  const listRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const [updates, setUpdates] = useUpdateState();
  // A build without updates shows no update switch, so the search does not offer it either (SH-347).
  const results = useMemo(() => searchSettings(query, (key, values = {}) => t(key, values)).filter((entry) => entry.id !== 'checkUpdates' || updates?.state !== 'unavailable'), [query, t, updates]);
  const close = () => {
    setQuery('');
    setSection(null);
  };

  // "?" outside a text field lists the shortcuts (usability U-20), as in Gmail, GitHub and Linear.
  useCommand('app.shortcuts', () => {
    setSection('shortcuts');
  });
  useCommand('app.settings', () => {
    if (useStudio.getState().settingsSection === null) setSection('general');
  });
  // Each section from the command search (A8).
  useCommand('settings.solidcraft', () => {
    setSection('solidcraft');
  });
  useCommand('settings.assistant', () => {
    setSection('assistant');
  });
  useCommand('settings.print', () => {
    setSection('print');
  });
  useCommand('settings.viewport', () => {
    setSection('viewport');
  });
  useCommand('settings.about', () => {
    setSection('about');
  });

  useEffect(() => {
    if (option === 'printers') setProfilesTab('printer');
    if (option === 'materials' || option === 'tolerance') setProfilesTab('material');
  }, [option, setProfilesTab]);

  const open = (entry: SettingEntry) => {
    setQuery('');
    setSection(entry.section, entry.id);
  };
  const searching = query.trim() !== '';
  /** What a section holds: in its tab, and the rows found among the search results. */
  const body = (id: SettingsSection): ReactNode => {
    switch (id) {
      case 'general':
        return <GeneralSection />;
      case 'assistant':
        return (
          <>
            <Group id="route">
              <Setting id="assistant" layout="block">
                <AssistantChoice />
              </Setting>
            </Group>
            <Group id="work">
              <Setting id="research">
                <ResearchToggle />
              </Setting>
            </Group>
            {/* The rules' own explanation (chat wishes go first, named sizes are exact) heads the group (audit SH-285). */}
            <Group id="rules" hint={t('print.design.hint')}>
              <PrintRuleSettings group="design" />
            </Group>
          </>
        );
      case 'print':
        return <PrintSection />;
      case 'viewport':
        return <ViewportSection />;
      case 'solidcraft':
        return <SolidCraftSection />;
      case 'shortcuts':
        return <ShortcutsSection />;
      case 'about':
        return <AboutSection done={reload} updates={updates} setUpdates={setUpdates} />;
    }
  };

  return (
    <Dialog
      isOpen={section !== null}
      onClose={close}
      size="settings"
      // Its height is fixed, so it sits in the middle of the window without jumping (Manuel, 12.12.2026).
      centered
      title={t('settings.title')}
      className="h-dialog-settings-height max-h-dialog-max"
      bodyClassName="flex p-0"
      testId="settings-dialog"
      headExtra={
        <SearchField
          aria-label={t('settings.search.label')}
          value={query}
          onChange={setQuery}
          onSubmit={() => {
            const first = results[0];
            if (first) open(first);
          }}
          onKeyDown={(event) => {
            // Down moves into the results; Esc stays with the field (it clears it first).
            if (event.key === 'ArrowDown' && searching) listRef.current?.querySelector<HTMLElement>(FOCUSABLE)?.focus();
            else if (event.key !== 'Escape' || query === '') event.continuePropagation();
          }}
          placeholder={t('settings.search.placeholder')}
          clearLabel={t('settings.search.clear')}
          clearCommand="settings.searchClear"
          inputRef={searchRef}
          className="mr-2 w-search"
          inputTestId="settings-search"
        />
      }
    >
      <div
        className="flex min-h-0 flex-1"
        onKeyDown={(event) => {
          // Ctrl+F anywhere in the settings goes to their search (audit SH-159); the command search keeps Ctrl+K.
          if (event.key.toLowerCase() === 'f' && (event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey) {
            event.preventDefault();
            searchRef.current?.focus();
            searchRef.current?.select();
          }
        }}
      >
        <Tabs
          orientation="vertical"
          selectedKey={section ?? 'general'}
          onSelectionChange={(key) => {
            // The profiles open at the printer, as from the material menu.
            if (key === 'print') setProfilesTab('printer');
            setQuery('');
            setSection(key as SettingsSection);
          }}
          // The results sit beside the tabs: React Aria renders the children of Tabs once more to collect the tabs.
          className={searching ? 'flex min-h-0 shrink-0' : 'flex min-h-0 flex-1'}
        >
          <TabList aria-label={t('settings.title')} className={`w-settings-nav shrink-0 border-r border-border bg-surface-sunken p-2 ${tabListClass('vertical')}`}>
            {SECTIONS.map(({ id, icon: Glyph }) => (
              // While searching no section is marked: the results come from all of them (audit N-04).
              <Tab key={id} id={id} className={tabClass('vertical', !searching)} data-testid={`settings-${id}`}>
                <Glyph className="size-icon shrink-0" aria-hidden />
                {t(`settings.section.${id}`)}
              </Tab>
            ))}
          </TabList>
          <div key={revision} className={searching ? 'hidden' : 'flex min-w-0 flex-1'}>
            <Section id="general" reset={reload} empty={searching} testId="settings-general-panel">
              {body('general')}
            </Section>
            <Section id="assistant" reset={reload} empty={searching} testId="settings-assistant-panel">
              {body('assistant')}
            </Section>
            <Section id="print" reset={reload} empty={searching} testId="print-profiles">
              {body('print')}
            </Section>
            <Section id="viewport" reset={reload} empty={searching} testId="settings-viewport-panel">
              {body('viewport')}
            </Section>
            <Section id="solidcraft" reset={reload} empty={searching} testId="solidcraft-engine">
              {body('solidcraft')}
            </Section>
            <Section id="shortcuts" empty={searching} testId="settings-shortcuts-panel">
              {body('shortcuts')}
            </Section>
            <Section id="about" empty={searching} testId="settings-about-panel">
              {body('about')}
            </Section>
          </div>
        </Tabs>
        {searching ? (
          <SearchResults
            results={results}
            query={query.trim()}
            body={body}
            clear={() => {
              setQuery('');
            }}
            listRef={listRef}
          />
        ) : null}
      </div>
    </Dialog>
  );
}
