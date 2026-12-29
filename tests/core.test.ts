import { test } from 'node:test'
import assert from 'node:assert/strict'
import 'fake-indexeddb/auto'
import { detect } from '../src/audio'
import {
  tuning,
  positions,
  mod,
  midi,
  range,
  voicings,
  fits,
  caged,
  analyze,
  hz,
  spell,
  span,
  types,
  common,
  previewVoicing,
} from '../src/theory'
import {
  choose,
  checkPosition,
  encode,
  decode,
  loadEntries,
  persist,
  record,
  summary,
  noteGroups,
  gradeAll,
  byPosition,
} from '../src/progress'

test('find all spans six strings and multiple octaves, including both bounds', () => {
  const groups = noteGroups({ lo: 0, hi: 12, string: -1 })
  const es = groups.get(4)!
  assert.deepEqual(
    es.map((p) => [p.s + 1, p.f]),
    [
      [1, 0],
      [1, 12],
      [2, 5],
      [3, 9],
      [4, 2],
      [5, 7],
      [6, 0],
      [6, 12],
    ],
  )
  assert.equal(gradeAll(es, [...es].reverse()).ok, true)
  assert.equal(gradeAll(es, [...es, { s: 4, f: 2 }]).ok, false)
  assert.equal(gradeAll(es, es.slice(1)).ok, false)
  assert.equal(gradeAll(es, []).ok, false)
  assert.deepEqual(noteGroups({ lo: 3, hi: 20, string: 2 }).get(0), [
    { s: 2, f: 5 },
    { s: 2, f: 17 },
  ])
  assert.deepEqual([...noteGroups({ lo: 3, hi: 4, string: 0 }).keys()], [7, 8])
})
test('one all-note question grades hits, omissions and wrong picks separately after backup', () => {
  const scope = { lo: 0, hi: 12, string: 5 }
  const expected = noteGroups(scope).get(4)!
  const selected = [
    { s: 5, f: 0 },
    { s: 5, f: 1 },
  ]
  const grade = gradeAll(expected, selected)
  assert.deepEqual(grade, {
    ok: false,
    hits: [selected[0]],
    missing: [{ s: 5, f: 12 }],
    extra: [selected[1]],
  })
  const row = record({
    ...expected[0],
    mode: 'all',
    real: false,
    audio: null,
    hint: false,
    ms: 3000,
    ok: grade.ok,
    attempt: { ...scope, selected },
  })
  const rows = decode(encode([row, row]))
  assert.deepEqual(rows, [row])
  const map = byPosition(rows)
  assert.equal(map.get('5-0')![0].ok, true)
  assert.equal(map.get('5-12')![0].ok, false)
  assert.equal(map.get('5-1')![0].ok, false)
  assert.equal(map.size, 3)
  assert.equal(map.get('5-0')![0].ms, null)
  // The missed octave is the only weak position in this review window.
  assert.equal(choose(rows, 'find', 2, 12, 5).f, 12)
  assert.throws(() => decode(encode([{ ...row, audio: true }])))
  assert.throws(() => decode(encode([{ ...row, real: true }])))
  assert.throws(() =>
    decode(encode([{ ...row, attempt: { ...scope, selected: [selected[0], selected[0]] } }])),
  )
  assert.throws(() => decode(encode([{ ...row, ok: true }])))
  assert.throws(() => decode(encode([{ ...row, attempt: { ...scope, selected: [{ s: 0, f: 0 }] } }])))
})

test('backup replay agrees with the board for every pitch in mixed old and new records', () => {
  const old = record({
    s: 0,
    f: 1,
    mode: 'read',
    real: false,
    audio: null,
    hint: false,
    ms: 810,
    ok: true,
  })
  for (const string of [-1, 0, 1, 2, 3, 4, 5]) {
    for (const [lo, hi] of [
      [0, 24],
      [0, 12],
      [5, 17],
      [11, 13],
      [19, 24],
    ]) {
      const scope = { lo, hi, string }
      for (const ps of noteGroups(scope).values()) {
        const row = record({
          ...ps[0],
          mode: 'all',
          real: false,
          audio: null,
          hint: false,
          ms: 2600,
          ok: true,
          attempt: { ...scope, selected: ps },
        })
        const restored = decode(encode([old, row]))
        assert.deepEqual(restored, [old, row])
        assert.equal(byPosition([restored[1]]).size, ps.length)
      }
    }
  }
})

