// Pure music theory. Scales are written as degrees ("1 b3 5") so every note gets its correct letter name.
export const mod = (n: number, m: number) => ((n % m) + m) % m
const LETTERS = 'CDEFGAB'
const NATURAL = [0, 2, 4, 5, 7, 9, 11]

/** The twelve tones in circle-of-fifths order. */
export const ROOTS = ['C', 'G', 'D', 'A', 'E', 'B', 'F♯', 'D♭', 'A♭', 'E♭', 'B♭', 'F']
const PLAIN = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B']

const accidental = (s: string) => [...s].reduce((a, c) => a + (c === '♯' || c === '#' ? 1 : c === '♭' || c === 'b' ? -1 : 0), 0)
export const pcOf = (name: string) => mod(NATURAL[LETTERS.indexOf(name[0])] + accidental(name.slice(1)), 12)
export const plainName = (midi: number) => PLAIN[mod(midi, 12)]
/** "A♭3" or "Ab3" to a MIDI number (C4 = 60). */
export const midi = (s: string) => {
  const oct = Number(s.at(-1))
  const name = s.slice(0, -1)
  return (oct + 1) * 12 + NATURAL[LETTERS.indexOf(name[0])] + accidental(name.slice(1))
}
export const freq = (m: number) => 440 * 2 ** ((m - 69) / 12)

