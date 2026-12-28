import { useEffect, useMemo, useRef, type ReactNode } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Bloom, EffectComposer } from '@react-three/postprocessing'
import * as THREE from 'three'
import { buses, glowOf, level, press, youScope } from './sound.ts'
import { calm, useStore, type Inst, type PlaceId } from './store.ts'
import { mod, overlayMap, plainName, toneColor } from './theory.ts'
import { Congas, discTexture, DrumMachine, Fretboard, GuitarBody, Keys, SynthBody, useReleaseAnywhere } from './instruments.tsx'

const loud = (p: PlaceId) => Math.max(level(buses[p].scope), level(youScope))
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)

/** Glides to whatever fits the active instrument in the frame, at any window shape. */
function Rig({ look, w, h, tilt = 0 }: { look: [number, number, number]; w: number; h: number; tilt?: number }) {
  const { camera, size } = useThree()
  const at = useRef<THREE.Vector3 | null>(null)
  useFrame(({ pointer }, dt) => {
    const cam = camera as THREE.PerspectiveCamera
    const t = Math.tan((cam.fov * Math.PI) / 360)
    const d = Math.max(w / (2 * t * (size.width / size.height)), h / (2 * t))
    const sway = calm ? 0 : 0.25
    const goal = V(look[0] + pointer.x * sway, look[1] + Math.sin(tilt) * d + pointer.y * sway, look[2] + Math.cos(tilt) * d)
    const k = calm || !at.current ? 1 : 1 - Math.exp(-dt * 4)
    at.current = (at.current ?? V(...look)).lerp(V(...look), k)
    camera.position.lerp(goal, k)
    camera.lookAt(at.current)
  })
  return null
}

