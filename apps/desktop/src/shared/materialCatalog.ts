import type { MaterialProfile } from './contract';
import { LARGEST_HOLE, PRINT_UNDERSIZE, toStep } from './holePlate';

/**
 * Material types for »Add material« in the settings: starting values for the overhang without
 * support, the hole allowance on the diameter and the clearance per side of the four fits. Taken from
 * design guides of makers and print services and from filament data sheets, not from slicer
 * profiles; where no source states a value it is derived from the base type or PartBuddy's own
 * choice, and the note says so. They are a start, not measured on the user's printer; a pick is
 * copied into an ordinary profile.
 */
export interface CatalogMaterial extends Omit<MaterialProfile, 'id'> {
  /** Linear shrinkage on cooling in per cent that the hole allowance is made of (see `hole`). */
  shrink: number;
  /** The page the values come from. */
  source: string;
  /** When the values were last checked against it, YYYY-MM-DD. */
  checked: string;
  /** One sentence on where the numbers come from or how they were derived. */
  note: string;
  /** The data sheets density and HDT come from, and when they were read. */
  sheets: DataSheets;
}

export interface DataSheets {
  sources: readonly string[];
  checked: string;
  /** Which products the span rests on, and what no sheet states. */
  note: string;
}

/** A catalog entry as the profile the settings keep. */
export function profileOf({ name, overhang, holeShrink, clearance, density, hdt }: CatalogMaterial, id: string): MaterialProfile {
  return { id, name, overhang, holeShrink, clearance: { ...clearance }, ...(density ? { density } : {}), ...(hdt ? { hdt } : {}) };
}

/**
 * The heat deflection temperature of a profile: its own, else the catalog's of the same name, so a profile saved before
 * the value existed has it too. A profile of another name without one has none.
 */
export function heatOf(material: { name: string; hdt?: [number, number] | undefined }): [number, number] | undefined {
  return material.hdt ?? MATERIAL_CATALOG.find((item) => item.name.toLowerCase() === material.name.trim().toLowerCase())?.hdt;
}

/**
 * Hole allowance = PRINT_UNDERSIZE plus the shrinkage on LARGEST_HOLE, the largest hole of the hole plate, on 0.05 mm (audit T23, T55).
 * Shrinkage is Prusa's print value where it gives one (ABS 1-2 %), otherwise the middle of the range of SpecialChem's
 * moulding table (read 2026-11-13; Filament2Print quotes the same table, so it is no second source). Moulding values are
 * not measured on prints, and the middle is PartBuddy's choice: the audit's yardstick names the upper ends (PETG 1.0 %,
 * ABS 2 %, PA12 2 %), but a larger allowance is not the safe side for fits, since the clearance is added to it (BC-20
 * review S2). Fibre types without a number of their own keep their base's value, never more: fibres lower the shrinkage
 * (Bambu Lab, Prusa), by how much no source says. Above the hole plate's sizes `holeAllowance` lets the shrinkage grow
 * with the diameter (audit MG-26).
 */
const hole = (shrink: number) => toStep(PRINT_UNDERSIZE + (shrink / 100) * LARGEST_HOLE);

/**
 * Fits: turn from Prusa's 0.3 mm for moving parts, slide from Xometry's 0.2-0.3 mm; clamp and push are PartBuddy's own
 * start. Types that warp (ABS, ASA, PA, PC, PP) and PETG, which strings and sticks, 0.05 mm wider: own choice, no source
 * gives fits per material (audit MG-30, T55). Overhang: Prusa allows 45-60°, the print services 45°; the catalog keeps 45°.
 * No source gives a degree per material, so 40° for PETG and 35° for TPU, which Prusa calls poor and very bad at
 * overhangs, are own choices (audit MG-30).
 */
const PLA_FITS = { clamp: 0.05, push: 0.15, slide: 0.25, turn: 0.3 };
const WIDE_FITS = { clamp: 0.1, push: 0.2, slide: 0.3, turn: 0.35 };
const SPECIALCHEM = 'https://www.specialchem.com/plastics/guide/shrinkage';
const HUBS = 'https://www.hubs.com/knowledge-base/how-design-parts-fdm-3d-printing/';
const CHECKED = '2026-11-13';

type Span = [number, number];

