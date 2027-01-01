import React from 'react';
import { X } from 'lucide-react';

interface CreditsModalProps {
  onClose: () => void;
}

export const CreditsModal: React.FC<CreditsModalProps> = ({ onClose }) => {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#0d0f12]/90 p-6">
      <div className="w-full max-w-md animate-fade-in border border-[#2a313b] bg-[#14171c] p-8 text-center">
        <p className="text-xs tracking-[0.26em] text-[#c8a25a]">THE MEMORY PROJECT</p>
        <h2 className="mt-2 font-display text-4xl font-semibold text-[#edeae2]">
          THE UNKNOWN
        </h2>
        <div className="mt-6 space-y-3 border-t border-[#252c35] pt-6 text-sm text-[#b6bcc4]">
          <p>
            <span className="block text-xs text-[#8f969f]">Story & World Direction</span>
            Aster City Narrative Unit
          </p>
          <p>
            <span className="block text-xs text-[#8f969f]">3D Environments & Characters</span>
            Procedural WebGL / Three.js
          </p>
          <p>
            <span className="block text-xs text-[#8f969f]">Score & Atmospheric Audio</span>
            Adaptive Web Audio Synthesis
          </p>
          <p className="pt-2 text-xs text-[#8f969f]">
            Chapters I–III · Single-Player Mystery Adventure
          </p>
        </div>
        <button
          onClick={onClose}
          className="mt-8 inline-flex items-center gap-1.5 border border-[#c8a25a]/65 px-5 py-2 text-xs font-medium text-[#edeae2] hover:bg-[#1f242c]"
        >
          <X className="h-3.5 w-3.5" />
          <span>Return</span>
        </button>
      </div>
    </div>
  );
};
