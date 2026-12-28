import '@fontsource-variable/anybody/standard.css'
import '@fontsource-variable/instrument-sans/index.css'
import './style.css'
import { Component, lazy, Suspense, useEffect, useState, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { MusicMap } from './Map.tsx'
import { Panel } from './Panel.tsx'
import { placeOf } from './places.ts'
import { bend, buses, ctx, heldIds, press, release, releaseAll } from './sound.ts'
import type { Inst, Layer } from './store.ts'

const fonts = Promise.all(['800 40px "Anybody Variable"', '650 40px "Instrument Sans Variable"'].map((f) => document.fonts.load(f, 'A♭♯'))).catch(() => {})
const Stage = lazy(async () => { const [m] = await Promise.all([import('./scenes.tsx'), fonts]); return m })

const parse = () => {
  const [p, i, l, lesson] = location.hash.replace(/^#\/?/, '').split('/')
  const place = placeOf(p)
  if (!place) return null
  return {
    place, inst: (place.insts.includes(i as Inst) ? i : place.insts[0]) as Inst,
    layer: (['play', 'see', 'learn', 'jam'].includes(l) ? l : 'play') as Layer, lesson,
  }
}

const ROW = ['KeyA', 'KeyW', 'KeyS', 'KeyE', 'KeyD', 'KeyF', 'KeyT', 'KeyG', 'KeyY', 'KeyH', 'KeyU', 'KeyJ', 'KeyK', 'KeyO', 'KeyL', 'KeyP', 'Semicolon']
const CONGA: Record<string, string> = { KeyF: 'heel', KeyJ: 'open', KeyK: 'slap', KeyL: 'tumba' }
const DRUM: Record<string, string> = { KeyA: 'kick', KeyS: 'clap', KeyD: 'hat', KeyF: 'open', KeyG: 'rim', KeyH: 'bell' }
const SPAN: Partial<Record<Inst, [base: number, lo: number, hi: number]>> = { piano: [60, 48, 84], guitar: [48, 40, 76], bass: [36, 28, 55], synth: [60, 48, 79] }

function useTyping(inst: Inst) {
  useEffect(() => {
    let oct = 0, raf = 0
    const noteFor = (code: string) => {
      if (inst === 'congas') return CONGA[code]
      if (inst === 'drums') return DRUM[code]
      const i = ROW.indexOf(code), [base, lo, hi] = SPAN[inst]!
      const n = base + oct * 12 + i
      return i >= 0 && n >= lo && n <= hi ? n : undefined
    }
    const typing = (e: KeyboardEvent) => e.metaKey || e.ctrlKey || e.altKey || (e.target instanceof HTMLElement && e.target.matches('select, input:not([type=range]), textarea'))
    const down = (e: KeyboardEvent) => {
      if (e.repeat || typing(e)) return
      if (e.code === 'KeyZ') oct = Math.max(-1, oct - 1)
      if (e.code === 'KeyX') oct = Math.min(1, oct + 1)
      if (e.code === 'ArrowUp' && inst !== 'piano' && heldIds().some((k) => k.startsWith('k'))) {
        e.preventDefault()
        const t0 = performance.now()
        cancelAnimationFrame(raf)
        const go = () => {
          const c = Math.min(200, (performance.now() - t0) * 0.45)
          heldIds().filter((k) => k.startsWith('k')).forEach((k) => bend(k, c))
          if (c < 200) raf = requestAnimationFrame(go)
        }
        go()
      }
      const n = noteFor(e.code)
      if (n !== undefined) press('k' + e.code, inst, n, e.timeStamp)
    }
    const up = (e: KeyboardEvent) => {
      release('k' + e.code)
      if (e.code === 'ArrowUp') { cancelAnimationFrame(raf); heldIds().filter((k) => k.startsWith('k')).forEach((k) => bend(k, 0)) }
    }
    addEventListener('keydown', down)
    addEventListener('keyup', up)
    addEventListener('blur', releaseAll)
    return () => { cancelAnimationFrame(raf); releaseAll(); removeEventListener('keydown', down); removeEventListener('keyup', up); removeEventListener('blur', releaseAll) }
  }, [inst])
}

/** Without 3D graphics the panel, keyboard and lessons still work. */
class NoGraphics extends Component<{ children: ReactNode }, { bad: boolean }> {
  state = { bad: false }
  static getDerivedStateFromError() { return { bad: true } }
  render() { return this.state.bad ? <p className="nogl">This browser can't draw the 3D scene. You can still play with your computer keys and follow every lesson.</p> : this.props.children }
}

const NARROW = matchMedia('(max-width: 820px)')
function PlaceView({ place, inst, layer, lesson }: NonNullable<ReturnType<typeof parse>>) {
  const [narrow, setNarrow] = useState(NARROW.matches)
  useTyping(inst)
  useEffect(() => { const f = () => setNarrow(NARROW.matches); NARROW.addEventListener('change', f); return () => NARROW.removeEventListener('change', f) }, [])
  useEffect(() => {
    const g = buses[place.id].gain.gain
    g.cancelScheduledValues(ctx.currentTime)
    g.setTargetAtTime(0.65, ctx.currentTime, 0.1)
    return () => void g.setTargetAtTime(0, ctx.currentTime, 0.08)
  }, [place])
  return (
    <main className="inside" style={{ '--bg': place.bg, '--accent': place.color } as React.CSSProperties}>
      <Panel place={place} inst={inst} layer={layer} lesson={lesson} />
      <div className="stage"><NoGraphics key={place.id}><Suspense fallback={<p className="nogl">Setting the stage…</p>}><Stage place={place.id} inst={inst} bg={place.bg} narrow={narrow} /></Suspense></NoGraphics></div>
    </main>
  )
}

function App() {
  const [route, setRoute] = useState(parse)
  useEffect(() => { const f = () => setRoute(parse()); addEventListener('hashchange', f); return () => removeEventListener('hashchange', f) }, [])
  return route ? <PlaceView key={route.place.id} {...route} /> : <MusicMap />
}
// Browsers only allow sound after a touch, click or key press.
for (const e of ['pointerup', 'keydown'] as const) addEventListener(e, () => { if (ctx.state !== 'running' && !document.hidden) void ctx.resume() })
createRoot(document.getElementById('root')!).render(<App />)