/**
 * Density in g/cm³ and heat deflection temperature at 0.45 MPa (ISO 75; a few sheets use ASTM methods) in °C per type: the lowest and highest of the
 * makers' data sheets read on the date below. Only figures of printed specimens or of sheets that do not say how theirs
 * were made; annealed ones are left out, as a print is not annealed, and injection-moulded ones where others exist.
 * Where a sheet gives no figure, the field stays empty.
 */
const SHEETS_CHECKED = '2026-12-12';
const SHEETS: Record<string, { density: Span; hdt?: Span; note: string; sources: string[] }> = {
  PLA: {
    density: [1.17, 1.24],
    hdt: [53, 60],
    note: 'Prusament, PolyLite, eSUN PLA+.',
    sources: [
      'https://prusament.com/wp-content/uploads/2022/10/PLA_Prusament_TDS_2021_10_EN.pdf',
      'https://wiki.polymaker.com/polymaker-products/more-about-our-products/documents/technical-data-sheets/pla/polylite-tm-pla',
      'https://www.esun3d.com/media/esun/catalog/certification/product/PLA-Matte-1.75mm-3D-Filament-1KG/PLA_-TDS-EN-.pdf',
    ],
  },
  'PLA Matte': {
    density: [1.24, 1.37],
    hdt: [51, 55],
    note: 'eSUN (printed), Fiberlogy (specimen not stated); density also Panchroma Matte.',
    sources: [
      'https://www.esun3d.com/media/esun/catalog/certification/product/PLA-Matte/PLA-Matte_TDS_2025.06.19_1.pdf',
      'https://fiberlogy.com/en/product/matte-pla-filament/',
      'https://wiki.polymaker.com/polymaker-products/polymaker-filaments/technical-data-at-a-glance',
    ],
  },
  'PLA Silk': {
    density: [1.21, 1.32],
    hdt: [50, 55],
    note: 'eSUN, Fiberlogy (specimens not stated); density also Bambu Silk Dual Color.',
    sources: [
      'https://www.esunchina.net/uploads/Product_manuals_April_2022_release.pdf',
      'https://fiberlogy.com/app/uploads/2026/07/FIBERLOGY_FIBERSILK_TDS.pdf',
      'https://store.bblcdn.com/s7/default/a4cd7f733fca464999b4b1cfd073ee0a/Bambu_PLA_Silk_Dual_Color_Technical_Data_Sheet_.pdf',
    ],
  },
  'PLA-CF': {
    density: [1.21, 1.29],
    hdt: [53, 54],
    note: 'PolyLite PLA-CF, eSUN.',
    sources: [
      'https://wiki.polymaker.com/polymaker-products/more-about-our-products/documents/technical-data-sheets/pla/pla-cf',
      'https://www.esunchina.net/uploads/eSUN3Ddayinhaocai.pdf',
    ],
  },
  PETG: {
    density: [1.25, 1.3],
    hdt: [64, 78],
    note: 'Prusament, PolyLite, Polymaker, UltiMaker, eSUN.',
    sources: [
      'https://prusament.com/wp-content/uploads/2022/10/PETG_Prusament_TDS_2021_10_EN.pdf',
      'https://polymaker.com/download/824',
      'https://wiki.polymaker.com/polymaker-products/polymaker-filaments/technical-data-at-a-glance',
      'https://um-support-files.ultimaker.com/materials/2.85mm/tds/PETG/Ultimaker-PETG-TDS-v1.00.pdf',
      'https://www.esunchina.net/uploads/eSUN3Ddayinhaocai.pdf',
    ],
  },
  'PETG-CF': {
    density: [1.25, 1.3],
    hdt: [68, 69],
    note: 'One printed value: Fiberon PETG-rCF08, 68.6 °C; density also eSUN, Bambu.',
    sources: [
      'https://fiberon.polymaker.com/wp-content/uploads/TDS_FIBERON-PETG-rCF08_V1.0_EN.pdf',
      'https://www.esunchina.net/uploads/PETG-CF_TDS-V1-2024.07.25.pdf',
      'https://apple-tree.co.jp/wp/wp-content/themes/appletree/uploads/bambulab/datasheet/Bambu_PETG-CF_TDS_EN.pdf',
    ],
  },
  'PET-CF': {
    density: [1.29, 1.45],
    hdt: [75, 76],
    note: 'UltiMaker, eSUN as printed; annealed sheets reach far higher and are left out. Density also Bambu.',
    sources: [
      'https://um-support-files.ultimaker.com/materials/2.85mm/tds/PET-CF/UltiMaker-PETCF-TDS-v1.01.pdf',
      'https://www.esun3d.com/media/esun/catalog/certification/product/PETG-CF/PET-CF_TDS.pdf',
      'https://wiki.bambulab.com/filament-acc/petcf-ppacf/07689de83afd4cc480f136c7697e6de3.pdf',
    ],
  },
  ABS: {
    density: [1.04, 1.1],
    hdt: [78, 100],
    note: 'UltiMaker, PolyLite, eSUN.',
    sources: [
      'https://um-support-files.ultimaker.com/materials/2.85mm/tds/ABS/Ultimaker-ABS-TDS-v5.00.pdf',
      'https://polymaker.com/wp-content/uploads/lana-downloads/TDS_Polymaker_PolyLite-ABS_V5.6_2025-12-30_EN.pdf',
      'https://www.esunchina.net/uploads/eSUN3Ddayinhaocai.pdf',
    ],
  },
  'ABS-GF': {
    density: [1.07, 1.15],
    hdt: [90, 98],
    note: '3DXTech FibreX ABS+GF10, Fiberlogy; density also eSUN, Bambu.',
    sources: [
      'https://media.ic-find.com/datasheets/c195780fc19e436a4394f78860301e26.pdf',
      'https://fiberlogy.com/en/product/absgf-filament/',
      'https://www.esun3d.com/media/esun/catalog/certification/product/ABS-GF/ABS-GF_TDS_V1_2024.07.25.pdf',
      'https://wiki.bambulab.com/filament-acc/absgf-pa6gf/2450f3fe0251448c91c5a191b7cb6a1e.pdf',
    ],
  },
  ASA: {
    density: [1.05, 1.13],
    hdt: [93, 103],
    note: 'Prusament, Polymaker; density also Bambu.',
    sources: [
      'https://prusament.com/wp-content/uploads/2022/10/ASA_Prusament_TDS_2022_16_EN.pdf',
      'https://wiki.polymaker.com/polymaker-products/more-about-our-products/documents/technical-data-sheets/abs-asa/polymaker-tm-asa',
      'https://wiki.bambulab.com/filament-acc/abs-asa-pc/6eaf4c432d1d4014a1975e55a55ed00b.pdf',
    ],
  },
  'TPU 95A': {
    density: [1.21, 1.22],
    note: 'Density Bambu, Polymaker, eSUN, UltiMaker. UltiMaker alone states 50 °C; left out, as it says nothing about a part meant to give.',
    sources: [
      'https://store.bblcdn.com/58df32731eab4c90a7dac9b12e13ba88.pdf',
      'https://wiki.polymaker.com/polymaker-products/polymaker-filaments/technical-data-at-a-glance',
      'https://www.esunchina.net/uploads/eSUN3Ddayinhaocai.pdf',
      'https://um-support-files.ultimaker.com/materials/2.85mm/tds/TPU-95A/TDS-TPU95A-V2.01-250915.pdf',
    ],
  },
  'PA (Nylon)': {
    density: [1.01, 1.14],
    hdt: [89, 110],
    note: 'UltiMaker Nylon, Fillamentum FX256; density also eSUN, Polymaker.',
    sources: [
      'https://um-support-files.ultimaker.com/materials/2.85mm/tds/NYLON/Ultimaker-Nylon-TDS-v5.00.pdf',
      'https://fillamentum.com/wp-content/uploads/2020/10/Technical-Data-Sheet_Nylon-FX256.pdf',
      'https://www.esunchina.net/uploads/eSUN_ePA-Filament_TDS_V4.0.pdf',
      'https://wiki.polymaker.com/polymaker-products/polymaker-filaments/technical-data-at-a-glance',
    ],
  },
  'PA-CF': {
    density: [1.03, 1.24],
    hdt: [135, 135],
    note: 'One printed value: UltiMaker Nylon CF Slide; annealed sheets reach far higher and are left out. Density also eSUN, Polymaker.',
    sources: [
      'https://ultimaker.com/wp-content/uploads/2025/03/Nylon_CF_Slide-TDS-English-v1.00.pdf',
      'https://www.esun3d.com/media/esun/catalog/certification/product/PA-CF/eSUN_ePA-CF_Filament_TDS_V4.0.pdf',
      'https://wiki.polymaker.com/polymaker-products/polymaker-filaments/technical-data-at-a-glance',
    ],
  },
  'PA12-CF': {
    density: [1.06, 1.07],
    hdt: [132, 170],
    note: 'No printed value: Fiberlogy (specimen not stated) and eSUN (injection moulded); density also Fiberon.',
    sources: [
      'https://fiberlogy.com/en/filaments/nylon-en/nylon-pa12cf-en/',
      'https://www.esun3d.com/media/esun/catalog/certification/product/PA12_CF/PA12_CF_TDS_V1_2024.07.09.pdf',
      'https://fiberon.polymaker.com/wp-content/uploads/TDS_FIBERON-PA12-CF10_V1.1_EN.pdf',
    ],
  },
  PC: {
    density: [1.19, 1.22],
    hdt: [111, 114],
    note: 'Prusament PC Blend, PolyLite PC, PolyMax PC.',
    sources: [
      'https://prusament.com/wp-content/uploads/2022/10/PCBlend_Prusament_TDS_2022_16_EN.pdf',
      'https://wiki.polymaker.com/polymaker-products/more-about-our-products/documents/technical-data-sheets/polycarbonate/polylite-tm-pc',
      'https://polymaker.com/wp-content/uploads/TDS_Polymaker_PolyMax-PC_V5.5_2026-01-05_EN.pdf',
    ],
  },
  HIPS: {
    density: [1.02, 1.05],
    hdt: [83, 91],
    note: 'Ultrafuse HiPS, Fiberlogy (specimens not stated); density also eSUN.',
    sources: [
      'https://move.forward-am.com/hubfs/AES%20Documentation/Support%20Filaments/HiPS/TDS/Ultrafuse_HiPS_TDS_EN_v2.2.pdf',
      'https://fiberlogy.com/en/product/hips-filament/',
      'https://www.esun3d.com/media/esun/catalog/certification/product/HIPS/eSUN_HIPS_Filament_TDS_V4.0.pdf',
    ],
  },
  PP: {
    density: [0.89, 0.96],
    hdt: [54, 69],
    note: 'UltiMaker PP, Ultrafuse PP; density also Verbatim, Fillamentum.',
    sources: [
      'https://um-support-files.ultimaker.com/materials/2.85mm/tds/PP/Ultimaker-PP-TDS-v3.00.pdf',
      'https://forward-am.com/wp-content/uploads/2021/07/Ultrafuse_PP_TDS_EN_v4.0.pdf',
      'https://i-am-marketplace.com/wp-content/uploads/2025/10/ExtendedTDS_Ultrafuse_PP_V1.4.pdf',
      'https://3d-druckershop.com/mediafiles/Sonstiges/Datenblaetter/Filament/Verbatim/PP_Datasheet_2018_EN.pdf',
      'https://fillamentum.com/wp-content/uploads/2020/10/Technical-Data-Sheet_PP-2320.pdf',
    ],
  },
};

