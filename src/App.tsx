import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { pianoEngine, PianoVoiceId } from './audio/pianoEngine';
import {
  KEYBOARD_OFFSET_MAP,
  KeyLabelMode,
  WHITE_KEYS_COUNT,
} from './utils/musicTheory';
import {
  BUILT_IN_DEMOS,
  RecordedEvent,
  SavedTake,
  deleteUserTake,
  loadSavedTakes,
  saveUserTake,
} from './utils/recorder';
import { TopBar } from './components/TopBar';
import { OverviewRibbon } from './components/OverviewRibbon';
import { PianoKeyboard } from './components/PianoKeyboard';

const KEY_ZOOM_STEPS = [10, 14, 16, 21, 28, 36];

function getInitialLayout(): { count: number; dual: boolean } {
  if (typeof window === 'undefined') return { count: 16, dual: false };
  const w = window.innerWidth;
  const h = window.innerHeight;
  // Mobile Portrait: 10 wide keys across x 2 rows = 20 super playable keys immediately!
  if (w < 600 && h > w) return { count: 10, dual: true };
  // Mobile Landscape: 16 wide keys across full screen height!
  if (w < 960 && w > h) return { count: 16, dual: false };
  // Tablet
  if (w < 1180) return { count: 21, dual: false };
  // Desktop
  return { count: 28, dual: false };
}

