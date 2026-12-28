// Every sound is generated here, so there are no samples to license or download.
import { freq } from './theory.ts'
import { get, type Inst, type Note, type PlaceId } from './store.ts'

export const ctx = new AudioContext({ latencyHint: 'interactive' })
const SR = ctx.sampleRate
const TAU = Math.PI * 2

// ---- Output graph ----
const master = ctx.createGain()
master.gain.value = 0.8
const limiter = ctx.createDynamicsCompressor()
limiter.threshold.value = -10
limiter.ratio.value = 8
limiter.attack.value = 0.004
master.connect(limiter).connect(ctx.destination)

const room = ctx.createConvolver()
{
  const n = SR * 1.6
  const ir = ctx.createBuffer(2, n, SR)
  for (let c = 0; c < 2; c++) {
    const d = ir.getChannelData(c)
    let lp = 0
    for (let i = 0; i < n; i++) {
      lp += 0.35 * (Math.random() * 2 - 1 - lp)
      d[i] = lp * Math.exp((-5 * i) / n)
    }
  }
  room.buffer = ir
}
const wet = ctx.createGain()
wet.gain.value = 0.25
room.connect(wet).connect(master)

const analyserFor = (size: number) => {
  const a = ctx.createAnalyser()
  a.fftSize = size
  a.smoothingTimeConstant = 0.7
  return a
}
/** What the visitor plays. */
export const you = ctx.createGain()
export const youScope = analyserFor(8192)
you.connect(youScope)
you.connect(master)
you.connect(room)

export type Bus = { gain: GainNode; scope: AnalyserNode }
export const buses = Object.fromEntries(
  (['observatory', 'blues', 'havana', 'house'] as PlaceId[]).map((id) => {
    const gain = ctx.createGain(), scope = analyserFor(1024)
    gain.gain.value = 0
    gain.connect(master)
    // Scope sits before the volume, so the map can show a place's music even while it is quiet.
    const input = ctx.createGain()
    input.connect(scope)
    input.connect(gain)
    return [id, { gain, scope, input }]
  }),
) as Record<PlaceId, Bus & { input: GainNode }>

const tmp = new Float32Array(1024)
export const level = (a: AnalyserNode) => {
  a.getFloatTimeDomainData(tmp)
  let s = 0
  for (const v of tmp) s += v * v
  return Math.min(1, Math.sqrt(s / tmp.length) * 3.5)
}

// ---- Generated instruments ----
const finish = (out: Float32Array<ArrayBuffer>, gain: number, drive = 0) => {
  let peak = 1e-6
  for (const v of out) peak = Math.max(peak, Math.abs(v))
  const n = out.length, fade = Math.min(n, 800)
  for (let i = 0; i < n; i++) {
    let v = out[i] / peak
    if (drive) v = Math.tanh(v * (1 + drive)) / Math.tanh(1 + drive)
    out[i] = v * gain * (i > n - fade ? (n - i) / fade : 1)
  }
  const b = ctx.createBuffer(1, n, SR)
  b.copyToChannel(out, 0)
  return b
}

/** Karplus-Strong: a burst of noise circling a delay line exactly one string-length long. */
const pluck = (f: number, dur: number, t60: number, bright: number, pick: number) => {
  const period = SR / f - 0.5
  let L = Math.floor(period), fr = period - L
  if (fr < 0.1) { L--; fr++ }
  const C = (1 - fr) / (1 + fr), loss = 10 ** (-3 / (f * t60))
  const src = new Float32Array(L)
  let lp = 0, mean = 0
  for (let k = 0; k < 2; k++) for (let i = 0; i < L; i++) src[i] = lp += bright * ((k ? src[i] : Math.random() * 2 - 1) - lp)
  const p = Math.max(1, Math.round(L * pick))
  const line = src.map((v, i) => v - src[(i - p + L) % L])
  for (const v of line) mean += v / L
  const out = new Float32Array(Math.floor(SR * dur))
  let i = 0, prev = 0, ax = 0, ay = 0
  for (let t = 0; t < out.length; t++) {
    const x = line[i] - (t < L ? mean : 0)
    const y = loss * 0.5 * (x + prev)
    prev = x
    ay = C * y + ax - C * ay
    ax = y
    line[i] = ay
    out[t] = x
    if (++i === L) i = 0
  }
  return out
}

