import { useEffect, useMemo, useRef, useState } from 'react'
import { chordNamed, locate, position, setGuide, start, stop } from './band.ts'
import { LESSONS, type Lesson, type Step, type Task } from './lessons.ts'
import { INST_NAME, type Place } from './places.ts'
import { connectMidi, ctx, demo, last, onBend, onPlayed, stopDemo, voice, you, youScope } from './sound.ts'
import { get, HOUSE_GRID, PADS, set, useStore, type Inst, type Layer } from './store.ts'
import { ARPEGGIOS, freq, INTERVALS, loopScore, mod, modeParent, MODES, overlay, overlayMap, pcOf, plainName, ROOTS, SCALES, semis, spell, timingWords, toneColor } from './theory.ts'

const PAD_NAME: Record<string, string> = { kick: 'Kick', clap: 'Clap', hat: 'Closed hat', open: 'Open hat', rim: 'Rim', bell: 'Bell' }
const STROKE: Record<string, string> = { heel: 'Bass tone', toe: 'Touch', open: 'Open', slap: 'Slap', tumba: 'Tumba' }
const pitched = (i: Inst) => i !== 'congas' && i !== 'drums'

const useFrameLoop = (f: () => void) => {
  const r = useRef(f)
  r.current = f
  useEffect(() => {
    let id = 0
    const go = () => { r.current(); id = requestAnimationFrame(go) }
    go()
    return () => cancelAnimationFrame(id)
  }, [])
}

function Slider({ label, value, min, max, step, show, onChange }: { label: string; value: number; min: number; max: number; step: number; show: string; onChange: (v: number) => void }) {
  return (
    <label className="slider"><span>{label}</span><output>{show}</output>
      <input type="range" min={min} max={max} step={step} value={value} aria-valuetext={show} onChange={(e) => onChange(Number(e.target.value))} />
    </label>
  )
}

const TOUCH = matchMedia('(hover: none) and (pointer: coarse)').matches
function KeysHelp({ inst }: { inst: Inst }) {
  if (TOUCH) return <p className="hint">{inst === 'congas' ? 'Tap the skins: middle, ring and rim all sound different.' : inst === 'drums' ? 'Tap the pads.' : inst === 'guitar' || inst === 'bass' ? 'Tap a string. Slide along it to change note, or across it to bend.' : 'Tap the keys, or slide along them.'}</p>
  const text = inst === 'congas' ? 'Click the skins, or use F for bass tone, J open, K slap and L tumba.'
    : inst === 'drums' ? 'Click the pads, or use the letters shown on them.'
    : `Click and slide, or use the row from A to ; as piano keys. Z and X shift the octave.${inst === 'piano' ? '' : inst === 'synth' ? ' Hold the up arrow to bend.' : ' Drag across a string to bend, or hold the up arrow.'}`
  return <p className="hint">{text}</p>
}