export default function App() {
  const initialLayout = useMemo(() => getInitialLayout(), []);

  const [voice, setVoice] = useState<PianoVoiceId>('grand');
  const [sustain, setSustain] = useState(false);
  const [dualManual, setDualManual] = useState<boolean>(initialLayout.dual);
  const [reverb, setReverb] = useState(0.28);
  const [volume, setVolume] = useState(0.9);
  const [labelMode, setLabelMode] = useState<KeyLabelMode>('notes');
  const [velocitySensitive, setVelocitySensitive] = useState(true);
  const [hapticsEnabled, setHapticsEnabled] = useState(true);

  const [visibleWhiteCount, setVisibleWhiteCount] = useState<number>(initialLayout.count);
  const [startWhiteIndex, setStartWhiteIndex] = useState<number>(() =>
    Math.max(
      0,
      Math.min(
        WHITE_KEYS_COUNT - initialLayout.count,
        23 - Math.floor(initialLayout.count / 2) + 3
      )
    )
  );

  const [activeNotes, setActiveNotes] = useState<Set<number>>(new Set());
  const [sustainedNotes, setSustainedNotes] = useState<Set<number>>(new Set());

  const [isRecording, setIsRecording] = useState(false);
  const [recordingDurationMs, setRecordingDurationMs] = useState(0);
  const [userTakes, setUserTakes] = useState<SavedTake[]>(() => loadSavedTakes());
  const [playingTakeId, setPlayingTakeId] = useState<string | null>(null);

  const [metronomeActive, setMetronomeActive] = useState(false);
  const [bpm, setBpm] = useState(96);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const keyboardBaseMidi = 60;

  const activeNotesRef = useRef<Set<number>>(new Set());
  const sustainRef = useRef(sustain);
  sustainRef.current = sustain;

  const recordingStartRef = useRef<number>(0);
  const recordedEventsRef = useRef<RecordedEvent[]>([]);
  const isRecordingRef = useRef(isRecording);
  isRecordingRef.current = isRecording;

  const playbackTimersRef = useRef<number[]>([]);
  const prevOrientationRef = useRef<'portrait' | 'landscape'>(
    typeof window !== 'undefined' && window.innerHeight > window.innerWidth
      ? 'portrait'
      : 'landscape'
  );

  // Seamlessly adapt between portrait 2-row and rotated landscape 1-row concert grand!
  useEffect(() => {
    const handleResize = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      const orientation = h > w ? 'portrait' : 'landscape';

      if (w < 960 && orientation !== prevOrientationRef.current) {
        prevOrientationRef.current = orientation;
        if (orientation === 'portrait') {
          setVisibleWhiteCount(10);
          setDualManual(true);
        } else {
          setVisibleWhiteCount(16);
          setDualManual(false);
        }
      }
    };

    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    setStartWhiteIndex((prev) =>
      Math.max(0, Math.min(WHITE_KEYS_COUNT - visibleWhiteCount, prev))
    );
  }, [visibleWhiteCount]);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const handleChangeVoice = useCallback((next: PianoVoiceId) => {
    setVoice(next);
    pianoEngine.setVoice(next);
  }, []);

  const handleChangeReverb = useCallback((val: number) => {
    setReverb(val);
    pianoEngine.setReverb(val);
  }, []);

  const handleChangeVolume = useCallback((val: number) => {
    setVolume(val);
    pianoEngine.setVolume(val);
  }, []);

  const applySustain = useCallback((next: boolean) => {
    setSustain(next);
    sustainRef.current = next;
    pianoEngine.setSustain(next);
    if (!next) {
      setSustainedNotes(new Set());
    }
    if (isRecordingRef.current) {
      recordedEventsRef.current.push({
        timeMs: performance.now() - recordingStartRef.current,
        type: 'sustain',
        sustain: next,
      });
    }
  }, []);

  const handleToggleSustain = useCallback(() => {
    applySustain(!sustainRef.current);
  }, [applySustain]);

  const handleNoteOn = useCallback((midi: number, velocity = 0.8) => {
    pianoEngine.noteOn(midi, velocity);

    activeNotesRef.current.add(midi);
    setActiveNotes(new Set(activeNotesRef.current));
    setSustainedNotes((prev) => {
      if (!prev.has(midi)) return prev;
      const next = new Set(prev);
      next.delete(midi);
      return next;
    });

    if (isRecordingRef.current) {
      recordedEventsRef.current.push({
        timeMs: performance.now() - recordingStartRef.current,
        type: 'noteOn',
        midi,
        velocity,
      });
    }
  }, []);

  const handleNoteOff = useCallback((midi: number) => {
    pianoEngine.noteOff(midi);

    activeNotesRef.current.delete(midi);
    setActiveNotes(new Set(activeNotesRef.current));

    if (sustainRef.current) {
      setSustainedNotes((prev) => {
        const next = new Set(prev);
        next.add(midi);
        return next;
      });
    }

    if (isRecordingRef.current) {
      recordedEventsRef.current.push({
        timeMs: performance.now() - recordingStartRef.current,
        type: 'noteOff',
        midi,
      });
    }
  }, []);

  const handlePanic = useCallback(() => {
    pianoEngine.panic();
    activeNotesRef.current.clear();
    setActiveNotes(new Set());
    setSustainedNotes(new Set());
  }, []);

  const pressedKeysRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;

      if (e.code === 'Space') {
        e.preventDefault();
        if (!sustainRef.current) {
          applySustain(true);
        }
        return;
      }

      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setStartWhiteIndex((prev) => Math.max(0, prev - 7));
        return;
      }
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        setStartWhiteIndex((prev) =>
          Math.min(WHITE_KEYS_COUNT - visibleWhiteCount, prev + 7)
        );
        return;
      }

      const k = e.key.toLowerCase();
      const offset = KEYBOARD_OFFSET_MAP[k];
      if (offset !== undefined) {
        const midi = keyboardBaseMidi + offset;
        if (midi >= 21 && midi <= 108) {
          pressedKeysRef.current.add(k);
          handleNoteOn(midi, 0.8);
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        e.preventDefault();
        applySustain(false);
        return;
      }
      const k = e.key.toLowerCase();
      if (pressedKeysRef.current.has(k)) {
        pressedKeysRef.current.delete(k);
        const offset = KEYBOARD_OFFSET_MAP[k];
        if (offset !== undefined) {
          handleNoteOff(keyboardBaseMidi + offset);
        }
      }
    };

    const onBlur = () => {
      pressedKeysRef.current.clear();
      handlePanic();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [applySustain, handleNoteOff, handleNoteOn, handlePanic, visibleWhiteCount]);

  const keyboardMapReverse = useMemo(() => {
    const map = new Map<number, string>();
    for (const [keyChar, offset] of Object.entries(KEYBOARD_OFFSET_MAP)) {
      const midi = keyboardBaseMidi + offset;
      if (!map.has(midi)) {
        map.set(midi, keyChar);
      }
    }
    return map;
  }, [keyboardBaseMidi]);

  useEffect(() => {
    if (!isRecording) return;
    const interval = window.setInterval(() => {
      setRecordingDurationMs(performance.now() - recordingStartRef.current);
    }, 150);
    return () => window.clearInterval(interval);
  }, [isRecording]);

  const handleToggleRecord = useCallback(() => {
    if (!isRecording) {
      recordedEventsRef.current = [];
      recordingStartRef.current = performance.now();
      setRecordingDurationMs(0);
      setIsRecording(true);
    } else {
      setIsRecording(false);
      const durationMs = Math.max(400, performance.now() - recordingStartRef.current);
      const events = [...recordedEventsRef.current];
      if (events.some((ev) => ev.type === 'noteOn')) {
        const take: SavedTake = {
          id: `take-${Date.now()}`,
          title: `Studio Take ${userTakes.length + 1}`,
          durationMs,
          voice,
          createdAt: Date.now(),
          events,
        };
        setUserTakes(saveUserTake(take));
      }
      setRecordingDurationMs(0);
    }
  }, [isRecording, userTakes.length, voice]);

  const stopPlayback = useCallback(() => {
    for (const tid of playbackTimersRef.current) {
      window.clearTimeout(tid);
    }
    playbackTimersRef.current = [];
    setPlayingTakeId(null);
    applySustain(false);
    handlePanic();
  }, [applySustain, handlePanic]);

  const handlePlayTake = useCallback(
    (take: SavedTake) => {
      stopPlayback();
      handleChangeVoice(take.voice);
      setPlayingTakeId(take.id);

      const timers: number[] = [];
      for (const ev of take.events) {
        const tid = window.setTimeout(() => {
          if (ev.type === 'noteOn' && ev.midi !== undefined) {
            handleNoteOn(ev.midi, ev.velocity ?? 0.72);
          } else if (ev.type === 'noteOff' && ev.midi !== undefined) {
            handleNoteOff(ev.midi);
          } else if (ev.type === 'sustain' && ev.sustain !== undefined) {
            applySustain(ev.sustain);
          }
        }, ev.timeMs);
        timers.push(tid);
      }

      const endTid = window.setTimeout(() => {
        setPlayingTakeId(null);
        applySustain(false);
      }, take.durationMs + 250);
      timers.push(endTid);

      playbackTimersRef.current = timers;
    },
    [applySustain, handleChangeVoice, handleNoteOff, handleNoteOn, stopPlayback]
  );

  const handleDeleteTake = useCallback(
    (id: string) => {
      if (playingTakeId === id) {
        stopPlayback();
      }
      setUserTakes(deleteUserTake(id));
    },
    [playingTakeId, stopPlayback]
  );

  useEffect(() => {
    if (!metronomeActive) return;
    let beat = 0;
    const intervalMs = (60 / bpm) * 1000;
    pianoEngine.playMetronomeClick(true);
    beat = 1;
    const id = window.setInterval(() => {
      pianoEngine.playMetronomeClick(beat % 4 === 0);
      beat++;
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [metronomeActive, bpm]);

  const handleZoomIn = useCallback(() => {
    setVisibleWhiteCount((curr) => {
      const idx = KEY_ZOOM_STEPS.findIndex((v) => v >= curr);
      if (idx > 0) return KEY_ZOOM_STEPS[idx - 1];
      return KEY_ZOOM_STEPS[0];
    });
  }, []);

  const handleZoomOut = useCallback(() => {
    setVisibleWhiteCount((curr) => {
      const idx = KEY_ZOOM_STEPS.findIndex((v) => v >= curr);
      if (idx !== -1 && idx < KEY_ZOOM_STEPS.length - 1) return KEY_ZOOM_STEPS[idx + 1];
      return KEY_ZOOM_STEPS[KEY_ZOOM_STEPS.length - 1];
    });
  }, []);

  const handleToggleFullscreen = useCallback(async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
        const orientation = screen.orientation as ScreenOrientation & {
          lock?: (type: string) => Promise<void>;
        };
        if (orientation && typeof orientation.lock === 'function') {
          await orientation.lock('landscape').catch(() => {});
        }
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore
    }
  }, []);

  const allTakes = useMemo(() => [...userTakes, ...BUILT_IN_DEMOS], [userTakes]);

  return (
    <main className="flex flex-col w-full h-[100dvh] bg-[#111215] text-zinc-100 overflow-hidden">
      <TopBar
        voice={voice}
        onChangeVoice={handleChangeVoice}
        sustain={sustain}
        onToggleSustain={handleToggleSustain}
        dualManual={dualManual}
        onToggleDualManual={() => setDualManual((d) => !d)}
        reverb={reverb}
        onChangeReverb={handleChangeReverb}
        volume={volume}
        onChangeVolume={handleChangeVolume}
        labelMode={labelMode}
        onChangeLabelMode={setLabelMode}
        velocitySensitive={velocitySensitive}
        onToggleVelocitySensitive={() => setVelocitySensitive((v) => !v)}
        hapticsEnabled={hapticsEnabled}
        onToggleHaptics={() => setHapticsEnabled((h) => !h)}
        visibleWhiteCount={visibleWhiteCount}
        onZoomIn={handleZoomIn}
        onZoomOut={handleZoomOut}
        activeNotes={activeNotes}
        isRecording={isRecording}
        recordingDurationMs={recordingDurationMs}
        onToggleRecord={handleToggleRecord}
        playingTakeId={playingTakeId}
        allTakes={allTakes}
        onPlayTake={handlePlayTake}
        onStopPlayback={stopPlayback}
        onDeleteTake={handleDeleteTake}
        metronomeActive={metronomeActive}
        bpm={bpm}
        onToggleMetronome={() => setMetronomeActive((m) => !m)}
        onChangeBpm={setBpm}
        isFullscreen={isFullscreen}
        onToggleFullscreen={handleToggleFullscreen}
        onPanic={handlePanic}
      />

      <OverviewRibbon
        startWhiteIndex={startWhiteIndex}
        visibleWhiteCount={visibleWhiteCount}
        activeNotes={activeNotes}
        onChangeStartIndex={setStartWhiteIndex}
      />

      <PianoKeyboard
        startWhiteIndex={startWhiteIndex}
        visibleWhiteCount={visibleWhiteCount}
        dualManual={dualManual}
        activeNotes={activeNotes}
        sustainedNotes={sustainedNotes}
        labelMode={labelMode}
        velocitySensitive={velocitySensitive}
        hapticsEnabled={hapticsEnabled}
        keyboardMapReverse={keyboardMapReverse}
        onNoteOn={handleNoteOn}
        onNoteOff={handleNoteOff}
      />
    </main>
  );
}