// ---- Tone Observatory ----
function ToneRing({ radius }: { radius: number }) {
  const ov = useStore((s) => s.overlay), fifths = useStore((s) => s.ringFifths)
  const shown = useMemo(() => overlayMap(ov), [ov])
  const pcs = [...shown.keys()]
  const angle = useRef(Array.from({ length: 12 }, (_, i) => i / 12))
  const nodes = useRef<(THREE.Group | null)[]>([]), edges = useRef<(THREE.Mesh | null)[]>([]), rings = useRef<THREE.Group>(null)
  const up = useMemo(() => V(0, 1, 0), [])
  useReleaseAnywhere()
  useFrame((_, dt) => {
    for (let pc = 0; pc < 12; pc++) {
      const goal = (fifths ? mod(pc * 7, 12) : pc) / 12
      let diff = mod(goal - angle.current[pc] + 0.5, 1) - 0.5
      if (calm) diff /= 1; else diff *= 1 - Math.exp(-dt * 5)
      angle.current[pc] += diff
      const a = angle.current[pc] * Math.PI * 2, o = nodes.current[pc]
      let g = 0
      for (let m = 24 + pc; m < 90; m += 12) g = Math.max(g, glowOf('piano', m), glowOf('guitar', m))
      if (!o) continue
      o.position.set(Math.sin(a) * radius, Math.cos(a) * radius, 0.1)
      o.scale.setScalar((shown.has(pc) ? 1 : 0.62) + g * 0.45)
      ;((o.children[0] as THREE.Mesh).material as THREE.MeshBasicMaterial).color.setScalar(shown.has(pc) ? 0.92 + g : 0.38 + g)
    }
    edges.current.forEach((e, i) => {
      if (!e) return
      // Above eight tones the shape is the whole ring, so skip it.
      const a = nodes.current[pcs[i]], b = nodes.current[pcs[(i + 1) % pcs.length]]
      e.visible = !!a && !!b && pcs.length > 1 && pcs.length < 9 && !(pcs.length === 2 && i === 1)
      if (!e.visible || !a || !b) return
      const d = b.position.clone().sub(a.position)
      e.position.copy(a.position).addScaledVector(d, 0.5).setZ(0)
      e.scale.set(1, d.length(), 1)
      e.quaternion.setFromUnitVectors(up, d.normalize())
    })
    if (rings.current && !calm) rings.current.children.forEach((r, i) => { r.rotation.x += dt * 0.05 * (i + 1); r.rotation.y += dt * 0.04 * (2 - i) })
  })
  return (
    <group>
      <group ref={rings} position-z={-7}>
        {[1.95, 2.2, 2.45].map((k, i) => <mesh key={k} rotation={[i * 0.9 + 0.5, i * 0.6, 0]}><torusGeometry args={[radius * k, 0.022, 10, 140]} /><meshStandardMaterial color="#a8843c" metalness={0.8} roughness={0.45} /></mesh>)}
      </group>
      <mesh><torusGeometry args={[radius, 0.018, 8, 100]} /><meshBasicMaterial color="#4e7177" /></mesh>
      {Array.from({ length: 8 }, (_, i) => (
        <mesh key={i} visible={false} ref={(o) => { edges.current[i] = o }}><cylinderGeometry args={[0.028, 0.028, 1, 6]} /><meshBasicMaterial color="#fff1cf" /></mesh>
      ))}
      {Array.from({ length: 12 }, (_, pc) => (
        <group key={pc} ref={(o) => { nodes.current[pc] = o }}>
          <mesh onPointerDown={(e) => { e.stopPropagation(); press('p' + e.pointerId, 'piano', 60 + pc, e.nativeEvent.timeStamp) }}>
            <planeGeometry args={[radius * 0.4, radius * 0.4]} />
            <meshBasicMaterial map={discTexture(shown.get(pc)?.name ?? plainName(pc), toneColor(pc), pcs[0] === pc)} transparent />
          </mesh>
        </group>
      ))}
    </group>
  )
}
function Stars() {
  const pos = useMemo(() => Float32Array.from({ length: 1500 }, (_, i) => (Math.random() - 0.5) * [60, 40, 10][i % 3] - (i % 3 === 2 ? 14 : 0)), [])
  return <points><bufferGeometry><bufferAttribute attach="attributes-position" args={[pos, 3]} /></bufferGeometry><pointsMaterial size={0.07} color="#cfe3da" transparent opacity={0.7} /></points>
}
function Observatory({ inst, narrow }: { inst: Inst; narrow: boolean }) {
  const both = !narrow
  return (
    <>
      <Rig look={[0, both ? 0.3 : 0.4, 0]} w={both ? 13 : 11.6} h={both ? 11.4 : 9.4} />
      <ambientLight intensity={1.1} /><directionalLight position={[3, 6, 8]} intensity={2} /><pointLight position={[0, 4, 3]} intensity={30} color="#e8b54d" />
      <Stars />
      <group position={[0, both ? 3.55 : 2.5, 0]}><ToneRing radius={both ? 1.72 : 2.1} /></group>
      {(both || inst === 'guitar') && <group position={[0, both ? -0.15 : -2.3, 0]} rotation-x={-0.18}><Fretboard inst="guitar" linked="piano" spacing={narrow ? 0.62 : 0.37} frets={narrow ? 9 : 12} /></group>}
      {(both || inst === 'piano') && <group position={[0, both ? -3.3 : -2.3, 0]} rotation-x={-0.25}><Keys inst="piano" linked="guitar" {...keyRange(narrow)} /></group>}
    </>
  )
}
const keyRange = (narrow: boolean) => (narrow ? { low: 57, high: 76 } : { low: 48, high: 84 })

// ---- Shared scenery ----
const canvasTex = (w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) => {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  draw(c.getContext('2d')!)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}
function Neon({ text, color, size, ...p }: { text: string; color: string; size: number; position: [number, number, number]; place: PlaceId }) {
  const mat = useRef<THREE.MeshBasicMaterial>(null)
  const tex = useMemo(() => canvasTex(1024, 256, (g) => {
    g.letterSpacing = '16px'
    g.font = '800 180px "Anybody Variable", sans-serif'
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'
    g.strokeStyle = '#fff'; g.lineWidth = 9
    g.strokeText(text, 512, 138, 980)
  }), [text])
  const base = useMemo(() => new THREE.Color(color), [color])
  useFrame(() => mat.current?.color.copy(base).multiplyScalar(1.3 + loud(p.place) * 1.6))
  return <mesh position={p.position}><planeGeometry args={[size * 4, size]} /><meshBasicMaterial ref={mat} map={tex} transparent toneMapped={false} depthWrite={false} /></mesh>
}

