import { useEffect, useRef, type ReactNode } from 'react'
import { AudioLines, Play, X } from 'lucide-react'
import { Picker, type Display } from './Board'
import { flat, sharp, spell, type Pos } from './theory'
import type { Entry, Draft } from './progress'

export type Shared = {
  d: Display
  root: number
  t: number
  shape: number
  entries: Entry[]
  update: (v: Partial<Display>) => void
  keyChange: (n: number) => void
  changeType: (n: number) => void
  setShape: (n: number) => void
  go: (i: number) => void
  sound: (notes: Pos[], gap?: number) => void
  stopPlayback: () => void
  lit: Pos[]
  save: (e: Draft) => void
}
export function RootSelect({ p }: { p: Shared }) {
  return <Picker value={p.root} items={p.d.flats ? flat : sharp} onChange={p.keyChange} label="根音" />
}
export function ShapePick({ p }: { p: Shared }) {
  return (
    <Picker
      value={p.shape + 1}
      items={['关闭', 'C 型', 'A 型', 'G 型', 'E 型', 'D 型']}
      onChange={(v) => p.setShape(v - 1)}
      label="CAGED 提示"
    />
  )
}
export function PlayButtons({ p, notes }: { p: Shared; notes: Pos[] }) {
  const sorted = [...notes].sort((a, b) => b.s - a.s)
  return (
    <div className="row smallgap">
      <button className="textBtn" disabled={!notes.length} onClick={() => p.sound(sorted, 0.4)}>
        <AudioLines size={17} />
        分解试听
      </button>
      <button className="solid" disabled={!notes.length} onClick={() => p.sound(sorted)}>
        <Play size={15} fill="currentColor" />
        扫弦
      </button>
    </div>
  )
}
export function Legend({ p, root = p.root, t = p.t }: { p: Shared; root?: number; t?: number }) {
  return (
    <div className="legend">
      {spell(root, t, p.d.flats).map((name, i) => (
        <span key={i} className={'c' + i}>
          <b />
          {['根音', '三音', '五音', '七音'][i]} <strong>{name}</strong>
        </span>
      ))}
    </div>
  )
}
export const today = (entries: Entry[]) =>
  entries.filter((r) => new Date(r.time).toDateString() === new Date().toDateString())
export function Dialog({
  title,
  close,
  children,
}: {
  title: string
  close: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    ref.current?.showModal()
  }, [])
  return (
    <dialog
      ref={ref}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div className="modal">
        <div className="between">
          <h3>{title}</h3>
          <button className="icon" onClick={close} aria-label="关闭">
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}
