import React from 'react';
import { X } from 'lucide-react';
import {
  DifficultyLevel,
  GameSettings,
  GraphicsQuality,
  SubtitleSize,
} from '../types/game';

interface SettingsMenuProps {
  settings: GameSettings;
  onChange: (next: GameSettings) => void;
  onClose: () => void;
}

export const SettingsMenu: React.FC<SettingsMenuProps> = ({
  settings,
  onChange,
  onClose,
}) => {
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
