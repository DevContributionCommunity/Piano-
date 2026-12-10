import React, { useState, useRef, useEffect } from 'react';
import {
  ChevronDown,
  Circle,
  Square,
  Play,
  SlidersHorizontal,
  ListMusic,
  Maximize2,
  Minimize2,
  Trash2,
  X,
  Volume2,
  RotateCcw,
  Rows2,
  Check,
} from 'lucide-react';
import { PianoVoiceId, VOICE_PRESETS } from '../audio/pianoEngine';
import { KeyLabelMode, MIDI_TO_KEY, detectChord } from '../utils/musicTheory';
import { SavedTake } from '../utils/recorder';

interface TopBarProps {
  voice: PianoVoiceId;
  onChangeVoice: (voice: PianoVoiceId) => void;
  sustain: boolean;
  onToggleSustain: () => void;
  dualManual: boolean;
  onToggleDualManual: () => void;
  reverb: number;
  onChangeReverb: (val: number) => void;
  volume: number;
  onChangeVolume: (val: number) => void;
  labelMode: KeyLabelMode;
  onChangeLabelMode: (mode: KeyLabelMode) => void;
  velocitySensitive: boolean;
  onToggleVelocitySensitive: () => void;
  hapticsEnabled: boolean;
  onToggleHaptics: () => void;
  visibleWhiteCount: number;
  onZoomIn: () => void;
  onZoomOut: () => void;
  activeNotes: Set<number>;
  isRecording: boolean;
  recordingDurationMs: number;
  onToggleRecord: () => void;
  playingTakeId: string | null;
  allTakes: SavedTake[];
  onPlayTake: (take: SavedTake) => void;
  onStopPlayback: () => void;
  onDeleteTake: (id: string) => void;
  metronomeActive: boolean;
  bpm: number;
  onToggleMetronome: () => void;
  onChangeBpm: (bpm: number) => void;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  onPanic: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  voice,
  onChangeVoice,
  sustain,
  onToggleSustain,
  dualManual,
  onToggleDualManual,
  reverb,
  onChangeReverb,
  volume,
  onChangeVolume,
  labelMode,
  onChangeLabelMode,
  velocitySensitive,
  onToggleVelocitySensitive,
  hapticsEnabled,
  onToggleHaptics,
  visibleWhiteCount,
  onZoomIn,
  onZoomOut,
  activeNotes,
  isRecording,
  recordingDurationMs,
  onToggleRecord,
  playingTakeId,
  allTakes,
  onPlayTake,
  onStopPlayback,
  onDeleteTake,
  metronomeActive,
  bpm,
  onToggleMetronome,
  onChangeBpm,
  isFullscreen,
  onToggleFullscreen,
  onPanic,
}) => {
  const [openMenu, setOpenMenu] = useState<'voices' | 'settings' | 'library' | null>(null);
  const tapTimesRef = useRef<number[]>([]);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!openMenu) return;
    const handleOutside = (e: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    window.addEventListener('pointerdown', handleOutside);
    return () => window.removeEventListener('pointerdown', handleOutside);
  }, [openMenu]);

  const sortedActive = Array.from(activeNotes).sort((a, b) => a - b);
  const chordName = detectChord(sortedActive);
  const activeNoteLabels = sortedActive
    .slice(0, 4)
    .map((m) => MIDI_TO_KEY.get(m)?.noteName ?? '')
    .filter(Boolean);

  const activePreset = VOICE_PRESETS.find((v) => v.id === voice) ?? VOICE_PRESETS[0];

  const handleTapTempo = () => {
    const now = performance.now();
    const recent = tapTimesRef.current.filter((t) => now - t < 2200);
    recent.push(now);
    tapTimesRef.current = recent;
    if (recent.length >= 2) {
      let sum = 0;
      for (let i = 1; i < recent.length; i++) {
        sum += recent[i] - recent[i - 1];
      }
      const avgMs = sum / (recent.length - 1);
      const nextBpm = Math.max(40, Math.min(200, Math.round(60000 / avgMs)));
      onChangeBpm(nextBpm);
    }
  };

  const formatDuration = (ms: number) => {
    const secs = Math.floor(ms / 1000);
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  return (
    <header className="relative z-40 flex items-center justify-between gap-2 px-2.5 sm:px-4 h-12 sm:h-14 bg-[#17181d] border-b border-white/[0.07] shrink-0 select-none">
      {/* Left: Brand & Clean Voice Selector Dropdown */}
      <div className="flex items-center gap-2 sm:gap-3 min-w-0">
        <span className="hidden sm:inline text-sm font-semibold tracking-tight text-white whitespace-nowrap shrink-0">
          Sonata 88
        </span>

        <div className="relative">
          <button
            type="button"
            onClick={() => setOpenMenu((m) => (m === 'voices' ? null : 'voices'))}
            className="h-8 sm:h-9 px-2.5 sm:px-3 rounded-lg bg-[#23252d] hover:bg-[#2c2f39] border border-white/[0.08] text-xs sm:text-sm font-medium text-zinc-100 flex items-center gap-1.5 whitespace-nowrap shrink-0 transition active:scale-95"
          >
            <span className="truncate max-w-[104px] sm:max-w-none">{activePreset.shortLabel}</span>
            <ChevronDown className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
          </button>

          {openMenu === 'voices' && (
            <div
              ref={menuRef}
              className="absolute left-0 top-10 sm:top-11 w-64 rounded-xl bg-[#1c1d24] border border-white/10 shadow-2xl p-1.5 z-50"
            >
              {VOICE_PRESETS.map((preset) => {
                const selected = preset.id === voice;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      onChangeVoice(preset.id);
                      setOpenMenu(null);
                    }}
                    className={`w-full text-left px-3 py-2.5 rounded-lg flex items-start justify-between gap-2 transition ${
                      selected
                        ? 'bg-amber-400/15 text-amber-300'
                        : 'text-zinc-200 hover:bg-white/[0.05]'
                    }`}
                  >
                    <div>
                      <div className="text-xs font-semibold">{preset.label}</div>
                      <div className="text-[11px] text-zinc-400 leading-snug mt-0.5">
                        {preset.description}
                      </div>
                    </div>
                    {selected && <Check className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Live Chord / Note Indicator (clean unboxed text on wider screens) */}
        <div className="hidden md:flex items-center px-2.5 h-8 rounded-lg bg-[#101114] border border-white/[0.05] min-w-[128px]">
          {chordName ? (
            <span className="text-xs font-semibold text-amber-400 font-mono-tabular truncate">
              {chordName}
            </span>
          ) : activeNoteLabels.length > 0 ? (
            <span className="text-xs font-mono-tabular text-zinc-200 truncate">
              {activeNoteLabels.join(' · ')}
            </span>
          ) : (
            <span className="text-[11px] font-mono-tabular text-zinc-500 truncate">
              Play keys
            </span>
          )}
        </div>
      </div>

      {/* Center / Right: Spacious, Zero-Overflow Controls */}
      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        {/* Sustain Pedal */}
        <button
          type="button"
          onClick={onToggleSustain}
          title="Sustain Pedal (Spacebar)"
          className={`h-8 sm:h-9 px-2.5 sm:px-3.5 rounded-lg text-xs font-medium border whitespace-nowrap shrink-0 transition active:scale-95 ${
            sustain
              ? 'bg-amber-400 text-zinc-950 border-amber-300 font-semibold'
              : 'bg-[#23252d] border-white/[0.08] text-zinc-200 hover:bg-[#2c2f39]'
          }`}
        >
          Sustain
        </button>

        {/* 1-Row / 2-Row Toggle */}
        <button
          type="button"
          onClick={onToggleDualManual}
          title="Switch between 1-Row & 2-Row Two-Hand Keyboard"
          className={`h-8 sm:h-9 px-2.5 sm:px-3 rounded-lg text-xs font-medium border flex items-center gap-1.5 whitespace-nowrap shrink-0 transition active:scale-95 ${
            dualManual
              ? 'bg-amber-400/20 border-amber-400/70 text-amber-300'
              : 'bg-[#23252d] border-white/[0.08] text-zinc-200 hover:bg-[#2c2f39]'
          }`}
        >
          <Rows2 className="w-3.5 h-3.5" />
          <span>{dualManual ? '2-Row' : '1-Row'}</span>
        </button>

        {/* Record / Stop */}
        {playingTakeId ? (
          <button
            type="button"
            onClick={onStopPlayback}
            className="h-8 sm:h-9 px-2.5 sm:px-3 rounded-lg bg-amber-400 text-zinc-950 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 active:scale-95 transition"
          >
            <Square className="w-3 h-3 fill-current" />
            <span>Stop</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onToggleRecord}
            aria-label={isRecording ? 'Stop recording' : 'Record performance'}
            className={`h-8 sm:h-9 px-2.5 sm:px-3 rounded-lg text-xs font-medium flex items-center gap-1.5 border whitespace-nowrap shrink-0 transition active:scale-95 ${
              isRecording
                ? 'bg-rose-600 border-rose-400 text-white'
                : 'bg-[#23252d] border-white/[0.08] text-zinc-200 hover:bg-[#2c2f39]'
            }`}
          >
            {isRecording ? (
              <>
                <Square className="w-3 h-3 fill-current" />
                <span className="font-mono-tabular">{formatDuration(recordingDurationMs)}</span>
              </>
            ) : (
              <>
                <Circle className="w-3 h-3 fill-rose-500 text-rose-500" />
                <span className="hidden sm:inline">Record</span>
              </>
            )}
          </button>
        )}

        {/* Demos & Saved Takes */}
        <button
          type="button"
          onClick={() => setOpenMenu((m) => (m === 'library' ? null : 'library'))}
          aria-label="Demos and Saved Takes"
          className={`min-w-[36px] sm:min-w-[40px] h-8 sm:h-9 px-2 sm:px-2.5 rounded-lg border flex items-center justify-center gap-1.5 text-xs font-medium transition active:scale-95 ${
            openMenu === 'library'
              ? 'bg-white text-zinc-950 border-white'
              : 'bg-[#23252d] border-white/[0.08] text-zinc-200 hover:bg-[#2c2f39]'
          }`}
        >
          <ListMusic className="w-4 h-4" />
          <span className="hidden lg:inline">Demos</span>
        </button>

        {/* Studio Settings */}
        <button
          type="button"
          onClick={() => setOpenMenu((m) => (m === 'settings' ? null : 'settings'))}
          aria-label="Piano settings"
          className={`min-w-[36px] sm:min-w-[40px] h-8 sm:h-9 px-2 sm:px-2.5 rounded-lg border flex items-center justify-center gap-1.5 text-xs font-medium transition active:scale-95 ${
            openMenu === 'settings'
              ? 'bg-white text-zinc-950 border-white'
              : 'bg-[#23252d] border-white/[0.08] text-zinc-200 hover:bg-[#2c2f39]'
          }`}
        >
          <SlidersHorizontal className="w-4 h-4" />
          <span className="hidden lg:inline">Settings</span>
        </button>

        {/* Fullscreen / Landscape */}
        <button
          type="button"
          onClick={onToggleFullscreen}
          aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen landscape'}
          className="hidden sm:flex min-w-[40px] h-9 px-2 rounded-lg bg-[#23252d] border border-white/[0.08] text-zinc-200 hover:bg-[#2c2f39] items-center justify-center transition active:scale-95"
        >
          {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
        </button>
      </div>

      {/* Settings Popover */}
      {openMenu === 'settings' && (
        <div
          ref={menuRef}
          className="absolute right-2.5 sm:right-4 top-13 sm:top-15 w-[min(340px,calc(100vw-20px))] max-h-[calc(100dvh-70px)] overflow-y-auto rounded-xl bg-[#1c1d24] border border-white/10 shadow-2xl p-4 space-y-4 z-50"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-white">Sound & Touch Settings</h2>
            <button
              type="button"
              onClick={() => setOpenMenu(null)}
              className="p-1.5 rounded-md text-zinc-400 hover:text-white hover:bg-white/[0.06]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Mobile Fullscreen Action inside settings too for ultra-narrow phones */}
          <button
            type="button"
            onClick={() => {
              onToggleFullscreen();
              setOpenMenu(null);
            }}
            className="sm:hidden w-full py-2.5 px-3 rounded-lg bg-amber-400 text-zinc-950 text-xs font-semibold flex items-center justify-center gap-2"
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            <span>{isFullscreen ? 'Exit Fullscreen' : 'Fullscreen Landscape Mode'}</span>
          </button>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-zinc-300 flex items-center gap-1.5">
                <Volume2 className="w-3.5 h-3.5 text-amber-400" />
                Master Volume
              </span>
              <span className="font-mono-tabular text-zinc-400">
                {Math.round(volume * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0.1}
              max={1}
              step={0.01}
              value={volume}
              onChange={(e) => onChangeVolume(parseFloat(e.target.value))}
              className="w-full accent-amber-400 h-1.5 bg-zinc-800 rounded-lg cursor-pointer"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-zinc-300">Concert Hall Reverb</span>
              <span className="font-mono-tabular text-zinc-400">
                {Math.round(reverb * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={0.85}
              step={0.01}
              value={reverb}
              onChange={(e) => onChangeReverb(parseFloat(e.target.value))}
              className="w-full accent-amber-400 h-1.5 bg-zinc-800 rounded-lg cursor-pointer"
            />
          </div>

          <div className="flex items-center justify-between text-xs pt-2 border-t border-white/[0.08]">
            <span className="text-zinc-300">Key Size ({visibleWhiteCount} visible)</span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={onZoomIn}
                disabled={visibleWhiteCount <= 10}
                className="px-3 py-1.5 rounded-md bg-[#282a34] text-zinc-100 hover:bg-[#333642] disabled:opacity-35"
              >
                Wider
              </button>
              <button
                type="button"
                onClick={onZoomOut}
                disabled={visibleWhiteCount >= 36}
                className="px-3 py-1.5 rounded-md bg-[#282a34] text-zinc-100 hover:bg-[#333642] disabled:opacity-35"
              >
                More
              </button>
            </div>
          </div>

          <div className="space-y-1.5 pt-2 border-t border-white/[0.08]">
            <span className="text-xs text-zinc-300 block">Key Labels</span>
            <div className="grid grid-cols-4 gap-1 p-0.5 rounded-lg bg-[#111216]">
              {(
                [
                  { id: 'notes', label: 'Notes' },
                  { id: 'c-only', label: 'C Only' },
                  { id: 'solfege', label: 'Do Re' },
                  { id: 'off', label: 'Off' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChangeLabelMode(opt.id)}
                  className={`py-1.5 rounded-md text-[11px] font-medium transition ${
                    labelMode === opt.id
                      ? 'bg-amber-400 text-zinc-950 font-semibold'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-white/[0.08]">
            <div>
              <div className="text-xs font-medium text-zinc-200">Touch Velocity</div>
              <div className="text-[11px] text-zinc-400">
                Bottom edge louder · Top softer
              </div>
            </div>
            <button
              type="button"
              onClick={onToggleVelocitySensitive}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition ${
                velocitySensitive
                  ? 'bg-amber-400 text-zinc-950 font-semibold'
                  : 'bg-[#282a34] text-zinc-300'
              }`}
            >
              {velocitySensitive ? 'Dynamic' : 'Fixed'}
            </button>
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-white/[0.08]">
            <div>
              <div className="text-xs font-medium text-zinc-200">Touch Haptics</div>
              <div className="text-[11px] text-zinc-400">Subtle tap vibration on phone</div>
            </div>
            <button
              type="button"
              onClick={onToggleHaptics}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition ${
                hapticsEnabled
                  ? 'bg-amber-400 text-zinc-950 font-semibold'
                  : 'bg-[#282a34] text-zinc-300'
              }`}
            >
              {hapticsEnabled ? 'On' : 'Off'}
            </button>
          </div>

          <div className="space-y-2 pt-2 border-t border-white/[0.08]">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-zinc-200">
                Metronome · <span className="font-mono-tabular text-amber-400">{bpm} BPM</span>
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleTapTempo}
                  className="px-2.5 py-1 rounded-md bg-[#282a34] text-zinc-300 hover:text-white text-[11px]"
                >
                  Tap
                </button>
                <button
                  type="button"
                  onClick={onToggleMetronome}
                  className={`px-3 py-1 rounded-md text-xs font-medium transition ${
                    metronomeActive
                      ? 'bg-amber-400 text-zinc-950 font-semibold'
                      : 'bg-[#282a34] text-zinc-300'
                  }`}
                >
                  {metronomeActive ? 'On' : 'Off'}
                </button>
              </div>
            </div>
            <input
              type="range"
              min={40}
              max={200}
              step={1}
              value={bpm}
              onChange={(e) => onChangeBpm(parseInt(e.target.value, 10))}
              className="w-full accent-amber-400 h-1.5 bg-zinc-800 rounded-lg cursor-pointer"
            />
          </div>

          <div className="pt-2 border-t border-white/[0.08] flex items-center justify-between">
            <span className="text-[11px] text-zinc-400">
              Desktop: Z–M / Q–] · Space: Sustain
            </span>
            <button
              type="button"
              onClick={() => {
                onPanic();
                setOpenMenu(null);
              }}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-[#282a34] text-zinc-300 hover:text-white text-[11px]"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Silence</span>
            </button>
          </div>
        </div>
      )}

      {/* Demos & Saved Takes Popover */}
      {openMenu === 'library' && (
        <div
          ref={menuRef}
          className="absolute right-2.5 sm:right-4 top-13 sm:top-15 w-[min(340px,calc(100vw-20px))] max-h-[calc(100dvh-70px)] overflow-y-auto rounded-xl bg-[#1c1d24] border border-white/10 shadow-2xl p-4 space-y-3 z-50"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-white">Demos & Saved Takes</h2>
            <button
              type="button"
              onClick={() => setOpenMenu(null)}
              className="p-1.5 rounded-md text-zinc-400 hover:text-white hover:bg-white/[0.06]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="divide-y divide-white/[0.07]">
            {allTakes.map((take) => {
              const isPlaying = playingTakeId === take.id;
              return (
                <div
                  key={take.id}
                  className="py-2.5 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-zinc-100 truncate">
                      {take.title}
                    </div>
                    <div className="text-[11px] text-zinc-400 font-mono-tabular">
                      {take.voice} · {formatDuration(take.durationMs)}
                      {take.isBuiltIn ? ' · Studio Demo' : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {isPlaying ? (
                      <button
                        type="button"
                        onClick={onStopPlayback}
                        className="px-2.5 py-1.5 rounded-md bg-amber-400 text-zinc-950 text-xs font-semibold flex items-center gap-1"
                      >
                        <Square className="w-3 h-3 fill-current" />
                        <span>Stop</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          onPlayTake(take);
                          setOpenMenu(null);
                        }}
                        className="px-2.5 py-1.5 rounded-md bg-[#282a34] hover:bg-amber-400 hover:text-zinc-950 text-zinc-100 text-xs font-medium flex items-center gap-1 transition"
                      >
                        <Play className="w-3 h-3 fill-current" />
                        <span>Play</span>
                      </button>
                    )}
                    {!take.isBuiltIn && (
                      <button
                        type="button"
                        onClick={() => onDeleteTake(take.id)}
                        aria-label={`Delete ${take.title}`}
                        className="p-1.5 rounded-md text-zinc-400 hover:text-rose-400 hover:bg-white/[0.05]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </header>
  );
};
