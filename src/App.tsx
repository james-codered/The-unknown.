import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  CHAPTERS,
  DIALOGUE_NODES,
  EVIDENCE_ITEMS,
  INITIAL_MESSAGES,
  MISSION_STEPS,
  SECOND_UNKNOWN_MESSAGE,
  getInitialObjective,
} from './data/storyData';
import { AudioManager } from './game/audio';
import { GameEngine } from './game/GameEngine';
import { GuardAlertState } from './game/sceneTypes';
import {
  ActiveInspectState,
  ChapterId,
  CheckpointSnapshot,
  DialogueChoice,
  DialogueNode,
  GameSettings,
  InteractableMeta,
  PhoneMessage,
  PlayerSaveData,
  ScreenMode,
  SubtitleState,
} from './types/game';
import {
  createFreshSave,
  loadSave,
  loadSettings,
  persistSave,
  persistSettings,
} from './utils/storage';
import {
  clearCustomDanielGlb,
  loadCustomDanielGlb,
  saveCustomDanielGlb,
} from './utils/customDanielStore';
import { CustomDanielStoryPose } from './game/customDanielController';
import { MainMenu } from './components/MainMenu';
import { GameHUD } from './components/GameHUD';
import { DialogueBox } from './components/DialogueBox';
import { InvestigationMenu } from './components/InvestigationMenu';
import { InspectModal } from './components/InspectModal';
import { PauseMenu } from './components/PauseMenu';
import { CustomDanielUiState, SettingsMenu } from './components/SettingsMenu';
import { ChaptersModal } from './components/ChaptersModal';
import { CreditsModal } from './components/CreditsModal';

