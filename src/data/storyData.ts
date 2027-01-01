import {
  ChapterId,
  CharacterProfile,
  ClueConnection,
  DialogueNode,
  EvidenceItem,
  MissionStep,
  PhoneMessage,
} from '../types/game';

export interface ChapterMeta {
  id: ChapterId;
  numberLabel: string;
  title: string;
  subtitle: string;
  location: string;
  description: string;
  initialObjective: string;
  checkpointName: string;
}

export const CHAPTERS: Record<ChapterId, ChapterMeta> = {
  1: {
    id: 1,
    numberLabel: 'Chapter One',
    title: 'The Message',
    subtitle: 'Ordinary Life',
    location: 'Aster City — Apartment 4B',
    description:
      'A quiet morning over Aster City shatters when an unknown number names someone Daniel barely remembers.',
    initialObjective: 'Check your phone on the desk by the window.',
    checkpointName: 'Morning in Aster City',
  },
  2: {
    id: 2,
    numberLabel: 'Chapter Two',
    title: 'Forgotten',
    subtitle: 'The Missing',
    location: 'Old Central Station — Disused Platform',
    description:
      'Behind rusted gates and broken glass, a cautious journalist tracks people erased from every public record.',
    initialObjective: 'Speak with Sarah near the ticket concourse.',
    checkpointName: 'Arrival at Old Station',
  },
  3: {
    id: 3,
    numberLabel: 'Chapter Three',
    title: 'The Archive',
    subtitle: 'Behind the Walls',
    location: 'Meridian Plaza — Sub-Level Facility',
    description:
      'Inside an ordinary corporate tower, restricted corridors descend toward a room that knows Daniel’s name.',
    initialObjective: 'Slip past reception and find a security keycard.',
    checkpointName: 'Meridian Plaza Atrium',
  },
};

export const INITIAL_MESSAGES: PhoneMessage[] = [
  {
    id: 'm1',
    sender: 'Marcus',
    time: '07:42',
    body: 'Left coffee grounds on your counter before I crashed. Try not to stare at the skyline all morning.',
    incoming: true,
  },
  {
    id: 'm2',
    sender: 'Aster Transit',
    time: '07:55',
    body: 'Service notice: Old Central Line remains closed for structural inspection until further notice.',
    incoming: true,
  },
  {
    id: 'm3',
    sender: 'Unknown Number',
    time: '08:03',
    body: 'Daniel. If you want to know what happened to Elias, go to the old station. Come alone.',
    incoming: true,
    highlight: true,
  },
];

export const SECOND_UNKNOWN_MESSAGE: PhoneMessage = {
  id: 'm4',
  sender: 'Unknown Number',
  time: '08:09',
  body: 'Stop looking. You were never supposed to remember. Door latch code 4912 — we checked before you woke up.',
  incoming: true,
  highlight: true,
};