// ---- Blues Bar ----
function BluesBar({ inst, narrow }: { inst: Inst; narrow: boolean }) {
  const wall = useMemo(() => {
    const t = canvasTex(512, 512, (g) => {
      g.fillStyle = '#2b1416'; g.fillRect(0, 0, 512, 512)
      for (let r = 0; r < 16; r++) for (let c = -1; c < 8; c++) {
        g.fillStyle = `hsl(${8 + Math.random() * 10} ${38 + Math.random() * 14}% ${20 + Math.random() * 9}%)`
        g.fillRect(c * 64 + (r % 2) * 32 + 2, r * 32 + 2, 60, 28)
      }
    })
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.repeat.set(7, 3)
    return t
  }, [])
  const spot = useRef<THREE.PointLight>(null)
  useFrame(() => { if (spot.current) spot.current.intensity = 60 + loud('blues') * 90 })
  const g = inst === 'guitar'
  return (
    <>
      <Rig look={g ? [-9, 0.2, 0] : [9, 0.4, 0]} w={g ? 12.6 : 12} h={7.5} tilt={0.12} />
      <ambientLight intensity={0.75} color="#ffd9bd" />
      <directionalLight position={[0, 5, 9]} intensity={1.4} color="#ffe2c4" />
      <pointLight ref={spot} position={[g ? -9 : 9, 5, 2]} color="#ff9a4d" />
      <mesh position={[0, 3, -4.5]}><planeGeometry args={[64, 24]} /><meshStandardMaterial map={wall} roughness={0.95} /></mesh>
      <mesh position={[0, -4.4, 2]} rotation-x={-Math.PI / 2}><planeGeometry args={[64, 16]} /><meshStandardMaterial color="#7a3f28" roughness={0.5} metalness={0.05} /></mesh>
      <Neon place="blues" text="12 bars" color="#ff7a45" size={2.2} position={[-9, 3.5, -4.3]} />
      <Neon place="blues" text="Last call" color="#58b7d6" size={2} position={[9, 4.2, -4.3]} />
      <group position={[-9, 0, 0]} rotation-x={-0.12}>
        <Fretboard inst="guitar" spacing={narrow ? 0.62 : 0.4} frets={narrow ? 9 : 12} />
        <group position={[5.0, 0, 0]}><GuitarBody color="#a3281f" scale={narrow ? 1.3 : 1} /></group>
      </group>
      {[-14.5, -3.2].map((x) => <group key={x} position={[x, -3, -3]}><mesh><boxGeometry args={[3, 2.8, 1.2]} /><meshStandardMaterial color="#1b1413" /></mesh><mesh position={[0, -0.25, 0.62]}><planeGeometry args={[2.6, 1.9]} /><meshStandardMaterial color="#8d7752" /></mesh></group>)}
      <group position={[9, -0.8, 0]}>
        <group rotation-x={-0.3}><Keys inst="piano" {...keyRange(narrow)} /></group>
        <mesh position={[0, 1.9, -1.4]}><boxGeometry args={[12.4, 3.4, 1.2]} /><meshPhysicalMaterial color="#4a1f14" roughness={0.3} clearcoat={0.8} /></mesh>
        {[-4.6, 4.6].map((x) => <group key={x} position={[x, 3.9, -1.3]}><mesh><cylinderGeometry args={[0.11, 0.13, 0.7, 16]} /><meshStandardMaterial color="#f0e8d6" /></mesh><mesh position-y={0.5}><sphereGeometry args={[0.09, 12, 12]} /><meshBasicMaterial color={[2.4, 1.5, 0.5]} toneMapped={false} /></mesh><pointLight position-y={0.6} intensity={8} color="#ffb060" /></group>)}
      </group>
    </>
  )
}

