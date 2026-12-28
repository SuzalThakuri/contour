import { useEffect, useMemo, useRef } from 'react'
import { useFrame, type ThreeEvent } from '@react-three/fiber'
import * as THREE from 'three'
import { bend, glowOf, heldNote, press, release, warm } from './sound.ts'
import { useStore, type Inst } from './store.ts'
import { overlayMap, plainName, toneColor } from './theory.ts'

// ---- Text and discs drawn to small textures ----
const texCache = new Map<string, THREE.CanvasTexture>()
export const discTexture = (text: string, color: string, root = false) => {
  const key = text + color + root
  let t = texCache.get(key)
  if (!t) {
    const c = document.createElement('canvas')
    c.width = c.height = 128
    const g = c.getContext('2d')!
    g.fillStyle = color
    g.beginPath()
    g.arc(64, 64, root ? 48 : 54, 0, 7)
    g.fill()
    if (root) { g.lineWidth = 7; g.strokeStyle = '#fff7e4'; g.beginPath(); g.arc(64, 64, 58, 0, 7); g.stroke() }
    g.fillStyle = '#10181a'
    g.font = `650 ${text.length > 2 ? 44 : 56}px "Instrument Sans Variable", sans-serif`
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText(text, 64, 68)
    t = new THREE.CanvasTexture(c)
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = 4
    texCache.set(key, t)
  }
  return t
}

/** Presses follow the pointer, so you can slide from note to note. */
const playable = (inst: Inst, note: number | string, slide = true) => ({
  onPointerDown: (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation()
    press('p' + e.pointerId, inst, note, e.nativeEvent.timeStamp)
  },
  onPointerEnter: (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation()
    const id = 'p' + e.pointerId
    if (slide && e.buttons && heldNote(id) !== undefined && heldNote(id) !== note) press(id, inst, note, e.nativeEvent.timeStamp)
  },
})
export const useReleaseAnywhere = () => useEffect(() => {
  const up = (e: PointerEvent) => release('p' + e.pointerId)
  addEventListener('pointerup', up)
  addEventListener('pointercancel', up)
  return () => { removeEventListener('pointerup', up); removeEventListener('pointercancel', up) }
}, [])

const BLACK = [1, 3, 6, 8, 10]
const isBlack = (m: number) => BLACK.includes(m % 12)
const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i)

// ---- Keyboard (piano and synth) ----
export function Keys({ inst, low, high, width = 11, linked }: { inst: Inst; low: number; high: number; width?: number; linked?: Inst }) {
  const ov = useStore((s) => s.overlay)
  const shown = useMemo(() => overlayMap(ov), [ov])
  const rootPc = [...shown.keys()][0]
  const keys = useMemo(() => {
    let w = 0
    return range(low, high).map((m) => ({ m, black: isBlack(m), slot: isBlack(m) ? w - 0.5 : w++ }))
  }, [low, high])
  const whites = keys.filter((k) => !k.black).length
  const u = width / whites
  useEffect(() => warm(inst, range(low, high)), [inst, low, high])
  const refs = useRef<(THREE.Group | null)[]>([])
  const mats = useRef<(THREE.MeshStandardMaterial | null)[]>([])
  useFrame(() => keys.forEach((k, i) => {
    const g = Math.max(glowOf(inst, k.m), linked ? glowOf(linked, k.m) : 0)
    const o = refs.current[i], m = mats.current[i]
    if (o) o.rotation.x = g * 0.055
    if (m) m.emissiveIntensity = g * (k.black ? 1.1 : 0.75)
  }))
  return (
    <group>
      <mesh position={[0, 0.1, -0.42]}><boxGeometry args={[width + 0.5, 3.1, 0.5]} /><meshStandardMaterial color="#171012" roughness={0.35} metalness={0.2} /></mesh>
      <mesh position={[0, 1.42, 0.0]}><boxGeometry args={[width + 0.5, 0.34, 0.75]} /><meshStandardMaterial color="#1d1416" roughness={0.3} metalness={0.25} /></mesh>
      {keys.map((k, i) => {
        const x = (k.slot + 0.5) * u - width / 2, h = k.black ? 1.55 : 2.5
        const info = shown.get(k.m % 12)
        const d = Math.min(u * 0.78, 0.42)
        return (
          <group key={k.m} position={[x, 1.25, k.black ? 0.12 : 0]} ref={(o) => { refs.current[i] = o }}>
            <mesh position={[0, -h / 2, 0]} {...playable(inst, k.m)}>
              <boxGeometry args={[k.black ? u * 0.58 : u * 0.95, h, k.black ? 0.34 : 0.3]} />
              <meshStandardMaterial ref={(o) => { mats.current[i] = o }} color={k.black ? '#1c1a1f' : '#f0e8d6'} emissive={toneColor(k.m)} emissiveIntensity={0} roughness={0.3} />
            </mesh>
            {info && (
              <mesh position={[0, -h + d * 0.72, k.black ? 0.19 : 0.17]} raycast={() => null}>
                <planeGeometry args={[d, d]} />
                <meshBasicMaterial map={discTexture(info.name, toneColor(k.m), k.m % 12 === rootPc)} transparent />
              </mesh>
            )}
          </group>
        )
      })}
    </group>
  )
}

