import React, { useRef } from 'react';
import { Briefcase, Eye, Footprints, Pause, ShieldAlert } from 'lucide-react';
import { GameSettings, InteractableMeta, SubtitleState } from '../types/game';

interface GameHUDProps {
  chapterTitle: string;
  locationLabel: string;
  objectiveText: string;
  nearbyInteractable: InteractableMeta | null;
  suspicion: number;
  alertState: 'patrol' | 'suspicious' | 'alert';
  isCrouching: boolean;
  evidenceCount: number;
  settings: GameSettings;
  subtitle: SubtitleState | null;
  toastText: string | null;
  onInteract: () => void;
  onOpenInvestigation: () => void;
  onPause: () => void;
  onTouchMove: (x: number, y: number) => void;
  onTouchSprint: (active: boolean) => void;
  onToggleCrouch: () => void;
  onCameraDrag: (dx: number, dy: number) => void;
}

export const GameHUD: React.FC<GameHUDProps> = ({
  chapterTitle,
  locationLabel,
  objectiveText,
  nearbyInteractable,
  suspicion,
  alertState,
  isCrouching,
  evidenceCount,
  settings,
  subtitle,
  toastText,
  onInteract,
  onOpenInvestigation,
  onPause,
  onTouchMove,
  onTouchSprint,
  onToggleCrouch,
  onCameraDrag,
}) => {
  const joyRef = useRef<HTMLDivElement | null>(null);
  const joyOrigin = useRef<{ x: number; y: number } | null>(null);
  const camDragRef = useRef<{ x: number; y: number } | null>(null);

  const handleJoyStart = (e: React.PointerEvent) => {
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    const rect = joyRef.current?.getBoundingClientRect();
    if (!rect) return;
    joyOrigin.current = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  };

  const handleJoyMove = (e: React.PointerEvent) => {
    if (!joyOrigin.current) return;
    const dx = e.clientX - joyOrigin.current.x;
    const dy = e.clientY - joyOrigin.current.y;
    const maxR = 44;
    const nx = Math.max(-1, Math.min(1, dx / maxR));
    const ny = Math.max(-1, Math.min(1, dy / maxR));
    onTouchMove(nx, ny);
  };

  const handleJoyEnd = () => {
    joyOrigin.current = null;
    onTouchMove(0, 0);
  };

  const subSizeClass =
    settings.subtitleSize === 'small'
      ? 'text-xs'
      : settings.subtitleSize === 'large'
        ? 'text-base sm:text-lg'
        : 'text-sm sm:text-base';

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-4 sm:p-6">
      {/* Top Bar — minimal unobtrusive info */}
      <div className="flex items-start justify-between gap-4">
        <div className="max-w-sm border border-[#2a313b]/80 bg-[#0d0f12]/82 px-4 py-2.5">
          <div className="flex items-center gap-2 text-[11px] text-[#9fa5ad]">
            <span className="text-[#c8a25a]">{chapterTitle}</span>
            <span aria-hidden="true">·</span>
            <span className="truncate">{locationLabel}</span>
          </div>
          <p className="mt-1 text-xs leading-snug text-[#edeae2] sm:text-sm">{objectiveText}</p>
        </div>

        <div className="pointer-events-auto flex items-center gap-2">
          <button
            onClick={onOpenInvestigation}
            className="flex items-center gap-2 border border-[#2a313b] bg-[#0d0f12]/84 px-3.5 py-2 text-xs font-medium text-[#edeae2] transition-colors hover:border-[#c8a25a]/70 whitespace-nowrap shrink-0"
            title="Evidence Board (Tab)"
          >
            <Briefcase className="h-3.5 w-3.5 text-[#c8a25a]" />
            <span>Evidence</span>
            <span className="font-mono text-[#9fa5ad] tabular-nums">{evidenceCount}</span>
          </button>
          <button
            onClick={onPause}
            className="flex items-center justify-center border border-[#2a313b] bg-[#0d0f12]/84 p-2 text-[#edeae2] transition-colors hover:border-[#c8a25a]/70"
            aria-label="Pause Game"
          >
            <Pause className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Stealth Suspicion Indicator (only appears when guard notices Daniel) */}
      {suspicion > 0.05 && (
        <div className="pointer-events-none mx-auto -mt-auto mb-auto pt-4">
          <div className="flex items-center gap-3 border border-[#c8a25a]/50 bg-[#0d0f12]/88 px-4 py-2">
            {alertState === 'alert' ? (
              <ShieldAlert className="h-4 w-4 text-[#d9483b]" />
            ) : (
              <Eye className="h-4 w-4 text-[#e3a041]" />
            )}
            <div className="w-36">
              <div className="mb-1 flex justify-between text-[11px]">
                <span className={alertState === 'alert' ? 'text-[#d9483b]' : 'text-[#e3a041]'}>
                  {alertState === 'alert' ? 'Detected' : 'Suspicious'}
                </span>
                <span className="font-mono text-[#9fa5ad] tabular-nums">
                  {Math.round(suspicion * 100)}%
                </span>
              </div>
              <div className="h-1.5 w-full bg-[#222831]">
                <div
                  className="h-full transition-all duration-100"
                  style={{
                    width: `${Math.round(suspicion * 100)}%`,
                    backgroundColor: alertState === 'alert' ? '#d9483b' : '#e3a041',
                  }}
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Toast Notification (Evidence collected, Game Saved, etc.) */}
      {toastText && (
        <div className="pointer-events-none fixed left-1/2 top-20 z-20 -translate-x-1/2 animate-fade-in border border-[#c8a25a]/60 bg-[#12151a]/94 px-4 py-2 text-xs font-medium text-[#edeae2]">
          {toastText}
        </div>
      )}

      {/* Bottom Area: Interaction prompt + optional subtitles + compact touch controls */}
      <div className="flex flex-col items-center gap-3">
        {nearbyInteractable && (
          <button
            onClick={onInteract}
            className="pointer-events-auto flex items-center gap-3 border border-[#c8a25a]/75 bg-[#0d0f12]/90 px-5 py-2.5 text-sm text-[#edeae2] transition-colors hover:bg-[#1a1f26]"
          >
            <span className="font-mono text-xs text-[#c8a25a]">E</span>
            <span className="font-medium">{nearbyInteractable.verb}</span>
            <span aria-hidden="true" className="text-[#69717c]">·</span>
            <span className="text-[#c7ccd2]">{nearbyInteractable.label}</span>
          </button>
        )}

        {settings.subtitlesEnabled && subtitle && (
          <div className="max-w-2xl border border-[#2a313b]/80 bg-[#0d0f12]/88 px-5 py-2.5 text-center">
            <span className="mr-2 font-medium text-[#c8a25a]">{subtitle.speaker}:</span>
            <span className={`${subSizeClass} text-[#edeae2]`}>{subtitle.text}</span>
          </div>
        )}

        {/* Mobile Touch Controls */}
        {settings.touchControlsEnabled && (
          <div
            className="pointer-events-none fixed inset-x-0 bottom-4 flex items-end justify-between px-5"
            style={{ opacity: settings.touchControlsOpacity }}
          >
            {/* Virtual Joystick */}
            <div
              ref={joyRef}
              onPointerDown={handleJoyStart}
              onPointerMove={handleJoyMove}
              onPointerUp={handleJoyEnd}
              onPointerCancel={handleJoyEnd}
              className="pointer-events-auto relative flex h-28 w-28 touch-none items-center justify-center rounded-full border border-[#c8a25a]/45 bg-[#0d0f12]/65"
              style={{ transform: `scale(${settings.touchControlsScale})` }}
            >
              <div className="h-10 w-10 rounded-full border border-[#c8a25a]/75 bg-[#c8a25a]/25" />
            </div>

            {/* Right camera drag strip + Action buttons */}
            <div
              className="pointer-events-auto flex items-end gap-3"
              style={{ transform: `scale(${settings.touchControlsScale})` }}
            >
              <div
                onPointerDown={(e) => {
                  camDragRef.current = { x: e.clientX, y: e.clientY };
                }}
                onPointerMove={(e) => {
                  if (!camDragRef.current) return;
                  onCameraDrag(e.clientX - camDragRef.current.x, e.clientY - camDragRef.current.y);
                  camDragRef.current = { x: e.clientX, y: e.clientY };
                }}
                onPointerUp={() => {
                  camDragRef.current = null;
                }}
                className="flex h-20 w-24 touch-none items-center justify-center border border-[#2f3742] bg-[#0d0f12]/48 text-[10px] tracking-wider text-[#9fa5ad]"
              >
                LOOK
              </div>
              <div className="flex flex-col gap-2">
                <button
                  onClick={onToggleCrouch}
                  className={`flex h-12 w-12 items-center justify-center border text-[11px] font-medium ${
                    isCrouching
                      ? 'border-[#c8a25a] bg-[#c8a25a]/25 text-[#edeae2]'
                      : 'border-[#2f3742] bg-[#0d0f12]/78 text-[#c7ccd2]'
                  }`}
                >
                  {isCrouching ? 'LOW' : 'CRCH'}
                </button>
                <button
                  onPointerDown={() => onTouchSprint(true)}
                  onPointerUp={() => onTouchSprint(false)}
                  onPointerCancel={() => onTouchSprint(false)}
                  className="flex h-12 w-12 items-center justify-center border border-[#2f3742] bg-[#0d0f12]/78 text-[#c7ccd2]"
                  aria-label="Sprint"
                >
                  <Footprints className="h-4 w-4" />
                </button>
              </div>
              {nearbyInteractable && (
                <button
                  onClick={onInteract}
                  className="flex h-16 w-16 items-center justify-center border border-[#c8a25a] bg-[#181d24]/92 text-xs font-medium text-[#edeae2]"
                >
                  {nearbyInteractable.verb}
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
