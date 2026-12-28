import type { Inst, PlaceId } from './store.ts'
export type Place = {
  id: PlaceId; name: string; blurb: string; color: string; bg: string; at: [number, number]
  insts: Inst[]; scale: [string, string]; jamTip: string
}
export const PLACES: Place[] = [
  { id: 'observatory', name: 'Tone Observatory', blurb: 'Tones, and how they relate', color: '#e8b54d', bg: '#0f2c33', at: [0.27, 0.36],
    insts: ['piano', 'guitar'], scale: ['C', '1 2 3 4 5 6 7'], jamTip: 'The band holds the root you choose. Pick a mode in Play, then come back and hear how it colours the same drone.' },
  { id: 'blues', name: 'Blues Bar', blurb: 'Bends, blue notes, 12 bars', color: '#f08a5b', bg: '#2a1318', at: [0.7, 0.27],
    insts: ['guitar', 'piano'], scale: ['A', '1 b3 4 b5 5 b7'], jamTip: 'Every lit note works over the whole form. Leave gaps, as if you were talking.' },
  { id: 'havana', name: 'Havana Street', blurb: 'Clave and syncopation', color: '#5fc9b4', bg: '#143a4a', at: [0.31, 0.74],
    insts: ['congas', 'bass'], scale: ['C', '1 2 3 4 5 6 7'], jamTip: 'Listen for the wooden clave first. Fit around it, not on top of it.' },
  { id: 'house', name: 'House Club', blurb: 'Groove, swing, filters', color: '#d08be8', bg: '#1f1838', at: [0.76, 0.7],
    insts: ['drums', 'synth'], scale: ['A', '1 b3 4 5 b7'], jamTip: 'Change one thing, then let it loop. House rewards patience.' },
]
export const placeOf = (id: string) => PLACES.find((p) => p.id === id)
export const INST_NAME: Record<Inst, string> = { piano: 'Piano', guitar: 'Guitar', bass: 'Bass', congas: 'Congas', drums: 'Drum machine', synth: 'Synth' }