test('standard tuning, octave pattern and scale spelling', () => {
  assert.deepEqual(tuning, [64, 59, 55, 50, 45, 40])
  for (const p of positions(0, 12)) assert.equal(midi({ ...p, f: p.f + 12 }), midi(p) + 12)
  assert.equal(midi({ s: 2, f: 5 }), 60)
  assert.deepEqual(spell(0, 1), ['C', 'E♭', 'G'])
  assert.deepEqual(spell(6, 0), ['F♯', 'A♯', 'C♯'])
})
test('all five CAGED shapes are complete in 12 keys and include a three-string triad', () => {
  for (const n of range(0, 11)) {
    for (const form of caged(n, 15)) {
      assert.ok(form.complete)
      assert.ok(fits(form.ps, n, 0))
      assert.ok(
        range(0, 3).some((i) =>
          fits(
            form.ps.filter((p) => p.s >= i && p.s <= i + 2),
            n,
            0,
          ),
        ),
      )
    }
  }
  const forms = caged(0, 20)
  assert.deepEqual(common(forms[1].ps, forms[2].ps).map(midi), [55, 60, 64])
})
test('triads and inversions in playable spans, impossible questions rejected', () => {
  for (const n of range(0, 11))
    for (const t of [0, 1]) {
      const chords = voicings(n, t, 0, 15)
      assert.ok(chords.length)
      for (const ps of chords) {
        assert.ok(fits(ps, n, t))
        assert.ok(span(ps) <= 3)
        assert.ok(analyze(ps).some((m) => m.root === n && m.t === t))
      }
    }
  assert.deepEqual(voicings(1, 0, 0, 0), [])
  assert.equal(
    span([
      { s: 1, f: 0 },
      { s: 2, f: 7 },
    ]),
    0,
  )
  assert.equal(
    analyze([
      { s: 2, f: 0 },
      { s: 1, f: 1 },
      { s: 0, f: 0 },
    ])[0].name,
    'C/G',
  )
  assert.ok(
    fits(
      [
        { s: 2, f: 5 },
        { s: 1, f: 4 },
        { s: 0, f: 3 },
      ],
      0,
      1,
    ),
  )
  assert.ok(
    !fits(
      [
        { s: 2, f: 5 },
        { s: 1, f: 4 },
      ],
      0,
      1,
    ),
  )
  for (const [i, t] of types.entries()) {
    const notes = t.ints.map((offset, s) => ({ s, f: mod(offset - tuning[s]) }))
    assert.ok(analyze(notes).some((result) => result.t === i && result.root === 0))
  }
})
test('single-note detection from E2 through high frets with harmonics and silence', () => {
  for (const rate of [44100, 48000, 96000]) {
    const len = rate > 60000 ? 4096 : 2048
    assert.equal(detect(new Float32Array(len), rate), null)
    for (const n of [40, 45, 50, 55, 59, 60, 64, 71, 84, 88]) {
      const samples = Float32Array.from({ length: len }, (_, i) => {
        const x = (2 * Math.PI * hz(n) * i) / rate
        return 0.25 * Math.sin(x) + 0.17 * Math.sin(2 * x) + 0.035 * Math.sin(3 * x)
      })
      const heard = detect(samples, rate)
      assert.ok(heard !== null && Math.abs(heard - n) < 0.2, String(heard) + ' vs ' + n)
    }
  }
})
test('pitch and fret are independent and missing pitch remains null', () => {
  const goal = { s: 1, f: 5 }
  for (const [p, m, ok, audio] of [
    [goal, 64, true, true],
    [{ s: 0, f: 0 }, 64, false, true],
    [goal, 65, true, false],
    [goal, null, true, null],
  ] as const) {
    assert.deepEqual(checkPosition(goal, p, m), { ok, audio })
  }
})
test('each playable preview is in range with distinct strings and ascending pitches', () => {
  for (const root of range(0, 11))
    for (const t of types.keys()) {
      const ps = previewVoicing(root, t, 0, 20)
      assert.ok(fits(ps, root, t))
      assert.ok(
        ps.every(
          (p, i) => p.f <= 20 && p.f >= 0 && (!i || (p.s < ps[i - 1].s && midi(p) > midi(ps[i - 1]))),
        ),
      )
    }
})
test('progress, deduplication, validation and local persistence', async () => {
  const e = record({
    s: 2,
    f: 5,
    mode: 'find',
    ok: true,
    real: true,
    audio: false,
    hint: false,
    ms: 900,
  })
  assert.equal(summary([e, e]), 3)
  assert.equal(summary([e]), 0)
  assert.deepEqual(decode(encode([e, e])), [e])
  assert.throws(() => decode(encode([{ ...e, f: 26 }])))
  assert.throws(() => decode('{"version":2}'))
  await persist([e])
  await persist([e])
  assert.deepEqual(await loadEntries(), [e])
  const weak = { ...e, ok: false }
  const other = [1, 2, 3].map((f) => ({ ...e, f }))
  assert.equal(choose([weak, ...other], 'find', 0, 12, 2).f, 5)
})
