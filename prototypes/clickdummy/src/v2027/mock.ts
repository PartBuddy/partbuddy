/** Demo data; every visible word lives in the texts (mock.*), so English shows English names. */
export interface Project {
  id: string;
  when: 'hours2' | 'yesterday' | 'days3' | 'lastWeek';
  check: 'ready' | 'warn' | 'unchecked';
  tag: string;
  img: string;
  favorite: boolean;
}

export const projects: Project[] = [
  { id: 'holder', when: 'hours2', check: 'ready', tag: 'workshop', img: 'wandhalter', favorite: true },
  { id: 'clip', when: 'yesterday', check: 'warn', tag: 'cable', img: 'kabelclip', favorite: false },
  { id: 'sensor', when: 'days3', check: 'unchecked', tag: 'electronics', img: 'sensor', favorite: true },
  { id: 'hingeBox', when: 'lastWeek', check: 'unchecked', tag: 'mechanics', img: 'scharnierbox-offen', favorite: false },
];

export const templates = [
  { id: 'wallHolder', img: 'wandhalter' },
  { id: 'housing', img: 'gehaeuse' },
  { id: 'hingedBox', img: 'scharnierbox' },
  { id: 'sign', img: 'schild' },
  { id: 'slideStop', img: 'anschlag' },
];

export const bodies = ['base', 'hook', 'hole1', 'hole2'] as const;

export const parameters = [
  { id: 'plateHeight', value: 80 },
  { id: 'hookWidth', value: 38 },
  { id: 'hookDepth', value: 45 },
  { id: 'wall', value: 3.2 },
  { id: 'holeDiameter', value: 4.5 },
];

export type SettingsSection = 'general' | 'assistant' | 'print' | 'viewport' | 'shortcuts' | 'about';
export const settingsSections: SettingsSection[] = ['general', 'assistant', 'print', 'viewport', 'shortcuts', 'about'];

/** One index for the settings dialog and the command search (concept §5). */
export const settingsIndex: { id: string; section: SettingsSection }[] = [
  { id: 'language', section: 'general' },
  { id: 'theme', section: 'general' },
  { id: 'zoom', section: 'general' },
  { id: 'startWith', section: 'general' },
  { id: 'contrast', section: 'general' },
  { id: 'provider', section: 'assistant' },
  { id: 'model', section: 'assistant' },
  { id: 'checkEachStep', section: 'assistant' },
  { id: 'printer', section: 'print' },
  { id: 'material', section: 'print' },
  { id: 'nozzle', section: 'print' },
  { id: 'navigation', section: 'viewport' },
  { id: 'quality', section: 'viewport' },
  { id: 'projection', section: 'viewport' },
];

export const asset = (name: string) => `${import.meta.env.BASE_URL}v2027/${name}.webp`;
