import { useEffect, useRef } from 'react';
import { TOTAL_LEVELS, formatTime, type HUDState } from '../game/constants';

interface GameHUDProps {
  hud: HUDState;
  muted: boolean;
  onPause: () => void;
  onExit: () => void;
  onToggleBrain: () => void;
  onToggleMute: () => void;
  onBindMinimap: (cv: HTMLCanvasElement | null) => void;
}

export function GameHUD({
  hud,
  muted,
  onPause,
  onExit,
  onToggleBrain,
  onToggleMute,
  onBindMinimap,
}: GameHUDProps) {
  const minimapRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    onBindMinimap(minimapRef.current);
    return () => onBindMinimap(null);
  }, [onBindMinimap]);

  const shiftLeft = Math.max(0, Math.ceil(hud.shiftTimer));
  const stamPct = Math.round((hud.stamina / hud.maxStamina) * 100);
  const batPct = Math.round(hud.battery);
  const noiseColor =
    hud.currentNoise > 0.7 ? '#ef4444' : hud.currentNoise > 0.2 ? '#f59e0b' : '#2ea87e';
  const noiseLabel = hud.hiding
    ? 'Silent'
    : hud.currentNoise > 0.7
      ? 'Loud'
      : hud.currentNoise > 0.16
        ? 'Soft'
        : 'Quiet';

  return (
    <div className="pointer-events-none fixed inset-0 z-15">
      <div className="absolute left-5 top-4 flex flex-col gap-1.5 font-mono tabular-nums">
        <div className="flex items-center gap-2.5 text-xs tracking-wide text-[#eceae4]">
          <span className="text-[15px] font-semibold">{formatTime(hud.elapsedSec)}</span>
          <span className="text-slate-200/30">·</span>
          <span>
            Level {hud.levelId}/{TOTAL_LEVELS}
          </span>
          <span className="text-slate-200/30">·</span>
          <span className="text-[#98a2ab]">
            {hud.rows}×{hud.cols}
          </span>
        </div>
        <div className="flex items-center gap-2.5 text-xs tracking-wide">
          <span className={hud.hasKey ? 'font-semibold text-[#e59a32]' : 'text-[#98a2ab]'}>
            {hud.hasKey ? 'Key: Acquired' : 'Key: Missing'}
          </span>
          <span className="text-slate-200/30">·</span>
          <span className="text-[#eceae4]">Maps: {hud.fragsCollected}/3</span>
          <span className="text-slate-200/30">·</span>
          <span className="text-[#eceae4]">Decoys: {hud.decoysLeft}</span>
        </div>
        <div
          className={`text-[11px] ${
            shiftLeft <= 5 ? 'font-semibold text-[#d9382e]' : 'text-[#98a2ab]'
          }`}
        >
          {shiftLeft <= 5 ? `Walls shifting in ${shiftLeft}s!` : `Shift in ${shiftLeft}s`}
        </div>
      </div>

      <div className="absolute right-5 top-4 flex flex-col items-end gap-2">
        <canvas
          ref={minimapRef}
          width={156}
          height={156}
          aria-label="Maze minimap"
          className="block h-[156px] w-[156px] border border-slate-200/15 bg-[#080a0e]/85"
        />
        <div className="pointer-events-auto flex flex-wrap justify-end gap-1.5">
          <button
            type="button"
            onClick={onPause}
            className="cursor-pointer whitespace-nowrap border border-slate-200/15 bg-[#10141a]/90 px-2.5 py-1.5 font-mono text-[11px] text-[#eceae4] transition-colors hover:border-slate-200/40"
          >
            Pause (P)
          </button>
          <button
            type="button"
            onClick={onToggleBrain}
            className="cursor-pointer whitespace-nowrap border border-slate-200/15 bg-[#10141a]/90 px-2.5 py-1.5 font-mono text-[11px] text-[#eceae4] transition-colors hover:border-slate-200/40"
          >
            AI Brain
          </button>
          <button
            type="button"
            onClick={onToggleMute}
            className="cursor-pointer whitespace-nowrap border border-slate-200/15 bg-[#10141a]/90 px-2.5 py-1.5 font-mono text-[11px] text-[#eceae4] transition-colors hover:border-slate-200/40"
          >
            {muted ? 'Muted' : 'Audio'}
          </button>
          <button
            type="button"
            onClick={onExit}
            className="cursor-pointer whitespace-nowrap border border-[#d9382e]/50 bg-[#241010]/90 px-2.5 py-1.5 font-mono text-[11px] text-[#f08b84] transition-colors hover:border-[#f05a50] hover:text-white"
          >
            Exit
          </button>
        </div>
      </div>

      {hud.toastText && (
        <div className="absolute left-1/2 top-5 -translate-x-1/2 whitespace-nowrap border border-[#e59a32]/35 bg-[#080a0e]/92 px-3.5 py-1.5 font-mono text-xs tracking-wide text-[#e59a32]">
          {hud.toastText}
        </div>
      )}

      {hud.promptText && (
        <div className="absolute bottom-12 left-1/2 -translate-x-1/2 whitespace-nowrap border border-slate-200/15 bg-[#080a0e]/90 px-4 py-2 font-mono text-[13px] tracking-wide text-[#eceae4]">
          {hud.promptText}
        </div>
      )}

      <div className="absolute bottom-5 left-5 flex w-[210px] flex-col gap-2.5 font-mono tabular-nums">
        <div className="flex flex-col gap-1">
          <div className="flex justify-between text-[11px] text-[#98a2ab]">
            <span>Stamina</span>
            <span>{stamPct}%</span>
          </div>
          <div className="h-[5px] w-full overflow-hidden border border-white/10 bg-white/10">
            <div
              className="h-full w-full origin-left bg-slate-300 transition-transform duration-75"
              style={{ transform: `scaleX(${stamPct / 100})` }}
            />
          </div>
        </div>

        <div className="flex flex-col gap-1">
          <div className="flex justify-between text-[11px] text-[#98a2ab]">
            <span>{hud.flashlightOn ? 'Flashlight (On)' : 'Flashlight (Off)'}</span>
            <span>{batPct}%</span>
          </div>
          <div className="h-[5px] w-full overflow-hidden border border-white/10 bg-white/10">
            <div
              className="h-full w-full origin-left bg-[#e59a32] transition-transform duration-75"
              style={{ transform: `scaleX(${batPct / 100})` }}
            />
          </div>
        </div>

        <div className="flex flex-col gap-1">
          <div className="flex justify-between text-[11px] text-[#98a2ab]">
            <span>Noise</span>
            <span>{noiseLabel}</span>
          </div>
          <div className="h-[5px] w-full overflow-hidden border border-white/10 bg-white/10">
            <div
              className="h-full w-full origin-left transition-transform duration-75"
              style={{
                transform: `scaleX(${Math.min(1, hud.currentNoise)})`,
                backgroundColor: noiseColor,
              }}
            />
          </div>
        </div>
      </div>

      <div className="absolute bottom-5 right-5 text-right font-mono text-[11px] leading-relaxed text-[#98a2ab]">
        <div>WASD Move · Shift Sprint · Mouse Look</div>
        <div>F Light · E Decoy · Space Hide · P/Esc Pause</div>
      </div>
    </div>
  );
}
