import { hz, midi, type Pos } from './theory'

let context: AudioContext | undefined
let quietUntil = 0
let sources: AudioBufferSourceNode[] = []
let volume = 0.68
export function setVolume(n: number) {
  volume = n
}
export function listeningBlocked() {
  return performance.now() < quietUntil
}
export function stopNotes() {
  for (const s of sources) s.stop()
  sources = []
  quietUntil = performance.now() + 220
}

// A damped delay line models a single plucked string. No audio is fetched.
function pluck(ctx: AudioContext, p: Pos) {
  const rate = ctx.sampleRate,
    frequency = hz(midi(p)),
    period = rate / frequency
  const len = Math.max(2, Math.floor(period)),
    fraction = period - len
  const buffer = ctx.createBuffer(1, Math.round(rate * 2.2), rate)
  const y = buffer.getChannelData(0)
  let mean = 0
  for (let i = 0; i <= len; i++) {
    y[i] = Math.random() * 2 - 1
    mean += y[i] / (len + 1)
  }
  for (let i = 0; i <= len; i++) y[i] -= mean
  const decay = Math.exp(-2.5 / frequency)
  for (let i = len + 1; i < y.length; i++) {
    y[i] = ((1 - fraction) * y[i - len] + fraction * y[i - len - 1]) * decay
  }
  let last = 0
  for (let i = 0; i < y.length; i++) {
    const t = i / rate
    const body = Math.sin(2 * Math.PI * frequency * t) * 0.42 * Math.exp(-2.9 * t)
    last += 0.37 * (y[i] - last)
    y[i] = (last * 0.88 + body) * Math.min(1, t * 400) * Math.min(1, (2.2 - t) * 10)
  }
  return buffer
}
export function play(notes: Pos[], gap = 0.038) {
  if (!notes.length || !volume) return
  const ctx = (context ??= new AudioContext())
  if (ctx.state === 'suspended') void ctx.resume()
  stopNotes()
  const gain = ctx.createGain()
  gain.gain.value = volume / Math.sqrt(notes.length)
  gain.connect(ctx.destination)
  const start = ctx.currentTime + 0.012
  notes.forEach((p, i) => {
    const source = ctx.createBufferSource()
    source.buffer = pluck(ctx, p)
    source.connect(gain)
    source.start(start + i * gap)
    sources.push(source)
  })
  quietUntil = performance.now() + 1000 * (2.4 + (notes.length - 1) * gap)
}

// YIN cumulative mean normalized difference + quadratic interpolation.
export function detect(samples: Float32Array, rate: number) {
  const max = Math.min(Math.floor(rate / 68), samples.length >> 1)
  const min = Math.max(2, Math.floor(rate / 1500))
  const size = samples.length - max
  let energy = 0
  for (let j = 0; j < size; j++) energy += samples[j] ** 2
  if (energy / size < 0.000016) return null
  const diff = new Float32Array(max + 1)
  let total = 0
  for (let lag = 1; lag <= max; lag++) {
    let sum = 0
    for (let j = 0; j < size; j++) sum += (samples[j] - samples[j + lag]) ** 2
    total += sum
    diff[lag] = total ? (lag * sum) / total : 1
    if (lag > min + 1 && diff[lag - 1] < 0.14 && diff[lag] > diff[lag - 1]) {
      const a = diff[lag - 2],
        b = diff[lag - 1],
        c = diff[lag]
      const offset = (a - c) / (2 * (a + c - 2 * b) || 1)
      const frequency = rate / (lag - 1 + offset)
      return 69 + 12 * Math.log2(frequency / 440)
    }
  }
  return null
}

export async function microphone(
  report: (m: number | null) => void,
  ended: () => void,
  signal: AbortSignal,
) {
  if (!navigator.mediaDevices?.getUserMedia) throw Error('麦克风需要 localhost 或受信任的 HTTPS 地址')
  const ctx = new AudioContext()
  let stream: MediaStream | undefined,
    timer = 0
  const dispose = () => {
    clearInterval(timer)
    stream?.getTracks().forEach((t) => t.stop())
    if (ctx.state !== 'closed') void ctx.close()
  }
  signal.addEventListener('abort', dispose, { once: true })
  try {
    await ctx.resume()
    if (signal.aborted) return
    stream = await navigator.mediaDevices.getUserMedia({
      audio: { autoGainControl: false, echoCancellation: false, noiseSuppression: false },
    })
    if (signal.aborted) {
      dispose()
      return
    }
    const source = ctx.createMediaStreamSource(stream),
      meter = ctx.createAnalyser()
    meter.fftSize = ctx.sampleRate > 60000 ? 4096 : 2048
    source.connect(meter)
    stream.getAudioTracks()[0].onended = () => {
      dispose()
      ended()
    }
    const samples = new Float32Array(meter.fftSize)
    let recent: number[] = []
    timer = window.setInterval(() => {
      if (listeningBlocked()) {
        recent = []
        return
      }
      meter.getFloatTimeDomainData(samples)
      const m = detect(samples, ctx.sampleRate)
      if (m === null) {
        recent = []
        return
      }
      recent.push(m)
      if (recent.length > 4) recent.shift()
      if (recent.length === 4 && Math.max(...recent) - Math.min(...recent) < 0.35) {
        const avg = recent.reduce((n, v) => n + v, 0) / 4
        if (Math.abs(avg - Math.round(avg)) <= 0.42) report(Math.round(avg))
      }
    }, 55)
  } catch (e) {
    dispose()
    if (!signal.aborted) throw e
  }
}
