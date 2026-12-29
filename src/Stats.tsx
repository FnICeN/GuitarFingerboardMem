import { useMemo, useState, type ChangeEvent } from 'react'
import { Download, Upload, ArrowRight } from 'lucide-react'
import { Board, Seg } from './Board'
import { today, Dialog, type Shared } from './shared'
import { id, midi, note, pitchName, place, type Pos } from './theory'
import {
  byPosition,
  summary,
  decode,
  encode,
  median,
  isPosition,
  independent,
  type Entry,
} from './progress'

function pct(rows: Entry[]) {
  return rows.length ? Math.round((rows.filter(independent).length * 100) / rows.length) + '%' : '—'
}
function duration(rows: Entry[]) {
  const ms = median(rows)
  return ms === null ? '—' : (ms / 1000).toFixed(1) + ' 秒'
}
const level = ['尚未练够', '需要复习', '继续巩固', '熟练']
export function Stats({ p, add }: { p: Shared; add: (rows: Entry[]) => void }) {
  const [mode, setMode] = useState(0),
    [point, select] = useState<Pos>(),
    [message, notify] = useState('')
  const [incoming, preview] = useState<{ rows: Entry[]; duplicates: number }>()
  const all = p.entries
  const rows = useMemo(
    () =>
      all.filter((e) => isPosition(e) && (mode === 0 || e.mode === ['', 'find', 'read', 'all'][mode])),
    [all, mode],
  )
  const groups = useMemo(() => byPosition(rows), [rows])
  const detail = point ? groups.get(id(point)) || [] : []
  const sound = rows.filter((e) => e.audio !== null)
  const values = [
    ['今日练习', today(all).length + ' 题'],
    ['独立答对率', pct(rows)],
    ['点选用时中位数', duration(rows.filter((e) => !e.real))],
    [
      '音高正确率',
      sound.length ? Math.round((sound.filter((e) => e.audio).length * 100) / sound.length) + '%' : '—',
    ],
  ]
  function download() {
    const a = document.createElement('a')
    const url = URL.createObjectURL(new Blob([encode(all)], { type: 'application/json' }))
    a.href = url
    a.download = 'FingerMem-' + new Date().toISOString().slice(0, 10) + '.json'
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 3000)
  }
  async function read(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try {
      if (file.size > 32 * 1024 * 1024) throw Error('备份文件过大')
      const records = decode(await file.text()),
        existing = new Set(all.map((r) => r.uid))
      const rows = records.filter((r) => !existing.has(r.uid))
      preview({ rows, duplicates: records.length - rows.length })
      notify('')
    } catch {
      notify('文件格式、版本或内容无效。原有记录保持不变。')
    }
  }
  return (
    <>
      <div className="metrics">
        {values.map(([k, v]) => (
          <div className="panel" key={k}>
            <p>{k}</p>
            <h2>{v}</h2>
          </div>
        ))}
      </div>
      <section className="panel workbench">
        <div className="between tools">
          <h3>指板熟练度</h3>
          <Seg
            label="记忆方向"
            items={['综合', '找位置', '认音名', '找全音名']}
            active={mode}
            change={setMode}
          />
        </div>
        <Board
          flat={p.d.flats}
          hi={p.d.max}
          mark={(q) => {
            const list = groups.get(id(q)) || []
            if (!list.length) return
            return {
              color: [-1, 4, 1, 0][summary(list)],
              label: String(list.length),
              outline: point && id(point) === id(q),
            }
          }}
          onPick={(q) => {
            select(q)
            p.sound([q])
          }}
        />
        <div className="between boardFoot">
          <div className="legend">
            {level.map((l, i) => (
              <span key={l} className={'c' + [-1, 4, 1, 0][i]}>
                <b />
                {l}
              </span>
            ))}
          </div>
          <button className="primary" onClick={() => p.go(1)}>
            复习薄弱位置
            <ArrowRight size={16} />
          </button>
        </div>
        <p className="notice">
          {point
            ? place(point) +
              ' · ' +
              pitchName(midi(point), p.d.flats) +
              '　' +
              detail.length +
              ' 次练习　独立答对率 ' +
              pct(detail) +
              '　用时中位数 ' +
              duration(detail)
            : rows.length
              ? '圆点中的数字是作答次数。点击位置查看准确率与反应时间。'
              : '完成认音或找音练习后，这里会显示各位置的熟练度。'}
        </p>
        <p className="fine">
          今日练习包含和弦与自测。热力图根据最近 8 次位置作答计算，辅助作答单独标记，未检测音高不计分。
          找全音名按整题计分，热力图分别记录各位置的对错。
        </p>
      </section>
      <section className="panel stack history">
        <div className="between">
          <h3>最近练习</h3>
          <div className="row smallgap">
            <button className="secondary" onClick={download}>
              <Download size={16} />
              导出备份
            </button>
            <label className="secondary upload">
              <Upload size={16} />
              导入记录
              <input
                aria-label="导入记录"
                type="file"
                accept=".json,application/json"
                onChange={read}
              />
            </label>
          </div>
        </div>
        {message && <p role="status">{message}</p>}
        {!all.length && <p>暂无练习记录。数据仅保存在当前浏览器，换设备或清理数据前请导出备份。</p>}
        {all
          .slice(-20)
          .reverse()
          .map((e) => (
            <div key={e.uid} className="log">
              <span>
                {new Date(e.time).toLocaleString('zh-CN', {
                  month: 'numeric',
                  day: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </span>
              <b>
                {
                  {
                    read: '认音名',
                    find: '找位置',
                    all: '找全音名',
                    chord: '和弦构建',
                    lesson: '换调自测',
                  }[e.mode]
                }
              </b>
              <span>
                {e.attempt
                  ? note(midi(e), p.d.flats) +
                    ' · ' +
                    (e.attempt.string < 0 ? '' : e.attempt.string + 1 + '弦 ') +
                    e.attempt.lo +
                    '–' +
                    e.attempt.hi +
                    '品'
                  : isPosition(e)
                    ? place(e)
                    : '—'}
              </span>
              <span className={e.ok ? 'good' : 'bad'}>
                {e.hint ? '辅助 · ' : ''}
                {e.ok ? '正确' : '错误'}
              </span>
              <span>
                {e.real
                  ? e.audio === null
                    ? '音高未检测'
                    : e.audio
                      ? '音高正确'
                      : '音高错误'
                  : e.ms !== null
                    ? (e.ms / 1000).toFixed(1) + ' 秒'
                    : '—'}
              </span>
            </div>
          ))}
      </section>
      {incoming && (
        <Dialog title="合并练习记录" close={() => preview(undefined)}>
          <p>
            新增 {incoming.rows.length} 条，跳过已存在的 {incoming.duplicates} 条记录。
          </p>
          <div className="row">
            <button className="secondary" onClick={() => preview(undefined)}>
              取消
            </button>
            <button
              className="primary"
              onClick={() => {
                add(incoming.rows)
                notify('已合并 ' + incoming.rows.length + ' 条新记录。')
                preview(undefined)
              }}
            >
              确认合并
            </button>
          </div>
        </Dialog>
      )}
    </>
  )
}
