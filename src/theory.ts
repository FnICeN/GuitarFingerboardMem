// Strings are indexed high to low, matching the drawing order on the board.
export const tuning = [64, 59, 55, 50, 45, 40]
export const sharp = 'C C♯ D D♯ E F F♯ G G♯ A A♯ B'.split(' ')
export const flat = 'C D♭ D E♭ E F G♭ G A♭ A B♭ B'.split(' ')
export const mod = (n: number) => ((n % 12) + 12) % 12
export const note = (n: number, flats = false) => (flats ? flat : sharp)[mod(n)]
export const pitchName = (n: number, flats = false) => note(n, flats) + (Math.floor(n / 12) - 1)
export const hz = (n: number) => 440 * 2 ** ((n - 69) / 12)
export type Pos = { s: number; f: number }
export const id = (p: Pos) => p.s + '-' + p.f
export const midi = (p: Pos) => tuning[p.s] + p.f
export const place = (p: Pos) => p.s + 1 + ' 弦 ' + (p.f === 0 ? '空弦' : p.f + ' 品')
export const range = (a: number, b: number) =>
  Array.from({ length: Math.max(b - a + 1, 0) }, (_, i) => i + a)
export const strings = range(0, 5)
export const positions = (lo: number, hi: number) =>
  strings.flatMap((s) => range(lo, hi).map((f) => ({ s, f })))
export const types = [
  { suffix: '', name: '大三和弦', ints: [0, 4, 7] },
  { suffix: 'm', name: '小三和弦', ints: [0, 3, 7] },
  { suffix: 'dim', name: '减三和弦', ints: [0, 3, 6] },
  { suffix: 'aug', name: '增三和弦', ints: [0, 4, 8] },
  { suffix: 'maj7', name: '大七和弦', ints: [0, 4, 7, 11] },
  { suffix: '7', name: '属七和弦', ints: [0, 4, 7, 10] },
  { suffix: 'm7', name: '小七和弦', ints: [0, 3, 7, 10] },
  { suffix: 'm7♭5', name: '半减七和弦', ints: [0, 3, 6, 10] },
]
export const degree = ['R', '♭2', '2', '♭3', '3', '4', '♭5', '5', '♯5', '6', '♭7', '7']
export const intervals = [
  '根音',
  '小二度',
  '大二度',
  '小三度',
  '大三度',
  '纯四度',
  '减五度',
  '纯五度',
  '增五度',
  '大六度',
  '小七度',
  '大七度',
]
export function spell(root: number, t: number, flats = false) {
  const letters = 'CDEFGAB',
    first = letters.indexOf(note(root, flats)[0])
  return types[t].ints.map((n, i) => {
    const letter = letters[(first + 2 * i) % 7]
    const diff = mod(root + n - sharp.indexOf(letter) + 6) - 6
    return letter + (diff < 0 ? '♭' : '♯').repeat(Math.abs(diff))
  })
}
export function fits(notes: Pos[], root: number, t: number) {
  const pcs = new Set(notes.map((p) => mod(midi(p) - root)))
  const ints = types[t].ints
  return pcs.size === ints.length && ints.every((i) => pcs.has(i))
}
export function analyze(notes: Pos[], flats = false) {
  if (notes.length < 3) return []
  const bass = mod(Math.min(...notes.map(midi)))
  const roots = [...new Set([bass, ...notes.map((p) => mod(midi(p)))])]
  return roots.flatMap((root) =>
    types.flatMap((type, t) => {
      if (!fits(notes, root, t)) return []
      const inv = type.ints.indexOf(mod(bass - root))
      const name = note(root, flats) + type.suffix + (inv ? '/' + spell(root, t, flats)[inv] : '')
      return [{ root, t, name, inv }]
    }),
  )
}
export function span(ps: Pos[]) {
  const frets = ps.map((p) => p.f).filter(Boolean)
  return frets.length ? Math.max(...frets) - Math.min(...frets) : 0
}

export const shapes = [
  { name: 'C', base: 0, frets: [-1, 3, 2, 0, 1, 0] },
  { name: 'A', base: 9, frets: [-1, 0, 2, 2, 2, 0] },
  { name: 'G', base: 7, frets: [3, 2, 0, 0, 0, 3] },
  { name: 'E', base: 4, frets: [0, 2, 2, 1, 0, 0] },
  { name: 'D', base: 2, frets: [-1, -1, 0, 2, 3, 2] },
]
export function caged(root: number, max: number) {
  return shapes.map((shape, i) => {
    const shift = mod(root - shape.base)
    const all = shape.frets.flatMap((f, j) => (f < 0 ? [] : [{ s: 5 - j, f: f + shift }]))
    return {
      i,
      name: shape.name,
      shift,
      all,
      ps: all.filter((p) => p.f <= max),
      complete: all.every((p) => p.f <= max),
    }
  })
}
export const common = (a: Pos[], b: Pos[]) => a.filter((p) => b.some((q) => id(p) === id(q)))

// Pick a compact way of sounding the displayed notes, preferring the root in the bass.
export function previewVoicing(root: number, t: number, lo: number, hi: number): Pos[] {
  const tones = types[t].ints
  const all = positions(lo, hi).filter((p) => tones.includes(mod(midi(p) - root)))
  let best: Pos[] = []
  let penalty = Infinity
  function search(chosen: Pos[], s: number, used: number[]) {
    if (chosen.length === tones.length) {
      const cost =
        span(chosen) * 4 +
        (used[0] === 0 ? 0 : 10) +
        (chosen[0].s - chosen.at(-1)!.s - chosen.length + 1) * 3 +
        Math.max(...chosen.map((p) => p.f)) / 20
      if (cost < penalty) {
        best = chosen
        penalty = cost
      }
      return
    }
    if (s + 1 < tones.length - chosen.length) return
    search(chosen, s - 1, used)
    for (const p of all) {
      if (p.s !== s) continue
      const pc = mod(midi(p) - root)
      if (used.includes(pc) || (chosen.length && midi(p) <= midi(chosen.at(-1)!))) continue
      search([...chosen, p], s - 1, [...used, pc])
    }
  }
  search([], 5, [])
  return best.length || lo === 0 ? best : previewVoicing(root, t, 0, hi)
}

// Generate playable examples on three adjacent strings. Evaluation accepts other valid voicings.
export function voicings(root: number, t: number, lo: number, hi: number) {
  const candidates = positions(lo, hi).filter((p) => types[t].ints.includes(mod(midi(p) - root)))
  const byString = strings.map((s) => candidates.filter((p) => p.s === s))
  const results: Pos[][] = []
  for (let s = 0; s < 4; s++)
    for (const a of byString[s])
      for (const b of byString[s + 1])
        for (const c of byString[s + 2]) {
          const ps = [c, b, a]
          if (span(ps) <= 3 && fits(ps, root, t)) results.push(ps)
        }
  return results.sort(
    (a, b) => span(a) - span(b) || Math.max(...a.map((p) => p.f)) - Math.max(...b.map((p) => p.f)),
  )
}
