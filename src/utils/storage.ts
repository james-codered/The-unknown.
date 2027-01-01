import { ChapterId, GameSettings, PlayerSaveData } from '../types/game';

const SAVE_KEY = 'the_unknown_save_v1';
const SETTINGS_KEY = 'the_unknown_settings_v1';

export const DEFAULT_SETTINGS: GameSettings = {
  graphics: 'high',
  cameraSensitivity: 1.0,
  cameraDistance: 5.0,
  invertCameraY: false,
  masterVolume: 0.78,
  musicVolume: 0.55,
  sfxVolume: 0.85,
  dialogueVolume: 0.9,
  subtitlesEnabled: true,
  subtitleSize: 'medium',
  interactionAssist: true,
  difficulty: 'balanced',
  touchControlsEnabled:
    typeof window !== 'undefined' &&
    ('ontouchstart' in window || navigator.maxTouchPoints > 0),
  touchControlsOpacity: 0.82,
  touchControlsScale: 1.0,
};

export function createFreshSave(chapter: ChapterId = 1): PlayerSaveData {
  const spawnMap: Record<ChapterId, [number, number, number]> = {
    1: [-1.8, 0, 1.5],
    2: [0, 0, 10.5],
    3: [0, 0, 10.5],
  };

  return {
    currentChapter: chapter,
    unlockedChapters: chapter === 1 ? [1] : chapter === 2 ? [1, 2] : [1, 2, 3],
    checkpointId: `ch${chapter}_start`,
    playerPosition: spawnMap[chapter],
    playerYaw: Math.PI,
    evidenceIds: [],
    connectedClueIds: [],
    flags: {},
    decisions: {},
    relationships: {
      marcus: 0,
      sarah: 0,
    },
    zone: 'main',
    objectiveText:
      chapter === 1
        ? 'Check your phone on the desk by the window.'
        : chapter === 2
          ? 'Speak with Sarah near the ticket concourse.'
          : 'Slip past reception and find a security keycard.',
    savedAt: new Date().toISOString(),
    hasActiveGame: true,
  };
}

export function loadSave(): PlayerSaveData | null {
  try {
    const raw = window.localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PlayerSaveData;
    if (!parsed || typeof parsed.currentChapter !== 'number') return null;
    return parsed;
  } catch {
    return null;
  }
}

export function persistSave(save: PlayerSaveData): void {
  try {
    const updated: PlayerSaveData = {
      ...save,
      savedAt: new Date().toISOString(),
    };
    window.localStorage.setItem(SAVE_KEY, JSON.stringify(updated));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadSettings(): GameSettings {
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...(JSON.parse(raw) as Partial<GameSettings>) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function persistSettings(settings: GameSettings): void {
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage errors
  }
}