const CONFIDENT_DIALOGUE_IDS = new Set<string>([
  'ch1_marcus_close',
  'ch1_marcus_close_secret',
  'ch1_ending_monologue',
  'ch2_sarah_honest',
  'ch2_sarah_after_unlock',
  'ch3_finale_discovery',
]);

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const audioRef = useRef<AudioManager | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const subtitleTimerRef = useRef<number | null>(null);

  const [settings, setSettings] = useState<GameSettings>(() => loadSettings());
  const [save, setSave] = useState<PlayerSaveData>(() => loadSave() ?? createFreshSave(1));
  const [hasStoredSave, setHasStoredSave] = useState<boolean>(() => Boolean(loadSave()?.hasActiveGame));

  const [screen, setScreen] = useState<ScreenMode>('menu');
  const [returnScreen, setReturnScreen] = useState<ScreenMode>('menu');
  const [nearby, setNearby] = useState<InteractableMeta | null>(null);
  const [suspicion, setSuspicion] = useState(0);
  const [alertState, setAlertState] = useState<GuardAlertState>('patrol');
  const [isHidden, setIsHidden] = useState(false);
  const [isCrouching, setIsCrouching] = useState(false);

  const [activeDialogue, setActiveDialogue] = useState<DialogueNode | null>(null);
  const [activeInspect, setActiveInspect] = useState<ActiveInspectState | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [subtitle, setSubtitle] = useState<SubtitleState | null>(null);
  const [introTextVisible, setIntroTextVisible] = useState(false);
  const [chapterEndNext, setChapterEndNext] = useState<ChapterId | null>(null);
  const [customDaniel, setCustomDaniel] = useState<CustomDanielUiState>({
    active: false,
    fileName: null,
    byteLength: null,
    busy: false,
    message: null,
    error: null,
  });

  const showToast = useCallback((text: string) => {
    setToast(text);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  const flashSubtitle = useCallback((speaker: string, text: string, durationMs = 4500) => {
    setSubtitle({ speaker, text, expiresAt: Date.now() + durationMs });
    if (subtitleTimerRef.current) window.clearTimeout(subtitleTimerRef.current);
    subtitleTimerRef.current = window.setTimeout(() => setSubtitle(null), durationMs);
  }, []);

  const updateSave = useCallback((updater: (prev: PlayerSaveData) => PlayerSaveData) => {
    setSave((prev) => {
      const next = updater(prev);
      persistSave(next);
      setHasStoredSave(true);
      return next;
    });
  }, []);

  const unlockEvidence = useCallback(
    (evidenceId: string) => {
      const item = EVIDENCE_ITEMS.find((e) => e.id === evidenceId);
      updateSave((prev) => {
        if (prev.evidenceIds.includes(evidenceId)) return prev;
        return { ...prev, evidenceIds: [...prev.evidenceIds, evidenceId] };
      });
      if (item) {
        showToast(`Evidence added: ${item.title}`);
      }
    },
    [showToast, updateSave],
  );

  const saveCheckpointSnapshot = useCallback(
    (
      id: string,
      label: string,
      overrides?: {
        zone?: 'main' | 'underground';
        position?: [number, number, number];
        yaw?: number;
        objectiveText?: string;
        extraFlag?: string;
        extraEvidenceId?: string;
      },
    ) => {
      const tr = engineRef.current?.getPlayerTransform();
      updateSave((prev) => {
        const nextFlags = overrides?.extraFlag
          ? { ...prev.flags, [overrides.extraFlag]: true }
          : { ...prev.flags };
        const nextEvidence =
          overrides?.extraEvidenceId && !prev.evidenceIds.includes(overrides.extraEvidenceId)
            ? [...prev.evidenceIds, overrides.extraEvidenceId]
            : [...prev.evidenceIds];
        const nextZone = overrides?.zone ?? prev.zone;
        const nextPos = overrides?.position ?? tr?.position ?? prev.playerPosition;
        const nextYaw = overrides?.yaw ?? tr?.yaw ?? prev.playerYaw;
        const nextObjective = overrides?.objectiveText ?? prev.objectiveText;
        const snapshot: CheckpointSnapshot = {
          id,
          label,
          chapter: prev.currentChapter,
          zone: nextZone,
          playerPosition: nextPos,
          playerYaw: nextYaw,
          flags: nextFlags,
          evidenceIds: nextEvidence,
          objectiveText: nextObjective,
        };
        return {
          ...prev,
          flags: nextFlags,
          evidenceIds: nextEvidence,
          zone: nextZone,
          playerPosition: nextPos,
          playerYaw: nextYaw,
          objectiveText: nextObjective,
          checkpointId: id,
          checkpoints: {
            ...(prev.checkpoints ?? {}),
            [id]: snapshot,
          },
        };
      });
    },
    [updateSave],
  );

  const setStoryFlag = useCallback(
    (flag: string, nextObjective?: string) => {
      updateSave((prev) => {
        const nextFlags = { ...prev.flags, [flag]: true };
        let unlocked = prev.unlockedChapters;
        if (flag === 'ch1_complete' && !unlocked.includes(2)) {
          unlocked = [...unlocked, 2];
        }
        if (flag === 'ch2_complete' && !unlocked.includes(3)) {
          unlocked = [...unlocked, 3];
        }
        return {
          ...prev,
          flags: nextFlags,
          unlockedChapters: unlocked,
          objectiveText: nextObjective ?? prev.objectiveText,
        };
      });
    },
    [updateSave],
  );

  const openDialogue = useCallback((nodeId: string) => {
    const node = DIALOGUE_NODES[nodeId];
    if (!node) return;
    setActiveDialogue(node);
    setScreen('dialogue');
    engineRef.current?.setDialogueCamera(node.cameraHint ?? null);
    if (node.audioCue === 'phone') audioRef.current?.playPhoneNotification();
    if (node.audioCue === 'anomaly') audioRef.current?.playAnomalySting();
    if (node.audioCue === 'alarm') {
      engineRef.current?.setAlarmActive(true);
    }
    if (node.audioCue === 'voice') audioRef.current?.playAnomalySting();
    if (node.unlockEvidenceId) unlockEvidence(node.unlockEvidenceId);
  }, [unlockEvidence]);

  // Ref holding fresh interaction handler for Three.js engine callback
  const handleInteractRef = useRef<(item: InteractableMeta) => void>(() => {});
  handleInteractRef.current = (item: InteractableMeta) => {
    audioRef.current?.unlock();
    audioRef.current?.playUiClick();

    // === CHAPTER 1 ===
    if (item.id === 'ch1_phone') {
      unlockEvidence('ch1_message');
      audioRef.current?.playPhoneNotification();
      setActiveInspect({
        type: 'phone',
        title: 'Daniel’s Phone',
        subtitle: 'Messages · 08:03',
        evidenceId: 'ch1_message',
      });
      setScreen('inspect');
      if (!save.flags['checked_phone']) {
        setStoryFlag('checked_phone', 'Talk to Marcus about the message.');
      }
      return;
    }

    if (item.id === 'ch1_marcus') {
      if (!save.flags['checked_phone']) {
        flashSubtitle('Daniel', 'I should check my phone on the desk first.');
        return;
      }
      openDialogue('ch1_marcus_intro');
      return;
    }

    if (item.id === 'ch1_photo') {
      unlockEvidence('ch1_photo');
      audioRef.current?.playAnomalySting();
      setActiveInspect({
        type: 'erased_photo',
        title: 'Erased Pier Photograph',
        subtitle: 'Framed Print · Apartment 4B',
        visualType: 'erased_photo',
        content: [
          'Daniel’s arm curves around empty air beside the riverfront railing. A faint seam runs through the grain where someone once stood.',
        ],
      });
      setScreen('inspect');
      return;
    }

    if (item.id === 'ch1_laptop') {
      unlockEvidence('ch1_laptop');
      setActiveInspect({
        type: 'document',
        title: 'Personal Laptop — October Log',
        subtitle: 'Local Calendar Draft',
        content: [
          'Three consecutive days (Oct 14 – Oct 17) contain zero messages, receipts, or location entries.',
          'A single unsent draft note sits at the bottom:',
          '"Meet near Platform 3 before 04:20. Don’t trust the updated schedule."',
        ],
      });
      setScreen('inspect');
      return;
    }

    if (item.id === 'ch1_coffee') {
      setActiveInspect({
        type: 'document',
        title: 'Marcus’s Note',
        subtitle: 'Kitchen Table',
        content: [
          '"Left fresh coffee on the counter. If you’re heading downtown later, call before the rain hits. — M"',
        ],
      });
      setScreen('inspect');
      return;
    }

    if (item.id === 'ch1_window') {
      setActiveInspect({
        type: 'document',
        title: 'Aster City Overlook',
        subtitle: 'North Window · 08:04',
        content: [
          'Morning traffic moves calmly along Riverfront Avenue. Commuter rails glide past glass towers under muted blue skies.',
          'Nothing outside looks wrong — yet the anonymous text says today was edited before Daniel even woke up.',
        ],
      });
      setScreen('inspect');
      return;
    }

    if (item.id === 'ch1_door') {
      if (!save.flags['photo_anomaly_done']) {
        flashSubtitle('Daniel', 'Wait — I should check the phone, talk to Marcus, and look at the framed photo before leaving.');
        return;
      }
      audioRef.current?.playDoorOpen();
      setStoryFlag('ch1_door_open');
      openDialogue('ch1_ending_monologue');
      return;
    }

    // === CHAPTER 2 ===
    if (item.id === 'ch2_sarah') {
      if (save.flags['records_unlocked']) {
        openDialogue('ch2_sarah_after_unlock');
      } else {
        openDialogue('ch2_sarah_intro');
      }
      return;
    }

    if (item.id === 'ch2_board') {
      unlockEvidence('ch2_board');
      if (save.evidenceIds.includes('ch2_ticket') && !save.flags['found_code_clues']) {
        setStoryFlag('found_code_clues');
        showToast('Code clues combined: 04 + 17');
      }
      setActiveInspect({
        type: 'document',
        title: 'Frozen Departures Board',
        subtitle: 'Concourse Clues',
        content: [
          'The mechanical flap board stopped mid-cycle when the power cut out:',
          '04:17 — OLD HARBOR LINE — PLATFORM 3 — SUSPENDED',
          'Departure Hour Clue: 04',
        ],
      });
      setScreen('inspect');
      return;
    }

    if (item.id === 'ch2_ticket') {
      unlockEvidence('ch2_ticket');
      setStoryFlag('picked_ticket');
      if (save.evidenceIds.includes('ch2_board') && !save.flags['found_code_clues']) {
        setStoryFlag('found_code_clues');
        showToast('Code clues combined: 04 + 17');
      }
      setActiveInspect({
        type: 'document',
        title: 'Elias’s Transit Receipt',
        subtitle: 'Found in Ticket Booth',
        content: [
          'ASTER CENTRAL TRANSIT — ISSUED OCT 14',
          'HOLDER: E. VANCE · LOCKER / ARCHIVE REF: 17',
          'Scribbled on the back: "Records door keypad = departure hour + locker ref."',
        ],
      });
      setScreen('inspect');
      return;
    }

    if (item.id === 'ch2_lockers') {
      setActiveInspect({
        type: 'document',
        title: 'Station Locker 17',
        subtitle: 'East Walkway',
        content: [
          'The padlock has been snapped cleanly off. Inside the steel locker, only a faint strip of white chalk marks the rear wall: "017".',
          'Whoever cleared this out left in a hurry.',
        ],
      });
      setScreen('inspect');
      return;
    }

    if (item.id === 'ch2_keypad') {
      if (save.flags['records_unlocked']) {
        flashSubtitle('Daniel', 'The records room door is already open.');
        return;
      }
      setActiveInspect({
        type: 'keypad',
        title: 'Records Room Keypad',
        subtitle: '4-Digit Security Lock',
        keypadTarget: '0417',
        keypadHint:
          'Combine the frozen departure hour from the board with the locker reference on Elias’s receipt.',
      });
      setScreen('inspect');
      return;
    }

    if (item.id === 'ch2_negative') {
      unlockEvidence('ch2_negative');
      audioRef.current?.playAnomalySting();
      setActiveInspect({
        type: 'erased_photo',
        title: 'Unaltered Photo Negative',
        subtitle: 'Records Room Light Table',
        visualType: 'negative',
        content: [
          'The original frame reveals Elias Vance standing right beside Daniel, holding a brass key tag marked 017.',
        ],
      });
      setScreen('inspect');
      return;
    }

    if (item.id === 'ch2_ledger') {
      unlockEvidence('ch2_ledger');
      setActiveInspect({
        type: 'document',
        title: 'Archive Directive Memo',
        subtitle: 'Division 4 — Transfer Order',
        content: [
          'All physical backups tied to the October Central Station outage must be removed from municipal registries and transferred to Meridian Plaza, Sub-Level B.',
          'Authorized by: THE ARCHIVE.',
        ],
      });
      setScreen('inspect');
      return;
    }

    if (item.id === 'ch2_recorder') {
      unlockEvidence('ch2_recorder');
      setActiveInspect({
        type: 'recorder',
        title: 'Hidden Voice Recorder',
        subtitle: 'Digital Dictaphone',
        content: [
          '[Static crackles over faint train ventilation hum]',
          'DANIEL (recorded): "If you’re listening to this, they’ve already changed your memories."',
          'DANIEL (recorded): "Don’t trust the dates. Go beneath Meridian Plaza. Look for seventeen."',
          '[A heavy steel door clicks shut — recording ends]',
        ],
      });
      setScreen('inspect');
      return;
    }

    // === CHAPTER 3 ===
    if (item.id === 'ch3_sarah') {
      openDialogue('ch3_sarah_briefing');
      return;
    }

    if (item.id === 'ch3_directory') {
      setActiveInspect({
        type: 'document',
        title: 'Meridian Plaza Directory',
        subtitle: 'Lobby Desk Plaque',
        content: [
          'Floors 12–24: Meridian Civic Research',
          'Floors 04–11: Private Holdings & Legal',
          'Floor 01: Main Atrium · Levels P1–P2: Garage',
          'Notice: Sub-Level B does not appear anywhere on the public directory.',
        ],
      });
      setScreen('inspect');
      return;
    }

    if (item.id === 'ch3_keycard') {
      unlockEvidence('ch3_keycard');
      audioRef.current?.playPhoneNotification();
      saveCheckpointSnapshot('ch3_has_keycard', 'Level-B Keycard Acquired', {
        extraFlag: 'has_keycard',
        extraEvidenceId: 'ch3_keycard',
        objectiveText: 'Reach the Sub-Level B elevator without being seen.',
      });
      engineRef.current?.pulseConfident(3.0);
      showToast('Acquired Level-B Security Keycard');
      return;
    }

    if (item.id === 'ch3_elevator') {
      if (!save.flags['has_keycard']) {
        flashSubtitle('Daniel', 'Locked. I need a Level-B keycard from the security office on the west side.');
        return;
      }
      saveCheckpointSnapshot('ch3_underground', 'Sub-Level B Entry', {
        zone: 'underground',
        position: [0, 0, 9.6],
        yaw: Math.PI,
        extraFlag: 'entered_underground',
        objectiveText: 'Search the server floor and locate Subject 017.',
      });
      engineRef.current?.startElevatorDescent();
      showToast('Descending to Sub-Level B...');
      return;
    }

    if (item.id === 'ch3_terminal') {
      unlockEvidence('ch3_terminal');
      setActiveInspect({
        type: 'terminal',
        title: 'Memory Project Terminal',
        subtitle: 'THE ARCHIVE — Internal Index',
        content: [
          '> PROJECT: THE MEMORY PROJECT',
          '> STATUS: 24 ACTIVE SUBJECTS MONITORED',
          '> STABLE: 22   |   PARTIAL DRIFT: 1   |   ANOMALY: 1',
          '> NOTE: Subject 017 exhibits recurring recall of Subject 014 (Vance, E.).',
          '> Proceed to Restricted Vault for physical dossier.',
        ],
      });
      setScreen('inspect');
      setStoryFlag('read_terminal', 'Examine Confidential File: Subject 017 in the north vault.');
      return;
    }

    if (item.id === 'ch3_subject_file') {
      unlockEvidence('ch3_subject_file');
      setActiveInspect({
        type: 'subject_file',
        title: 'Confidential File: Subject 017',
        subtitle: 'EYES ONLY — THE ARCHIVE',
        content: [
          'SUBJECT: 017 — DANIEL [SURNAME REDACTED]',
          'PROGRAM: THE MEMORY PROJECT',
          'ASSIGNED HOUSING: APARTMENT 4B, ASTER CITY',
          'LAST RECORDED ENTRY: "Memory reconstruction incomplete. Subject exhibits unexpected recall. Monitor Marcus K. for incidental leakage."',
        ],
      });
      setScreen('inspect');
    }
  };

  // Mount Three.js engine once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const audio = new AudioManager();
    audio.updateSettings(settings);
    audioRef.current = audio;

    const engine = new GameEngine(container, settings, audio, {
      onNearbyInteractable: (it) => setNearby(it),
      onSuspicionChange: (s, state, hidden) => {
        setSuspicion(s);
        setAlertState(state);
        setIsHidden(hidden);
      },
      onCaught: () => {
        audio.playAnomalySting();
        setScreen('caught');
      },
      onIntroComplete: () => {
        setIntroTextVisible(false);
        setScreen('playing');
      },
      onPlayerPositionSync: (pos, yaw) => {
        setSave((prev) => ({
          ...prev,
          playerPosition: pos,
          playerYaw: yaw,
        }));
      },
      onInteractPressed: (item) => handleInteractRef.current(item),
      onCameraDistanceChange: (distance) => {
        setSettings((prev) =>
          Math.abs(prev.cameraDistance - distance) < 0.01
            ? prev
            : { ...prev, cameraDistance: distance },
        );
      },
    });

    engineRef.current = engine;

    // Auto-load persisted custom Daniel GLB from IndexedDB (non-blocking, safe fallback)
    let cancelled = false;
    (async () => {
      try {
        const stored = await loadCustomDanielGlb();
        if (!stored || cancelled || !engineRef.current) return;
        setCustomDaniel({
          active: false,
          fileName: stored.fileName,
          byteLength: stored.byteLength,
          busy: true,
          message: `Loading saved model (${stored.fileName})...`,
          error: null,
        });
        const summary = await engineRef.current.loadCustomDanielFromBuffer(stored.buffer);
        if (cancelled) return;
        setCustomDaniel({
          active: true,
          fileName: stored.fileName,
          byteLength: stored.byteLength,
          busy: false,
          message: `Loaded (${summary.matchedClips.length}/6 core clips, ${summary.heightM.toFixed(2)}m).`,
          error: null,
        });
      } catch (err) {
        if (cancelled) return;
        console.warn('Custom Daniel GLB failed to auto-load; using procedural Daniel:', err);
        setCustomDaniel({
          active: false,
          fileName: null,
          byteLength: null,
          busy: false,
          message: null,
          error: 'Saved custom GLB could not be loaded. Using default procedural Daniel.',
        });
        showToast('Custom Daniel failed to load — using default character.');
      }
    })();

    return () => {
      cancelled = true;
      engine.dispose();
      audio.dispose();
      engineRef.current = null;
      audioRef.current = null;
    };
    // Intentionally mounted once
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync flags & screen mode into engine
  useEffect(() => {
    engineRef.current?.setFlags(save.flags);
  }, [save.flags]);

  useEffect(() => {
    engineRef.current?.setScreenMode(screen);
    if (screen === 'intro') {
      setIntroTextVisible(true);
    }
  }, [screen]);

  useEffect(() => {
    engineRef.current?.updateSettings(settings);
    persistSettings(settings);
  }, [settings]);

  // Drive custom Daniel Mixamo story animations (Talk / Think / Confident / Phone)
  useEffect(() => {
    let pose: CustomDanielStoryPose = null;
    if (screen === 'inspect') {
      pose = activeInspect?.type === 'phone' ? 'phone' : 'think';
    } else if (screen === 'investigation') {
      pose = 'think';
    } else if (screen === 'dialogue' && activeDialogue) {
      if (activeDialogue.id === 'ch1_photo_phone_buzz') {
        pose = 'phone';
      } else if (CONFIDENT_DIALOGUE_IDS.has(activeDialogue.id)) {
        pose = 'confident';
      } else {
        pose = 'talk';
      }
    }
    engineRef.current?.setStoryPose(pose);
  }, [screen, activeInspect, activeDialogue]);

  const handleSelectCustomDanielFile = useCallback(
    (file: File) => {
      const lower = file.name.toLowerCase();
      if (!lower.endsWith('.glb')) {
        setCustomDaniel((prev) => ({
          ...prev,
          busy: false,
          error: `"${file.name}" is not a binary .glb file. Please select daniel-formal-mobile.glb.`,
        }));
        return;
      }

      setCustomDaniel((prev) => ({
        ...prev,
        busy: true,
        message: `Reading ${file.name} (${(file.size / (1024 * 1024)).toFixed(1)} MB)...`,
        error: null,
      }));

      const reader = new FileReader();
      reader.onerror = () => {
        setCustomDaniel((prev) => ({
          ...prev,
          busy: false,
          message: null,
          error: 'Could not read the selected file on this device. Try picking it from Downloads.',
        }));
      };
      reader.onload = async () => {
        const buffer = reader.result as ArrayBuffer;
        if (!buffer || !engineRef.current) {
          setCustomDaniel((prev) => ({
            ...prev,
            busy: false,
            message: null,
            error: 'Model buffer was empty. Please try again.',
          }));
          return;
        }

        try {
          // Validate & parse into the live engine FIRST before overwriting stored IndexedDB copy
          const summary = await engineRef.current.loadCustomDanielFromBuffer(buffer);
          const meta = await saveCustomDanielGlb(file.name, buffer);
          setCustomDaniel({
            active: true,
            fileName: meta.fileName,
            byteLength: meta.byteLength,
            busy: false,
            message: `Saved & active (${summary.matchedClips.length}/6 core clips, ${summary.boneCount} bones, ${summary.heightM.toFixed(2)}m).`,
            error: null,
          });
          showToast(`Custom Daniel loaded: ${meta.fileName}`);
        } catch (err) {
          console.error('Custom Daniel load error:', err);
          const msg = err instanceof Error ? err.message : String(err);
          const dracoHint = /draco/i.test(msg)
            ? ' Export without Draco compression to use in this browser.'
            : '';
          setCustomDaniel((prev) => ({
            ...prev,
            busy: false,
            message: null,
            error: `Could not load GLB: ${msg}${dracoHint} Keeping current character.`,
          }));
        }
      };
      reader.readAsArrayBuffer(file);
    },
    [showToast],
  );

  const handleRestoreProceduralDaniel = useCallback(async () => {
    setCustomDaniel((prev) => ({ ...prev, busy: true, message: 'Restoring default Daniel...', error: null }));
    try {
      await clearCustomDanielGlb();
      engineRef.current?.restoreProceduralDaniel();
      setCustomDaniel({
        active: false,
        fileName: null,
        byteLength: null,
        busy: false,
        message: 'Restored default procedural Daniel.',
        error: null,
      });
      showToast('Restored default procedural Daniel');
    } catch {
      engineRef.current?.restoreProceduralDaniel();
      setCustomDaniel({
        active: false,
        fileName: null,
        byteLength: null,
        busy: false,
        message: 'Restored default procedural Daniel.',
        error: null,
      });
    }
  }, [showToast]);

  // Global keyboard shortcuts (Tab/I = Evidence Board, Escape = Pause/Close)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Tab' || e.code === 'KeyI') {
        if (screen === 'playing') {
          e.preventDefault();
          setScreen('investigation');
        } else if (screen === 'investigation') {
          e.preventDefault();
          setScreen('playing');
        }
      } else if (e.code === 'Escape') {
        if (screen === 'playing') setScreen('paused');
        else if (screen === 'paused') setScreen('playing');
        else if (screen === 'investigation') setScreen('playing');
        else if (screen === 'inspect') handleCloseInspect();
        else if (screen === 'settings') setScreen(returnScreen);
        else if (screen === 'chapters' || screen === 'credits') setScreen('menu');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const handleCloseInspect = () => {
    const prevInspect = activeInspect;
    setActiveInspect(null);
    setScreen('playing');

    if (prevInspect?.visualType === 'erased_photo' && !save.flags['photo_anomaly_done']) {
      openDialogue('ch1_photo_reaction');
      return;
    }
    if (prevInspect?.type === 'recorder' && !save.flags['ch2_complete']) {
      openDialogue('ch2_recorder_reaction');
      return;
    }
    if (prevInspect?.type === 'subject_file' && !save.flags['ch3_complete']) {
      openDialogue('ch3_finale_discovery');
    }
  };

  const handleDialogueAdvance = () => {
    if (!activeDialogue) return;
    if (activeDialogue.triggerFlag) {
      if (activeDialogue.triggerFlag === 'talked_marcus') {
        saveCheckpointSnapshot('ch1_after_marcus', 'After speaking with Marcus', {
          extraFlag: 'talked_marcus',
          objectiveText: 'Examine the framed photograph on the east shelf.',
        });
      } else if (activeDialogue.triggerFlag === 'photo_anomaly_done') {
        setStoryFlag('photo_anomaly_done', 'Head to the apartment exit door and go to the old station.');
      } else if (activeDialogue.triggerFlag === 'talked_sarah') {
        setStoryFlag('talked_sarah', 'Find the 4-digit code for the locked records office.');
      } else if (activeDialogue.triggerFlag === 'ch1_complete') {
        setStoryFlag('ch1_complete');
        setActiveDialogue(null);
        setChapterEndNext(2);
        setScreen('chapterEnd');
        return;
      } else if (activeDialogue.triggerFlag === 'ch2_complete') {
        setStoryFlag('ch2_complete');
        setActiveDialogue(null);
        setChapterEndNext(3);
        setScreen('chapterEnd');
        return;
      } else if (activeDialogue.triggerFlag === 'ch3_complete') {
        setStoryFlag('ch3_complete');
        setActiveDialogue(null);
        setScreen('ending');
        return;
      } else {
        setStoryFlag(activeDialogue.triggerFlag);
      }
    }

    if (activeDialogue.nextNodeId) {
      openDialogue(activeDialogue.nextNodeId);
    } else {
      setActiveDialogue(null);
      engineRef.current?.setDialogueCamera(null);
      setScreen('playing');
    }
  };

  const handleDialogueChoice = (choice: DialogueChoice) => {
    audioRef.current?.playUiClick();
    updateSave((prev) => {
      const nextRel = { ...prev.relationships };
      if (choice.relationshipDelta) {
        nextRel[choice.relationshipDelta.character] += choice.relationshipDelta.delta;
      }
      const nextDec = choice.decisionLog
        ? { ...prev.decisions, [choice.decisionLog.key]: choice.decisionLog.value }
        : prev.decisions;
      return {
        ...prev,
        relationships: nextRel,
        decisions: nextDec,
      };
    });

    if (choice.nextNodeId) {
      openDialogue(choice.nextNodeId);
    } else {
      setActiveDialogue(null);
      setScreen('playing');
    }
  };

  const launchChapter = (chapter: ChapterId, fresh = false, resumePos = false) => {
    audioRef.current?.unlock();
    audioRef.current?.playUiClick();
    engineRef.current?.setAlarmActive(false);

    if (fresh) {
      const next = createFreshSave(chapter);
      if (chapter > 1) {
        // Maintain unlock continuity
        next.unlockedChapters = save.unlockedChapters.includes(chapter)
          ? save.unlockedChapters
          : ([...save.unlockedChapters, chapter] as ChapterId[]);
      }
      persistSave(next);
      setSave(next);
      setHasStoredSave(true);
      engineRef.current?.loadChapter(chapter, 'main');
      setScreen('intro');
    } else {
      const zone = save.currentChapter === chapter ? save.zone : 'main';
      engineRef.current?.loadChapter(
        chapter,
        zone,
        resumePos ? save.playerPosition : undefined,
        resumePos ? save.playerYaw : undefined,
      );
      if (chapter !== save.currentChapter) {
        updateSave((prev) => ({
          ...prev,
          currentChapter: chapter,
          zone: 'main',
          objectiveText: getInitialObjective(chapter),
        }));
      }
      setScreen(resumePos ? 'playing' : 'intro');
    }
  };

  const handleRestartCheckpoint = () => {
    audioRef.current?.playUiClick();
    engineRef.current?.setAlarmActive(false);
    const snapshot = save.checkpoints?.[save.checkpointId];
    if (snapshot && snapshot.chapter === save.currentChapter) {
      updateSave((prev) => ({
        ...prev,
        zone: snapshot.zone,
        playerPosition: snapshot.playerPosition,
        playerYaw: snapshot.playerYaw,
        flags: { ...snapshot.flags },
        evidenceIds: [...snapshot.evidenceIds],
        objectiveText: snapshot.objectiveText,
      }));
      engineRef.current?.setFlags(snapshot.flags);
      engineRef.current?.loadChapter(
        snapshot.chapter,
        snapshot.zone,
        snapshot.playerPosition,
        snapshot.playerYaw,
      );
      engineRef.current?.resetGuardsForCheckpoint();
      setScreen('playing');
      showToast(`Checkpoint restored: ${snapshot.label}`);
      return;
    }

    engineRef.current?.resetGuardsForCheckpoint();
    if (save.currentChapter === 3 && save.zone === 'underground') {
      engineRef.current?.setZone('underground');
    } else {
      engineRef.current?.loadChapter(save.currentChapter, save.zone);
    }
    setScreen('playing');
    showToast('Checkpoint restored');
  };

  const handleKeypadSubmit = (code: string): boolean => {
    if (code === '0417') {
      audioRef.current?.playKeypadBeep(true, false);
      audioRef.current?.playDoorOpen();
      saveCheckpointSnapshot('ch2_records_open', 'Records Room Unlocked', {
        extraFlag: 'records_unlocked',
        objectiveText: 'Search the Archive records room for Elias’s negative and the recorder.',
      });
      setActiveInspect(null);
      setScreen('playing');
      engineRef.current?.pulseConfident(3.2);
      showToast('Access granted — Records room unlocked');
      return true;
    }
    audioRef.current?.playKeypadBeep(false, true);
    return false;
  };

  const phoneMessages: PhoneMessage[] = save.flags['photo_anomaly_done']
    ? [...INITIAL_MESSAGES, SECOND_UNKNOWN_MESSAGE]
    : INITIAL_MESSAGES;

  const currentChapterMeta = CHAPTERS[save.currentChapter];

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#0d0f12] text-[#edeae2]">
      {/* Dedicated WebGL Mount Container (never unmounted on UI changes) */}
      <div ref={mountRef} className="fixed inset-0 h-full w-full" />

      {/* Main Menu */}
      {screen === 'menu' && (
        <MainMenu
          hasSave={hasStoredSave}
          savedChapter={save.currentChapter}
          onContinue={() => launchChapter(save.currentChapter, false, true)}
          onNewGame={() => launchChapter(1, true, false)}
          onOpenChapters={() => setScreen('chapters')}
          onOpenSettings={() => {
            setReturnScreen('menu');
            setScreen('settings');
          }}
          onOpenCredits={() => setScreen('credits')}
        />
      )}

      {/* Cinematic Chapter Intro Overlay */}
      {screen === 'intro' && introTextVisible && (
        <div className="pointer-events-none fixed inset-0 z-20 flex flex-col items-center justify-end bg-gradient-to-t from-[#0d0f12]/78 via-transparent to-[#0d0f12]/35 pb-16 text-center animate-fade-opacity">
          <p className="text-xs tracking-[0.28em] text-[#c8a25a]">
            {currentChapterMeta.numberLabel.toUpperCase()}
          </p>
          <h2 className="mt-2 font-display text-4xl font-semibold tracking-wider text-[#edeae2] sm:text-6xl">
            {currentChapterMeta.title}
          </h2>
          <p className="mt-2 text-xs tracking-wide text-[#b6bcc4]">
            {currentChapterMeta.location}
          </p>
          <button
            onClick={() => {
              setIntroTextVisible(false);
              setScreen('playing');
            }}
            className="pointer-events-auto mt-6 border border-[#2f3742] bg-[#14171c]/80 px-4 py-1.5 text-xs text-[#c7ccd2] hover:border-[#c8a25a]/70"
          >
            Skip
          </button>
        </div>
      )}

      {/* Active Gameplay HUD */}
      {screen === 'playing' && (
        <GameHUD
          chapterTitle={currentChapterMeta.title}
          locationLabel={
            save.currentChapter === 3 && save.zone === 'underground'
              ? 'Sub-Level B — The Archive'
              : currentChapterMeta.location
          }
          objectiveText={save.objectiveText}
          missionSteps={MISSION_STEPS[save.currentChapter]}
          flags={save.flags}
          nearbyInteractable={nearby}
          suspicion={suspicion}
          alertState={alertState}
          isHidden={isHidden}
          showStealthStatus={save.currentChapter === 3}
          isCrouching={isCrouching}
          evidenceCount={save.evidenceIds.length}
          settings={settings}
          subtitle={subtitle}
          toastText={toast}
          onInteract={() => engineRef.current?.triggerInteract()}
          onJump={() => engineRef.current?.triggerJump()}
          onOpenInvestigation={() => setScreen('investigation')}
          onPause={() => setScreen('paused')}
          onTouchMove={(x, y) => engineRef.current?.setTouchMove(x, y)}
          onTouchSprint={(active) => engineRef.current?.setTouchSprint(active)}
          onToggleCrouch={() => {
            engineRef.current?.toggleCrouch();
            setIsCrouching((c) => !c);
          }}
          onCameraDrag={(dx, dy) => engineRef.current?.rotateCameraBy(dx, dy)}
        />
      )}

      {/* Branching Dialogue */}
      {screen === 'dialogue' && activeDialogue && (
        <DialogueBox
          node={activeDialogue}
          subtitleSize={settings.subtitleSize}
          onAdvance={handleDialogueAdvance}
          onChoose={handleDialogueChoice}
        />
      )}

      {/* Object / Phone / Keypad / Recorder Inspect Modal */}
      {screen === 'inspect' && activeInspect && (
        <InspectModal
          inspect={activeInspect}
          messages={phoneMessages}
          onKeypadSubmit={handleKeypadSubmit}
          onPlayRecorder={() => audioRef.current?.playRecorderTone()}
          onClose={handleCloseInspect}
        />
      )}

      {/* Investigation / Evidence Board */}
      {screen === 'investigation' && (
        <InvestigationMenu
          currentChapter={save.currentChapter}
          evidenceIds={save.evidenceIds}
          connectedClueIds={save.connectedClueIds}
          relationships={save.relationships}
          decisions={save.decisions}
          onConnectClue={(connId) => {
            updateSave((prev) => ({
              ...prev,
              connectedClueIds: prev.connectedClueIds.includes(connId)
                ? prev.connectedClueIds
                : [...prev.connectedClueIds, connId],
            }));
            audioRef.current?.playKeypadBeep(true, false);
          }}
          onPlayRecordingCue={() => audioRef.current?.playRecorderTone()}
          onClose={() => setScreen('playing')}
        />
      )}

      {/* Pause Menu */}
      {screen === 'paused' && (
        <PauseMenu
          chapterLabel={`${currentChapterMeta.numberLabel} · ${currentChapterMeta.title}`}
          onResume={() => setScreen('playing')}
          onSave={() => {
            const tr = engineRef.current?.getPlayerTransform();
            updateSave((prev) => ({
              ...prev,
              playerPosition: tr?.position ?? prev.playerPosition,
              playerYaw: tr?.yaw ?? prev.playerYaw,
            }));
            showToast('Progress saved');
            setScreen('playing');
          }}
          onOpenSettings={() => {
            setReturnScreen('paused');
            setScreen('settings');
          }}
          onRestartCheckpoint={handleRestartCheckpoint}
          onMainMenu={() => {
            engineRef.current?.setAlarmActive(false);
            setScreen('menu');
          }}
        />
      )}

      {/* Settings */}
      {screen === 'settings' && (
        <SettingsMenu
          settings={settings}
          customDaniel={customDaniel}
          onChange={(next) => setSettings(next)}
          onSelectCustomDanielFile={handleSelectCustomDanielFile}
          onRestoreProceduralDaniel={handleRestoreProceduralDaniel}
          onClose={() => setScreen(returnScreen)}
        />
      )}

      {/* Chapters Select */}
      {screen === 'chapters' && (
        <ChaptersModal
          unlockedChapters={save.unlockedChapters}
          onSelectChapter={(id) => launchChapter(id, false, false)}
          onClose={() => setScreen('menu')}
        />
      )}

      {/* Credits */}
      {screen === 'credits' && <CreditsModal onClose={() => setScreen('menu')} />}

      {/* Stealth Caught Screen */}
      {screen === 'caught' && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#0d0f12]/90 p-6 text-center">
          <p className="text-xs tracking-[0.26em] text-[#d9483b]">DETECTED</p>
          <h2 className="mt-2 font-display text-4xl font-semibold text-[#edeae2]">
            Security Alerted
          </h2>
          <p className="mt-3 max-w-md text-sm text-[#a8aeb6]">
            A Meridian security officer spotted you inside the restricted zone. Stay behind pillars
            and server racks, and crouch to reduce visibility.
          </p>
          <div className="mt-8 flex gap-3">
            <button
              onClick={handleRestartCheckpoint}
              className="border border-[#c8a25a]/75 bg-[#1b1f26] px-6 py-2.5 text-sm font-medium text-[#edeae2] hover:bg-[#252b35]"
            >
              Restart Checkpoint
            </button>
            <button
              onClick={() => setScreen('menu')}
              className="border border-[#2a313b] px-6 py-2.5 text-sm text-[#b6bcc4] hover:border-[#c8a25a]/60"
            >
              Main Menu
            </button>
          </div>
        </div>
      )}

      {/* Chapter End Cliffhanger Transition */}
      {screen === 'chapterEnd' && chapterEndNext && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#0d0f12]/96 p-6 text-center animate-fade-opacity">
          <p className="text-xs tracking-[0.28em] text-[#c8a25a]">
            {currentChapterMeta.numberLabel.toUpperCase()} COMPLETE
          </p>
          <h2 className="mt-2 font-display text-5xl font-semibold text-[#edeae2]">
            {currentChapterMeta.title}
          </h2>
          <p className="mt-4 max-w-md text-sm text-[#a8aeb6]">
            {chapterEndNext === 2
              ? 'Next: Chapter Two — Forgotten. Follow the coordinates to Aster City’s abandoned central station.'
              : 'Next: Chapter Three — The Archive. Infiltrate Meridian Plaza and descend below street level.'}
          </p>
          <div className="mt-8 flex gap-3">
            <button
              onClick={() => {
                const nextCh = chapterEndNext;
                setChapterEndNext(null);
                updateSave((prev) => ({
                  ...prev,
                  currentChapter: nextCh,
                  zone: 'main',
                  unlockedChapters: prev.unlockedChapters.includes(nextCh)
                    ? prev.unlockedChapters
                    : [...prev.unlockedChapters, nextCh],
                  objectiveText: getInitialObjective(nextCh),
                }));
                engineRef.current?.loadChapter(nextCh, 'main');
                setScreen('intro');
              }}
              className="border border-[#c8a25a] bg-[#1e1d18] px-7 py-3 text-sm font-medium text-[#edeae2] hover:bg-[#2a271f]"
            >
              Begin {CHAPTERS[chapterEndNext].numberLabel}
            </button>
            <button
              onClick={() => setScreen('menu')}
              className="border border-[#2a313b] px-5 py-3 text-sm text-[#b6bcc4]"
            >
              Main Menu
            </button>
          </div>
        </div>
      )}

      {/* Finale Screen — Chapter Three Ending */}
      {screen === 'ending' && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#060709] p-6 text-center animate-fade-opacity">
          <p className="text-xs tracking-[0.34em] text-[#c8a25a]">
            SUBJECT 017 · THE MEMORY PROJECT
          </p>
          <h2 className="mt-4 font-display text-5xl font-semibold tracking-[0.14em] text-[#edeae2] sm:text-7xl">
            TO BE CONTINUED
          </h2>
          <p className="mt-6 max-w-lg text-sm leading-relaxed text-[#9fa5ad]">
            “Daniel. Welcome back.”
          </p>
          <div className="mt-10 flex flex-wrap justify-center gap-3">
            <button
              onClick={() => setScreen('investigation')}
              className="border border-[#c8a25a]/70 bg-[#181b21] px-6 py-2.5 text-xs font-medium text-[#edeae2] hover:bg-[#232832]"
            >
              Review Case File
            </button>
            <button
              onClick={() => {
                engineRef.current?.setAlarmActive(false);
                setScreen('menu');
              }}
              className="border border-[#2a313b] px-6 py-2.5 text-xs text-[#c7ccd2] hover:border-[#c8a25a]/60"
            >
              Return to Main Menu
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
