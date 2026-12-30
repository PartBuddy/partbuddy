import { z } from 'zod';

import { agentKindSchema, displayModeSchema, gpuPreferenceSchema, languageSchema, modelChoiceSchema, navigationSchema, phaseChoicesSchema, projectionSchema, spaceMouseSpeedSchema, startPageSchema, themeSchema, viewportQualitySchema, zoomSchema, type SettingsReset } from './contract';

/**
 * Every stored setting of the installation with its type, default and validation, in one place.
 * A value that does not fit reads as its default, but stays in the file until the user changes
 * that setting, so nothing a newer or older PartBuddy wrote is thrown away.
 */
export const settingsSchema = z.object({
  language: languageSchema.catch('system'),
  theme: themeSchema.catch('system'),
  /** An absolute folder the user chose; null is Documents\PartBuddy. */
  projectsFolder: z.string().max(1000).nullable().catch(null),
  /** The size of the whole interface (Electron zoom factor). */
  zoom: zoomSchema.catch(1),
  /** The start page or the last project when PartBuddy starts. */
  startPage: startPageSchema.catch('home'),
  /** The installed app looks for a new version once after the start. */
  checkUpdates: z.boolean().catch(true),
  /** Frame rate, frame time, triangles and draw calls over the 3D view (issue #484). */
  viewportStats: z.boolean().catch(false),
  /** Resolution, anti-aliasing and shadows of the 3D view (issue #484). */
  viewportQuality: viewportQualitySchema.catch('auto'),
  /** The projection the 3D view starts with (A14). */
  projection: projectionSchema.catch('perspective'),
  /** The display mode the 3D view starts with (A14). */
  displayMode: displayModeSchema.catch('shadedEdges'),
  /** Mouse navigation like another program (B14). */
  navigation: navigationSchema.catch('partbuddy'),
  /** Touchpad swipe pans, pinch zooms, Shift+swipe turns (B14). */
  touchpadGestures: z.boolean().catch(true),
  /** The 3D mouse's speed and directions (B15). */
  spaceMouseSpeed: spaceMouseSpeedSchema.catch('normal'),
  spaceMouseInvertRotate: z.boolean().catch(false),
  spaceMouseInvertPan: z.boolean().catch(false),
  /** The graphics card PartBuddy asks for; applies at the next start (issue #484). */
  gpuPreference: gpuPreferenceSchema.catch('auto'),
  /** Draws with the CPU instead of the graphics card, for drivers that fail; applies at the next start. */
  softwareRendering: z.boolean().catch(false),
  /** The first-start setup (B9) was finished or skipped. */
  setupDone: z.boolean().catch(false),
  /** The assistant may search the web and read pages (B7). */
  webResearch: z.boolean().catch(true),
  /** Claude Code may run with an API key (off by default, decided 2026-11-04). */
  claudeApiBilling: z.boolean().catch(false),
  /** Model and effort per route for new chats (B1); entries that do not fit are skipped one by one. */
  models: z
    .record(z.string(), z.unknown())
    .transform((stored) => {
      const models: Partial<Record<z.infer<typeof agentKindSchema>, z.infer<typeof modelChoiceSchema>>> = {};
      for (const [route, choice] of Object.entries(stored)) {
        const kind = agentKindSchema.safeParse(route);
        const parsed = modelChoiceSchema.safeParse(choice);
        if (kind.success && parsed.success) models[kind.data] = parsed.data;
      }
      return models;
    })
    .catch({}),
  /** The model per step of the assistant's work, per route, for new chats (issue #446); entries that do not fit are skipped. */
  phaseModels: z
    .record(z.string(), z.unknown())
    .transform((stored) => {
      const phases: Partial<Record<z.infer<typeof agentKindSchema>, z.infer<typeof phaseChoicesSchema>>> = {};
      for (const [route, choices] of Object.entries(stored)) {
        const kind = agentKindSchema.safeParse(route);
        const parsed = phaseChoicesSchema.safeParse(choices);
        if (kind.success && parsed.success) phases[kind.data] = parsed.data;
      }
      return phases;
    })
    .catch({}),
});

export type Settings = z.infer<typeof settingsSchema>;
export type SettingKey = keyof Settings;

/** What "reset" puts back per section of the settings dialog; the first-start flag is never reset. */
export const RESET_KEYS: Record<Exclude<SettingsReset, 'solidcraft' | 'print' | 'all'>, readonly SettingKey[]> = {
  general: ['language', 'theme', 'projectsFolder', 'zoom', 'startPage'],
  viewport: ['viewportQuality', 'projection', 'displayMode', 'navigation', 'touchpadGestures', 'spaceMouseSpeed', 'spaceMouseInvertRotate', 'spaceMouseInvertPan', 'viewportStats', 'gpuPreference', 'softwareRendering'],
  assistant: ['webResearch', 'claudeApiBilling', 'models', 'phaseModels'],
};

/**
 * The files of PartBuddy before 2026-11-07, one per area, mapped to the keys they held. They are
 * read once into the new file and left in place, so an older PartBuddy still finds its settings.
 */
export const LEGACY_FILES = {
  'general.json': ['language', 'projectsFolder', 'setupDone'],
  'appearance.json': ['theme'],
  'assistant-settings.json': ['claudeApiBilling', 'webResearch', 'models'],
} as const satisfies Record<string, readonly SettingKey[]>;
