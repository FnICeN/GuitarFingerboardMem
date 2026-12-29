import { id, midi, mod, positions, type Pos } from './theory'
export type Mode = 'find' | 'read' | 'chord' | 'lesson' | 'all'
export type Scope = { lo: number; hi: number; string: number } // -1 means all six strings
export type AllAttempt = Scope & { selected: Pos[] }

export function inScope(p: Pos, scope: Scope) {
  return p.f >= scope.lo && p.f <= scope.hi && (scope.string === -1 || scope.string === p.s)
}

export function noteGroups(scope: Scope) {
  const groups = new Map<number, Pos[]>()
  for (const p of positions(scope.lo, scope.hi)) {
    if (!inScope(p, scope)) continue
    const pc = mod(midi(p))
    if (!groups.has(pc)) groups.set(pc, [])
    groups.get(pc)!.push(p)
  }
  return groups
}

// Rebuild only the target pitch class when replaying a large practice history.
function targetsFor(target: Pos, scope: Scope) {
  const result: Pos[] = []
  const first = scope.string === -1 ? 0 : scope.string
  const last = scope.string === -1 ? 5 : scope.string
  for (let s = first; s <= last; s++) {
    const start = scope.lo + mod(midi(target) - midi({ s, f: scope.lo }))
    for (let f = start; f <= scope.hi; f += 12) result.push({ s, f })
  }
  return result
}

export function gradeAll(expected: Pos[], selected: Pos[]) {
  const answer = new Set(expected.map(id))
  const picks = new Set(selected.map(id))
  const hits = expected.filter((p) => picks.has(id(p)))
  const missing = expected.filter((p) => !picks.has(id(p)))
  const extra = selected.filter((p) => !answer.has(id(p)))
  return { hits, missing, extra, ok: expected.length > 0 && !missing.length && !extra.length }
}

