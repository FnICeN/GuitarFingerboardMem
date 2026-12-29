import { useState, useEffect, useRef, useMemo } from 'react'
import {
  ArrowRight,
  CheckCircle2,
  Lightbulb,
  Mic,
  MicOff,
  RotateCcw,
  Timer,
  Volume2,
} from 'lucide-react'
import { type Shared } from './shared'
import { Board, Picker, Seg, tone } from './Board'
import {
  caged,
  flat,
  sharp,
  id,
  mod,
  midi,
  note,
  place,
  pitchName,
  range,
  strings,
  type Pos,
} from './theory'
import { choose, checkPosition, gradeAll, noteGroups, type Draft } from './progress'
import { microphone, stopNotes } from './audio'

type Mode = 'read' | 'find' | 'all'
type Result = { answer: Pos | number | null; ok: boolean }
export function Practice({ p }: { p: Shared }) {
  const { d, entries } = p
  const [kind, setKind] = useState(0),
    [string, setString] = useState(0)
  const [lo, low] = useState(0),
    [hi, high] = useState(d.max)
  const [scores, collect] = useState<Draft[]>([])
  const [mode, setMode] = useState<Mode>('find')
  const [q, target] = useState(() => choose(entries, 'find', 0, d.max, -1))
  const [fixed, setFixed] = useState(-1)
  const [selected, select] = useState<Pos[]>([])
  const all = mode === 'all'
  const groups = useMemo(() => noteGroups({ lo, hi, string: string - 1 }), [lo, hi, string])
  const available = [...groups.keys()].sort((a, b) => a - b)
  const [res, result] = useState<Result | null>(null),
    [hint, setHint] = useState(false)
  const [limit, setLimit] = useState(0),
    [remaining, tick] = useState(0),
    [done, finish] = useState(false)
  const [mic, listen] = useState(false),
    [err, error] = useState(''),
    [heard, hear] = useState<number | null>(null)
  const [guide, setGuide] = useState(0),
    [loading, pending] = useState(false)
  const start = useRef(Date.now()),
    first = useRef(0),
    activeAt = useRef(0)
  const matched = mod(midi(q)),
    name = note(matched, d.flats)
  const shape = caged(matched, d.max)[guide - 1]
  const expected = groups.get(matched) ?? []
  const grade = gradeAll(expected, selected)
  const real = mic && mode === 'find'
  const audioOn = real && !done && !res
  useEffect(() => {
    if (!audioOn) return
    stopNotes()
    const controller = new AbortController()
    activeAt.current = Date.now() + 350
    pending(true)
    void microphone(
      (m) => {
        if (Date.now() < activeAt.current || controller.signal.aborted || m === null || first.current)
          return
        first.current = Date.now()
        hear(m)
      },
      () => {
        error('麦克风已断开，仍可点选。')
        listen(false)
      },
      controller.signal,
    )
      .then(() => {
        if (!controller.signal.aborted) pending(false)
      })
      .catch((e) => {
        if (controller.signal.aborted) return
        error(e.name === 'Error' ? e.message : '无法使用麦克风，请检查权限或继续点选。')
        listen(false)
      })
    return () => controller.abort()
  }, [audioOn, q])
  // Capture the most recent state without restarting the timer on each tick.
  const timeout = useRef(() => {})
  timeout.current = () => submit(null)
  useEffect(() => {
    if (!limit || done || res || real) return
    const timer = setInterval(() => {
      const left = Math.ceil(limit - (Date.now() - start.current) / 1000)
      tick(Math.max(0, left))
      if (left <= 0) {
        clearInterval(timer)
        timeout.current()
      }
    }, 150)
    return () => clearInterval(timer)
  }, [limit, q, done, res, real])
  function next(restart = false, k = kind, s = string, a = lo, b = hi, l = limit, wanted = fixed) {
    p.stopPlayback()
    if (!restart && scores.length >= 10) {
      finish(true)
      return
    }
    if (restart) {
      collect([])
      finish(false)
    }
    const m =
      k === 3
        ? 'all'
        : k === 2
          ? 'read'
          : k === 1
            ? 'find'
            : !restart && mode === 'find'
              ? 'read'
              : 'find'
    setMode(m)
    if (m === 'all') {
      const options = noteGroups({ lo: a, hi: b, string: s - 1 })
      const fixedNote = options.has(wanted) ? wanted : -1
      setFixed(fixedNote)
      const pool = [...options.keys()].filter((pc) => restart || options.size === 1 || pc !== matched)
      const pc = fixedNote < 0 ? pool[Math.floor(Math.random() * pool.length)] : fixedNote
      target({ ...options.get(pc)![0] })
    } else target(choose(entries, m, a, b, s - 1, q))
    select([])
    setHint(false)
    setGuide(0)
    result(null)
    hear(null)
    error('')
    first.current = 0
    start.current = Date.now()
    tick(l)
  }
  function submit(answer: Pos | number | null) {
    if (res || done) return
    const ok = all
      ? grade.ok
      : typeof answer === 'number'
        ? answer === matched
        : !!answer && checkPosition(q, answer, null).ok
    const elapsed = real
      ? first.current
        ? first.current - start.current
        : null
      : Date.now() - start.current
    const row: Draft = {
      ...q,
      mode,
      ok,
      hint,
      ms: elapsed === null ? null : Math.max(0, Math.min(elapsed, 86400000)),
      audio: heard === null ? null : heard === midi(q),
      real,
      ...(all && { attempt: { lo, hi, string: string - 1, selected } }),
    }
    p.save(row)
    collect((old) => [...old, row])
    result({ answer, ok })
    if (!real && !all) p.sound([q])
  }
  function toggleMic() {
    if (!mic && mode === 'read') next(false, 1)
    error('')
    first.current = 0
    hear(null)
    listen(!mic)
    start.current = Date.now()
    if (!mic) {
      setKind(1)
      setMode('find')
      setLimit(0)
    }
  }
  const a = Math.max(lo, Math.min(Math.floor(q.f / 12) * 12, hi - 11)),
    b = Math.min(hi, a + 11)
  const question = all
    ? '找出' + (string ? '第 ' + string + ' 弦' : '全部弦') + ' ' + lo + '–' + hi + ' 品的所有 ' + name
    : mode === 'find'
      ? '在 ' + (q.s + 1) + ' 弦 ' + a + '–' + b + ' 品找到 ' + name
      : place(q) + ' 是什么音？'
  const sum = scores.filter((r) => r.ok && !r.hint).length
  if (done)
    return (
      <section className="panel stack center">
        <CheckCircle2 size={42} />
        <h2>完成一轮练习</h2>
        <strong className="bigNumber">{sum} / 10</strong>
        <p>
          独立答对 {sum} 题 · 用过提示 {scores.filter((s) => s.hint).length} 题 · 答错{' '}
          {scores.filter((s) => !s.ok).length} 题
        </p>
        <div className="row">
          <button className="secondary" onClick={() => p.go(4)}>
            查看热力图
          </button>
          <button className="primary" onClick={() => next(true)}>
            再练一轮
          </button>
        </div>
      </section>
    )
  return (
    <section className="panel workbench">
      <div className="tools between">
        <Seg
          active={kind}
          label="练习方向"
          items={['混合', '找位置', '认音名', '找全音名']}
          change={(k) => {
            setKind(k)
            if (k !== 1) listen(false)
            next(true, k)
          }}
        />
        <div className="row smallgap">
          <Picker
            label="练习弦"
            items={['全部弦', ...strings.map((s) => s + 1 + ' 弦')]}
            value={string}
            onChange={(s) => {
              setString(s)
              next(true, kind, s)
            }}
          />
          <Picker
            label="最低品"
            items={range(0, hi - 1).map((n) => n + ' 品')}
            value={lo}
            onChange={(n) => {
              low(n)
              next(true, kind, string, n)
            }}
          />
          至
          <Picker
            label="最高练习品"
            items={range(lo + 1, d.max).map((n) => n + ' 品')}
            value={hi - lo - 1}
            onChange={(n) => {
              high(lo + 1 + n)
              next(true, kind, string, lo, lo + 1 + n)
            }}
          />
          {!mic && (
            <Picker
              label="限时"
              items={['不限时', '5 秒', '10 秒', '15 秒']}
              value={limit / 5}
              onChange={(n) => {
                setLimit(n * 5)
                next(true, kind, string, lo, hi, n * 5)
              }}
            />
          )}
        </div>
      </div>
      <div className="questionBox">
        <div className="between">
          <div>
            <div className="soft">
              第 {Math.min(scores.length + (res ? 0 : 1), 10)} / 10 题　·　独立答对 {sum} 题
            </div>
            <h2>{question}</h2>
            {all && !res && (
              <p aria-live="polite">已选 {selected.length} 处 · 再点一次可取消，选好后提交。</p>
            )}
          </div>
          {!!limit && (
            <b>
              <Timer size={17} /> {remaining} 秒
            </b>
          )}
          {all ? (
            <div className="field">
              <span>目标音</span>
              <Picker
                label="目标音"
                items={['随机', ...available.map((n) => note(n, d.flats))]}
                value={available.indexOf(fixed) + 1}
                onChange={(v) => next(true, kind, string, lo, hi, limit, available[v - 1] ?? -1)}
              />
            </div>
          ) : (
            <button className={mic ? 'primary' : 'secondary'} disabled={!!res} onClick={toggleMic}>
              {mic ? <MicOff size={16} /> : <Mic size={16} />}
              {mic ? '关闭听音' : '开启真琴找音'}
            </button>
          )}
        </div>
        {err && <p role="alert">{err}</p>}
        {real && (
          <p aria-live="polite">
            {heard !== null
              ? '已听到 ' + pitchName(heard, d.flats)
              : res
                ? '音高未检测'
                : loading
                  ? '等待麦克风权限，也可直接点选'
                  : '请拨响一根弦，再点选位置。没听清时可以重弹。'}{' '}
            {heard !== null && !res && (
              <button
                className="link"
                onClick={() => {
                  first.current = 0
                  activeAt.current = Date.now() + 450
                  hear(null)
                }}
              >
                重新听音
              </button>
            )}
          </p>
        )}
        {hint && !res && (
          <p>
            提示 ·{' '}
            {all
              ? '共 ' +
                expected.length +
                ' 处。' +
                strings
                  .filter((s) => expected.some((pos) => pos.s === s))
                  .map((s) => s + 1 + ' 弦 ' + expected.filter((pos) => pos.s === s).length + ' 处')
                  .join('，') +
                '。'
              : mode === 'read'
                ? '从空弦 ' + note(midi({ s: q.s, f: 0 })) + ' 向上数 ' + q.f + ' 个半音。'
                : '目标在第 ' + Math.max(a, q.f - 2) + ' 至 ' + Math.min(b, q.f + 2) + ' 品。'}{' '}
            已标记为辅助作答。
          </p>
        )}
      </div>
      <Board
        lo={lo}
        hi={hi}
        focus={all ? lo : mode === 'read' || res ? q.f : Math.floor((a + b) / 2)}
        activeString={all ? string - 1 : -1}
        pressed={all && !res ? selected : undefined}
        locked={!res}
        flat={d.flats}
        lit={p.lit}
        onPick={(pos) => {
          if (res) p.sound([pos])
          else if (all) {
            const picked = selected.some((x) => id(x) === id(pos))
            select(picked ? selected.filter((x) => id(x) !== id(pos)) : [...selected, pos])
            if (picked) p.stopPlayback()
            else p.sound([pos])
          } else if (mode === 'find') submit(pos)
          else if (id(pos) === id(q)) p.sound([q])
        }}
        mark={(pos) => {
          if (all) {
            if (string && pos.s !== string - 1) return
            const picked = selected.some((x) => id(x) === id(pos))
            const correct = mod(midi(pos)) === matched
            if (res) {
              if (picked) return correct ? { label: '✓', color: 0 } : { label: '×', color: 4 }
              if (correct) return { label: name, color: 1, outline: true }
              return
            }
            if (picked) return { label: '✓', color: 2, outline: true }
            if (shape?.ps.some((x) => id(x) === id(pos)))
              return tone(pos, matched, 0, { ...d, labels: '音程' })
            return
          }
          if (id(q) === id(pos) && (mode === 'read' || res))
            return { label: res ? name : '?', color: 0, outline: true }
          if (res && typeof res.answer === 'object' && res.answer && id(res.answer) === id(pos))
            return { label: '×', color: 4 }
          if (shape?.ps.some((x) => id(x) === id(pos)))
            return tone(pos, matched, 0, { ...d, labels: '音程' })
        }}
      />
      {mode === 'read' && (
        <div className="answerNotes">
          {(d.flats ? flat : sharp).map((n, i) => (
            <button
              key={n}
              disabled={!!res}
              className={res && i === matched ? 'yes' : res?.answer === i ? 'no' : ''}
              onClick={() => submit(i)}
            >
              {n}
            </button>
          ))}
        </div>
      )}
      {res ? (
        <div className="between resultBar">
          <div aria-live="polite">
            {all ? (
              <>
                <b className={res.ok ? 'good' : 'bad'}>
                  {res.answer === null ? '时间到 · ' : ''}
                  {res.ok ? '全部找对！' : '再记一次'}
                </b>
                <div className="legend allLegend">
                  <span className="c0">
                    <b />
                    找对 {grade.hits.length} 处
                  </span>
                  <span className="c1">
                    <b />
                    漏选 {grade.missing.length} 处
                  </span>
                  <span className="c4">
                    <b />
                    错选 {grade.extra.length} 处
                  </span>
                </div>
                {!!grade.missing.length && <p>漏选 · {grade.missing.map(place).join('、')}</p>}
                {!!grade.extra.length && (
                  <p>
                    错选 ·{' '}
                    {grade.extra
                      .map((pos) => place(pos) + '（' + note(midi(pos), d.flats) + '）')
                      .join('、')}
                  </p>
                )}
              </>
            ) : (
              <>
                <b className={res.ok ? 'good' : 'bad'}>
                  {res.answer === null ? '时间到' : res.ok ? '回答正确' : '再记一次'}
                </b>
                　{place(q)} · {pitchName(midi(q), d.flats)}
              </>
            )}
            {real && (
              <p>
                {heard === null ? '音高未检测，不计分' : heard === midi(q) ? '音高正确' : '音高不符'} ·
                位置{res.ok ? '正确' : '错误'}
              </p>
            )}
          </div>
          <div className="row">
            <button
              className="textBtn"
              onClick={() =>
                all
                  ? p.sound(
                      [...expected].sort((x, y) => midi(x) - midi(y)),
                      0.38,
                    )
                  : p.sound([q])
              }
            >
              <Volume2 size={17} />
              {all ? '逐个试听' : '试听'}
            </button>
            <button className="primary" onClick={() => next()}>
              {scores.length === 10 ? '本轮总结' : '下一题'}
              <ArrowRight size={16} />
            </button>
          </div>
        </div>
      ) : (
        <div className="between boardFoot">
          <div className="row smallgap">
            <button className="secondary" onClick={() => setHint(true)}>
              <Lightbulb size={16} />
              提示
            </button>
            <Picker
              label="CAGED 提示"
              items={['CAGED 提示', ...caged(matched, d.max).map((a) => a.name + ' 型')]}
              value={guide}
              onChange={(v) => {
                setGuide(v)
                if (v) setHint(true)
              }}
            />
          </div>
          {all ? (
            <div className="row smallgap">
              <button
                className="textBtn"
                disabled={!selected.length}
                onClick={() => {
                  p.stopPlayback()
                  select([])
                }}
              >
                <RotateCcw size={16} />
                清空选择
              </button>
              <button className="primary" disabled={!selected.length} onClick={() => submit(matched)}>
                提交答案
              </button>
            </div>
          ) : (
            <button className="textBtn" onClick={() => next(true)}>
              <RotateCcw size={16} />
              重开本轮
            </button>
          )}
        </div>
      )}
    </section>
  )
}