/** Additive piano: slightly stretched partials, each a pair of decaying resonators that beat gently. */
const piano = (m: number) => {
  const f = freq(m), dur = Math.max(1.6, 4.2 - (m - 40) * 0.04)
  const n = Math.floor(SR * dur), out = new Float32Array(n)
  const B = 0.0003 * 2 ** ((m - 60) / 12)
  for (let k = 1; k <= 18; k++) {
    const fk = k * f * Math.sqrt(1 + B * k * k)
    if (fk > SR * 0.42 || fk > 9000) break
    const amp = (Math.abs(Math.sin((Math.PI * k) / 8.3)) + 0.06) / k ** 0.75 * Math.exp(-fk / 3200)
    for (const [det, share, life] of [[-0.0003, 0.7, 0.22], [0.0004, 0.3, 1]]) {
      const w = (TAU * fk * (1 + det)) / SR
      const r = Math.exp(-(1.1 + k * 0.45 + f / 700) / (life * dur * SR * 0.5))
      const c = 2 * r * Math.cos(w), d = -r * r
      let y1 = 0, y2 = -amp * share * Math.sin(w)
      for (let i = 0; i < n; i++) {
        const y = c * y1 + d * y2
        out[i] += y
        y2 = y1
        y1 = y
      }
    }
  }
  let lp = 0
  for (let i = 0; i < SR * 0.03; i++) {
    lp += 0.12 * (Math.random() * 2 - 1 - lp)
    out[i] += lp * 0.5 * Math.exp((-i / SR) * 160)
  }
  return out
}

/** Struck things: a sine that may drop in pitch, extra partials and filtered noise. */
type Hit = { f?: number; drop?: number; dt?: number; decay: number; parts?: number[]; noise?: number; nd?: number; lo?: number; hi?: number; bursts?: number; gain: number }
const HITS: Record<string, Hit> = {
  // congas
  open: { f: 205, drop: 0.12, dt: 0.02, decay: 0.32, parts: [1.52, 2.1], noise: 0.12, nd: 0.008, lo: 0.4, gain: 0.8 },
  tumba: { f: 148, drop: 0.12, dt: 0.02, decay: 0.42, parts: [1.5, 2.05], noise: 0.1, nd: 0.008, lo: 0.3, gain: 0.85 },
  slap: { f: 330, decay: 0.05, parts: [2.3, 3.4, 4.6], noise: 0.9, nd: 0.03, lo: 0.7, hi: 0.2, gain: 0.8 },
  heel: { f: 95, drop: 0.3, dt: 0.02, decay: 0.09, noise: 0.25, nd: 0.012, lo: 0.12, gain: 0.45 },
  toe: { f: 230, decay: 0.03, noise: 0.35, nd: 0.012, lo: 0.3, gain: 0.3 },
  // drum machine
  kick: { f: 48, drop: 3.2, dt: 0.03, decay: 0.26, noise: 0.1, nd: 0.004, lo: 0.6, gain: 1 },
  clap: { decay: 0.1, noise: 1, nd: 0.09, lo: 0.4, hi: 0.12, bursts: 3, gain: 0.6 },
  hat: { decay: 0.04, noise: 1, nd: 0.028, lo: 1, hi: 0.75, gain: 0.35 },
  openhat: { decay: 0.2, noise: 1, nd: 0.17, lo: 1, hi: 0.7, gain: 0.35 },
  rim: { f: 820, decay: 0.022, parts: [2.1], noise: 0.4, nd: 0.008, lo: 0.8, gain: 0.5 },
  bell: { f: 560, decay: 0.16, parts: [1.48, 2.96], gain: 0.4 },
  // kit
  snare: { f: 185, drop: 0.3, dt: 0.02, decay: 0.09, noise: 0.9, nd: 0.11, lo: 0.6, hi: 0.1, gain: 0.5 },
  ride: { f: 3100, decay: 0.35, parts: [1.34, 1.71, 2.3], noise: 0.8, nd: 0.09, lo: 1, hi: 0.7, gain: 0.2 },
  softkick: { f: 58, drop: 1.2, dt: 0.02, decay: 0.16, noise: 0.05, nd: 0.004, lo: 0.3, gain: 0.7 },
  clave: { f: 2450, decay: 0.035, parts: [1.02], gain: 0.4 },
  shaker: { decay: 0.05, noise: 1, nd: 0.04, lo: 1, hi: 0.6, gain: 0.14 },
}
const struck = (h: Hit) => {
  const out = new Float32Array(Math.floor(SR * Math.max(0.08, h.decay * 6)))
  for (const [k, ratio] of (h.f ? [1, ...(h.parts ?? [])] : []).entries()) {
    let ph = 0
    for (let i = 0; i < out.length; i++) {
      const t = i / SR
      ph += (TAU * h.f! * ratio * (1 + (h.drop ?? 0) * Math.exp(-t / (h.dt ?? 1)))) / SR
      out[i] += (Math.sin(ph) * Math.min(1, t * 1500) * Math.exp((-t * (1 + k * 0.9)) / h.decay)) / (1 + k * 1.3)
    }
  }
  if (h.noise) {
    let a = 0, b = 0
    for (let i = 0; i < out.length; i++) {
      const t = i / SR
      a += (h.lo ?? 1) * (Math.random() * 2 - 1 - a)
      b += (h.hi ?? 0) * (a - b)
      const burst = h.bursts && t < h.bursts * 0.011 ? Math.exp(-(t % 0.011) * 260) : 1
      out[i] += (h.hi ? a - b : a) * h.noise * burst * Math.exp(-Math.max(0, t - (h.bursts ?? 0) * 0.011) / h.nd!)
    }
  }
  return finish(out, h.gain)
}

