import React from 'react';
import { CHAPTERS } from '../data/storyData';
import { ChapterId } from '../types/game';

interface MainMenuProps {
  hasSave: boolean;
  savedChapter: ChapterId;
  onContinue: () => void;
  onNewGame: () => void;
  onOpenChapters: () => void;
  onOpenSettings: () => void;
  onOpenCredits: () => void;
}

export const MainMenu: React.FC<MainMenuProps> = ({
  hasSave,
  savedChapter,
  onContinue,
  onNewGame,
  onOpenChapters,
  onOpenSettings,
  onOpenCredits,
}) => {
  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between bg-gradient-to-r from-[#0d0f12]/90 via-[#0d0f12]/52 to-transparent p-8 sm:p-14 lg:p-20">
      <div className="flex items-center gap-3 text-xs tracking-widest text-[#9fa5ad]">
        <span>Aster City</span>
        <span aria-hidden="true">·</span>
        <span>Three Chapters</span>
      </div>

      <div className="max-w-xl animate-fade-in">
        <p className="mb-3 text-xs font-medium tracking-[0.26em] text-[#c8a25a]">
          THE MEMORY PROJECT
        </p>
        <h1
          className="font-display text-5xl font-semibold tracking-[0.06em] text-[#edeae2] sm:text-6xl lg:text-7xl"
          style={{ textWrap: 'balance' }}
        >
          THE UNKNOWN
        </h1>
        <p className="mt-4 max-w-md text-sm leading-relaxed text-[#b6bcc4] sm:text-base">
          An ordinary morning in Aster City unravels when an anonymous message names a friend no
          record says ever existed.
        </p>

        <nav className="mt-10 flex flex-col items-start gap-2.5">
          {hasSave && (
            <button
              onClick={onContinue}
              className="group flex w-64 items-center justify-between border border-[#c8a25a]/65 bg-[#181c22]/92 px-5 py-3 text-left text-sm font-medium text-[#edeae2] transition-colors hover:border-[#dfc07f] hover:bg-[#22272f]"
            >
              <span>Continue</span>
              <span className="font-mono text-xs text-[#c8a25a] tabular-nums">
                {CHAPTERS[savedChapter].numberLabel}
              </span>
            </button>
          )}
          <button
            onClick={onNewGame}
            className="w-64 border border-[#2f3742] bg-[#14171c]/88 px-5 py-3 text-left text-sm font-medium text-[#edeae2] transition-colors hover:border-[#c8a25a]/70 hover:bg-[#1e232a]"
          >
            New Game
          </button>
          <button
            onClick={onOpenChapters}
            className="w-64 border border-transparent px-5 py-2.5 text-left text-sm text-[#c7ccd2] transition-colors hover:border-[#2a313b] hover:bg-[#14171c]/70 hover:text-[#edeae2]"
          >
            Chapters
          </button>
          <button
            onClick={onOpenSettings}
            className="w-64 border border-transparent px-5 py-2.5 text-left text-sm text-[#c7ccd2] transition-colors hover:border-[#2a313b] hover:bg-[#14171c]/70 hover:text-[#edeae2]"
          >
            Settings
          </button>
          <button
            onClick={onOpenCredits}
            className="w-64 border border-transparent px-5 py-2.5 text-left text-sm text-[#c7ccd2] transition-colors hover:border-[#2a313b] hover:bg-[#14171c]/70 hover:text-[#edeae2]"
          >
            Credits
          </button>
        </nav>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-2 text-xs text-[#8f969f]">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
          <span>Move: WASD / Arrows</span>
          <span aria-hidden="true">·</span>
          <span>Look: Drag</span>
          <span aria-hidden="true">·</span>
          <span>Interact: E</span>
          <span aria-hidden="true">·</span>
          <span>Crouch: C</span>
          <span aria-hidden="true">·</span>
          <span>Jump: Space</span>
          <span aria-hidden="true">·</span>
          <span>Evidence: Tab</span>
        </div>
        <button
          onClick={() => {
            window.location.hash = '#inspector';
          }}
          className="border border-[#2f3742] bg-[#14171c]/80 px-3 py-1.5 text-[11px] text-[#c8a25a] transition-colors hover:border-[#c8a25a]/70 hover:text-[#edeae2]"
        >
          GLB Inspector
        </button>
      </div>
    </div>
  );
};
