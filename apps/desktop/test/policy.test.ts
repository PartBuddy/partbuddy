import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { describe, expect, it } from 'vitest';

import { GateProxy, type ToolCallRecord, type ToolResult, type UpstreamTools } from '../src/main/agents/gateProxy';
import { policyToolSet } from '../src/main/agents/loop';
import { COMMAND_GROUPS, GROUP_EXCEPTIONS, KNOWN_COMMANDS, KNOWN_COMMANDS_VERSION } from '../src/main/agents/knownCommands';
import { CHECKED_WAYS, decide, decideParameterNames, inputProblem, namesToChange, offeredTool, REFUSED_COMMANDS, TOOL_ARGUMENTS } from '../src/main/agents/policy';
import { ASK_TOOL, Questions } from '../src/main/agents/questions';
import { SKILL_NOTE, TOOL_NOTES } from '../src/main/agents/toolNotes';
import { changesDesign } from '../src/main/agents/workLog';
import { JOINT_GUIDANCE } from '../src/main/agents/assemblyTool';
import { MECHANISM_TOOL, withMechanismTool } from '../src/main/agents/mechanismTool';
import { BLOCK_KINDS } from '../src/shared/blocks';
import { TAPPED_FROM, TOGETHER_KEY } from '../src/shared/mechanisms';
import type { AgentEvent } from '../src/shared/contract';

const absolute = (name: string): string => join(tmpdir(), 'PartBuddy', name);
const reasonOf = (name: string, args: Record<string, unknown>): string => {
  const decision = decide(name, args);
  return decision.allow ? 'allowed' : decision.reason;
};
const execute = (command: string, params: Record<string, unknown> = {}) => decide('execute', { command, params });
const step = (command: string, params: Record<string, unknown> = {}) => decide('batch', { commands: [{ command: 'sketch.finish', params: {} }, { command, params }] });

describe('tool policy: forms it cannot read are refused (audit W42, H-30)', () => {
  it('refuses execute and batch named as engine commands, at any depth', () => {
    // Each was allowed before (rc.4 measurement W42 (a)); SolidCraft refuses them itself, the policy no longer relies on it.
    expect(reasonOf('execute', { command: 'execute', params: { command: 'file.export', params: { path: 'x.stl' } } })).toContain('execute is a tool, not an engine command');
    expect(reasonOf('execute', { command: 'batch', params: { commands: [] } })).toContain('batches do not nest');
    expect(reasonOf('batch', { commands: [{ command: 'batch', params: { commands: [{ command: 'file.export' }] } }] })).toContain('batch step 0 (batch): batches do not nest');
    expect(decide('batch', { commands: [{ command: 'execute', params: { command: 'execute', params: { command: 'solid.box' } } }] }).allow).toBe(false);
    expect(decide('batch', { commands: [{ command: 'execute', params: { command: 'Batch', params: {} } }] }).allow).toBe(false);
    // What SolidCraft runs as steps stays allowed.
    expect(decide('batch', { commands: [{ command: 'execute', params: { command: 'solid.box', params: { length: 20 } } }, { command: 'undo' }] })).toEqual({ allow: true });
  });

  it('refuses params and steps given as text or a list, which it would have read as empty', () => {
    // Measured with SolidCraft 0.40.1: a step's params as text is parsed and run; execute's and batch's are refused by schema.
    const hidden = JSON.stringify({ path: absolute('x.svg') });
    expect(reasonOf('execute', { command: 'sketch.insert_svg', params: hidden })).toContain('params as a JSON object');
    expect(decide('execute', { command: 'sketch.insert_svg', params: [hidden] }).allow).toBe(false);
    expect(decide('execute', { command: 'solid.box', params: null }).allow).toBe(false);
    expect(reasonOf('batch', { commands: '[{"command":"file.export","params":{"path":"x.stl"}}]' })).toContain('as a list in commands');
    expect(decide('batch', {}).allow).toBe(false);
    expect(reasonOf('batch', { commands: [{ command: 'sketch.insert_svg', params: hidden }] })).toContain('batch step 0: params must be a JSON object');
    expect(decide('batch', { commands: [{ command: 'execute', params: '{"command":"file.export"}' }] }).allow).toBe(false);
    expect(decide('batch', { commands: [{ command: 'execute', params: { command: 'sketch.insert_svg', params: hidden } }] }).allow).toBe(false);
    expect(decide('batch', { commands: [{ command: 'sketch.finish', params: [] }] }).allow).toBe(false);
    // A step that is no object, names its command other than by text, or carries more than command, id and params.
    expect(decide('batch', { commands: ['file.export'] }).allow).toBe(false);
    expect(decide('batch', { commands: [{ params: {} }] }).allow).toBe(false);
    expect(decide('batch', { commands: [{ command: ['file.export'] }] }).allow).toBe(false);
    expect(decide('batch', { commands: [{ command: { id: 'file.export' }, id: 'sketch.finish' }] }).allow).toBe(false);
    expect(decide('batch', { commands: [{ command: 'sketch.finish', path: 'steps.json' }] }).allow).toBe(false);
    expect(decide('execute', { command: 42, params: {} }).allow).toBe(false);
    expect(decide('execute', {}).allow).toBe(false);
    // The usual forms stay allowed.
    expect(decide('batch', { commands: [{ command: 'sketch.create', params: { plane: 'XY' } }, { command: 'sketch.finish' }, { id: 'solid.extrude', params: { distance: '5 mm' } }] })).toEqual({ allow: true });
    expect(execute('solid.box')).toEqual({ allow: true });
    expect(decide('execute', { command: 'solid.box' })).toEqual({ allow: true });
  });
});