const cache = new Map<string, AudioBuffer>()
const buffer = (inst: string, note: Note) => {
  const key = inst + note
  let b = cache.get(key)
  if (!b) {
    const m = Number(note)
    b = inst === 'piano' ? finish(piano(m), 0.62)
      : inst === 'guitar' ? finish(pluck(freq(m), 3, 3.4, 0.55, 0.18), 0.55, 0.9)
      : inst === 'bass' ? finish(pluck(freq(m), 2.2, 2.6, 0.2, 0.28), 0.8, 0.4)
      : struck(HITS[inst === 'drums' && note === 'open' ? 'openhat' : note])
    cache.set(key, b)
  }
  return b
}
/** Generate notes a few at a time so the first touch has no delay. */
export const warm = (inst: Inst, notes: Note[]) => {
  if (inst === 'synth') return
  const todo = notes.filter((n) => !cache.has(inst + n))
  const next = () => {
    const n = todo.shift()
    if (n === undefined) return
    buffer(inst, n)
    setTimeout(next, 4)
  }
  next()
}

export type Voice = { stop: (at?: number) => void; bend: (cents: number) => void }
export const voice = (inst: string, note: Note, out: AudioNode, when = ctx.currentTime, vel = 0.8, dur?: number): Voice => {
  const g = ctx.createGain()
  g.connect(out)
  if (inst === 'synth') {
    const { cutoff, res, attack, release, wave } = get().synth
    const f = ctx.createBiquadFilter()
    f.type = 'lowpass'
    f.Q.value = res
    f.frequency.setValueAtTime(Math.min(12000, cutoff * 2.2), when)
    f.frequency.setTargetAtTime(cutoff, when + attack, 0.12)
    f.connect(g)
    const oscs = [-6, 6].map((d) => {
      const o = ctx.createOscillator()
      o.type = wave
      o.frequency.value = freq(Number(note))
      o.detune.value = d
      o.connect(f)
      o.start(when)
      return o
    })
    g.gain.setValueAtTime(0, when)
    g.gain.linearRampToValueAtTime(vel * 0.16, when + attack)
    let stopped = false
    const stop = (at = ctx.currentTime) => {
      if (stopped) return
      stopped = true
      g.gain.setTargetAtTime(0, Math.max(at, when + attack), release / 3)
      oscs.forEach((o) => o.stop(Math.max(at, when + attack) + release * 2.5))
    }
    oscs[0].onended = () => g.disconnect()
    if (dur) stop(when + dur)
    return { stop, bend: (c) => oscs.forEach((o, i) => (o.detune.value = c + (i ? 6 : -6))) }
  }
  const s = ctx.createBufferSource()
  s.buffer = buffer(inst, note)
  s.connect(g)
  g.gain.value = vel
  s.start(when)
  s.onended = () => g.disconnect()
  const tail = inst === 'piano' ? 0.09 : inst === 'guitar' ? 0.16 : 0.05
  const stop = (at = ctx.currentTime) => {
    if (typeof note === 'string') return // drums ring out
    g.gain.setTargetAtTime(0, at, tail)
    s.stop(at + tail * 7)
  }
  if (dur) stop(when + dur)
  return { stop, bend: (c) => s.detune.setTargetAtTime(c, ctx.currentTime, 0.015) }
}

