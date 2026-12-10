export type KeyLabelMode = 'notes' | 'c-only' | 'solfege' | 'off';

export interface PianoKeyInfo {
  midi: number;
  noteName: string;
  shortName: string;
  solfegeName: string;
  octave: number;
  isBlack: boolean;
  whiteIndex: number; // 0..51 for white keys; preceding white key index for black keys
  blackOffset?: number; // subtle horizontal offset ratio for authentic piano geometry
}

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const SOLFEGE_NAMES = ['Do', 'Do#', 'Re', 'Re#', 'Mi', 'Fa', 'Fa#', 'Sol', 'Sol#', 'La', 'La#', 'Si'];
const BLACK_SET = new Set([1, 3, 6, 8, 10]);

// Slight acoustic keybed offsets so C#, D#, F#, G#, A# match grand piano spacing
const BLACK_OFFSETS: Record<number, number> = {
  1: -0.05, // C#
  3: 0.05,  // D#
  6: -0.06, // F#
  8: 0.0,   // G#
  10: 0.06, // A#
};

export const PIANO_KEYS_88: PianoKeyInfo[] = (() => {
  const keys: PianoKeyInfo[] = [];
  let whiteCounter = 0;

  for (let midi = 21; midi <= 108; midi++) {
    const pitchClass = midi % 12;
    const octave = Math.floor(midi / 12) - 1;
    const isBlack = BLACK_SET.has(pitchClass);
    const shortName = NOTE_NAMES[pitchClass];
    const solfegeName = SOLFEGE_NAMES[pitchClass];

    if (!isBlack) {
      keys.push({
        midi,
        noteName: `${shortName}${octave}`,
        shortName,
        solfegeName,
        octave,
        isBlack: false,
        whiteIndex: whiteCounter,
      });
      whiteCounter++;
    } else {
      keys.push({
        midi,
        noteName: `${shortName}${octave}`,
        shortName,
        solfegeName,
        octave,
        isBlack: true,
        whiteIndex: whiteCounter - 1,
        blackOffset: BLACK_OFFSETS[pitchClass] ?? 0,
      });
    }
  }
  return keys;
})();

export const WHITE_KEYS_COUNT = 52;
export const WHITE_KEYS = PIANO_KEYS_88.filter((k) => !k.isBlack);
export const BLACK_KEYS = PIANO_KEYS_88.filter((k) => k.isBlack);

export const MIDI_TO_KEY = new Map<number, PianoKeyInfo>(
  PIANO_KEYS_88.map((k) => [k.midi, k])
);

// QWERTY Keyboard mapping relative to base C octave (default C4 = midi 60)
// Lower manual: Z S X D C V G B H N J M (C to B)
// Upper manual: Q 2 W 3 E R 5 T 6 Y 7 U I 9 O 0 P [ = ]
export const KEYBOARD_OFFSET_MAP: Record<string, number> = {
  z: 0,
  s: 1,
  x: 2,
  d: 3,
  c: 4,
  v: 5,
  g: 6,
  b: 7,
  h: 8,
  n: 9,
  j: 10,
  m: 11,
  ',': 12,
  l: 13,
  '.': 14,
  ';': 15,
  '/': 16,
  q: 12,
  '2': 13,
  w: 14,
  '3': 15,
  e: 16,
  r: 17,
  '5': 18,
  t: 19,
  '6': 20,
  y: 21,
  '7': 22,
  u: 23,
  i: 24,
  '9': 25,
  o: 26,
  '0': 27,
  p: 28,
  '[': 29,
  '=': 30,
  ']': 31,
};

const CHORD_PATTERNS: Array<{ intervals: number[]; suffix: string }> = [
  { intervals: [0, 4, 7], suffix: 'Major' },
  { intervals: [0, 3, 7], suffix: 'Minor' },
  { intervals: [0, 4, 7, 11], suffix: 'Maj7' },
  { intervals: [0, 3, 7, 10], suffix: 'm7' },
  { intervals: [0, 4, 7, 10], suffix: '7' },
  { intervals: [0, 2, 7], suffix: 'sus2' },
  { intervals: [0, 5, 7], suffix: 'sus4' },
  { intervals: [0, 3, 6], suffix: 'dim' },
  { intervals: [0, 4, 8], suffix: 'aug' },
  { intervals: [0, 4, 7, 14], suffix: 'add9' },
  { intervals: [0, 2, 4, 7], suffix: 'add9' },
  { intervals: [0, 3, 7, 11], suffix: 'm(maj7)' },
  { intervals: [0, 3, 6, 10], suffix: 'm7b5' },
  { intervals: [0, 4, 7, 9], suffix: '6' },
  { intervals: [0, 3, 7, 9], suffix: 'm6' },
];

export function detectChord(activeMidis: number[]): string | null {
  if (activeMidis.length < 2) return null;
  const sorted = [...new Set(activeMidis)].sort((a, b) => a - b);
  const pitchClasses = [...new Set(sorted.map((m) => m % 12))];

  if (pitchClasses.length === 2) {
    const bass = NOTE_NAMES[sorted[0] % 12];
    const diff = (sorted[1] - sorted[0]) % 12;
    if (diff === 7) return `${bass}5`;
    return null;
  }

  // Test each pitch class as potential root (preferring lowest played bass note first)
  const bassPc = sorted[0] % 12;
  const candidates = [bassPc, ...pitchClasses.filter((pc) => pc !== bassPc)];

  for (const root of candidates) {
    const normalized = pitchClasses
      .map((pc) => (pc - root + 12) % 12)
      .sort((a, b) => a - b);

    for (const pattern of CHORD_PATTERNS) {
      const target = [...new Set(pattern.intervals.map((i) => i % 12))].sort((a, b) => a - b);
      if (
        normalized.length === target.length &&
        normalized.every((val, idx) => val === target[idx])
      ) {
        const rootName = NOTE_NAMES[root];
        if (root !== bassPc) {
          return `${rootName} ${pattern.suffix} / ${NOTE_NAMES[bassPc]}`;
        }
        return `${rootName} ${pattern.suffix}`;
      }
    }
  }

  return null;
}