// ---- Controls ----
function SynthControls() {
  const s = useStore((x) => x.synth)
  const put = (p: Partial<typeof s>) => set({ synth: { ...get().synth, ...p } })
  return (
    <div className="stack">
      <div className="chips" role="group" aria-label="Wave shape">
        {(['sawtooth', 'square', 'triangle', 'sine'] as const).map((w) => <button key={w} aria-pressed={s.wave === w} onClick={() => put({ wave: w })}>{w === 'sawtooth' ? 'Saw' : w[0].toUpperCase() + w.slice(1)}</button>)}
      </div>
      <Slider label="Cutoff" min={0} max={1} step={0.005} value={Math.log(s.cutoff / 120) / Math.log(60)} show={`${Math.round(s.cutoff)} Hz`} onChange={(v) => put({ cutoff: 120 * 60 ** v })} />
      <Slider label="Resonance" min={0} max={20} step={0.5} value={s.res} show={String(s.res)} onChange={(res) => put({ res })} />
      <Slider label="Attack" min={0.005} max={1.2} step={0.005} value={s.attack} show={`${s.attack.toFixed(2)} s`} onChange={(attack) => put({ attack })} />
      <Slider label="Release" min={0.05} max={2.5} step={0.05} value={s.release} show={`${s.release.toFixed(2)} s`} onChange={(release) => put({ release })} />
    </div>
  )
}
function StepGrid({ place }: { place: Place }) {
  const grid = useStore((s) => s.grid), swing = useStore((s) => s.swing)
  const box = useRef<HTMLDivElement>(null)
  const cur = useRef(-1)
  useFrameLoop(() => {
    const n = Math.floor(mod(position(place.id), 16))
    if (n === cur.current || !box.current) return
    cur.current = n
    box.current.querySelectorAll('[data-s]').forEach((b) => b.classList.toggle('now', Number((b as HTMLElement).dataset.s) === n))
  })
  const flip = (p: string, i: number) => {
    const row = get().grid[p] ?? []
    const on = !row.includes(i)
    if (on) voice('drums', p, you, ctx.currentTime, 0.4)
    set({ grid: { ...get().grid, [p]: on ? [...row, i].sort((a, b) => a - b) : row.filter((x) => x !== i) } })
  }
  return (
    <div className="stack">
      <div className="grid16" ref={box}>
        {PADS.map((p) => (
          <div key={p} className="row" role="group" aria-label={PAD_NAME[p]}>
            <span>{PAD_NAME[p]}</span>
            {Array.from({ length: 16 }, (_, i) => <button key={i} data-s={i} aria-pressed={!!grid[p]?.includes(i)} aria-label={`${PAD_NAME[p]}, step ${i + 1}`} onClick={() => flip(p, i)} />)}
          </div>
        ))}
      </div>
      <Slider label="Swing" min={0} max={0.5} step={0.01} value={swing} show={`${Math.round(swing * 100)}%`} onChange={(v) => set({ swing: v })} />
    </div>
  )
}

// ---- Theory explorer ----
const KINDS = { Relations: INTERVALS, Scales: SCALES, Modes: MODES, Arpeggios: ARPEGGIOS }
type Kind = keyof typeof KINDS
/** Two tones drawn against each other: simple ratios close into simple figures. */
function Lissajous({ ratio, color }: { ratio: [number, number]; color: string }) {
  const [a, b] = ratio
  const d = useMemo(() => Array.from({ length: 1400 }, (_, i) => {
    const t = (i / 1399) * Math.PI * 2
    return `${i ? 'L' : 'M'}${(60 + 52 * Math.sin(b * t + 0.6)).toFixed(1)} ${(60 + 52 * Math.sin(a * t)).toFixed(1)}`
  }).join(''), [a, b])
  return (
    <figure className="liss"><svg viewBox="0 0 120 120" role="img" aria-label={`Wave figure for the ratio ${a} to ${b}`}><path d={d} fill="none" stroke={color} strokeWidth="1.1" /></svg>
      <figcaption>The two waves drawn against each other, in a {a}:{b} ratio. A simple ratio makes a simple shape.</figcaption></figure>
  )
}
function Explorer({ place, inst }: { place: Place; inst: Inst }) {
  const [root, setRoot] = useState(place.scale[0])
  const [kind, setKind] = useState<Kind>(place.id === 'observatory' ? 'Relations' : 'Scales')
  const [pick, setPick] = useState<Record<Kind, string>>({ Relations: 'P5', Scales: place.id === 'blues' ? 'blues' : place.id === 'house' ? 'minpent' : 'major', Modes: 'dorian', Arpeggios: 'maj' })
  const fifths = useStore((s) => s.ringFifths)
  const item = KINDS[kind].find((e) => e.id === pick[kind])!
  const degs = item.degs.replace(' 8', '')
  useEffect(() => { set({ overlay: overlay(root, degs) }) }, [root, degs])
  const base = { piano: 60, guitar: 45, bass: 31, synth: 57, congas: 0, drums: 0 }[inst]
  const hear = () => {
    const r = base + mod(pcOf(root) - base, 12)
    const up = item.degs.split(' ').map((d) => r + semis(d))
    if (kind === 'Relations') demo(inst, [...up, up], 0.6)
    else if (kind === 'Arpeggios') demo(inst, [...up, r + 12, up], 0.24)
    else demo(inst, [...up, r + 12, ...up.toReversed()], 0.24)
  }
  const parent = kind === 'Modes' ? modeParent(root, item.id) : null
  const ratio = kind === 'Relations' ? INTERVALS.find((i) => i.id === item.id)!.ratio : null
  return (
    <div className="stack">
      <div className="roots" role="group" aria-label="Root note">
        {ROOTS.map((r) => <button key={r} aria-pressed={r === root} style={{ '--tone': toneColor(pcOf(r)) } as React.CSSProperties} onClick={() => setRoot(r)}>{r}</button>)}
      </div>
      <div className="chips" role="group" aria-label="What to look at">
        {(Object.keys(KINDS) as Kind[]).map((k) => <button key={k} aria-pressed={k === kind} onClick={() => setKind(k)}>{k}</button>)}
      </div>
      <label className="pick"><span className="sr">{kind}</span>
        <select value={item.id} onChange={(e) => setPick({ ...pick, [kind]: e.target.value })}>{KINDS[kind].map((e) => <option key={e.id} value={e.id}>{root} {e.name}</option>)}</select>
      </label>
      <ol className="notes" aria-label="Notes">
        {item.degs.split(' ').map((d) => <li key={d} style={{ '--tone': toneColor(pcOf(root) + semis(d)) } as React.CSSProperties}><b>{spell(root, d)}</b><small>{d.replace('b', '♭').replace('#', '♯')}</small></li>)}
      </ol>
      <p>{item.about}{parent && parent.step > 1 && ` It has the same notes as ${parent.name} major, starting from step ${parent.step}.`}</p>
      {ratio && <Lissajous ratio={ratio} color={toneColor(pcOf(root) + semis(item.degs.split(' ')[1]))} />}
      <div className="actions">
        <button className="primary" onClick={hear}>Hear it</button>
        {place.id === 'observatory' && <button aria-pressed={fifths} onClick={() => set({ ringFifths: !fifths })}>Order the ring by fifths</button>}
      </div>
    </div>
  )
}