export const EVIDENCE_ITEMS: EvidenceItem[] = [
  // Chapter 1
  {
    id: 'ch1_message',
    chapter: 1,
    title: 'Unknown Message — Elias',
    subtitle: 'Encrypted SMS · 08:03',
    category: 'evidence',
    summary: 'An untraceable text instructing Daniel to visit the old station alone.',
    detailText:
      '"Daniel. If you want to know what happened to Elias, go to the old station. Come alone."\n\nNo carrier routing header exists in the device log. The name Elias feels familiar, though Daniel cannot place his face.',
    visualType: 'phone',
    boardX: 16,
    boardY: 22,
  },
  {
    id: 'ch1_photo',
    chapter: 1,
    title: 'Erased Pier Photograph',
    subtitle: 'Framed Print · Apartment Shelf',
    category: 'photo',
    summary: 'Daniel standing beside an empty gap where someone used to be.',
    detailText:
      'A faded morning photograph taken along the Aster riverfront. Daniel smiles on the left, his right arm bent as if draped around someone’s shoulder. The right side holds only blurred concrete and a faint seam in the grain.',
    visualType: 'erased_photo',
    boardX: 46,
    boardY: 18,
  },
  {
    id: 'ch1_laptop',
    chapter: 1,
    title: 'Missing Calendar Gap',
    subtitle: 'Local Entry · Laptop',
    category: 'document',
    summary: 'Three consecutive days in October were wiped cleanly from Daniel’s schedule.',
    detailText:
      'Between October 14 and October 17, every message, location pin, and receipt is gone. A single auto-saved draft note reads: "Meet near Platform 3 before 04:20."',
    visualType: 'laptop',
    boardX: 74,
    boardY: 20,
  },
  {
    id: 'ch1_threat',
    chapter: 1,
    title: 'Second Warning Text',
    subtitle: 'Encrypted SMS · 08:09',
    category: 'evidence',
    summary: 'The sender knows Daniel’s private door latch code.',
    detailText:
      '"Stop looking. You were never supposed to remember. Door latch code 4912 — we checked before you woke up."\n\nDaniel changed that latch three weeks ago. Nobody else was supposed to have it.',
    visualType: 'phone',
    boardX: 20,
    boardY: 48,
  },
  // Chapter 2
  {
    id: 'ch2_board',
    chapter: 2,
    title: 'Frozen Departures Board',
    subtitle: 'Old Station Concourse',
    category: 'evidence',
    summary: 'The final mechanical board stopped at 04:17.',
    detailText:
      'The power relay shorted on the final departure line:\n\n04:17 — PLATFORM 3 — SERVICE SUSPENDED\n\nTwo digits match the station clock hanging directly overhead: 04.',
    visualType: 'board_time',
    boardX: 48,
    boardY: 46,
    codeHint: '04',
  },
  {
    id: 'ch2_ticket',
    chapter: 2,
    title: 'Elias’s Transit Receipt',
    subtitle: 'Paper Stub · Ticket Booth',
    category: 'document',
    summary: 'Issued to E. Vance for Locker #17 on the night he vanished.',
    detailText:
      'ASTER CENTRAL TRANSIT — ISSUED OCT 14\nHOLDER: E. VANCE\nLOCKER / ARCHIVE REF: 17\n\nHandwritten on the reverse: "Records door uses departure hour + locker ref."',
    visualType: 'ticket',
    boardX: 78,
    boardY: 46,
    codeHint: '17',
  },
  {
    id: 'ch2_newspaper',
    chapter: 2,
    title: 'Redacted Missing Report',
    subtitle: 'Torn Broadsheet · Sarah’s Notes',
    category: 'document',
    summary: 'An archived article listing six Aster City residents who vanished without records.',
    detailText:
      'Three days after the October outage at Meridian Plaza, families reported relatives missing. City databases returned zero birth certificates, tax records, or transit logs. One paragraph ends with a stamp: "REFERRED TO THE ARCHIVE."',
    visualType: 'newspaper',
    boardX: 16,
    boardY: 74,
  },
  {
    id: 'ch2_ledger',
    chapter: 2,
    title: 'Archive Directive Memo',
    subtitle: 'Records Office Desk',
    category: 'document',
    summary: 'Internal transfer instructions referencing THE ARCHIVE at Meridian Plaza.',
    detailText:
      'INTERNAL NOTICE — DIVISION 4\nAll physical backups tied to the October Central Station incident are to be purged from municipal storage and relocated to Meridian Plaza Sub-Level B.\n\nAuthorized by: THE ARCHIVE.',
    visualType: 'archive_memo',
    boardX: 48,
    boardY: 76,
  },
  {
    id: 'ch2_negative',
    chapter: 2,
    title: 'Unaltered Photo Negative',
    subtitle: 'Locked Cabinet · Records Room',
    category: 'photo',
    summary: 'The missing person in Daniel’s apartment photograph is Elias Vance.',
    detailText:
      'Under the station desk lamp, the acetate strip shows the original unedited frame. Standing shoulder to shoulder with Daniel is Elias Vance, holding a station key tag marked 017.',
    visualType: 'negative',
    boardX: 78,
    boardY: 74,
  },
  {
    id: 'ch2_recorder',
    chapter: 2,
    title: 'Hidden Voice Recorder',
    subtitle: 'Digital Dictaphone · Records Room',
    category: 'recording',
    summary: 'A short recording left behind in Daniel’s own voice.',
    detailText:
      'Timestamped October 15, 04:17 AM. Acoustic signature matches Daniel’s voice with 98% clarity, recorded inside a concrete room.',
    visualType: 'recorder',
    boardX: 34,
    boardY: 90,
    transcript: [
      '[Static crackles over faint train ventilation hum]',
      'DANIEL (recorded): "If you’re listening to this, they’ve already changed your memories."',
      'DANIEL (recorded): "Don’t trust the dates. Go beneath Meridian Plaza. Look for seventeen."',
      '[Sound of a heavy steel door shutting — recording ends]',
    ],
  },
  // Chapter 3
  {
    id: 'ch3_keycard',
    chapter: 3,
    title: 'Level-B Security Keycard',
    subtitle: 'Security Office Desk',
    category: 'evidence',
    summary: 'Clearance badge granting access to the underground Archive elevator.',
    detailText:
      'MERIDIAN DYNAMICS — OPERATIONS PASS\nACCESS: ATRIUM · CORRIDOR · SUB-LEVEL B\n\nStill warm from the charging dock.',
    visualType: 'keycard',
    boardX: 18,
    boardY: 32,
  },
  {
    id: 'ch3_terminal',
    chapter: 3,
    title: 'Memory Project Index',
    subtitle: 'Underground Server Terminal',
    category: 'document',
    summary: 'Logs confirming THE ARCHIVE actively edits human memory and public history.',
    detailText:
      'PROJECT INDEX: THE MEMORY PROJECT\nActive subjects monitored: 24\nRetention status: Stable (22) · Partial Drift (1) · Anomaly (1)\n\nCross-reference: Subject 017 exhibits recurring recall of Subject 014 (Vance, E.).',
    visualType: 'terminal',
    boardX: 60,
    boardY: 62,
  },
  {
    id: 'ch3_subject_file',
    chapter: 3,
    title: 'Confidential File: Subject 017',
    subtitle: 'Restricted Vault Dossier',
    category: 'document',
    summary: 'Daniel’s own file inside the Archive vault.',
    detailText:
      'CLASSIFICATION: EYES ONLY — THE ARCHIVE\nSUBJECT: 017 — DANIEL [SURNAME REDACTED]\nPROGRAM: THE MEMORY PROJECT\n\nLAST RECORDED ENTRY:\n"Memory reconstruction incomplete. Subject exhibits unexpected recall. Return to baseline housing — Apartment 4B. Monitor Marcus K. for incidental leakage."',
    visualType: 'subject_file',
    boardX: 84,
    boardY: 88,
  },
];