describe('tool policy: command groups are an allow list', () => {
  it('refuses the design document in every command (audit N-normteile-policy-3)', () => {
    for (const command of ['document.units', 'document.metadata', 'document.metadata.set', 'document.metadata.remove', 'document.inspect', 'document.revision', 'Document.Units']) {
      expect(reasonOf('execute', { command, params: { units: 'in', values: { 'com.example.x': {} } } }), command).toContain('works on the design document itself');
      expect(step(command).allow, `step ${command}`).toBe(false);
    }
  });

  it("refuses SolidCraft's window, layouts and selection, but keeps saved views, undo and redo (audit S-31)", () => {
    for (const command of ['layout.reset', 'layout.save', 'panel.close', 'panel.list', 'ui.palette', 'view.fit', 'view.top', 'view.visual_style', 'select.set', 'selection.get', 'selection.delete', 'edit.repeat']) {
      expect(reasonOf('execute', { command, params: {} }), command).toContain("works on SolidCraft's window");
      expect(step(command).allow, `step ${command}`).toBe(false);
    }
    for (const command of [...GROUP_EXCEPTIONS]) expect(execute(command, { name: 'Front' }), command).toEqual({ allow: true });
  });

  it("refuses configurations, imported parameters, recorded features, reordering and moved placements (audit S-26)", () => {
    expect(reasonOf('execute', { command: 'config.configure', params: { params: ['wall'] } })).toContain('configurations');
    expect(reasonOf('execute', { command: 'parameters.import', params: { text: 'name,expression\nwall,3 mm' } })).toContain('set_parameter');
    expect(reasonOf('execute', { command: 'timeline.add', params: { feature: { type: 'import', path: 'x.step' } } })).toContain('raw data');
    for (const command of ['timeline.reorder', 'timeline.reorder_many', 'occurrence.move', 'occurrence.drag', 'occurrence.align']) {
      expect(step(command, { feature: 'Extrude1', occurrence: 'Lid:1', translate: [1, 0, 0] }).allow, command).toBe(false);
    }
    expect(reasonOf('execute', { command: 'occurrence.move', params: { occurrence: 'Lid:1', translate: [5, 0, 0] } })).toContain('solid.move');
    // Review BC-09 S1, measured with 0.40.1: move_many put Base behind the history marker, 2 bodies became 1.
    expect(reasonOf('execute', { command: 'timeline.move_many', params: { features: ['Base'], position: 4, active: false } })).toContain('moves features in the history');
    expect(step('Timeline.Move_Many', { features: ['Base'], position: 0 }).allow).toBe(false);
    // Neighbours that change nothing PartBuddy cannot show stay; folders keep the order.
    // H-03 (Manuel 2026-11-22): suppressing is the user's choice; going back in the history stays for edits.
    expect(reasonOf('execute', { command: 'timeline.suppress', params: { feature: 'Extrude1', suppressed: true } })).toContain("the user's choice in the timeline");
    expect(reasonOf('execute', { command: 'body.remove_history', params: { body: 'Body1' } })).toContain("the user's choice");
    // 0.58.0: these write part files even without a path.
    expect(reasonOf('execute', { command: 'component.save_part', params: { component: 'Lid' } })).toContain('reads or writes files');
    expect(reasonOf('execute', { command: 'component.split_all', params: {} })).toContain('reads or writes files');
    for (const command of ['timeline.rollback', 'timeline.step_back', 'timeline.roll_to_end', 'timeline.move_to_group', 'occurrence.copy', 'occurrence.ground', 'parameters.list']) {
      expect(execute(command, { feature: 'Extrude1' }), command).toEqual({ allow: true });
    }
    expect(execute('parameters.add', { name: 'wand', expression: '2 mm', comment: '[Gehäuse] Wand' })).toEqual({ allow: true });
  });

  it("refuses SolidCraft's physical material (audit S-27)", () => {
    expect(reasonOf('execute', { command: 'material.assign', params: { bodies: ['Box'], material: 'Steel' } })).toContain('print profile');
    expect(step('material.list').allow).toBe(false);
    expect(step('Material.Create', { name: 'PETG' }).allow).toBe(false);
  });

  it('refuses a group nobody has looked at, and an id that is no engine command id', () => {
    for (const command of ['engine.commands', 'render.start', 'pointcloud.insert', 'library.apply', 'future.make_file', 'file.export', 'doc.open', 'settings.profile.apply', 'diagnostics.profile']) {
      expect(execute(command).allow, command).toBe(false);
    }
    // Unicode look-alikes and forms a rule could miss: ligature fi, Cyrillic o, full-width dot, dotted capital I, no group.
    for (const command of ['ﬁle.export', 'dоc.open', 'file．export', 'FİLE.export', 'screenshot', 'solid', 'solid..box', '.solid.box', '']) {
      expect(reasonOf('execute', { command, params: {} }), command).toContain('is not an engine command id');
    }
    // Every group the policy names a reason for is outside the allow list.
    for (const group of ['file', 'doc', 'document', 'settings', 'diagnostics', 'library', 'pointcloud', 'render', 'material', 'config', 'layout', 'panel', 'ui', 'view', 'select', 'selection', 'engine']) {
      expect(COMMAND_GROUPS.has(group), group).toBe(false);
    }
  });

  it('tells the assistant the same lists the code holds (audit R42)', () => {
    for (const group of COMMAND_GROUPS) expect(TOOL_NOTES, group).toContain(group);
    for (const command of [...GROUP_EXCEPTIONS, ...Object.keys(REFUSED_COMMANDS)]) expect(TOOL_NOTES, command).toContain(`\`${command}\``);
    expect(TOOL_NOTES).not.toContain('file, document and settings commands');
    expect(TOOL_NOTES).toContain('`canvas.insert`');
  });
});

