import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import type { PrintFinding } from '@partbuddy/geometry';
import { LOCAL_COMMAND_EVENT, type LocalCommand } from '../assistant/localCommand';
import { platform } from '../platform';
import { useFindingText } from '../print/PrintCheckChip';
import { checkNow } from '../print/report';
import { bodyKindOf } from '../shell/bodyKinds';
import { useConvertMesh, useRepairBody } from '../shell/bodyFixes';
import { treeBodies, useStudio, type BodyModel } from '../state/store';
import { requestAction, useActionKinds } from '../viewer/SelectionActions';
import { selectionKind, type Offer, type OfferState } from './offers';
import { runCommand } from './useCommand';

/** Fills the chat's input with a draft for the assistant, from anywhere (the panel listens). */
export const ASK_EVENT = 'partbuddy:ask';

export function askAssistant(text: string): void {
  window.dispatchEvent(new CustomEvent(ASK_EVENT, { detail: text }));
}

const NO_BODIES: BodyModel[] = [];

// The parameters of a revision and the slicers are read once, however many places show offers.
let parametersRead: { at: string; count: Promise<number> } | null = null;
let slicersRead: Promise<{ id: string; name: string } | null> | null = null;

function parameterCount(at: string): Promise<number> {
  if (parametersRead?.at !== at) parametersRead = { at, count: platform().design.parameters().then((list) => list.length) };
  return parametersRead.count;
}

function firstSlicer(): Promise<{ id: string; name: string } | null> {
  slicersRead ??= platform()
    .design.slicers()
    .then((list) => list[0] ?? null)
    .catch(() => {
      slicersRead = null;
      return null;
    });
  return slicersRead;
}

/** What the offers are made from: the open design, the print check, the selection (UI 2027, A9). */
export function useOfferState(suggestion: string | null = null): OfferState & { findingList: readonly PrintFinding[] } {
  const model = useStudio((s) => s.model);
  const homeOpen = useStudio((s) => s.homeOpen);
  const check = checkNow(
    useStudio((s) => s.printCheck),
    model,
    useStudio((s) => s.connection),
  );
  const selection = useStudio((s) => s.selection);
  const selections = useStudio((s) => s.selections);
  const treeSelection = useStudio((s) => s.treeSelection);
  const section = useStudio((s) => s.section !== null);
  const actions = useActionKinds(model.status === 'ready' ? model.bodies : NO_BODIES, selections);
  const structure = model.status === 'ready' ? model.structure : null;
  const bodies = structure ? structure.bodies.filter((body) => body.visible && !structure.standardParts?.includes(body.name)).map((body) => ({ name: body.name, kind: bodyKindOf(body, structure.features) })) : [];
  const imported = bodies.some((body) => body.kind === 'imported');
  const revision = model.status === 'ready' ? `${model.documentId}#${String(model.revision)}` : null;
  // The parameters are read only for an imported part, once per revision.
  const [parameters, setParameters] = useState<{ at: string; count: number } | null>(null);
  useEffect(() => {
    if (!imported || revision === null) return;
    let current = true;
    parameterCount(revision)
      .then((count) => {
        if (current) setParameters({ at: revision, count });
      })
      .catch(() => undefined);
    return () => {
      current = false;
    };
  }, [imported, revision]);
  // Findings hold once measured; green only once all is measured, as at the light (audit X-1).
  const measured = check && !check.measuring ? check.result.status : null;
  const status = measured === 'ready' && (check?.unmeasured?.length ?? 0) > 0 ? null : measured;
  // The slicers are looked for once a part is green.
  const [slicer, setSlicer] = useState<{ id: string; name: string } | null>(null);
  useEffect(() => {
    if (status !== 'ready') return;
    let current = true;
    void firstSlicer().then((found) => {
      if (current) setSlicer(found);
    });
    return () => {
      current = false;
    };
  }, [status]);
  const findings = check?.result.findings ?? [];
  const kind = selectionKind(selection?.kind ?? null, new Set(selections.map((pick) => pick.body)).size, treeBodies(treeSelection).length);
  return {
    bodies,
    open: new Set(findings.flatMap((finding) => (finding.kind === 'open' ? finding.bodies : []))),
    status,
    findings: findings.length,
    findingList: findings,
    parameters: parameters?.at === revision ? parameters.count : null,
    slicer: status === 'ready' ? slicer : null,
    suggestion,
    project: model.status === 'ready' && !homeOpen,
    bodyCount: model.status === 'ready' ? model.bodies.length : 0,
    bought: structure ? structure.bodies.filter((body) => body.visible && structure.placeholders?.includes(body.name)).length : 0,
    selection: kind,
    section,
    actions,
  };
}

/** The words of an offer, as the chat's buttons show them. */
export function useOfferLabel(findings: number): (offer: Offer) => string {
  const { t } = useTranslation();
  return (offer) =>
    offer.kind === 'suggest'
      ? offer.text
      : offer.kind === 'command'
        ? t(`commands.${offer.id}.label`)
        : offer.kind === 'action'
          ? t(`hud.action.${offer.action}`)
          : offer.kind === 'ask'
          ? t(`assistant.context.${offer.ask}`, { count: findings })
          : offer.kind === 'slicer'
            ? t('assistant.context.slicer', { name: offer.name })
            : offer.kind === 'export'
              ? t('assistant.context.export')
              : t(`assistant.context.${offer.kind}`, { name: offer.body });
}

/**
 * Carries out an offer: commands as their key, export through the design actions (a red light asks first), repair
 * and conversion at once; work for the assistant only fills the chat's input. Resolves when it is done.
 */
export function useRunOffer(findingList: readonly PrintFinding[], ask: (text: string) => void = askAssistant): (offer: Offer) => Promise<void> {
  const { t } = useTranslation();
  const findingText = useFindingText();
  const repair = useRepairBody();
  const convert = useConvertMesh();
  return async (offer) => {
    if (offer.kind === 'command') {
      runCommand(offer.id);
      return;
    }
    if (offer.kind === 'action') {
      requestAction(offer.action);
      return;
    }
    if (offer.kind === 'suggest') {
      ask(offer.text);
      return;
    }
    if (offer.kind === 'ask') {
      // The findings in the message itself, so the user sees what is to be fixed (Manuel, 2026-12-04).
      if (offer.ask === 'caseAround') ask(t('assistant.context.caseAroundDraft'));
      else ask(offer.ask === 'parameters' ? t('parameters.askDraft') : [t('assistant.context.fixFindingsDraft'), ...findingList.map((finding) => `- ${findingText(finding)}`)].join('\n'));
      return;
    }
    if (offer.kind === 'slicer' || offer.kind === 'export') {
      const command: LocalCommand = { kind: 'export', format: offer.kind === 'slicer' ? `slicer:${offer.id}` : '3mf' };
      window.dispatchEvent(new CustomEvent(LOCAL_COMMAND_EVENT, { detail: command }));
      return;
    }
    await (offer.kind === 'repair' ? repair(offer.body) : convert(offer.body));
  };
}
