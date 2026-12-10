import React, { useRef, useCallback } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import {
  WHITE_KEYS,
  WHITE_KEYS_COUNT,
  MIDI_TO_KEY,
} from '../utils/musicTheory';

interface OverviewRibbonProps {
  startWhiteIndex: number;
  visibleWhiteCount: number;
  activeNotes: Set<number>;
  onChangeStartIndex: (nextIndex: number) => void;
}

const OCTAVE_MARKERS = [
  { label: 'A0', whiteIndex: 0 },
  { label: 'C1', whiteIndex: 2 },
  { label: 'C2', whiteIndex: 9 },
  { label: 'C3', whiteIndex: 16 },
  { label: 'C4', whiteIndex: 23 },
  { label: 'C5', whiteIndex: 30 },
  { label: 'C6', whiteIndex: 37 },
  { label: 'C7', whiteIndex: 44 },
];

export const OverviewRibbon: React.FC<OverviewRibbonProps> = ({
  startWhiteIndex,
  visibleWhiteCount,
  activeNotes,
  onChangeStartIndex,
}) => {
  const trackRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef<{ active: boolean; offsetRatio: number }>({
    active: false,
    offsetRatio: 0,
  });

  const maxStart = Math.max(0, WHITE_KEYS_COUNT - visibleWhiteCount);

  const jumpToClientX = useCallback(
    (clientX: number, centerWindow: boolean) => {
      const el = trackRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      const windowRatio = visibleWhiteCount / WHITE_KEYS_COUNT;
      const targetStartRatio = centerWindow
        ? ratio - windowRatio / 2
        : ratio - draggingRef.current.offsetRatio;
      const nextIndex = Math.round(targetStartRatio * WHITE_KEYS_COUNT);
      onChangeStartIndex(Math.max(0, Math.min(maxStart, nextIndex)));
    },
    [maxStart, onChangeStartIndex, visibleWhiteCount]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = trackRef.current;
    if (!el) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const rect = el.getBoundingClientRect();
    const clickRatio = (e.clientX - rect.left) / rect.width;
    const winStartRatio = startWhiteIndex / WHITE_KEYS_COUNT;
    const winEndRatio = (startWhiteIndex + visibleWhiteCount) / WHITE_KEYS_COUNT;

    if (clickRatio >= winStartRatio && clickRatio <= winEndRatio) {
      draggingRef.current = { active: true, offsetRatio: clickRatio - winStartRatio };
    } else {
      draggingRef.current = {
        active: true,
        offsetRatio: visibleWhiteCount / WHITE_KEYS_COUNT / 2,
      };
      jumpToClientX(e.clientX, true);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current.active) return;
    jumpToClientX(e.clientX, false);
  };

  const handlePointerUp = () => {
    draggingRef.current.active = false;
  };

  const windowLeftPct = (startWhiteIndex / WHITE_KEYS_COUNT) * 100;
  const windowWidthPct = (visibleWhiteCount / WHITE_KEYS_COUNT) * 100;
  const firstVisible = WHITE_KEYS[startWhiteIndex]?.noteName ?? 'A0';
  const lastVisible =
    WHITE_KEYS[Math.min(WHITE_KEYS_COUNT - 1, startWhiteIndex + visibleWhiteCount - 1)]
      ?.noteName ?? 'C8';

  const activeIndicators = Array.from(activeNotes)
    .map((midi) => MIDI_TO_KEY.get(midi))
    .filter((k): k is NonNullable<typeof k> => Boolean(k));

  return (
    <div className="flex items-center gap-1.5 sm:gap-2 px-2 sm:px-3.5 py-1.5 bg-[#141519] border-b border-black/70 select-none shrink-0">
      <button
        type="button"
        onClick={() => onChangeStartIndex(Math.max(0, startWhiteIndex - 7))}
        disabled={startWhiteIndex <= 0}
        aria-label="Octave Down"
        className="min-w-[38px] h-7 sm:h-8 flex items-center justify-center rounded-md bg-[#1f2128] border border-white/[0.06] text-zinc-300 hover:text-white hover:bg-[#2a2d36] active:scale-95 disabled:opacity-25 disabled:pointer-events-none transition"
      >
        <ChevronLeft className="w-4 h-4" />
      </button>

      {/* Clean Octave Segment Bar */}
      <div
        ref={trackRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className="relative flex-1 h-7 sm:h-8 rounded-md bg-[#0b0c0e] border border-white/[0.08] overflow-hidden cursor-grab active:cursor-grabbing touch-none"
      >
        {/* Octave division ticks & crisp labels */}
        {OCTAVE_MARKERS.map((marker) => {
          const leftPct = (marker.whiteIndex / WHITE_KEYS_COUNT) * 100;
          const isMiddleC = marker.label === 'C4';
          return (
            <div
              key={marker.label}
              style={{ left: `${leftPct}%` }}
              className="absolute inset-y-0 border-l border-white/[0.08] pointer-events-none flex items-center pl-1.5"
            >
              <span
                className={`text-[10px] font-mono-tabular leading-none ${
                  isMiddleC ? 'text-amber-400 font-semibold' : 'text-zinc-500'
                }`}
              >
                {marker.label}
              </span>
            </div>
          );
        })}

        {/* Live played note markers */}
        {activeIndicators.map((k) => {
          const leftPct = ((k.whiteIndex + (k.isBlack ? 0.5 : 0)) / WHITE_KEYS_COUNT) * 100;
          return (
            <div
              key={k.midi}
              style={{ left: `${leftPct}%`, width: `${100 / WHITE_KEYS_COUNT}%` }}
              className="absolute inset-y-0 bg-amber-400/55 pointer-events-none"
            />
          );
        })}

        {/* Active Viewport Frame */}
        <div
          style={{ left: `${windowLeftPct}%`, width: `${windowWidthPct}%` }}
          className="absolute inset-y-0 rounded-[4px] border-2 border-amber-400 bg-amber-400/12 shadow-[0_0_0_9999px_rgba(9,10,12,0.52)] pointer-events-none transition-[left,width] duration-75 ease-out"
        />
      </div>

      <span className="hidden sm:inline-block text-[11px] font-mono-tabular text-zinc-400 w-16 text-center whitespace-nowrap shrink-0">
        {firstVisible}–{lastVisible}
      </span>

      <button
        type="button"
        onClick={() => onChangeStartIndex(Math.min(maxStart, startWhiteIndex + 7))}
        disabled={startWhiteIndex >= maxStart}
        aria-label="Octave Up"
        className="min-w-[38px] h-7 sm:h-8 flex items-center justify-center rounded-md bg-[#1f2128] border border-white/[0.06] text-zinc-300 hover:text-white hover:bg-[#2a2d36] active:scale-95 disabled:opacity-25 disabled:pointer-events-none transition"
      >
        <ChevronRight className="w-4 h-4" />
      </button>
    </div>
  );
};