// ---- Havana Street ----
function House({ x, w, h, color, trim }: { x: number; w: number; h: number; color: string; trim: string }) {
  const cols = [-w / 4, w / 4]
  return (
    <group position={[x, -4 + h / 2, -7]}>
      <mesh><boxGeometry args={[w, h, 2]} /><meshStandardMaterial color={color} roughness={0.9} /></mesh>
      <mesh position={[0, h / 2, 0.2]}><boxGeometry args={[w + 0.3, 0.4, 2.2]} /><meshStandardMaterial color={trim} /></mesh>
      {cols.flatMap((c) => [0, 1].map((f) => {
        const y = -h / 2 + 1.9 + f * 4.4, lit = (Math.round(x * 3 + c) + f) % 3 !== 0
        return (
          <group key={c + '-' + f} position={[c, y, 1.02]}>
            <mesh><planeGeometry args={[1.5, 2.9]} /><meshBasicMaterial color={lit ? '#ffcf7a' : '#1d3b45'} /></mesh>
            <mesh position-y={1.45}><circleGeometry args={[0.75, 24, 0, Math.PI]} /><meshBasicMaterial color={lit ? '#ffb85c' : '#1d3b45'} /></mesh>
            {[-0.5, 0, 0.5].map((b) => <mesh key={b} position={[b, 0, 0.03]}><boxGeometry args={[0.07, 2.9, 0.05]} /><meshStandardMaterial color={trim} /></mesh>)}
            {f === 1 && <group position={[0, -1.2, 0.5]}><mesh position-y={-0.4}><boxGeometry args={[2.2, 0.14, 0.9]} /><meshStandardMaterial color={trim} /></mesh><mesh position={[0, 0.45, 0.4]}><boxGeometry args={[2.2, 0.07, 0.07]} /><meshStandardMaterial color="#18252b" /></mesh>{[-1, -0.6, -0.2, 0.2, 0.6, 1].map((b) => <mesh key={b} position={[b, 0, 0.4]}><boxGeometry args={[0.05, 0.9, 0.05]} /><meshStandardMaterial color="#18252b" /></mesh>)}</group>}
          </group>
        )
      }))}
    </group>
  )
}
function HavanaStreet({ inst, narrow }: { inst: Inst; narrow: boolean }) {
  const bulbs = useRef<THREE.InstancedMesh>(null)
  const N = 70
  useEffect(() => {
    const m = new THREE.Matrix4()
    for (let i = 0; i < N; i++) {
      const x = -20 + (i / N) * 42
      bulbs.current?.setMatrixAt(i, m.setPosition(x, 6.6 - Math.abs(Math.sin((x / 7) * Math.PI)) * 1.1, -3.5))
    }
    if (bulbs.current) bulbs.current.instanceMatrix.needsUpdate = true
  }, [])
  const mat = useRef<THREE.MeshBasicMaterial>(null)
  useFrame(() => mat.current?.color.setRGB(1, 0.72, 0.36).multiplyScalar(1 + loud('havana') * 2.4))
  const c = inst === 'congas'
  return (
    <>
      <Rig look={c ? [-7, -0.6, 0] : [8, 0.3, 0]} w={c ? 8 : 12.4} h={c ? 8.4 : 7.5} tilt={c ? 0.72 : 0.08} />
      <ambientLight intensity={1} color="#bfe6ee" /><directionalLight position={[-4, 8, 8]} intensity={2} color="#ffd9a3" />
      <pointLight position={[0, 5, -2]} intensity={60} color="#ffb45e" />
      {[[-19, 7, 10.5, '#d9765a', '#f2dcb8'], [-11.6, 7, 11.8, '#3f9c98', '#f0e3c4'], [-4, 7.4, 10, '#e3b04f', '#f6ead0'], [3.8, 7.4, 11.4, '#c9657a', '#f2dcb8'], [11.5, 7.2, 10.4, '#4d8fb8', '#f0e3c4'], [19, 7, 11.6, '#7fae72', '#f6ead0']].map((h) => <House key={h[0]} x={h[0] as number} w={h[1] as number} h={h[2] as number} color={h[3] as string} trim={h[4] as string} />)}
      <mesh position={[0, -4, 0]} rotation-x={-Math.PI / 2}><planeGeometry args={[70, 24]} /><meshStandardMaterial color="#5b6d70" roughness={0.6} metalness={0.15} /></mesh>
      <instancedMesh ref={bulbs} args={[undefined, undefined, N]} frustumCulled={false}><sphereGeometry args={[0.1, 10, 10]} /><meshBasicMaterial ref={mat} toneMapped={false} /></instancedMesh>
      <group position={[-7, -4, 0]}><Congas /></group>
      <group position={[8, 0, 0]} rotation-x={-0.1}><Fretboard inst="bass" spacing={narrow ? 0.72 : 0.5} frets={narrow ? 9 : 12} /><group position={[5, 0, 0]}><GuitarBody color="#1e6a78" scale={1.05} /></group></group>
    </>
  )
}

