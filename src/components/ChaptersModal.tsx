import React from 'react';
import { Lock, X } from 'lucide-react';
import { CHAPTERS } from '../data/storyData';
import { ChapterId } from '../types/game';

interface ChaptersModalProps {
  unlockedChapters: ChapterId[];
  onSelectChapter: (chapter: ChapterId) => void;
  onClose: () => void;
}

export const ChaptersModal: React.FC<ChaptersModalProps> = ({
  unlockedChapters,
  onSelectChapter,
  onClose,
}) => {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#0d0f12]/88 p-4 sm:p-8">
      <div className="w-full max-w-3xl animate-fade-in border border-[#2a313b] bg-[#14171c] p-6 sm:p-8">
        <div className="flex items-center justify-between border-b border-[#252c35] pb-4">
          <h2 className="font-display text-3xl font-semibold text-[#edeae2]">Chapters</h2>
          <button
            onClick={onClose}
            className="flex items-center gap-1.5 border border-[#2a313b] px-3 py-1.5 text-xs text-[#c7ccd2] hover:border-[#c8a25a]/65"
          >
            <X className="h-3.5 w-3.5" />
            <span>Back</span>
          </button>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-4">
          {([1, 2, 3] as ChapterId[]).map((id) => {
            const ch = CHAPTERS[id];
            const unlocked = unlockedChapters.includes(id);
            return (
              <button
                key={id}
                onClick={() => unlocked && onSelectChapter(id)}
                disabled={!unlocked}
                className={`flex flex-col items-start border p-5 text-left transition-colors sm:flex-row sm:items-center sm:justify-between ${
                  unlocked
                    ? 'border-[#2f3742] bg-[#181c22] hover:border-[#c8a25a]/75'
                    : 'cursor-not-allowed border-[#22272f] bg-[#121519] opacity-60'
                }`}
              >
                <div>
                  <div className="flex items-center gap-2 text-xs text-[#c8a25a]">
                    <span>{ch.numberLabel}</span>
                    <span aria-hidden="true">·</span>
                    <span className="text-[#9fa5ad]">{ch.location}</span>
                  </div>
                  <h3 className="mt-1 font-display text-2xl font-semibold text-[#edeae2]">
                    {ch.title}
                  </h3>
                  <p className="mt-1.5 max-w-xl text-xs leading-relaxed text-[#a8aeb6]">
                    {ch.description}
                  </p>
                </div>
                <div className="mt-3 shrink-0 sm:ml-4 sm:mt-0">
                  {unlocked ? (
                    <span className="border border-[#c8a25a]/60 px-4 py-1.5 text-xs font-medium text-[#edeae2]">
                      Play
                    </span>
                  ) : (
                    <span className="flex items-center gap-1.5 text-xs text-[#8f969f]">
                      <Lock className="h-3.5 w-3.5" />
                      Locked
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
