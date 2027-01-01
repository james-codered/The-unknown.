import React, { useEffect, useRef, useState } from 'react';
import { Delete, Play, X } from 'lucide-react';
import { ActiveInspectState, PhoneMessage } from '../types/game';
import { createErasedPhotoTexture } from '../game/textures';

interface InspectModalProps {
  inspect: ActiveInspectState;
  messages: PhoneMessage[];
  onKeypadSubmit: (code: string) => boolean;
  onPlayRecorder: () => void;
  onClose: () => void;
}

const PhotoPreviewCanvas: React.FC<{ unaltered: boolean }> = ({ unaltered }) => {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const tex = createErasedPhotoTexture(unaltered, 1);
    const src = tex.image as HTMLCanvasElement;
    const dst = ref.current;
    if (dst) {
      const ctx = dst.getContext('2d');
      ctx?.drawImage(src, 0, 0, dst.width, dst.height);
    }
    tex.dispose();
  }, [unaltered]);

  return (
    <canvas
      ref={ref}
      width={512}
      height={384}
      className="h-auto w-full border border-[#3a3f46]"
    />
  );
};

export const InspectModal: React.FC<InspectModalProps> = ({
  inspect,
  messages,
  onKeypadSubmit,
  onPlayRecorder,
  onClose,
}) => {
  const [pin, setPin] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);
  const [playingLine, setPlayingLine] = useState(-1);

  const handleDigit = (d: string) => {
    if (pin.length >= 4) return;
    setPinError(null);
    const next = pin + d;
    setPin(next);
    if (next.length === 4) {
      const ok = onKeypadSubmit(next);
      if (!ok) {
        setPinError('Access denied. Combine the frozen departure hour (04) and Elias’s locker ref (17).');
        window.setTimeout(() => setPin(''), 550);
      }
    }
  };

  const startRecorderPlayback = () => {
    onPlayRecorder();
    setPlayingLine(0);
    const lines = inspect.content?.length ?? 0;
    for (let i = 1; i < lines; i++) {
      window.setTimeout(() => setPlayingLine(i), i * 1650);
    }
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#0d0f12]/88 p-4 sm:p-6">
      <div className="w-full max-w-xl animate-fade-in border border-[#2f3742] bg-[#14171c] p-6 sm:p-7">
        <div className="flex items-start justify-between gap-4 border-b border-[#252c35] pb-4">
          <div>
            {inspect.subtitle && (
              <p className="text-xs text-[#c8a25a]">{inspect.subtitle}</p>
            )}
            <h3 className="mt-0.5 font-display text-2xl font-semibold text-[#edeae2]">
              {inspect.title}
            </h3>
          </div>
          <button
            onClick={onClose}
            className="flex items-center gap-1 border border-[#2a313b] px-2.5 py-1.5 text-xs text-[#c7ccd2] hover:border-[#c8a25a]/65"
          >
            <X className="h-3.5 w-3.5" />
            <span>Close</span>
          </button>
        </div>

        {/* Phone Messages */}
        {inspect.type === 'phone' && (
          <div className="archive-scroll mt-5 max-h-[380px] space-y-3 overflow-y-auto pr-1">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`border p-4 ${
                  msg.highlight
                    ? 'border-[#c8a25a]/65 bg-[#1e1c18]'
                    : 'border-[#252c35] bg-[#181c22]'
                }`}
              >
                <div className="flex items-center justify-between text-xs">
                  <span className={msg.highlight ? 'font-medium text-[#c8a25a]' : 'text-[#c7ccd2]'}>
                    {msg.sender}
                  </span>
                  <span className="font-mono text-[#8f969f] tabular-nums">{msg.time}</span>
                </div>
                <p className="mt-2 text-sm leading-relaxed text-[#edeae2]">{msg.body}</p>
              </div>
            ))}
          </div>
        )}

        {/* Erased Photograph or Unaltered Negative */}
        {inspect.type === 'erased_photo' && (
          <div className="mt-5 space-y-4">
            <PhotoPreviewCanvas unaltered={inspect.visualType === 'negative'} />
            <p className="text-sm leading-relaxed text-[#c7ccd2]">
              {inspect.content?.[0]}
            </p>
          </div>
        )}

        {/* Document / Terminal / Subject 017 Dossier */}
        {(inspect.type === 'document' ||
          inspect.type === 'terminal' ||
          inspect.type === 'subject_file') && (
          <div
            className={`mt-5 space-y-3 border p-5 ${
              inspect.type === 'subject_file'
                ? 'border-[#c8a25a]/60 bg-[#1a1815]'
                : inspect.type === 'terminal'
                  ? 'border-[#4a6f8c]/55 bg-[#0f1419] font-mono text-xs'
                  : 'border-[#2a313b] bg-[#171b21]'
            }`}
          >
            {inspect.content?.map((line, i) => (
              <p
                key={i}
                className={
                  inspect.type === 'terminal'
                    ? 'leading-relaxed text-[#b9d2e6]'
                    : 'text-sm leading-relaxed text-[#dcd9d0]'
                }
              >
                {line}
              </p>
            ))}
          </div>
        )}

        {/* Voice Recorder */}
        {inspect.type === 'recorder' && (
          <div className="mt-5 space-y-4">
            <div className="flex items-center justify-between border border-[#2a313b] bg-[#0f1216] px-4 py-3">
              <div>
                <div className="font-mono text-xs text-[#c8a25a] tabular-nums">
                  OCT 15 · 04:17:00
                </div>
                <div className="text-xs text-[#9fa5ad]">Voice Match: Daniel (98%)</div>
              </div>
              <button
                onClick={startRecorderPlayback}
                className="flex items-center gap-2 border border-[#c8a25a]/70 bg-[#1b1f26] px-4 py-2 text-xs font-medium text-[#edeae2] hover:bg-[#242a34]"
              >
                <Play className="h-3.5 w-3.5 text-[#c8a25a]" />
                <span>{playingLine >= 0 ? 'Replay Tape' : 'Play Tape'}</span>
              </button>
            </div>
            <div className="space-y-2 border border-[#252c35] bg-[#111419] p-4 font-mono text-xs">
              {inspect.content?.map((line, idx) => (
                <p
                  key={idx}
                  className={
                    idx <= playingLine
                      ? 'text-[#edeae2] transition-opacity'
                      : 'text-[#6c737d]'
                  }
                >
                  {line}
                </p>
              ))}
            </div>
          </div>
        )}

        {/* Keypad Puzzle (Records Room) */}
        {inspect.type === 'keypad' && (
          <div className="mt-5">
            <p className="mb-4 text-xs text-[#9fa5ad]">{inspect.keypadHint}</p>
            <div className="mb-4 flex items-center justify-center gap-3 border border-[#2a313b] bg-[#0d1014] py-4">
              {[0, 1, 2, 3].map((slot) => (
                <div
                  key={slot}
                  className="flex h-12 w-12 items-center justify-center border border-[#3a424d] bg-[#161a20] font-mono text-2xl text-[#c8a25a] tabular-nums"
                >
                  {pin[slot] ?? '·'}
                </div>
              ))}
            </div>
            {pinError && (
              <p className="mb-3 text-center text-xs text-[#e08b55]">{pinError}</p>
            )}
            <div className="mx-auto grid max-w-[260px] grid-cols-3 gap-2">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
                <button
                  key={d}
                  onClick={() => handleDigit(d)}
                  className="h-12 border border-[#2f3742] bg-[#181c22] font-mono text-lg text-[#edeae2] transition-colors hover:border-[#c8a25a]/75 hover:bg-[#222832]"
                >
                  {d}
                </button>
              ))}
              <button
                onClick={() => setPin('')}
                className="h-12 border border-[#2f3742] bg-[#181c22] text-xs text-[#9fa5ad] hover:border-[#c8a25a]/65"
              >
                CLR
              </button>
              <button
                onClick={() => handleDigit('0')}
                className="h-12 border border-[#2f3742] bg-[#181c22] font-mono text-lg text-[#edeae2] hover:border-[#c8a25a]/75"
              >
                0
              </button>
              <button
                onClick={() => setPin((p) => p.slice(0, -1))}
                className="flex h-12 items-center justify-center border border-[#2f3742] bg-[#181c22] text-[#9fa5ad] hover:border-[#c8a25a]/65"
                aria-label="Backspace"
              >
                <Delete className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
