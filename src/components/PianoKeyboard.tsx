import React, { useRef, useEffect, useCallback } from 'react';
import {
  WHITE_KEYS,
  BLACK_KEYS,
  KeyLabelMode,
  PianoKeyInfo,
  WHITE_KEYS_COUNT,
} from '../utils/musicTheory';

interface PianoKeyboardProps {
  startWhiteIndex: number;
  visibleWhiteCount: number;
  dualManual: boolean;
  activeNotes: Set<number>;
  sustainedNotes: Set<number>;
  labelMode: KeyLabelMode;
  velocitySensitive: boolean;
  hapticsEnabled: boolean;
  keyboardMapReverse: Map<number, string>;
  onNoteOn: (midi: number, velocity: number) => void;
  onNoteOff: (midi: number) => void;
}

interface KeybedRowProps {
  rowId: string;
  startIndex: number;
  count: number;
  activeNotes: Set<number>;
  sustainedNotes: Set<number>;
  labelMode: KeyLabelMode;
  keyboardMapReverse: Map<number, string>;
  compactHeight: boolean;
  onRowPointerDown: (e: React.PointerEvent<HTMLDivElement>) => void;
  registerContainer: (rowId: string, el: HTMLDivElement | null) => void;
}

const KeybedRow: React.FC<KeybedRowProps> = ({
  rowId,
  startIndex,
  count,
  activeNotes,
  sustainedNotes,
  labelMode,
  keyboardMapReverse,
  compactHeight,
  onRowPointerDown,
  registerContainer,
}) => {
  const clampedStart = Math.max(0, Math.min(WHITE_KEYS_COUNT - count, startIndex));
  const endWhiteIndex = clampedStart + count;
  const visibleWhites = WHITE_KEYS.slice(clampedStart, endWhiteIndex);
  const visibleBlacks = BLACK_KEYS.filter(
    (k) => k.whiteIndex >= clampedStart - 1 && k.whiteIndex < endWhiteIndex
  );

  const whiteWidthPct = 100 / count;
  const blackWidthPct = whiteWidthPct * 0.6;

  const renderWhiteLabel = (key: PianoKeyInfo) => {
    if (labelMode === 'off') return null;
    if (labelMode === 'c-only' && key.shortName !== 'C') return null;
    if (labelMode === 'solfege') return key.solfegeName;
    return key.shortName === 'C' ? key.noteName : key.shortName;
  };

  const renderBlackLabel = (key: PianoKeyInfo) => {
    if (labelMode === 'off' || labelMode === 'c-only') return null;
    if (count > 24 || compactHeight) return null;
    if (labelMode === 'solfege') return key.solfegeName;
    return key.shortName;
  };

  return (
    <div className="relative flex-1 flex flex-col min-h-0 overflow-hidden bg-[#111215]">
      {/* Clean Crimson Felt Keybed Strip */}
      <div className="studio-felt-rail h-1.5 sm:h-2 w-full shrink-0 z-30" />

      {/* Full-Width Playable Keybed */}
      <div
        ref={(el) => registerContainer(rowId, el)}
        onPointerDown={onRowPointerDown}
        onContextMenu={(e) => e.preventDefault()}
        className="piano-surface relative flex-1 w-full h-full overflow-hidden bg-[#111215] px-[2px] pb-[4px]"
      >
        {/* White Keys */}
        <div className="relative flex w-full h-full">
          {visibleWhites.map((key) => {
            const isPressed = activeNotes.has(key.midi);
            const isSustained = sustainedNotes.has(key.midi);
            const label = renderWhiteLabel(key);
            const kbdShortcut = !compactHeight ? keyboardMapReverse.get(key.midi) : undefined;
            const isMiddleC = key.midi === 60;

            return (
              <div
                key={key.midi}
                data-midi={key.midi}
                data-black="false"
                style={{ width: `${whiteWidthPct}%` }}
                className={`studio-white-key relative h-full shrink-0 rounded-b-[6px] sm:rounded-b-[8px] border-x border-zinc-400/60 cursor-pointer flex flex-col justify-end items-center ${
                  compactHeight ? 'pb-2' : 'pb-3 sm:pb-4'
                } ${isPressed ? 'is-pressed' : ''} ${isSustained ? 'is-sustained' : ''}`}
              >
                {isPressed && (
                  <div className="pointer-events-none absolute inset-x-0 top-0 h-8 bg-gradient-to-b from-amber-400/30 to-transparent" />
                )}

                {(isPressed || isSustained) && (
                  <span
                    className={`pointer-events-none absolute ${
                      compactHeight ? 'bottom-1' : 'bottom-1.5 sm:bottom-2'
                    } w-1.5 h-1.5 rounded-full ${
                      isPressed
                        ? 'bg-amber-500 shadow-[0_0_8px_rgba(245,158,11,0.9)]'
                        : 'bg-amber-500/45'
                    }`}
                  />
                )}

                {kbdShortcut && count <= 28 && (
                  <span className="hidden lg:block pointer-events-none text-[10px] font-mono-tabular uppercase text-zinc-400 mb-0.5">
                    {kbdShortcut}
                  </span>
                )}

                {label && (
                  <span
                    className={`pointer-events-none leading-none tracking-tight ${
                      count >= 26 || compactHeight
                        ? 'text-[10px]'
                        : 'text-[11px] sm:text-xs'
                    } ${
                      isPressed
                        ? 'text-amber-700 font-bold'
                        : isMiddleC
                          ? 'text-amber-700 font-semibold'
                          : key.shortName === 'C'
                            ? 'text-zinc-800 font-semibold'
                            : 'text-zinc-500 font-medium'
                    }`}
                  >
                    {label}
                  </span>
                )}
              </div>
            );
          })}
        </div>

        {/* Black Keys */}
        {visibleBlacks.map((key) => {
          const isPressed = activeNotes.has(key.midi);
          const isSustained = sustainedNotes.has(key.midi);
          const relativeWhiteIdx = key.whiteIndex - clampedStart;
          const leftPct =
            (relativeWhiteIdx + 1 + (key.blackOffset ?? 0)) * whiteWidthPct -
            blackWidthPct / 2;
          const label = renderBlackLabel(key);
          const kbdShortcut = !compactHeight ? keyboardMapReverse.get(key.midi) : undefined;

          return (
            <div
              key={key.midi}
              data-midi={key.midi}
              data-black="true"
              style={{
                left: `${leftPct}%`,
                width: `${blackWidthPct}%`,
              }}
              className={`studio-black-key absolute top-0 h-[59%] z-20 rounded-b-[5px] sm:rounded-b-[6px] cursor-pointer flex flex-col justify-end items-center pb-2.5 sm:pb-3 ${
                isPressed ? 'is-pressed' : ''
              }`}
            >
              <div className="pointer-events-none absolute inset-x-[15%] top-[2px] bottom-[15%] rounded-b-[3px] bg-gradient-to-b from-white/[0.1] via-white/[0.02] to-transparent border-x border-white/[0.04]" />

              {(isPressed || isSustained) && (
                <span
                  className={`pointer-events-none absolute bottom-1.5 w-1.5 h-1.5 rounded-full ${
                    isPressed
                      ? 'bg-amber-400 shadow-[0_0_9px_rgba(251,191,36,0.95)]'
                      : 'bg-amber-400/45'
                  }`}
                />
              )}

              {kbdShortcut && count <= 24 && (
                <span className="hidden lg:block pointer-events-none text-[9px] font-mono-tabular uppercase text-zinc-400/75 mb-0.5">
                  {kbdShortcut}
                </span>
              )}

              {label && (
                <span
                  className={`pointer-events-none text-[9px] sm:text-[10px] font-medium leading-none ${
                    isPressed ? 'text-amber-300' : 'text-zinc-400/90'
                  }`}
                >
                  {label}
                </span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

export const PianoKeyboard: React.FC<PianoKeyboardProps> = ({
  startWhiteIndex,
  visibleWhiteCount,
  dualManual,
  activeNotes,
  sustainedNotes,
  labelMode,
  velocitySensitive,
  hapticsEnabled,
  keyboardMapReverse,
  onNoteOn,
  onNoteOff,
}) => {
  const containersRef = useRef<Map<string, HTMLDivElement>>(new Map());
  const activePointersRef = useRef<Map<number, { midi: number; rowId: string }>>(new Map());

  const onNoteOnRef = useRef(onNoteOn);
  const onNoteOffRef = useRef(onNoteOff);
  const hapticsRef = useRef(hapticsEnabled);
  onNoteOnRef.current = onNoteOn;
  onNoteOffRef.current = onNoteOff;
  hapticsRef.current = hapticsEnabled;

  const registerContainer = useCallback((rowId: string, el: HTMLDivElement | null) => {
    if (el) {
      containersRef.current.set(rowId, el);
    } else {
      containersRef.current.delete(rowId);
    }
  }, []);

  const isMidiHeldByOtherPointer = useCallback(
    (midi: number, excludePointerId: number): boolean => {
      for (const [pid, info] of activePointersRef.current.entries()) {
        if (pid !== excludePointerId && info.midi === midi) {
          return true;
        }
      }
      return false;
    },
    []
  );

  const computeVelocity = useCallback(
    (keyEl: HTMLElement, clientY: number, isBlack: boolean): number => {
      if (!velocitySensitive) return 0.82;
      const rect = keyEl.getBoundingClientRect();
      const relY = Math.max(0, Math.min(1, (clientY - rect.top) / Math.max(1, rect.height)));
      const curve = isBlack ? Math.pow(relY, 0.72) : Math.pow(relY, 0.85);
      return Math.max(0.4, Math.min(0.99, 0.44 + curve * 0.55));
    },
    [velocitySensitive]
  );

  const triggerHaptic = useCallback((pointerType: string) => {
    if (
      hapticsRef.current &&
      pointerType === 'touch' &&
      typeof navigator !== 'undefined' &&
      typeof navigator.vibrate === 'function'
    ) {
      try {
        navigator.vibrate(6);
      } catch {
        // Ignore
      }
    }
  }, []);

  const hitTestAnyRow = useCallback(
    (clientX: number, clientY: number): { keyEl: HTMLElement; rowId: string } | null => {
      const target = document.elementFromPoint(clientX, clientY) as HTMLElement | null;
      if (!target) return null;
      const keyEl = target.closest('[data-midi]') as HTMLElement | null;
      if (!keyEl) return null;

      for (const [rowId, container] of containersRef.current.entries()) {
        if (container.contains(keyEl)) {
          return { keyEl, rowId };
        }
      }
      return null;
    },
    []
  );

  const handleRowPointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      const hit = hitTestAnyRow(e.clientX, e.clientY);
      if (!hit) return;

      const midi = Number(hit.keyEl.dataset.midi);
      const isBlack = hit.keyEl.dataset.black === 'true';
      if (Number.isNaN(midi)) return;

      const prev = activePointersRef.current.get(e.pointerId);
      if (prev && prev.midi !== -1 && prev.midi !== midi) {
        if (!isMidiHeldByOtherPointer(prev.midi, e.pointerId)) {
          onNoteOffRef.current(prev.midi);
        }
      }

      activePointersRef.current.set(e.pointerId, { midi, rowId: hit.rowId });
      triggerHaptic(e.pointerType);
      const vel = computeVelocity(hit.keyEl, e.clientY, isBlack);
      onNoteOnRef.current(midi, vel);
    },
    [computeVelocity, hitTestAnyRow, isMidiHeldByOtherPointer, triggerHaptic]
  );

  useEffect(() => {
    const handleWindowPointerMove = (e: PointerEvent) => {
      if (!activePointersRef.current.has(e.pointerId)) return;

      const prev = activePointersRef.current.get(e.pointerId)!;
      const hit = hitTestAnyRow(e.clientX, e.clientY);

      if (!hit) {
        if (prev.midi !== -1 && !isMidiHeldByOtherPointer(prev.midi, e.pointerId)) {
          onNoteOffRef.current(prev.midi);
        }
        activePointersRef.current.set(e.pointerId, { midi: -1, rowId: prev.rowId });
        return;
      }

      const nextMidi = Number(hit.keyEl.dataset.midi);
      const isBlack = hit.keyEl.dataset.black === 'true';
      if (Number.isNaN(nextMidi) || (nextMidi === prev.midi && hit.rowId === prev.rowId)) return;

      if (prev.midi !== -1 && !isMidiHeldByOtherPointer(prev.midi, e.pointerId)) {
        onNoteOffRef.current(prev.midi);
      }

      activePointersRef.current.set(e.pointerId, { midi: nextMidi, rowId: hit.rowId });
      triggerHaptic(e.pointerType);
      const vel = computeVelocity(hit.keyEl, e.clientY, isBlack);
      onNoteOnRef.current(nextMidi, vel);
    };

    const handleWindowPointerEnd = (e: PointerEvent) => {
      if (!activePointersRef.current.has(e.pointerId)) return;
      const prev = activePointersRef.current.get(e.pointerId)!;
      activePointersRef.current.delete(e.pointerId);

      if (prev.midi !== -1 && !isMidiHeldByOtherPointer(prev.midi, e.pointerId)) {
        onNoteOffRef.current(prev.midi);
      }
    };

    window.addEventListener('pointermove', handleWindowPointerMove, { passive: true });
    window.addEventListener('pointerup', handleWindowPointerEnd);
    window.addEventListener('pointercancel', handleWindowPointerEnd);

    return () => {
      window.removeEventListener('pointermove', handleWindowPointerMove);
      window.removeEventListener('pointerup', handleWindowPointerEnd);
      window.removeEventListener('pointercancel', handleWindowPointerEnd);
    };
  }, [computeVelocity, hitTestAnyRow, isMidiHeldByOtherPointer, triggerHaptic]);

  const upperStartIndex = Math.max(0, startWhiteIndex - 7);

  return (
    <div className="relative flex-1 flex flex-col min-h-0 overflow-hidden bg-[#111215]">
      {dualManual && (
        <KeybedRow
          rowId="upper"
          startIndex={upperStartIndex}
          count={visibleWhiteCount}
          activeNotes={activeNotes}
          sustainedNotes={sustainedNotes}
          labelMode={labelMode}
          keyboardMapReverse={keyboardMapReverse}
          compactHeight={true}
          onRowPointerDown={handleRowPointerDown}
          registerContainer={registerContainer}
        />
      )}

      <KeybedRow
        rowId="lower"
        startIndex={startWhiteIndex}
        count={visibleWhiteCount}
        activeNotes={activeNotes}
        sustainedNotes={sustainedNotes}
        labelMode={labelMode}
        keyboardMapReverse={keyboardMapReverse}
        compactHeight={dualManual}
        onRowPointerDown={handleRowPointerDown}
        registerContainer={registerContainer}
      />
    </div>
  );
};
