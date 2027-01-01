import React, { useRef } from 'react';
import { RotateCcw, Upload, UserCheck, X } from 'lucide-react';
import {
  DifficultyLevel,
  GameSettings,
  GraphicsQuality,
  SubtitleSize,
} from '../types/game';

export interface CustomDanielUiState {
  active: boolean;
  fileName: string | null;
  byteLength: number | null;
  busy: boolean;
  message: string | null;
  error: string | null;
}

interface SettingsMenuProps {
  settings: GameSettings;
  customDaniel: CustomDanielUiState;
  onChange: (next: GameSettings) => void;
  onSelectCustomDanielFile: (file: File) => void;
  onRestoreProceduralDaniel: () => void;
  onClose: () => void;
}

export const SettingsMenu: React.FC<SettingsMenuProps> = ({
  settings,
  customDaniel,
  onChange,
  onSelectCustomDanielFile,
  onRestoreProceduralDaniel,
  onClose,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const update = <K extends keyof GameSettings>(key: K, value: GameSettings[K]) => {
    onChange({ ...settings, [key]: value });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0d0f12]/90 p-4 sm:p-8">
      <div className="flex h-full max-h-[680px] w-full max-w-3xl flex-col border border-[#2a313b] bg-[#14171c]">
        <div className="flex items-center justify-between border-b border-[#252c35] px-6 py-4">
          <h2 className="font-display text-2xl font-semibold text-[#edeae2]">
            Settings
          </h2>
          <button
            onClick={onClose}
            className="flex items-center gap-1.5 border border-[#2a313b] px-3 py-1.5 text-xs text-[#c7ccd2] hover:border-[#c8a25a]/70"
          >
            <X className="h-3.5 w-3.5" />
            <span>Done</span>
          </button>
        </div>

        <div className="archive-scroll grid flex-1 grid-cols-1 gap-8 overflow-y-auto p-6 md:grid-cols-2">
          {/* Custom Daniel Character Model */}
          <section className="space-y-3 border border-[#2a313b] bg-[#101318] p-4 md:col-span-2">
            {/* Intentionally omit accept attribute so Android Downloads never greys out .glb files */}
            <input
              ref={fileInputRef}
              type="file"
              className="hidden"
              aria-label="Select custom Daniel GLB model"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) onSelectCustomDanielFile(file);
                e.target.value = '';
              }}
            />
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="text-xs font-medium tracking-[0.18em] text-[#c8a25a]">
                  CHARACTER MODEL — DANIEL
                </h3>
                <p className="mt-1 text-xs text-[#c7ccd2]">
                  {customDaniel.active ? (
                    <span className="inline-flex items-center gap-1.5 text-[#edeae2]">
                      <UserCheck className="h-3.5 w-3.5 text-[#c8a25a]" />
                      <span>
                        Custom GLB:{' '}
                        <span className="font-mono">{customDaniel.fileName ?? 'daniel.glb'}</span>
                        {customDaniel.byteLength
                          ? ` (${(customDaniel.byteLength / (1024 * 1024)).toFixed(1)} MB)`
                          : ''}
                      </span>
                    </span>
                  ) : (
                    <span>Active: Default Procedural Daniel (Fallback)</span>
                  )}
                </p>
                <p className="mt-1 text-[11px] leading-relaxed text-[#8d959f]">
                  Select <span className="font-mono text-[#c7ccd2]">daniel-formal-mobile.glb</span>{' '}
                  from your Downloads folder. Saved locally in browser storage so it loads
                  automatically next time you play.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={customDaniel.busy}
                  onClick={() => fileInputRef.current?.click()}
                  className={`inline-flex items-center gap-1.5 border px-3.5 py-2 text-xs font-medium transition-colors ${
                    customDaniel.busy
                      ? 'cursor-not-allowed border-[#2a313b] bg-[#161a20] text-[#7c848f]'
                      : 'border-[#c8a25a]/85 bg-[#211d14] text-[#edeae2] hover:bg-[#2d261a]'
                  }`}
                >
                  <Upload className="h-3.5 w-3.5 text-[#c8a25a]" />
                  <span>
                    {customDaniel.busy
                      ? 'Loading GLB...'
                      : customDaniel.active
                        ? 'Replace Custom GLB'
                        : 'Load Custom Daniel GLB'}
                  </span>
                </button>
                {customDaniel.active && (
                  <button
                    type="button"
                    disabled={customDaniel.busy}
                    onClick={onRestoreProceduralDaniel}
                    className="inline-flex items-center gap-1.5 border border-[#2f3742] bg-[#161a21] px-3 py-2 text-xs text-[#c7ccd2] hover:border-[#c8a25a]/70 hover:text-[#edeae2]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Restore Procedural Daniel</span>
                  </button>
                )}
              </div>
            </div>
            {customDaniel.message && !customDaniel.error && (
              <p className="text-[11px] text-[#c8a25a]">{customDaniel.message}</p>
            )}
            {customDaniel.error && (
              <p className="border border-[#d9483b]/60 bg-[#1c1111] px-3 py-2 text-[11px] text-[#f0d8d5]">
                {customDaniel.error}
              </p>
            )}
          </section>

          {/* Graphics */}
          <section className="space-y-4">
            <h3 className="text-xs font-medium tracking-[0.18em] text-[#c8a25a]">
              GRAPHICS
            </h3>
            <div>
              <span className="mb-2 block text-xs text-[#c7ccd2]">Quality Preset</span>
              <div className="grid grid-cols-3 gap-2">
                {(['low', 'medium', 'high'] as GraphicsQuality[]).map((q) => (
                  <button
                    key={q}
                    onClick={() => update('graphics', q)}
                    className={`border py-2 text-xs capitalize transition-colors ${
                      settings.graphics === q
                        ? 'border-[#c8a25a] bg-[#21201a] text-[#edeae2]'
                        : 'border-[#2a313b] bg-[#171b22] text-[#9fa5ad]'
                    }`}
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>

            <h3 className="pt-4 text-xs font-medium tracking-[0.18em] text-[#c8a25a]">
              CAMERA
            </h3>
            <label className="block space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="text-[#c7ccd2]">Sensitivity</span>
                <span className="font-mono text-[#9fa5ad] tabular-nums">
                  {settings.cameraSensitivity.toFixed(1)}
                </span>
              </div>
              <input
                type="range"
                min={0.4}
                max={2.0}
                step={0.1}
                value={settings.cameraSensitivity}
                onChange={(e) => update('cameraSensitivity', parseFloat(e.target.value))}
                className="unknown-range w-full"
              />
            </label>
            <label className="block space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="text-[#c7ccd2]">Distance</span>
                <span className="font-mono text-[#9fa5ad] tabular-nums">
                  {settings.cameraDistance.toFixed(1)}m
                </span>
              </div>
              <input
                type="range"
                min={3.4}
                max={7.4}
                step={0.2}
                value={settings.cameraDistance}
                onChange={(e) => update('cameraDistance', parseFloat(e.target.value))}
                className="unknown-range w-full"
              />
            </label>
            <label className="flex cursor-pointer items-center justify-between text-xs text-[#c7ccd2]">
              <span>Invert Camera Y</span>
              <input
                type="checkbox"
                checked={settings.invertCameraY}
                onChange={(e) => update('invertCameraY', e.target.checked)}
                className="h-4 w-4 accent-[#c8a25a]"
              />
            </label>
          </section>

          {/* Audio */}
          <section className="space-y-4">
            <h3 className="text-xs font-medium tracking-[0.18em] text-[#c8a25a]">
              AUDIO
            </h3>
            {(
              [
                ['masterVolume', 'Master Volume'],
                ['musicVolume', 'Music Volume'],
                ['sfxVolume', 'Sound Effects'],
                ['dialogueVolume', 'Dialogue Volume'],
              ] as const
            ).map(([k, label]) => (
              <label key={k} className="block space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="text-[#c7ccd2]">{label}</span>
                  <span className="font-mono text-[#9fa5ad] tabular-nums">
                    {Math.round(settings[k] * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={settings[k]}
                  onChange={(e) => update(k, parseFloat(e.target.value))}
                  className="unknown-range w-full"
                />
              </label>
            ))}
          </section>

          {/* Gameplay */}
          <section className="space-y-4">
            <h3 className="text-xs font-medium tracking-[0.18em] text-[#c8a25a]">
              GAMEPLAY
            </h3>
            <label className="flex cursor-pointer items-center justify-between text-xs text-[#c7ccd2]">
              <span>Subtitles</span>
              <input
                type="checkbox"
                checked={settings.subtitlesEnabled}
                onChange={(e) => update('subtitlesEnabled', e.target.checked)}
                className="h-4 w-4 accent-[#c8a25a]"
              />
            </label>
            <div>
              <span className="mb-2 block text-xs text-[#c7ccd2]">Subtitle Size</span>
              <div className="grid grid-cols-3 gap-2">
                {(['small', 'medium', 'large'] as SubtitleSize[]).map((s) => (
                  <button
                    key={s}
                    onClick={() => update('subtitleSize', s)}
                    className={`border py-2 text-xs capitalize ${
                      settings.subtitleSize === s
                        ? 'border-[#c8a25a] bg-[#21201a] text-[#edeae2]'
                        : 'border-[#2a313b] bg-[#171b22] text-[#9fa5ad]'
                    }`}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
            <label className="flex cursor-pointer items-center justify-between text-xs text-[#c7ccd2]">
              <span>Interaction Assistance Markers</span>
              <input
                type="checkbox"
                checked={settings.interactionAssist}
                onChange={(e) => update('interactionAssist', e.target.checked)}
                className="h-4 w-4 accent-[#c8a25a]"
              />
            </label>
            <div>
              <span className="mb-2 block text-xs text-[#c7ccd2]">Stealth Difficulty</span>
              <div className="grid grid-cols-3 gap-2">
                {(['story', 'balanced', 'tense'] as DifficultyLevel[]).map((d) => (
                  <button
                    key={d}
                    onClick={() => update('difficulty', d)}
                    className={`border py-2 text-xs capitalize ${
                      settings.difficulty === d
                        ? 'border-[#c8a25a] bg-[#21201a] text-[#edeae2]'
                        : 'border-[#2a313b] bg-[#171b22] text-[#9fa5ad]'
                    }`}
                  >
                    {d}
                  </button>
                ))}
              </div>
            </div>
          </section>

          {/* Controls */}
          <section className="space-y-4">
            <h3 className="text-xs font-medium tracking-[0.18em] text-[#c8a25a]">
              MOBILE & TOUCH CONTROLS
            </h3>
            <label className="flex cursor-pointer items-center justify-between text-xs text-[#c7ccd2]">
              <span>Show On-Screen Controls</span>
              <input
                type="checkbox"
                checked={settings.touchControlsEnabled}
                onChange={(e) => update('touchControlsEnabled', e.target.checked)}
                className="h-4 w-4 accent-[#c8a25a]"
              />
            </label>
            <label className="block space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="text-[#c7ccd2]">Control Scale</span>
                <span className="font-mono text-[#9fa5ad] tabular-nums">
                  {Math.round(settings.touchControlsScale * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.8}
                max={1.25}
                step={0.05}
                value={settings.touchControlsScale}
                onChange={(e) => update('touchControlsScale', parseFloat(e.target.value))}
                className="unknown-range w-full"
              />
            </label>
            <label className="block space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="text-[#c7ccd2]">Control Opacity</span>
                <span className="font-mono text-[#9fa5ad] tabular-nums">
                  {Math.round(settings.touchControlsOpacity * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.4}
                max={1.0}
                step={0.05}
                value={settings.touchControlsOpacity}
                onChange={(e) => update('touchControlsOpacity', parseFloat(e.target.value))}
                className="unknown-range w-full"
              />
            </label>
          </section>
        </div>
      </div>
    </div>
  );
};