function figures(name: string): Pick<CatalogMaterial, 'density' | 'hdt' | 'sheets'> {
  const sheet = SHEETS[name];
  if (!sheet) throw new Error(`no data sheets for ${name}`);
  const { density, hdt, note, sources } = sheet;
  return { density, ...(hdt ? { hdt } : {}), sheets: { sources, checked: SHEETS_CHECKED, note } };
}

const entry = (name: string, overhang: number, shrink: number, clearance: MaterialProfile['clearance'], source: string, note: string): CatalogMaterial => ({
  name,
  overhang,
  holeShrink: hole(shrink),
  shrink,
  clearance: { ...clearance },
  source,
  checked: CHECKED,
  note,
  ...figures(name),
});

export const MATERIAL_CATALOG: readonly CatalogMaterial[] = [
  entry('PLA', 45, 0.4, PLA_FITS, HUBS, 'Overhang 45° as in the Hubs guide; shrinkage 0.3-0.5 % (SpecialChem, PLA injection moulding); fits from Prusa (0.3) and Xometry (0.2-0.3).'),
  entry('PLA Matte', 45, 0.4, PLA_FITS, HUBS, 'Derived: no source for the matte type, so the values of PLA.'),
  entry('PLA Silk', 45, 0.4, PLA_FITS, HUBS, 'Derived: no source for the silk type, so the values of PLA.'),
  entry('PLA-CF', 45, 0.4, PLA_FITS, 'https://wiki.bambulab.com/en/knowledge-sharing/3d-prints-shrinkage', 'Derived: fibres limit the shrinkage of the base polymer (Bambu Lab), by how much no source says, so the values of PLA.'),
  entry('PETG', 40, 0.6, WIDE_FITS, 'https://help.prusa3d.com/article/petg_2059', 'Shrinkage 0.2-1.0 % (SpecialChem, the middle); Prusa: "does not shrink or warp", no number. Prusa calls its overhangs poor, 40° own choice.'),
  entry('PETG-CF', 40, 0.6, WIDE_FITS, 'https://wiki.bambulab.com/en/knowledge-sharing/3d-prints-shrinkage', 'Derived: fibres limit the shrinkage (Bambu Lab), by how much no source says, so the values of PETG.'),
  // The Raise3D PET-CF data sheet's "no significant dimensional shrinkage along the XY-axes" is after annealing, not on cooling.
  entry('PET-CF', 40, 0.6, WIDE_FITS, SPECIALCHEM, 'Shrinkage of PET with 30 % glass fibre 0.2-1.0 % (SpecialChem; none for carbon fibre); overhang and fits as PETG.'),
  entry('ABS', 45, 1.5, WIDE_FITS, 'https://help.prusa3d.com/article/abs_2058', 'Shrinkage 1-2 % on prints (Prusa, the middle; SpecialChem\'s moulding range is 0.7-1.6 %); fits wider for warping.'),
  entry('ABS-GF', 45, 0.25, WIDE_FITS, 'https://help.prusa3d.com/article/composite-materials-filled-with-carbon-kevlar-or-glass_167387', 'No number for ABS-GF: the nearest is ABS/PC with 20 % glass fibre, 0.2-0.3 % (SpecialChem, the middle); glass fibres keep the size stable (Prusa).'),
  entry('ASA', 45, 0.55, WIDE_FITS, 'https://help.prusa3d.com/article/asa_1809', 'Shrinkage 0.4-0.7 % (SpecialChem); Prusa: ASA warps less than ABS, but its main disadvantage is still significant warping, so fits as ABS.'),
  entry('TPU 95A', 35, 0, { clamp: 0, push: 0.1, slide: 0.3, turn: 0.4 }, 'https://help.prusa3d.com/article/flexible-materials_2057', 'Prusa: little to no shrinking and very bad overhangs, no numbers; shrinkage 0, overhang 35° and fits are own choices.'),
  entry('PA (Nylon)', 45, 1.25, WIDE_FITS, SPECIALCHEM, 'Nylon filaments are PA6, PA12 or blends: PA6 0.5-1.5 % and PA12 0.7-2.0 % (SpecialChem), the middle of 0.5-2.0 %; warping is its main disadvantage (Prusa).'),
  entry('PA-CF', 45, 0.75, WIDE_FITS, 'https://filament2print.com/en/blog/contrazioni-warping-stampa-3d', 'Fibre-reinforced nylon 0.5-1.0 % (SpecialChem\'s table as Filament2Print quotes it, the middle); carbon-filled PA warps much less (Prusa).'),
  // The Raise3D PA12-CF data sheet's "no significant dimensional shrinkage in XY-axis" is after annealing, not on cooling.
  entry('PA12-CF', 45, 0.75, WIDE_FITS, 'https://filament2print.com/en/blog/contrazioni-warping-stampa-3d', 'As PA-CF: fibre-reinforced nylon 0.5-1.0 %, the middle. SpecialChem lists fibre-reinforced PA12 at 0.7-2.0 %, the range of plain PA12.'),
  entry('PC', 45, 0.85, WIDE_FITS, 'https://help.prusa3d.com/article/polycarbonate-pc_165812', 'Shrinkage of high-heat PC 0.7-1.0 % (SpecialChem, none for plain PC); high warping (Prusa), fits as ABS.'),
  entry('HIPS', 45, 0.5, PLA_FITS, 'https://help.prusa3d.com/article/hips_167118', 'Shrinkage 0.2-0.8 % (SpecialChem); Prusa says HIPS shrinks much less than ABS; fits as PLA.'),
  entry('PP', 45, 2, WIDE_FITS, SPECIALCHEM, 'Shrinkage of PP 1.0-3.0 % (SpecialChem, homopolymer; copolymer 2.0-3.0 %), the middle; high warping, the largest allowance.'),
];