describe('tool policy: files by argument, per command (audit N-normteile-policy-4, -5)', () => {
  const fileCommands: [string, string][] = [
    ['sketch.insert_airfoil', 'path'],
    ['sketch.insert_dxf', 'path'],
    ['sketch.insert_svg', 'path'],
    ['sketch.drawing_bounds', 'path'],
    ['sketch.export_dxf', 'path'],
    ['sketch.export_svg', 'path'],
    ['sketch.replace', 'file'],
    ['canvas.insert', 'path'],
    ['canvas.decal', 'path'],
    ['component.insert_design', 'path'],
    ['component.insert_design', 'document'],
    ['component.relink', 'path'],
    ['component.extract', 'path'],
    ['component.replace_with_link', 'path'],
    ['motion.export', 'path'],
    ['motion.export_animation', 'path'],
    ['sheet.export_dxf', 'path'],
    ['sheet.export_bend_table', 'path'],
    ['assembly.bom', 'path'],
    ['timeline.export_script', 'path'],
    ['parameters.export', 'path'],
    ['frame.export_cope_dxf', 'path'],
    ['inspect.where_used', 'path'],
    ['inspect.where_used', 'root'],
    ['assembly.propagate', 'path'],
    ['assembly.propagate', 'root'],
    ['motion.load_case', 'output_path'],
    ['motion.simulate', 'output_path'],
    ['motion.motor_check', 'output_path'],
    ['frame.profile_file.inspect', 'path'],
    ['frame.member', 'profile_file'],
    ['inspect.compare_picture', 'reference'],
    ['inspect.compare_picture', 'overlay'],
    ['inspect.parameter_variants', 'export'],
  ];

  it('refuses a file argument in any form: a list, a text that looks like a curve id, an object', () => {
    // Measured on rc.4 and again on 0.40.1 (main a6e52eb): `path` as a list and `path: "ab12"` were allowed.
    const file = absolute('x.svg');
    const forms: unknown[] = ['ab12', 'l1', [file], ['l1'], { file: 'x.svg' }, 'x.svg', '\\\\server\\share\\x.svg', `\\\\.\\${file}`, `\\\\?\\${file}`, file.replace('PartBuddy', 'PARTBU~1'), '..\\..\\x.svg', 'ｘ.svg', 0];
    for (const [command, argument] of fileCommands) {
      for (const form of forms) {
        expect(decide('execute', { command, params: { [argument]: form } }).allow, `${command} ${argument} ${JSON.stringify(form)}`).toBe(false);
        expect(decide('batch', { commands: [{ command: command.toUpperCase(), params: { [argument]: form } }] }).allow, `step ${command}`).toBe(false);
      }
      // Without the argument the command answers with its content.
      expect(execute(command, { body: 'Box' }), command).toEqual({ allow: true });
    }
  });

  it('takes the layer profile of sheet.export_dxf as an object, not as a file (SolidCraft 0.77)', () => {
    expect(execute('sheet.export_dxf', { body: 'Box', profile: { bend_layer: 'BEND' } })).toEqual({ allow: true });
    expect(execute('sheet.export_dxf', { body: 'Box', profile: 'laser.dxf' }).allow).toBe(false);
  });

  it('refuses to declare an overlap intended, which would blind the print check (SolidCraft 0.77)', () => {
    expect(execute('assembly.intended_contact.add', { a: 'A', b: 'B', reason: 'fit' }).allow).toBe(false);
    expect(execute('assembly.clash_review.set', { a: 'A', b: 'B', state: 'accepted', reason: 'fit' }).allow).toBe(false);
    for (const exclude of [[['A', 'B', 'fit']], [['A', 'B'], ['C', 'D', '']], '[["A","B","fit"]]', [{ a: 'A', b: 'B', reason: 'fit' }]]) {
      expect(execute('inspect.interference', { exclude_pairs: exclude }).allow, JSON.stringify(exclude)).toBe(false);
    }
    expect(execute('inspect.interference', { exclude_pairs: [['A', 'B']] })).toEqual({ allow: true });
  });

  it('lets the measuring commands of SolidCraft 0.79 through and refuses those PartBuddy cannot follow', () => {
    for (const command of ['inspect.value_at', 'inspect.section.curves', 'inspect.undercuts', 'canvas.check_dimensions', 'timeline.inspect_pick', 'body.visual_style', 'browser.see_through', 'browser.toggle_bodies']) {
      expect(execute(command, { body: 'Box' }), command).toEqual({ allow: true });
    }
    for (const command of ['occurrence.rename', 'browser.name_order', 'sketch.snap.hold']) expect(execute(command, {}).allow, command).toBe(false);
  });

  it('lets the new commands of SolidCraft 0.80 through and refuses the one that only colours its window', () => {
    for (const command of ['mesh.check', 'frame.joint_plate.joints', 'construct.plane.best_fit', 'sketch.fillet.edit', 'sketch.spline.rebuild']) {
      expect(execute(command, { body: 'Box' }), command).toEqual({ allow: true });
    }
    // The picked face may carry a path of its own, which is a place in the assembly and no file.
    expect(execute('frame.joint_plate.joints', { face: { face: [0, 0, 10], body: 'Box', index: 3, path: ['A:1'] } })).toEqual({ allow: true });
    for (const command of ['inspect.weld_check', 'file.list', 'file.create_folders', 'scan.mesh', 'scan.mesh_source', 'annotation.query', 'select.face', 'weld.create']) {
      expect(execute(command, {}).allow, command).toBe(false);
    }
  });

  it('takes a font by its family, not from a file', () => {
    expect(execute('sketch.edit_text', { edits: [{ link: 1, font: 'Arial' }, { link: 2, text: 'B' }] })).toEqual({ allow: true });
    expect(execute('sketch.edit_text', { edits: [{ link: 1, font: 'Arial' }, { link: 2, font: absolute('x.ttf') }] }).allow).toBe(false);
    // A family name of 64 signs passes, 65 do not.
    expect(execute('sketch.text', { text: 'A', font: 'F'.repeat(65) }).allow).toBe(false);
    for (const font of ['Arial', 'Segoe UI Semibold', 'DejaVu Sans', 'F'.repeat(64), '']) {
      expect(execute('sketch.text', { text: 'A', font, at: [0, 0] }), font).toEqual({ allow: true });
    }
    for (const font of [absolute('arial.ttf'), 'arial.ttf', './f.otf', '\\\\server\\f.ttf', ['Arial'], 3]) {
      expect(reasonOf('execute', { command: 'sketch.edit_text', params: { link: 1, font } }), JSON.stringify(font)).toContain('font by its family name');
    }
  });

  it('decides the command a command runs inside it (review BC-09)', () => {
    const svg = { command: 'sketch.insert_svg', params: { path: absolute('box.svg') } };
    expect(reasonOf('execute', { command: 'sketch.draw.dimensioned', params: { ...svg, dimensions: {} } })).toContain('sketch.draw.dimensioned runs sketch.insert_svg: sketch.insert_svg with path');
    expect(decide('batch', { commands: [{ command: 'sketch.draw.dimensioned', params: { ...svg, dimensions: {} } }] }).allow).toBe(false);
    expect(execute('timeline.redefine', { feature: 'Logo', command: 'File.Export', params: { path: 'x.stl' } }).allow).toBe(false);
    expect(execute('timeline.redefine', { feature: 'Box1', command: 'timeline.redefine', params: { feature: 'Box1', command: 'material.assign', params: {} } }).allow).toBe(false);
    expect(execute('sketch.drag_end', { constraint: { command: 'execute', params: { command: 'file.export' } } }).allow).toBe(false);
    expect(execute('sketch.draw.dimensioned', { command: 'sketch.rectangle.two_point', params: '{}' }).allow).toBe(false);
    expect(execute('sketch.drag_end', { constraint: 'sketch.constraint.coincident' }).allow).toBe(false);
    expect(execute('timeline.redefine', { feature: 'Box1' }).allow).toBe(false);
    // What they are for stays.
    expect(execute('sketch.draw.dimensioned', { command: 'sketch.rectangle.two_point', params: { p1: [0, 0], p2: [20, 10] }, dimensions: { width: 'breite = 20 mm' } })).toEqual({ allow: true });
    expect(execute('timeline.redefine', { feature: 'Box1', command: 'solid.box', params: { length: 30, width: 20, height: 10 } })).toEqual({ allow: true });
    expect(execute('sketch.drag_end', { constraint: { command: 'sketch.constraint.coincident', params: { a: 'p1', b: 'p2' } } })).toEqual({ allow: true });
    expect(execute('sketch.drag_end', {})).toEqual({ allow: true });
  });

  it('finds no reason on Object for a name such as constructor (review BC-09)', () => {
    expect(reasonOf('execute', { command: 'constructor.x', params: {} })).toBe('constructor.x is not available in PartBuddy. Continue with the modelling and inspection commands.');
    expect(reasonOf('constructor', {})).toBe('constructor is not allowed by PartBuddy. Continue with the other tools.');
    expect(reasonOf('batch', { commands: [{ command: 'toString' }] })).toContain('is not an engine command id');
  });

  it('keeps geometry paths of the other commands', () => {
    expect(execute('solid.sweep', { sketch: 'P', path_sketch: 'S', path: ['l1', 'a2'] })).toEqual({ allow: true });
    expect(execute('sketch.text', { text: 'A', path: 'l1' })).toEqual({ allow: true });
    expect(execute('occurrence.copy', { component: 'Lid', path: [2, 3] })).toEqual({ allow: true });
    expect(execute('browser.visibility', { path: [1], folder: 'bodies', visible: true })).toEqual({ allow: true });
    expect(execute('sketch.text', { text: 'A', path: absolute('x') }).allow).toBe(false);
  });

  it("refuses PartBuddy's own keys under properties too (audit N-normteile-policy-5)", () => {
    const key = 'io.github.manuelstaggl.partbuddy.standard-parts';
    expect(reasonOf('execute', { command: 'component.metadata.set', params: { component: 'Deckel', properties: { [key]: 'x' } } })).toContain("PartBuddy's own data");
    expect(decide('batch', { commands: [{ command: 'component.metadata.set', params: { component: 3, properties: { [key.toUpperCase()]: 'x' } } }] }).allow).toBe(false);
    // Measured rc.4: document.metadata.set {properties: {<key>}} was allowed; the whole group is refused now.
    expect(execute('document.metadata.set', { properties: { [key]: { bodies: ['Deckel'] } } }).allow).toBe(false);
    expect(execute('component.metadata.set', { component: 'Deckel', properties: { colour: 'red' } })).toEqual({ allow: true });
  });
});

