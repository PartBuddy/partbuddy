import { FACTS_TOOL } from './factsTool';
import { ASK_TOOL } from './questions';

/**
 * Where a part lives decides its material (2026-12-12). The assistant asks once and follows these rules; the numbers per
 * material stand in the print profile's note (printProfiles.ts). Sources, kept out of the model's text:
 * - Dashboard of a car parked in the sun: 75 °C (Al-Kayiem et al. 2010, doi 10.3844/ajassp.2010.784.789) to 99 °C
 *   (Aljubury et al. 2015, doi 10.31026/j.eng.2015.03.01).
 * - PLA outdoors: Prusa Knowledge Base "PLA" (not for outdoor use, degrades under UV, soft above 60 °C); ASA: same, "ASA".
 * - Creep: PLA's flexural creep modulus after a week was 56 % of the data sheet's modulus (Fischbach and Weinberg 2023,
 *   arXiv 2302.11240); printed bolt joints lost preload in a week, PETG more than PLA (Amza et al. 2021, Polymers 13:4132),
 *   so PETG is not named as the cure.
 * - Water: minimum perimeters of Prusa's test cylinders, blog "Watertight 3D printing pt. 1" (2021).
 * - Food: Prusa Knowledge Base "Food safe FDM printing" (grooves, brass nozzle); Oklahoma State University FAPC-244
 *   (inner radii of a quarter inch, no threads or crevices, surfaces that drain). Never an approval.
 */
export const USE_GUIDANCE = [
  `Where a part lives decides its material. For a new part your first ${ASK_TOOL} round also asks, once, where it is used (indoors, outdoors or in the sun, somewhere warm as a car or by a heater, wet) and what it must take (a lasting load, contact with food, neither), several answers allowed. Ask only what the request leaves open: a car dashboard names the place, not whether the part stands in the sun or carries a load.`,
  `Keep the answer in one sentence as "use" with ${FACTS_TOOL}, also when the request already said it.`,
  'Then act on it, and give the reason when you warn.',
  'Sun or outdoors: not PLA, which degrades under UV and softens in the heat; propose ASA.',
  'A dashboard in a car parked in the sun reaches about 75 to 100 °C: check that against the heat figure of the print profile.',
  'A lasting load on a screwed or snap joint in PLA: say that PLA creeps, so the joint sags or loosens over weeks, and keep snap arms from staying bent.',
  'A container for water needs at least this many perimeters, and walls that thick: PLA, PETG and nylon 4; ABS, ASA, PC and PP 2; HIPS 5; other materials were not tested, and no count promises it is tight.',
  'Food contact: never call a part or material food safe. Say that the layer grooves hold bacteria and a brass nozzle is not food safe; where food touches, round inner corners with 6 mm or more, use no threads or crevices and let it drain.',
].join(' ');