// ---- Fretboard (guitar and bass) ----
export const TUNING: Record<'guitar' | 'bass', number[]> = { guitar: [40, 45, 50, 55, 59, 64], bass: [28, 33, 38, 43] }
export function Fretboard({ inst, frets = 12, spacing = 0.37, linked }: { inst: 'guitar' | 'bass'; frets?: number; spacing?: number; linked?: Inst }) {
  const ov = useStore((s) => s.overlay)
  const shown = useMemo(() => overlayMap(ov), [ov])
  const rootPc = [...shown.keys()][0]
  const tuning = TUNING[inst], L = 10.2, open = 0.8
  // Real fret spacing: every fret shortens the string by the same ratio.
  const X = (f: number) => (L * (1 - 2 ** (-f / 12))) / (1 - 2 ** (-frets / 12)) - (L - open) / 2
  const H = spacing * tuning.length
  const Y = (s: number) => (s - (tuning.length - 1) / 2) * spacing
  const cells = useMemo(() => tuning.flatMap((o, s) => range(0, frets).map((f) => ({ s, f, m: o + f }))), [tuning, frets])
  useEffect(() => warm(inst, [...new Set(cells.map((c) => c.m))]), [inst, cells])
  const discs = useRef<(THREE.Mesh | null)[]>([])
  const strings = useRef<(THREE.Mesh | null)[]>([])
  const grab = useRef<{ id: number; s: number; y: number; cents: number } | null>(null)
  useReleaseAnywhere()
  useEffect(() => {
    const move = (e: PointerEvent) => {
      const g = grab.current
      if (!g || g.id !== e.pointerId) return
      g.cents = Math.min(220, Math.max(0, Math.abs(e.clientY - g.y) - 7) * 3)
      bend('p' + g.id, g.cents)
    }
    const up = () => { grab.current = null }
    addEventListener('pointermove', move)
    addEventListener('pointerup', up)
    addEventListener('pointercancel', up)
    return () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up) }
  }, [])
  useFrame(({ clock }) => {
    const amp = tuning.map(() => 0)
    cells.forEach((c, i) => {
      const g = Math.max(glowOf(inst, c.m), linked ? glowOf(linked, c.m) : 0)
      amp[c.s] = Math.max(amp[c.s], g)
      const d = discs.current[i]
      if (!d) return
      const base = shown.has(c.m % 12) ? 0.8 : 0
      d.visible = base > 0 || g > 0.05
      d.scale.setScalar(Math.max(base, 0.6) + g * 0.45)
      ;(d.material as THREE.MeshBasicMaterial).color.setScalar(0.82 + g * 0.9)
    })
    strings.current.forEach((s, i) => {
      if (!s) return
      const g = grab.current
      s.position.y = Y(i) + Math.sin(clock.elapsedTime * 90 + i) * amp[i] * 0.022 + (g?.s === i ? g.cents * 0.0007 : 0)
    })
  })
  const mid = (f: number) => (f === 0 ? X(0) - open / 2 : (X(f - 1) + X(f)) / 2)
  return (
    <group>
      <mesh position={[X(0) + L / 2, 0, -0.14]}><boxGeometry args={[L, H + 0.12, 0.2]} /><meshStandardMaterial color="#3a211a" roughness={0.55} /></mesh>
      <mesh position={[X(0) - open / 2 - 0.05, 0, -0.16]}><boxGeometry args={[open + 0.1, H + 0.3, 0.2]} /><meshStandardMaterial color="#1a1113" roughness={0.4} /></mesh>
      <mesh position={[X(0), 0, 0]}><boxGeometry args={[0.09, H + 0.1, 0.14]} /><meshStandardMaterial color="#f0e8d6" /></mesh>
      {range(1, frets).map((f) => (
        <mesh key={f} position={[X(f), 0, -0.03]}><boxGeometry args={[0.045, H + 0.1, 0.07]} /><meshStandardMaterial color="#cdbf9a" metalness={0.8} roughness={0.3} /></mesh>
      ))}
      {[3, 5, 7, 9, 12].filter((f) => f <= frets).flatMap((f) => (f === 12 ? [-1, 1] : [0]).map((k) => (
        <mesh key={f + '' + k} position={[mid(f), k * spacing, -0.035]}><circleGeometry args={[0.085, 24]} /><meshBasicMaterial color="#b8a67d" /></mesh>
      )))}
      {tuning.map((_, s) => (
        <mesh key={s} ref={(o) => { strings.current[s] = o }} position={[X(0) + (L - open) / 2, Y(s), 0.06]} rotation-z={Math.PI / 2}>
          <cylinderGeometry args={[0.03 - s * 0.0035, 0.03 - s * 0.0035, L + open, 6]} />
          <meshStandardMaterial color="#d9c48e" metalness={0.9} roughness={0.25} />
        </mesh>
      ))}
      {cells.map((c, i) => {
        const w = c.f ? X(c.f) - X(c.f - 1) : open
        const info = shown.get(c.m % 12)
        const d = Math.min(spacing * 0.98, 0.46)
        return (
          <group key={c.s + '-' + c.f} position={[mid(c.f), Y(c.s), 0]}>
            <mesh
              position={[0, 0, 0.12]}
              onPointerDown={(e) => {
                e.stopPropagation()
                grab.current = { id: e.pointerId, s: c.s, y: e.nativeEvent.clientY, cents: 0 }
                press('p' + e.pointerId, inst, c.m, e.nativeEvent.timeStamp)
              }}
              onPointerEnter={(e) => {
                const g = grab.current
                // Along a string slides; across strings bends.
                if (g && g.id === e.pointerId && g.s === c.s && heldNote('p' + g.id) !== c.m) press('p' + g.id, inst, c.m, e.nativeEvent.timeStamp)
              }}
            >
              <planeGeometry args={[w, spacing]} />
              <meshBasicMaterial transparent opacity={0} depthWrite={false} />
            </mesh>
            <mesh ref={(o) => { discs.current[i] = o }} position={[0, 0, 0.1]} raycast={() => null} visible={false}>
              <planeGeometry args={[d, d]} />
              <meshBasicMaterial map={discTexture(info?.name ?? plainName(c.m), toneColor(c.m), c.m % 12 === rootPc)} transparent />
            </mesh>
          </group>
        )
      })}
    </group>
  )
}

