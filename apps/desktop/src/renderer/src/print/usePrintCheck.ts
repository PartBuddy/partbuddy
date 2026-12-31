import { assembledBodies } from '../../../shared/assembly';
import { HINT_RULE, PRINT_HINTS } from '../../../shared/contract';
import { isLogoColourBody, isLogoPartBody } from '../../../shared/drawingPlacement';
import { pocketsAsPrinted, withAssumed, withClearance, withLayerLoads, withMotion, type PrintCheck, type PrintedPocket } from '@partbuddy/geometry';
import { useEffect } from 'react';

import { isAssumed } from '../../../shared/designFit';
import { printValue, restsInPrint } from '../../../shared/printPose';
import { platform } from '../platform';
import { labelOf } from '../shell/parameterRange';
import { useStudio } from '../state/store';
import { checkRequestOf, type CheckRequest, type CheckResponse } from './checkBodies';
import { asPrinted, asShown, builtAsPrinted, printPoses } from './printPose';
import { fitsOf, jointRuns, reachOf, reportOf, sweepInBlocks } from './report';

type Measure = 'clearance' | 'joints' | 'parameters';

/** Quiet time after a revision before the check runs, so a burst of steps is checked once. */
const CHECK_DELAY_MS = 250;

let checker: Worker | null = null;
let checks = 0;

/** The worker of the mesh check, made ahead: loading its code took the first check at the start 0.5–1 s longer. */
function checkWorker(): Worker {
  if (checker) return checker;
  const worker = new Worker(new URL('../workers/printCheck.worker.ts', import.meta.url), { type: 'module' });
  // One that fails before a check waits on it is made again for the next check, which then hears of the failure.
  worker.addEventListener('error', () => {
    if (checker === worker) checker = null;
    worker.terminate();
  });
  checker = worker;
  return worker;
}

/**
 * The mesh check in a worker: in the renderer it held clicks and the 3D view 0.2–1.3 s (docs/ui-2027/viewport.md, Nachtrag
 * Druckprüfung im Worker). `cancel` ends a check still running, so the next revision does not wait behind it.
 */
function checkOffThread(request: Omit<CheckRequest, 'id'>): { done: Promise<Extract<CheckResponse, { ok: true }>>; cancel: () => void } {
  const worker = checkWorker();
  checks += 1;
  const id = checks;
  let running = true;
  const done = new Promise<Extract<CheckResponse, { ok: true }>>((resolve, reject) => {
    worker.onmessage = (event: MessageEvent<CheckResponse>) => {
      const response = event.data;
      if (response.id !== id) return;
      running = false;
      if (response.ok) resolve(response);
      else reject(new Error(response.message));
    };
    worker.onerror = (event) => {
      running = false;
      reject(new Error(`print check worker: ${event.message}`));
    };
  });
  worker.postMessage({ ...request, id });
  return {
    done,
    cancel: () => {
      if (!running || checker !== worker) return;
      checker = null;
      worker.terminate();
      checkWorker();
    },
  };
}

/**
 * Runs the ready-to-print check (M7) after every revision and every change of the printer or the
 * material, without being asked: the practice run showed the check matters most when nobody
 * thinks of it. The result goes to the status bar and, worded, to the assistant's next message.
 */
