import { IconAlertCircle, IconExternalLink, IconMathFunction, IconSparkles, IconStarFilled, IconVariable } from '@tabler/icons-react';
import { Fragment, useEffect, useId, useRef, useState } from 'react';
import i18next from 'i18next';
import { useTranslation } from 'react-i18next';

import type { DesignParameter } from '../../../shared/contract';
import { fieldKeysText } from '../commands/registry';
import { selectedStatus, useAssistant } from '../assistant/store';
import { platform } from '../platform';
import { useStudio } from '../state/store';
import { parseLength } from '../viewer/lengthInput';
import { LooseDimensions } from '../viewer/Dimensions';
import { fitMarkOf, isAssumed } from '../../../shared/designFit';
import { rangeOf } from '../../../shared/parameterGroup';
import { commentText, groupParameters, labelOf, sourceOf } from './parameterRange';
import { TreeEmpty, TreeExtra, TreeFolder, TreeItem, TreeSection } from './Tree';
import { TextField } from '../ui/Field';
import { Slider } from '../ui/Choice';
import { failureNotice, rawMessage } from '../ui/failure';
import { EmptyState, ErrorState, Skeleton } from '../ui/Feedback';
import { Button, iconButtonClass } from '../ui/Button';

const PREVIEW_DELAY_MS = 250;

// Values in the interface's own decimal mark (audit B-09); parseLength takes comma and point alike.
const format = (value: number) => new Intl.NumberFormat(i18next.language, { maximumFractionDigits: 4, useGrouping: false }).format(value);

/** The unit a row shows after its value, as in the target picture ("80 mm"): ° for an angle, nothing for a text. */
const unitOf = (parameter: DesignParameter) => (parameter.unit === 'text' ? '' : parameter.unit === 'deg' ? '°' : parameter.unit);
/** The unit with the room before it that a row shows; an angle's ° sits on the number. */
const suffixOf = (parameter: DesignParameter) => (parameter.unit === 'deg' ? '°' : unitOf(parameter) ? ` ${unitOf(parameter)}` : '');
/**
 * As wide as the widest value with its unit (tabular figures are 1ch each), so the labels get the rest (decided
 * 2026-11-14): at least room for four figures and "mm", so the field typed into fits too and the row does not jump,
 * at most eleven; a longer computed value is cut and shows in full on hover. Frame and padding are the extra rem.
 */
const valueWidth = (values: readonly DesignParameter[]) =>
  `calc(${String(Math.min(11, Math.max(7, ...values.map((parameter) => format(parameter.value).length + suffixOf(parameter).length))))}ch + 1rem)`;