describe('tool policy: new parameters keep the rules of toolNotes.ts (groups, no clearances)', () => {
  const add = (name: string, comment?: string) => ({ command: 'parameters.add', params: { name, expression: '2 mm', ...(comment === undefined ? {} : { comment }) } });
  const reasonOfAdd = (name: string, comment?: string) => reasonOf('execute', add(name, comment));

  it('refuses parameters.add without a group, by every way the policy sees', () => {
    // Real run 14.11.2026 (cable clip): 13 of 15 parameters had no [Group] comment.
    const refusal = reasonOfAdd('clip_width', 'Clip width');
    expect(refusal).toBe(
      'parameters.add needs a comment that starts with the parameter\'s group, as "[Group] Label", such as "[Monitor] Ultrawide-Höhe": the group is one or two words for a part of the design or what it holds (no digits), the label at most 24 characters in the user\'s language. A size the print profile marks for refitting goes into the group [Druck] with its mark: "[Druck] Bodenstärke [auto 5×layer]". Add "clip_width" again with such a comment.',
    );
    expect(reasonOfAdd('clip_width')).toBe(refusal);
    expect(reasonOfAdd('clip_width', '')).toBe(refusal);
    // A bracket with a digit is a size or a range, not a group; the fit mark alone is none either.
    expect(reasonOfAdd('screw', '[M3] Schraubenloch')).toContain('needs a comment that starts with');
    expect(reasonOfAdd('floor', '[auto 5×layer] Boden')).toContain('needs a comment that starts with');
    expect(reasonOfAdd('wall', 'Wand [Gehäuse]')).toContain('needs a comment that starts with');
    expect(reasonOf('execute', { command: 'Parameters.Add', params: { name: 'w', expression: '2 mm', comment: 7 } })).toContain('needs a comment');
    expect(reasonOf('batch', { commands: [{ command: 'sketch.finish', params: {} }, add('clip_width', 'Clip width')] })).toBe(`batch step 1 (parameters.add): ${refusal}`);
    expect(reasonOf('batch', { commands: [{ command: 'execute', params: add('clip_width', 'Clip width') }] })).toBe(`batch step 0 (execute): ${refusal}`);
    expect(reasonOf('batch', { commands: [{ id: 'parameters.add', params: add('clip_width', 'Clip width').params }] })).toContain('needs a comment');
    expect(execute('timeline.redefine', { feature: 'Box1', command: 'parameters.add', params: add('clip_width').params }).allow).toBe(false);
  });

  it('lets a grouped parameter through, the fit mark before or after the group', () => {
    expect(execute('parameters.add', add('uw_h', '[Monitor] Ultrawide-Höhe [300..400]').params)).toEqual({ allow: true });
    expect(execute('parameters.add', add('fuss', ' [Fuß] Breite; from the photo').params)).toEqual({ allow: true });
    expect(execute('parameters.add', add('floor', '[Druck] Bodenstärke [auto 5×layer]').params)).toEqual({ allow: true });
    expect(execute('parameters.add', add('wall', '[auto 3×line] [Druck] Wand').params)).toEqual({ allow: true });
    expect(decide('batch', { commands: [add('a', '[Kopf] Breite'), { command: 'execute', params: add('b', '[Kopf] Tiefe') }] })).toEqual({ allow: true });
  });

  it('refuses a parameter named as a clearance or allowance unless the print profile marked it for refitting', () => {
    // Real run 14.11.2026 (cable clip): "Steckpassung", "Lochzugabe" and "Passung" were made parameters.
    const refusal = reasonOfAdd('steckpassung', '[Clip] Steckpassung');
    expect(refusal).toBe(
      '"steckpassung" would be a clearance or allowance parameter, and those are never parameters of their own: the hole allowance and the clearances come from the print profile, and partbuddy_block and partbuddy_mechanism apply them themselves. Where you model a fit yourself, write the number from the print profile\'s note into the feature or a formula over the nominal size. Only a size the print profile marks for refitting stays a parameter, in the group [Druck] with its mark: "[Druck] Bodenstärke [auto 5×layer]". If the word means something else here (a game, ventilation, a slot the user asked for), name the parameter by what it sets instead, e.g. vent_slot_width.',
    );
    for (const name of [
      'lochzugabe', 'Lochzugabe', 'passung', 'presspassung', 'schiebepassung', 'axialspiel', 'radialspiel', 'restluft',
      'lid_gap', 'Lid-Gap', 'fitClearance', 'Spiel', 'hole_allowance', 'pin_tolerance', 'axle_play', 'deckel_luft', 'lid_fit', 'zugabe_loch', 'toleranz', 'gap2',
      // Run-together names and German "Spalt" (open point of #414).
      'lidgap', 'deckelspalt', 'Spalt', 'luftspalt_deckel', 'holeclearance', 'pinTolerance', 'bohrungszugabe',
    ]) {
      expect(reasonOfAdd(name, '[Deckel] Breite'), name).toContain('would be a clearance or allowance parameter');
    }
    expect(reasonOf('batch', { commands: [{ command: 'execute', params: add('spiel', '[Achse] Breite') }] })).toContain('batch step 0 (execute): "spiel" would be a clearance');
    // Sizes the print profile refits keep their parameter (printProfiles.ts: "[Druck] Hinge gap [auto 1×nozzle]"), the mark before or after the group.
    expect(execute('parameters.add', add('hinge_gap', '[Druck] Hinge gap [auto 1×nozzle]').params)).toEqual({ allow: true });
    expect(execute('parameters.add', add('axialspiel', '[auto 2x layer] [Druck] Axialspiel').params)).toEqual({ allow: true });
    // Only the forms designFit.ts refits count as a mark.
    for (const mark of ['[auto]', '[auto 3×gap]', '[auto by hand]', '[auto 0×line]']) {
      expect(reasonOfAdd('hinge_gap', `[Druck] Hinge gap ${mark}`), mark).toContain('would be a clearance');
    }
  });

  it('reads only whole segments of the name, never the group or the label', () => {
    // Review of #414: each of these is normal work.
    for (const [name, comment] of [
      ['card_w', '[Kartenspiel] Breite'],
      ['board_d', '[Brettspiel] Tiefe'],
      ['zuluft_offnung', '[Gehäuse] Zuluft-Öffnung'],
      ['abluft', '[Gehäuse] Abluft'],
      ['einlass', '[Luft] Einlass'],
      ['kluft', '[Fels] Kluft'],
      ['vent_slot_width', '[Lüftung] Gap width'],
      ['tooth_pitch', '[Kamm] Tooth gap'],
      ['panel_w', '[Rahmen] Fit width'],
      ['monitor_w', '[Monitor] Fits 27 inch'],
      ['passungsflaeche', '[Lager] Passungsfläche'],
      ['einpassung', '[Lager] Einpassung'],
      ['kartenspiel', '[Box] Breite'],
      ['gapless', '[Box] Breite'],
      ['fitting', '[Box] Breite'],
      ['display_w', '[Display] Breite'],
      ['spielbrett', '[Box] Breite'],
      ['text_offset', '[Schrift] Abstand'],
      ['spalten', '[Raster] Spalten'],
    ] as const) {
      expect(execute('parameters.add', add(name, comment).params), `${name} ${comment}`).toEqual({ allow: true });
    }
  });

  it('says what to do when the name is missing or not text', () => {
    expect(reasonOf('execute', { command: 'parameters.add', params: { expression: '2 mm' } })).toMatch(/Add the parameter again with its name and such a comment\.$/);
    expect(reasonOf('execute', { command: 'parameters.add', params: { name: 3, expression: '2 mm', comment: 'Wand' } })).not.toContain('Add ""');
  });

  it('refuses a dimension that makes a clearance parameter, and keeps the other named dimensions', () => {
    expect(reasonOf('execute', { command: 'sketch.dimension', params: { a: 'l1', value: 'passung = 0.2 mm' } })).toContain('"passung" would be a clearance or allowance parameter');
    expect(
      reasonOf('batch', { commands: [{ command: 'sketch.draw.dimensioned', params: { command: 'sketch.rectangle.two_point', params: { p1: [0, 0], p2: [20, 10] }, dimensions: { width: 'lid_gap = 0.3 mm' } } }] }),
    ).toContain('"lid_gap" would be a clearance');
    expect(execute('sketch.dimension', { a: 'l1', value: 'breite = 40 mm' })).toEqual({ allow: true });
    expect(execute('sketch.dimension', { a: 'l1', value: 'abluft = 40 mm' })).toEqual({ allow: true });
    expect(execute('sketch.dimension', { a: 'l1', value: 'spiel' })).toEqual({ allow: true });
  });

  it('leaves changing, renaming and commenting a parameter that exists free', () => {
    expect(decide('set_parameter', { name: 'spiel', value: '0.3 mm', comment: 'Spiel' })).toEqual({ allow: true });
    expect(execute('parameters.change', { name: 'lochzugabe', expression: '0.2 mm' })).toEqual({ allow: true });
    expect(execute('parameters.change', { changes: { passung: '0.2 mm' } })).toEqual({ allow: true });
    expect(execute('parameters.rename', { name: 'spiel', new_name: 'gap' })).toEqual({ allow: true });
    expect(execute('parameters.comment', { name: 'wand', comment: 'Wand' })).toEqual({ allow: true });
  });
});

