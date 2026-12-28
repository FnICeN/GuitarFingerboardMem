import { useEffect, useState } from 'react'
import { ArrowRight, Check, Lightbulb, Mic, RotateCcw, ChevronRight } from 'lucide-react'
import { Board, Picker, LabelControl, Seg, tone, MiniShape } from './Board'
import { Legend, PlayButtons, RootSelect, ShapePick, type Shared } from './shared'
import {
  id,
  caged,
  common,
  midi,
  range,
  mod,
  analyze,
  span,
  voicings,
  note,
  pitchName,
  place,
  spell,
  types,
  degree,
  fits,
  type Pos,
} from './theory'
import { microphone, stopNotes, listeningBlocked } from './audio'

function toggle(ps: Pos[], q: Pos) {
  const others = ps.filter((p) => p.s !== q.s)
  return ps.some((p) => id(p) === id(q)) ? others : [...others, q]
}
function advice(ps: Pos[], root: number, t: number, flats: boolean) {
  const notes = types[t].ints,
    names = spell(root, t, flats)
  const missing = names.filter((_, i) => !ps.some((p) => mod(midi(p) - root) === notes[i]))
  const extra = ps.filter((p) => !notes.includes(mod(midi(p) - root))).map((p) => note(midi(p), flats))
  return [
    missing.length ? '还缺 ' + missing.join('、') : '',
    extra.length ? '多了 ' + extra.join('、') : '',
  ]
    .filter(Boolean)
    .join('，')
}
function showPositions(ps: Pos[]) {
  return ps.map((q) => place(q)).join('、')
}
function StringCheck({ notes, flats }: { notes: Pos[]; flats: boolean }) {
  const [i, step] = useState(-1),
    [heard, hear] = useState<number | null>(null),
    [err, fail] = useState('')
  const active = notes[i]
  useEffect(() => {
    if (i < 0) return
    stopNotes()
    const controller = new AbortController()
    void microphone(
      (m) => {
        if (!controller.signal.aborted && !listeningBlocked()) hear((old) => old ?? m)
      },
      () => {
        step(-1)
        fail('麦克风已断开')
      },
      controller.signal,
    ).catch(() => {
      if (!controller.signal.aborted) {
        step(-1)
        fail('麦克风不可用，仍可点选和试听。')
      }
    })
    return () => controller.abort()
  }, [i >= 0])
  function advance(n: number) {
    stopNotes()
    step(n)
    hear(null)
    fail('')
  }
  return (
    <div className="row smallgap">
      {active ? (
        <>
          <span>
            弹 {place(active)} · {pitchName(midi(active), flats)}
          </span>
          <b className={heard === null ? 'soft' : heard === midi(active) ? 'good' : 'bad'}>
            {heard === null
              ? '等待单音'
              : pitchName(heard, flats) + (heard === midi(active) ? ' 正确' : ' 不符')}
          </b>
          <button className="link" onClick={() => advance(i)}>
            重听
          </button>
          {i < notes.length - 1 && (
            <button className="link" onClick={() => advance(i + 1)}>
              下一弦
            </button>
          )}
          <button className="textBtn" onClick={() => advance(-1)}>
            结束听音
          </button>
        </>
      ) : (
        <>
          <button className="textBtn" disabled={!notes.length} onClick={() => advance(0)}>
            <Mic size={16} />
            逐弦核对
          </button>
          {err && <span>{err}</span>}
        </>
      )}
    </div>
  )
}
export function Lab({ p }: { p: Shared }) {
  const { d, root } = p
  const [free, mode] = useState(0),
    [ps, select] = useState<Pos[]>([])
  const [lo, low] = useState(3),
    [hi, high] = useState(5)
  const [hint, help] = useState(0),
    [res, judge] = useState<boolean | null>(null)
  const [quality, setQuality] = useState(0)
  const [begin, start] = useState(Date.now)
  const choices = voicings(root, quality, lo, hi),
    example = choices[0]
  const shape = caged(root, d.max)[p.shape]
  const sel = [...ps].sort((a, b) => b.s - a.s)
  const results = analyze(ps, d.flats),
    match = results[0]
  const r = free && match ? match.root : root,
    t = free && match ? match.t : quality
  const name = note(root, d.flats) + types[quality].suffix
  const notes = spell(root, quality, d.flats)
  function reset(clear = true) {
    if (clear) select([])
    help(0)
    judge(null)
    start(Date.now())
    p.setShape(-1)
  }
  function submit() {
    const ok = fits(ps, root, quality)
    if (res === null && example)
      p.save({
        ...example[0],
        mode: 'chord',
        ok,
        hint: !!hint,
        ms: Math.min(86400000, Date.now() - begin),
        audio: null,
        real: false,
      })
    judge(ok)
    if (ok) p.sound(sel)
  }
  function another() {
    const options = range(0, 11)
      .flatMap((n) => [0, 1].map((k) => ({ n, k })))
      .filter((o) => (o.n !== root || o.k !== quality) && voicings(o.n, o.k, lo, hi).length)
    if (!options.length) {
      low(0)
      high(5)
      p.keyChange(mod(root + 5))
    } else {
      const o = options[Math.floor(Math.random() * options.length)]
      p.keyChange(o.n)
      setQuality(o.k)
    }
    reset()
  }
  const freeName = match ? results.map((a) => a.name).join(' 或 ') : ps.length ? '所选音组' : '自由选音'
  const outside = span(ps) > 3
  return (
    <section className="panel workbench">
      <div className="tools between">
        <Seg
          label="和弦模式"
          items={['引导构建', '自由探索']}
          active={free}
          change={(n) => {
            if (n === free) return
            mode(n)
            reset(!n)
          }}
        />
        <div className="row smallgap">
          <div className="field">
            <span>{free ? '参考根音' : '根音'}</span>
            <RootSelect
              p={{
                ...p,
                keyChange: (n) => {
                  p.keyChange(n)
                  reset(!free)
                },
              }}
            />
          </div>
          {!free && (
            <>
              <Picker
                label="和弦性质"
                value={quality}
                items={['大三和弦', '小三和弦']}
                onChange={(k) => {
                  setQuality(k)
                  reset()
                }}
              />
              <Picker
                label="起始品"
                items={range(0, hi - 2).map((n) => n + ' 品')}
                value={lo}
                onChange={(n) => {
                  low(n)
                  reset()
                }}
              />
              至
              <Picker
                label="结束品"
                items={range(lo + 2, d.max).map((n) => n + ' 品')}
                value={hi - lo - 2}
                onChange={(n) => {
                  high(n + lo + 2)
                  reset()
                }}
              />
            </>
          )}
        </div>
      </div>
      <div className="questionBox between">
        <div>
          <h2>{free ? freeName : '在 ' + lo + '–' + hi + ' 品构建 ' + name}</h2>
          {free ? (
            <p>
              {match
                ? types[t].name + ' · ' + ['原位', '第一转位', '第二转位', '第三转位'][match.inv]
                : ps.length
                  ? '尚未匹配完整和弦，音程相对 ' + note(root, d.flats)
                  : '每根弦可选一个位置，再点一次取消。'}{' '}
              {outside && '按品跨度较大，请检查是否方便按奏。'}
            </p>
          ) : !example ? (
            <p className="bad">此范围没有找到紧凑的三弦示例，请扩大品区或换题。</p>
          ) : res === true ? (
            <p className="good">
              构建正确 · {match?.name}　
              {outside ? '可试试更紧凑的 ' + showPositions(example) : '试着改变一个音，听听变化。'}
            </p>
          ) : (
            <p>
              {res === false
                ? (advice(ps, root, quality, d.flats) || '已选齐和弦音') + '。修改后再提交。'
                : hint
                  ? '目标音 · ' + notes.join('　')
                  : '找齐三个不同的和弦音，允许转位和重复音。'}
            </p>
          )}
        </div>
        <div className="row smallgap">
          {free ? (
            <LabelControl value={d.labels} onChange={(labels) => p.update({ labels })} />
          ) : (
            <button
              className="secondary"
              disabled={!example || hint === 2 || !!res}
              onClick={() => help(hint + 1)}
            >
              <Lightbulb size={15} />
              {hint ? '显示示例' : '提示音名'}
            </button>
          )}
          <div className="field">
            <span>CAGED</span>
            <ShapePick
              p={{
                ...p,
                setShape: (n) => {
                  p.setShape(n)
                  if (n >= 0) help(Math.max(1, hint))
                },
              }}
            />
          </div>
        </div>
      </div>
      <Board
        flat={d.flats}
        lo={free ? 0 : lo}
        hi={free ? d.max : hi}
        focus={shape?.shift ?? lo}
        lit={p.lit}
        locked={!free && !res}
        onPick={(q) => {
          select(toggle(ps, q))
          p.sound([q])
          if (res === true) judge(false)
        }}
        mark={(q) => {
          if (ps.some((x) => id(x) === id(q)))
            return { ...tone(q, r, t, { ...d, labels: free ? d.labels : '音名' }), outline: true }
          if (
            hint === 2 ? example?.some((x) => id(x) === id(q)) : shape?.ps.some((x) => id(x) === id(q))
          )
            return { ...tone(q, root, hint === 2 ? quality : 0, { ...d, labels: '音名' }), color: -1 }
        }}
      />
      <div className="between boardFoot">
        <div className="row smallgap">
          <button
            className="textBtn"
            onClick={() => {
              select([])
              if (res !== null) judge(false)
            }}
          >
            <RotateCcw size={15} />
            清空
          </button>
          {ps.length ? (
            sel.map((q) => (
              <button className="noteChip" key={q.s} onClick={() => p.sound([q])}>
                {q.s + 1}弦 ·{' '}
                {types[t].ints.includes(mod(midi(q) - r))
                  ? spell(r, t, d.flats)[types[t].ints.indexOf(mod(midi(q) - r))]
                  : note(midi(q), d.flats)}{' '}
                <small>{degree[mod(midi(q) - r)]}</small>
              </button>
            ))
          ) : (
            <span className="soft">点击指板选择音符</span>
          )}
        </div>
        <PlayButtons p={p} notes={ps} />
      </div>
      <div className="between lower">
        <StringCheck key={sel.map(id).join(',')} notes={sel} flats={d.flats} />
        {!free ? (
          <div className="row smallgap">
            <button className="secondary" onClick={another}>
              换一题
            </button>
            {res === true ? (
              <button
                className="primary"
                onClick={() => {
                  mode(1)
                  reset(false)
                }}
              >
                带入自由探索
                <ArrowRight size={16} />
              </button>
            ) : (
              <button className="primary" disabled={!example || !ps.length} onClick={submit}>
                <Check size={16} />
                提交和弦
              </button>
            )}
          </div>
        ) : match ? (
          <Legend p={p} root={r} t={t} />
        ) : null}
      </div>
      {shape && hint !== 2 && (
        <p className="fine">
          浅色标记为 {note(root, d.flats)} 大三和弦的 {shape.name} 型参考。描边表示已选音。
        </p>
      )}
    </section>
  )
}

