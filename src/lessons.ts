import type { Grid, Inst, Note, PlaceId } from './store.ts'
import { midi } from './theory.ts'

export type Task =
  | { t: 'seq'; notes: number[]; any?: boolean }
  | { t: 'free'; count: number }
  | { t: 'ear'; root: number; choices: [string, number][] }
  | { t: 'rhythm'; pattern: Record<number, Note>; len: number; anySound?: boolean }
  | { t: 'bend'; cents: number }
  | { t: 'grid'; want: Grid }
  | { t: 'swing'; min: number }
  | { t: 'knob'; k: 'cutoff' | 'res' | 'attack' | 'release'; over?: number; under?: number }
export type Step = {
  say: string
  show?: [root: string, degs: string]
  hear?: { notes: (Note | Note[])[]; gap?: number }
  band?: boolean
  grid?: Grid
  fifths?: boolean
  task?: Task
}
export type Lesson = { id: string; place: PlaceId; inst: Inst; title: string; steps: Step[] }

const n = (s: string) => s.split(' ').map(midi)
const beats = (steps: number[], note: Note) => Object.fromEntries(steps.map((s) => [s, note]))
const ALL = '1 b2 2 b3 3 4 b5 5 b6 6 b7 7'
const MAJ = '1 2 3 4 5 6 7', BLUE = '1 b3 4 b5 5 b7'

