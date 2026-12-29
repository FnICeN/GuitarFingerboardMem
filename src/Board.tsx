import { useEffect, useRef, type CSSProperties } from 'react'
import { ChevronDown, ChevronLeft, ChevronRight, EyeOff, Hash, Music2 } from 'lucide-react'
import { degree, id, midi, mod, note, place, range, spell, strings, types, type Pos } from './theory'

export type LabelMode = '音名' | '音程' | '隐藏'
export type Mark = { label?: string; color?: number; outline?: boolean; flash?: boolean; tag?: string }
export type Display = { max: number; flats: boolean; labels: LabelMode }
export function tone(p: Pos, root: number, t: number, d: Display): Mark {
  const pitch = midi(p),
    diff = mod(pitch - root),
    index = types[t].ints.indexOf(diff)
  const text = index < 0 ? note(pitch, d.flats) : spell(root, t, d.flats)[index]
  return { color: index, label: d.labels === '音名' ? text : d.labels === '音程' ? degree[diff] : '' }
}
export function Picker({
  value,
  items,
  onChange,
  label,
}: {
  value: number
  items: string[]
  onChange: (n: number) => void
  label: string
}) {
  return (
    <label className="picker">
      {items[value]}
      <ChevronDown size={15} />
      <select value={value} aria-label={label} onChange={(e) => onChange(+e.target.value)}>
        {items.map((s, i) => (
          <option key={i} value={i}>
            {s}
          </option>
        ))}
      </select>
    </label>
  )
}
export function Seg({
  active,
  items,
  change,
  label,
}: {
  active: number
  items: string[]
  change: (n: number) => void
  label: string
}) {
  return (
    <div className="seg" role="group" aria-label={label}>
      {items.map((n, i) => (
        <button key={n} aria-pressed={i === active} onClick={() => change(i)}>
          {n}
        </button>
      ))}
    </div>
  )
}
export function LabelControl({
  value,
  onChange,
}: {
  value: LabelMode
  onChange: (v: LabelMode) => void
}) {
  return (
    <div className="seg" role="group" aria-label="显示方式">
      {(['音名', '音程', '隐藏'] as const).map((v, i) => {
        const Icon = [Music2, Hash, EyeOff][i]
        return (
          <button key={v} onClick={() => onChange(v)} aria-pressed={v === value}>
            <Icon size={15} />
            {v}
          </button>
        )
      })}
    </div>
  )
}
export function MiniShape({ ps, root }: { ps: Pos[]; root: number }) {
  const lo = Math.min(...ps.map((p) => p.f)),
    hi = Math.max(...ps.map((p) => p.f))
  const base = lo === 0 ? 1 : lo
  return (
    <svg viewBox="0 0 92 69" className="mini" aria-hidden>
      {range(0, 4).map((i) => (
        <path
          key={i}
          d={'M20 ' + (14 + i * 12) + 'H80'}
          stroke="currentColor"
          strokeWidth={!lo && !i ? 3 : 1}
          opacity={i ? 0.33 : 0.7}
        />
      ))}
      {strings.map((s) => (
        <path key={s} d={'M' + (80 - 12 * s) + ' 14v48'} stroke="currentColor" opacity=".48" />
      ))}
      {lo > 0 && (
        <text x={1} y={24} fill="currentColor" fontSize="11">
          {base}
        </text>
      )}
      {strings.map((s) => {
        const p = ps.find((p) => p.s === s),
          x = 80 - 12 * s
        if (!p || !p.f)
          return (
            <text key={s} x={x} y={10} textAnchor="middle" fill="currentColor" fontSize="11">
              {p ? '○' : '×'}
            </text>
          )
        return (
          <circle
            key={s}
            cx={x}
            cy={20 + 12 * (p.f - base)}
            r={4.65}
            fill={mod(midi(p) - root) === 0 ? '#198067' : 'currentColor'}
          />
        )
      })}
      <title>
        {lo}–{hi} 品
      </title>
    </svg>
  )
}
export function Board({
  lo = 0,
  hi,
  mark,
  onPick,
  focus,
  locked = false,
  activeString = -1,
  pressed,
  lit = [],
  desc = '吉他指板',
  flat = false,
}: {
  lo?: number
  hi: number
  mark: (p: Pos) => Mark | undefined
  onPick?: (p: Pos) => void
  focus?: number
  locked?: boolean
  activeString?: number
  pressed?: Pos[]
  lit?: Pos[]
  desc?: string
  flat?: boolean
}) {
  const scroll = useRef<HTMLDivElement>(null)
  const enabled = (s: number) => !!onPick && (activeString === -1 || s === activeString)
  const selected = pressed && new Set(pressed.map(id))
  const frets = range(Math.max(1, lo), hi),
    count = frets.length
  const jump = (amount: number) =>
    scroll.current?.scrollBy({ left: amount * scroll.current.clientWidth * 0.75, behavior: 'smooth' })
  useEffect(() => {
    const box = scroll.current
    if (!box) return
    const spot = box.querySelector<HTMLElement>('[data-fret="' + (focus ?? lo) + '"]')
    box.scrollLeft = spot
      ? Math.max(0, spot.offsetLeft - box.clientWidth / 2 + spot.offsetWidth / 2)
      : 0
  }, [lo, hi, focus])
  function cell(p: Pos) {
    const m = mark(p),
      litUp = lit.some((q) => id(p) === id(q))
    const cls =
      'spot ' +
      (m ? 'filled c' + (m.color ?? -1) : '') +
      (m?.outline ? ' ring' : '') +
      (m?.flash || litUp ? ' flash' : '')
    return (
      <button
        className={cls}
        key={id(p)}
        disabled={!enabled(p.s)}
        aria-pressed={selected?.has(id(p))}
        aria-label={place(p) + (locked ? '' : ' ' + note(midi(p), flat))}
        onClick={() => onPick?.(p)}
        data-pos={id(p)}
      >
        {(m || litUp) && <span className={(m?.label?.length ?? 0) > 2 ? 'tiny' : ''}>{m?.label}</span>}
      </button>
    )
  }
  return (
    <div className="instrument" role="group" aria-label={desc}>
      <div className="boardScroll" ref={scroll}>
        <div
          className={'board ' + (lo ? 'crop' : '')}
          style={{ '--count': count, '--unit': count > 16 ? '44px' : '50px' } as CSSProperties}
        >
          <div className="open" aria-label="空弦">
            <div className="fnum">{lo ? '弦' : '0'}</div>
            {strings.map((s) => {
              const p = { s, f: 0 },
                m = mark(p),
                isLit = lit.some((q) => id(q) === id(p))
              return (
                <button
                  key={s}
                  disabled={!!lo || !enabled(s)}
                  aria-pressed={lo ? undefined : selected?.has(id(p))}
                  data-pos={lo ? undefined : id(p)}
                  className={
                    'openCell ' +
                    (!lo && m ? 'filled c' + (m.color ?? -1) : '') +
                    (!lo && m?.outline ? ' ring' : '') +
                    (isLit ? ' flash' : '')
                  }
                  aria-label={lo ? s + 1 + ' 弦' : place(p)}
                  onClick={() => onPick?.(p)}
                >
                  <span>
                    {!lo && m?.label !== undefined ? m.label : pressed ? s + 1 + '弦' : note(midi(p))}
                  </span>
                </button>
              )
            })}
          </div>
          <div className="numbers">
            {frets.map((f) => (
              <div className={'fnum ' + (f % 12 === 0 ? 'octave' : '')} key={f} data-fret={f}>
                {f}
              </div>
            ))}
          </div>
          <div className="neck">
            <div className="inlays">
              {frets.map((f) => (
                <div key={f}>
                  {f % 12 === 0 ? (
                    <>
                      <i />
                      <i />
                    </>
                  ) : (
                    [3, 5, 7, 9].includes(f % 12) && <i />
                  )}
                </div>
              ))}
            </div>
            {strings.map((s) => (
              <div className={'wire w' + s} key={s} style={{ top: ((s + 0.5) / 6) * 100 + '%' }} />
            ))}
            <div className="cells">{strings.flatMap((s) => frets.map((f) => cell({ s, f })))}</div>
          </div>
        </div>
      </div>
      <div className="mobileScroll">
        <button onClick={() => jump(-1)} aria-label="向低品滑动">
          <ChevronLeft size={17} />
        </button>
        左右滑动指板
        <button onClick={() => jump(1)} aria-label="向高品滑动">
          <ChevronRight size={17} />
        </button>
      </div>
    </div>
  )
}
