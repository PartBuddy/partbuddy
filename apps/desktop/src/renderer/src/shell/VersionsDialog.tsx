import { IconAppWindow, IconArrowBackUp, IconBookmark, IconCheck, IconCube, IconDots, IconFileExport, IconFolderPlus, IconGitCompare, IconHistory, IconPencil, IconSparkles, IconZoomScan } from '@tabler/icons-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Header, ListBox, ListBoxItem, ListBoxSection, MenuTrigger, ToggleButton } from 'react-aria-components';

import type { VersionComparison, VersionEntry } from '../../../shared/contract';
import { gramsText } from '../../../shared/mass';
import { beforeProjectSwitch } from '../assistant/useAssistantBridge';
import { relativeTime } from '../home/projectTiles';
import { platform } from '../platform';
import { useStudio } from '../state/store';
import { Button, IconButton } from '../ui/Button';
import { chipToggleClass } from '../ui/Choice';
import { AlertDialog, Dialog } from '../ui/Dialog';
import { failureKind, failureText, rawMessage } from '../ui/failure';
import { Busy, EmptyState, ErrorState, Skeleton } from '../ui/Feedback';
import { FieldMessage, TextField } from '../ui/Field';
import { Menu, MenuItem, MenuPopover } from '../ui/Menu';
import { rowClass, rowIcon, rowTone } from './Tree';
import { changedPlaces } from './versionPlaces';

const volume = (mm3: number, language: string) => new Intl.NumberFormat(language, { maximumFractionDigits: mm3 < 10 ? 1 : 0 }).format(mm3);

/** Why a version was saved, as the symbol in its row: by the user (a milestone), at an export, before the assistant or a restore. */
const REASON_ICON = { manual: IconBookmark, export: IconFileExport, assistant: IconSparkles, restore: IconArrowBackUp, outside: IconAppWindow } as const;

/** How long "Show" keeps the changed faces lit, as the glow after a change, only longer (W6). */
const SHOWN_MS = 6000;

/**
 * One line per body: what changed since the version. A changed, new or moved body has "Show on the model" (W6,
 * SH-143): the dialog closes, the camera frames the places and their faces light up as a step's changes do.
 */
function ChangeList({ comparison, since, onShown }: { comparison: VersionComparison; since: string; onShown: () => void }) {
  const { t, i18n } = useTranslation();
  const bodies = useStudio((s) => (s.model.status === 'ready' ? s.model.bodies : null));
  const setStepHighlight = useStudio((s) => s.setStepHighlight);
  const requestFocus = useStudio((s) => s.requestFocus);
  const show = (change: VersionComparison['bodies'][number]) => {
    const body = bodies?.find((entry) => entry.name === change.body);
    const place = body ? changedPlaces(change, body) : null;
    if (!place) return;
    const highlight = (['added', 'removed'] as const).flatMap((tone) => (place[tone].length > 0 ? [{ body: change.body, faces: place[tone], tone, since }] : []));
    setStepHighlight(highlight);
    requestFocus(place.box, true);
    onShown();
    // shortcut: the light goes out after a while; "until the next click in the view" would need a hook in the viewer.
    window.setTimeout(() => {
      if (useStudio.getState().stepHighlight === highlight) setStepHighlight(null);
    }, SHOWN_MS);
  };
  /** "· printed mass about +10 … +12 g (estimate)", for a change that weighs anything. */
  const mass = (grams: VersionComparison['bodies'][number]['grams']) => {
    const change = grams ? gramsText(grams, i18n.language, true) : '0';
    return change === '0' ? '' : ` · ${t('versions.mass', { change })}`;
  };
  if (comparison.bodies.length === 0) return <p className="text-sm text-text-muted">{t('versions.compareEmpty')}</p>;
  const changes = comparison.bodies.filter((body) => body.status !== 'same');
  const same = comparison.bodies.length - changes.length;
  return (
    <div className="flex flex-col gap-1" data-testid="version-changes">
      {changes.length === 0 ? <p className="text-sm text-text">{t('versions.compareSame')}</p> : null}
      <ul className="flex flex-col">
        {changes.map((body) => (
          <li key={`${body.status}:${body.body}`} className="flex min-h-row items-center gap-3 border-b border-border py-1 text-sm last:border-b-0" data-testid="version-change" data-status={body.status}>
            {/* What changed goes below the name when both do not fit on one line. */}
            <span className="flex min-w-0 flex-1 flex-wrap justify-between gap-x-3">
              <span className="max-w-full truncate font-medium text-text">{body.body}</span>
              <span className={`tabular-nums ${body.status === 'same' ? 'text-text-subtle' : 'text-text-muted'}`}>
                {body.status === 'changed'
                  ? t('versions.changed', { added: volume(body.addedMm3, i18n.language), removed: volume(body.removedMm3, i18n.language), regions: body.regions.length })
                  : body.status === 'moved'
                    ? t('versions.moved', { distance: new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 2 }).format(body.movedMm) })
                    : t(`versions.${body.status}`)}
                {mass(body.grams)}
              </span>
            </span>
            {body.status !== 'removed' && bodies?.some((entry) => entry.name === body.body) ? (
              // Worded as the print check's "Show on the part", so both read as one action (W6 review).
              <Button size="sm" aria-label={`${t('check.show')}: ${body.body}`} onPress={() => show(body)} className="shrink-0" data-testid="version-change-show">
                <IconZoomScan className="size-icon-sm" aria-hidden />
                {t('check.show')}
              </Button>
            ) : null}
          </li>
        ))}
        {same > 0 && changes.length > 0 ? (
          <li className="flex min-h-row items-center text-sm text-text-subtle tabular-nums" data-testid="version-same">
            {t('versions.othersSame', { count: same })}
          </li>
        ) : null}
      </ul>
    </div>
  );
}

