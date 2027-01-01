import { ChapterId, GameSettings } from '../types/game';

export class AudioManager {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private ambienceGain: GainNode | null = null;
  private droneOsc1: OscillatorNode | null = null;
  private droneOsc2: OscillatorNode | null = null;
  private rainGain: GainNode | null = null;
  private alarmTimer: number | null = null;
  private stepToggle = false;
  private unlocked = false;
  private currentChapter: ChapterId = 1;
  private settings: {
    masterVolume: number;
    musicVolume: number;
    sfxVolume: number;
    dialogueVolume: number;
  } = {
    masterVolume: 0.78,
    musicVolume: 0.55,
    sfxVolume: 0.85,
    dialogueVolume: 0.9,
  };

  public unlock(): void {
    if (this.unlocked) {
      if (this.ctx?.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.ambienceGain = this.ctx.createGain();

      this.musicGain.connect(this.masterGain);
      this.sfxGain.connect(this.masterGain);
      this.ambienceGain.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      this.applyVolumes();
      this.startAmbienceBeds();
      this.setChapterMood(this.currentChapter);
      this.unlocked = true;
    } catch {
      // Web Audio blocked or unavailable
    }
  }

  public updateSettings(settings: GameSettings): void {
    this.settings = {
      masterVolume: settings.masterVolume,
      musicVolume: settings.musicVolume,
      sfxVolume: settings.sfxVolume,
      dialogueVolume: settings.dialogueVolume,
    };
    this.applyVolumes();
  }

  private applyVolumes(): void {
    if (!this.ctx || !this.masterGain || !this.musicGain || !this.sfxGain || !this.ambienceGain) {
      return;
    }
    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(this.settings.masterVolume, now, 0.08);
    this.musicGain.gain.setTargetAtTime(this.settings.musicVolume * 0.22, now, 0.12);
    this.sfxGain.gain.setTargetAtTime(this.settings.sfxVolume * 0.55, now, 0.08);
    this.ambienceGain.gain.setTargetAtTime(this.settings.sfxVolume * 0.18, now, 0.2);
  }

  private startAmbienceBeds(): void {
    if (!this.ctx || !this.musicGain || !this.ambienceGain) return;

    // Two subtle atmospheric drone oscillators for adaptive score
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 260;
    filter.connect(this.musicGain);

    this.droneOsc1 = this.ctx.createOscillator();
    this.droneOsc2 = this.ctx.createOscillator();
    this.droneOsc1.type = 'sine';
    this.droneOsc2.type = 'triangle';
    this.droneOsc1.frequency.value = 73.42; // D2
    this.droneOsc2.frequency.value = 110.0; // A2

    const g1 = this.ctx.createGain();
    const g2 = this.ctx.createGain();
    g1.gain.value = 0.65;
    g2.gain.value = 0.22;

    this.droneOsc1.connect(g1).connect(filter);
    this.droneOsc2.connect(g2).connect(filter);
    this.droneOsc1.start();
    this.droneOsc2.start();

    // Filtered noise bed for city traffic / station wind / rain
    const bufferSize = this.ctx.sampleRate * 2;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;

    const noiseFilter = this.ctx.createBiquadFilter();
    noiseFilter.type = 'bandpass';
    noiseFilter.frequency.value = 340;
    noiseFilter.Q.value = 0.7;

    this.rainGain = this.ctx.createGain();
    this.rainGain.gain.value = 0.25;

    noise.connect(noiseFilter).connect(this.rainGain).connect(this.ambienceGain);
    noise.start();
  }

  public setChapterMood(chapter: ChapterId): void {
    this.currentChapter = chapter;
    this.stopAlarm();
    if (!this.ctx || !this.droneOsc1 || !this.droneOsc2 || !this.rainGain) return;
    const now = this.ctx.currentTime;
    if (chapter === 1) {
      // Warm calm D2 + A2
      this.droneOsc1.frequency.setTargetAtTime(73.42, now, 1.5);
      this.droneOsc2.frequency.setTargetAtTime(110.0, now, 1.5);
      this.rainGain.gain.setTargetAtTime(0.16, now, 1.0);
    } else if (chapter === 2) {
      // Suspenseful minor/suspended C2 + F#2/G2 tension
      this.droneOsc1.frequency.setTargetAtTime(65.41, now, 1.5);
      this.droneOsc2.frequency.setTargetAtTime(92.5, now, 1.5);
      this.rainGain.gain.setTargetAtTime(0.36, now, 1.0);
    } else {
      // Deep brooding subterranean B1 + F2
      this.droneOsc1.frequency.setTargetAtTime(61.74, now, 1.5);
      this.droneOsc2.frequency.setTargetAtTime(87.31, now, 1.5);
      this.rainGain.gain.setTargetAtTime(0.28, now, 1.0);
    }
  }

  public playFootstep(
    surface: 'wood' | 'concrete' | 'marble' = 'concrete',
    sprinting = false,
    crouching = false,
  ): void {
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    this.stepToggle = !this.stepToggle;

    const baseFreq =
      surface === 'wood'
        ? this.stepToggle ? 115 : 102
        : surface === 'marble'
          ? this.stepToggle ? 210 : 185
          : this.stepToggle ? 145 : 128;

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.08);

    const vol = crouching ? 0.045 : sprinting ? 0.25 : 0.12;
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);