describe('tool policy: parameter names (audit R17)', () => {
  const design = (params: { name: string; comment?: string }[] | null, isError = false) => {
    const calls: string[] = [];
    // Answers as SolidCraft 0.40.1's parameters.list does (measured): user and feature inputs alike.
    const callTool = (name: string, args: Record<string, unknown>): Promise<ToolResult> => {
      calls.push(`${name} ${JSON.stringify(args)}`);
      return Promise.resolve({ content: [{ type: 'text', text: isError ? 'The user has not answered your plan yet.' : JSON.stringify(params === null ? { count: 0 } : { count: params.length, parameters: params }) }], isError });
    };
    return { callTool, calls };
  };

  it('finds the names a call sets, after the ones a batch adds first', () => {
    expect(namesToChange('set_parameter', { name: 'wnad', value: 6 })).toEqual(['wnad']);
    expect(namesToChange('execute', { command: 'Parameters.Change', params: { name: 'wnad', expression: '6 mm' } })).toEqual(['wnad']);
    expect(namesToChange('execute', { command: 'parameters.change', params: { changes: { wand: '3 mm' } } })).toEqual([]);
    expect(namesToChange('execute', { command: 'solid.box', params: { name: 'Box' } })).toEqual([]);
    expect(
      namesToChange('batch', {
        commands: [
          { command: 'set_parameter', params: { name: 'a', value: 1 } },
          { command: 'parameters.add', params: { name: 'b', expression: '2 mm' } },
          { command: 'parameters.change', params: { name: 'b', expression: '3 mm' } },
          { command: 'execute', params: { command: 'parameters.change', params: { name: 'c', expression: '1 mm' } } },
          { id: 'set_parameter', params: { name: 'd', value: 1 } },
        ],
      }),
    ).toEqual(['a', 'c', 'd']);
    expect(namesToChange('inspect_design', {})).toEqual([]);
    // A step that names its command twice is followed under both, as the policy decides it; names are compared trimmed.
    expect(namesToChange('batch', { commands: [{ command: 'sketch.finish', id: 'set_parameter', params: { name: ' wnad ' } }] })).toEqual(['wnad']);
    // A dimension "name = value" earlier in the batch makes the parameter.
    expect(
      namesToChange('batch', {
        commands: [
          { command: 'sketch.dimension', params: { a: 'l1', value: 'breite = 40 mm' } },
          { command: 'sketch.draw.dimensioned', params: { command: 'sketch.rectangle.two_point', params: {}, dimensions: { height: 'hoehe=20 mm' } } },
          { command: 'set_parameter', params: { name: 'breite', value: 50 } },
          { command: 'set_parameter', params: { name: 'hoehe', value: 25 } },
        ],
      }),
    ).toEqual([]);
  });

  it('refuses a name the design does not have and lists the names it has', async () => {
    // Measured with SolidCraft 0.40.1: set_parameter {name: "wnad"} next to "wand" made a new parameter, recomputed 0.
    const { callTool, calls } = design([{ name: 'wand' }, { name: 'd1' }]);
    const misspelt = await decideParameterNames(callTool, 'set_parameter', { name: 'wnad', value: '6 mm' });
    expect(misspelt).toEqual({
      allow: false,
      reason: 'There is no parameter "wnad": setting it would make a new parameter and change nothing in the design. The parameters are: wand, d1. Take the exact name, or add a new parameter with parameters.add.',
    });
    expect(calls).toEqual(['execute {"command":"parameters.list","params":{}}']);
    expect((await decideParameterNames(callTool, 'set_parameter', { name: 'Wand', value: 3 })).allow).toBe(false);
    expect(await decideParameterNames(callTool, 'set_parameter', { name: 'wand', value: 3 })).toEqual({ allow: true });
    expect(await decideParameterNames(callTool, 'set_parameter', { name: ' wand', value: 3 })).toEqual({ allow: true });
    expect(await decideParameterNames(callTool, 'execute', { command: 'parameters.change', params: { name: 'd1', expression: '25 mm' } })).toEqual({ allow: true });
    expect(await decideParameterNames(callTool, 'batch', { commands: [{ command: 'parameters.add', params: { name: 'neu', expression: '1 mm' } }, { command: 'set_parameter', params: { name: 'neu', value: 2 } }] })).toEqual({ allow: true });
  });

  it('reads nothing for a call that sets no parameter, and refuses with the reason when it cannot read them', async () => {
    const quiet = design([]);
    expect(await decideParameterNames(quiet.callTool, 'execute', { command: 'solid.box', params: {} })).toEqual({ allow: true });
    expect(quiet.calls).toEqual([]);
    const failing = await decideParameterNames(design(null, true).callTool, 'set_parameter', { name: 'wand', value: 3 });
    expect(failing.allow).toBe(false);
    // The reason of the read goes along, such as an open plan that holds every change.
    if (!failing.allow) expect(failing.reason).toBe('PartBuddy could not read the design\'s parameters to check the name "wand": The user has not answered your plan yet.');
    expect((await decideParameterNames(design(null).callTool, 'set_parameter', { name: 'wand', value: 3 })).allow).toBe(false);
  });

  it('refuses to take the mark of an assumed size away, alone and in a batch (2026-12-31)', async () => {
    const { callTool } = design([{ name: 'tiefe', comment: '[Halter] Tiefe [assumed]' }, { name: 'wand', comment: 'Wand' }]);
    const allowed = async (name: string, args: Record<string, unknown>) => (await decideParameterNames(callTool, name, args)).allow;
    expect(await decideParameterNames(callTool, 'execute', { command: 'parameters.comment', params: { name: 'tiefe', comment: '[Halter] Tiefe; gemessen' } })).toEqual({
      allow: false,
      reason: '"tiefe" is marked [assumed], and only the user takes that mark away: keep [assumed] in the comment. Ask the user to measure the size, or to confirm it in the print check.',
    });
    expect(await allowed('set_parameter', { name: 'tiefe', value: 9, comment: 'Tiefe' })).toBe(false);
    expect(await allowed('batch', { commands: [{ command: 'parameters.change', params: { name: 'tiefe', expression: '9 mm', comment: '' } }] })).toBe(false);
    // A new value keeps the comment and with it the mark; a reworded comment may keep it too.
    expect(await allowed('set_parameter', { name: 'tiefe', value: 9 })).toBe(true);
    expect(await allowed('execute', { command: 'parameters.comment', params: { name: 'tiefe', comment: '[Halter] Handytiefe [assumed]' } })).toBe(true);
    expect(await allowed('execute', { command: 'parameters.comment', params: { name: 'wand', comment: 'Wandstärke' } })).toBe(true);
  });

  it('holds in the gate proxy: a misspelt name never reaches SolidCraft', async () => {
    const calls: string[] = [];
    const upstream: UpstreamTools = {
      instructions: () => undefined,
      listTools: () => Promise.resolve([]),
      callTool: (name) => {
        calls.push(name);
        return Promise.resolve({ content: [{ type: 'text', text: name === 'execute' ? JSON.stringify({ parameters: [{ name: 'wand', source: 'user' }] }) : 'ok' }] });
      },
    };
    const records: ToolCallRecord[] = [];
    const proxy = new GateProxy(upstream, (record) => records.push(record));
    await proxy.start();
    const client = new Client({ name: 'test', version: '1.0.0' });
    try {
      await client.connect(new StreamableHTTPClientTransport(new URL(proxy.url), { requestInit: { headers: { Authorization: `Bearer ${proxy.token}` } } }));
      const refused = await client.callTool({ name: 'set_parameter', arguments: { name: 'wnad', value: 6 } });
      expect(refused.isError).toBe(true);
      expect(JSON.stringify(refused.content)).toContain('There is no parameter \\"wnad\\"');
      expect(calls).toEqual(['execute']);
      expect(records.at(-1)).toMatchObject({ name: 'set_parameter', decision: 'denied' });
      await client.callTool({ name: 'set_parameter', arguments: { name: 'wand', value: 6 } });
      expect(calls).toEqual(['execute', 'execute', 'set_parameter']);
    } finally {
      await client.close();
      await proxy.stop();
    }
  });

  it('holds in the loop of ChatGPT and local models too (review BC-09 S2)', async () => {
    const calls: string[] = [];
    const upstream: UpstreamTools = {
      instructions: () => undefined,
      listTools: () => Promise.resolve([{ name: 'set_parameter', inputSchema: { type: 'object', properties: {} } }]),
      callTool: (name) => {
        calls.push(name);
        return Promise.resolve({ content: [{ type: 'text', text: name === 'execute' ? JSON.stringify({ parameters: [{ name: 'wand' }] }) : 'ok' }] });
      },
    };
    const events: AgentEvent[] = [];
    const set = await policyToolSet(upstream, { nextId: () => 'call-1', event: (event) => events.push(event) });
    const run = set.set_parameter?.execute as (input: unknown, options: unknown) => Promise<string>;
    expect(await run({ name: 'wnad', value: 6 }, { toolCallId: 'call-1', messages: [] })).toContain('There is no parameter "wnad"');
    expect(calls).toEqual(['execute']);
    expect(events.at(-1)).toMatchObject({ type: 'tool', name: 'set_parameter', decision: 'denied' });
    expect(await run({ name: 'wand', value: 6 }, { toolCallId: 'call-1', messages: [] })).toBe('ok');
    expect(calls).toEqual(['execute', 'execute', 'set_parameter']);
  });

  it('reads the names as a read: not held by an open question, not tracked as a change (review BC-09 S3)', async () => {
    expect(changesDesign('execute', { command: 'parameters.list', params: {} })).toBe(false);
    expect(changesDesign('execute', { command: ' Parameters.List ' })).toBe(false);
    expect(changesDesign('execute', { command: 'parameters.change', params: { name: 'wand' } })).toBe(true);
    expect(changesDesign('batch', { commands: [{ command: 'parameters.list' }] })).toBe(true);
    expect(changesDesign('set_parameter', { name: 'wand' })).toBe(true);
    const forwarded: string[] = [];
    const questions = new Questions(() => undefined);
    const tools = questions.tools({
      instructions: () => undefined,
      listTools: () => Promise.resolve([]),
      callTool: (name, args) => {
        forwarded.push(`${name} ${String(args.command)}`);
        return Promise.resolve({ content: [{ type: 'text', text: JSON.stringify({ parameters: [{ name: 'wand' }] }) }] });
      },
    });
    await tools.callTool(ASK_TOOL, { questions: [{ question: 'Fillets?', options: [{ label: 'Yes' }, { label: 'No' }] }] });
    // While the question is open the read goes through and the change is held, with the question's own reason.
    expect(await decideParameterNames((name, args) => tools.callTool(name, args), 'set_parameter', { name: 'wand', value: 3 })).toEqual({ allow: true });
    const held = await tools.callTool('set_parameter', { name: 'wand', value: 3 });
    expect(JSON.stringify(held.content)).toContain('has not answered your question');
    expect(forwarded).toEqual(['execute parameters.list']);
  });
});

