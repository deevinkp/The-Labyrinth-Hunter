/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BALANCE,
  LEVELS,
  type BrainTelemetry,
  type EndStats,
  type GameMode,
  type HUDState,
} from './game/constants';
import { LabyrinthEngine } from './game/engine';
import { TitleScreen } from './components/TitleScreen';
import { GameHUD } from './components/GameHUD';
import { AIBrainOverlay } from './components/AIBrainOverlay';
import { DeathModal, JumpScareOverlay, PauseModal, WinModal } from './components/Modals';

function loadHighestCleared(): number {
  try {
    const raw = localStorage.getItem(BALANCE.PROGRESS_STORAGE_KEY);
    return raw ? Math.max(0, Math.min(LEVELS.length, parseInt(raw, 10) || 0)) : 0;
  } catch {
    return 0;
  }
}

function saveHighestCleared(lvl: number): void {
  try {
    localStorage.setItem(BALANCE.PROGRESS_STORAGE_KEY, String(lvl));
  } catch {
    // ignore storage errors
  }
}

const INITIAL_HUD: HUDState = {
  elapsedSec: 0,
  levelId: LEVELS[0].id,
  levelName: LEVELS[0].name,
  tier: LEVELS[0].tier,
  rows: LEVELS[0].rows,
  cols: LEVELS[0].cols,
  hasKey: false,
  fragsCollected: 0,
  decoysLeft: LEVELS[0].decoys,
  shiftTimer: LEVELS[0].shiftInterval,
  stamina: BALANCE.PLAYER_MAX_STAMINA,
  maxStamina: BALANCE.PLAYER_MAX_STAMINA,
  battery: BALANCE.FLASHLIGHT_BATTERY_MAX,
  flashlightOn: true,
  currentNoise: 0,
  hiding: false,
  promptText: '',
  toastText: '',
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<LabyrinthEngine | null>(null);
  const heartbeatRef = useRef<HTMLDivElement | null>(null);
  const chromaticRef = useRef<HTMLDivElement | null>(null);

  const [mode, setMode] = useState<GameMode>('TITLE');
  const [selectedLevelIdx, setSelectedLevelIdx] = useState(0);
  const [highestCleared, setHighestCleared] = useState<number>(() => loadHighestCleared());
  const [confirmingExit, setConfirmingExit] = useState(false);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(0.7);
  const [hud, setHud] = useState<HUDState>(INITIAL_HUD);
  const [telemetry, setTelemetry] = useState<BrainTelemetry | null>(null);
  const [endStats, setEndStats] = useState<EndStats | null>(null);
  const [jumpScare, setJumpScare] = useState(false);
  const [lockerActive, setLockerActive] = useState(false);
  const [webglError, setWebglError] = useState(false);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const engine = new LabyrinthEngine(container, {
      onModeChange: (next) => {
        setMode(next);
        if (next !== 'PAUSED') setConfirmingExit(false);
      },
      onHUDUpdate: setHud,
      onBrainUpdate: setTelemetry,
      onDeath: setEndStats,
      onWin: (stats) => {
        setEndStats(stats);
        setHighestCleared((prev) => {
          const updated = Math.max(prev, stats.levelId);
          saveHighestCleared(updated);
          return updated;
        });
      },
      onJumpScare: setJumpScare,
      onLockerOverlay: setLockerActive,
      onEffects: (hb, ca) => {
        if (heartbeatRef.current) heartbeatRef.current.style.opacity = String(hb);
        if (chromaticRef.current) chromaticRef.current.style.opacity = String(ca);
      },
      onWebGLError: () => setWebglError(true),
    });
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleSelectLevel = useCallback((idx: number) => {
    setSelectedLevelIdx(idx);
    engineRef.current?.setSelectedLevel(idx);
  }, []);

  const handlePlay = useCallback(() => {
    setConfirmingExit(false);
    engineRef.current?.startLevel(selectedLevelIdx);
  }, [selectedLevelIdx]);

  const handleOpenExitConfirm = useCallback(() => {
    setConfirmingExit(true);
    engineRef.current?.setMode('PAUSED');
  }, []);

  const handleToggleMute = useCallback(() => {
    if (!engineRef.current) return;
    setMuted(engineRef.current.toggleMute());
  }, []);

  const handleVolumeChange = useCallback((v: number) => {
    setVolume(v);
    engineRef.current?.setVolume(v);
  }, []);

  const handleBindMinimap = useCallback((cv: HTMLCanvasElement | null) => {
    engineRef.current?.setMinimapCanvas(cv);
  }, []);

  const handleBindBrainCanvas = useCallback((cv: HTMLCanvasElement | null) => {
    engineRef.current?.setBrainCanvas(cv);
  }, []);

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#07090b] text-[#eceae4]">
      {/* Isolated WebGL mount container */}
      <div ref={mountRef} className="fixed inset-0 h-full w-full" />

      {/* GPU-composited atmospheric overlays */}
      <div
        className="pointer-events-none fixed inset-0 z-4"
        style={{
          background:
            'radial-gradient(circle at 50% 50%, transparent 38%, rgba(4,5,7,0.62) 78%, rgba(2,3,4,0.96) 100%)',
        }}
      />
      <div
        ref={heartbeatRef}
        className="pointer-events-none fixed inset-0 z-5 opacity-0 transition-opacity duration-75"
        style={{
          background:
            'radial-gradient(circle at 50% 50%, transparent 35%, rgba(165,22,18,0.45) 75%, rgba(190,18,12,0.85) 100%)',
        }}
      />
      <div
        ref={chromaticRef}
        className="pointer-events-none fixed inset-0 z-6 opacity-0 mix-blend-screen"
        style={{
          boxShadow:
            'inset 18px 0 42px rgba(220,38,38,0.35), inset -18px 0 42px rgba(34,211,238,0.3)',
        }}
      />
      <div
        className="pointer-events-none fixed inset-0 z-7 opacity-[0.11]"
        style={{
          backgroundImage:
            'repeating-linear-gradient(0deg, rgba(255,255,255,0.03) 0px, rgba(255,255,255,0.03) 1px, transparent 1px, transparent 3px)',
        }}
      />
      {lockerActive && (
        <div
          className="pointer-events-none fixed inset-0 z-8"
          style={{
            background:
              'repeating-linear-gradient(180deg, rgba(4,5,7,0.98) 0px, rgba(4,5,7,0.98) 38px, transparent 38px, transparent 60px), linear-gradient(90deg, rgba(4,5,7,0.98) 0%, transparent 18%, transparent 82%, rgba(4,5,7,0.98) 100%)',
          }}
        />
      )}

      {mode === 'PLAYING' && (
        <div className="pointer-events-none fixed left-1/2 top-1/2 z-12 h-1 w-1 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#eceae4]/55" />
      )}

      {jumpScare && <JumpScareOverlay />}

      {(mode === 'PLAYING' || mode === 'BRAIN') && (
        <GameHUD
          hud={hud}
          muted={muted}
          onPause={() => {
            setConfirmingExit(false);
            engineRef.current?.setMode('PAUSED');
          }}
          onExit={handleOpenExitConfirm}
          onToggleBrain={() => engineRef.current?.setMode(mode === 'BRAIN' ? 'PLAYING' : 'BRAIN')}
          onToggleMute={handleToggleMute}
          onBindMinimap={handleBindMinimap}
        />
      )}

      {mode === 'BRAIN' && (
        <AIBrainOverlay
          telemetry={telemetry}
          onClose={() => engineRef.current?.setMode('PLAYING')}
          onBindCanvas={handleBindBrainCanvas}
        />
      )}

      {mode === 'TITLE' && (
        <TitleScreen
          selectedLevelIdx={selectedLevelIdx}
          highestCleared={highestCleared}
          muted={muted}
          volume={volume}
          onSelectLevel={handleSelectLevel}
          onPlay={handlePlay}
          onToggleMute={handleToggleMute}
          onVolumeChange={handleVolumeChange}
        />
      )}

      {mode === 'PAUSED' && (
        <PauseModal
          levelId={hud.levelId}
          levelTier={hud.tier}
          elapsedSec={hud.elapsedSec}
          muted={muted}
          volume={volume}
          confirmingExit={confirmingExit}
          onToggleMute={handleToggleMute}
          onVolumeChange={handleVolumeChange}
          onResume={() => {
            setConfirmingExit(false);
            engineRef.current?.setMode('PLAYING');
          }}
          onRestart={() => {
            setConfirmingExit(false);
            if (engineRef.current) engineRef.current.startLevel(engineRef.current.levelIdx);
          }}
          onInspectBrain={() => {
            setConfirmingExit(false);
            engineRef.current?.setMode('BRAIN');
          }}
          onMenu={() => {
            setConfirmingExit(false);
            engineRef.current?.returnToTitle();
          }}
        />
      )}

      {mode === 'DEATH' && endStats && (
        <DeathModal
          stats={endStats}
          onRetry={() => {
            if (engineRef.current) engineRef.current.startLevel(engineRef.current.levelIdx);
          }}
          onInspectBrain={() => engineRef.current?.setMode('BRAIN')}
          onMenu={() => engineRef.current?.returnToTitle()}
        />
      )}

      {mode === 'WIN' && endStats && (
        <WinModal
          stats={endStats}
          onNext={() => {
            const cur = engineRef.current?.levelIdx ?? 0;
            const next = cur + 1 >= LEVELS.length ? 0 : cur + 1;
            setSelectedLevelIdx(next);
            engineRef.current?.startLevel(next);
          }}
          onMenu={() => engineRef.current?.returnToTitle()}
        />
      )}

      {webglError && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#07090b] p-6 text-center">
          <div>
            <h2 className="font-display mb-2 text-2xl font-bold">WebGL Unavailable</h2>
            <p className="text-sm text-[#98a2ab]">
              Please enable hardware acceleration or use a browser with WebGL2 support.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
