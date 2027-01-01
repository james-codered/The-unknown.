import React from 'react';
import { ChevronRight } from 'lucide-react';
import { DialogueChoice, DialogueNode, SubtitleSize } from '../types/game';

interface DialogueBoxProps {
  node: DialogueNode;
  subtitleSize: SubtitleSize;
  onAdvance: () => void;
  onChoose: (choice: DialogueChoice) => void;
}

export const DialogueBox: React.FC<DialogueBoxProps> = ({
  node,
  subtitleSize,
  onAdvance,
  onChoose,
}) => {
  const textClass =
    subtitleSize === 'small'
      ? 'text-sm leading-relaxed'
      : subtitleSize === 'large'
        ? 'text-lg leading-relaxed'
        : 'text-base leading-relaxed';

  const hasChoices = node.choices && node.choices.length > 0;

  return (
    <div className="fixed inset-x-0 bottom-0 z-30 flex justify-center bg-gradient-to-t from-[#0d0f12]/96 via-[#0d0f12]/80 to-transparent px-4 pb-7 pt-20 sm:px-8">
      <div className="w-full max-w-3xl animate-fade-in border border-[#2f3742] bg-[#111419]/95 p-6">
        <div className="mb-3 flex items-baseline gap-3">
          <span className="font-display text-xl font-semibold tracking-wide text-[#c8a25a]">
            {node.speaker}
          </span>
          {node.role && (
            <span className="text-xs text-[#9fa5ad]">{node.role}</span>
          )}
        </div>

        {!hasChoices ? (
          <>
            <p className={`${textClass} text-[#edeae2]`}>{node.text}</p>
            <div className="mt-5 flex justify-end">
              <button
                onClick={onAdvance}
                className="flex items-center gap-1.5 border border-[#c8a25a]/65 bg-[#1a1f26] px-4 py-2 text-xs font-medium text-[#edeae2] transition-colors hover:border-[#dfc07f] hover:bg-[#232933]"
              >
                <span>{node.nextNodeId ? 'Continue' : 'Close'}</span>
                <ChevronRight className="h-3.5 w-3.5 text-[#c8a25a]" />
              </button>
            </div>
          </>
        ) : (
          <div className="mt-2 flex flex-col gap-2">
            {node.choices!.map((choice, idx) => (
              <button
                key={choice.id}
                onClick={() => onChoose(choice)}
                className="flex items-center gap-3 border border-[#2a313b] bg-[#171b22] px-4 py-3 text-left text-sm text-[#edeae2] transition-colors hover:border-[#c8a25a]/80 hover:bg-[#1f252e]"
              >
                <span className="font-mono text-xs text-[#c8a25a] tabular-nums">
                  {idx + 1}.
                </span>
                <span>{choice.text}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
