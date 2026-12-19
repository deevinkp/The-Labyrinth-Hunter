import { formatTime, type EndStats } from '../game/constants';

export function JumpScareOverlay() {
  return (
    <div
      className="pointer-events-none fixed inset-0 z-45 flex items-center justify-center"
      style={{ background: 'radial-gradient(circle at 50% 48%, #2a0404 0%, #050202 80%)' }}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 400 400"
        className="h-auto w-[min(72vw,620px)]"
        style={{ filter: 'drop-shadow(0 0 28px rgba(255, 30, 20, 0.85))' }}
      >
        <defs>
          <radialGradient id="eyeGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#fff5d6" />
            <stop offset="40%" stopColor="#ff2e1a" />
            <stop offset="100%" stopColor="#ff0000" stopOpacity="0" />
          </radialGradient>
        </defs>
        <path
          d="M135 120 L95 48 L112 40 L128 74 L145 34 L160 40 L152 108 Z"
          fill="#1b1414"
          stroke="#522"
          strokeWidth="2"
        />
        <path
          d="M265 120 L305 48 L288 40 L272 74 L255 34 L240 40 L248 108 Z"
          fill="#1b1414"
          stroke="#522"
          strokeWidth="2"
        />
        <path
          d="M125 140 Q200 68 275 140 L264 255 Q232 340 200 356 Q168 340 136 255 Z"
          fill="#161111"
          stroke="#3c1b1b"
          strokeWidth="3"
        />
        <ellipse cx="158" cy="176" rx="28" ry="22" fill="#040101" />
        <ellipse cx="242" cy="176" rx="28" ry="22" fill="#040101" />
        <circle cx="158" cy="176" r="26" fill="url(#eyeGlow)" />
        <circle cx="242" cy="176" r="26" fill="url(#eyeGlow)" />
        <circle cx="158" cy="176" r="6" fill="#fff" />
        <circle cx="242" cy="176" r="6" fill="#fff" />
        <path d="M148 242 Q200 226 252 242 L236 322 Q200 342 164 322 Z" fill="#050101" />
        <path
          d="M158 240 L166 272 L176 238 L186 276 L198 236 L210 276 L222 238 L232 272 L242 240"
          stroke="#d8cfc6"
          strokeWidth="4"
          fill="none"
          strokeLinejoin="round"
        />
        <path
          d="M168 318 L178 292 L188 324 L200 290 L212 324 L222 292 L232 318"
          stroke="#c4b5a7"
          strokeWidth="3.5"
          fill="none"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
}

interface PauseModalProps {
  levelId: number;
  levelTier: string;
  elapsedSec: number;
  muted: boolean;
  volume: number;
  confirmingExit?: boolean;
  onToggleMute: () => void;
  onVolumeChange: (v: number) => void;
  onResume: () => void;
  onRestart: () => void;
  onInspectBrain: () => void;
  onMenu: () => void;
}

export function PauseModal({
  levelId,
  levelTier,
  elapsedSec,
  muted,
  volume,
  confirmingExit = false,
  onToggleMute,
  onVolumeChange,
  onResume,
  onRestart,
  onInspectBrain,
  onMenu,
}: PauseModalProps) {
  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-6"
      style={{
        background:
          'radial-gradient(circle at 50% 45%, rgba(10, 12, 16, 0.58) 0%, rgba(5, 6, 9, 0.92) 78%)',
      }}
    >
      <div className="flex w-[min(520px,94vw)] flex-col gap-5 border border-slate-200/15 bg-[#0a0d11]/94 px-10 py-9">
        <div>
          <h2 className="font-display text-3xl font-bold tracking-wide text-[#eceae4]">
            {confirmingExit ? 'Exit Run?' : 'Paused'}
          </h2>
          <p className="mt-1 font-mono text-xs text-[#98a2ab] tabular-nums">
            Level {levelId} / 100 · {levelTier} · {formatTime(elapsedSec)}
          </p>
        </div>

        {confirmingExit ? (
          <>
            <p className="text-sm leading-relaxed text-[#98a2ab]">
              Return to the main menu? Your current maze progress on Level {levelId} will be lost,
              while your unlocked record and adaptive AI settings stay saved.
            </p>
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={onMenu}
                className="cursor-pointer whitespace-nowrap border border-[#f05a50] bg-[#d9382e] px-5 py-2.5 font-mono text-xs font-semibold tracking-wider text-white hover:bg-[#b92d24]"
              >
                Confirm Exit
              </button>
              <button
                type="button"
                onClick={onResume}
                className="cursor-pointer whitespace-nowrap border border-slate-200/15 bg-[#10141a] px-5 py-2.5 font-mono text-xs tracking-wider text-[#eceae4] hover:border-slate-200/40"
              >
                Keep Playing
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="flex items-center gap-3 font-mono text-[11px] text-[#98a2ab]">
              <button
                type="button"
                onClick={onToggleMute}
                className="cursor-pointer whitespace-nowrap border border-slate-200/15 bg-[#10141a] px-3 py-1.5 text-[#eceae4] hover:border-slate-200/40"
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

            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={onResume}
                className="cursor-pointer whitespace-nowrap border border-[#f05a50] bg-[#d9382e] px-5 py-2.5 font-mono text-xs font-semibold tracking-wider text-white hover:bg-[#b92d24]"
              >
                Resume
              </button>
              <button
                type="button"
                onClick={onRestart}
                className="cursor-pointer whitespace-nowrap border border-slate-200/15 bg-[#10141a] px-5 py-2.5 font-mono text-xs tracking-wider text-[#eceae4] hover:border-slate-200/40"
              >
                Restart Level
              </button>
              <button
                type="button"
                onClick={onInspectBrain}
                className="cursor-pointer whitespace-nowrap border border-slate-200/15 bg-[#10141a] px-5 py-2.5 font-mono text-xs tracking-wider text-[#eceae4] hover:border-slate-200/40"
              >
                AI Brain
              </button>
              <button
                type="button"
                onClick={onMenu}
                className="cursor-pointer whitespace-nowrap border border-[#d9382e]/50 bg-[#241010] px-5 py-2.5 font-mono text-xs tracking-wider text-[#f08b84] hover:border-[#f05a50] hover:text-white"
              >
                Exit to Menu
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

interface DeathModalProps {
  stats: EndStats;
  onRetry: () => void;
  onInspectBrain: () => void;
  onMenu: () => void;
}

export function DeathModal({ stats, onRetry, onInspectBrain, onMenu }: DeathModalProps) {
  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-6"
      style={{
        background:
          'radial-gradient(circle at 50% 45%, rgba(10, 12, 16, 0.58) 0%, rgba(5, 6, 9, 0.92) 78%)',
      }}
    >
      <div className="flex w-[min(560px,94vw)] flex-col gap-5 border border-slate-200/15 bg-[#0a0d11]/94 px-10 py-9">
        <h2 className="font-display text-3xl font-bold tracking-wide text-[#f05a50]">Caught!</h2>
        <div className="border border-[#d9382e]/35 bg-[#d9382e]/12 px-3.5 py-3 text-sm leading-relaxed text-[#eceae4]">
          {stats.detectionReason}
        </div>
        <div className="grid grid-cols-[1fr_auto] gap-x-6 gap-y-2.5 border-y border-slate-200/15 py-4 font-mono text-[13px] tabular-nums">
          <span className="text-[#98a2ab]">Survived</span>
          <span className="font-semibold text-[#eceae4]">{formatTime(stats.elapsedSec)}</span>
          <span className="text-[#98a2ab]">Level</span>
          <span className="font-semibold text-[#eceae4]">{stats.levelId}</span>
          <span className="text-[#98a2ab]">Times Spotted</span>
          <span className="font-semibold text-[#eceae4]">{stats.timesSpotted}</span>
          <span className="text-[#98a2ab]">Adaptive AI Adjustment</span>
          <span className="font-semibold text-[#eceae4]">
            Speed {stats.prevSpeedMult.toFixed(2)}× → {stats.speedMult.toFixed(2)}×
          </span>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={onRetry}
            className="cursor-pointer whitespace-nowrap border border-[#f05a50] bg-[#d9382e] px-5 py-2.5 font-mono text-xs font-semibold tracking-wider text-white hover:bg-[#b92d24]"
          >
            Retry Level
          </button>
          <button
            type="button"
            onClick={onInspectBrain}
            className="cursor-pointer whitespace-nowrap border border-slate-200/15 bg-[#10141a] px-5 py-2.5 font-mono text-xs tracking-wider text-[#eceae4] hover:border-slate-200/40"
          >
            Inspect AI Brain
          </button>
          <button
            type="button"
            onClick={onMenu}
            className="cursor-pointer whitespace-nowrap border border-slate-200/15 bg-[#10141a] px-5 py-2.5 font-mono text-xs tracking-wider text-[#eceae4] hover:border-slate-200/40"
          >
            Main Menu
          </button>
        </div>
      </div>
    </div>
  );
}

interface WinModalProps {
  stats: EndStats;
  onNext: () => void;
  onMenu: () => void;
}

export function WinModal({ stats, onNext, onMenu }: WinModalProps) {
  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-6"
      style={{
        background:
          'radial-gradient(circle at 50% 45%, rgba(10, 12, 16, 0.58) 0%, rgba(5, 6, 9, 0.92) 78%)',
      }}
    >
      <div className="flex w-[min(560px,94vw)] flex-col gap-5 border border-slate-200/15 bg-[#0a0d11]/94 px-10 py-9">
        <h2 className="font-display text-3xl font-bold tracking-wide text-[#2ea87e]">
          {stats.isFinalLevel ? 'You Conquered the Labyrinth!' : `${stats.levelName} Cleared`}
        </h2>
        <p className="text-sm leading-relaxed text-[#98a2ab]">
          {stats.isFinalLevel
            ? 'You outsmarted the hunter through every shifting wing.'
            : 'The hunter grows sharper as you descend deeper.'}
        </p>
        <div className="grid grid-cols-[1fr_auto] gap-x-6 gap-y-2.5 border-y border-slate-200/15 py-4 font-mono text-[13px] tabular-nums">
          <span className="text-[#98a2ab]">Clear Time</span>
          <span className="font-semibold text-[#eceae4]">{formatTime(stats.elapsedSec)}</span>
          <span className="text-[#98a2ab]">Times Spotted</span>
          <span className="font-semibold text-[#eceae4]">{stats.timesSpotted}</span>
          <span className="text-[#98a2ab]">Noise Made</span>
          <span className="font-semibold text-[#eceae4]">{stats.noiseScore}</span>
          <span className="text-[#98a2ab]">Map Fragments</span>
          <span className="font-semibold text-[#eceae4]">{stats.fragsCollected}/3</span>
          <span className="text-[#98a2ab]">Adaptive AI Speed</span>
          <span className="font-semibold text-[#eceae4]">{stats.speedMult.toFixed(2)}×</span>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={onNext}
            className="cursor-pointer whitespace-nowrap border border-[#f05a50] bg-[#d9382e] px-5 py-2.5 font-mono text-xs font-semibold tracking-wider text-white hover:bg-[#b92d24]"
          >
            {stats.isFinalLevel ? 'Play Again' : 'Next Level'}
          </button>
          <button
            type="button"
            onClick={onMenu}
            className="cursor-pointer whitespace-nowrap border border-slate-200/15 bg-[#10141a] px-5 py-2.5 font-mono text-xs tracking-wider text-[#eceae4] hover:border-slate-200/40"
          >
            Main Menu
          </button>
        </div>
      </div>
    </div>
  );
}
