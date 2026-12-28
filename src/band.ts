import { get, set, type Inst, type Note, type PlaceId } from './store.ts'
import { buses, ctx, light, voice } from './sound.ts'
import { midi, mod, nearestStep, overlay, pcOf, semis } from './theory.ts'

type Ev = [inst: Inst | 'perc', note: Note, vel?: number, len?: number]
export type Chord = { name: string; root: string; degs: string }
type Groove = {
  steps: number // per bar
  bars: number
  dur: number // seconds per step
  chord: (bar: number) => Chord
  play: (step: number, bar: number, c: Chord, next: Chord) => Ev[]
}
const ch = (name: string, root: string, degs: string): Chord => ({ name, root, degs })
/** The note `deg` above a root, placed at or above `from`. */
const near = (c: Chord, deg: string, from: number) => from + mod(pcOf(c.root) + semis(deg) - from, 12)

const A7 = ch('A7', 'A', '1 3 5 b7'), D7 = ch('D7', 'D', '1 3 5 b7'), E7 = ch('E7', 'E', '1 3 5 b7')
const BLUES = [A7, A7, A7, A7, D7, D7, A7, A7, E7, D7, A7, E7]
const SON = [ch('C', 'C', '1 3 5'), ch('F', 'F', '1 3 5'), ch('G7', 'G', '1 3 5 b7'), ch('F', 'F', '1 3 5')]
const HOUSE = [ch('Am7', 'A', '1 b3 5 b7'), ch('Fmaj7', 'F', '1 3 5 7'), ch('Dm7', 'D', '1 b3 5 b7'), ch('Em7', 'E', '1 b3 5 b7')]

export const CLAVE = [0, 3, 6, 10, 12]
export const TUMBAO: Record<number, Note> = { 0: 'heel', 1: 'toe', 2: 'slap', 3: 'toe', 4: 'heel', 5: 'toe', 6: 'open', 7: 'open' }

export const GROOVES: Record<PlaceId, Groove> = {
  observatory: {
    steps: 8, bars: 2, dur: 0.36,
    chord: () => {
      const o = get().overlay ?? overlay('C', '1 2 3 4 5 6 7')
      return { name: o.root, root: o.root, degs: o.degs.join(' ') }
    },
    play: (s, bar, c) => {
      const low = near(c, '1', 40), degs = c.degs.split(' ')
      const out: Ev[] = []
      if (s === 0) out.push(['bass', low, 0.6, 2.6], ['piano', low + 12, 0.3, 2.6])
      if (s === 4) out.push(['bass', near(c, degs.find((d) => /5/.test(d)) ?? '1', 40), 0.4, 1.3])
      if (s % 2 === 1) out.push([bar ? 'piano' : 'guitar', near(c, degs[(s + bar * 2) % degs.length], 60), 0.26, 0.9])
      return out
    },
  },
  blues: {
    steps: 12, bars: 12, dur: 60 / 100 / 3, chord: (b) => BLUES[b],
    play: (s, _b, c, next) => {
      const out: Ev[] = []
      if (s % 3 === 0) out.push(['perc', 'ride', 0.7])
      if (s === 5 || s === 11) out.push(['perc', 'ride', 0.45])
      if (s === 3 || s === 9) out.push(['perc', 'snare', 0.65])
      if (s === 0 || s === 6 || s === 8) out.push(['perc', 'softkick', 0.8])
      const walk = ['1', '3', '5', '6'][s / 3]
      const r = near(c, '1', 33)
      if (walk) out.push(['bass', s === 9 && next !== c ? near(next, '1', 33) - 1 : r + semis(walk), 0.75, 0.5])
      const g = near(c, '1', 45)
      if (s % 3 !== 1) for (const n of [g, g + (s >= 3 && s < 6 || s >= 9 ? 9 : 7)]) out.push(['guitar', n, 0.34, 0.2])
      if (s === 5 || s === 9) for (const d of ['3', 'b7', '9']) out.push(['piano', near(c, d, 60), 0.32, 0.22])
      return out
    },
  },
  havana: {
    steps: 16, bars: 4, dur: 0.168, chord: (b) => SON[b],
    play: (s, _b, c, next) => {
      const out: Ev[] = []
      if (CLAVE.includes(s)) out.push(['perc', 'clave', 0.8])
      out.push(['perc', 'shaker', s % 2 ? 0.4 : 0.8])
      out.push(['congas', TUMBAO[s % 8], 0.75])
      const target = s >= 12 ? next : c
      if (s === 3 || s === 11) out.push(['bass', near(c, '5', 31), 0.8, 0.45])
      if (s === 6 || s === 14) out.push(['bass', near(target, '1', 33), 0.9, 0.75])
      const m = [1, 3, 5, 7, 8, 10, 11, 13, 15].indexOf(s)
      if (m >= 0) {
        const n = near(s === 15 ? next : c, ['3', '5', '1', '5'][m % 4], 60)
        out.push(['piano', n, 0.34, 0.2], ['piano', n + 12, 0.28, 0.2])
      }
      return out
    },
  },
  house: {
    steps: 16, bars: 4, dur: 60 / 122 / 4, chord: (b) => HOUSE[b],
    play: (s, _b, c) => {
      const out: Ev[] = Object.entries(get().grid).filter(([, on]) => on.includes(s)).map(([p]) => ['drums', p, p === 'kick' ? 0.9 : 0.7])
      if (s % 4 === 2) out.push(['bass', near(c, '1', 33), 0.85, 0.2])
      if (s === 7 || s === 15) out.push(['bass', near(c, 'b7', 33), 0.6, 0.12])
      if (s === 0 || s === 3 || s === 6 || s === 10) for (const d of c.degs.split(' ')) out.push(['synth', near(c, d, 57), 0.4, 0.14])
      return out
    },
  },
}