export const CLUE_CONNECTIONS: ClueConnection[] = [
  {
    id: 'conn_photo_negative',
    fromId: 'ch1_photo',
    toId: 'ch2_negative',
    title: 'The Erased Companion',
    insight:
      'Elias wasn’t a stranger. Someone physically removed him from Daniel’s framed photograph — and from Daniel’s memory.',
  },
  {
    id: 'conn_time_ticket',
    fromId: 'ch2_board',
    toId: 'ch2_ticket',
    title: 'Records Room Code: 0417',
    insight:
      'The frozen departure hour (04) and Elias’s locker reference (17) combine into the security keypad code 0417.',
  },
  {
    id: 'conn_ledger_recorder',
    fromId: 'ch2_ledger',
    toId: 'ch2_recorder',
    title: 'Below Meridian Plaza',
    insight:
      'Daniel’s past self left a warning pointing straight to the Archive facility beneath Meridian Plaza.',
  },
  {
    id: 'conn_msg_threat',
    fromId: 'ch1_message',
    toId: 'ch1_threat',
    title: 'Active Surveillance',
    insight:
      'Whoever sent the station message is close enough to know Daniel’s updated door code within minutes.',
  },
  {
    id: 'conn_terminal_subject',
    fromId: 'ch3_terminal',
    toId: 'ch3_subject_file',
    title: 'Subject 017 Confirmation',
    insight:
      'The Memory Project didn’t just erase Elias — Daniel himself was an active test subject whose reconstruction failed.',
  },
];

