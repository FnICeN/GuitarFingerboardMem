import { id, midi, mod, positions, type Pos } from './theory'
export type Mode = 'find' | 'read' | 'chord' | 'lesson'
export type Entry = Pos & {
  uid: string
  time: number
  mode: Mode
  ok: boolean
  audio: boolean | null
  ms: number | null
  hint: boolean
  real: boolean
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
      !['find', 'read', 'chord', 'lesson'].includes(e.mode) ||
      ![e.ok, e.hint, e.real].every((x) => typeof x === 'boolean') ||
      !(e.audio === null || typeof e.audio === 'boolean') ||
      !(e.ms === null || int(e.ms, 0, 86400000))
    )
      throw Error('备份中有无效记录')
    const { uid, time, s, f, mode, ok, hint, real, audio, ms } = e
    result.set(uid, { uid, time, s, f, mode, ok, hint, real, audio, ms })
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
export const isPosition = (e: Entry) => e.mode === 'find' || e.mode === 'read'
export function byPosition(rows: Entry[]) {
  const map = new Map<string, Entry[]>()
  for (const row of rows) {
    const k = id(row)
    if (!map.has(k)) map.set(k, [])
    map.get(k)!.push(row)
  }
  return map
}
export function choose(
  rows: Entry[],
  mode: Mode,
  lo: number,
  hi: number,
  string: number,
  previous?: Pos,
) {
  const history = rows.filter((e) => e.mode === mode)
  const map = byPosition(history)
  const last = history.slice(-3).map(id)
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
export function matching(target: Pos, lo: number, hi: number) {
  return positions(lo, hi).filter((p) => p.s === target.s && mod(midi(p)) === mod(midi(target)))
}
