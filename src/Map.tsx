import { useEffect, useRef, useState } from 'react'
import { start, stopAll } from './band.ts'
import { LESSONS } from './lessons.ts'
import { PLACES } from './places.ts'
import { buses, ctx, level } from './sound.ts'
import { calm, useStore } from './store.ts'

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
const COLORS = PLACES.map((p) => rgb(p.color))

/** A contour map whose hills are the music: each place rises with its own loudness. */
export function MusicMap() {
  const canvas = useRef<HTMLCanvasElement>(null)
  const labels = useRef<(HTMLAnchorElement | null)[]>([])
  const near = useRef<{ x: number; y: number } | null>(null)
  const [on, setOn] = useState(ctx.state === 'running')
  const done = useStore((s) => s.done)

  useEffect(() => {
    const f = () => setOn(ctx.state === 'running')
    ctx.addEventListener('statechange', f)
    PLACES.forEach((p) => start(p.id))
    return () => {
      ctx.removeEventListener('statechange', f)
      stopAll()
      PLACES.forEach((p) => buses[p.id].gain.gain.setTargetAtTime(0, ctx.currentTime, 0.08))
    }
  }, [])

  useEffect(() => {
    const cv = canvas.current!, g = cv.getContext('2d')!
    const lv = [0, 0, 0, 0], pull = [0, 0, 0, 0]
    let raf = 0, W = 0, H = 0
    const fit = () => {
      const d = Math.min(2, devicePixelRatio)
      W = cv.clientWidth; H = cv.clientHeight
      cv.width = W * d; cv.height = H * d
      g.setTransform(d, 0, 0, d, 0, 0)
    }
    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(cv)
    const draw = (now: number) => {
      raf = requestAnimationFrame(draw)
      const t = calm ? 0 : now / 1000, S = Math.min(W, H)
      PLACES.forEach((p, i) => {
        const d = near.current ? Math.hypot((near.current.x - p.at[0]) * W, (near.current.y - p.at[1]) * H) / S : 1
        const target = near.current ? Math.exp(-((d / 0.3) ** 2)) : 0.16
        pull[i] += (target - pull[i]) * 0.08
        buses[p.id].gain.gain.setTargetAtTime(pull[i] * 0.9, ctx.currentTime, 0.06)
        const l = ctx.state === 'running' ? level(buses[p.id].scope) : 0
        lv[i] += (l - lv[i]) * (l > lv[i] ? 0.35 : 0.09)
        const el = labels.current[i]
        if (el && !calm) el.style.setProperty('--wdth', String(Math.round(72 + pull[i] * 30 + lv[i] * pull[i] * 70)))
      })
      g.clearRect(0, 0, W, H)
      const cell = W < 700 ? 10 : 13, nx = Math.ceil(W / cell) + 1, ny = Math.ceil(H / cell) + 1
      const f = new Float32Array(nx * ny), who = new Uint8Array(nx * ny)
      for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
        const px = x * cell, py = y * cell
        let v = 0.1 * Math.sin(px * 0.007 + t * 0.12) * Math.cos(py * 0.009 - t * 0.09) + 0.05 * Math.sin((px + py) * 0.013 + t * 0.1)
        let best = -1
        PLACES.forEach((p, i) => {
          const dx = (px - p.at[0] * W) / S, dy = (py - p.at[1] * H) / S
          const r = Math.hypot(dx, dy)
          const w = Math.exp(-(r * r) / 0.035)
          // Sound rolls outward as ripples on the hillside.
          v += w * (0.75 + pull[i] * 0.35 + (calm ? 0 : lv[i] * 0.7)) + (calm ? 0 : Math.sin(r * 42 - t * 5) * w * lv[i] * 0.16)
          if (w > best) { best = w; who[y * nx + x] = i }
        })
        f[y * nx + x] = v
      }
      const paths = PLACES.map(() => [new Path2D(), new Path2D()])
      const STEP = 0.085
      for (let y = 0; y < ny - 1; y++) for (let x = 0; x < nx - 1; x++) {
        const k = y * nx + x, a = f[k], b = f[k + 1], c = f[k + nx + 1], d = f[k + nx]
        const lo = Math.min(a, b, c, d), hi = Math.max(a, b, c, d)
        for (let n = Math.ceil(lo / STEP); n * STEP < hi; n++) {
          const L = n * STEP, pts: number[] = []
          const cross = (p: number, q: number, x0: number, y0: number, x1: number, y1: number) => {
            if (p < L !== q < L) { const m = (L - p) / (q - p); pts.push((x0 + (x1 - x0) * m) * cell, (y0 + (y1 - y0) * m) * cell) }
          }
          cross(a, b, x, y, x + 1, y); cross(b, c, x + 1, y, x + 1, y + 1); cross(c, d, x + 1, y + 1, x, y + 1); cross(d, a, x, y + 1, x, y)
          const path = paths[who[k]][n % 4 === 0 ? 1 : 0]
          for (let i = 0; i + 3 < pts.length; i += 4) { path.moveTo(pts[i], pts[i + 1]); path.lineTo(pts[i + 2], pts[i + 3]) }
        }
      }
      paths.forEach(([thin, thick], i) => {
        g.strokeStyle = `rgb(${COLORS[i].join()})`
        g.globalAlpha = 0.3 + pull[i] * 0.35; g.lineWidth = 1; g.stroke(thin)
        g.globalAlpha = 0.6 + pull[i] * 0.4; g.lineWidth = 1.9; g.stroke(thick)
      })
      g.globalAlpha = 1
    }
    raf = requestAnimationFrame(draw)
    return () => { cancelAnimationFrame(raf); ro.disconnect() }
  }, [])

  return (
    <main
      className="map"
      onPointerMove={(e) => { const r = e.currentTarget.getBoundingClientRect(); near.current = { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height } }}
      onPointerLeave={() => { near.current = null }}
    >
      <canvas ref={canvas} aria-hidden="true" />
      <header className="map-title">
        <h1>Contour</h1>
        <p>A map of music you can play. Move around to hear each place, then step inside.</p>
        {!on && <button className="primary" onClick={() => void ctx.resume()}>Turn on the sound</button>}
      </header>
      <nav aria-label="Places">
        {PLACES.map((p, i) => {
          const all = LESSONS.filter((l) => l.place === p.id), n = all.filter((l) => done.includes(l.id)).length
          return (
            <a
              key={p.id} ref={(o) => { labels.current[i] = o }} className="place"
              href={`#/${p.id}/${p.insts[0]}/play`} style={{ left: p.at[0] * 100 + '%', top: p.at[1] * 100 + '%', '--accent': p.color } as React.CSSProperties}
              onFocus={() => { near.current = { x: p.at[0], y: p.at[1] } }}
            >
              <strong>{p.name}</strong>
              <span>{p.blurb}</span>
              <span className="count">{n === 0 ? `${all.length} lessons` : n === all.length ? 'All lessons done' : `${n} of ${all.length} lessons done`}</span>
            </a>
          )
        })}
      </nav>
    </main>
  )
}