export const CHARACTER_PROFILES: CharacterProfile[] = [
  {
    id: 'daniel',
    name: 'Daniel',
    role: 'Protagonist',
    age: '23',
    firstSeenChapter: 1,
    summary:
      'An observant, curious resident of Aster City whose ordinary morning unravels when impossible memories surface.',
    notes: [
      'Lives in Apartment 4B overlooking the midtown transit corridor.',
      'No military or combat background — relies on observation and timing.',
      'Identified in Archive vault records as Subject 017.',
    ],
  },
  {
    id: 'marcus',
    name: 'Marcus',
    role: 'Close Friend',
    age: '24',
    firstSeenChapter: 1,
    summary:
      'Warm, dry-humored, and protective. Marcus has known Daniel for years — or believes he has.',
    notes: [
      'Crashed on Daniel’s sofa after working a late design shift.',
      'Claims he never heard Daniel mention anyone named Elias.',
    ],
  },
  {
    id: 'sarah',
    name: 'Sarah',
    role: 'Investigative Journalist',
    age: '26',
    firstSeenChapter: 2,
    summary:
      'Sharp, guarded, and methodical. She has spent nine months tracing citizens who vanished from official registries.',
    notes: [
      'First contacted Daniel indirectly after spotting inconsistencies around the old station.',
      'Suspicious of anyone tied to Meridian Plaza or the October outage.',
    ],
  },
  {
    id: 'elias',
    name: 'Elias Vance',
    role: 'Missing Resident',
    age: 'Unknown',
    firstSeenChapter: 2,
    summary:
      'A name erased from municipal databases yet anchored to the missing gap inside Daniel’s photograph.',
    notes: [
      'Transit receipt dated October 14 links him to Platform 3 and Locker 17.',
      'Listed in Archive logs as Subject 014.',
    ],
  },
  {
    id: 'director',
    name: 'Unknown Voice',
    role: 'The Archive',
    age: 'Unknown',
    firstSeenChapter: 3,
    summary:
      'An unidentified operator monitoring Sub-Level B through the facility intercom system.',
    notes: ['Recognized Daniel immediately when the Subject 017 file was opened.'],
  },
];