// ---- Layer: play ----
function Play({ place, inst }: { place: Place; inst: Inst }) {
  const [running, setRunning] = useState(false)
  useEffect(() => {
    if (inst !== 'drums' || !running) return
    start(place.id, { only: 'drums' })
    return () => stop(place.id)
  }, [place, inst, running])
  return (
    <div className="stack">
      <KeysHelp inst={inst} />
      {inst === 'synth' && <SynthControls />}
      {inst === 'drums' && <><StepGrid place={place} /><div className="actions"><button className="primary" onClick={() => setRunning(!running)}>{running ? 'Stop' : 'Start'}</button><button onClick={() => set({ grid: {} })}>Clear</button><button onClick={() => set({ grid: HOUSE_GRID, swing: 0 })}>Reset the beat</button></div></>}
      {pitched(inst) && <Explorer key={place.id} place={place} inst={inst} />}
      {inst === 'congas' && <dl className="strokes">
        <div><dt>Bass tone</dt><dd>Palm in the middle. Short and deep.</dd></div>
        <div><dt>Open</dt><dd>Fingers near the edge, then lift. It rings.</dd></div>
        <div><dt>Slap</dt><dd>Cupped hand at the rim. A sharp crack.</dd></div>
        <div><dt>Tumba</dt><dd>The larger drum, tuned lower. It answers the first.</dd></div></dl>}
    </div>
  )
}