/** One parameter: a field for a plain length, the formula as text otherwise. */
function ParameterRow({ parameter, body, busy, level, width }: { parameter: DesignParameter; body: string | null; busy: boolean; level: number; width: string }) {
  const { t } = useTranslation();
  const setGhost = useStudio((s) => s.setParameterGhost);
  const setNotice = useStudio((s) => s.setNotice);
  // The typed text while the user edits; null shows SolidCraft's current value, so a change by the
  // assistant or by undo appears at once.
  const [draft, setDraft] = useState<string | null>(null);
  // The latest trial: the text it was made for and SolidCraft's refusal, if any.
  const [trial, setTrial] = useState<{ text: string; error: string | null } | null>(null);
  const latest = useRef(0);

  const editing = draft !== null;
  const text = draft ?? format(parameter.value);
  const value = parseLength(text);
  const valid = Number.isFinite(value) && value > 0;
  const changed = editing && valid && Math.abs(value - parameter.value) > 1e-9;
  const problem = changed && trial?.text === text ? trial.error : null;
  const range = rangeOf(parameter.comment);
  const outside = valid && range !== null && (value < range.min || value > range.max) ? range : null;

  // Typing tries the value in SolidCraft: the ghost shows the part, a refusal shows why.
  useEffect(() => {
    if (!changed || busy) {
      // Back at the value it has: the preview of another one goes.
      if (editing && !busy) setGhost(null);
      return;
    }
    const id = ++latest.current;
    const tried = text;
    const timer = setTimeout(() => {
      void platform()
        .design.probeParameter(parameter.name, value, body)
        .then((result) => {
          if (latest.current !== id) return;
          setGhost(result.ok ? result.preview : null);
          if (!result.ok) console.warn('PartBuddy: SolidCraft refused the value', result.error);
          setTrial({ text: tried, error: result.ok ? null : result.error });
        })
        .catch((error: unknown) => {
          if (latest.current === id) setTrial({ text: tried, error: (error as Error).message.slice(0, 200) });
        });
    }, PREVIEW_DELAY_MS);
    return () => {
      clearTimeout(timer);
      // An answer still on its way is for a value no longer in the field.
      latest.current += 1;
    };
  }, [editing, changed, busy, text, value, parameter.name, body, setGhost]);

  const reset = () => {
    latest.current++;
    setDraft(null);
    setTrial(null);
    setGhost(null);
  };

  const applyValue = (next: number) => {
    reset();
    void platform()
      .design.applyDimension({ parameter: parameter.name, value: next, factor: 1, label: labelOf(parameter.comment) || parameter.name })
      .catch((error: unknown) => {
        setNotice(failureNotice(error, t));
      });
  };
  const apply = () => {
    if (changed && problem === null && !busy) applyValue(value);
  };

  const note = commentText(parameter.comment);
  // The plain label ("Ultrawide-Höhe"); the name formulas use shows on hover (decided 2026-11-14).
  const label = labelOf(parameter.comment) || parameter.name;
  const source = sourceOf(parameter.comment);
  const invalid = editing && !valid ? t('parameters.invalid') : null;
  // SolidCraft's refusal is English and technical: the row says what it means, the console keeps the text (audit SH-460).
  const hint = (problem === null ? null : t('parameters.refused')) ?? invalid ?? (outside ? t('parameters.outside', { min: format(outside.min), max: format(outside.max) }) : null);
  const box = useRef<HTMLDivElement>(null);
  const hintId = useId();
  const start = () => {
    if (parameter.editable && !busy && !editing) setDraft(format(parameter.value));
  };
  const back = () => {
    box.current?.querySelector<HTMLElement>('[role="treeitem"]')?.focus();
  };
  // Comment, name, range and formula show in the row's tooltip, on hover and on focus; the row stays one line (Label · Value · Unit).
  const tip = [note, label === parameter.name ? null : t('parameters.formulaName', { name: parameter.name }), isAssumed(parameter.comment) ? t('parameters.assumedHint') : null, fitMarkOf(parameter.comment) ? t('parameters.fitted') : null, range ? t('parameters.range', { min: format(range.min), max: format(range.max), unit: parameter.unit }) : null, parameter.editable ? null : `= ${parameter.expression}`, parameter.editable ? null : t('parameters.formulaHint')]
    .filter(Boolean)
    .join('\n');

  return (
    <div ref={box}>
      <TreeItem
        id={`parameter:${parameter.name}`}
        selected={editing}
        onOpen={start}
        onEnter={start}
        onRename={start}
        testId="parameter"
        data={{ name: parameter.name }}
        level={level}
        tip={editing ? null : tip}
      >
        {/* Name left, value right, as in the target picture and the click dummy: the name gets the room. */}
        <span className="min-w-0 flex-1 truncate">
          {parameter.favorite ? <span className="sr-only">{`${t('parameters.favorite')} `}</span> : null}
          {label}
        </span>
        {/* Marks in the right column, before the value: a favourite, a formula (audit SH-450, SH-451). */}
        {parameter.favorite ? <IconStarFilled className="size-icon-sm shrink-0 text-warning" aria-hidden /> : null}
        {isAssumed(parameter.comment) ? (
          <span className="shrink-0 rounded-sm border border-warning-border bg-warning-subtle px-1 text-xs text-warning" data-testid="parameter-assumed">
            {t('parameters.assumed')}
          </span>
        ) : null}
        {source ? (
          <a
            href={source.url}
            target="_blank"
            rel="noreferrer"
            aria-label={t('parameters.source', { host: source.host })}
            // Opening the source is not opening the value.
            onDoubleClick={(event) => {
              event.stopPropagation();
            }}
            className={iconButtonClass('sm')}
            data-testid="parameter-source"
          >
            <IconExternalLink className="size-icon-sm" aria-hidden />
          </a>
        ) : null}
        {parameter.editable ? null : <IconMathFunction className="size-icon-sm shrink-0 text-text-subtle" aria-hidden />}
        {editing ? (
          <TextField
            aria-label={t('parameters.changeIn', { name: label, unit: parameter.unit })}
            value={text}
            onChange={setDraft}
            inputMode="decimal"
            isDisabled={busy}
            isInvalid={!valid || problem !== null}
            {...(parameter.error || hint ? { 'aria-describedby': hintId } : {})}
            size="sm"
            {...(unitOf(parameter) ? { unit: unitOf(parameter) } : { numeric: true })}
            inputClassName="pl-1!"
            className="shrink-0 font-normal"
            style={{ width }}
            testId="parameter-field"
            // a double click or F2 opens the value to type into, as in a CAD parameter table
            autoFocus
            onFocus={(event) => {
              event.target.select();
            }}
            onKeyDown={(event) => {
                event.stopPropagation();
                if (event.key === 'Enter') {
                  event.preventDefault();
                  // A refused value keeps the field: moving focus into the row would leave the edit open (audit B-11).
                  if (!valid || problem !== null) return;
                  if (changed) apply();
                  else reset();
                  back();
                } else if (event.key === 'Escape') {
                  event.preventDefault();
                  reset();
                  back();
                }
              }}
              onBlur={(event) => {
                // The slider of a favourite belongs to the edit; leaving the row ends it.
                if (box.current?.contains(event.relatedTarget)) return;
                // Leaving with a refused value says it was dropped and which value stays (audit B-11).
                if (!valid || problem !== null) setNotice({ tone: 'danger', text: t('parameters.discarded', { value: text, kept: format(parameter.value) }) });
                reset();
              }}
          />
        ) : (
          // A value to set looks like a quiet field on hover (audit SH-449) and opens with a click; a formula is text.
          <span
            // As wide as its value at rest, so the name keeps the room; the field typed into gets the column's width.
            // Tabular digits on the value only: in a label Inter's tabular hyphen opens gaps ("Schraubdom - Durchmesser", B8).
            className={`-mr-1 max-w-1/2 shrink-0 truncate rounded-md border border-transparent px-1 text-right whitespace-nowrap tabular-nums ${parameter.error ? 'text-danger' : ''} ${
              parameter.editable && !busy ? 'cursor-text group-hover/row:border-border-strong group-hover/row:bg-surface' : parameter.editable ? '' : 'text-text-muted'
            }`}
            onClick={parameter.editable ? start : undefined}
          >
            {format(parameter.value)}
            {suffixOf(parameter)}
          </span>
        )}
      </TreeItem>
      {editing && parameter.favorite && range ? (
        <TreeExtra level={level + 1} indent="text" className="mr-3">
        <Slider
          aria-label={t('parameters.slider', { name: label })}
          value={Math.min(range.max, Math.max(range.min, valid ? value : parameter.value))}
          minValue={range.min}
          maxValue={range.max}
          step={range.max - range.min >= 20 ? 1 : 0.1}
          isDisabled={busy}
          onChange={(next) => {
            setDraft(format(next));
          }}
          onChangeEnd={(next) => {
            if (Math.abs(next - parameter.value) > 1e-9) applyValue(next);
            else reset();
          }}
          testId="parameter-slider"
        />
        </TreeExtra>
      ) : null}
      {parameter.error || hint ? (
        <TreeExtra level={level + 1} indent="text" className={`mr-2 mb-1 flex items-start gap-1 rounded-md px-2 py-1 text-sm ${parameter.error || problem || invalid ? 'bg-danger-subtle text-danger' : 'bg-warning-subtle text-warning'}`}>
          <IconAlertCircle className="mt-hairline size-icon-sm shrink-0" aria-hidden />
          <span id={hintId} role="status">
            {hint ?? parameter.error}
          </span>
        </TreeExtra>
      ) : null}
      {changed && !hint ? (
        <TreeExtra level={level + 1} indent="text" className="mr-2 mb-1 text-sm text-text-muted">
          {t('parameters.enter', fieldKeysText((key, options) => t(key, options)))}
        </TreeExtra>
      ) : null}
    </div>
  );
}