type Run = { step: number; time: number; only?: Inst; mute?: Inst; anchor: { step: number; time: number } }
const running = new Map<PlaceId, Run>()
/** A pattern a lesson can lay over the band so people hear their part first. */
let guide: { place: PlaceId; inst: Inst; pattern: Record<number, Note>; len: number } | null = null
export const setGuide = (g: typeof guide) => { guide = g }

const swingOf = (p: PlaceId) => (p === 'house' ? get().swing : 0)
const durOf = (p: PlaceId) => GROOVES[p].dur / (p === 'observatory' ? 1 : get().tempo)

export const start = (place: PlaceId, opts: { only?: Inst; mute?: Inst } = {}) => {
  const r = running.get(place)
  if (r) return void Object.assign(r, { only: opts.only, mute: opts.mute })
  const time = ctx.currentTime + 0.12
  running.set(place, { step: 0, time, ...opts, anchor: { step: 0, time } })
}
export const stop = (place: PlaceId) => {
  running.delete(place)
  set({ chord: '' })
}
export const stopAll = () => running.forEach((_, p) => running.delete(p))
export const isRunning = (p: PlaceId) => running.has(p)

/** Where a moment in time falls in the groove. */
export const locate = (place: PlaceId, at: number) => {
  const r = running.get(place)
  if (!r) return null
  const d = durOf(place)
  const { step, off } = nearestStep(r.anchor.step + (at - r.anchor.time) / d, swingOf(place))
  return { step, off: off * d }
}
/** Continuous position in steps, as heard right now. */
export const position = (place: PlaceId) => {
  const r = running.get(place)
  return r ? r.anchor.step + (ctx.currentTime - (ctx.outputLatency || 0) - r.anchor.time) / durOf(place) : 0
}

setInterval(() => {
  if (ctx.state !== 'running') return
  const ahead = ctx.currentTime + 0.12
  running.forEach((r, place) => {
    const g = GROOVES[place]
    // After a stall, skip forward instead of playing a burst of late notes.
    if (r.time < ctx.currentTime - 0.1) r.anchor = { step: r.step, time: (r.time = ctx.currentTime + 0.05) }
    while (r.time < ahead) {
      const s = r.step % g.steps, bar = Math.floor(r.step / g.steps) % g.bars
      const c = g.chord(bar), next = g.chord((bar + 1) % g.bars)
      const when = r.time + (s % 2 ? swingOf(place) * durOf(place) : 0)
      const wait = (when - ctx.currentTime + (ctx.outputLatency || 0)) * 1000
      const evs = g.play(s, bar, c, next).filter(([i]) => i !== r.mute && (!r.only || i === r.only))
      if (guide?.place === place && guide.pattern[r.step % guide.len] !== undefined) evs.push([guide.inst, guide.pattern[r.step % guide.len], 0.9, 0.3])
      for (const [inst, note, vel, len] of evs) {
        voice(inst, note, buses[place].input, when, vel, len)
        setTimeout(() => light(inst, note), wait)
      }
      if (s === 0 && !r.only) setTimeout(() => running.has(place) && running.size === 1 && set({ chord: c.name }), wait)
      r.anchor = { step: r.step, time: r.time }
      r.step++
      r.time += durOf(place)
    }
  })
}, 25)
document.addEventListener('visibilitychange', () => void (document.hidden ? ctx.suspend() : running.size && ctx.resume()))

export const chordNamed = (place: PlaceId, name: string) =>
  Array.from({ length: GROOVES[place].bars }, (_, b) => GROOVES[place].chord(b)).find((c) => c.name === name)
export const N = (s: string) => s.split(' ').map(midi)