// ---- Layer: see ----
const SEE: Record<Inst, string> = {
  piano: 'A felt hammer hits the string and leaves. Each bar above is a harmonic: a quieter, higher tone hidden inside the one you played. Piano strings are stiff, so theirs run slightly sharp.',
  guitar: 'A plucked string shakes in halves, thirds and quarters at the same time. Those are its harmonics. High ones fade first, which is why the note mellows as it rings.',
  bass: 'Long, heavy strings move slowly. Much of what you hear as "bass" is really the 2nd and 3rd harmonics, which is how small speakers get away with it.',
  congas: 'A drum skin has overtones that do not line up like a string’s. That is why a drum has a character more than a clear note. Compare a slap with an open tone.',
  drums: 'A kick is a sine wave falling in pitch very fast. A hat is just noise with the low end removed. Hit both and compare.',
  synth: 'A saw wave holds every harmonic. A square wave holds only the odd ones, and a sine only the first. Change the wave and watch bars vanish.',
}
function See({ inst }: { inst: Inst }) {
  const cv = useRef<HTMLCanvasElement>(null)
  const [td, fd] = useMemo(() => [new Float32Array(8192), new Float32Array(4096)], [])
  const bars = useMemo(() => new Float32Array(48), [])
  useFrameLoop(() => {
    const c = cv.current
    if (!c) return
    const d = Math.min(2, devicePixelRatio), W = c.clientWidth, H = c.clientHeight
    if (c.width !== Math.round(W * d) || c.height !== Math.round(H * d)) { c.width = Math.round(W * d); c.height = Math.round(H * d) }
    const g = c.getContext('2d')!
    g.setTransform(d, 0, 0, d, 0, 0)
    g.clearRect(0, 0, W, H)
    youScope.getFloatTimeDomainData(td)
    youScope.getFloatFrequencyData(fd)
    const note = last && pitched(inst) && typeof last.note === 'number' ? last.note : null
    // Start at a rising zero crossing so the wave stands still.
    let z = 0
    while (z < 4000 && !(td[z] <= 0 && td[z + 1] > 0)) z++
    const span = note !== null ? Math.min(4000, (ctx.sampleRate / freq(note)) * 4) : 1600
    const mid = H * 0.24
    g.strokeStyle = note !== null ? toneColor(note) : '#f3ead6'
    g.lineWidth = 2
    g.beginPath()
    for (let x = 0; x <= W; x++) { const y = mid - Math.max(-1, Math.min(1, td[z + Math.floor((x / W) * span)] * 1.8)) * H * 0.2; x ? g.lineTo(x, y) : g.moveTo(x, y) }
    g.stroke()
    const n = note !== null ? 12 : 40, w = W / n, top = H * 0.52, bot = H - 26, hz = ctx.sampleRate / 8192
    g.textAlign = 'center'
    g.font = '600 13px "Instrument Sans Variable", sans-serif'
    for (let i = 0; i < n; i++) {
      const f = note !== null ? freq(note) * (i + 1) : 40 * 2 ** ((i / n) * 8.5)
      const bin = Math.round(f / hz)
      const spread = Math.max(1, Math.round(bin * 0.012))
      let v = -120
      for (let b = bin - spread; b <= bin + spread; b++) v = Math.max(v, fd[b] ?? -120)
      const k = Math.max(0, Math.min(1, (v + 95) / 70))
      bars[i] += (k - bars[i]) * 0.3
      const h = bars[i] * (bot - top)
      const m = note !== null ? Math.round(69 + 12 * Math.log2(f / 440)) : 0
      g.fillStyle = note !== null ? toneColor(m) : '#5fc9b4'
      g.fillRect(i * w + w * 0.14, bot - h, w * 0.72, h + 2)
      if (note !== null) g.fillText(plainName(m), i * w + w / 2, H - 8)
    }
    if (note === null) { g.fillStyle = '#f3ead6'; g.textAlign = 'left'; g.fillText('Low', 2, H - 8); g.textAlign = 'right'; g.fillText('High', W - 2, H - 8) }
  })
  return (
    <div className="stack">
      <canvas ref={cv} className="scope" role="img" aria-label="Live waveform and harmonics of what you play" />
      <p>{SEE[inst]}</p>
      {pitched(inst) && <p className="hint">Play one note and read the bars: C holds a G and an E inside it. That is where the major chord comes from.</p>}
      {inst === 'synth' && <SynthControls />}
    </div>
  )
}