/**
 * The parameters of the design (UI upgrade step 6): the named values the assistant or the user
 * created, favourites first, then in the groups their comments name ("[Monitor] …", decided 2026-11-14), each
 * with its computed values folded away; a design without groups lists them in one, its formulas folded too. A plain length changes in place with a
 * ghost preview like a dimension in the view; a formula stays the designer's intent (ADR 0017).
 */
/** `bare`: the parameters fill a tab of the project panel (UI 2027, A10). */
export function ParametersSection({ bare = false }: { bare?: boolean }) {
  const { t } = useTranslation();
  const model = useStudio((s) => s.model);
  const setGhost = useStudio((s) => s.setParameterGhost);
  const requestAssistant = useStudio((s) => s.requestAssistant);
  // Without SolidCraft a value cannot be set: the rows wait, as they do while the assistant works (usability U-24).
  const connected = useStudio((s) => s.connection.state === 'connected');
  const busy = selectedStatus(useAssistant((s) => s.state)).state === 'busy' || !connected;
  // Dimensions without a place in the view are listed here too, so the section is not empty with them.
  const loose = useStudio((s) => s.marks.some((mark) => mark.geometry === null));
  // The list together with the revision it was read at; another revision shows the last list until the new one arrives.
  const [loaded, setLoaded] = useState<{ documentId: string; list: DesignParameter[] } | null>(null);
  const documentId = model.status === 'ready' ? model.documentId : null;
  const revision = model.status === 'ready' ? `${model.documentId}#${String(model.revision)}` : null;
  const parameters = documentId !== null && loaded?.documentId === documentId ? loaded.list : [];
  const { favorites, groups } = groupParameters(parameters);
  const width = valueWidth([...favorites, ...groups.flatMap((group) => group.values)]);
  const body = model.status === 'ready' ? (model.structure.bodies.find((entry) => entry.visible)?.name ?? null) : null;

  // A design's first list is still on its way: neither "no parameters" nor rows yet (audit SH-445, it flashed).
  const loading = documentId !== null && loaded?.documentId !== documentId;
  // Why the list could not be read (raw, for "Details"); "Try again" reads it once more.
  const [failed, setFailed] = useState<string | null>(null);
  const [reads, setReads] = useState(0);
  useEffect(() => {
    if (revision === null || documentId === null) return;
    let current = true;
    void platform()
      .design.parameters()
      .then((list) => {
        if (!current) return;
        setLoaded({ documentId, list });
        setFailed(null);
      })
      .catch((error: unknown) => {
        console.warn('PartBuddy: reading the parameters failed', error);
        if (!current) return;
        setLoaded({ documentId, list: [] });
        setFailed(rawMessage(error));
      });
    return () => {
      current = false;
    };
  }, [revision, documentId, reads]);

  // No ghost outlives the panel or a new revision.
  useEffect(
    () => () => {
      setGhost(null);
    },
    [revision, setGhost],
  );

  if (revision === null) return null;
  return (
    <TreeSection
      id="section:parameters"
      icon={<IconVariable className="size-icon" aria-hidden />}
      title={t('parameters.titleShort')}
      label={t('parameters.title', { count: parameters.length })}
      count={parameters.length}
      empty={parameters.length === 0 && !loose && !loading && failed === null}
      bare={bare}
      testId="parameters"
    >
      {loading ? (
        <TreeExtra className="mx-3 my-2">
          <Skeleton label={t('parameters.loading')} rows={2} testId="parameters-loading" />
        </TreeExtra>
      ) : failed !== null ? (
        <TreeExtra className="mx-3 my-2">
          <ErrorState
            compact
            text={t('parameters.loadFailed')}
            detail={failed}
            onRetry={() => {
              setReads((count) => count + 1);
            }}
            testId="parameters-load-failed"
          />
        </TreeExtra>
      ) : parameters.length === 0 && bare && !loose ? (
        // The whole tab is empty: the empty state of every tab (A7), with its next step.
        <TreeExtra className="flex flex-1 flex-col justify-center">
          <EmptyState
            icon={<IconVariable className="size-control-md" stroke={1.5} aria-hidden />}
            title={t('parameters.noneShort')}
            body={t('parameters.emptyBody')}
            action={
              <Button size="sm" variant="primary" onPress={() => requestAssistant('parameters')} data-testid="parameters-ask">
                <IconSparkles className="size-icon-sm" aria-hidden />
                {t('parameters.ask')}
              </Button>
            }
          />
        </TreeExtra>
      ) : parameters.length === 0 ? (
        <TreeEmpty
          icon={<IconVariable className="size-icon" aria-hidden />}
          text={t('parameters.noneShort')}
          action={{ label: t('parameters.ask'), icon: <IconSparkles className="size-icon-sm" aria-hidden />, onPress: () => requestAssistant('parameters'), testId: 'parameters-ask' }}
        />
      ) : null}
      {favorites.map((parameter) => (
        <ParameterRow key={parameter.name} parameter={parameter} body={body} busy={busy} width={width} level={2} />
      ))}
      {groups.map((group) => {
        // Without any group the rows stand in the section itself, as before (designs from before 2026-11-14).
        const flat = group.name === null && groups.length === 1;
        const level = flat ? 2 : 3;
        const key = `parameters:${group.name ?? ''}`;
        const rows = (
          <>
            {group.values.map((parameter) => (
              <ParameterRow key={parameter.name} parameter={parameter} body={body} busy={busy} width={width} level={level} />
            ))}
            {group.computed.length > 0 ? (
              <TreeFolder id={`${key}:computed`} title={t('parameters.computed')} count={group.computed.length} level={level} initiallyOpen={false} testId="parameters-computed">
                {group.computed.map((parameter) => (
                  <ParameterRow key={parameter.name} parameter={parameter} body={body} busy={busy} width={width} level={level + 1} />
                ))}
              </TreeFolder>
            ) : null}
          </>
        );
        return flat ? (
          <Fragment key={key}>{rows}</Fragment>
        ) : (
          <TreeFolder key={key} id={key} title={group.name ?? t('parameters.more')} count={group.values.length + group.computed.length} testId="parameters-group">
            {rows}
          </TreeFolder>
        );
      })}
      <LooseDimensions />
    </TreeSection>
  );
}
