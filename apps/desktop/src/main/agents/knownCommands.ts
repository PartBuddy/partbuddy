/**
 * The command groups (the id up to its first dot) the assistant may use, from the catalogue of
 * SolidCraft 0.40.1 (`solidcraft-cli commands`, 634 commands): modelling, inspecting and the
 * history. A group that is not listed, one a later SolidCraft adds among them, is refused until
 * someone has looked at it (audit H-30, S-31), and so is a command of a listed group that is not in
 * {@link KNOWN_COMMANDS} (audit S-03, BC-26). Of the raw modelling commands, those PartBuddy builds
 * itself are refused (policy.ts `CHECKED_WAYS`); the others are checked after each change (audit S-03, S-17).
 * Kept here, free of imports, so the contract test can read them without the app's packages.
 */
export const COMMAND_GROUPS = new Set([
  'appearance', 'assembly', 'body', 'browser', 'canvas', 'component', 'construct', 'contact', 'explode', 'expr', 'face',
  'frame', 'gear', 'inspect', 'joint', 'mesh', 'model', 'motion', 'note', 'occurrence', 'parameters', 'parts', 'plastic', 'sheet',
  'pulley', 'sketch', 'solid', 'surface', 'timeline',
]);

/** Single commands of a group that is not listed: undo and redo, and the saved views `screenshot {view}` shows. */
export const GROUP_EXCEPTIONS = new Set(['edit.undo', 'edit.redo', 'view.save', 'view.apply', 'view.list']);