export type Entry = Pos & {
  uid: string
  time: number
  mode: Mode
  ok: boolean
  audio: boolean | null
  ms: number | null
  hint: boolean
  real: boolean
  attempt?: AllAttempt
}
export type Draft = Omit<Entry, 'uid' | 'time'>
export function record(data: Draft): Entry {
  const code = Array.from(crypto.getRandomValues(new Uint32Array(4)), (n) =>
    n.toString(16).padStart(8, '0'),
  ).join('')
  return { ...data, uid: code, time: Date.now() }
}
export function decode(input: string): Entry[] {
  const v = JSON.parse(input)
  if (
    v?.format !== 'FingerMem' ||
    v.version !== 1 ||
    !Array.isArray(v.entries) ||
    v.entries.length > 150000
  )
    throw Error('文件格式或版本不支持')
  const result = new Map<string, Entry>()
  const int = (n: number, a: number, b: number) => Number.isSafeInteger(n) && n >= a && n <= b
  for (const e of v.entries) {
    if (
      !e ||
      typeof e.uid !== 'string' ||
      !/^[a-f0-9]{32}$/.test(e.uid) ||
      !int(e.time, 1, Date.now() + 86400000) ||
      !int(e.s, 0, 5) ||
      !int(e.f, 0, 24) ||
      !['find', 'read', 'all', 'chord', 'lesson'].includes(e.mode) ||
      ![e.ok, e.hint, e.real].every((x) => typeof x === 'boolean') ||
      !(e.audio === null || typeof e.audio === 'boolean') ||
      !(e.ms === null || int(e.ms, 0, 86400000))
    )
      throw Error('备份中有无效记录')
    const { uid, time, s, f, mode, ok, hint, real, audio, ms } = e
    const row: Entry = { uid, time, s, f, mode, ok, hint, real, audio, ms }
    if (mode === 'all') {
      const { lo, hi, string, selected } = e.attempt ?? {}
      const scope = { lo, hi, string }
      if (
        real ||
        audio !== null ||
        !int(lo, 0, 24) ||
        !int(hi, lo, 24) ||
        !int(string, -1, 5) ||
        !inScope(row, scope) ||
        !Array.isArray(selected) ||
        selected.length > 150 ||
        !selected.every((p) => p && int(p.s, 0, 5) && int(p.f, 0, 24) && inScope(p, scope)) ||
        new Set(selected.map(id)).size !== selected.length ||
        gradeAll(targetsFor(row, scope), selected).ok !== ok
      )
        throw Error('找全音名的记录无效')
      row.attempt = { ...scope, selected: selected.map(({ s, f }: Pos) => ({ s, f })) }
    }
    result.set(uid, row)
  }
  return [...result.values()]
}
export const encode = (entries: Entry[]) => JSON.stringify({ format: 'FingerMem', version: 1, entries })
export const ordered = (entries: Entry[]) => entries.sort((a, b) => a.time - b.time)
export function database(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('FingerMem', 1)
    req.onupgradeneeded = () => req.result.createObjectStore('practice', { keyPath: 'uid' })
    req.onerror = () => reject(req.error)
    req.onsuccess = () => resolve(req.result)
  })
}
export async function loadEntries(): Promise<Entry[]> {
  const db = await database()
  return new Promise((resolve, reject) => {
    const req = db.transaction('practice').objectStore('practice').getAll()
    req.onsuccess = () => resolve(ordered(req.result))
    req.onerror = () => reject(req.error)
    db.close()
  })
}
export async function persist(entries: Entry[]) {
  const db = await database()
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction('practice', 'readwrite'),
      store = tx.objectStore('practice')
    for (const e of entries) store.put(e)
    tx.oncomplete = () => resolve()
    tx.onabort = () => reject(tx.error)
    db.close()
  })
}
export const median = (rows: Entry[]) => {
  const a = rows.flatMap((r) => (r.ms !== null && r.ok && !r.hint ? [r.ms] : [])).sort((a, b) => a - b)
  return a.length ? (a[Math.floor((a.length - 1) / 2)] + a[Math.floor(a.length / 2)]) / 2 : null
}
export const independent = (e: Entry) => e.ok && !e.hint
export function summary(rows: Entry[]) {
  const latest = rows.slice(-8)
  const pct = latest.filter(independent).length / latest.length
  const speed = median(latest.filter((e) => !e.real))
  return rows.length < 2 ? 0 : pct < 0.6 ? 1 : pct < 0.85 || (speed ?? 0) > 4500 ? 2 : 3
}
export const isPosition = (e: Entry) => e.mode === 'find' || e.mode === 'read' || e.mode === 'all'
export function byPosition(rows: Entry[]) {
  const map = new Map<string, Entry[]>()
  function add(row: Entry) {
    const k = id(row)
    if (!map.has(k)) map.set(k, [])
    map.get(k)!.push(row)
  }
  for (const row of rows) {
    if (!row.attempt) {
      add(row)
      continue
    }
    // Store a single question, but evaluate each position independently on the heatmap.
    const expected = targetsFor(row, row.attempt)
    const { hits, missing, extra } = gradeAll(expected, row.attempt.selected)
    const single = { ...row, attempt: undefined, ms: null }
    for (const p of hits) add({ ...single, ...p, ok: true })
    for (const p of [...missing, ...extra]) add({ ...single, ...p, ok: false })
  }
  return map
}
export function choose(
  rows: Entry[],
  mode: 'find' | 'read',
  lo: number,
  hi: number,
  string: number,
  previous?: Pos,
) {
  const history = rows.filter((e) => e.mode === mode || (mode === 'find' && e.mode === 'all'))
  const map = byPosition(history)
  // An all-note record's anchor is not necessarily a position the learner selected.
  const last = history
    .filter((e) => e.mode === mode)
    .slice(-3)
    .map(id)
  const now = Date.now()
  const pool = positions(lo, hi).filter((p) => string === -1 || p.s === string)
  const score = (p: Pos) => {
    const r = map.get(id(p)) || [],
      e = r.at(-1)
    if (previous && id(previous) === id(p) && pool.length > 1) return -100
    if (last.includes(id(p)) && pool.length > 4) return -20 + Math.random()
    if (!e) return 3 + Math.random() * 4
    const streak = r
      .slice(-3)
      .reverse()
      .findIndex((x) => !independent(x))
    const days = streak === -1 ? [0, 1, 3, 7][Math.min(3, r.length)] : [0, 1, 3][streak]
    const due = e.time + days * 86400000 <= now
    if (!independent(e)) return 8 + Math.random() * 3
    return (due ? 5 : 0) + (summary(r) === 2 ? 2 : 0) + Math.random() * 3
  }
  return pool.map((p) => ({ p, value: score(p) })).sort((a, b) => b.value - a.value)[0].p
}
export function checkPosition(target: Pos, selected: Pos, detected: number | null) {
  return {
    ok: id(target) === id(selected),
    audio: detected === null ? null : detected === midi(target),
  }
}
