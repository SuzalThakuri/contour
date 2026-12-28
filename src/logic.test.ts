import test from 'node:test'
import assert from 'node:assert/strict'
import { ARPEGGIOS, INTERVALS, MODES, ROOTS, SCALES, loopScore, midi, modeParent, nearestStep, overlay, overlayMap, pcOf, semis, spell, timingWords } from './theory.ts'
import { LESSONS } from './lessons.ts'

const names = (root: string, degs: string) => degs.split(' ').map((d) => spell(root, d)).join(' ')

test('notes are spelled correctly', () => {
  assert.equal(names('E♭', SCALES[0].degs), 'E♭ F G A♭ B♭ C D')
  assert.equal(names('F♯', SCALES[0].degs), 'F♯ G♯ A♯ B C♯ D♯ E♯')
  assert.equal(names('A', 'b3 b5 b7'), 'C E♭ G')
  assert.equal(midi('A4'), 69)
  assert.equal(midi('Eb3'), 51)
})
test('each root is a fifth above the last', () => ROOTS.forEach((r, i) => assert.equal((pcOf(r) + 7) % 12, pcOf(ROOTS[(i + 1) % 12]))))
test('modes share every note with their parent major', () => {
  for (const r of ROOTS) for (const m of MODES) {
    const pcs = (root: string, d: string) => [...overlayMap(overlay(root, d)).keys()].sort().join()
    assert.equal(pcs(r, m.degs), pcs(modeParent(r, m.id).name, MODES[0].degs))
  }
  assert.equal(modeParent('D', 'dorian').name, 'C')
})
test('interval sizes and ratios agree to within a quarter of a semitone', () =>
  INTERVALS.forEach((v, i) => {
    assert.equal(semis(v.degs.split(' ')[1]), i + 1)
    assert.ok(Math.abs(12 * Math.log2(v.ratio[0] / v.ratio[1]) - (i + 1)) < 0.25, v.name)
  }))
test('swing moves the target for odd steps', () => {
  assert.deepEqual(nearestStep(4.1).step, 4)
  assert.equal(nearestStep(5.3, 0.3).off.toFixed(3), '0.000')
  assert.equal(nearestStep(-0.2).step, 0)
})
test('a loop passes at 80% and fails with strays or old hits', () => {
  const hit = (step: number, ok = true) => ({ step, ok })
  assert.ok(loopScore([0, 3, 6, 10].map((s) => hit(s)), 15, 16, 5).pass)
  assert.ok(!loopScore([0, 3, 6].map((s) => hit(s)), 15, 16, 5).pass)
  assert.ok(!loopScore([0, 3, 6, 10].map((s) => hit(s)), 40, 16, 5).pass)
  assert.ok(!loopScore([hit(0), hit(3), hit(6), hit(10), hit(1, false), hit(2, false)], 15, 16, 5).pass)
})
test('timing feedback names the right side of the beat', () => {
  assert.match(timingWords([-0.05, -0.04, -0.05, -0.06]), /ahead/)
  assert.match(timingWords([0.05, 0.04, 0.05, 0.06]), /behind/)
  assert.match(timingWords([0.01, -0.01, 0, 0.01]), /Locked/)
})
test('lessons are well formed and every note task can be solved', () => {
  assert.equal(new Set(LESSONS.map((l) => l.id)).size, LESSONS.length)
  for (const l of LESSONS) for (const s of l.steps) {
    if (s.task?.t === 'rhythm') for (const k of Object.keys(s.task.pattern)) assert.ok(Number(k) < s.task.len, l.id)
    if (s.task?.t === 'seq' && s.show) {
      const shown = overlayMap(overlay(...s.show))
      for (const n of s.task.notes) assert.ok(shown.has(n % 12), `${l.id}: ${n} is asked for but not shown`)
    }
    if (s.task?.t === 'free') assert.ok(s.show, l.id)
  }
  assert.ok(ARPEGGIOS.length)
})
