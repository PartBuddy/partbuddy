import { IconArrowUpRight, IconDownload, IconPrinter, IconSparkles, IconTool, IconTransform } from '@tabler/icons-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button as AriaButton } from 'react-aria-components';
import { platform } from '../platform';
import { useStudio } from '../state/store';
import { checkNow } from '../print/report';
import { useFindingText } from '../print/PrintCheckChip';
import { bodyKindOf } from '../shell/bodyKinds';
import { useConvertMesh, useRepairBody } from '../shell/bodyFixes';
import { pressable } from '../ui/Button';
import { LOCAL_COMMAND_EVENT, type LocalCommand } from './localCommand';
import { contextButtons, type ContextButton } from './contextRules';

const ICONS = { repair: IconTool, convert: IconTransform, ask: IconSparkles, slicer: IconPrinter, export: IconDownload, suggest: IconArrowUpRight } as const;

/**
 * The next steps that help now, above the chat's input (Manuel, 2026-12-04): a mesh to convert, an open part to repair,
 * findings to fix, sizes to name, a green part to print. Work for the assistant only fills the input (`ask`).
 */
export function ContextButtons({ hidden, ask, suggestion }: { hidden: boolean; ask: (text: string) => void; suggestion: string | null }) {
  const { t } = useTranslation();
  const model = useStudio((s) => s.model);
  const check = checkNow(
    useStudio((s) => s.printCheck),
    model,
    useStudio((s) => s.connection),
  );
  const findingText = useFindingText();
  const repair = useRepairBody();
  const convert = useConvertMesh();
  /** The repair or conversion that runs: its button spins, the others wait. */
  const [working, setWorking] = useState<string | null>(null);
  const structure = model.status === 'ready' ? model.structure : null;
  const bodies = structure ? structure.bodies.filter((body) => body.visible && !structure.standardParts?.includes(body.name)).map((body) => ({ name: body.name, kind: bodyKindOf(body, structure.features) })) : [];
  const imported = bodies.some((body) => body.kind === 'imported');
  const revision = model.status === 'ready' ? `${model.documentId}#${String(model.revision)}` : null;
  // The parameters are read only for an imported part, once per revision.
  const [parameters, setParameters] = useState<{ at: string; count: number } | null>(null);
  useEffect(() => {
    if (!imported || revision === null) return;
    let current = true;
    void platform()
      .design.parameters()
      .then((list) => {
        if (current) setParameters({ at: revision, count: list.length });
      })
      .catch(() => undefined);
    return () => {
      current = false;
    };
  }, [imported, revision]);
  // Findings hold once measured; green only once all is measured, as at the light (audit X-1).
  const measured = check && !check.measuring ? check.result.status : null;
  const status = measured === 'ready' && (check?.unmeasured?.length ?? 0) > 0 ? null : measured;
  // The slicers are looked for once a part is green; one installed later shows after a restart of the panel.
  const [slicer, setSlicer] = useState<{ id: string; name: string } | null | undefined>(undefined);
  useEffect(() => {
    if (status !== 'ready' || slicer !== undefined) return;
    void platform()
      .design.slicers()
      .then((list) => {
        setSlicer(list[0] ?? null);
      })
      .catch(() => {
        setSlicer(null);
      });
  }, [status, slicer]);
  const findings = check?.result.findings ?? [];
  const buttons = contextButtons({
    bodies,
    open: new Set(findings.flatMap((finding) => (finding.kind === 'open' ? finding.bodies : []))),
    status,
    findings: findings.length,
    parameters: parameters?.at === revision ? parameters.count : null,
    slicer: slicer ?? null,
    suggestion,
  });
  if (hidden || buttons.length === 0) return null;

  const press = (button: ContextButton) => {
    if (button.kind === 'suggest') {
      ask(button.text);
      return;
    }
    if (button.kind === 'ask') {
      // The findings in the message itself, so the user sees what is to be fixed (Manuel, 2026-12-04).
      ask(button.ask === 'parameters' ? t('parameters.askDraft') : [t('assistant.context.fixFindingsDraft'), ...findings.map((finding) => `- ${findingText(finding)}`)].join('\n'));
      return;
    }
    if (button.kind === 'slicer' || button.kind === 'export') {
      // Through the design actions, so a red or unmeasured light asks first as at the Export button.
      const command: LocalCommand = { kind: 'export', format: button.kind === 'slicer' ? `slicer:${button.id}` : '3mf' };
      window.dispatchEvent(new CustomEvent(LOCAL_COMMAND_EVENT, { detail: command }));
      return;
    }
    setWorking(button.kind);
    void (button.kind === 'repair' ? repair(button.body) : convert(button.body)).finally(() => {
      setWorking(null);
    });
  };
  const label = (button: ContextButton) =>
    button.kind === 'suggest' ? button.text : button.kind === 'ask' ? t(`assistant.context.${button.ask}`, { count: findings.length }) : button.kind === 'slicer' ? t('assistant.context.slicer', { name: button.name }) : button.kind === 'export' ? t('assistant.context.export') : t(`assistant.context.${button.kind}`, { name: button.body });

  return (
    <div className="flex flex-wrap gap-1 px-1" role="group" aria-label={t('assistant.context.title')} data-testid="context-buttons">
      {buttons.map((button) => {
        const Icon = ICONS[button.kind];
        return (
          <AriaButton
            key={button.kind === 'ask' ? button.ask : button.kind}
            isDisabled={working !== null && working !== button.kind}
            isPending={working === button.kind}
            onPress={() => {
              press(button);
            }}
            className={`inline-flex max-w-full min-w-0 items-center gap-1 rounded-full border border-border bg-surface px-2 py-1 text-xs text-text hover:border-border-strong hover:bg-surface-hover pressed:bg-surface-pressed ${pressable}`}
            data-testid={`context-${button.kind === 'ask' ? button.ask : button.kind}`}
          >
            <Icon className={`size-icon-sm shrink-0 ${button.kind === 'ask' || button.kind === 'suggest' ? 'text-accent' : 'text-text-subtle'}`} aria-hidden />
            <span className="truncate">{label(button)}</span>
          </AriaButton>
        );
      })}
    </div>
  );
}