/** Solid guitar body, extruded from an outline. Drawn to the right of the neck. */
export function GuitarBody({ color, scale = 1 }: { color: string; scale?: number }) {
  const geo = useMemo(() => {
    const s = new THREE.Shape()
    s.moveTo(0, 0.7)
    s.bezierCurveTo(-0.9, 1.5, -0.9, 2.5, 0.3, 2.35)
    s.bezierCurveTo(1.6, 2.2, 1.7, 1.5, 2.6, 1.75)
    s.bezierCurveTo(4.6, 2.5, 5.2, 1.2, 5.1, 0)
    s.bezierCurveTo(5.0, -1.8, 4.2, -2.6, 2.7, -1.9)
    s.bezierCurveTo(1.7, -1.5, 1.5, -2.2, 0.4, -2.1)
    s.bezierCurveTo(-0.6, -2.0, -0.7, -1.4, 0, -0.7)
    s.closePath()
    return new THREE.ExtrudeGeometry(s, { depth: 0.35, bevelEnabled: true, bevelSize: 0.12, bevelThickness: 0.1, bevelSegments: 4, curveSegments: 24 })
  }, [])
  return (
    <group scale={scale}>
      <mesh geometry={geo} position-z={-0.62}><meshPhysicalMaterial color={color} roughness={0.22} clearcoat={1} clearcoatRoughness={0.15} /></mesh>
      {[1.2, 2.3].map((x) => <mesh key={x} position={[x, 0, -0.1]}><boxGeometry args={[0.45, 1.7, 0.12]} /><meshStandardMaterial color="#e9dcc0" /></mesh>)}
      <mesh position={[3.2, 0, -0.1]}><boxGeometry args={[0.25, 1.8, 0.2]} /><meshStandardMaterial color="#cdbf9a" metalness={0.9} roughness={0.25} /></mesh>
      {[0, 1].map((i) => <mesh key={i} position={[3.7 + i * 0.45, -1.1 + i * 0.35, -0.06]} rotation-x={Math.PI / 2}><cylinderGeometry args={[0.14, 0.16, 0.2, 20]} /><meshStandardMaterial color="#e8b54d" metalness={0.6} roughness={0.3} /></mesh>)}
    </group>
  )
}