// ---- What is lit up on screen ----
type Glow = { at: number; held: boolean }
const glow = new Map<string, Glow>()
export const light = (inst: string, note: Note, held = false) => glow.set(inst + note, { at: performance.now(), held })
export const unlight = (inst: string, note: Note) => { const g = glow.get(inst + note); if (g) { g.held = false; g.at = performance.now() } }
/** 0 to 1. */
export const glowOf = (inst: string, note: Note) => {
  const g = glow.get(inst + note)
  return !g ? 0 : g.held ? 1 : Math.exp(-(performance.now() - g.at) / 260)
}

// ---- Playing ----
export type Played = { inst: Inst; note: Note; at: number }
const listeners = new Set<(p: Played) => void>()
export const onPlayed = (f: (p: Played) => void) => (listeners.add(f), () => void listeners.delete(f))
const bendListeners = new Set<(note: Note, cents: number) => void>()
export const onBend = (f: (note: Note, cents: number) => void) => (bendListeners.add(f), () => void bendListeners.delete(f))

const held = new Map<string, { inst: Inst; note: Note; v: Voice }>()
export let last: { inst: Inst; note: Note } | null = null
export const press = (id: string, inst: Inst, note: Note, stamp = performance.now(), vel = 0.8) => {
  release(id)
  if (ctx.state !== 'running') void ctx.resume()
  const v = voice(inst, note, you, ctx.currentTime, vel)
  held.set(id, { inst, note, v })
  last = { inst, note }
  light(inst, note, typeof note === 'number')
  // Judge against what they heard: the band reaches their ears one output delay after it is scheduled.
  const at = ctx.currentTime - (ctx.outputLatency || ctx.baseLatency || 0) - (performance.now() - stamp) / 1000 - get().offsetMs / 1000
  listeners.forEach((f) => f({ inst, note, at }))
}
export const release = (id: string) => {
  const h = held.get(id)
  if (!h) return
  held.delete(id)
  h.v.stop()
  unlight(h.inst, h.note)
}
export const releaseAll = () => [...held.keys()].forEach(release)
export const bend = (id: string, cents: number) => {
  const h = held.get(id)
  if (!h) return
  h.v.bend(cents)
  bendListeners.forEach((f) => f(h.note, cents))
}
export const heldIds = () => [...held.keys()]

let demoTimers: number[] = [], demoVoices: Voice[] = []
export const stopDemo = () => {
  demoTimers.forEach(clearTimeout)
  demoVoices.forEach((v) => v.stop())
  demoTimers = []
  demoVoices = []
}
/** Play notes one after another; a nested array sounds together. */
export const demo = (inst: Inst, notes: (Note | Note[])[], gap = 0.4, also?: Inst) => {
  stopDemo()
  void ctx.resume()
  const t0 = ctx.currentTime + 0.06
  notes.forEach((g, i) => {
    for (const n of [g].flat()) {
      demoVoices.push(voice(inst, n, you, t0 + i * gap, 0.7, gap * (Array.isArray(g) ? 2.4 : 1.15)))
      demoTimers.push(window.setTimeout(() => { light(inst, n); if (also) light(also, n) }, (0.06 + i * gap) * 1000))
    }
  })
  last = { inst, note: [notes.at(-1)!].flat()[0] }
}

// ---- MIDI ----
export const connectMidi = async (inst: () => Inst) => {
  if (!navigator.requestMIDIAccess) return 'This browser has no MIDI support. Chrome, Edge and Firefox do.'
  try {
    const access = await navigator.requestMIDIAccess()
    const wire = () => access.inputs.forEach((i) => {
      i.onmidimessage = (e) => {
        const [st, n, v] = e.data!
        const on = (st & 0xf0) === 0x90 && v > 0
        const target = inst()
        if (on) {
          const note = target === 'congas' ? ['heel', 'toe', 'slap', 'open', 'tumba'][n % 5] : target === 'drums' ? ['kick', 'clap', 'hat', 'open', 'rim', 'bell'][n % 6] : n
          press('m' + n, target, note, e.timeStamp, 0.25 + (v / 127) * 0.75)
        } else if ((st & 0xf0) === 0x80 || (st & 0xf0) === 0x90) release('m' + n)
      }
    })
    access.onstatechange = wire
    wire()
    const names = [...access.inputs.values()].map((i) => i.name)
    return names.length ? `Listening to ${names.join(', ')}.` : 'Ready. Plug in a keyboard and play.'
  } catch {
    return 'MIDI access was blocked. Allow it in the browser’s site settings, then try again.'
  }
}
export const heldNote = (id: string) => held.get(id)?.note