export const LESSONS: Lesson[] = [
  // ---- Observatory ----
  { id: 'tones', place: 'observatory', inst: 'piano', title: 'Twelve tones, and then they repeat', steps: [
    { say: 'All of this music is built from twelve tones. Each has its own colour here, on every instrument.', show: ['C', ALL], hear: { notes: n('C4 Db4 D4 Eb4 E4 F4 Gb4 G4 Ab4 A4 Bb4 B4 C5'), gap: 0.22 } },
    { say: 'The thirteenth is the first again, vibrating exactly twice as fast. That distance is an octave. Play any C, then a different C.', show: ['C', '1'], hear: { notes: n('C4 C5'), gap: 0.7 }, task: { t: 'seq', notes: n('C4 C5') } },
    { say: 'One key or one fret is a semitone. Two is a whole tone. Play C, C♯, D and hear two equal steps.', show: ['C', '1 #1 2'], hear: { notes: n('C4 C#4 D4'), gap: 0.5 }, task: { t: 'seq', notes: n('C4 C#4 D4') } },
  ] },
  { id: 'intervals', place: 'observatory', inst: 'piano', title: 'How two tones relate', steps: [
    { say: 'An interval is the distance between two tones. C to G is a perfect 5th: seven semitones. Three waves of G fit two of C, so they agree.', show: ['C', '1 5'], hear: { notes: [...n('C4 G4'), n('C4 G4')], gap: 0.7 }, task: { t: 'seq', notes: n('C4 G4') } },
    { say: 'Now the tritone, C to G♭. It is only one semitone smaller, yet the waves hardly ever line up.', show: ['C', '1 b5'], hear: { notes: [...n('C4 Gb4'), n('C4 Gb4')], gap: 0.7 }, task: { t: 'seq', notes: n('C4 Gb4') } },
    { say: 'The 3rd decides the mood. Play C, E, then C, E♭: major, then minor.', show: ['C', '1 b3 3'], hear: { notes: [n('C4 E4 G4'), n('C4 Eb4 G4')], gap: 1.1 }, task: { t: 'seq', notes: n('C4 E4 C4 Eb4') } },
    { say: 'Trust your ears. Which interval is this?', task: { t: 'ear', root: 60, choices: [['Perfect 5th', 7], ['Major 3rd', 4], ['Tritone', 6]] } },
  ] },
  { id: 'fifths', place: 'observatory', inst: 'guitar', title: 'The circle of fifths', steps: [
    { say: 'The ring now steps by 5ths instead of semitones. Neighbours share almost all their notes, which is why their colours are close too.', show: ['C', ALL], fifths: true, hear: { notes: n('C3 G3 D3 A3 E3 B3'), gap: 0.4 } },
    { say: 'The C major scale is seven neighbours in a row on this ring. Play five of its notes anywhere on the neck.', show: ['C', MAJ], fifths: true, task: { t: 'free', count: 5 } },
    { say: 'Slide the shape one place round and you get G major. Only one note changed: F became F♯. Play G, F♯, G.', show: ['G', MAJ], fifths: true, task: { t: 'seq', notes: n('G3 F#3 G3') } },
  ] },
  { id: 'scales', place: 'observatory', inst: 'piano', title: 'Scales: choosing your notes', steps: [
    { say: 'A scale is a choice of tones and a home to return to. Major goes whole, whole, half, whole, whole, whole, half.', show: ['C', MAJ], hear: { notes: n('C4 D4 E4 F4 G4 A4 B4 C5'), gap: 0.3 }, task: { t: 'seq', notes: n('C4 D4 E4 F4 G4 A4 B4 C5') } },
    { say: 'Lower the 3rd, 6th and 7th and you have natural minor. Play up the first five notes.', show: ['C', '1 2 b3 4 5 b6 b7'], hear: { notes: n('C4 D4 Eb4 F4 G4 Ab4 Bb4 C5'), gap: 0.3 }, task: { t: 'seq', notes: n('C4 D4 Eb4 F4 G4') } },
    { say: 'Take out the half steps and five notes remain: the pentatonic. Nothing clashes, so improvise eight notes.', show: ['C', '1 2 3 5 6'], band: true, task: { t: 'free', count: 8 } },
  ] },
  { id: 'modes', place: 'observatory', inst: 'piano', title: 'Modes: same notes, new home', steps: [
    { say: 'Here are the white keys starting on C. That is Ionian, the major scale.', show: ['C', MAJ], hear: { notes: n('C4 D4 E4 F4 G4 A4 B4 C5'), gap: 0.26 } },
    { say: 'Keep the same keys but call D home. This is Dorian. The notes match; the gaps now fall in different places.', show: ['D', '1 2 b3 4 5 6 b7'], hear: { notes: n('D4 E4 F4 G4 A4 B4 C5 D5'), gap: 0.26 }, task: { t: 'seq', notes: n('D4 E4 F4 G4 A4') } },
    { say: 'To compare modes fairly, keep one root. C Lydian is C major with one note raised: F♯. Find it and let it float.', show: ['C', '1 2 3 #4 5 6 7'], hear: { notes: n('C4 E4 F#4 G4'), gap: 0.45 }, task: { t: 'seq', notes: n('F#4 G4') } },
    { say: 'C Mixolydian lowers the 7th to B♭. Play eight notes over the drone and visit that B♭ often.', show: ['C', '1 2 3 4 5 6 b7'], band: true, task: { t: 'free', count: 8 } },
  ] },
  { id: 'arpeggios', place: 'observatory', inst: 'guitar', title: 'Arpeggios: chords unrolled', steps: [
    { say: 'Take every other note of a scale and you get a chord: 1, 3, 5. Play them one at a time and it is an arpeggio.', show: ['G', '1 3 5'], hear: { notes: [...n('G2 B2 D3 G3 B3'), n('G2 B2 D3 G3 B3')], gap: 0.28 }, task: { t: 'seq', notes: n('G2 B2 D3 G3') } },
    { say: 'Lower the 3rd for minor. On the ring, the triangle tips over.', show: ['G', '1 b3 5'], hear: { notes: n('G2 Bb2 D3 G3'), gap: 0.28 }, task: { t: 'seq', notes: n('G2 Bb2 D3 G3') } },
    { say: 'Add the ♭7 for a dominant 7th. Its 3rd and 7th are a tritone apart, so it wants to move on.', show: ['G', '1 3 5 b7'], hear: { notes: [...n('G2 B2 D3 F3'), n('G2 B2 D3 F3'), n('C3 E3 G3 C4')], gap: 0.4 }, task: { t: 'seq', notes: n('G2 B2 D3 F3') } },
    { say: 'Can you hear the 3rd alone? The chord you hear is:', task: { t: 'ear', root: 55, choices: [['Major 3rd', 4], ['Minor 3rd', 3]] } },
  ] },
  // ---- Blues guitar ----
  { id: 'box', place: 'blues', inst: 'guitar', title: 'Five notes that always work', steps: [
    { say: 'A minor pentatonic: A, C, D, E, G. Around the 5th fret it falls neatly under the hand.', show: ['A', '1 b3 4 5 b7'], hear: { notes: n('A2 C3 D3 E3 G3 A3'), gap: 0.28 }, task: { t: 'seq', notes: n('A2 C3 D3 E3 G3 A3') } },
    { say: 'The same shape fits over all three chords. Play eight notes with the band.', show: ['A', '1 b3 4 5 b7'], band: true, task: { t: 'free', count: 8 } },
  ] },
  { id: 'bends', place: 'blues', inst: 'guitar', title: 'Bending into a note', steps: [
    { say: 'Pushing a string sideways tightens it, and the pitch climbs. Hold any note and drag across the string, or hold a letter key and press the up arrow.', show: ['A', BLUE], task: { t: 'bend', cents: 80 } },
    { say: 'Now a full whole-step bend. Hold D and push until it sounds like E. The meter shows how far you are.', show: ['A', '4'], hear: { notes: n('D4 E4'), gap: 0.6 }, task: { t: 'bend', cents: 180 } },
  ] },
  { id: 'answer', place: 'blues', inst: 'guitar', title: 'Call and response', steps: [
    { say: 'Blues phrases talk to each other. Listen to the call, then play it back.', show: ['A', BLUE], hear: { notes: n('A3 C4 D4 C4 A3'), gap: 0.26 }, task: { t: 'seq', notes: n('A3 C4 D4 C4 A3') } },
    { say: 'The answer often ends at home. Play this one back.', show: ['A', BLUE], hear: { notes: n('E4 D4 C4 A3'), gap: 0.3 }, task: { t: 'seq', notes: n('E4 D4 C4 A3') } },
    { say: 'Your turn to answer. Play six notes, stop, and listen to the gap you left.', show: ['A', BLUE], band: true, task: { t: 'free', count: 6 } },
  ] },
  // ---- Blues piano ----
  { id: 'blue-note', place: 'blues', inst: 'piano', title: 'The blue note', steps: [
    { say: 'Between D and E sits E♭, the ♭5 of A. Held, it grates. Passing through, it is the sound of the blues.', show: ['A', BLUE], hear: { notes: n('D4 Eb4 E4 A4'), gap: 0.24 }, task: { t: 'seq', notes: n('D4 Eb4 E4') } },
    { say: 'Now crush C into C♯: the minor 3rd leaning on the major 3rd.', show: ['A', '1 b3 3 5'], hear: { notes: [...n('C4 C#4'), n('E4 A4')], gap: 0.16 }, task: { t: 'seq', notes: n('C4 C#4 E4') } },
  ] },
  { id: 'twelve', place: 'blues', inst: 'piano', title: 'Twelve bars, three chords', steps: [
    { say: 'The form is four bars of A7, two of D7, two of A7, then E7, D7, A7, E7. Start with the home chord. Play A, C♯, E, G in any order.', show: ['A', '1 3 5 b7'], hear: { notes: [n('A3 C#4 E4 G4')] }, task: { t: 'seq', notes: n('A3 C#4 E4 G4'), any: true } },
    { say: 'D7 is the change you feel in bar five. Any order: D, F♯, A, C.', show: ['D', '1 3 5 b7'], hear: { notes: [n('D4 F#4 A4 C5')] }, task: { t: 'seq', notes: n('D4 F#4 A4 C5'), any: true } },
    { say: 'E7 creates the pull back home. Any order: E, G♯, B, D.', show: ['E', '1 3 5 b7'], hear: { notes: [n('E4 G#4 B4 D5'), n('A3 C#4 E4 A4')], gap: 1 }, task: { t: 'seq', notes: n('E4 G#4 B4 D5'), any: true } },
  ] },
  { id: 'shuffle', place: 'blues', inst: 'piano', title: 'The shuffle feel', steps: [
    { say: 'Each beat splits into three, and you play the first and the last: long, short, long, short. Play any note on the marked steps.', show: ['A', BLUE], band: true, task: { t: 'rhythm', len: 12, pattern: beats([0, 2, 3, 5, 6, 8, 9, 11], midi('A4')), anySound: true } },
    { say: 'Leave the first beat empty and the groove opens up. Play just these.', show: ['A', BLUE], band: true, task: { t: 'rhythm', len: 12, pattern: beats([3, 5, 9, 11], midi('A4')), anySound: true } },
  ] },
  // ---- Congas ----
  { id: 'clave', place: 'havana', inst: 'congas', title: 'Clave: the key to everything', steps: [
    { say: 'Five strokes hold this music together: three, then two. Clap along on any drum, on the marked steps.', band: true, task: { t: 'rhythm', len: 16, pattern: beats([0, 3, 6, 10, 12], 'open'), anySound: true } },
    { say: 'Notice how the second stroke falls between the beats. Now play only the "three" side and rest through the "two".', band: true, task: { t: 'rhythm', len: 16, pattern: beats([0, 3, 6], 'open'), anySound: true } },
  ] },
  { id: 'strokes', place: 'havana', inst: 'congas', title: 'Four sounds from one drum', steps: [
    { say: 'The middle of the skin gives a deep, short bass tone. The ring around it gives the singing open tone. The rim gives a slap. The big drum is the tumba.', hear: { notes: ['heel', 'open', 'slap', 'tumba'], gap: 0.5 } },
    { say: 'Slap on beat two only. This is the backbone.', band: true, task: { t: 'rhythm', len: 8, pattern: { 2: 'slap' } } },
  ] },
  { id: 'tumbao', place: 'havana', inst: 'congas', title: 'The tumbao', steps: [
    { say: 'Keep the slap and add two open tones at the end of the bar. They lift you into the next one.', band: true, task: { t: 'rhythm', len: 8, pattern: { 2: 'slap', 6: 'open', 7: 'open' } } },
    { say: 'Answer on the tumba every second bar. You are now playing a full part.', band: true, task: { t: 'rhythm', len: 16, pattern: { 2: 'slap', 6: 'open', 7: 'open', 10: 'slap', 11: 'tumba', 14: 'open', 15: 'open' } } },
  ] },
  // ---- Bass ----
  { id: 'missing-one', place: 'havana', inst: 'bass', title: 'Leaving out the one', steps: [
    { say: 'Most bass lines land on beat one. This one avoids it and plays just before beats three and one. Any note, marked steps.', show: ['C', '1 5'], band: true, task: { t: 'rhythm', len: 8, pattern: beats([3, 6], midi('C2')), anySound: true } },
  ] },
  { id: 'root-five', place: 'havana', inst: 'bass', title: 'Root and fifth', steps: [
    { say: 'Two notes are enough: the 5th, then the root. Over C, play G then C.', show: ['C', '1 5'], hear: { notes: n('G1 C2 G1 C2'), gap: 0.5 }, task: { t: 'seq', notes: n('G1 C2') } },
    { say: 'Over F it is C then F. The shape under your hand stays the same.', show: ['F', '1 5'], hear: { notes: n('C2 F2'), gap: 0.5 }, task: { t: 'seq', notes: n('C2 F2') } },
    { say: 'And over G, D then G.', show: ['G', '1 5'], hear: { notes: n('D2 G2'), gap: 0.5 }, task: { t: 'seq', notes: n('D2 G2') } },
  ] },
  { id: 'anticipate', place: 'havana', inst: 'bass', title: 'Arriving early', steps: [
    { say: 'The last note of each bar already belongs to the next chord, so harmony arrives before the beat. Hear G lead into C, C into F.', show: ['C', MAJ], hear: { notes: n('G1 C2 C2 F2 D2 G2 C2 F2'), gap: 0.42 } },
    { say: 'Try it with the band: marked steps, any lit note. Watch the chord name and aim for its root.', show: ['C', MAJ], band: true, task: { t: 'rhythm', len: 8, pattern: beats([3, 6], midi('C2')), anySound: true } },
  ] },
  // ---- Drum machine ----
  { id: 'four-floor', place: 'house', inst: 'drums', title: 'Four on the floor', steps: [
    { say: 'Sixteen steps make one bar. Put a kick on every beat: steps 1, 5, 9 and 13.', band: true, grid: {}, task: { t: 'grid', want: { kick: [0, 4, 8, 12] } } },
    { say: 'Add claps on beats two and four: steps 5 and 13.', band: true, task: { t: 'grid', want: { clap: [4, 12] } } },
  ] },
  { id: 'offbeat', place: 'house', inst: 'drums', title: 'The offbeat hat', steps: [
    { say: 'Open hats go exactly halfway between the kicks: steps 3, 7, 11 and 15. Listen to the floor start to bounce.', band: true, grid: { kick: [0, 4, 8, 12], clap: [4, 12] }, task: { t: 'grid', want: { open: [2, 6, 10, 14] } } },
    { say: 'Now take the kick away for a moment. Clear all four, and feel how much it was holding up.', band: true, task: { t: 'grid', want: { kick: [] } } },
  ] },
  { id: 'swing', place: 'house', inst: 'drums', title: 'Swing', steps: [
    { say: 'Swing delays every second step by a hair. Straight feels like a machine; swung feels like a person. Raise it past 25%.', band: true, grid: { kick: [0, 4, 8, 12], clap: [4, 12], hat: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15] }, task: { t: 'swing', min: 0.25 } },
  ] },
  // ---- Synth ----
  { id: 'filter', place: 'house', inst: 'synth', title: 'Filters: sculpting by removal', steps: [
    { say: 'A saw wave contains every harmonic. The filter takes the high ones away. Hold a note, then pull the cutoff below 500 Hz.', show: ['A', '1 b3 5 b7'], task: { t: 'knob', k: 'cutoff', under: 500 } },
    { say: 'Resonance boosts the edge of the filter until it whistles. Push it above 12, then sweep the cutoff.', show: ['A', '1 b3 5 b7'], task: { t: 'knob', k: 'res', over: 12 } },
  ] },
  { id: 'envelope', place: 'house', inst: 'synth', title: 'Shaping a note in time', steps: [
    { say: 'Attack is how long a note takes to arrive. Raise it above half a second and a stab becomes a pad.', show: ['A', '1 b3 5 b7'], task: { t: 'knob', k: 'attack', over: 0.5 } },
    { say: 'Release is how long it lingers. Raise it above one second and the notes melt together.', show: ['A', '1 b3 5 b7'], task: { t: 'knob', k: 'release', over: 1 } },
  ] },
  { id: 'stabs', place: 'house', inst: 'synth', title: 'The house stab', steps: [
    { say: 'House loves minor 7th chords. Play A, C, E, G in any order.', show: ['A', '1 b3 5 b7'], hear: { notes: [n('A3 C4 E4 G4'), n('A3 C4 E4 G4')], gap: 0.4 }, task: { t: 'seq', notes: n('A3 C4 E4 G4'), any: true } },
    { say: 'The rhythm does the rest. Any lit note, on the marked steps.', show: ['A', '1 b3 4 5 b7'], band: true, task: { t: 'rhythm', len: 16, pattern: beats([0, 3, 6, 10], midi('A3')), anySound: true } },
  ] },
]