export const DIALOGUE_NODES: Record<string, DialogueNode> = {
  // === CHAPTER 1: MARCUS CONVERSATION ===
  ch1_marcus_intro: {
    id: 'ch1_marcus_intro',
    speaker: 'Marcus',
    role: 'Close Friend',
    text: 'You look like you barely slept. Coffee’s barely warm anymore, and you’ve been staring at that phone for five minutes.',
    cameraHint: 'marcus',
    nextNodeId: 'ch1_marcus_hub',
  },
  ch1_marcus_hub: {
    id: 'ch1_marcus_hub',
    speaker: 'Daniel',
    role: 'You',
    text: '...',
    cameraHint: 'daniel',
    choices: [
      {
        id: 'ask_elias',
        text: 'Do you remember anyone named Elias?',
        nextNodeId: 'ch1_marcus_elias',
        relationshipDelta: { character: 'marcus', delta: 1 },
        decisionLog: { key: 'ch1_told_marcus', value: 'Asked directly about Elias' },
      },
      {
        id: 'show_text',
        text: 'I got a strange message from an unknown number.',
        nextNodeId: 'ch1_marcus_text',
        relationshipDelta: { character: 'marcus', delta: 2 },
        decisionLog: { key: 'ch1_told_marcus', value: 'Showed Marcus the message' },
      },
      {
        id: 'brush_off',
        text: 'It’s nothing. Just spam from the transit system.',
        nextNodeId: 'ch1_marcus_hide',
        relationshipDelta: { character: 'marcus', delta: -1 },
        decisionLog: { key: 'ch1_told_marcus', value: 'Kept the message secret' },
      },
    ],
  },
  ch1_marcus_elias: {
    id: 'ch1_marcus_elias',
    speaker: 'Marcus',
    role: 'Close Friend',
    text: 'Elias? Like a classmate? No, man. I’ve known your circle since uni. Wait — why are you asking?',
    cameraHint: 'marcus',
    nextNodeId: 'ch1_marcus_elias_2',
  },
  ch1_marcus_elias_2: {
    id: 'ch1_marcus_elias_2',
    speaker: 'Daniel',
    role: 'You',
    text: 'I don’t know. Someone texted me about him and told me to go to the old station alone.',
    cameraHint: 'daniel',
    nextNodeId: 'ch1_marcus_close',
  },
  ch1_marcus_text: {
    id: 'ch1_marcus_text',
    speaker: 'Marcus',
    role: 'Close Friend',
    text: 'Let me see that... No number, no carrier stamp? "Old station. Come alone." That sounds like the worst idea in Aster City.',
    cameraHint: 'marcus',
    nextNodeId: 'ch1_marcus_close',
  },
  ch1_marcus_hide: {
    id: 'ch1_marcus_hide',
    speaker: 'Marcus',
    role: 'Close Friend',
    text: 'Sure. Because transit alerts always make you freeze like you saw a ghost. If something’s off, just say so.',
    cameraHint: 'marcus',
    nextNodeId: 'ch1_marcus_close_secret',
  },
  ch1_marcus_close: {
    id: 'ch1_marcus_close',
    speaker: 'Marcus',
    role: 'Close Friend',
    text: 'Check that framed photo on the shelf before you run off anywhere. You always forget half the stuff in this apartment. I’ll wait downstairs in case you need a ride.',
    cameraHint: 'wide',
    triggerFlag: 'talked_marcus',
    nextNodeId: null,
  },
  ch1_marcus_close_secret: {
    id: 'ch1_marcus_close_secret',
    speaker: 'Marcus',
    role: 'Close Friend',
    text: 'Alright, I’m grabbing a jacket from the hallway. Take a breath, look at that framed photo you’re always brooding over, and text me later.',
    cameraHint: 'wide',
    triggerFlag: 'talked_marcus',
    nextNodeId: null,
  },

  // === CHAPTER 1: PHOTOGRAPH ANOMALY ===
  ch1_photo_reaction: {
    id: 'ch1_photo_reaction',
    speaker: 'Daniel',
    role: 'You',
    text: 'Wait... why is my arm bent around empty air? There was someone standing right here.',
    cameraHint: 'daniel',
    audioCue: 'anomaly',
    nextNodeId: 'ch1_photo_reaction_2',
  },
  ch1_photo_reaction_2: {
    id: 'ch1_photo_reaction_2',
    speaker: 'Daniel',
    role: 'You',
    text: 'I can almost hear him laughing beside me... then nothing. Just concrete.',
    cameraHint: 'daniel',
    nextNodeId: 'ch1_photo_phone_buzz',
  },
  ch1_photo_phone_buzz: {
    id: 'ch1_photo_phone_buzz',
    speaker: 'Phone Alert',
    role: 'Unknown Number',
    text: '"Stop looking. You were never supposed to remember. Door latch code 4912 — we checked before you woke up."',
    cameraHint: 'overShoulder',
    audioCue: 'phone',
    unlockEvidenceId: 'ch1_threat',
    triggerFlag: 'photo_anomaly_done',
    nextNodeId: 'ch1_photo_reaction_3',
  },
  ch1_photo_reaction_3: {
    id: 'ch1_photo_reaction_3',
    speaker: 'Daniel',
    role: 'You',
    text: '4912... I changed that latch myself three weeks ago. Nobody else knows that number. I need to get to the old station.',
    cameraHint: 'daniel',
    nextNodeId: null,
  },

  // === CHAPTER 1: DOOR CLIFFHANGER ===
  ch1_ending_monologue: {
    id: 'ch1_ending_monologue',
    speaker: 'Daniel',
    role: 'You',
    text: 'The hallway is completely quiet. Someone was outside this door before I even woke up. If Elias is really the answer, I’m not waiting here for them to come back.',
    cameraHint: 'wide',
    triggerFlag: 'ch1_complete',
    nextNodeId: null,
  },

  // === CHAPTER 2: SARAH ENCOUNTER ===
  ch2_sarah_intro: {
    id: 'ch2_sarah_intro',
    speaker: 'Sarah',
    role: 'Investigative Journalist',
    text: 'Stop right there. Keep your hands where I can see them. Did anyone follow you off the avenue?',
    cameraHint: 'sarah',
    nextNodeId: 'ch2_sarah_choice',
  },
  ch2_sarah_choice: {
    id: 'ch2_sarah_choice',
    speaker: 'Daniel',
    role: 'You',
    text: '...',
    cameraHint: 'daniel',
    choices: [
      {
        id: 'honest',
        text: 'Nobody followed me. Someone texted me about Elias Vance.',
        nextNodeId: 'ch2_sarah_honest',
        relationshipDelta: { character: 'sarah', delta: 2 },
        decisionLog: { key: 'ch2_sarah_trust', value: 'Shared the anonymous text openly' },
      },
      {
        id: 'guarded',
        text: 'Who are you? And why are you waiting inside a condemned station?',
        nextNodeId: 'ch2_sarah_guarded',
        relationshipDelta: { character: 'sarah', delta: -1 },
        decisionLog: { key: 'ch2_sarah_trust', value: 'Confronted Sarah cautiously' },
      },
    ],
  },
  ch2_sarah_honest: {
    id: 'ch2_sarah_honest',
    speaker: 'Sarah',
    role: 'Investigative Journalist',
    text: 'Okay. Lower your voice. I’m Sarah — journalist, off the record. For nine months I’ve been tracking people who walked out of Aster City and vanished from every database.',
    cameraHint: 'sarah',
    unlockEvidenceId: 'ch2_newspaper',
    nextNodeId: 'ch2_sarah_explain',
  },
  ch2_sarah_guarded: {
    id: 'ch2_sarah_guarded',
    speaker: 'Sarah',
    role: 'Investigative Journalist',
    text: 'Fair question. Sarah — reporter. I broke in here because six families swear their relatives existed, yet city registries say those people were never born.',
    cameraHint: 'sarah',
    unlockEvidenceId: 'ch2_newspaper',
    nextNodeId: 'ch2_sarah_explain',
  },
  ch2_sarah_explain: {
    id: 'ch2_sarah_explain',
    speaker: 'Sarah',
    role: 'Investigative Journalist',
    text: 'Elias Vance is on my board. Whoever ran this station sealed their records office behind a four-digit keypad. Check the frozen departures board and the ticket booth — the code is hidden in plain sight.',
    cameraHint: 'wide',
    triggerFlag: 'talked_sarah',
    nextNodeId: null,
  },

  // === CHAPTER 2: SARAH FOLLOW-UP AFTER UNLOCKING ===
  ch2_sarah_after_unlock: {
    id: 'ch2_sarah_after_unlock',
    speaker: 'Sarah',
    role: 'Investigative Journalist',
    text: 'You actually got the steel door open. Whatever is on those shelves ties straight to an operation called The Archive. Check the negative and that recorder — carefully.',
    cameraHint: 'sarah',
    nextNodeId: null,
  },

  // === CHAPTER 2: RECORDER ENDING ===
  ch2_recorder_reaction: {
    id: 'ch2_recorder_reaction',
    speaker: 'Daniel',
    role: 'You',
    text: 'That’s my voice. I never stepped foot in this station... or did I?',
    cameraHint: 'daniel',
    audioCue: 'anomaly',
    nextNodeId: 'ch2_recorder_reaction_2',
  },
  ch2_recorder_reaction_2: {
    id: 'ch2_recorder_reaction_2',
    speaker: 'Sarah',
    role: 'Investigative Journalist',
    text: 'Daniel, look at me. Your voice mentioned Meridian Plaza. If you want the truth, we go inside tonight — before they realize we know what they erased.',
    cameraHint: 'sarah',
    triggerFlag: 'ch2_complete',
    nextNodeId: null,
  },

  // === CHAPTER 3: INTRO WHISPER ===
  ch3_sarah_briefing: {
    id: 'ch3_sarah_briefing',
    speaker: 'Sarah',
    role: 'Investigative Journalist',
    text: 'Meridian Plaza looks ordinary from the street, but Sub-Level B isn’t on any city blueprint. Stay out of the guards’ sightlines, crouch behind cover, and grab the keycard from the security office.',
    cameraHint: 'sarah',
    triggerFlag: 'ch3_briefed',
    nextNodeId: null,
  },

  // === CHAPTER 3: SUBJECT 017 FINALE ===
  ch3_finale_discovery: {
    id: 'ch3_finale_discovery',
    speaker: 'Daniel',
    role: 'You',
    text: 'Subject 017... "Memory reconstruction incomplete. Subject exhibits unexpected recall." That’s my apartment address. That’s my name.',
    cameraHint: 'daniel',
    audioCue: 'anomaly',
    nextNodeId: 'ch3_finale_alarm',
  },
  ch3_finale_alarm: {
    id: 'ch3_finale_alarm',
    speaker: 'Facility Intercom',
    role: 'Security Override',
    text: 'Sub-Level B containment sealed. Vault breach confirmed.',
    cameraHint: 'wide',
    audioCue: 'alarm',
    nextNodeId: 'ch3_finale_voice',
  },
  ch3_finale_voice: {
    id: 'ch3_finale_voice',
    speaker: 'Unknown Voice',
    role: 'The Archive',
    text: 'Daniel. Welcome back.',
    cameraHint: 'daniel',
    audioCue: 'voice',
    triggerFlag: 'ch3_complete',
    nextNodeId: null,
  },
};

