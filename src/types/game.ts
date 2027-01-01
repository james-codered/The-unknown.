export type ChapterId = 1 | 2 | 3;

export type ScreenMode =
  | 'menu'
  | 'intro'
  | 'playing'
  | 'dialogue'
  | 'inspect'
  | 'investigation'
  | 'paused'
  | 'settings'
  | 'chapters'
  | 'credits'
  | 'chapterEnd'
  | 'caught'
  | 'ending';

export type GraphicsQuality = 'low' | 'medium' | 'high';
export type DifficultyLevel = 'story' | 'balanced' | 'tense';
export type SubtitleSize = 'small' | 'medium' | 'large';

export interface GameSettings {
  graphics: GraphicsQuality;
  cameraSensitivity: number; // 0.4 - 2.0
  cameraDistance: number; // 3.4 - 7.5
  invertCameraY: boolean;
  masterVolume: number; // 0 - 1
  musicVolume: number; // 0 - 1
  sfxVolume: number; // 0 - 1
  dialogueVolume: number; // 0 - 1
  subtitlesEnabled: boolean;
  subtitleSize: SubtitleSize;
  interactionAssist: boolean;
  difficulty: DifficultyLevel;
  touchControlsEnabled: boolean;
  touchControlsOpacity: number; // 0.4 - 1.0
  touchControlsScale: number; // 0.8 - 1.25
}

export type EvidenceCategory = 'evidence' | 'document' | 'recording' | 'photo';

export interface EvidenceItem {
  id: string;
  chapter: ChapterId;
  title: string;
  subtitle: string;
  category: EvidenceCategory;
  summary: string;
  detailText: string;
  visualType:
    | 'phone'
    | 'erased_photo'
    | 'coffee_note'
    | 'keys'
    | 'laptop'
    | 'ticket'
    | 'newspaper'
    | 'ledger'
    | 'board_time'
    | 'negative'
    | 'archive_memo'
    | 'recorder'
    | 'keycard'
    | 'terminal'
    | 'subject_file';
  boardX: number;
  boardY: number;
  transcript?: string[];
  codeHint?: string;
}

export interface ClueConnection {
  id: string;
  fromId: string;
  toId: string;
  title: string;
  insight: string;
}

export interface CharacterProfile {
  id: 'daniel' | 'marcus' | 'sarah' | 'elias' | 'director';
  name: string;
  role: string;
  age: string;
  firstSeenChapter: ChapterId;
  summary: string;
  notes: string[];
}

export interface DialogueChoice {
  id: string;
  text: string;
  nextNodeId: string | null;
  setFlag?: string;
  relationshipDelta?: { character: 'marcus' | 'sarah'; delta: number };
  decisionLog?: { key: string; value: string };
}

export interface DialogueNode {
  id: string;
  speaker: string;
  role?: string;
  text: string;
  nextNodeId?: string | null;
  choices?: DialogueChoice[];
  cameraHint?: 'daniel' | 'marcus' | 'sarah' | 'wide' | 'overShoulder';
  triggerFlag?: string;
  unlockEvidenceId?: string;
  audioCue?: 'phone' | 'anomaly' | 'recorder' | 'alarm' | 'voice';
}

export interface InteractableMeta {
  id: string;
  label: string;
  verb: 'Examine' | 'Pick up' | 'Read' | 'Open' | 'Interact' | 'Talk' | 'Use';
  chapter: ChapterId;
  position: [number, number, number];
  radius: number;
  requiresFlag?: string;
  hiddenAfterFlag?: string;
  locationLabel?: string;
}

export interface PhoneMessage {
  id: string;
  sender: string;
  time: string;
  body: string;
  incoming: boolean;
  highlight?: boolean;
}

export interface MissionStep {
  id: string;
  label: string;
  requiredFlag: string;
  optional?: boolean;
}

export interface CheckpointSnapshot {
  id: string;
  label: string;
  chapter: ChapterId;
  zone: 'main' | 'underground';
  playerPosition: [number, number, number];
  playerYaw: number;
  flags: Record<string, boolean>;
  evidenceIds: string[];
  objectiveText: string;
}

export interface PlayerSaveData {
  currentChapter: ChapterId;
  unlockedChapters: ChapterId[];
  checkpointId: string;
  playerPosition: [number, number, number];
  playerYaw: number;
  evidenceIds: string[];
  connectedClueIds: string[];
  flags: Record<string, boolean>;
  decisions: Record<string, string>;
  relationships: {
    marcus: number;
    sarah: number;
  };
  zone: 'main' | 'underground';
  objectiveText: string;
  savedAt: string;
  hasActiveGame: boolean;
  checkpoints?: Record<string, CheckpointSnapshot>;
}

export interface ActiveInspectState {
  type:
    | 'phone'
    | 'erased_photo'
    | 'document'
    | 'keypad'
    | 'recorder'
    | 'subject_file'
    | 'terminal';
  title: string;
  subtitle?: string;
  evidenceId?: string;
  content?: string[];
  visualType?: EvidenceItem['visualType'];
  keypadTarget?: string;
  keypadHint?: string;
  onSuccessFlag?: string;
}

export interface SubtitleState {
  speaker: string;
  text: string;
  expiresAt: number;
}