// ---- House Club ----
function Wall() {
  const ref = useRef<THREE.InstancedMesh>(null)
  const cols = 32, rows = 12
  const data = useMemo(() => new Uint8Array(512), [])
  const col = useMemo(() => new THREE.Color(), [])
  useEffect(() => {
    const m = new THREE.Matrix4()
    for (let i = 0; i < cols * rows; i++) ref.current?.setMatrixAt(i, m.setPosition(((i % cols) - cols / 2 + 0.5) * 1.05, Math.floor(i / cols) * 0.85 - 3, -8))
    if (ref.current) ref.current.instanceMatrix.needsUpdate = true
  }, [])
  useFrame(() => {
    if (!ref.current) return
    buses.house.scope.getByteFrequencyData(data)
    for (let x = 0; x < cols; x++) {
      const k = Math.abs(x - cols / 2 + 0.5) / (cols / 2)
      const v = (data[Math.floor(1 + k ** 2 * 180)] / 255) * rows
      for (let y = 0; y < rows; y++) {
        const on = y < v
        col.setHSL((0.78 + k * 0.2 + y * 0.008) % 1, 0.75, on ? 0.3 : 0.07).multiplyScalar(on && y > v - 1.2 ? 2 : 1)
        ref.current.setColorAt(y * cols + x, col)
      }
    }
    ref.current.instanceColor!.needsUpdate = true
  })
  return <instancedMesh ref={ref} args={[undefined, undefined, cols * rows]} frustumCulled={false}><boxGeometry args={[0.9, 0.7, 0.1]} /><meshBasicMaterial toneMapped={false} /></instancedMesh>
}
function Lasers() {
  const ref = useRef<THREE.Group>(null)
  useFrame(({ clock }) => ref.current?.children.forEach((l, i) => {
    l.rotation.z = (i - 2.5) * 0.28 + (calm ? 0 : Math.sin(clock.elapsedTime * 0.4 + i * 1.3) * 0.35)
    ;((l.children[0] as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = 0.1 + glowOf('drums', 'kick') * 0.3
  }))
  return <group ref={ref} position={[0, 9, -5]}>{Array.from({ length: 6 }, (_, i) => <group key={i} position-x={(i - 2.5) * 5}><mesh position-y={-9}><cylinderGeometry args={[0.02, 0.14, 18, 8, 1, true]} /><meshBasicMaterial color={['#ff6fae', '#6fd6ff', '#b98bff'][i % 3]} transparent blending={THREE.AdditiveBlending} depthWrite={false} /></mesh></group>)}</group>
}
function HouseClub({ inst, narrow }: { inst: Inst; narrow: boolean }) {
  const d = inst === 'drums'
  return (
    <>
      <Rig look={d ? [-8, 0, 0] : [8, 0.6, 0]} w={d ? 9.6 : 12.6} h={d ? 6.6 : 7} tilt={0.14} />
      <ambientLight intensity={1} color="#cbbcff" /><directionalLight position={[2, 5, 8]} intensity={1.8} /><pointLight position={[-8, 3, 3]} intensity={30} color="#ff6fae" /><pointLight position={[8, 3, 3]} intensity={30} color="#6fd6ff" />
      <Wall /><Lasers />
      <mesh position={[0, -4.2, 0]} rotation-x={-Math.PI / 2}><planeGeometry args={[70, 26]} /><meshStandardMaterial color="#4a3a78" roughness={0.4} metalness={0.2} /></mesh>
      <group position={[-8, 0, 0]} rotation-x={-0.25}><DrumMachine /></group>
      <group position={[8, -0.7, 0]} rotation-x={-0.25}><SynthBody /><Keys inst="synth" low={narrow ? 57 : 48} high={narrow ? 76 : 79} /></group>
    </>
  )
}

const SCENES: Record<PlaceId, (p: { inst: Inst; narrow: boolean }) => ReactNode> = { observatory: Observatory, blues: BluesBar, havana: HavanaStreet, house: HouseClub }
export default function Stage({ place, inst, bg, narrow }: { place: PlaceId; inst: Inst; bg: string; narrow: boolean }) {
  const Scene = SCENES[place]
  return (
    <Canvas flat dpr={[1, 2]} camera={{ fov: 38, near: 0.1, far: 80 }} style={{ touchAction: 'none' }} aria-hidden="true">
      <color attach="background" args={[bg]} />
      <fog attach="fog" args={[bg, 22, 52]} />
      <Scene inst={inst} narrow={narrow} />
      {!narrow && <EffectComposer multisampling={4}><Bloom mipmapBlur luminanceThreshold={1} intensity={0.9} /></EffectComposer>}
    </Canvas>
  )
}