export const MISSION_STEPS: Record<ChapterId, MissionStep[]> = {
  1: [
    { id: 'c1_s1', label: 'Check phone on window desk', requiredFlag: 'checked_phone' },
    { id: 'c1_s2', label: 'Speak with Marcus', requiredFlag: 'talked_marcus' },
    { id: 'c1_s3', label: 'Inspect framed photograph', requiredFlag: 'photo_anomaly_done' },
    { id: 'c1_s4', label: 'Leave Apartment 4B', requiredFlag: 'ch1_complete' },
  ],
  2: [
    { id: 'c2_s1', label: 'Speak with Sarah', requiredFlag: 'talked_sarah' },
    { id: 'c2_s2', label: 'Find code clues (04 · 17)', requiredFlag: 'found_code_clues', optional: true },
    { id: 'c2_s3', label: 'Unlock Records Room (0417)', requiredFlag: 'records_unlocked' },
    { id: 'c2_s4', label: 'Play hidden voice recorder', requiredFlag: 'ch2_complete' },
  ],
  3: [
    { id: 'c3_s1', label: 'Locate Level-B keycard', requiredFlag: 'has_keycard' },
    { id: 'c3_s2', label: 'Take Sub-Level B elevator', requiredFlag: 'entered_underground' },
    { id: 'c3_s3', label: 'Inspect Memory Project terminal', requiredFlag: 'read_terminal', optional: true },
    { id: 'c3_s4', label: 'Open Subject 017 vault file', requiredFlag: 'ch3_complete' },
  ],
};

export function getInitialObjective(chapter: ChapterId): string {
  return CHAPTERS[chapter].initialObjective;
}