describe('tool policy: raw commands PartBuddy builds itself are refused with the call to use (BC-13, audit R2)', () => {
  // From the catalogue of SolidCraft 0.40.1 (`solidcraft-cli commands`): holes, threads, bosses, snap hooks, lips, scaling.
  const ways: Record<string, string> = {
    'solid.hole': 'partbuddy_block',
    'solid.thread': 'tappedHole',
    'plastic.boss': '{"block": "boss"}',
    'plastic.snap_fit': '{"block": "snapFit"}',
    'plastic.lip': '{"block": "lip"}',
    'solid.tab_slot': '"shape": "tabs"',
    'solid.scale': 'set_parameter',
  };

  it('refuses each in every way it can be sent: execute, a batch step, by id, in another case, inside another command', () => {
    expect(Object.keys(CHECKED_WAYS).sort()).toEqual(Object.keys(ways).sort());
    for (const [command, use] of Object.entries(ways)) {
      for (const sent of [command, ` ${command.toUpperCase()} `]) {
        expect(reasonOf('execute', { command: sent, params: {} }), sent).toContain(use);
        expect(reasonOf('execute', { command: sent, params: {} }), sent).toContain('tell the user what is missing');
        expect(step(sent).allow, sent).toBe(false);
        expect(decide('batch', { commands: [{ id: sent, params: {} }] }).allow, sent).toBe(false);
        expect(decide('batch', { commands: [{ command: 'execute', params: { command: sent, params: {} } }] }).allow, sent).toBe(false);
        expect(execute('timeline.redefine', { feature: 'Hole1', command: sent, params: {} }).allow, sent).toBe(false);
        expect(execute('sketch.draw.dimensioned', { command: sent, params: {}, dimensions: {} }).allow, sent).toBe(false);
      }
    }
    expect(reasonOf('execute', { command: 'solid.hole', params: { position: [10, 10, 20], thread: 'M3', modeled: true } })).toContain('"insertSeat"');
    expect(reasonOf('execute', { command: 'solid.thread', params: { face: [0, 5, 2] } })).toContain('{"kind": "lid"}');
    // An outside thread has a way that is open, and its pitch is measured or asked for.
    const outside = reasonOf('execute', { command: 'solid.thread', params: { face: [0, 5, 2], modeled: true } });
    expect(outside).toMatch(/outside thread.*solid\.coil.*Never guess its pitch.*ask the user/s);
    expect(decide('execute', { command: 'solid.coil', params: { axis: 'Z', base: [0, 0, -1.5], diameter: 12, section: 'triangle', section_position: 'inside', section_size: 1.05, pitch: 1.5, height: 23, operation: 'cut', targets: ['Bolt'] } })).toMatchObject({ allow: true });
  });

  it("refuses SolidCraft's injection-moulding rules, and keeps the plastic commands PartBuddy has no block for (audit S-12)", () => {
    for (const command of ['plastic.manage_rules', 'plastic.assign_rule']) expect(reasonOf('execute', { command, params: { name: 'ABS (1.5mm)' } }), command).toContain('injection-moulding');
    expect(execute('plastic.rules')).toEqual({ allow: true });
    expect(execute('plastic.rest', { position: [0, 0, 5], width: 4, height: 2 })).toEqual({ allow: true });
  });

  it('refuses an edit that makes a thread or a clearance on a hole, and keeps the other edits (audit S-08)', () => {
    for (const set of [{ thread: 'M3' }, { Modeled: true }, { 'thread.hand': 'left' }, { designation: 'M8' }, { clearance: 'M4' }]) {
      expect(reasonOf('execute', { command: 'timeline.edit', params: { feature: 'Hole1', set } }), JSON.stringify(set)).toContain('partbuddy_block');
    }
    expect(execute('timeline.edit', { feature: 'Extrude1', set: { extent: { distance: '30' } } })).toEqual({ allow: true });
    expect(execute('timeline.edit', { feature: 'Hole1', set: { depth: '8 mm' } })).toEqual({ allow: true });
  });

  it('keeps the other modelling commands, which the check after each change covers (audit S-03, S-17)', () => {
    for (const command of ['solid.fillet', 'solid.chamfer', 'solid.shell', 'solid.extrude', 'solid.sphere', 'solid.revolve', 'solid.loft', 'solid.combine', 'solid.emboss', 'face.delete', 'surface.thicken', 'sheet.flange', 'joint.as_built', 'joint.gear', 'gear.insert', 'gear.edit', 'pulley.insert', 'parts.insert', 'parts.resize']) {
      expect(execute(command), command).toEqual({ allow: true });
      expect(changesDesign('execute', { command, params: {} }), command).toBe(true);
    }
    // The units of the design are refused with the design document (audit S-22, BC-09).
    expect(reasonOf('execute', { command: 'document.units', params: { units: 'in' } })).toContain('stays in millimetres');
  });

  it('refuses a command of an allowed group that SolidCraft 0.41.0 does not have, in every way it can be sent (BC-26, audit S-03)', () => {
    // Names a later SolidCraft could add to an allowed group, and a misspelt one.
    for (const command of ['solid.hole_series', 'plastic.screw_boss', 'sketch.slot', 'solid.extrue']) {
      for (const sent of [command, ` ${command.toUpperCase()} `]) {
        const reason = reasonOf('execute', { command: sent, params: {} });
        expect(reason, sent).toContain(`${command} is not checked by PartBuddy yet: PartBuddy knows the commands up to SolidCraft ${KNOWN_COMMANDS_VERSION}`);
        expect(reason, sent).toContain('tell the user what is missing');
        expect(step(sent).allow, sent).toBe(false);
        expect(decide('batch', { commands: [{ id: sent, params: {} }] }).allow, sent).toBe(false);
        expect(decide('batch', { commands: [{ command: 'execute', params: { command: sent, params: {} } }] }).allow, sent).toBe(false);
        expect(execute('timeline.redefine', { feature: 'Hole1', command: sent, params: {} }).allow, sent).toBe(false);
        expect(execute('sketch.draw.dimensioned', { command: sent, params: {}, dimensions: {} }).allow, sent).toBe(false);
      }
    }
    // The refusal names the group's commands the assistant may use, not the ones refused.
    // The closest by name first, at most 20, and where to find the rest.
    const named = (command: string): string[] => /command it knows, such as (.*?)(;|\. If none)/.exec(reasonOf('execute', { command, params: {} }))?.[1]?.split(', ') ?? [];
    expect(named('solid.extrue')[0]).toBe('solid.extrude');
    expect(named('sketch.spline.handle')[0]).toBe('sketch.spline.handles');
    expect(named('sketch.slot').slice(0, 5).every((id) => id.startsWith('sketch.slot.'))).toBe(true);
    expect(named('sketch.slot')).toHaveLength(20);
    expect(reasonOf('execute', { command: 'sketch.slot', params: {} })).toContain('list_commands {"prefix": "sketch."} lists the rest');
    for (const refused of ['solid.hole', 'solid.thread', 'solid.scale']) expect(named('solid.hole_series'), refused).not.toContain(refused);
    expect(named('plastic.screw_boss').sort()).toEqual(['plastic.rest', 'plastic.rules']);
    expect(reasonOf('execute', { command: 'plastic.screw_boss', params: {} })).not.toContain('lists the rest');
    expect(reasonOf('execute', { command: 'inspect.thing', params: {} })).toContain('Use an inspect command it knows');
    expect(reasonOf('execute', { command: 'sketch.thing', params: {} })).toContain('Use a sketch command it knows');
    // Review BC-26: an id of 100 000 signs took 2.3 s on the main thread; only its start is compared now.
    const started = performance.now();
    expect(reasonOf('execute', { command: `sketch.${'a'.repeat(100_000)}`, params: {} })).toContain('is not checked by PartBuddy yet');
    expect(performance.now() - started).toBeLessThan(200);
    // An unknown group keeps its own reason, the ones SolidCraft 0.41.0 added among them.
    expect(reasonOf('execute', { command: 'file.export_all', params: {} })).toContain('reads or writes files');
    expect(reasonOf('execute', { command: 'file.import_cache_clear', params: {} })).toContain('reads or writes files or settings');
    for (const command of ['plugin.install', 'plugin.run', 'plugin.inspect', 'plugin.list']) expect(step(command, { path: 'p.zip' }).allow, command).toBe(false);
    expect(reasonOf('execute', { command: 'plugin.run', params: { path: 'p', approval: 'x' } })).toContain('third-party code');
  });

  it('holds only commands of the allowed groups, and every command the refusals name (BC-26)', () => {
    for (const command of KNOWN_COMMANDS) expect(COMMAND_GROUPS.has(command.slice(0, command.indexOf('.'))) || GROUP_EXCEPTIONS.has(command), command).toBe(true);
    // edit.checkpoint and the like are refused by name in a group that is not allowed.
    const named = [...Object.keys(REFUSED_COMMANDS), ...Object.keys(CHECKED_WAYS)].filter((command) => COMMAND_GROUPS.has(command.slice(0, command.indexOf('.'))));
    expect(named.length).toBeGreaterThan(10);
    for (const command of [...GROUP_EXCEPTIONS, ...named, 'timeline.edit', 'parameters.change']) expect(KNOWN_COMMANDS.has(command), command).toBe(true);
    expect(TOOL_NOTES).toContain(`only the commands up to SolidCraft ${KNOWN_COMMANDS_VERSION} are allowed`);
    for (const command of ['model.mesh', 'sketch.spline.handles', 'sketch.spline.reset_handles']) expect(execute(command, { body: 'Box' }), command).toEqual({ allow: true });
  });

  it('names the commands in the notes, and blocks and kinds the tools have, as the code holds them', async () => {
    for (const command of Object.keys(CHECKED_WAYS)) expect(TOOL_NOTES, command).toContain(`\`${command}\``);
    expect(TOOL_NOTES).toContain('`partbuddy_block` and `partbuddy_mechanism` build holes');
    const text = Object.values(CHECKED_WAYS).join(' ');
    const blocks = [...text.matchAll(/"block": "(\w+)"|"(tappedHole|insertSeat|nutTrap)"/g)].map((found) => found[1] ?? found[2]);
    const kinds = [...text.matchAll(/"kind": "(\w+)"/g)].map((found) => found[1]);
    expect(blocks.length).toBeGreaterThan(5);
    for (const block of blocks) expect(BLOCK_KINDS, block).toContain(block);
    const [mechanism] = await withMechanismTool({ instructions: () => undefined, listTools: () => Promise.resolve([]), callTool: () => Promise.resolve({ content: [] }) }, () => 0.4).listTools();
    const enumOf = ((mechanism?.inputSchema.properties as Record<string, { enum?: string[] }> | undefined)?.kind?.enum ?? []);
    for (const kind of kinds) expect(enumOf, kind).toContain(kind);
    expect(CHECKED_WAYS['solid.thread']).toContain(`M${String(TAPPED_FROM)} and larger`);
  });

  it('sends hinges and guides to the mechanism tool and says what coupled joints do not make (audit R23, S-20)', () => {
    expect(JOINT_GUIDANCE.startsWith(`For a hinge or a guide use ${MECHANISM_TOOL}, which also makes the joint.`)).toBe(true);
    for (const link of ['joint.gear', 'joint.rack_pinion', 'joint.screw', 'joint.cam', 'joint.motion_link']) expect(JOINT_GUIDANCE, link).toContain(link);
    // D10: a joint of its own printed in place is marked as a print group, with the key the mirror reads.
    expect(JOINT_GUIDANCE).toContain(`component.metadata.set {component, values: {"${TOGETHER_KEY}<joint name>"`);
    expect(JOINT_GUIDANCE).toContain('they make no teeth, thread or cam');
  });
});