/** Names a version in place (P4): an automatic one becomes a milestone that is kept. Escape ends the form, not the dialog (audit SH-151). */
function NameForm({ version, onDone, onCancel }: { version: VersionEntry; onDone: () => void; onCancel: () => void }) {
  const { t } = useTranslation();
  const [value, setValue] = useState(version.reason === 'manual' ? version.label : '');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        if (!value.trim() || saving) return;
        setSaving(true);
        void platform()
          .project.nameVersion(version.id, value)
          .then(onDone)
          .catch((failure: unknown) => {
            setError(failureText(failure, t));
          })
          .finally(() => {
            setSaving(false);
          });
      }}
    >
      <TextField
        label={t('versions.name')}
        value={value}
        onChange={setValue}
        autoFocus
        error={error ?? undefined}
        errorTestId="version-rename-error"
        inputTestId="version-rename-input"
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            event.preventDefault();
            onCancel();
          } else event.continuePropagation();
        }}
      />
      <div className="flex justify-end gap-2">
        <Button size="sm" onPress={onCancel}>
          {t('project.cancel')}
        </Button>
        <Button size="sm" type="submit" variant="primary" isDisabled={value.trim() === ''} disabledReason={t('reasons.nameFirst')} isPending={saving} data-testid="version-rename-save">
          {version.reason === 'manual' ? t('versions.rename') : t('versions.keep')}
        </Button>
      </div>
    </form>
  );
}

/**
 * The chosen version beside the list: its picture, name, why and when it was saved, and what can be done with it.
 * Restore asks first; comparing shows the difference to now below and hides it again; naming and "open as a new
 * project" sit in the "more" menu (audit SH-154). A failure shows here, at the version it belongs to (SH-121).
 */