    osc.connect(g).connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  public playJump(): void {
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(95, now);
    osc.frequency.exponentialRampToValueAtTime(160, now + 0.11);
    g.gain.setValueAtTime(0.11, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    osc.connect(g).connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  public playLand(surface: 'wood' | 'concrete' | 'marble' = 'concrete'): void {
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(surface === 'marble' ? 140 : 96, now);
    osc.frequency.exponentialRampToValueAtTime(36, now + 0.12);
    g.gain.setValueAtTime(0.24, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(g).connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  public playAlertChime(): void {
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    [330, 440].forEach((freq, i) => {
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now + i * 0.08);
      const filter = this.ctx!.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 900;
      g.gain.setValueAtTime(0.001, now + i * 0.08);
      g.gain.linearRampToValueAtTime(0.2, now + i * 0.08 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.08 + 0.22);
      osc.connect(filter).connect(g).connect(this.sfxGain!);
      osc.start(now + i * 0.08);
      osc.stop(now + i * 0.08 + 0.24);
    });
  }

  public playPhoneNotification(): void {
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    [587.33, 880].forEach((freq, i) => {
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.11);
      g.gain.setValueAtTime(0.001, now + i * 0.11);
      g.gain.linearRampToValueAtTime(0.35, now + i * 0.11 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.11 + 0.36);
      osc.connect(g).connect(this.sfxGain!);
      osc.start(now + i * 0.11);
      osc.stop(now + i * 0.11 + 0.38);
    });
  }

  public playAnomalySting(): void {
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc2.type = 'sine';
    osc.frequency.setValueAtTime(92, now);
    osc.frequency.exponentialRampToValueAtTime(46, now + 2.2);
    osc2.frequency.setValueAtTime(185, now);
    osc2.frequency.linearRampToValueAtTime(174, now + 2.2);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(620, now);
    filter.frequency.exponentialRampToValueAtTime(110, now + 2.2);

    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.4, now + 0.12);
    g.gain.exponentialRampToValueAtTime(0.001, now + 2.4);

    osc.connect(filter);
    osc2.connect(filter);
    filter.connect(g).connect(this.sfxGain);
    osc.start(now);
    osc2.start(now);
    osc.stop(now + 2.45);
    osc2.stop(now + 2.45);
  }

  public playKeypadBeep(success = false, fail = false): void {
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = fail ? 'square' : 'sine';
    const freq = success ? 660 : fail ? 160 : 520;
    osc.frequency.setValueAtTime(freq, now);
    if (success) osc.frequency.setValueAtTime(880, now + 0.12);
    g.gain.setValueAtTime(0.24, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + (success ? 0.32 : fail ? 0.35 : 0.08));
    osc.connect(g).connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.36);
  }

  public playDoorOpen(): void {
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(125, now);
    osc.frequency.linearRampToValueAtTime(68, now + 0.5);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 320;
    g.gain.setValueAtTime(0.22, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
    osc.connect(filter).connect(g).connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.6);
  }

  public playElevatorHum(): void {
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(88, now);
    osc.frequency.linearRampToValueAtTime(62, now + 1.4);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.32, now + 0.25);
    g.gain.exponentialRampToValueAtTime(0.001, now + 1.6);
    osc.connect(g).connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 1.65);
  }

  public playRecorderTone(): void {
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1020, now);
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(g).connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  public playSecurityAlarm(): void {
    this.stopAlarm();
    if (!this.ctx || !this.sfxGain) return;
    const triggerPulse = () => {
      if (!this.ctx || !this.sfxGain) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(420, now);
      osc.frequency.linearRampToValueAtTime(290, now + 0.45);
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 950;
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.24, now + 0.06);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.52);
      osc.connect(filter).connect(g).connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.56);
    };
    triggerPulse();
    this.alarmTimer = window.setInterval(triggerPulse, 950);
  }

  public stopAlarm(): void {
    if (this.alarmTimer !== null) {
      window.clearInterval(this.alarmTimer);
      this.alarmTimer = null;
    }
  }

  public playUiClick(): void {
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(440, now);
    osc.frequency.exponentialRampToValueAtTime(260, now + 0.05);
    g.gain.setValueAtTime(0.12, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    osc.connect(g).connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.07);
  }

  public dispose(): void {
    this.stopAlarm();
    try {
      this.droneOsc1?.stop();
      this.droneOsc2?.stop();
      void this.ctx?.close();
    } catch {
      // Ignore cleanup errors
    }
  }
}