describe('tool list and input schemas (audit S-04, S-05, W28)', () => {
  // The 22 tools of SolidCraft 0.40.1 (`solidcraft-cli mcp --headless`, tools/list, 2026-11-13).
  const SOLIDCRAFT_TOOLS = ['list_commands', 'describe_command', 'execute', 'batch', 'inspect_design', 'measure', 'body_topology', 'set_parameter', 'check_parameters', 'screenshot', 'compare_picture', 'export', 'crash_reports', 'running', 'pending', 'cancel', 'undo', 'redo', 'new_design', 'open', 'save', 'skill_reference'];
  const schema = { type: 'object' as const, properties: { radius: { type: 'number', maximum: 100 }, name: { type: 'string' } }, required: ['name'], additionalProperties: false };
  const tool = { name: 'partbuddy_block', inputSchema: schema };

  it('offers none of the tools the policy refuses whatever their arguments', () => {
    expect(SOLIDCRAFT_TOOLS.filter((name) => !offeredTool(name)).sort()).toEqual(['cancel', 'crash_reports', 'export', 'new_design', 'open', 'save']);
    for (const name of SOLIDCRAFT_TOOLS.filter(offeredTool)) expect(TOOL_ARGUMENTS, name).toHaveProperty(name);
    expect(offeredTool('partbuddy_block')).toBe(true);
    expect(offeredTool('a_new_tool')).toBe(false);
  });

  it('lets body_topology narrow what it reads, and names the way to a command\'s parameters', () => {
    // The rebuild of a scan on 2026-12-30 lost a call to each; both filters are in the schema of SolidCraft 0.77.0.
    expect(decide('body_topology', { body: 'Body1', face_normal: [0, 0, 1], edges: { min_length: 5 } })).toEqual({ allow: true });
    expect(decide('body_topology', { body: 'Body1', document: 'Other' }).allow).toBe(false);
    expect(decide('execute', { command: 'engine.describe', params: { command: 'solid.extrude' } })).toMatchObject({ allow: false, reason: expect.stringContaining('describe_command {"id"') as string });
  });

  it('refuses arguments outside the schema: over a limit, an unknown key, a missing one, a wrong type', () => {
    expect(inputProblem(tool, { name: 'a', radius: 100 })).toBeNull();
    expect(inputProblem(tool, { name: 'a' })).toBeNull();
    for (const args of [{ name: 'a', radius: 100.001 }, { name: 'a', radius: 500 }, { name: 'a', more: [] }, { radius: 5 }, { name: 'a', radius: '5' }]) {
      expect(inputProblem(tool, args), JSON.stringify(args)).toContain('do not fit the input schema of partbuddy_block');
    }
    // A schema that does not compile holds nothing against the call.
    expect(inputProblem({ name: 'odd', inputSchema: { type: 'object', $schema: 'https://example.com/unknown' } }, { any: 1 })).toBeNull();
  });

  function upstreamWith(calls: string[]): UpstreamTools {
    return {
      instructions: () => undefined,
      listTools: () => Promise.resolve([tool, { name: 'skill_reference', inputSchema: { type: 'object' } }, { name: 'export', inputSchema: { type: 'object' } }]),
      callTool: (name) => {
        calls.push(name);
        return Promise.resolve({ content: [{ type: 'text', text: `${name} ok` }] });
      },
    };
  }

  it('holds in the gate proxy: refused tools are not listed, a call outside the schema never reaches the tool, a guide carries the note', async () => {
    const calls: string[] = [];
    const proxy = new GateProxy(upstreamWith(calls), () => undefined);
    await proxy.start();
    const client = new Client({ name: 'test', version: '1.0.0' });
    try {
      await client.connect(new StreamableHTTPClientTransport(new URL(proxy.url), { requestInit: { headers: { Authorization: `Bearer ${proxy.token}` } } }));
      // A call before any list reads the schemas itself.
      const refused = await client.callTool({ name: 'partbuddy_block', arguments: { name: 'a', radius: 500 } });
      expect(refused.isError).toBe(true);
      expect(JSON.stringify(refused.content)).toContain('do not fit the input schema');
      expect(calls).toEqual([]);
      expect((await client.listTools()).tools.map((entry) => entry.name)).toEqual(['partbuddy_block', 'skill_reference']);
      await client.callTool({ name: 'partbuddy_block', arguments: { name: 'a', radius: 5 } });
      const guide = await client.callTool({ name: 'skill_reference', arguments: { skill: 'solidcraft-modeling' } });
      expect((guide.content as { text: string }[]).map((part) => part.text)).toEqual(['skill_reference ok', SKILL_NOTE]);
      expect(calls).toEqual(['partbuddy_block', 'skill_reference']);
    } finally {
      await client.close();
      await proxy.stop();
    }
  });

  it('holds in the loop of ChatGPT and local models too', async () => {
    const calls: string[] = [];
    const events: AgentEvent[] = [];
    const set = await policyToolSet(upstreamWith(calls), { nextId: () => 'call-1', event: (event) => events.push(event) });
    expect(Object.keys(set)).toEqual(['partbuddy_block', 'skill_reference']);
    const run = (name: string, input: unknown) => (set[name]?.execute as (input: unknown, options: unknown) => Promise<string>)(input, { toolCallId: 'call-1', messages: [] });
    expect(await run('partbuddy_block', { name: 'a', radius: 500 })).toContain('do not fit the input schema');
    expect(events.at(-1)).toMatchObject({ name: 'partbuddy_block', decision: 'denied' });
    expect(calls).toEqual([]);
    expect(await run('skill_reference', { skill: 'solidcraft-modeling' })).toBe(`skill_reference ok\n${SKILL_NOTE}`);
  });
});
