import { LEVELS, TOTAL_LEVELS } from '../game/constants';

interface TitleScreenProps {
  selectedLevelIdx: number;
  highestCleared: number;
  muted: boolean;
  volume: number;
  onSelectLevel: (idx: number) => void;
  onPlay: () => void;
  onToggleMute: () => void;
  onVolumeChange: (v: number) => void;
}

const MILESTONES = [1, 10, 25, 50, 75, 100];

export function TitleScreen({
  selectedLevelIdx,
  highestCleared,
  muted,
  volume,
  onSelectLevel,
  onPlay,
  onToggleMute,
  onVolumeChange,
}: TitleScreenProps) {
  const cfg = LEVELS[selectedLevelIdx];
  const clampIdx = (lvlNum: number) => Math.max(0, Math.min(TOTAL_LEVELS - 1, lvlNum - 1));

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-6"
      style={{
        background:
          'radial-gradient(circle at 50% 45%, rgba(10, 12, 16, 0.58) 0%, rgba(5, 6, 9, 0.92) 78%)',
      }}
    >
      <div className="flex w-full max-w-[680px] flex-col items-center gap-5 border border-slate-200/15 bg-[#07090c]/78 px-10 py-10 text-center">
        <h1
          className="font-display title-flicker text-[clamp(2.1rem,5vw,3.5rem)] font-bold leading-[1.08] tracking-[0.08em] text-[#eceae4]"
          style={{ textWrap: 'balance' }}
        >
          The Labyrinth Hunter
        </h1>
        <p className="max-w-[48ch] text-sm leading-relaxed text-[#98a2ab]">
          Survive 100 escalating mazes. Find the key, unlock the exit, and outsmart a hunting AI
          that learns your routes, listens to your footsteps, and adapts as you climb.
        </p>

        {/* 1-100 Level Picker */}
        <div className="flex w-full max-w-[460px] flex-col items-center gap-2.5 border-y border-slate-200/12 py-4">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onSelectLevel(Math.max(0, selectedLevelIdx - 1))}
              disabled={selectedLevelIdx === 0}
              aria-label="Previous level"
              className="cursor-pointer border border-slate-200/15 bg-[#10141a]/90 px-3 py-1.5 font-mono text-xs text-[#eceae4] transition-colors hover:border-slate-200/40 disabled:cursor-not-allowed disabled:opacity-40"
            >
              −
            </button>
            <label className="flex items-center gap-2 font-mono text-xs text-[#98a2ab]">
              <span>Level</span>
              <input
                type="number"
                min={1}
                max={TOTAL_LEVELS}
                value={cfg.id}
                onChange={(e) => {
                  const val = parseInt(e.target.value, 10);
                  if (!Number.isNaN(val)) onSelectLevel(clampIdx(val));
                }}
                aria-label="Level number"
                className="w-16 border border-slate-200/20 bg-[#0d1117] px-2 py-1.5 text-center font-mono text-sm font-semibold text-[#eceae4] tabular-nums focus:border-[#e59a32] focus:outline-none"
              />
              <span>/ {TOTAL_LEVELS}</span>
            </label>
            <button
              type="button"
              onClick={() => onSelectLevel(Math.min(TOTAL_LEVELS - 1, selectedLevelIdx + 1))}
              disabled={selectedLevelIdx === TOTAL_LEVELS - 1}
              aria-label="Next level"
              className="cursor-pointer border border-slate-200/15 bg-[#10141a]/90 px-3 py-1.5 font-mono text-xs text-[#eceae4] transition-colors hover:border-slate-200/40 disabled:cursor-not-allowed disabled:opacity-40"
            >
              +
            </button>
          </div>

          <div className="font-mono text-[11px] text-[#98a2ab] tabular-nums">
            {cfg.tier} · {cfg.rows}×{cfg.cols} · Shift {cfg.shiftInterval}s
            {highestCleared > 0 ? ` · Cleared ${highestCleared}/${TOTAL_LEVELS}` : ''}
          </div>

          <div className="flex flex-wrap justify-center gap-1.5" role="group" aria-label="Jump to milestone level">
            {MILESTONES.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => onSelectLevel(m - 1)}
                className={`cursor-pointer whitespace-nowrap border px-2.5 py-1 font-mono text-[11px] tabular-nums transition-colors ${
                  cfg.id === m
                    ? 'border-[#e59a32] bg-[#e59a32]/20 text-[#e59a32]'
                    : 'border-slate-200/15 bg-[#10141a]/90 text-[#98a2ab] hover:border-slate-200/40 hover:text-[#eceae4]'
                }`}
              >
                {m}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={onPlay}
          className="cursor-pointer whitespace-nowrap border border-[#f05a50] bg-[#d9382e] px-7 py-2.5 font-mono text-xs font-semibold tracking-wider text-white transition-colors hover:bg-[#b92d24] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e59a32]"
        >
          Play Level {cfg.id}
        </button>

        <div className="flex w-[260px] items-center gap-3 font-mono text-[11px] text-[#98a2ab]">
          <button
            type="button"
            onClick={onToggleMute}
            className="cursor-pointer whitespace-nowrap border border-slate-200/15 bg-[#10141a]/90 px-3 py-1.5 text-[#eceae4] transition-colors hover:border-slate-200/40"
          >
            {muted ? 'Audio: Off' : 'Audio: On'}
          </button>
          <input
            type="range"
            min={0}
            max={1}
            step={0.02}
            value={volume}
            onChange={(e) => onVolumeChange(Number(e.target.value))}
            aria-label="Master volume"
            className="flex-1 cursor-pointer accent-[#e59a32]"
          />
        </div>

        <div className="grid w-full grid-cols-2 gap-x-5 gap-y-2 border-t border-slate-200/15 pt-4 text-left font-mono text-[11px] text-[#98a2ab]">
          <span>
            <strong className="mr-1.5 font-semibold text-[#eceae4]">WASD</strong> Move
          </span>
          <span>
            <strong className="mr-1.5 font-semibold text-[#eceae4]">Shift</strong> Sprint (makes
            noise)
          </span>
          <span>
            <strong className="mr-1.5 font-semibold text-[#eceae4]">Mouse</strong> Look (drag if
            unlocked)
          </span>
          <span>
            <strong className="mr-1.5 font-semibold text-[#eceae4]">F</strong> Toggle flashlight
          </span>
          <span>
            <strong className="mr-1.5 font-semibold text-[#eceae4]">E</strong> Throw noise decoy
          </span>
          <span>
            <strong className="mr-1.5 font-semibold text-[#eceae4]">Space</strong> Hide in locker
          </span>
          <span>
            <strong className="mr-1.5 font-semibold text-[#eceae4]">Tab</strong> AI Brain debug view
          </span>
          <span>
            <strong className="mr-1.5 font-semibold text-[#eceae4]">P / Esc</strong> Pause & exit menu
          </span>
        </div>
      </div>
    </div>
  );
}