/**
 * The engine commands PartBuddy has looked at (audit S-03, BC-26): every command of SolidCraft's catalogue
 * (`solidcraft-cli commands`, read on 2026-11-14 and 2026-11-15) in the groups the policy allows, and the single commands it allows
 * from other groups ({@link COMMAND_GROUPS}, {@link GROUP_EXCEPTIONS}). The union of 0.40.1 (634 commands, the
 * minimum version), 0.41.0 (642) and 0.42.0 (647). Comparing the two catalogues, 0.41.0 adds three ids in these groups (model.mesh,
 * sketch.spline.handles, sketch.spline.reset_handles) and removes none; ids such as assembly.constraint.edit, missing
 * in 0.40.0-rc.4, are already in 0.40.1.
 * 0.42.0 adds two (sketch.insert_airfoil, whose `path` the policy refuses, and solid.cell_grid) and removes none.
 * 0.44.1 (673) adds four: the 3D sketch constraints sketch.constraint.along_axis and on_plane, and browser.toggle_planes and
 * toggle_reference, which hide or show reference geometry and undo like browser.visibility.
 * 0.45.0 (819) adds ten and removes none: sketch.spline.control_knots (an exact B-spline), canvas.frame_sketch, sheet.recognize,
 * sheet.measure_body and sheet.rule_library, parts.seats, occurrence.bom_type, assembly.bom.renumber and assembly.bom.item.set
 * (item numbers of the bill of materials), and browser.find (search by name). None reads or writes a file; a text `path` still
 * meets policy.ts's net, and occurrence.bom_type's `path` is a list of occurrence ids.
 * 0.48.1 (866) adds twelve and removes none: sketch.rectangle.edge_center, sketch.spline.fit_tolerance, mesh.reduce,
 * construct.plane.square_to_line, sheet.tab, the weldment commands frame.plate, frame.remove_member, frame.multi_trim and
 * frame.rotate_member, motion.simulate (read-only dynamics), and the read-only body.print_faces and inspect.classify_points.
 * None reads or writes a file.
 * 0.49.0 (886) adds sixteen and removes none: sketch.export_svg (its `path` is refused in policy.ts, without it the SVG
 * comes back as text), sketch.spline3d.control_point, construct.point.average, sheet.bead, frame.trim and frame.gusset,
 * the simulator data body.collision, component.physical_override, joint.origin_frame and joint.dynamics, the read-only
 * inspect.hole_stacks, the history marker steps timeline.step_back, step_forward, roll_to_start and roll_to_end (like
 * roll_to), and body.remove_history, which policy.ts refuses.
 * 0.53.0 (1012) adds 54 and removes none, among them solid.dome, solid.dogbone, solid.finger_joint, solid.tab_slot,
 * solid.transform_face, surface.midsurface, surface.morph, the sketch ink and reference-link commands, inspect.section.* (named
 * sections) and browser.isolate/opacity. Three read or write files and are refused in policy.ts: frame.export_cope_dxf {path}
 * (without it the DXF comes back as text), inspect.where_used and assembly.propagate {path, root}.
 * 0.54.1 (1028) adds sixteen and removes none; ten fall in these groups: solid.vertex_chamfer, solid.cam, sketch.blend_curve3d,
 * the read-only inspect.holes, inspect.machinability, inspect.sweep_clearance, inspect.tolerance_stack, inspect.free_occurrences
 * and assembly.stability, and motion.load_case, whose `output_path` policy.ts refuses (without it the result comes back as text).
 * 0.58.0 (1124) adds 25 in these groups and removes none: sketch groups (sketch.group.make, ungroup, properties, open,
 * close), sketch.dimension_tolerance, sketch.set_color, component.set_color, solid.wedge, sheet.jog, frame.end_plate,
 * parameters.name_driven, component.set_link_parameters, the read-only inspect.overhang, inspect.overhang.report,
 * inspect.thickness, inspect.control_net, inspect.control_net_check, model.control_net, frame.end_plate.inspect,
 * solid.loft.handles and surface.loft.handles, body.triangle_edges (a display switch), and component.save_part and
 * component.split_all, which write part files and which policy.ts refuses.
 * gear and pulley (gear.insert, gear.edit, pulley.insert: real teeth and GT2/HTD pulleys as components; checked
 * headless on 2026-12-11, a double-helical pair of 12 and 36 teeth meshed with 0.13 mm between the teeth) are allowed since 2026-12-12.
 * 0.62.0 (1160, read on 2026-12-12; 0.59.0 to 0.61.0 in between) adds five in these groups and removes none: component.mirror
 * (a component placed again as its mirror image, or a new opposite-hand part), the read-only inspect.face_kernel_info and
 * inspect.surface_types (a display switch), frame.end_plate.split and sheet.bend_notes.add. None reads or writes a file.
 * 0.77.0 (1271, read on 2026-12-30; 0.63.0 to 0.76.0 in between) adds 55 in these groups and removes none: among them the
 * T-spline commands, solid.living_hinge, inspect.check_body, body.mass, model.select and the clash decisions
 * (assembly.intended_contact and clash_review). policy.ts refuses the ones that declare an overlap intended, the window
 * commands among the new sketch and assembly ones and parameters.group, and the file of frame.profile_file.inspect.
 * 0.79.0 (1304, read on 2027-01-01) adds twelve in these groups and removes none: the read-only inspect.value_at,
 * inspect.section.curves, inspect.undercuts, canvas.check_dimensions, timeline.inspect_pick and motion.motor_check (its
 * `output_path` is refused), the display switches body.visual_style, browser.see_through and browser.toggle_bodies, and
 * sketch.snap.hold, browser.name_order and occurrence.rename, which policy.ts refuses.
 * 0.80.0 (1346, read on 2027-01-02) adds six in these groups and removes none: the read-only mesh.check and
 * frame.joint_plate.joints, construct.plane.best_fit, sketch.fillet.edit and sketch.spline.rebuild, and inspect.weld_check,
 * which policy.ts refuses. None reads or writes a file.
 * A command a later SolidCraft adds to one of those groups is refused until someone has looked at it and added it
 * here; the contract test "knows every command of the allowed groups" names it. Which of these are refused is
 * policy.ts's business.
 */
export const KNOWN_COMMANDS_VERSION = '0.80.0';