export function Lessons({ p }: { p: Shared }) {
  const { root, d } = p
  const [i, setI] = useState(0),
    [step, stage] = useState(0),
    [level, hints] = useState(0)
  const [ps, select] = useState<Pos[]>([]),
    [res, judge] = useState<boolean | null>(null),
    [minor, quality] = useState(false)
  const forms = caged(root, d.max)
  const form = forms[i],
    name = note(root, d.flats)
  const adjacent = forms[(i + 1) % 5]
  const shared = common(form.ps, adjacent.ps)
  const triads = range(0, 3)
    .map((n) => form.ps.filter((x) => x.s >= n && x.s <= n + 2))
    .filter((pts) => fits(pts, root, 0))
  const triad = triads.find((a) => a.every((q) => mod(midi(q) - root) !== 4 || q.f > 0)) ?? triads[0]
  const canLower = triad.every((q) => mod(midi(q) - root) !== 4 || q.f > 0)
  const changed = triad.map((q) => (mod(midi(q) - root) === 4 ? { ...q, f: q.f - 1 } : q))
  const roots = form.ps.filter((q) => mod(midi(q)) === root)
  const showing =
    step === 2
      ? minor
        ? changed
        : triad
      : step === 3
        ? level === 0
          ? []
          : level === 1
            ? roots
            : form.ps
        : form.ps
  const notes = step === 3 ? ps : showing
  const label = ['找根音', '连接五型', '提取三和弦', '换调自测']
  function reset() {
    select([])
    hints(0)
    judge(null)
    quality(false)
  }
  function jump(n: number) {
    stage(n)
    reset()
    if (n === 3) p.keyChange(mod(root + 2))
  }
  function submit() {
    const ok = fits(ps, root, 0) && ps.every((q) => form.ps.some((x) => id(x) === id(q)))
    if (res === null)
      p.save({ ...roots[0], mode: 'lesson', ok, hint: level > 0, audio: null, ms: null, real: false })
    judge(ok)
  }
  const freq = (q: Pos) => form.ps.some((x) => id(q) === id(x))
  return (
    <section className="panel workbench">
      <div className="tools between">
        <Seg label="教程章节" items={label} active={step} change={jump} />
        <div className="field">
          <span>根音</span>
          <RootSelect
            p={{
              ...p,
              keyChange: (n) => {
                p.keyChange(n)
                reset()
              },
            }}
          />
        </div>
      </div>
      <div className="lessonShapes">
        {forms.map((a, k) => (
          <button
            key={k}
            aria-pressed={k === i}
            onClick={() => {
              setI(k)
              reset()
            }}
          >
            {(step !== 3 || level === 2 || res === true) && <MiniShape ps={a.ps} root={root} />}
            <b>{a.name} 型</b>
          </button>
        ))}
      </div>
      <div className="questionBox between">
        <div>
          <h2>
            {name}
            {minor ? 'm' : ''} · {form.name} 型
          </h2>
          {step === 0 && (
            <p>
              五种指型都可以弹出 {name} 大三和弦。点击描边的根音 {name}，听听它们所在的八度。
              {ps[0] && ' 已选 ' + place(ps[0]) + ' · ' + pitchName(midi(ps[0]), d.flats)}
            </p>
          )}
          {step === 1 && (
            <p>
              {shared.length
                ? '描边位置连接 ' +
                  form.name +
                  ' 型和 ' +
                  adjacent.name +
                  ' 型。共同音在 ' +
                  showPositions(shared) +
                  '。'
                : '相邻指型跨越了八度边界，切换后回到低把位。'}
            </p>
          )}
          {step === 2 && (
            <p>
              只弹 {triad.map((q) => q.s + 1).join('、')} 弦，保留根音、三音和五音。
              {canLower ? '移动三音一品，比较大小和弦。' : '三音是空弦，可换一个指型练习降低三音。'}
            </p>
          )}
          {step === 3 && (
            <p>
              {res === true
                ? '正确！你已用新调的指型找到三个和弦音。'
                : res === false
                  ? '再试试。请从 ' + form.name + ' 型内选齐三个和弦音。'
                  : '在 ' + form.name + ' 型内选出 ' + name + ' 大三和弦的三个构成音。'}
            </p>
          )}
        </div>
        {step === 2 && canLower ? (
          <button
            className="secondary"
            onClick={() => {
              quality(!minor)
              p.sound(minor ? triad : changed)
            }}
          >
            {minor ? '还原大三和弦' : '降低三音'}
          </button>
        ) : step === 3 ? (
          <button className="secondary" disabled={level === 2} onClick={() => hints(level + 1)}>
            <Lightbulb size={16} />
            {level ? '显示全型' : '提示根音'}
          </button>
        ) : (
          <button
            className="secondary"
            onClick={() => {
              setI((i + 1) % 5)
              reset()
              p.sound(adjacent.ps)
            }}
          >
            切换到 {adjacent.name} 型<ChevronRight size={15} />
          </button>
        )}
      </div>
      <Board
        flat={d.flats}
        hi={d.max}
        focus={form.shift + 1}
        lit={p.lit}
        locked={step === 3}
        mark={(q) => {
          if (step === 3 && ps.some((x) => id(x) === id(q)))
            return {
              label: res ? note(midi(q), d.flats) : '•',
              color: res && freq(q) ? 0 : -1,
              outline: true,
            }
          if (!showing.some((x) => id(x) === id(q))) return
          return {
            ...tone(q, root, minor ? 1 : 0, { ...d, labels: '音名' }),
            outline: step === 1 ? shared.some((x) => id(x) === id(q)) : mod(midi(q)) === root,
          }
        }}
        onPick={(q) => {
          p.sound([q])
          if (step === 3) {
            select(toggle(ps, q))
            if (res === true) judge(false)
          } else if (step === 0) select([q])
        }}
      />
      <div className="between boardFoot">
        {step === 3 ? (
          <button
            className="textBtn"
            onClick={() => {
              select([])
              if (res === true) judge(false)
            }}
          >
            <RotateCcw size={16} />
            清空选择
          </button>
        ) : (
          <Legend p={p} t={minor ? 1 : 0} />
        )}
        <PlayButtons p={p} notes={notes} />
        {step === 3 && res !== true ? (
          <button className="primary" disabled={!ps.length} onClick={submit}>
            检查答案
          </button>
        ) : (
          <button className="primary" onClick={() => jump(step === 3 ? 3 : step + 1)}>
            {step === 3 ? '再换一个调' : '下一节'}
            <ArrowRight size={16} />
          </button>
        )}
      </div>
    </section>
  )
}
