import { createRoot } from 'react-dom/client'
import { useState, useEffect, useRef, useMemo } from 'react'
import {
  AudioLines,
  ChartNoAxesColumn,
  ChevronRight,
  ChevronDown,
  Target,
  Layers3,
  Guitar,
  SlidersHorizontal,
  Volume2,
  VolumeX,
  X,
  Music,
  ArrowRight,
  RotateCcw,
  Headphones,
  Check,
  BookOpen,
  Settings2,
} from 'lucide-react'
import { Board, LabelControl, Picker, MiniShape, Seg, tone, type Display } from './Board'
import {
  note,
  types,
  caged,
  mod,
  midi,
  id,
  degree,
  range,
  place,
  pitchName,
  common,
  previewVoicing,
  type Pos,
} from './theory'
import { play, setVolume, stopNotes } from './audio'
import { loadEntries, persist, record, ordered, type Entry } from './progress'
import { Practice } from './Practice'
import { Lab, Lessons } from './Harmony'
import { Stats } from './Stats'
import { Legend, PlayButtons, RootSelect, Dialog, today, type Shared } from './shared'
import './style.css'

const tabs = ['指板探索', '记忆训练', 'CAGED', '和弦实验室', '学习记录']
const icons = [Guitar, Target, Layers3, AudioLines, ChartNoAxesColumn]
const titles = ['指板探索', '记忆训练', 'CAGED 学堂', '和弦实验室', '学习记录']
const subtitles = [
  '',
  '从位置认音，或根据音名定位。',
  '从五种指型出发，连接不同把位。',
  '选音、试听，探索和弦的不同按法。',
  '从练习结果中，找到接下来值得练的位置。',
]
function Daily({ p }: { p: Shared }) {
  const n = today(p.entries).length
  return (
    <div className="panel daily">
      <div className="between">
        <h3>
          <Target />
          今日练习
        </h3>
        <button className="link" onClick={() => p.go(4)}>
          查看记录
          <ChevronRight size={15} />
        </button>
      </div>
      <div className="row dailyBody">
        <div
          className="dial"
          style={{
            background: 'conic-gradient(var(--green) ' + Math.min(n * 10, 100) + '%, #e4ebe6 0)',
          }}
        >
          <div>
            <strong>{n}</strong>
            <small>/ 10 题</small>
          </div>
        </div>
        <div>
          <h4>{n >= 10 ? '已完成今日目标' : n ? '继续今天的练习' : '开始今天的练习'}</h4>
          <p>{n >= 10 ? '看看哪些品位还可以更熟练。' : '混合认音与找音，巩固指板记忆。'}</p>
          <button className="link emph" onClick={() => p.go(1)}>
            {n ? '继续训练' : '开始训练'} <ArrowRight size={16} />
          </button>
        </div>
      </div>
    </div>
  )
}
function Explore({ p }: { p: Shared }) {
  const { d, root, shape, t } = p
  const [mode, setMode] = useState(0)
  const [zone, setZone] = useState(0)
  const [selected, select] = useState<Pos | null>(null)
  const forms = caged(root, d.max),
    form = forms[shape]
  const [lo, hi] = zone === 0 ? [0, d.max] : zone === 1 ? [0, 12] : [12, d.max]
  const ps = form?.ps ?? []
  const chord = types[t]
  const match = (q: Pos) => chord.ints.includes(mod(midi(q) - root))
  function pickShape(i: number) {
    p.setShape(shape === i ? -1 : i)
    if (shape !== i) {
      setMode(0)
      p.changeType(0)
      setZone(0)
    }
    select(null)
  }
  function pick(q: Pos) {
    select(q)
    p.sound([q])
  }
  const pitches = useMemo(() => previewVoicing(root, t, lo, hi), [root, t, lo, hi])
  const overlap = shape >= 0 ? common(ps, forms[(shape + 1) % 5].ps) : []
  return (
    <>
      <section className="panel workbench">
        <div className="tools between">
          <div className="row">
            <div className="field">
              <span>根音</span>
              <RootSelect
                p={{
                  ...p,
                  keyChange: (n) => {
                    p.keyChange(n)
                    select(null)
                  },
                }}
              />
            </div>
            <div className="field">
              <span>显示</span>
              <Picker
                value={mode ? types.length : t}
                label="和弦类型"
                items={[...types.map((a) => a.name), '全部音名']}
                onChange={(i) => {
                  select(null)
                  setMode(Number(i === types.length))
                  p.setShape(-1)
                  if (i < types.length) p.changeType(i)
                }}
              />
            </div>
          </div>
          <div className="row">
            <LabelControl value={d.labels} onChange={(labels) => p.update({ labels })} />
            <span className="vline" />
            <Picker
              value={zone}
              items={['全指板', '0 – 12 品', '12 – ' + d.max + ' 品']}
              onChange={(v) => {
                setZone(v)
                select(null)
                p.setShape(-1)
              }}
              label="显示范围"
            />
          </div>
        </div>
        <Board
          lo={lo}
          hi={hi}
          flat={d.flats}
          focus={form?.shift}
          lit={p.lit}
          onPick={pick}
          mark={(q) => {
            const visible = form ? ps.some((x) => id(x) === id(q)) : mode || match(q)
            const active = !!selected && id(q) === id(selected)
            if (!visible && !active) return
            return { ...tone(q, root, t, d), outline: active || overlap.some((x) => id(q) === id(x)) }
          }}
        />
        <div className="between boardFoot">
          <Legend p={p} />
          {selected ? (
            <button className="soundInfo" onClick={() => select(null)}>
              {place(selected)} · {pitchName(midi(selected), d.flats)} ·{' '}
              {degree[mod(midi(selected) - root)]} <X size={14} />
            </button>
          ) : form ? (
            <span className="soft">
              {form.name} 型 ·{' '}
              {!form.complete
                ? '仅显示范围内位置'
                : overlap.length
                  ? '描边表示相邻指型共用音'
                  : '与下一型相隔八度边界'}
            </span>
          ) : null}
          <PlayButtons p={p} notes={form ? ps : pitches} />
        </div>
      </section>
      <div className="bottomPanels">
        <div className="panel shapePanel">
          <div className="between">
            <h3>
              <Layers3 />
              CAGED 指型 <span className="tag">{note(root, d.flats)} 大三和弦</span>
            </h3>
            <button className="link" onClick={() => p.go(2)}>
              进入学堂
              <ChevronRight size={15} />
            </button>
          </div>
          <div className="shapeList">
            {forms.map((item, i) => (
              <button key={i} aria-pressed={shape === i} onClick={() => pickShape(i)}>
                <MiniShape ps={item.all} root={root} />
                <b>{item.name} 型</b>
              </button>
            ))}
          </div>
        </div>
        <Daily p={p} />
      </div>
    </>
  )
}
function readSettings() {
  const config = { max: 20, flats: false, labels: '音名' as const, volume: 68 }
  try {
    const opts = JSON.parse(localStorage.getItem('fm.settings') || '{}')
    if (
      range(15, 24).includes(opts.max) &&
      typeof opts.flats === 'boolean' &&
      ['音名', '音程', '隐藏'].includes(opts.labels) &&
      Number.isInteger(opts.volume) &&
      opts.volume >= 0 &&
      opts.volume <= 100
    )
      return { ...config, ...opts }
  } catch {
    /* Storage may be disabled. */
  }
  return config
}
function App() {
  const [page, setPage] = useState(0),
    [root, keyChange] = useState(0),
    [t, changeType] = useState(0),
    [shape, setShape] = useState(-1)
  const [d, setD] = useState<Display & { volume: number }>(readSettings)
  const [modal, show] = useState(''),
    [entries, setEntries] = useState<Entry[]>([]),
    [warning, warn] = useState('')
  const [lit, light] = useState<Pos[]>([]),
    timers = useRef<number[]>([])
  function update(v: Partial<typeof d>) {
    setD((old) => ({ ...old, ...v }))
  }
  useEffect(() => {
    setVolume(d.volume / 100)
    try {
      localStorage.setItem('fm.settings', JSON.stringify(d))
    } catch {
      warn('浏览器限制了偏好设置的保存。')
    }
  }, [d])
  useEffect(() => {
    loadEntries()
      .then((rows) => setEntries((old) => merge(old, rows)))
      .catch(() => warn('无法打开本地数据库，本次记录仅在页面内保留。请在离开前导出备份。'))
  }, [])
  function merge(old: Entry[], rows: Entry[]) {
    return ordered([...new Map([...old, ...rows].map((e) => [e.uid, e])).values()])
  }
  function add(rows: Entry[]) {
    setEntries((old) => merge(old, rows))
    void persist(rows).catch(() => warn('自动保存失败，请导出备份后再离开。'))
  }
  function clear() {
    timers.current.forEach(clearTimeout)
    timers.current = []
    light([])
    stopNotes()
  }
  function sound(ps: Pos[], gap = 0.038) {
    clear()
    try {
      play(ps, gap)
    } catch {
      warn('当前设备无法播放声音，仍可继续指板练习。')
    }
    ps.forEach((q, i) =>
      timers.current.push(
        window.setTimeout(() => light((old) => (gap > 0.2 ? [q] : [...old, q])), i * gap * 1000),
      ),
    )
    timers.current.push(window.setTimeout(() => light([]), gap * 1000 * ps.length + 450))
  }
  function go(i: number) {
    if (i === page) return
    clear()
    setPage(i)
    setShape(-1)
    window.scrollTo(0, 0)
  }
  const p: Shared = {
    d,
    root,
    t,
    shape,
    entries,
    update,
    keyChange,
    changeType,
    setShape,
    go,
    sound,
    stopPlayback: clear,
    lit,
    save: (row) => add([record(row)]),
  }
  const Speaker = d.volume ? Volume2 : VolumeX
  return (
    <>
      <header className="top">
        <div className="headerInner">
          <button className="brand" onClick={() => go(0)}>
            <img src="./mark.svg" alt="" width={36} />
            FingerMem
          </button>
          <nav>
            {tabs.map((name, i) => {
              const Icon = icons[i]
              return (
                <button key={name} aria-current={i === page ? 'page' : undefined} onClick={() => go(i)}>
                  <Icon size={17} />
                  {name}
                </button>
              )
            })}
          </nav>
          <div className="row smallgap">
            <button aria-label="音量" className="icon" onClick={() => show('音量')}>
              <Speaker />
            </button>
            <button className="icon" aria-label="偏好设置" onClick={() => show('偏好设置')}>
              <Settings2 />
            </button>
          </div>
        </div>
      </header>
      <main>
        <div className="between heading">
          <div>
            <h1>{titles[page]}</h1>
            {page === 0 ? (
              <button className="tuning" onClick={() => show('偏好设置')}>
                <Guitar size={16} />
                民谣吉他 <i />
                标准调弦 <b>E A D G B E</b>
                <i />
                {d.max} 品 <ChevronDown size={14} />
              </button>
            ) : (
              <p>{subtitles[page]}</p>
            )}
          </div>
          {page === 0 ? (
            <button className="primary" onClick={() => go(1)}>
              <Target size={18} />
              开始训练
            </button>
          ) : page === 1 ? (
            <span className="tag">
              <Headphones size={15} /> 标准调弦
            </span>
          ) : page === 2 ? (
            <button className="secondary" onClick={() => go(3)}>
              <Music size={16} />
              和弦实验室
            </button>
          ) : page === 3 ? (
            <button className="secondary" onClick={() => go(2)}>
              <BookOpen size={16} />
              CAGED 学堂
            </button>
          ) : null}
        </div>
        {warning && (
          <div role="alert" className="notice">
            {warning}
          </div>
        )}
        {page === 0 ? (
          <Explore p={p} />
        ) : page === 1 ? (
          <Practice p={p} key={d.max} />
        ) : page === 2 ? (
          <Lessons p={p} key={d.max} />
        ) : page === 3 ? (
          <Lab p={p} key={d.max} />
        ) : (
          <Stats p={p} add={add} />
        )}
      </main>
      {modal && (
        <Dialog title={modal} close={() => show('')}>
          <div className="between">
            <Speaker size={18} />
            <input
              aria-label="播放音量"
              type="range"
              min={0}
              max={100}
              value={d.volume}
              onChange={(e) => update({ volume: +e.target.value })}
            />
            {d.volume}%
          </div>
          {modal === '偏好设置' && (
            <>
              <div className="between">
                <span>
                  <SlidersHorizontal size={16} /> 最高品位
                </span>
                <Picker
                  items={range(15, 24).map((n) => n + ' 品')}
                  label="最高品位"
                  value={d.max - 15}
                  onChange={(n) => update({ max: n + 15 })}
                />
              </div>
              <p>调整最高品位将重新开始当前练习，已提交的成绩会保留。</p>
              <div className="between">
                音名偏好
                <Seg
                  label="升降号"
                  active={+d.flats}
                  items={['升号 ♯', '降号 ♭']}
                  change={(v) => update({ flats: !!v })}
                />
              </div>
              <p>和弦中的音名按和弦构成拼写。练习进度保存在本地，可在学习记录中导出。</p>
            </>
          )}
          <div className="between">
            <button className="textBtn" onClick={() => sound([{ s: 4, f: 3 }])}>
              <RotateCcw size={15} />
              试听 C3
            </button>
            <button className="primary" onClick={() => show('')}>
              <Check size={16} />
              完成
            </button>
          </div>
        </Dialog>
      )}
    </>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
