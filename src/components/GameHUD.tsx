import React, { useRef, useState } from 'react';
import { Briefcase, Check, Eye, EyeOff, Footprints, Pause, ShieldAlert } from 'lucide-react';
import { GuardAlertState } from '../game/sceneTypes';
import { GameSettings, InteractableMeta, MissionStep, SubtitleState } from '../types/game';

interface GameHUDProps {
  chapterTitle: string;
  locationLabel: string;
  objectiveText: string;
  missionSteps: MissionStep[];
  flags: Record<string, boolean>;
  nearbyInteractable: InteractableMeta | null;
  suspicion: number;
  alertState: GuardAlertState;
  isHidden: boolean;
  showStealthStatus: boolean;
  isCrouching: boolean;
  evidenceCount: number;
  settings: GameSettings;
  subtitle: SubtitleState | null;
  toastText: string | null;
  onInteract: () => void;
  onJump: () => void;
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
  missionSteps,
  flags,
  nearbyInteractable,
  suspicion,
  alertState,
  isHidden,
  showStealthStatus,
  isCrouching,
  evidenceCount,
  settings,
  subtitle,
  toastText,
  onInteract,
  onJump,
  onOpenInvestigation,
  onPause,
  onTouchMove,
  onTouchSprint,
  onToggleCrouch,
  onCameraDrag,
}) => {
  const joyRef = useRef<HTMLDivElement | null>(null);
  const joyOrigin = useRef<{ x: number; y: number } | null>(null);
  const joyPointerIdRef = useRef<number | null>(null);
  const camPointerIdRef = useRef<number | null>(null);
  const camDragRef = useRef<{ x: number; y: number } | null>(null);
  const [joyThumb, setJoyThumb] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  const handleJoyStart = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (joyPointerIdRef.current !== null) return;
    joyPointerIdRef.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    const rect = joyRef.current?.getBoundingClientRect();
    if (!rect) return;
    joyOrigin.current = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    updateJoyFromPoint(e.clientX, e.clientY);
  };

  const updateJoyFromPoint = (clientX: number, clientY: number) => {
    if (!joyOrigin.current) return;
    const dx = clientX - joyOrigin.current.x;
    const dy = clientY - joyOrigin.current.y;
    const maxR = 40;
    const dist = Math.hypot(dx, dy);
    const clampedDist = Math.min(dist, maxR);
    const angle = Math.atan2(dy, dx);
    const tx = dist > 0 ? Math.cos(angle) * clampedDist : 0;
    const ty = dist > 0 ? Math.sin(angle) * clampedDist : 0;
    setJoyThumb({ x: tx, y: ty });
    onTouchMove(tx / maxR, ty / maxR);
  };

  const handleJoyMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== joyPointerIdRef.current || !joyOrigin.current) return;
    updateJoyFromPoint(e.clientX, e.clientY);
  };

  const handleJoyEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== joyPointerIdRef.current) return;
    joyPointerIdRef.current = null;
    joyOrigin.current = null;
    setJoyThumb({ x: 0, y: 0 });
    onTouchMove(0, 0);
  };

  const handleCamStart = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (camPointerIdRef.current !== null) return;
    camPointerIdRef.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    camDragRef.current = { x: e.clientX, y: e.clientY };
  };

  const handleCamMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== camPointerIdRef.current || !camDragRef.current) return;
    onCameraDrag(e.clientX - camDragRef.current.x, e.clientY - camDragRef.current.y);
    camDragRef.current = { x: e.clientX, y: e.clientY };
  };

  const handleCamEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== camPointerIdRef.current) return;
    camPointerIdRef.current = null;
    camDragRef.current = null;
  };

  const subSizeClass =
    settings.subtitleSize === 'small'
      ? 'text-xs'
      : settings.subtitleSize === 'large'
        ? 'text-base sm:text-lg'
        : 'text-sm sm:text-base';

  const alertColor =
    alertState === 'alert'
      ? '#d9483b'
      : alertState === 'investigate'
        ? '#de7c3b'
        : '#e3a041';

  const alertLabel =
    alertState === 'alert'
      ? 'Detected'
      : alertState === 'investigate'
        ? 'Investigating'
        : 'Suspicious';

  return (
    <div
      className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-4 sm:p-6"
      style={{
        paddingTop: 'max(1rem, env(safe-area-inset-top))',
        paddingBottom: 'max(1rem, env(safe-area-inset-bottom))',
        paddingLeft: 'max(1rem, env(safe-area-inset-left))',
        paddingRight: 'max(1rem, env(safe-area-inset-right))',
      }}
    >
      {/* Top Bar — minimal unobtrusive info */}
      <div className="flex items-start justify-between gap-4">
        <div className="max-w-xs sm:max-w-sm border border-[#2a313b]/80 bg-[#0d0f12]/84 px-3.5 py-2.5 sm:px-4">
          <div className="flex items-center gap-2 text-[11px] text-[#9fa5ad]">
            <span className="text-[#c8a25a]">{chapterTitle}</span>
            <span aria-hidden="true">·</span>
            <span className="truncate">{locationLabel}</span>
          </div>
          <p className="mt-1 text-xs leading-snug text-[#edeae2] sm:text-sm">{objectiveText}</p>
          {missionSteps.length > 0 && (
            <ul className="mt-2 hidden space-y-1 border-t border-[#222831]/80 pt-2 sm:block">
              {missionSteps.map((step) => {
                const done = Boolean(flags[step.requiredFlag]);
                return (
                  <li
                    key={step.id}
                    className={`flex items-center gap-1.5 text-[11px] leading-tight ${
                      done ? 'text-[#7f8791] line-through' : 'text-[#c2c7ce]'
                    }`}
                  >
                    <span
                      className={`flex h-3 w-3 shrink-0 items-center justify-center border ${
                        done ? 'border-[#c8a25a]/70 text-[#c8a25a]' : 'border-[#3a424e]'
                      }`}
                    >
                      {done && <Check className="h-2 w-2" strokeWidth={2.5} />}
                    </span>
                    <span className="truncate">{step.label}</span>
                    {step.optional && !done && (
                      <span className="text-[10px] text-[#7c848f]">(opt)</span>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="pointer-events-auto flex items-center gap-2">
          {showStealthStatus && isHidden && suspicion <= 0.05 && (
            <div className="pointer-events-none flex items-center gap-1.5 border border-[#3a4a3f] bg-[#0d120f]/86 px-2.5 py-2 text-[11px] text-[#a6bea9]">
              <EyeOff className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Hidden</span>
            </div>
          )}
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

      {/* Stealth Suspicion Indicator (only appears when guard/camera notices Daniel) */}
      {suspicion > 0.05 && (
        <div className="pointer-events-none mx-auto -mt-auto mb-auto pt-4">
          <div className="flex items-center gap-3 border border-[#c8a25a]/50 bg-[#0d0f12]/88 px-4 py-2">
            {alertState === 'alert' ? (
              <ShieldAlert className="h-4 w-4" style={{ color: alertColor }} />
            ) : (
              <Eye className="h-4 w-4" style={{ color: alertColor }} />
            )}
            <div className="w-36">
              <div className="mb-1 flex justify-between text-[11px]">
                <span style={{ color: alertColor }}>{alertLabel}</span>
                <span className="font-mono text-[#9fa5ad] tabular-nums">
                  {Math.round(suspicion * 100)}%
                </span>
              </div>
              <div className="h-1.5 w-full bg-[#222831]">
                <div
                  className="h-full transition-all duration-100"
                  style={{
                    width: `${Math.round(suspicion * 100)}%`,
                    backgroundColor: alertColor,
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
      <div
        className={`flex flex-col items-center gap-2.5 ${
          settings.touchControlsEnabled ? 'pb-28 sm:pb-0' : ''
        }`}
      >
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
      </div>

      {/* Mobile Touch Controls — isolated multi-touch pointer IDs & safe-area insets */}
      {settings.touchControlsEnabled && (
        <div
          className="pointer-events-none fixed inset-x-0 flex items-end justify-between"
          style={{
            opacity: settings.touchControlsOpacity,
            bottom: 'max(1rem, env(safe-area-inset-bottom))',
            paddingLeft: 'max(1.25rem, env(safe-area-inset-left))',
            paddingRight: 'max(1.25rem, env(safe-area-inset-right))',
          }}
        >
          {/* Virtual Joystick with tracking thumb nub */}
          <div
            ref={joyRef}
            onPointerDown={handleJoyStart}
            onPointerMove={handleJoyMove}
            onPointerUp={handleJoyEnd}
            onPointerCancel={handleJoyEnd}
            className="pointer-events-auto relative flex h-28 w-28 touch-none items-center justify-center rounded-full border border-[#c8a25a]/45 bg-[#0d0f12]/65"
            style={{
              transform: `scale(${settings.touchControlsScale})`,
              transformOrigin: 'bottom left',
            }}
          >
            <div
              className="h-10 w-10 rounded-full border border-[#c8a25a]/85 bg-[#c8a25a]/30 will-change-transform"
              style={{ transform: `translate3d(${joyThumb.x}px, ${joyThumb.y}px, 0)` }}
            />
          </div>

          {/* Right camera drag strip + Action buttons */}
          <div
            className="pointer-events-auto flex items-end gap-2.5"
            style={{
              transform: `scale(${settings.touchControlsScale})`,
              transformOrigin: 'bottom right',
            }}
          >
            <div
              onPointerDown={handleCamStart}
              onPointerMove={handleCamMove}
              onPointerUp={handleCamEnd}
              onPointerCancel={handleCamEnd}
              className="flex h-20 w-20 touch-none items-center justify-center border border-[#2f3742] bg-[#0d0f12]/48 text-[10px] tracking-wider text-[#9fa5ad] sm:w-24"
            >
              LOOK
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={onJump}
                className="flex h-11 w-11 items-center justify-center border border-[#2f3742] bg-[#0d0f12]/78 text-[10px] font-medium text-[#c7ccd2] active:border-[#c8a25a]"
                aria-label="Jump"
              >
                JMP
              </button>
              <button
                onClick={onToggleCrouch}
                className={`flex h-11 w-11 items-center justify-center border text-[10px] font-medium ${
                  isCrouching
                    ? 'border-[#c8a25a] bg-[#c8a25a]/25 text-[#edeae2]'
                    : 'border-[#2f3742] bg-[#0d0f12]/78 text-[#c7ccd2]'
                }`}
                aria-label="Toggle Crouch"
              >
                {isCrouching ? 'LOW' : 'CRCH'}
              </button>
              <button
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onTouchSprint(true);
                }}
                onPointerUp={(e) => {
                  e.stopPropagation();
                  onTouchSprint(false);
                }}
                onPointerCancel={() => onTouchSprint(false)}
                className="col-span-2 flex h-11 items-center justify-center gap-1.5 border border-[#2f3742] bg-[#0d0f12]/78 text-[10px] font-medium text-[#c7ccd2] active:border-[#c8a25a]"
                aria-label="Sprint"
              >
                <Footprints className="h-3.5 w-3.5" />
                <span>RUN</span>
              </button>
            </div>
            {nearbyInteractable && (
              <button
                onClick={onInteract}
                className="flex h-16 w-16 items-center justify-center border border-[#c8a25a] bg-[#181d24]/92 text-[11px] font-medium text-[#edeae2] active:bg-[#232a34]"
              >
                {nearbyInteractable.verb}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