// ---- Congas ----
function Drum({ x, r, zones, color }: { x: number; r: number; color: string; zones: { note: string; from: number; to: number }[] }) {
  const profile = useMemo(() => [[0.62, 0], [0.8, 1], [1.02, 2.4], [1.05, 3.1], [1, 3.8]].map(([a, b]) => new THREE.Vector2(a * r, b)), [r])
  const mats = useRef<(THREE.MeshStandardMaterial | null)[]>([])
  const skin = useRef<THREE.Group>(null)
  useFrame(() => {
    let max = 0
    zones.forEach((z, i) => {
      const g = Math.max(glowOf('congas', z.note), z.note === 'heel' ? glowOf('congas', 'toe') * 0.4 : 0)
      max = Math.max(max, g)
      const m = mats.current[i]
      if (m) m.emissiveIntensity = g * 1.3
    })
    if (skin.current) skin.current.position.y = 3.82 - max * 0.05
  })
  const tint: Record<string, string> = { heel: '#5fc9b4', open: '#f2b04a', slap: '#f0705c', tumba: '#d08be8' }
  return (
    <group position={[x, 0, 0]}>
      <mesh><latheGeometry args={[profile, 48]} /><meshPhysicalMaterial color={color} roughness={0.35} clearcoat={0.7} side={THREE.DoubleSide} /></mesh>
      {[0.9, 3.0, 3.75].map((y, i) => <mesh key={y} position-y={y} rotation-x={Math.PI / 2}><torusGeometry args={[r * [0.79, 1.06, 1.02][i], i === 2 ? 0.07 : 0.04, 10, 60]} /><meshStandardMaterial color="#d8c48f" metalness={0.9} roughness={0.25} /></mesh>)}
      {range(0, 5).map((i) => <mesh key={i} position={[Math.sin(i * 1.047) * r * 1.07, 3.35, Math.cos(i * 1.047) * r * 1.07]}><cylinderGeometry args={[0.035, 0.035, 0.75, 8]} /><meshStandardMaterial color="#d8c48f" metalness={0.9} roughness={0.25} /></mesh>)}
      <group ref={skin} position-y={3.82}>
        {zones.map((z, i) => (
          <mesh key={z.note} rotation-x={-Math.PI / 2} {...playable('congas', z.note, false)}>
            <ringGeometry args={[z.from * r, z.to * r, 56]} />
            <meshStandardMaterial ref={(o) => { mats.current[i] = o }} color={['#d9c39a', '#eadbb9', '#cdb587'][i % 3]} emissive={tint[z.note]} emissiveIntensity={0} roughness={0.8} />
          </mesh>
        ))}
      </group>
    </group>
  )
}
export function Congas() {
  useReleaseAnywhere()
  useEffect(() => warm('congas', ['heel', 'toe', 'open', 'slap', 'tumba']), [])
  return (
    <group>
      <Drum x={-1.5} r={1.35} color="#b5332e" zones={[{ note: 'heel', from: 0, to: 0.36 }, { note: 'open', from: 0.36, to: 0.74 }, { note: 'slap', from: 0.74, to: 1 }]} />
      <Drum x={1.75} r={1.6} color="#1f7a78" zones={[{ note: 'tumba', from: 0, to: 1 }]} />
    </group>
  )
}