// ---- Layer: jam ----
function Jam({ place, inst }: { place: Place; inst: Inst }) {
  const chord = useStore((s) => s.chord), tempo = useStore((s) => s.tempo)
  const [on, setOn] = useState(true)
  const [follow, setFollow] = useState(false)
  const [offs, setOffs] = useState<number[]>([])
  const obs = place.id === 'observatory'
  useEffect(() => {
    if (!on) return
    start(place.id, { mute: inst === 'drums' ? undefined : inst })
    return () => stop(place.id)
  }, [place, inst, on])
  useEffect(() => {
    if (obs || !pitched(inst)) return
    const c = follow ? chordNamed(place.id, chord) : undefined
    set({ overlay: c ? overlay(c.root, c.degs) : overlay(...place.scale) })
  }, [chord, follow, place, inst, obs])
  useEffect(() => onPlayed(({ at }) => {
    const p = locate(place.id, at)
    if (p) setOffs((o) => [...o.slice(-11), p.off])
  }), [place])
  return (
    <div className="stack">
      {!obs && <p className="chord" aria-live="off">{on ? chord : 'Paused'}</p>}
      <p>{place.jamTip}</p>
      <p className="verdict" role="status">{on ? timingWords(offs) : 'Start the band to play along.'}</p>
      <div className="lean" aria-hidden="true"><i />{offs.map((o, i) => <b key={i} style={{ left: `${50 + Math.max(-48, Math.min(48, o * 500))}%`, opacity: (i + 1) / offs.length }} />)}<span>Early</span><span>Late</span></div>
      {!obs && <Slider label="Tempo" min={0.6} max={1.3} step={0.05} value={tempo} show={`${Math.round(tempo * 100)}%`} onChange={(v) => set({ tempo: v })} />}
      <div className="actions">
        <button className="primary" onClick={() => setOn(!on)}>{on ? 'Stop the band' : 'Start the band'}</button>
        {!obs && pitched(inst) && <button aria-pressed={follow} onClick={() => setFollow(!follow)}>Light up chord tones</button>}
      </div>
      {inst === 'drums' && <StepGrid place={place} />}
      {inst === 'synth' && <SynthControls />}
    </div>
  )
}

// ---- Layer: learn ----
type TaskProps<T extends Task['t']> = { task: Extract<Task, { t: T }>; step: Step; place: Place; inst: Inst; onDone: () => void }

