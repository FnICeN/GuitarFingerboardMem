import { createServer } from 'vite'
import { execFile } from 'node:child_process'

const host = '127.0.0.1'
const port = 5196
const url = 'http://' + host + ':' + port + '/'
const running = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(2000) })
  .then(async response => response.ok && (await response.text()).includes('FingerMem'))
  .catch(() => false)

if (running) {
  console.log('FingerMem 已运行，正在打开 ' + url)
  execFile('rundll32.exe', ['url.dll,FileProtocolHandler', url], error => {
    if (error) console.log('请在浏览器打开 ' + url)
  })
} else {
  const server = await createServer({ server: { host, port, strictPort: true, open: true } })
  await server.listen()
  server.printUrls()
  console.log('练习期间请保留此窗口，结束后按 Ctrl+C 停止服务。')
}
