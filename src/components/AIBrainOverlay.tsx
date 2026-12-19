import { useEffect, useRef } from 'react';
import type { BrainTelemetry, EnemyState } from '../game/constants';

interface AIBrainOverlayProps {
  telemetry: BrainTelemetry | null;
  onClose: () => void;
  onBindCanvas: (cv: HTMLCanvasElement | null) => void;
}

const STATE_COLOR: Record<EnemyState, string> = {
  PATROL: 'text-sky-400',
  INVESTIGATE: 'text-amber-400',
  CHASE: 'text-red-500',
  SEARCH: 'text-purple-400',
};

export function AIBrainOverlay({ telemetry, onClose, onBindCanvas }: AIBrainOverlayProps) {
  const cvRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    onBindCanvas(cvRef.current);
    return () => onBindCanvas(null);
  }, [onBindCanvas]);

  const cmp = telemetry?.comparison;

  return (
    <div
      className="fixed inset-0 z-25 flex items-center justify-center bg-[#05070a]/90 p-5"
      role="dialog"
      aria-label="AI Brain Debug Overlay"
    >
      <div className="grid max-h-[92vh] w-[min(1040px,96vw)] grid-cols-1 gap-5 overflow-y-auto border border-slate-200/15 bg-[#0a0d11]/95 p-5 md:grid-cols-[minmax(320px,1fr)_310px]">
        <div className="flex min-h-[360px] items-center justify-center border border-slate-200/15 bg-[#06080a] p-2.5">
          <canvas ref={cvRef} width={540} height={540} className="block max-h-[76vh] max-w-full" />
        </div>

        <div className="flex flex-col gap-4 overflow-y-auto font-mono text-xs tabular-nums">
          <div>
            <h2 className="font-display text-xl font-bold tracking-wide text-[#eceae4]">
              AI Brain Inspector
            </h2>
            <p className="mt-0.5 text-[11px] text-[#98a2ab]">
              Live grid, A* search tree, perception & learning state
            </p>
          </div>

          <div className="flex flex-col gap-1.5 border-t border-slate-200/15 pt-3">
            <div className="flex justify-between gap-3">
              <span className="text-[#98a2ab]">State</span>
              <span className={`font-semibold ${telemetry ? STATE_COLOR[telemetry.state] : ''}`}>
                {telemetry?.state ?? 'PATROL'}
              </span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-[#98a2ab]">Target Cell</span>
              <span className="font-semibold text-[#eceae4]">
                {telemetry?.targetCell
                  ? `(${telemetry.targetCell.r}, ${telemetry.targetCell.c})`
                  : '—'}
              </span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-[#98a2ab]">Path Length</span>
              <span className="font-semibold text-[#eceae4]">{telemetry?.pathLength ?? 0}</span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-[#98a2ab]">LOS to Player</span>
              <span className="font-semibold text-[#eceae4]">
                {telemetry?.losActive ? 'Clear' : 'Blocked'}
              </span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-[#98a2ab]">Distance</span>
              <span className="font-semibold text-[#eceae4]">
                {telemetry ? `${telemetry.distance.toFixed(1)}m` : '—'}
              </span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-[#98a2ab]">Vision Range</span>
              <span className="font-semibold text-[#eceae4]">
                {telemetry ? `${telemetry.visionRange.toFixed(1)}m` : '—'}
              </span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-[#98a2ab]">Dead-Ends Known</span>
              <span className="font-semibold text-[#eceae4]">{telemetry?.deadEndCount ?? 0}</span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-[#98a2ab]">Adaptive Speed</span>
              <span className="font-semibold text-[#eceae4]">
                {telemetry ? `${telemetry.speedMult.toFixed(2)}×` : '1.00×'}
              </span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-[#98a2ab]">Adaptive Vision</span>
              <span className="font-semibold text-[#eceae4]">
                {telemetry ? `${telemetry.visionMult.toFixed(2)}×` : '1.00×'}
              </span>
            </div>
          </div>

          <div className="flex flex-col gap-2 border-t border-slate-200/15 pt-3">
            <div className="text-[#98a2ab]">Algorithm Comparison (Current Target)</div>
            <table className="w-full border-collapse text-[11px]">
              <thead>
                <tr className="border-b border-white/10 text-right text-[#98a2ab]">
                  <th className="py-1.5 text-left font-medium">Algorithm</th>
                  <th className="py-1.5 font-medium">Explored</th>
                  <th className="py-1.5 font-medium">Length</th>
                  <th className="py-1.5 font-medium">ms</th>
                </tr>
              </thead>
              <tbody>
                <tr className="border-b border-white/5 text-right">
                  <td className="py-1.5 text-left font-semibold text-[#2ea87e]">A* (Heap)</td>
                  <td className="py-1.5">{cmp?.astar?.exploredCount ?? 0}</td>
                  <td className="py-1.5">{cmp?.astar?.pathLength ?? 0}</td>
                  <td className="py-1.5">{cmp?.astar ? cmp.astar.ms.toFixed(2) : '0.00'}</td>
                </tr>
                <tr className="border-b border-white/5 text-right">
                  <td className="py-1.5 text-left text-[#eceae4]">Dijkstra</td>
                  <td className="py-1.5">{cmp?.dijkstra?.exploredCount ?? 0}</td>
                  <td className="py-1.5">{cmp?.dijkstra?.pathLength ?? 0}</td>
                  <td className="py-1.5">{cmp?.dijkstra ? cmp.dijkstra.ms.toFixed(2) : '0.00'}</td>
                </tr>
                <tr className="text-right">
                  <td className="py-1.5 text-left text-[#eceae4]">BFS</td>
                  <td className="py-1.5">{cmp?.bfs?.exploredCount ?? 0}</td>
                  <td className="py-1.5">{cmp?.bfs?.pathLength ?? 0}</td>
                  <td className="py-1.5">{cmp?.bfs ? cmp.bfs.ms.toFixed(2) : '0.00'}</td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="grid grid-cols-2 gap-x-2.5 gap-y-1.5 border-t border-slate-200/15 pt-3 text-[11px] text-[#98a2ab]">
            <div className="flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 bg-[#ef4444]" />
              A* Path
            </div>
            <div className="flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 bg-[#38bdf8]" />
              Open Nodes
            </div>
            <div className="flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 bg-[#6366f1]" />
              Closed Nodes
            </div>
            <div className="flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 bg-[#f97316]" />
              Heatmap
            </div>
            <div className="flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 bg-[#f43f5e]" />
              Dead-End Mem
            </div>
            <div className="flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 bg-[#10b981]" />
              Exit / Locker
            </div>
          </div>

          <div className="mt-auto pt-2">
            <button
              type="button"
              onClick={onClose}
              className="cursor-pointer whitespace-nowrap border border-slate-200/15 bg-[#10141a]/90 px-3.5 py-2 font-mono text-[11px] text-[#eceae4] transition-colors hover:border-slate-200/40"
            >
              Close (Tab)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