function SeqTask({ task, step, onDone }: TaskProps<'seq'>) {
  const [got, setGot] = useState<number[]>([])
  const [msg, setMsg] = useState('')
  const ref = useRef<number[]>([])
  const names = useMemo(() => { const m = overlayMap(step.show ? overlay(...step.show) : null); return (n: number) => m.get(n % 12)?.name ?? plainName(n) }, [step])
  useEffect(() => onPlayed(({ note }) => {
    if (typeof note !== 'number' || ref.current.length === task.notes.length) return
    const i = task.any ? task.notes.findIndex((n, k) => n % 12 === note % 12 && !ref.current.includes(k)) : task.notes[ref.current.length] % 12 === note % 12 ? ref.current.length : -1
    if (i >= 0) {
      ref.current = [...ref.current, i]
      setGot(ref.current)
      setMsg('')
      if (ref.current.length === task.notes.length) onDone()
    } else if (!task.any || !task.notes.some((n) => n % 12 === note % 12)) setMsg(task.any ? `${names(note)} is not in this chord.` : `That was ${names(note)}. Next is ${names(task.notes[ref.current.length])}.`)
  }), [task, onDone, names])
  return (
    <>
      <ol className="notes" aria-label="Notes to play">{task.notes.map((n, i) => <li key={i} className={got.includes(i) ? 'got' : !task.any && i === got.length ? 'next' : ''} style={{ '--tone': toneColor(n) } as React.CSSProperties}><b>{names(n)}</b></li>)}</ol>
      <p className="verdict" role="status">{msg || (got.length ? '' : 'Any octave counts.')}</p>
    </>
  )
}
function FreeTask({ task, step, onDone }: TaskProps<'free'>) {
  const [n, setN] = useState(0)
  const [msg, setMsg] = useState('')
  const count = useRef(0)
  useEffect(() => {
    const m = overlayMap(overlay(...step.show!))
    return onPlayed(({ note }) => {
      if (typeof note !== 'number') return
      if (!m.has(note % 12)) return setMsg(`${plainName(note)} is outside the scale. Fine as a passing note, but it doesn't count here.`)
      setMsg('')
      setN(++count.current)
      if (count.current === task.count) onDone()
    })
  }, [task, step, onDone])
  return <><progress max={task.count} value={Math.min(n, task.count)} aria-label="Notes played" /><p className="verdict" role="status">{msg || `${Math.min(n, task.count)} of ${task.count} notes`}</p></>
}
function EarTask({ task, inst, onDone }: TaskProps<'ear'>) {
  const ROUNDS = 3
  const roll = () => task.choices[Math.floor(Math.random() * task.choices.length)]
  const [q, setQ] = useState(roll)
  const [right, setRight] = useState(0)
  const [msg, setMsg] = useState('')
  const play = (c = q) => demo(inst, [task.root, task.root + c[1], [task.root, task.root + c[1]]], 0.65)
  useEffect(() => { play(); return stopDemo }, [])
  return (
    <>
      <div className="actions"><button onClick={() => play()}>Hear it again</button></div>
      <div className="chips">{task.choices.map((c) => <button key={c[0]} disabled={right >= ROUNDS} onClick={() => {
        if (c !== q) return setMsg(`Not that one. This is ${q[1] > c[1] ? 'wider' : 'narrower'} than a ${c[0].toLowerCase()}. Listen once more.`), play()
        const r = right + 1
        setRight(r)
        setMsg(r === ROUNDS ? `Yes, ${c[0].toLowerCase()}. Good ears.` : `Yes, ${c[0].toLowerCase()}. Here is another.`)
        if (r === ROUNDS) return onDone()
        const nq = roll()
        setQ(nq)
        setTimeout(() => play(nq), 700)
      }}>{c[0]}</button>)}</div>
      <p className="verdict" role="status">{msg || `${right} of ${ROUNDS} correct`}</p>
    </>
  )
}
function RhythmTask({ task, place, inst, onDone }: TaskProps<'rhythm'>) {
  const [guide, setG] = useState(true)
  const [marks, setMarks] = useState<{ pos: number; ok: boolean; id: number }[]>([])
  const [msg, setMsg] = useState('Listen to the pattern, then join in.')
  const head = useRef<HTMLElement>(null)
  const steps = Object.keys(task.pattern).map(Number)
  useEffect(() => { setGuide(guide ? { place: place.id, inst, pattern: task.pattern, len: task.len } : null); return () => setGuide(null) }, [guide, place, inst, task])
  useFrameLoop(() => { if (head.current) head.current.style.left = `${(mod(position(place.id), task.len) / task.len) * 100}%` })
  useEffect(() => {
    let hits: { step: number; ok: boolean; off: number }[] = [], done = false
    return onPlayed(({ note, at }) => {
      const p = locate(place.id, at)
      if (!p || done) return
      const s = mod(p.step, task.len), want = task.pattern[s]
      const onStep = want !== undefined && !hits.some((h) => h.ok && h.step === p.step)
      const ok = onStep && (task.anySound || want === note)
      hits = [...hits.slice(-40), { step: p.step, ok, off: p.off }]
      setMarks((m) => [...m.slice(-11), { pos: s + 0.5 + p.off * 4, ok, id: at }])
      const score = loopScore(hits, p.step, task.len, steps.length)
      if (score.pass) { done = true; const offs = hits.filter((h) => h.ok).slice(-8).map((h) => h.off); setMsg(`That's the pattern. ${offs.length < 4 ? '' : timingWords(offs)}`); onDone() }
      else if (onStep && !ok) setMsg(`Right moment, but it wants ${STROKE[want] ?? want}.`)
      else setMsg(ok ? `${score.got} of ${steps.length} in this loop.` : 'That one fell between the marks.')
    })
  }, [task, place, onDone])
  return (
    <>
      <div className="strip" style={{ '--n': task.len } as React.CSSProperties} role="img" aria-label={`Play on steps ${steps.map((s) => s + 1).join(', ')} of ${task.len}`}>
        {Array.from({ length: task.len }, (_, i) => <span key={i} className={i in task.pattern ? 'want' : ''}>{i in task.pattern && !task.anySound ? (STROKE[task.pattern[i]] ?? '')[0] : ''}</span>)}
        {marks.map((m) => <i key={m.id} className={m.ok ? 'ok' : ''} style={{ left: `${(m.pos / task.len) * 100}%` }} />)}
        <em ref={head} />
      </div>
      <p className="verdict" role="status">{msg}</p>
      <div className="actions"><button aria-pressed={guide} onClick={() => setG(!guide)}>Play the pattern for me</button></div>
    </>
  )
}
function BendTask({ task, onDone }: TaskProps<'bend'>) {
  const [c, setC] = useState(0)
  const done = useRef(false)
  useEffect(() => onBend((_, cents) => {
    setC(cents)
    if (cents >= task.cents && !done.current) { done.current = true; onDone() }
  }), [task, onDone])
  return <><progress max={200} value={Math.min(200, c)} aria-label="Bend amount" /><p className="verdict" role="status">{c < 20 ? 'Hold a note and push.' : c < 90 ? 'Not yet a semitone.' : c < 175 ? 'Past a semitone.' : 'A whole step.'}</p></>
}
function GridTask({ task, onDone }: TaskProps<'grid'>) {
  const grid = useStore((s) => s.grid)
  const ok = Object.entries(task.want).every(([p, w]) => (grid[p] ?? []).join() === w.join())
  useEffect(() => { if (ok) onDone() }, [ok, onDone])
  return <p className="verdict" role="status">{ok ? 'There it is.' : `Set the ${Object.keys(task.want).map((p) => PAD_NAME[p].toLowerCase()).join(' and ')} row.`}</p>
}
function DialTask({ value, ok, onDone }: { value: string; ok: boolean; onDone: () => void }) {
  useEffect(() => { if (ok) onDone() }, [ok, onDone])
  return <p className="verdict" role="status">{ok ? `${value}. Hear the difference?` : `Now at ${value}.`}</p>
}
function TaskView(p: { step: Step; place: Place; inst: Inst; onDone: () => void }) {
  const t = p.step.task, swing = useStore((s) => s.swing), synth = useStore((s) => s.synth)
  if (!t) return null
  switch (t.t) {
    case 'seq': return <SeqTask {...p} task={t} />
    case 'free': return <FreeTask {...p} task={t} />
    case 'ear': return <EarTask {...p} task={t} />
    case 'rhythm': return <RhythmTask {...p} task={t} />
    case 'bend': return <BendTask {...p} task={t} />
    case 'grid': return <><GridTask {...p} task={t} /><StepGrid place={p.place} /></>
    case 'swing': return <><DialTask value={`${Math.round(swing * 100)}% swing`} ok={swing >= t.min} onDone={p.onDone} /><StepGrid place={p.place} /></>
    case 'knob': {
      const v = synth[t.k]
      return <><DialTask value={t.k === 'cutoff' ? `${Math.round(v)} Hz` : t.k === 'res' ? String(v) : `${v.toFixed(2)} s`} ok={t.over !== undefined ? v > t.over : v < t.under!} onDone={p.onDone} /><SynthControls /></>
    }
  }
}
function Runner({ lesson, place }: { lesson: Lesson; place: Place }) {
  const [i, setI] = useState(0)
  const [ok, setOk] = useState(false)
  // A task mounts only after its step has set the grid and dials, or it would judge the old ones.
  const [ready, setReady] = useState(-1)
  const step = lesson.steps[i], end = i === lesson.steps.length - 1
  const finish = useMemo(() => () => setOk(true), [])
  const { inst } = lesson
  const hear = () => step.hear && demo(inst, step.hear.notes, step.hear.gap)
  const head = useRef<HTMLHeadingElement>(null)
  useEffect(() => head.current?.focus(), [])
  useEffect(() => {
    set({ overlay: step.show ? overlay(...step.show) : null, ringFifths: !!step.fifths, ...(step.grid ? { grid: step.grid, swing: 0 } : {}) })
    if (step.band) start(place.id, { mute: inst === 'drums' ? undefined : inst })
    else if (step.hear) hear()
    setReady(i)
    return () => { stopDemo(); if (step.band) stop(place.id) }
  }, [step])
  useEffect(() => {
    if (place.id === 'house') set({ synth: { cutoff: 1800, res: 4, attack: 0.01, release: 0.25, wave: 'sawtooth' }, swing: 0 })
    return () => set({ ringFifths: false, ...(place.id === 'house' ? { grid: HOUSE_GRID, swing: 0 } : {}) })
  }, [])
  const can = ok || !step.task
  const siblings = LESSONS.filter((l) => l.place === place.id && (place.id === 'observatory' || l.inst === inst))
  const next = siblings[siblings.indexOf(lesson) + 1]
  const back = `#/${place.id}/${inst}/learn`
  const go = () => {
    if (!end) { setOk(false); return setI(i + 1) }
    if (can && !get().done.includes(lesson.id)) set({ done: [...get().done, lesson.id] })
    location.hash = next ? `#/${place.id}/${next.inst}/learn/${next.id}` : back
  }
  return (
    <div className="stack">
      <a className="back" href={back}>All lessons</a>
      <h2 ref={head} tabIndex={-1}>{lesson.title}</h2>
      <div className="dots" role="img" aria-label={`Step ${i + 1} of ${lesson.steps.length}`}>{lesson.steps.map((_, k) => <i key={k} className={k < i || (k === i && can) ? 'on' : ''} />)}</div>
      <p className="say">{step.say}</p>
      {ready === i && <TaskView key={i} step={step} place={place} inst={inst} onDone={finish} />}
      <div className="actions">
        <button className={can ? 'primary' : ''} onClick={go}>{can ? (end ? (next ? 'Finish, then next lesson' : 'Finish') : 'Next') : 'Skip this step'}</button>
        {step.hear && <button onClick={hear}>Hear it</button>}
      </div>
      <KeysHelp inst={inst} />
    </div>
  )
}
function Learn({ place, inst, id }: { place: Place; inst: Inst; id?: string }) {
  const done = useStore((s) => s.done)
  const lesson = LESSONS.find((l) => l.id === id && l.place === place.id)
  if (lesson) return <Runner key={lesson.id} lesson={lesson} place={place} />
  const list = LESSONS.filter((l) => l.place === place.id && (place.id === 'observatory' || l.inst === inst))
  return (
    <ol className="lessons">
      {list.map((l) => <li key={l.id}><a href={`#/${place.id}/${l.inst}/learn/${l.id}`}><span>{l.title}</span><small>{done.includes(l.id) ? 'Done' : place.id === 'observatory' ? `On ${INST_NAME[l.inst].toLowerCase()}` : `${l.steps.length} step${l.steps.length > 1 ? 's' : ''}`}</small></a></li>)}
    </ol>
  )
}

