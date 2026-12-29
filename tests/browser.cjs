// Run against the local app with a clean, temporary browser context.
const { chromium } = require('playwright-core')
const assert = require('node:assert/strict')
const path = require('node:path')
const out = process.argv[2] || 'test-results'
require('node:fs').mkdirSync(out, { recursive: true })
;(async () => {
  const browser = await chromium.launch({ channel: 'msedge', headless: true })
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 960 } })
    page.setDefaultTimeout(4500)
    const errors = []
    page.on('pageerror', (e) => {
      errors.push(e.message)
      console.error(e)
    })
    page.on('console', (msg) => {
      if (msg.type() === 'error') console.log(msg.text().slice(0, 200))
    })
    const capture = (name) => page.screenshot({ path: path.join(out, name + '.png'), fullPage: true })
    const click = (name) => page.getByRole('button', { name, exact: true }).first().click()
    const pos = (s, f) => page.locator('[data-pos="' + (s - 1) + '-' + f + '"]').click()
    const tab = (i) => page.locator('nav button').nth(i).click()
    const text = () => page.locator('body').innerText()
    await page.goto('http://127.0.0.1:5196/', { waitUntil: 'domcontentloaded' })
    await page.waitForSelector('.neck')
    await page.waitForTimeout(500)
    await capture('home')
    await pos(3, 5)
    assert.match(await text(), /C4/)
    await click('A 型')
    await click('扫弦')
    await tab(1)
    await page.getByLabel('练习弦', { exact: true }).selectOption('3')
    const q = await page.locator('h2').first().innerText()
    const [, a, b, name] = q.match(/ (\d+)–(\d+) 品找到 (.+)$/)
    const f = Array.from({ length: +b - a + 1 }, (_, i) => +a + i).find(
      (f) => 'C C♯ D D♯ E F F♯ G G♯ A A♯ B'.split(' ')[(7 + f) % 12] === name,
    )
    await pos(3, f)
    assert.match(await text(), /回答正确/)
    await click('下一题')
    await click('认音名')
    await click('提示')
    await page.locator('.answerNotes button').first().click()
    await click('下一题')
    await page.evaluate(() =>
      Object.defineProperty(navigator.mediaDevices, 'getUserMedia', {
        configurable: true,
        value: async () => {
          throw new DOMException('denied', 'NotAllowedError')
        },
      }),
    )
    await click('开启真琴找音')
    await page.getByText(/无法使用麦克风/).waitFor()
    await pos(2, 2)
    await tab(2)
    for (let i = 0; i < 12; i++) {
      await page.getByLabel('根音', { exact: true }).selectOption(String(i))
      for (let k = 0; k < 5; k++) await page.locator('.lessonShapes button').nth(k).click()
    }
    await page.getByLabel('根音', { exact: true }).selectOption('0')
    await click('A 型')
    await click('提取三和弦')
    await click('降低三音')
    await capture('caged')
    await click('换调自测')
    await click('提示根音')
    await click('显示全型')
    await tab(3)
    await page.getByLabel('根音', { exact: true }).selectOption('0')
    await pos(3, 5)
    await pos(2, 5)
    await pos(1, 3)
    await click('提交和弦')
    assert.match(await text(), /构建正确/)
    await click('带入自由探索')
    await pos(2, 4)
    assert.equal(await page.locator('h2').first().innerText(), 'Cm')
    await capture('lab')
    await tab(4)
    await page.reload()
    await tab(4)
    await page.locator('.log').first().waitFor()
    assert.equal(await page.locator('.log').count(), 4)
    const [dl] = await Promise.all([page.waitForEvent('download'), click('导出备份')])
    await page.locator('input[type=file]').setInputFiles(await dl.path())
    await click('确认合并')
    assert.equal(await page.locator('.log').count(), 4)
    await page
      .locator('input[type=file]')
      .setInputFiles({ name: 'broken.json', mimeType: 'application/json', buffer: Buffer.from('bad') })
    await page.getByText(/原有记录保持不变/).waitFor()
    assert.equal(await page.locator('.log').count(), 4)
    await tab(1)
    await page.getByLabel('练习弦', { exact: true }).selectOption('3')
    await page.getByLabel('最低品', { exact: true }).selectOption('5')
    await page.getByLabel('最高练习品', { exact: true }).selectOption('0')
    // Send a synthetic guitar-range test tone to the Web Audio input, never a real microphone.
    const prompt = await page.locator('h2').innerText()
    const target = prompt.endsWith('C') ? 60 : 61
    await page.evaluate(async (m) => {
      const ctx = new AudioContext()
      await ctx.resume()
      const dest = ctx.createMediaStreamDestination()
      const osc = ctx.createOscillator()
      osc.frequency.value = 440 * 2 ** ((m - 69) / 12)
      osc.connect(dest)
      osc.start()
      window.testStream = dest.stream
      Object.defineProperty(navigator.mediaDevices, 'getUserMedia', {
        configurable: true,
        value: async () => dest.stream,
      })
    }, target)
    await click('开启真琴找音')
    await page.getByText(/已听到/).waitFor()
    await pos(3, target - 55)
    await page.getByText(/音高正确.*位置正确/).waitFor()
    await page.waitForFunction(() => window.testStream.getTracks()[0].readyState === 'ended')
    await page.reload()
    await tab(1)
    await click('认音名')
    for (let i = 0; i < 10; i++) {
      await page.locator('.answerNotes button').nth(i).click()
      await click(i === 9 ? '本轮总结' : '下一题')
    }
    await page.getByText('完成一轮练习').waitFor()
    await click('再练一轮')
    await click('找全音名')
    await page.getByLabel('最高练习品', { exact: true }).selectOption({ label: '12 品' })
    const targetNote = page.getByLabel('目标音', { exact: true })
    await targetNote.selectOption({ label: 'E' })
    const es = [
      [1, 0],
      [1, 12],
      [2, 5],
      [3, 9],
      [4, 2],
      [5, 7],
      [6, 0],
      [6, 12],
    ]
    for (const [s, f] of es) await pos(s, f)
    await pos(2, 6)
    await pos(2, 6)
    assert.equal(await page.locator('[data-pos][aria-pressed=true]').count(), 8)
    await click('提交答案')
    await page.getByText('全部找对！').waitFor()
    await click('逐个试听')
    await click('下一题')
    await page.waitForTimeout(450)
    assert.equal(await page.locator('.flash').count(), 0)
    await pos(6, 0)
    await pos(1, 1)
    await click('提交答案')
    await page.getByText('漏选 7 处').waitFor()
    assert.match(await text(), /错选 1 处/)
    await capture('all-notes')
    await tab(4)
    await click('找全音名')
    assert.equal(await page.locator('.log').count(), 17)
    assert.equal(await page.locator('.spot.filled,.openCell.filled').count(), 9)
    const [mixed] = await Promise.all([page.waitForEvent('download'), click('导出备份')])
    await page.locator('input[type=file]').setInputFiles(await mixed.path())
    await page.getByText(/新增 0 条，跳过已存在的 17 条记录/).waitFor()
    await click('确认合并')
    await tab(1)
    await click('找全音名')
    await page.getByLabel('练习弦', { exact: true }).selectOption('3')
    await targetNote.selectOption({ label: 'C' })
    assert.ok(await page.locator('[data-pos="1-1"]').isDisabled())
    await pos(3, 5)
    await pos(3, 17)
    await click('提交答案')
    await page.getByText('全部找对！').waitFor()
    await click('下一题')
    await page.getByLabel('限时', { exact: true }).selectOption({ label: '5 秒' })
    await pos(3, 17)
    await page.getByText(/时间到/).waitFor({ timeout: 7500 })
    assert.match(await text(), /漏选 · 3 弦 5 品/)
    await page.getByLabel('限时', { exact: true }).selectOption({ label: '不限时' })
    await page.getByLabel('最高练习品', { exact: true }).selectOption({ label: '1 品' })
    assert.equal(await targetNote.inputValue(), '0')
    assert.deepEqual(await targetNote.locator('option').allTextContents(), ['随机', 'G', 'G♯'])
    await page.getByLabel('练习弦', { exact: true }).selectOption('0')
    for (const width of [320, 390, 768, 1024]) {
      await page.setViewportSize({ width, height: 850 })
      for (let i = 0; i < 5; i++) {
        await tab(i)
        if (i === 1) await click('找全音名')
        const overflow = await page.evaluate(() => [
          document.documentElement.scrollWidth,
          ...Array.from(
            document.querySelectorAll('main .tools,main .questionBox,main .seg,main .boardFoot'),
          )
            .filter((el) => el.scrollWidth > el.clientWidth + 1)
            .map((el) => el.className),
        ])
        assert.deepEqual(overflow, [width], 'Overflow at ' + width + ' tab ' + i)
        if (width === 390) await capture('phone' + i)
      }
    }
    assert.deepEqual(errors, [])
    console.log(
      'OK: board, practice, find all, mic, 60 CAGED combinations, chord handoff, persisted records, backup merge, mobile widths',
    )
  } finally {
    await browser.close()
  }
})().catch((err) => {
  console.error(err)
  process.exitCode = 1
})
