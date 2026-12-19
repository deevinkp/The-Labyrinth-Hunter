import { LEVELS } from '../game/constants';

interface TitleScreenProps {
  selectedLevelIdx: number;
  muted: boolean;
  volume: number;
  onSelectLevel: (idx: number) => void;
  onPlay: () => void;
  onToggleMute: () => void;
  onVolumeChange: (v: number) => void;
}

export function TitleScreen({
  selectedLevelIdx,
  muted,
  volume,
  onSelectLevel,
  onPlay,
  onToggleMute,
  onVolumeChange,
}: TitleScreenProps) {
  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-6"
      style={{
        background:
          'radial-gradient(circle at 50% 45%, rgba(10, 12, 16, 0.58) 0%, rgba(5, 6, 9, 0.92) 78%)',
      }}
    >
      <div className="flex w-full max-w-[680px] flex-col items-center gap-5 border border-slate-200/15 bg-[#07090c]/78 px-10 py-11 text-center">
        <h1
          className="font-display title-flicker text-[clamp(2.1rem,5vw,3.5rem)] font-bold leading-[1.08] tracking-[0.08em] text-[#eceae4]"
          style={{ textWrap: 'balance' }}
        >
          The Labyrinth Hunter
        </h1>
        <p className="max-w-[48ch] text-sm leading-relaxed text-[#98a2ab]">
          Find the key, unlock the exit, and outsmart a hunting AI that learns your routes, listens
          to your footsteps, and hunts through a shifting maze.
        </p>

        <div className="flex flex-wrap justify-center gap-2" role="group" aria-label="Select level">
          {LEVELS.map((lvl, idx) => (
            <button
              key={lvl.id}
              type="button"
              onClick={() => onSelectLevel(idx)}
              className={`cursor-pointer whitespace-nowrap border px-3.5 py-2 font-mono text-xs tracking-wider transition-colors ${
                selectedLevelIdx === idx
                  ? 'border-[#e59a32] bg-[#e59a32]/20 text-[#e59a32]'
                  : 'border-slate-200/15 bg-[#10141a]/90 text-[#eceae4] hover:border-slate-200/40'
              }`}
            >
              {lvl.name} · {lvl.rows}×{lvl.cols}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={onPlay}
          className="cursor-pointer whitespace-nowrap border border-[#f05a50] bg-[#d9382e] px-7 py-2.5 font-mono text-xs font-semibold tracking-wider text-white transition-colors hover:bg-[#b92d24] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e59a32]"
        >
          Click to Play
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
            <strong className="mr-1.5 font-semibold text-[#eceae4]">P</strong> Pause menu
          </span>
        </div>
      </div>
    </div>
  );
}