export const KNOWN_COMMANDS: ReadonlySet<string> = new Set(
  `
appearance.assign appearance.chain appearance.copy appearance.favorite appearance.library appearance.list appearance.paint
appearance.paste appearance.pick_up appearance.replace
assembly.bom assembly.bom.item.set assembly.bom.renumber assembly.constraint.create assembly.constraint.edit assembly.mass_properties
body.collision body.print_face body.print_faces body.remove_history body.rename body.repair
browser.collapse_all browser.expand_all browser.find browser.group browser.move browser.order browser.rename_group browser.reparent
browser.toggle_planes browser.toggle_reference browser.ungroup browser.visibility
canvas.calibrate canvas.decal canvas.delete canvas.edit canvas.frame_sketch canvas.insert canvas.straighten canvas.to_sketch
component.activate component.break_link component.capture_position component.copies component.copy_bodies component.create
component.cycle_color component.delete component.edit_in_place component.extract component.finish_edit component.from_bodies
component.hide_history component.insert_design component.links component.list component.metadata component.metadata.set
component.move_bodies component.move_features component.move_sketches component.move_sketches.to_parts component.paste_from_design
component.paste_new component.physical_override component.properties component.relink component.rename component.replace_with_link component.revert_position
component.show_history component.unlock component.update_links
construct.axis construct.axis.edge construct.axis.normal_to_face construct.axis.through_cylinder construct.axis.two_planes
construct.axis.two_points construct.plane construct.plane.along_path construct.plane.at_angle construct.plane.axis_point
construct.plane.midplane construct.plane.offset construct.plane.perpendicular construct.plane.square_to_line construct.plane.tangent construct.plane.three_points
construct.plane.two_edges construct.point construct.point.along_path construct.point.average construct.point.center construct.point.edge_plane
construct.point.three_planes construct.point.two_edges construct.point.vertex
contact.check contact.create contact.disable_all contact.edit contact.enable_all contact.enable_sets contact.list
edit.redo edit.undo
explode.create explode.delete explode.list explode.show
expr.evaluate
face.delete
frame.end_cap frame.gusset frame.member frame.multi_trim frame.plate frame.profile.insert frame.profile.list frame.profile.properties
frame.remove_member frame.rotate_member frame.trim
gear.edit gear.insert pulley.insert
inspect.accessibility inspect.analysis inspect.center_of_mass inspect.classify_points inspect.clearance inspect.colored_components inspect.compare
inspect.compare_picture inspect.continuity inspect.curvature_comb inspect.curvature_map inspect.draft inspect.environment_map
inspect.hole_stacks inspect.interference inspect.isocurve inspect.measure inspect.minimum_radius inspect.parameter_sweep inspect.parameter_variants
inspect.section inspect.silhouette inspect.zebra
joint.as_built joint.cam joint.create joint.delete joint.drive joint.dynamics joint.edit joint.find_limits joint.gear joint.inspect joint.limits
joint.list joint.motion_link joint.origin joint.origin_frame joint.rack_pinion joint.reach joint.rigid_group joint.screw joint.solve joint.sweep
mesh.convert mesh.reduce
model.body_features model.edges model.faces model.mesh model.threads
motion.delete motion.export motion.export_animation motion.interference motion.list motion.play motion.plot motion.study
motion.simulate motion.trace motion.trace.edit motion.trace.keep
note.add note.delete note.list note.update
occurrence.align occurrence.bom_type occurrence.copy occurrence.drag occurrence.ground occurrence.move occurrence.properties occurrence.reparent
parameters.add parameters.change parameters.comment parameters.complete parameters.delete parameters.export parameters.favorite
parameters.graph parameters.import parameters.list parameters.move parameters.rename parameters.users
parts.fastener parts.insert parts.library parts.resize parts.seats
plastic.assign_rule plastic.boss plastic.lip plastic.manage_rules plastic.rest plastic.rules plastic.snap_fit
sheet.bead sheet.convert sheet.export_bend_table sheet.export_dxf sheet.flange sheet.flat_pattern sheet.fold sheet.hem sheet.manage_rules
sheet.measure_body sheet.path_flange sheet.perforate sheet.recognize sheet.refold sheet.rule_library sheet.rules sheet.tab sheet.unfold
sketch.arc.center_point sketch.arc.tangent sketch.arc.three_point sketch.arc3d sketch.auto_constrain
sketch.auto_constrain_from_datum sketch.auto_project sketch.blend_curve sketch.break sketch.break_link sketch.cancel
sketch.centerline sketch.chain sketch.chamfer.distance_angle sketch.chamfer.equal_distance sketch.chamfer.two_distance
sketch.circle.center sketch.circle.three_point sketch.circle.three_tangent sketch.circle.two_point sketch.circle.two_tangent
sketch.conic sketch.constrainer sketch.constraint.along_axis sketch.constraint.coincident sketch.constraint.collinear sketch.constraint.concentric
sketch.constraint.curvature sketch.constraint.equal sketch.constraint.fix sketch.constraint.horizontal_vertical
sketch.constraint.midpoint sketch.constraint.on_plane sketch.constraint.parallel sketch.constraint.perpendicular sketch.constraint.polygon
sketch.constraint.symmetry sketch.constraint.tangent sketch.construction sketch.construction_line sketch.construction_line.angle
sketch.construction_line.bisector sketch.construction_line.horizontal sketch.construction_line.parallel
sketch.construction_line.perpendicular sketch.construction_line.tangent_at sketch.construction_line.tangent_external
sketch.construction_line.tangent_two sketch.construction_line.vertical sketch.copy sketch.create sketch.cut sketch.delete
sketch.dimension sketch.dimension_text sketch.drag sketch.drag_end sketch.draw.dimensioned sketch.drawing_bounds sketch.edit
sketch.edit_text sketch.ellipse sketch.equation_curve sketch.equation_curve.edit sketch.export_dxf sketch.export_svg sketch.extend sketch.fillet
sketch.finish sketch.finish_auto_constrain sketch.fit_curves_to_section sketch.glyphs sketch.include_3d sketch.infinite
sketch.insert_airfoil sketch.insert_dxf sketch.insert_svg sketch.inspect sketch.intersect sketch.intersection_curve sketch.isoparametric_curve
sketch.line sketch.line.midpoint sketch.line3d sketch.loose_ends sketch.loose_ends.tie sketch.mirror sketch.move sketch.move3d
sketch.move_point sketch.move_points sketch.offset sketch.offset.break sketch.options sketch.paste sketch.pattern.circular
sketch.pattern.rectangular sketch.point sketch.point.divide sketch.point3d sketch.polygon.circumscribed sketch.polygon.edge
sketch.polygon.inscribed sketch.project sketch.project_to_surface sketch.rectangle.center sketch.rectangle.edge_center sketch.rectangle.rounded
sketch.rectangle.three_point sketch.rectangle.two_point sketch.redefine sketch.replace sketch.scale sketch.slot.arc_center
sketch.slot.arc_three_point sketch.slot.center_point sketch.slot.center_to_center sketch.slot.overall sketch.snap sketch.solve
sketch.spline.control_knots sketch.spline.control_point sketch.spline.control_point_5 sketch.spline.fit_point sketch.spline.fit_tolerance sketch.spline.handles
sketch.spline.insert_point sketch.spline.remove_point sketch.spline.reset_handles sketch.spline.reverse sketch.spline3d sketch.spline3d.control_point sketch.spun_profile sketch.text sketch.toggle_diameter
sketch.toggle_driven sketch.transform sketch.trim sketch.trim.path
solid.align solid.boundary_fill solid.bounding_solid solid.box solid.cell_grid solid.chamfer solid.coil solid.combine solid.cone solid.cylinder
solid.draft solid.emboss solid.extrude solid.fillet solid.hole solid.loft solid.mirror solid.move solid.offset_face
solid.pattern.circular solid.pattern.path solid.pattern.rectangular solid.pipe solid.press_pull solid.remove solid.replace_face
solid.revolve solid.rib solid.scale solid.shell solid.sphere solid.split_body solid.split_face solid.sweep solid.thread
solid.torus solid.web
surface.blend surface.boundary surface.extend surface.extrude surface.fair surface.fillet surface.loft surface.match
surface.offset surface.patch surface.reverse_normal surface.revolve surface.ruled surface.stitch surface.sweep surface.thicken
surface.trim surface.unstitch surface.untrim
timeline.add timeline.compute_all timeline.copy timeline.delete timeline.dependents timeline.edit timeline.export_script
timeline.group timeline.inspect timeline.move_many timeline.move_to_group timeline.paste timeline.play timeline.redefine
timeline.rename timeline.rename_group timeline.reorder timeline.reorder_many timeline.roll_to timeline.roll_to_end timeline.roll_to_start timeline.rollback timeline.step_back timeline.step_forward timeline.suppress
timeline.ungroup
assembly.propagate body.edge_lines browser.isolate browser.opacity browser.show_hidden_at browser.unisolate
component.activate.parent component.link_mode frame.cope frame.export_cope_dxf inspect.fastener_rationalize
inspect.section.delete inspect.section.list inspect.section.rename inspect.section.save inspect.section.show
inspect.socket_reach inspect.where_used mesh.section_stack occurrence.enable sheet.corner_join sheet.hardware
sketch.brush_3d sketch.constraint.horizontal sketch.constraint.pierce sketch.constraint.vertical sketch.create3d
sketch.crosshairs sketch.detach_point sketch.edit_ink sketch.erase_ink sketch.freeze_link sketch.link_visibility
sketch.merge_lines sketch.move_ink sketch.paste_ink sketch.references sketch.remove_link sketch.repair_link
sketch.resume_link sketch.scale_ink sketch.spline.control_polygon sketch.unlink_curve_group sketch.update_references
solid.dogbone solid.dome solid.finger_joint solid.tab_slot solid.transform_face surface.chamfer surface.midsurface
surface.midsurface_analyze surface.morph surface.offset_curve
assembly.stability inspect.free_occurrences inspect.holes inspect.machinability inspect.sweep_clearance
inspect.tolerance_stack motion.load_case sketch.blend_curve3d solid.cam solid.vertex_chamfer
body.triangle_edges component.save_part component.set_color component.set_link_parameters component.split_all frame.end_plate
frame.end_plate.inspect frame.end_plate.split component.mirror inspect.face_kernel_info inspect.surface_types sheet.bend_notes.add inspect.control_net inspect.control_net_check inspect.overhang inspect.overhang.report inspect.thickness
model.control_net parameters.name_driven sheet.jog sketch.dimension_tolerance sketch.group.close sketch.group.make
sketch.group.open sketch.group.properties sketch.group.ungroup sketch.set_color solid.loft.handles solid.wedge surface.loft.handles
view.apply view.list view.save
sketch.line.segment_kind sketch.snap.next sketch.snap.previous surface.inset surface.tspline surface.tspline.move_points
surface.tspline.split surface.tspline.merge surface.tspline.net surface.tspline.attach surface.tspline.detach surface.tspline.continue
surface.tspline.edge_order surface.tspline.band surface.tspline.weight surface.tspline.weight_range surface.tspline.fill surface.tspline.replace
surface.tspline.mark surface.tspline.join sketch.helix solid.parting_draft solid.living_hinge solid.solid_sweep
surface.from_net surface.rebuild surface.convert_to_nurbs surface.edit_face frame.profile_file.inspect frame.joint_plate
frame.joint_plate.check body.mass inspect.check_body assembly.intended_contact.add assembly.intended_contact.remove assembly.intended_contact.list
assembly.clash_review.set assembly.clash_review.save_check assembly.clash_review.list inspect.terminals parts.hole_size browser.show_all
browser.swap_visibility browser.expand_visible assembly.drag_scope solid.convert_blend timeline.use_rebuilt parameters.group.create
parameters.group.rename parameters.group.delete parameters.group.assign inspect.distance_to_body appearance.identification_color model.select
inspect.section.measure
body.visual_style browser.name_order browser.see_through browser.toggle_bodies canvas.check_dimensions inspect.section.curves
inspect.undercuts inspect.value_at motion.motor_check occurrence.rename sketch.snap.hold timeline.inspect_pick
construct.plane.best_fit frame.joint_plate.joints inspect.weld_check mesh.check sketch.fillet.edit sketch.spline.rebuild
`
    .split(/\s+/)
    .filter(Boolean),
);