// ---- Drum machine ----
const PAD_COLOR: Record<string, string> = { kick: '#f0705c', clap: '#f2b04a', hat: '#e8e27a', open: '#7fd49a', rim: '#6fc3e8', bell: '#d08be8' }
export function DrumMachine() {
  useReleaseAnywhere()
  useEffect(() => warm('drums', Object.keys(PAD_COLOR)), [])
  const mats = useRef<(THREE.MeshStandardMaterial | null)[]>([])
  const names = Object.keys(PAD_COLOR)
  useFrame(() => names.forEach((p, i) => { const m = mats.current[i]; if (m) m.emissiveIntensity = 0.12 + glowOf('drums', p) * 1.6 }))
  return (
    <group>
      <mesh position-z={-0.3}><boxGeometry args={[8.4, 4.6, 0.6]} /><meshStandardMaterial color="#2c2838" roughness={0.45} metalness={0.5} /></mesh>
      {names.map((p, i) => {
        const x = ((i % 3) - 1) * 2.55, y = i < 3 ? 1.05 : -1.05
        return (
          <group key={p} position={[x, y, 0.12]}>
            <mesh {...playable('drums', p, false)}>
              <boxGeometry args={[2.25, 1.8, 0.3]} />
              <meshStandardMaterial ref={(o) => { mats.current[i] = o }} color="#4a4458" emissive={PAD_COLOR[p]} emissiveIntensity={0.12} roughness={0.6} />
            </mesh>
            <mesh position={[-0.75, 0.5, 0.17]} raycast={() => null}><planeGeometry args={[0.5, 0.5]} /><meshBasicMaterial map={discTexture('ASDFGH'[i], PAD_COLOR[p])} transparent /></mesh>
          </group>
        )
      })}
    </group>
  )
}

export function SynthBody() {
  const s = useStore((x) => x.synth)
  const turns = [Math.log(s.cutoff / 120) / Math.log(60), s.res / 20, s.attack / 1.2, s.release / 2.5]
  return (
    <group position={[0, 2.35, -0.1]}>
      <mesh position-z={-0.25}><boxGeometry args={[11.5, 1.5, 0.6]} /><meshStandardMaterial color="#39324f" metalness={0.6} roughness={0.35} /></mesh>
      {[-5.9, 5.9].map((x) => <mesh key={x} position={[x, -0.9, -0.25]}><boxGeometry args={[0.3, 3.6, 0.9]} /><meshStandardMaterial color="#7a4a2c" roughness={0.6} /></mesh>)}
      {turns.map((t, i) => (
        <group key={i} position={[-4.2 + i * 1.6, 0, 0.12]} rotation-z={2.3 - t * 4.6}>
          <mesh rotation-x={Math.PI / 2}><cylinderGeometry args={[0.4, 0.46, 0.3, 32]} /><meshStandardMaterial color="#191624" metalness={0.5} roughness={0.35} /></mesh>
          <mesh position={[0, 0.24, 0.17]}><boxGeometry args={[0.06, 0.26, 0.03]} /><meshBasicMaterial color={['#f2b04a', '#f0705c', '#7fd49a', '#6fc3e8'][i]} /></mesh>
        </group>
      ))}
    </group>
  )
}