function VersionDetail({
  version,
  busy,
  error,
  onRestore,
  onAsProject,
  onChanged,
  onClose,
}: {
  version: VersionEntry;
  busy: string | null;
  error: string | null;
  onRestore: () => void;
  onAsProject: () => void;
  onChanged: () => void;
  /** Closes the dialog, so a change shown on the model can be seen. */
  onClose: () => void;
}) {
  const { t, i18n } = useTranslation();
  const [naming, setNaming] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [comparison, setComparison] = useState<VersionComparison | 'loading' | { error: string } | null>(null);
  const restoring = busy === `restore:${version.id}`;
  const opening = busy === `project:${version.id}`;
  const wait = t('reasons.waitForAction');
  const name = version.label || t(`versions.reason.${version.reason}`);
  const when = new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium', timeStyle: 'short' }).format(version.created);
  // The detail is mounted per version: "now" is when it was chosen.
  const [now] = useState(() => Date.now());
  const ago = relativeTime(version.created, now, i18n.language) ?? t('home.justNow');
  const compare = () => {
    setComparison('loading');
    void platform()
      .project.compareVersion(version.id)
      .then(setComparison)
      .catch((failure: unknown) => {
        console.warn('PartBuddy: comparing a version failed', failure);
        setComparison({ error: rawMessage(failure) });
      });
  };
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-4 overflow-y-auto px-5 py-4" data-testid="version-detail" data-reason={version.reason}>
      <div className="flex gap-4">
        <div className="flex size-step-preview shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border bg-surface-sunken">
          {version.preview ? <img src={version.preview} alt="" className="size-full object-contain" draggable={false} /> : <IconCube className="size-control-sm text-text-subtle" stroke={1.25} aria-hidden />}
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          {naming ? (
            <NameForm
              version={version}
              onCancel={() => setNaming(false)}
              onDone={() => {
                setNaming(false);
                onChanged();
              }}
            />
          ) : (
            <>
              <h3 className="text-lg font-semibold break-words text-text" data-testid="version-label">
                {name}
              </h3>
              <p className="text-sm text-text-muted tabular-nums">
                {t(`versions.reason.${version.reason}`)} · {ago}
              </p>
              <p className="text-sm text-text-subtle tabular-nums">{when}</p>
            </>
          )}
        </div>
      </div>
      {naming ? null : (
        <div className="flex flex-wrap items-center gap-2">
          <Button isDisabled={busy !== null && !restoring} disabledReason={wait} isPending={restoring} onPress={() => setConfirming(true)} data-testid="version-restore">
            <IconArrowBackUp className="size-icon-sm" aria-hidden />
            {t('versions.restoreAsk')}
          </Button>
          <Button
            variant="quiet"
            isDisabled={busy !== null}
            disabledReason={wait}
            isPending={comparison === 'loading'}
            onPress={() => {
              if (comparison === null) compare();
              else setComparison(null);
            }}
            aria-expanded={comparison !== null}
            data-testid="version-compare"
          >
            <IconGitCompare className="size-icon-sm" aria-hidden />
            {comparison === null || comparison === 'loading' ? t('versions.compare') : t('versions.compareHide')}
          </Button>
          <MenuTrigger>
            <IconButton label={t('versions.more')} isDisabled={busy !== null && !opening} disabledReason={wait} data-testid="version-more">
              <IconDots className="size-icon-sm" aria-hidden />
            </IconButton>
            <MenuPopover placement="bottom end">
              <Menu aria-label={t('versions.more')}>
                <MenuItem
                  id="name"
                  icon={version.reason === 'manual' ? <IconPencil className="size-icon-sm" aria-hidden /> : <IconBookmark className="size-icon-sm" aria-hidden />}
                  label={version.reason === 'manual' ? t('versions.renameAsk') : t('versions.keepAsk')}
                  hint={version.reason === 'manual' ? undefined : t('versions.keepHint')}
                  onAction={() => setNaming(true)}
                  testId="version-rename"
                />
                <MenuItem id="project" icon={<IconFolderPlus className="size-icon-sm" aria-hidden />} label={t('versions.asProject')} hint={t('versions.asProjectHint')} onAction={onAsProject} testId="version-as-project" />
              </Menu>
            </MenuPopover>
          </MenuTrigger>
          {opening ? <Busy label={t('versions.opening')} /> : null}
        </div>
      )}
      {error ? <ErrorState compact text={error} testId="version-error" /> : null}
      {comparison === null ? null : (
        <section aria-labelledby="version-changes-title" className="flex flex-col gap-2 border-t border-border pt-3">
          <h4 id="version-changes-title" className="text-sm font-semibold text-text">
            {t('versions.changesTitle')}
          </h4>
          {comparison === 'loading' ? (
            <Busy label={t('versions.comparing')} />
          ) : 'error' in comparison ? (
            <ErrorState compact text={failureText(new Error(comparison.error), t, t('versions.compareFailed'))} detail={comparison.error} onRetry={compare} testId="version-compare-failed" />
          ) : (
            <ChangeList comparison={comparison} since={name} onShown={onClose} />
          )}
        </section>
      )}
      <AlertDialog
        isOpen={confirming}
        onClose={() => setConfirming(false)}
        tone="primary"
        title={t('versions.restoreTitle')}
        body={<p>{t('versions.restoreBody', { name })}</p>}
        confirmLabel={t('versions.restore')}
        onConfirm={onRestore}
        testId="version-restore-dialog"
        confirmTestId="version-restore-confirm"
      />
    </div>
  );
}

/**
 * The versions of the open project (plan step B5; UI 2027, A18): save one with a name at the top, the versions below
 * by day in 28 px rows on the left, the chosen one beside them with its picture, restore, compare and more. PartBuddy
 * also saves one at every export and before a request to the assistant. Loading, a failed read, no version yet and a
 * filter without a hit each say so (audit SH-114, SH-123, SH-124).
 */