export const semis = (deg: string) => {
  const n = Number(deg.replace(/[b#]/g, ''))
  return NATURAL[(n - 1) % 7] + 12 * Math.floor((n - 1) / 7) + accidental(deg)
}
export const spell = (root: string, deg: string) => {
  const n = Number(deg.replace(/[b#]/g, ''))
  const li = mod(LETTERS.indexOf(root[0]) + n - 1, 7)
  const diff = mod(pcOf(root) + semis(deg) - NATURAL[li] + 6, 12) - 6
  return LETTERS[li] + (diff > 0 ? '♯'.repeat(diff) : '♭'.repeat(-diff))
}
export const pretty = (deg: string) => deg.replace('b', '♭').replace('#', '♯')

export type Overlay = { root: string; degs: string[] }
export const overlay = (root: string, degs: string): Overlay => ({ root, degs: degs.split(' ') })
export const overlayMap = (o: Overlay | null) =>
  new Map((o?.degs ?? []).map((d) => [mod(pcOf(o!.root) + semis(d), 12), { deg: pretty(d), name: spell(o!.root, d) }]))

export type Entry = { id: string; name: string; degs: string; about: string }
export const INTERVALS: (Entry & { ratio: [number, number] })[] = [
  { id: 'm2', name: 'Minor 2nd', degs: '1 b2', ratio: [16, 15], about: 'One semitone, the smallest step here. The waves almost never line up, so it grinds.' },
  { id: 'M2', name: 'Major 2nd', degs: '1 2', ratio: [9, 8], about: 'Two semitones: a whole step. Most melodies walk in these.' },
  { id: 'm3', name: 'Minor 3rd', degs: '1 b3', ratio: [6, 5], about: 'Three semitones. This one note makes a chord minor.' },
  { id: 'M3', name: 'Major 3rd', degs: '1 3', ratio: [5, 4], about: 'Four semitones. This one note makes a chord major.' },
  { id: 'P4', name: 'Perfect 4th', degs: '1 4', ratio: [4, 3], about: 'Five semitones. Most neighbouring guitar strings are this far apart.' },
  { id: 'TT', name: 'Tritone', degs: '1 b5', ratio: [45, 32], about: 'Six semitones, exactly half an octave. Restless, and the engine inside every dominant 7th chord.' },
  { id: 'P5', name: 'Perfect 5th', degs: '1 5', ratio: [3, 2], about: 'Seven semitones. Three waves fit against two, so it sounds open and solid.' },
  { id: 'm6', name: 'Minor 6th', degs: '1 b6', ratio: [8, 5], about: 'Eight semitones: a major 3rd turned upside down.' },
  { id: 'M6', name: 'Major 6th', degs: '1 6', ratio: [5, 3], about: 'Nine semitones: a minor 3rd turned upside down.' },
  { id: 'm7', name: 'Minor 7th', degs: '1 b7', ratio: [9, 5], about: 'Ten semitones. The bluesy edge in a dominant 7th chord.' },
  { id: 'M7', name: 'Major 7th', degs: '1 7', ratio: [15, 8], about: 'Eleven semitones. One step short of home, so it leans upward.' },
  { id: 'P8', name: 'Octave', degs: '1 8', ratio: [2, 1], about: 'Twelve semitones. Exactly double the frequency, so we give it the same name.' },
]
export const SCALES: Entry[] = [
  { id: 'major', name: 'Major', degs: '1 2 3 4 5 6 7', about: 'Whole, whole, half, whole, whole, whole, half. The ruler everything else is measured against.' },
  { id: 'minor', name: 'Natural minor', degs: '1 2 b3 4 5 b6 b7', about: 'Major with a lowered 3rd, 6th and 7th.' },
  { id: 'harmonic', name: 'Harmonic minor', degs: '1 2 b3 4 5 b6 7', about: 'Natural minor with the 7th raised again, so it pulls hard back to the root.' },
  { id: 'melodic', name: 'Melodic minor', degs: '1 2 b3 4 5 6 7', about: 'A minor 3rd below, a major scale above. Classical players often use it only on the way up.' },
  { id: 'majpent', name: 'Major pentatonic', degs: '1 2 3 5 6', about: 'Major without its two half-step notes. With no clashes left, it is hard to play a wrong one.' },
  { id: 'minpent', name: 'Minor pentatonic', degs: '1 b3 4 5 b7', about: 'Five notes behind a huge share of rock and blues solos.' },
  { id: 'blues', name: 'Blues', degs: '1 b3 4 b5 5 b7', about: 'Minor pentatonic plus the ♭5, a passing note that wants to move.' },
]
export const MODES: Entry[] = [
  { id: 'ionian', name: 'Ionian', degs: '1 2 3 4 5 6 7', about: 'The major scale by its mode name. Bright and settled.' },
  { id: 'dorian', name: 'Dorian', degs: '1 2 b3 4 5 6 b7', about: 'Minor with a raised 6th. Cool rather than sad.' },
  { id: 'phrygian', name: 'Phrygian', degs: '1 b2 b3 4 5 b6 b7', about: 'Minor with a lowered 2nd. That half step above home gives it a dark, flamenco-like colour.' },
  { id: 'lydian', name: 'Lydian', degs: '1 2 3 #4 5 6 7', about: 'Major with a raised 4th. It floats, because nothing pulls down to the 3rd.' },
  { id: 'mixolydian', name: 'Mixolydian', degs: '1 2 3 4 5 6 b7', about: 'Major with a lowered 7th. The home of dominant grooves in blues, rock and funk.' },
  { id: 'aeolian', name: 'Aeolian', degs: '1 2 b3 4 5 b6 b7', about: 'Natural minor by its mode name.' },
  { id: 'locrian', name: 'Locrian', degs: '1 b2 b3 4 b5 b6 b7', about: 'Its 5th is lowered too, so even the home chord feels unstable.' },
]
export const ARPEGGIOS: Entry[] = [
  { id: 'maj', name: 'Major', degs: '1 3 5', about: 'Root, major 3rd, 5th. A chord played one note at a time.' },
  { id: 'min', name: 'Minor', degs: '1 b3 5', about: 'Lower the 3rd by one semitone and the whole mood changes.' },
  { id: 'dim', name: 'Diminished', degs: '1 b3 b5', about: 'Two minor 3rds stacked. Tense and ready to move.' },
  { id: 'aug', name: 'Augmented', degs: '1 3 #5', about: 'Two major 3rds stacked. On the ring it is a perfect triangle, with no obvious home.' },
  { id: 'maj7', name: 'Major 7th', degs: '1 3 5 7', about: 'Major with a soft, unresolved top.' },
  { id: 'dom7', name: 'Dominant 7th', degs: '1 3 5 b7', about: 'The 3rd and ♭7 are a tritone apart, which pushes the chord onward.' },
  { id: 'min7', name: 'Minor 7th', degs: '1 b3 5 b7', about: 'Smooth and unhurried. Common in soul, jazz and house.' },
  { id: 'm7b5', name: 'Half-diminished', degs: '1 b3 b5 b7', about: 'The chord built on the 7th step of a major scale.' },
]
/** The major key that shares all its notes with this mode. */
export const modeParent = (root: string, modeId: string) => {
  const i = MODES.findIndex((m) => m.id === modeId)
  return { name: ROOTS.find((r) => pcOf(r) === mod(pcOf(root) - NATURAL[i], 12))!, step: i + 1 }
}

/** One colour per tone, ordered by fifths: closely related tones get neighbouring hues. */
const hue = (pc: number) => mod(pc * 7, 12) * 30 + 85
const oklch = (l: number, c: number, h: number) => {
  const a = c * Math.cos((h * Math.PI) / 180), b = c * Math.sin((h * Math.PI) / 180)
  const L = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const M = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const S = (l - 0.0894841775 * a - 1.291485548 * b) ** 3
  const rgb = [
    4.0767416621 * L - 3.3077115913 * M + 0.2309699292 * S,
    -1.2684380046 * L + 2.6097574011 * M - 0.3413193965 * S,
    -0.0041960863 * L - 0.7034186147 * M + 1.707614701 * S,
  ]
  return '#' + rgb.map((v) => {
    const x = Math.min(1, Math.max(0, v))
    return Math.round(255 * (x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055)).toString(16).padStart(2, '0')
  }).join('')
}
const TONE = Array.from({ length: 12 }, (_, pc) => oklch(0.8, 0.13, hue(pc)))
export const toneColor = (m: number) => TONE[mod(m, 12)]

// ---- Timing ----
/** Nearest grid step to a position measured in steps. Odd steps are delayed by `swing` (a fraction of a step). */
export const nearestStep = (raw: number, swing = 0) => {
  const at = (s: number) => s + (mod(s, 2) === 1 ? swing : 0)
  const r = Math.round(raw) + 0 // + 0 turns -0 into 0
  const step = [r - 1, r, r + 1].reduce((a, b) => (Math.abs(raw - at(b)) < Math.abs(raw - at(a)) ? b : a))
  return { step, off: raw - at(step) }
}
/** Did the last loop contain at least 80% of the pattern, with few stray hits? */
export const loopScore = (hits: { step: number; ok: boolean }[], now: number, len: number, want: number) => {
  const recent = hits.filter((h) => h.step > now - len)
  const got = new Set(recent.filter((h) => h.ok).map((h) => mod(h.step, len))).size
  const stray = recent.filter((h) => !h.ok).length
  return { got, stray, pass: got >= Math.ceil(want * 0.8) && stray <= Math.max(1, Math.floor(want * 0.25)) }
}
export const timingWords = (offs: number[]) => {
  if (offs.length < 4) return 'Play a few more notes and I can read your timing.'
  const ms = Math.round((offs.reduce((a, b) => a + b, 0) / offs.length) * 1000)
  const spread = Math.sqrt(offs.reduce((a, b) => a + (b * 1000 - ms) ** 2, 0) / offs.length)
  if (Math.abs(ms) > 25) return ms < 0 ? `You're landing about ${-ms} ms ahead of the beat. Relax into it.` : `You're landing about ${ms} ms behind the beat. Lean forward a little.`
  return spread > 38 ? 'On the beat on average, but uneven. Try fewer notes.' : 'Locked in with the band.'
}
