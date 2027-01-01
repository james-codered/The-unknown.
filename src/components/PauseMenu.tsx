import React from 'react';

interface PauseMenuProps {
  chapterLabel: string;
  onResume: () => void;
  onSave: () => void;
  onOpenSettings: () => void;
  onRestartCheckpoint: () => void;
  onMainMenu: () => void;
}

export const PauseMenu: React.FC<PauseMenuProps> = ({
  chapterLabel,
  onResume,
  onSave,
  onOpenSettings,
  onRestartCheckpoint,
  onMainMenu,
}) => {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#0d0f12]/84 p-6">
      <div className="w-full max-w-sm animate-fade-in border border-[#2a313b] bg-[#14171c] p-8">
        <p className="text-xs tracking-[0.22em] text-[#c8a25a]">PAUSED</p>
        <h2 className="mt-1 font-display text-3xl font-semibold text-[#edeae2]">
          {chapterLabel}
        </h2>

        <div className="mt-7 flex flex-col gap-2.5">
          <button
            onClick={onResume}
            className="w-full border border-[#c8a25a]/70 bg-[#1d222a] px-4 py-2.5 text-left text-sm font-medium text-[#edeae2] transition-colors hover:bg-[#262d37]"
          >
            Resume
          </button>
          <button
            onClick={onSave}
            className="w-full border border-[#2a313b] bg-[#171b21] px-4 py-2.5 text-left text-sm text-[#edeae2] transition-colors hover:border-[#c8a25a]/60"
          >
            Save Game
          </button>
          <button
            onClick={onOpenSettings}
            className="w-full border border-[#2a313b] bg-[#171b21] px-4 py-2.5 text-left text-sm text-[#edeae2] transition-colors hover:border-[#c8a25a]/60"
          >
            Settings
          </button>
          <button
            onClick={onRestartCheckpoint}
            className="w-full border border-[#2a313b] bg-[#171b21] px-4 py-2.5 text-left text-sm text-[#edeae2] transition-colors hover:border-[#c8a25a]/60"
          >
            Restart Checkpoint
          </button>
          <button
            onClick={onMainMenu}
            className="mt-2 w-full border border-transparent px-4 py-2.5 text-left text-sm text-[#9fa5ad] transition-colors hover:border-[#2a313b] hover:text-[#edeae2]"
          >
            Main Menu
          </button>
        </div>
      </div>
    </div>
  );
};