export function VersionsDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const [versions, setVersions] = useState<VersionEntry[] | null>(null);
  const [label, setLabel] = useState('');
  /** What runs: `save`, `restore:<id>` or `project:<id>`; its button spins, the others wait. */
  const [busy, setBusy] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  /** A failed restore or "open as project", shown at its version. */
  const [actionError, setActionError] = useState<{ id: string; text: string } | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [milestones, setMilestones] = useState(false);
  const [chosen, setChosen] = useState<string | null>(null);

  const shown = useMemo(() => (versions ?? []).filter((entry) => !milestones || entry.reason === 'manual'), [versions, milestones]);
  /** The shown versions under a heading per day, newest first (P4). */
  const days = useMemo(() => {
    const format = new Intl.DateTimeFormat(i18n.language, { dateStyle: 'full' });
    const groups: { day: string; versions: VersionEntry[] }[] = [];
    for (const version of shown) {
      const day = format.format(version.created);
      const last = groups.at(-1);
      if (last?.day === day) last.versions.push(version);
      else groups.push({ day, versions: [version] });
    }
    return groups;
  }, [shown, i18n.language]);
  const current = shown.find((entry) => entry.id === chosen) ?? shown[0] ?? null;
  const time = new Intl.DateTimeFormat(i18n.language, { timeStyle: 'short' });

  const load = useCallback(() => {
    void platform()
      .project.versions()
      .then((list) => {
        setVersions(list);
        setLoadError(null);
      })
      .catch((failure: unknown) => {
        // A failed read is no empty list (audit SH-124): it says so and offers to read again.
        console.warn('PartBuddy: reading the versions failed', failure);
        setLoadError(rawMessage(failure));
      });
  }, []);
  useEffect(() => {
    if (open) load();
  }, [open, load]);
  // Each opening starts at the newest version, as Fusion's or Onshape's history: one chosen before may be long outdated.
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setChosen(null);
      setMilestones(false);
    }
  }

  const save = () => {
    setBusy('save');
    setSaveError(null);
    void platform()
      .project.saveVersion(label)
      .then(() => {
        setLabel('');
        // The new version is the newest: it becomes the chosen one.
        setChosen(null);
        setMilestones(false);
        load();
      })
      .catch((failure: unknown) => {
        setSaveError(failureText(failure, t));
      })
      .finally(() => {
        setBusy(null);
      });
  };
  /** Restores a version or opens it as a project: the assistant's chat is kept first, then the dialog closes with a notice. */
  const leave = (kind: 'restore' | 'project', id: string) => {
    setBusy(`${kind}:${id}`);
    setActionError(null);
    void beforeProjectSwitch()
      .then(() => (kind === 'restore' ? platform().project.restoreVersion(id) : platform().project.versionAsProject(id)))
      .then(() => {
        onClose();
        if (kind === 'project') useStudio.getState().setHomeOpen(false);
        useStudio.getState().setNotice({ tone: 'success', text: t(kind === 'restore' ? 'versions.restored' : 'versions.openedAsProject') });
      })
      .catch((failure: unknown) => {
        setActionError({ id, text: failureText(failure, t) });
      })
      .finally(() => {
        setBusy(null);
      });
  };

  let body;
  if (loadError !== null) {
    body = (
      // Where the empty state stands, as wide as a text column (A18 review).
      <div className="flex min-h-0 flex-1 items-center justify-center p-5">
        <div className="max-w-text-max">
          <ErrorState
            // A locked file here is the project's own: there is no other place to choose, only to close what holds it.
            text={failureKind(loadError) === 'locked' ? `${t('versions.loadFailed')} ${t('versions.loadLocked')}` : failureText(new Error(loadError), t, t('versions.loadFailed'))}
            detail={loadError}
            onRetry={() => {
              setLoadError(null);
              load();
            }}
            testId="versions-load-failed"
          />
        </div>
      </div>
    );
  } else if (versions === null) {
    body = (
      <div className="px-5 py-4">
        <Skeleton label={t('versions.loading')} rows={4} testId="versions-loading" />
      </div>
    );
  } else if (versions.length === 0) {
    body = <EmptyState icon={<IconHistory className="size-control-sm" stroke={1.25} aria-hidden />} title={t('versions.emptyTitle')} body={t('versions.empty')} testId="versions-empty" />;
  } else {
    body = (
      <div className="flex min-h-0 flex-1">
        <div className="flex w-menu-wide shrink-0 flex-col border-r border-border">
          <div className="flex shrink-0 items-center justify-between gap-2 py-2 pr-3 pl-5">
            <span className="text-sm text-text-muted tabular-nums">{t('versions.list', { count: shown.length })}</span>
            <ToggleButton isSelected={milestones} onChange={setMilestones} className={chipToggleClass} data-testid="versions-milestones">
              {milestones ? <IconCheck className="size-icon-sm" aria-hidden /> : null}
              {t('versions.milestonesOnly')}
            </ToggleButton>
          </div>
          {shown.length === 0 ? (
            <div className="flex flex-col items-start gap-2 px-5 py-2" data-testid="versions-no-milestone">
              <p className="text-sm text-text-muted">{t('versions.noMilestone')}</p>
              <Button size="sm" onPress={() => setMilestones(false)}>
                {t('versions.showAll')}
              </Button>
            </div>
          ) : (
            <ListBox
              aria-label={t('versions.list', { count: shown.length })}
              selectionMode="single"
              // The arrow keys choose, as in a file list; the detail follows.
              selectionBehavior="replace"
              disallowEmptySelection
              selectedKeys={current ? [current.id] : []}
              onSelectionChange={(keys) => {
                if (keys === 'all') return;
                const [key] = [...keys];
                if (typeof key === 'string') setChosen(key);
              }}
              className="min-h-0 flex-1 overflow-y-auto pb-2 outline-none"
              data-testid="versions"
            >
              {days.map((group) => (
                <ListBoxSection key={group.day} id={group.day}>
                  <Header className="sticky top-0 z-10 bg-surface-raised px-5 pt-2 pb-1 text-xs font-semibold text-text-muted" data-testid="versions-day">
                    {group.day}
                  </Header>
                  {group.versions.map((version) => {
                    const Icon = REASON_ICON[version.reason];
                    const name = version.label || t(`versions.reason.${version.reason}`);
                    return (
                      <ListBoxItem
                        key={version.id}
                        id={version.id}
                        textValue={name}
                        className={({ isSelected }) => `${rowClass} ${rowTone(isSelected)} mx-2 pl-3 text-text`}
                        data-testid="version"
                        data-reason={version.reason}
                      >
                        <Icon className={rowIcon} aria-hidden />
                        <span className="min-w-0 flex-1 truncate" title={name}>
                          {name}
                        </span>
                        <span className="shrink-0 pr-1 text-sm font-normal text-text-subtle tabular-nums">{time.format(version.created)}</span>
                      </ListBoxItem>
                    );
                  })}
                </ListBoxSection>
              ))}
            </ListBox>
          )}
        </div>
        {current ? (
          <VersionDetail
            key={current.id}
            version={current}
            busy={busy}
            error={actionError?.id === current.id ? actionError.text : null}
            onRestore={() => leave('restore', current.id)}
            onAsProject={() => leave('project', current.id)}
            onChanged={load}
            onClose={onClose}
          />
        ) : (
          <div className="flex-1" />
        )}
      </div>
    );
  }

  return (
    <Dialog
      isOpen={open}
      onClose={onClose}
      size="xl"
      icon={<IconHistory className="size-icon text-text-muted" aria-hidden />}
      title={t('versions.title')}
      testId="versions-dialog"
      className="h-dialog-max"
      bodyClassName="flex flex-col p-0"
    >
      <form
        className="flex shrink-0 flex-col gap-1 border-b border-border px-5 py-3"
        onSubmit={(event) => {
          event.preventDefault();
          if (label.trim() && busy === null) save();
        }}
      >
        <div className="flex items-end gap-2">
          <TextField
            label={t('versions.name')}
            value={label}
            onChange={setLabel}
            placeholder={t('versions.namePlaceholder')}
            // Hint and error stand under the row, not under the field alone, so the button stays level with the field.
            aria-describedby="versions-save-message"
            isInvalid={saveError !== null}
            className="flex-1"
            inputTestId="version-name"
          />
          <Button
            type="submit"
            variant="primary"
            isDisabled={(busy !== null && busy !== 'save') || label.trim() === ''}
            disabledReason={busy !== null ? t('reasons.waitForAction') : t('reasons.nameFirst')}
            isPending={busy === 'save'}
            data-testid="version-save"
          >
            {t('versions.save')}
          </Button>
        </div>
        <div id="versions-save-message">
          <FieldMessage error={saveError ?? undefined} hint={t('versions.hint')} testId="versions-save-message" />
        </div>
      </form>
      {body}
    </Dialog>
  );
}
