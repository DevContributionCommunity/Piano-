import { PianoVoiceId } from '../audio/pianoEngine';

export interface RecordedEvent {
  timeMs: number;
  type: 'noteOn' | 'noteOff' | 'sustain';
  midi?: number;
  velocity?: number;
  sustain?: boolean;
}

export interface SavedTake {
  id: string;
  title: string;
  durationMs: number;
  voice: PianoVoiceId;
  createdAt: number;
  events: RecordedEvent[];
  isBuiltIn?: boolean;
}

const STORAGE_KEY = 'atelier88_saved_takes_v1';

// Built-in studio demo phrases so users can audition the acoustic engine immediately
export const BUILT_IN_DEMOS: SavedTake[] = [
  {
    id: 'demo-prelude-c',
    title: 'Prelude Arpeggio in C',
    durationMs: 6400,
    voice: 'grand',
    createdAt: 0,
    isBuiltIn: true,
    events: (() => {
      const evs: RecordedEvent[] = [{ timeMs: 0, type: 'sustain', sustain: true }];
      const bars = [
        [48, 52, 55, 60, 64, 55, 60, 64], // C
        [48, 50, 57, 62, 65, 57, 62, 65], // Dm7/C
        [47, 50, 55, 62, 65, 55, 62, 65], // G7/B
        [48, 52, 55, 60, 64, 55, 60, 64], // C
      ];
      let t = 80;
      bars.forEach((bar, bIdx) => {
        if (bIdx > 0) {
          evs.push({ timeMs: t - 20, type: 'sustain', sustain: false });
          evs.push({ timeMs: t, type: 'sustain', sustain: true });
        }
        const seq = [...bar, ...bar];
        seq.forEach((midi, idx) => {
          const vel = idx === 0 ? 0.72 : idx === 3 || idx === 4 ? 0.62 : 0.52;
          evs.push({ timeMs: t, type: 'noteOn', midi, velocity: vel });
          evs.push({ timeMs: t + 180, type: 'noteOff', midi });
          t += 185;
        });
      });
      evs.push({ timeMs: t + 120, type: 'noteOn', midi: 48, velocity: 0.75 });
      evs.push({ timeMs: t + 140, type: 'noteOn', midi: 60, velocity: 0.72 });
      evs.push({ timeMs: t + 150, type: 'noteOn', midi: 64, velocity: 0.68 });
      evs.push({ timeMs: t + 165, type: 'noteOn', midi: 67, velocity: 0.66 });
      evs.push({ timeMs: t + 1100, type: 'sustain', sustain: false });
      return evs;
    })(),
  },
  {
    id: 'demo-felt-nocturne',
    title: 'Midnight Felt Sketch',
    durationMs: 6800,
    voice: 'felt',
    createdAt: 0,
    isBuiltIn: true,
    events: (() => {
      const notes: Array<[number, number, number, number]> = [
        // [timeMs, midi, dur, vel]
        [60, 45, 1600, 0.56],
        [90, 52, 1500, 0.45],
        [120, 57, 1400, 0.5],
        [520, 64, 900, 0.62],
        [1050, 62, 600, 0.54],
        [1420, 60, 900, 0.58],
        [1850, 41, 1700, 0.55],
        [1880, 48, 1600, 0.46],
        [1910, 57, 1500, 0.52],
        [2350, 65, 850, 0.64],
        [2850, 64, 650, 0.55],
        [3250, 62, 850, 0.56],
        [3700, 43, 1650, 0.58],
        [3730, 50, 1550, 0.48],
        [3760, 59, 1450, 0.52],
        [4200, 67, 1000, 0.65],
        [4850, 64, 700, 0.54],
        [5250, 48, 1400, 0.6],
        [5280, 55, 1350, 0.5],
        [5310, 60, 1300, 0.58],
        [5340, 64, 1250, 0.56],
      ];
      const evs: RecordedEvent[] = [{ timeMs: 0, type: 'sustain', sustain: true }];
      for (const [timeMs, midi, dur, velocity] of notes) {
        evs.push({ timeMs, type: 'noteOn', midi, velocity });
        evs.push({ timeMs: timeMs + dur, type: 'noteOff', midi });
      }
      evs.push({ timeMs: 6650, type: 'sustain', sustain: false });
      return evs.sort((a, b) => a.timeMs - b.timeMs);
    })(),
  },
  {
    id: 'demo-rhodes-neo',
    title: 'Warm Tine ii–V–I',
    durationMs: 5200,
    voice: 'rhodes',
    createdAt: 0,
    isBuiltIn: true,
    events: (() => {
      const chords: Array<{ t: number; notes: number[]; dur: number }> = [
        { t: 80, notes: [50, 57, 60, 64, 65], dur: 1150 },   // Dm9
        { t: 1350, notes: [43, 53, 59, 62, 64], dur: 1150 }, // G13
        { t: 2650, notes: [48, 55, 59, 62, 64], dur: 2100 }, // Cmaj9
      ];
      const evs: RecordedEvent[] = [{ timeMs: 0, type: 'sustain', sustain: true }];
      chords.forEach((c) => {
        c.notes.forEach((midi, idx) => {
          const strum = idx * 24;
          evs.push({ timeMs: c.t + strum, type: 'noteOn', midi, velocity: 0.64 });
          evs.push({ timeMs: c.t + c.dur, type: 'noteOff', midi });
        });
      });
      evs.push({ timeMs: 4950, type: 'sustain', sustain: false });
      return evs.sort((a, b) => a.timeMs - b.timeMs);
    })(),
  },
];

export function loadSavedTakes(): SavedTake[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveUserTake(take: SavedTake): SavedTake[] {
  const existing = loadSavedTakes();
  const next = [take, ...existing].slice(0, 12);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
  return next;
}

export function deleteUserTake(id: string): SavedTake[] {
  const existing = loadSavedTakes();
  const next = existing.filter((t) => t.id !== id);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore
  }
  return next;
}