export function usePrintCheck(): void {
  const model = useStudio((s) => s.model);
  const print = useStudio((s) => s.print);
  const printFaces = useStudio((s) => s.printFaces);
  const assembly = useStudio((s) => s.assembly);
  // "Check again" after a check or a measure that failed (audit DR-062).
  const runs = useStudio((s) => s.printCheckRuns);
  const documentId = useStudio((s) => (s.model.status === 'ready' ? s.model.documentId : null));
  useEffect(() => {
    checkWorker();
  }, []);
  // The findings marked as not applicable, kept with the project: read for each design, then as they change.
  useEffect(() => {
    let live = true;
    const set = useStudio.getState().setAcceptedFindings;
    void platform()
      .print.accepted()
      .then((list) => {
        if (live) set(list);
      })
      .catch((error: unknown) => {
        console.warn('PartBuddy: reading the findings marked as not applicable failed', error);
      });
    const stop = platform().print.onAccepted(set);
    return () => {
      live = false;
      stop();
    };
  }, [documentId]);
  useEffect(() => {
    if (model.status !== 'ready' || !print) {
      useStudio.getState().setPrintCheck(null);
      return;
    }
    // Until the check of this revision and printer is there, the one shown is of something else (audit X-1).
    useStudio.getState().checkPending();
    const run = async () => {
      // Standard parts (B7) are counterparts and are not printed.
      // A body whose part SolidCraft is still building is neither yet; the mirror that follows says which, and the check runs again.
      const standard = new Set([...(model.structure.standardParts ?? []), ...(model.structure.pendingParts ?? [])]);
      // Bodies printed as one piece (a print-in-place hinge) stand on one bed: the first body's name names the group.
      const groupOf = (name: string) => model.structure.printGroups?.find((group) => group.includes(name))?.[0];
      const assembled = assembledBodies(assembly);
      // Checked as they print: every joint as designed, wherever it stands (shared/printPose.ts).
      const poses = printPoses(model.structure.joints);
      const bodies = asPrinted(model.bodies, poses);
      const printed = bodies.filter((body) => !standard.has(body.name)).map((body) => ({ ...body, printFace: printFaces[body.name], group: groupOf(body.name), assembled: assembled.has(body.name) }));
      // The hints the user turned off in the print settings (BC-24), or whose design rule is off for this part, are not looked for.
      const off = PRINT_HINTS.filter((hint) => {
        const rule = HINT_RULE[hint];
        return print.hints?.[hint] === false || (rule !== undefined && !print.design[rule]);
      });
      const profile = { bed: print.printer.bed, nozzle: print.printer.nozzle, layer: print.printer.layer, overhang: print.material.overhang, off };
      // The design hints look at the parts themselves: a logo's colour pieces are inlays, and a logo or text built as a body of
      // its own is lettering, not a part to round.
      const sketchNames = model.structure.sketches.map((sketch) => sketch.name);
      const design = printed.filter((body) => !isLogoColourBody(body.name, sketchNames) && !isLogoPartBody(body.name, sketchNames)).map((body) => body.name);
      // With it come what each closed body costs to print, for the assistant to see what a change saved.
      const job = checkOffThread(checkRequestOf(printed, design, profile, model.structure.features));
      cancel = job.cancel;
      const { result, measures } = await job.done;
      if (stale) return;
      // A value that follows another through a motion link (a gear) is neither swept nor posed on its own: its driver is.
      const driven = (model.structure.joints ?? []).map((joint) => ({ ...joint, values: joint.values.map((value, index) => ({ ...value, index })).filter((value) => !value.follows) })).filter((joint) => joint.values.length > 0);
      const joints = driven.map((joint) => ({ ...joint, values: joint.values.map((value) => ({ ...value, value: printValue(joint, value) })) }));
      const motion = {
        // Named as posed only where it prints that way; a joint whose limits leave out 0 rests at a limit and is not.
        joints: joints.filter((joint) => !restsInPrint(joint)),
        rested: driven.flatMap((joint) => joint.values.flatMap((value) => (Math.abs(value.value - printValue(joint, value)) > 1e-3 ? [{ joint: joint.name, value: value.value, unit: value.unit }] : []))),
      };
      // That a joint stands away from "as designed" needs no measuring, so it shows at once: with a lid closed onto its
      // box SolidCraft's measures took longer than a look at the list (practice run 2026-11-10).
      // A logo's colour pieces sit in the part on purpose; measuring them, SolidCraft took minutes
      // for a logo of many pieces and held up every trial after it.
      const sketches = model.structure.sketches.map((sketch) => sketch.name);
      const parts = printed.filter((body) => !isLogoColourBody(body.name, sketches));
      // One part too: SolidCraft checks its screw holes for a driver's way (2026-12-12).
      const measuring = parts.length >= 1 || joints.length > 0;
      const preliminary = joints.length > 0 ? withMotion(result, { ...motion, stops: [] }) : result;
      useStudio.getState().setPrintCheck({ documentId: model.documentId, revision: model.revision, result: asShown(preliminary, poses), ...(measuring ? { measuring } : {}) });
      // The pockets for bought parts as they lie in the print, for the list of what to put in and when (main/print/insertList.ts).
      let inserts: PrintedPocket[] = [];
      const report = (final: typeof result, pending = false, unmeasured: Measure[] = [], unchecked: string[] = []) => {
        const more = { ...(inserts.length > 0 ? { inserts } : {}), ...(off.length > 0 ? { off } : {}), ...(pending ? { measuring: true } : {}), ...(unmeasured.length > 0 ? { unmeasured } : {}), ...(unchecked.length > 0 ? { unchecked } : {}), ...(measures.problem ? { problem: measures.problem } : {}) };
        void platform()
          .print.reportCheck(reportOf(final, print.printer.nozzle, model.revision, measures.bodies, more))
          // A report the main process does not take would leave the assistant waiting for a check that never comes:
          // the check goes again without the measures, and says why.
          .catch((error: unknown) => platform().print.reportCheck(reportOf(final, print.printer.nozzle, model.revision, [], { ...more, problem: `report refused, sent again without measures: ${String(error)}` })))
          .catch(() => undefined);
      };
      if (!measuring) {
        report(preliminary);
        return;
      }
      // The mesh check goes ahead at once: the assistant reads it with its tool's answer, marked as preliminary.
      report(preliminary, true);
      // What SolidCraft measures exactly. The mesh check shows at once; the light takes the measures
      // when they come, if nothing changed. A measure that fails leaves its findings out.
      // A measure that fails leaves its findings out, and the check says that it does.
      const failed: Measure[] = [];
      // Mesh bodies SolidCraft leaves out of the clearance: named, as nothing is known of them.
      let unchecked: string[] = [];
      const measure = async (): Promise<PrintCheck> => {
        let final = result;
        // Sizes of a joint still marked as assumed (2026-12-31): read first, as they take no measuring.
        const parameters = await platform()
          .design.parameters()
          .catch((error: unknown) => {
            console.warn('PartBuddy: reading the assumed sizes failed', error);
            return null;
          });
        if (parameters) final = withAssumed(final, parameters.filter((parameter) => isAssumed(parameter.comment)).map(({ name, comment, value, unit }) => ({ name, label: labelOf(comment) || name, value, unit })));
        else failed.push('parameters');
        // Several parts (F2): overlaps, gaps under the push fit for this nozzle, and under the print-in-place gap
        // between parts printed as one piece that move.
        const fits = fitsOf(print, model.structure);
        // shortcut: with a print group every pair is measured up to the print-in-place gap, and SolidCraft's answer is cut to 100 near pairs (contract); measure the group's bodies apart when designs with many close parts and a hinge come up.
        // One part too: its screw holes are checked for a driver's way (2026-12-12).
        if (parts.length >= 1) {
          const measured = await platform()
            .design.clearance(
              parts.map((body) => body.name),
              Math.max(fits.push, fits.inPlace?.gap ?? 0, 0),
            )
            .catch((error: unknown) => {
              console.warn('PartBuddy: measuring the clearance between the parts failed', error);
              return null;
            });
          if (measured) final = withClearance(final, measured, fits.push, fits.inPlace);
          // With the measure come the loads PartBuddy wrote down as it built (intent.json): told where they cross the layers (BC-24).
          const { loads, inserts: pockets } = builtAsPrinted(measured ?? {}, poses);
          if (loads && !off.includes('layerLoad')) final = withLayerLoads(final, loads, printed);
          if (pockets) inserts = pocketsAsPrinted(pockets, printed);
          if (!measured || measured.incomplete) failed.push('clearance');
          unchecked = measured?.unchecked ?? [];
        }
        // Parts that move (ADR 0027): every joint value runs from where it prints to its limits, and as far as it can go where it has none.
        if (joints.length > 0) {
          // The box round all bodies only for a distance without a limit: 20 ms for 250 000 triangles.
          const reach = joints.some((joint) => joint.values.some((value) => value.unit === 'mm' && (value.limits ?? [null]).includes(null))) ? reachOf(bodies) : 0;
          const { sweeps, more } = jointRuns(joints, reach);
          if (more) failed.push('joints');
          // SolidCraft takes a limited number of runs per call: block after block.
          const notMeasured = () => {
            if (!failed.includes('joints')) failed.push('joints');
          };
          const stopped = await sweepInBlocks(
            sweeps,
            (block) => platform().design.sweepJoints(block.map(({ joint, index, from, to }) => ({ joint, index, from, to }))),
            notMeasured,
          );
          // A run whose time ran out is no clear way (SolidCraft #36789).
          if (stopped.includes('unmeasured')) notMeasured();
          const stops = sweeps.flatMap((sweep, i) => {
            const stop = stopped[i];
            return stop && stop !== 'unmeasured' ? [{ joint: sweep.name, unit: sweep.unit, to: sweep.to, ...(sweep.free ? { free: true } : {}), ...stop }] : [];
          });
          final = withMotion(final, { ...motion, stops });
        }
        return final;
      };
      // shortcut: a measure overtaken by a newer revision runs on in SolidCraft and is only thrown away here; cancel it there if that ever holds up the next one.
      void measure()
        .catch((error: unknown) => {
          // Whatever went wrong, the light must not stay on "still measuring": nothing measured is said as such.
          console.warn('PartBuddy: measuring clearance and joints failed', error);
          failed.splice(0, failed.length, 'parameters', ...(parts.length >= 2 ? (['clearance'] as const) : []), ...(joints.length > 0 ? (['joints'] as const) : []));
          return preliminary;
        })
        .then((final) => {
          if (stale) return;
          // The light says it too: a measure that failed is no green (audit X-1).
          useStudio.getState().setPrintCheck({ documentId: model.documentId, revision: model.revision, result: asShown(final, poses), ...(failed.length > 0 ? { unmeasured: failed } : {}), ...(unchecked.length > 0 ? { unchecked } : {}) });
          report(final, false, failed, unchecked);
        });
    };
    let idle = 0;
    // After the quiet time the check waits for an idle moment (at most 1 s more): under software GL and load it ran
    // before the 3D view had made its WebGL context, held the view back by its 0.3-1.3 s, and the start page picture
    // then came amid the view's first frames and waited 1-2 s for the GPU (docs/ui-2027/viewport.md, start of the view).
    // Since the check runs in a worker the wait only keeps the copy of the buffers and the worker's CPU out of that start.
    const timer = setTimeout(() => {
      idle = requestIdleCallback(
        () => {
          run().catch((error: unknown) => {
            if (stale) return;
            // A check that throws must not leave the light on "checking" until the next change: not checked, and said so.
            console.warn('PartBuddy: the ready-to-print check failed', error);
            useStudio.getState().setPrintCheck({ documentId: model.documentId, revision: model.revision, result: { status: 'ready', findings: [] }, unmeasured: ['check'] });
          });
        },
        { timeout: 1000 },
      );
    }, CHECK_DELAY_MS);
    let stale = false;
    let cancel: () => void = () => undefined;
    return () => {
      stale = true;
      clearTimeout(timer);
      cancelIdleCallback(idle);
      cancel();
    };
  }, [model, print, printFaces, assembly, runs]);
}
