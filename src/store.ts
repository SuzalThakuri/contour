import { useSyncExternalStore } from 'react'
import type { Overlay } from './theory.ts'

export type PlaceId = 'observatory' | 'blues' | 'havana' | 'house'
export type Inst = 'piano' | 'guitar' | 'bass' | 'congas' | 'drums' | 'synth'
export type Note = number | string
export type Layer = 'play' | 'see' | 'learn' | 'jam'
export type Grid = Record<string, number[]>

export const PADS = ['kick', 'clap', 'hat', 'open', 'rim', 'bell']
export const HOUSE_GRID: Grid = { kick: [0, 4, 8, 12], clap: [4, 12], hat: [0, 3, 6, 7, 11, 14], open: [2, 6, 10, 14], rim: [], bell: [] }

const load = <T,>(k: string, d: T): T => {
  try { return JSON.parse(localStorage.getItem('contour.' + k) ?? 'null') ?? d } catch { return d }
}
export type State = {
  overlay: Overlay | null
  chord: string
  done: string[]
  offsetMs: number
  swing: number
  tempo: number
  grid: Grid
  synth: { cutoff: number; res: number; attack: number; release: number; wave: OscillatorType }
  ringFifths: boolean
  octave: number
}
let state: State = {
  overlay: null, chord: '', done: load('done', []), offsetMs: load('offsetMs', 0), swing: 0, tempo: 1, grid: HOUSE_GRID,
  synth: { cutoff: 1800, res: 4, attack: 0.01, release: 0.25, wave: 'sawtooth' }, ringFifths: false, octave: 0,
}
const subs = new Set<() => void>()
export const get = () => state
export const set = (p: Partial<State>) => {
  state = { ...state, ...p }
  try {
    if (p.done) localStorage.setItem('contour.done', JSON.stringify(p.done))
    if (p.offsetMs !== undefined) localStorage.setItem('contour.offsetMs', String(p.offsetMs))
  } catch { /* private mode: progress lasts for this visit only */ }
  subs.forEach((f) => f())
}
export const useStore = <T,>(sel: (s: State) => T) =>
  useSyncExternalStore((f) => (subs.add(f), () => subs.delete(f)), () => sel(state))
export const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