function Settings({ inst }: { inst: Inst }) {
  const offset = useStore((s) => s.offsetMs)
  const [midiMsg, setMidi] = useState('')
  const cur = useRef(inst)
  cur.current = inst
  return (
    <details className="settings"><summary>Sound and MIDI</summary>
      <div className="stack">
        <Slider label="Timing correction" min={-50} max={250} step={5} value={offset} show={`${offset} ms`} onChange={(v) => set({ offsetMs: v })} />
        <p className="hint">Bluetooth headphones add delay. If you always read as late by the same amount, set that number here.</p>
        <div className="actions"><button onClick={async () => setMidi(await connectMidi(() => cur.current))}>Connect a MIDI keyboard</button></div>
        <p role="status">{midiMsg}</p>
      </div>
    </details>
  )
}

const LAYERS: [Layer, string][] = [['play', 'Play'], ['see', 'See'], ['learn', 'Learn'], ['jam', 'Jam']]
export function Panel({ place, inst, layer, lesson }: { place: Place; inst: Inst; layer: Layer; lesson?: string }) {
  useEffect(() => {
    // Play and lessons choose their own notes to light.
    if (layer === 'see' || (layer === 'learn' && !lesson) || (layer === 'jam' && !get().overlay)) set({ overlay: pitched(inst) ? overlay(...place.scale) : null })
  }, [place, inst, layer, lesson])
  return (
    <section className="panel" aria-label={place.name}>
      <header>
        <a className="back" href="#/">Map</a>
        <h1>{place.name}</h1>
        <nav className="chips" aria-label="Instrument">{place.insts.map((i) => <a key={i} aria-current={i === inst ? 'page' : undefined} href={`#/${place.id}/${i}/${layer}`}>{INST_NAME[i]}</a>)}</nav>
      </header>
      <nav className="layers" aria-label="Layers">{LAYERS.map(([l, name]) => <a key={l} aria-current={l === layer ? 'page' : undefined} href={`#/${place.id}/${inst}/${l}`}>{name}</a>)}</nav>
      <div className="content" key={layer}>
        {layer === 'play' && <Play place={place} inst={inst} />}
        {layer === 'see' && <See inst={inst} />}
        {layer === 'learn' && <Learn place={place} inst={inst} id={lesson} />}
        {layer === 'jam' && <Jam key={inst} place={place} inst={inst} />}
        <Settings inst={inst} />
      </div>
    </section>
  )
}
