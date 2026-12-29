import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { spawn } from 'node:child_process'
import { createServer } from 'node:net'
import { chromium } from 'playwright-core'
import JSZip from 'jszip'

const EDGE_PATH =
  process.env.E2E_BROWSER ||
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
const previewDir = resolve(process.cwd(), 'preview')
await mkdir(previewDir, { recursive: true })

const failures = []
let previewProcess = null
let browser = null
let baseUrl = process.env.E2E_URL || ''
let checks = 0

async function openPort() {
  return new Promise((resolvePort, reject) => {
    const server = createServer()
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => {
      const address = server.address()
      const port = typeof address === 'object' && address ? address.port : 0
      server.close(() => resolvePort(port))
    })
  })
}

async function ensurePreviewServer() {
  if (baseUrl) return
  const port = await openPort()
  previewProcess = spawn(
    process.execPath,
    [
      resolve('node_modules/vite/bin/vite.js'),
      'preview',
      '--host',
      '127.0.0.1',
      '--port',
      String(port),
      '--strictPort',
      '--bypass-lock',
    ],
    { cwd: process.cwd(), stdio: 'ignore', windowsHide: true },
  )
  baseUrl = `http://127.0.0.1:${port}/`
  const deadline = Date.now() + 20_000
  while (Date.now() < deadline) {
    try {
      const response = await fetch(baseUrl)
      if (response.ok) return
    } catch {
      // Vite preview has not finished binding yet.
    }
    await new Promise((resolveWait) => setTimeout(resolveWait, 200))
  }
  throw new Error('Vite preview server did not start within 20 seconds.')
}

function assert(condition, message) {
  checks += 1
  if (!condition) throw new Error(message)
}

async function waitForFonts(page) {
  await page.evaluate(() => document.fonts?.ready)
}

async function assertNoOverflow(page, label) {
  const metrics = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }))
  assert(
    metrics.scrollWidth <= metrics.clientWidth + 1,
    `${label}: horizontal overflow (${metrics.scrollWidth} > ${metrics.clientWidth})`,
  )
}

async function assertHeroSingleLine(page, sceneClass, sampleText, label) {
  const measured = await page.evaluate(
    async ({ sceneClass: targetClass, sampleText: sample }) => {
      const hero = document.querySelector(`${targetClass} .sn-hero`)
      if (!hero) return null
      const number = hero.querySelector('b')
      const unit = hero.querySelector('span')
      if (!number || !unit) return null
      const settle = () =>
        new Promise((resolveFrame) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolveFrame(null))),
        )
      const rectsFor = (element) => {
        const range = document.createRange()
        range.selectNodeContents(element)
        return [...range.getClientRects()].filter((rect) => rect.width > 0 && rect.height > 0)
      }
      const originalText = number.textContent
      const hadLongClass = hero.classList.contains('is-long')
      number.textContent = sample
      hero.classList.add('is-long')
      await settle()
      const result = {
        numberLines: rectsFor(number).length,
        unitLines: rectsFor(unit).length,
        numberWidth: number.getBoundingClientRect().width,
        unitWidth: unit.getBoundingClientRect().width,
        heroWidth: hero.getBoundingClientRect().width,
        overflow: hero.scrollWidth - hero.clientWidth,
      }
      number.textContent = originalText
      if (!hadLongClass) hero.classList.remove('is-long')
      await settle()
      return result
    },
    { sceneClass, sampleText },
  )
  assert(measured != null, `${label}: hero block missing`)
  assert(
    measured.numberLines === 1 && measured.unitLines === 1,
    `${label}: big number or unit wrapped on mobile: ${JSON.stringify(measured)}`,
  )
  assert(
    measured.overflow <= 1 && measured.numberWidth + measured.unitWidth + 11 <= measured.heroWidth + 1,
    `${label}: big number row does not fit on mobile: ${JSON.stringify(measured)}`,
  )
}

async function assertSceneFits(page, label) {
  const metrics = await page.evaluate(() => {
    const inner = document.querySelector('.story-fit-inner')
    const outer = document.querySelector('.story-fit')
    const body = document.querySelector('.cinema-scene-body')
    if (!inner || !outer || !body) return null
    const ir = inner.getBoundingClientRect()
    const or = outer.getBoundingClientRect()
    return {
      left: ir.left,
      top: ir.top,
      right: ir.right,
      bottom: ir.bottom,
      outerLeft: or.left,
      outerTop: or.top,
      outerRight: or.right,
      outerBottom: or.bottom,
      scale: getComputedStyle(inner).getPropertyValue('--fit-scale').trim(),
    }
  })
  assert(metrics != null, `${label}: fit scene wrapper missing`)
  assert(
    metrics.left >= metrics.outerLeft - 2 &&
      metrics.right <= metrics.outerRight + 2 &&
      metrics.top >= metrics.outerTop - 2 &&
      metrics.bottom <= metrics.outerBottom + 2,
    `${label}: scene overflows the fitted stage ${JSON.stringify(metrics)}`,
  )
  const scale = Number(metrics.scale)
  assert(scale > 0.45 && scale <= 1, `${label}: unexpected fit scale ${metrics.scale}`)
}

async function assertHourbars(page, label) {
  const heights = await page.locator('.st-hourbar > span').evaluateAll((els) =>
    els.map((el) => el.getBoundingClientRect().height),
  )
  assert(heights.length === 24, `${label}: hourly chart should have 24 bars`)
  assert(Math.max(...heights) >= 70, `${label}: hourly bars collapsed (${Math.max(...heights)})`)
  // Bars are laid out inside a scaled fit stage, so a 3px baseline bar can read
  // just under 3 screen pixels; anything above 2.5px is visibly present.
  assert(heights.filter((height) => height >= 2.5).length >= 20, `${label}: too many hourly bars collapsed`)
}

async function assertScaleStable(page, label) {
  const read = () => page.evaluate(() => {
    const inner = document.querySelector('.story-page.is-active .story-fit-inner')
    return inner ? getComputedStyle(inner).getPropertyValue('--fit-scale').trim() : null
  })
  const first = await read()
  await page.waitForTimeout(900)
  const second = await read()
  const a = Number(first)
  const b = Number(second)
  assert(a > 0 && b > 0, `${label}: fit scale unreadable (${first} -> ${second})`)
  assert(Math.abs(a - b) < 0.004, `${label}: fit scale crept after page entry (${first} -> ${second})`)
}

function pngSize(buffer) {
  assert(buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])), 'poster is not a PNG')
  return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) }
}

async function grabPoster(page, filePath, selector) {
  await page.locator(selector).waitFor({ timeout: 20000 })
  const source = await page.locator(selector).first().getAttribute('src')
  assert(source && source.startsWith('blob:'), 'poster preview has no blob source')
  const dataUrl = await page.evaluate((imageSelector) => {
    const image = document.querySelector(imageSelector)
    const canvas = document.createElement('canvas')
    canvas.width = image.naturalWidth
    canvas.height = image.naturalHeight
    canvas.getContext('2d').drawImage(image, 0, 0)
    return canvas.toDataURL('image/png')
  }, selector)
  const buffer = Buffer.from(dataUrl.slice(dataUrl.indexOf(',') + 1), 'base64')
  await writeFile(filePath, buffer)
  return { buffer, ...pngSize(buffer) }
}

async function gotoStoryPage(targetPage, index) {
  await targetPage.locator('.story-pages').evaluate((element, nextIndex) => {
    element.scrollTo({ top: nextIndex * element.clientHeight, behavior: 'auto' })
  }, index)
  await targetPage.waitForFunction(
    (nextIndex) => document.querySelector('.story-shell')?.getAttribute('data-active-index') === String(nextIndex),
    index,
    { timeout: 5000 },
  )
  await targetPage.waitForTimeout(260)
}

async function waitStoryPage(targetPage, index) {
  await targetPage.waitForFunction(
    (nextIndex) => {
      const root = document.querySelector('.story-shell')
      if (!root || root.getAttribute('data-active-index') !== String(nextIndex)) return false
      const el = document.querySelector('.story-pages')
      return el && Math.abs(el.scrollTop - nextIndex * el.clientHeight) < 2
    },
    index,
    { timeout: 6000 },
  )
}

async function enterFinalByWheel(page) {
  await page.mouse.move(720, 520)
  await page.mouse.wheel(0, 120)
  await page.locator('.final-page').waitFor({ timeout: 6000 })
  await page.locator('.final-poster-image').waitFor({ timeout: 20000 })
  await page.waitForFunction(() => {
    const image = document.querySelector('.final-poster-image')
    return image && image.complete && image.naturalWidth === 1080 && image.naturalHeight === 1920
  })
}

async function assertFinalLayout(page, label) {
  await assertNoOverflow(page, label)
  const metrics = await page.evaluate(() => {
    const pageEl = document.querySelector('.final-page')
    const side = document.querySelector('.final-side')?.getBoundingClientRect()
    const poster = document.querySelector('.final-poster-image')?.getBoundingClientRect()
    return {
      sideBottom: side ? Math.round(side.bottom + pageEl.scrollTop) : -1,
      sideRight: side ? Math.round(side.right) : -1,
      sideLeft: side ? Math.round(side.left) : -1,
      posterWidth: poster ? Math.round(poster.width) : -1,
      posterHeight: poster ? Math.round(poster.height) : -1,
      posterRight: poster ? Math.round(poster.right) : -1,
      posterTop: poster ? Math.round(poster.top + pageEl.scrollTop) : -1,
      sideTop: side ? Math.round(side.top + pageEl.scrollTop) : -1,
      viewportWidth: window.innerWidth,
      viewportHeight: window.innerHeight,
      docHeight: document.documentElement.scrollHeight,
      finalPageScrollHeight: pageEl.scrollHeight,
    }
  })
  assert(metrics.sideRight <= metrics.viewportWidth + 1, `${label}: final side panel overflows viewport`)
  assert(metrics.posterWidth > 50, `${label}: final poster is not visible`)
  assert(metrics.sideBottom <= metrics.finalPageScrollHeight + 24, `${label}: final page content is clipped`)
  if (metrics.viewportWidth > 900) {
    // 9:16 portrait poster sits left of the copy; its height stays within the viewport.
    assert(metrics.posterRight <= metrics.sideLeft + 2, `${label}: portrait poster should sit left of the copy`)
    assert(metrics.posterHeight <= metrics.viewportHeight - 90, `${label}: portrait poster too tall (${metrics.posterHeight} > ${metrics.viewportHeight - 90})`)
    assert(metrics.posterHeight >= 420, `${label}: portrait poster is too small (${metrics.posterHeight})`)
  }
}

try {
  await ensurePreviewServer()
  browser = await chromium.launch({
    executablePath: EDGE_PATH,
    headless: true,
    args: ['--disable-gpu', '--hide-scrollbars'],
  })
  const demoPath = resolve(process.cwd(), 'public/demo/deepseek-demo-export.zip')
  const demoBytes = await readFile(demoPath)

  // ---------------------------------------------------------------- //
  // Desktop flow                                                     //
  // ---------------------------------------------------------------- //
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    locale: 'zh-CN',
    acceptDownloads: true,
  })
  const page = await context.newPage()
  // Pretend the calendar already reads 2027: the report still leads with 2026.
  await page.addInitScript(() => {
    const RealDate = Date
    const fixed = new RealDate('2027-06-01T12:00:00Z').getTime()
    class FakeDate extends RealDate {
      constructor(...args) {
        if (args.length === 0) super(fixed)
        else super(...args)
      }

      static now() {
        return fixed
      }
    }
    window.Date = FakeDate
  })
  const problems = []
  const externalRequests = new Set()
  page.on('pageerror', (error) => problems.push(`pageerror: ${error.message}`))
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(`console: ${message.text()}`)
  })
  page.on('request', (request) => {
    const url = request.url()
    if (url.startsWith('http') && !url.startsWith(baseUrl)) {
      externalRequests.add(url)
    }
  })
  const musicResponses = []
  page.on('response', (response) => {
    if (response.url().includes('yuku-charuzu')) musicResponses.push({ url: response.url(), status: response.status() })
  })

  await page.goto(baseUrl, { waitUntil: 'networkidle' })
  await waitForFonts(page)
  const heroTitle = (await page.locator('h1').innerText()).replace(/\s+/g, ' ').trim()
  assert(heroTitle.includes('DeepSeek') && heroTitle.includes('聊出了') && heroTitle.includes('一整年'), 'landing hero headline is not the chosen DeepSeek line')
  const heroLines = await page.locator('.landing-hero h1 .hero-line').allInnerTexts()
  assert(
    heroLines.length === 3 && heroLines[0].replace(/\s+/g, '') === '你和' && heroLines[1].replace(/\s+/g, '') === 'DeepSeek，' && heroLines[2].replace(/\s+/g, '') === '聊出了一整年。',
    `landing headline should break between 你和 and DeepSeek: ${JSON.stringify(heroLines)}`,
  )
  assert((await page.locator('.story-mute').count()) === 0, 'landing should not show the story music toggle')
  assert((await page.locator('.eyebrow-pill').innerText()).includes('DeepSeek 年度对话报告'), 'DeepSeek eyebrow missing')
  assert((await page.locator('meta[name="description"]').getAttribute('content')).includes('DeepSeek'), 'meta description does not mention DeepSeek')
  assert((await page.locator('.hero-actions .btn-lime').innerText()).includes('上传导出文件'), 'primary CTA should be 上传导出文件')
  assert((await page.locator('.site-header .header-cta').count()) === 0, 'duplicate header upload CTA should be removed')
  assert((await page.locator('.hero-link-btn').count()) === 0, 'paste-export-link entry should be removed')
  assert((await page.locator('.link-modal').count()) === 0, 'link import modal should be removed')
  assert((await page.title()).includes('回响'), 'document title missing brand')
  assert((await page.locator('meta[http-equiv="Content-Security-Policy"]').count()) === 1, 'CSP meta missing')
  await assertNoOverflow(page, 'desktop landing')
  await page.screenshot({ path: resolve(previewDir, 'landing-desktop.png') })

  // The main screen is now just the hero: old long-form sections must be gone.
  for (const selector of ['#how', '#inside', '#privacy', '#faq', '.marquee', '.steps-grid', '.feature-bento', '.privacy-panel', '.landing-closing', '.site-footer']) {
    assert((await page.locator(selector).count()) === 0, `old landing section should be removed: ${selector}`)
  }
  assert((await page.locator('.hero-trust li').count()) === 3, 'privacy chips missing on landing')
  assert((await page.locator('.landing-demo-link').count()) === 0, 'demo data entry should be removed from landing')
  assert(!(await page.locator('.landing-hero').innerText()).includes('演示数据'), 'landing should not offer demo data')
  assert((await page.locator('.hero-aurora').count()) === 3, 'multicolour aurora layers missing on landing')
  assert((await page.locator('.hero-scrim').count()) === 1, 'landing aurora scrim missing')
  const exportHint = (await page.locator('.hero-export-hint').innerText()).trim()
  assert(
    exportHint === 'DeepSeek网页端/移动端 →「设置」→「数据管理」→「导出所有历史对话」',
    `landing export hint is missing or wrong: ${exportHint}`,
  )
  const heroLead = await page.locator('.hero-lead').innerText()
  assert(heroLead.includes('只属于你的年度报告'), 'landing lead should keep the core promise')
  assert(
    !heroLead.includes('9:16') && !heroLead.includes('年度分享海报') && !heroLead.includes('年度回响'),
    `landing lead should drop the removed magazine/poster sentence: ${heroLead}`,
  )
  assert(!/滑/.test(await page.locator('.landing-hero').innerText()), 'landing should not use stale sliding wording')
  assert(!(await page.locator('.landing-hero').innerText()).includes('16:9'), 'landing should not mention the old 16:9 landscape poster')
  assert(!(await page.locator('.landing-hero').innerText()).includes('3:4'), 'landing should not mention the old 3:4 poster')
  assert((await page.locator('.stack-card-foot').innerText()).includes('9 : 16'), 'landing preview card should show 9 : 16')
  assert((await page.locator('.slim-footer').innerText()).includes('非 DeepSeek 官方产品'), 'slim footer disclaimer missing')
  // The landing's first screen is a pure full-bleed colour hero: no paper
  // footer strip peeks into the fold. The footer sits right below and shows up
  // after a small scroll.
  for (const [width, height] of [[1440, 1000], [1440, 800], [1366, 720], [1366, 650]]) {
    await page.setViewportSize({ width, height })
    await page.waitForTimeout(300)
    const metrics = await page.evaluate(() => {
      const hero = document.querySelector('.landing-hero')?.getBoundingClientRect()
      const footer = document.querySelector('.slim-footer')?.getBoundingClientRect()
      const h1 = document.querySelector('.landing-hero h1')?.getBoundingClientRect()
      const preview = document.querySelector('.hero-preview')
      const scale = document.querySelector('.hero-preview-inner')
      return {
        innerHeight: window.innerHeight,
        scrollHeight: document.documentElement.scrollHeight,
        cta: document.querySelector('.hero-actions .btn-lime')?.getBoundingClientRect(),
        heroBottom: hero?.bottom ?? -1,
        footerTop: footer?.top ?? -1,
        footerBottom: footer?.bottom ?? -1,
        h1Height: h1?.height ?? 0,
        h1ScrollWidth: document.querySelector('.landing-hero h1')?.scrollWidth ?? 0,
        previewScale: scale ? getComputedStyle(scale).getPropertyValue('--preview-scale').trim() : '',
        previewHeight: preview?.clientHeight ?? 0,
      }
    })
    assert(
      metrics.scrollHeight > metrics.innerHeight,
      `landing should let the reader scroll down to the footer at ${width}x${height}: ${JSON.stringify(metrics)}`,
    )
    assert(
      metrics.cta && metrics.cta.top >= 0 && metrics.cta.bottom <= metrics.innerHeight,
      `primary CTA should be visible without scrolling at ${width}x${height}: ${JSON.stringify(metrics.cta)}`,
    )
    assert(
      Math.abs(metrics.heroBottom - metrics.innerHeight) <= 1,
      `first screen should be pure hero up to the fold at ${width}x${height}: ${JSON.stringify(metrics)}`,
    )
    assert(
      metrics.footerTop >= metrics.innerHeight - 1 && metrics.footerBottom - metrics.innerHeight >= 35,
      `paper footer should sit below the fold at ${width}x${height}: ${JSON.stringify(metrics)}`,
    )
    assert(metrics.h1Height >= 120, `landing headline should not be tiny at ${width}x${height}: ${metrics.h1Height}`)
    assert(Number(metrics.previewScale) >= 0.78, `hero preview should not be tiny at ${width}x${height}: ${metrics.previewScale}`)
  }
  await page.setViewportSize({ width: 1440, height: 800 })
  await page.waitForTimeout(300)
  await page.screenshot({ path: resolve(previewDir, 'landing-short-desktop.png') })
  await page.setViewportSize({ width: 1366, height: 650 })
  await page.waitForTimeout(300)
  await page.screenshot({ path: resolve(previewDir, 'landing-1366x650.png') })
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
  await page.waitForTimeout(250)
  const scrolledFooter = await page.locator('.slim-footer').boundingBox()
  assert(
    scrolledFooter && scrolledFooter.y >= 0 && scrolledFooter.y + scrolledFooter.height <= 650 + 1,
    `paper footer should slide into view after scrolling a bit: ${JSON.stringify(scrolledFooter)}`,
  )
  await page.screenshot({ path: resolve(previewDir, 'landing-footer-scroll.png') })
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.waitForTimeout(250)
  await page.setViewportSize({ width: 1440, height: 1000 })
  await page.waitForTimeout(300)

  // Guide drawer: desktop slides from the right and holds only a minimal privacy statement.
  await page.locator('.guide-trigger').click()
  await page.locator('.guide-drawer').waitFor()
  await page.waitForTimeout(450)
  assert((await page.locator('.guide-drawer').getAttribute('role')) === 'dialog', 'guide panel should be a dialog')
  assert((await page.locator('.guide-drawer').getAttribute('aria-modal')) === 'true', 'guide panel should be modal')
  const drawerBox = await page.locator('.guide-drawer').boundingBox()
  assert(drawerBox && drawerBox.x + drawerBox.width > 1430 && drawerBox.height >= 990, `guide drawer is not a full-height right panel: ${JSON.stringify(drawerBox)}`)
  assert((await page.locator('.guide-section').count()) === 1, 'guide drawer should only hold the privacy section')
  assert((await page.locator('.guide-pages').count()) === 0, 'guide drawer should not list story pages anymore')
  assert((await page.locator('.guide-faq').count()) === 0, 'guide drawer should not contain an FAQ anymore')
  assert((await page.locator('.guide-privacy').count()) === 1, 'guide privacy section missing')
  const guideText = await page.locator('.guide-drawer').innerText()
  for (const expected of ['PRIVACY', '你的记录，只留在这里', '不会上传', '刷新页面后', '保存年度分享海报', '独立本地工具，非 DeepSeek 官方产品']) {
    assert(guideText.includes(expected), `guide drawer missing: ${expected}`)
  }
  for (const stale of ['怎么用', '常见问题', '报告里有什么', '9:16 年度分享海报', '复制到 DeepSeek 网页端', '调整评语', 'AI 评语', '分享长图', '3:4', '16:9', '1920×1080']) {
    assert(!guideText.includes(stale), `guide drawer still contains removed content: ${stale}`)
  }
  const guideBili = page.locator('.guide-bili')
  assert((await guideBili.count()) === 1, 'guide drawer should include the bilibili entry')
  assert((await guideBili.innerText()).replace(/\s+/g, ' ').trim() === 'by神码咚吸 · bilibili', 'guide bilibili entry label is wrong')
  assert((await guideBili.getAttribute('href')) === 'https://b23.tv/dLxarkB', 'guide bilibili link is wrong')
  assert((await guideBili.getAttribute('target')) === '_blank', 'guide bilibili link should open in a new tab')
  const guideBiliRel = (await guideBili.getAttribute('rel')) || ''
  assert(guideBiliRel.includes('noopener') && guideBiliRel.includes('noreferrer'), 'guide bilibili link should carry a safe rel')
  assert((await page.evaluate(() => document.body.style.overflow)) === 'hidden', 'guide drawer should lock body scroll')
  await page.screenshot({ path: resolve(previewDir, 'guide-drawer-desktop.png') })
  await page.locator('.guide-close').click()
  await page.locator('.guide-drawer').waitFor({ state: 'detached' })
  assert((await page.evaluate(() => document.body.style.overflow)) !== 'hidden', 'closing guide should restore page scroll')
  // Scrim and Escape also close it.
  await page.locator('.guide-trigger').click()
  await page.locator('.guide-drawer').waitFor()
  await page.locator('.guide-scrim').click({ position: { x: 120, y: 400 } })
  await page.locator('.guide-drawer').waitFor({ state: 'detached' })
  await page.locator('.guide-trigger').click()
  await page.locator('.guide-drawer').waitFor()
  await page.keyboard.press('Escape')
  await page.locator('.guide-drawer').waitFor({ state: 'detached' })

  // Reject an unsupported export version rather than guessing.
  const futureZip = new JSZip()
  futureZip.file('manifest.json', JSON.stringify({ export_format_version: 4 }))
  futureZip.file(
    'chat_sessions/1.json',
    JSON.stringify({
      id: '1',
      title: 'future',
      current_message_id: 1,
      inserted_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:01Z',
      messages: [
        {
          id: 1,
          parent_id: null,
          role: 'USER',
          inserted_at: '2026-01-01T00:00:00Z',
          fragments: [{ type: 'REQUEST', content: 'future format' }],
        },
      ],
    }),
  )
  await page.locator('input[type="file"]').setInputFiles({
    name: 'future-v4.zip',
    mimeType: 'application/zip',
    buffer: await futureZip.generateAsync({ type: 'nodebuffer' }),
  })
  await page.locator('.error-dialog').waitFor({ timeout: 15000 })
  const versionError = await page.locator('.error-dialog').innerText()
  assert(versionError.includes('export_format_version: 4'), 'unsupported version error was not explicit')
  await page.waitForTimeout(350)
  await page.screenshot({ path: resolve(previewDir, 'error-version-desktop.png') })
  await page.locator('.error-close').click()
  await page.locator('.landing').waitFor()

  // Nickname: synthetic copy of the demo export carrying only a display name in user.json.
  const nicknameZip = await JSZip.loadAsync(demoBytes)
  const demoUser = JSON.parse(await nicknameZip.file('user.json').async('string'))
  demoUser.oauth_profiles = [
    { provider: 'WECHAT', profile_json: JSON.stringify({ name: 'aluminum', id: 'demo-openid' }) },
  ]
  nicknameZip.file('user.json', JSON.stringify(demoUser))
  await page.locator('input[type="file"]').setInputFiles({
    name: 'nickname-demo.zip',
    mimeType: 'application/zip',
    buffer: await nicknameZip.generateAsync({ type: 'nodebuffer' }),
  })
  await page.locator('.story-shell').waitFor({ timeout: 25000 })
  await waitForFonts(page)
  await page.waitForTimeout(1100)
  assert((await page.locator('.co-hi').innerText()).includes('aluminum'), 'nickname greeting missing on story cover')
  await page.screenshot({ path: resolve(previewDir, 'story-nickname-cover.png') })
  await page.locator('.story-reset-btn').click()
  await page.locator('.landing').waitFor()

  // Load the bundled synthetic v3 ZIP through the real file input.
  await page.locator('input[type="file"]').setInputFiles(demoPath)
  await page.locator('.story-shell').waitFor({ timeout: 25000 })
  await waitForFonts(page)
  assert((await page.locator('.cinema-gate').count()) === 0, 'old timed cinema gate should be gone')
  assert((await page.locator('.cinema-start').count()) === 0, 'old start button should be gone')
  assert((await page.locator('.cinema-music-input').count()) === 0, 'music slot must not expose a local picker')
  assert((await page.locator('.story-skip-btn:not(.story-reset-btn)').count()) === 0, 'skip-to-report entry must be gone')
  assert((await page.locator('.report-page').count()) === 0, 'old full report must not render')
  assert((await page.locator('.story-reset-btn').count()) === 1, 'reset entry missing in story header')
  assert((await page.locator('.story-top .st-year-picker select').count()) === 0, 'year picker must not appear inside the story pages')
  assert((await page.locator('.story-shell').getAttribute('data-theme')) === 'night-owl', 'story theme should follow the 2026 primary persona')
  const storyThemeVars = await page.evaluate(() => {
    const style = getComputedStyle(document.querySelector('.story-shell'))
    return { accent: style.getPropertyValue('--accent').trim(), ink: style.getPropertyValue('--ink').trim() }
  })
  assert(storyThemeVars.accent === '#ffd36b' && storyThemeVars.ink === '#0a0f26', `story theme vars are wrong: ${JSON.stringify(storyThemeVars)}`)
  await page.waitForTimeout(1400)
  await page.waitForFunction(() => document.querySelector('.story-shell')?.getAttribute('data-music-state') === 'on', { timeout: 8000 })
  assert((await page.locator('.story-mute').count()) === 1, 'story header should expose the music toggle')
  assert((await page.locator('.story-mute').getAttribute('aria-pressed')) === 'true', 'built-in music should start right after parsing')
  assert((await page.locator('.story-mute').getAttribute('aria-label')) === '关闭配乐', 'music toggle should show the playing label')
  assert(
    musicResponses.length >= 1 && musicResponses.every((entry) => entry.url.endsWith('/music/yuku-charuzu.m4a') && (entry.status === 200 || entry.status === 206)),
    `built-in music asset was not loaded: ${JSON.stringify(musicResponses)}`,
  )
  assert((await page.locator('.story-shell').getAttribute('data-active-index')) === '0', 'story auto-advanced without user scrolling')
  assert((await page.locator('.story-pages').evaluate((element) => element.scrollTop)) === 0, 'story scrolled on its own')
  assert((await page.locator('.co-year').innerText()).trim() === '2026', 'cover year is wrong')
  assert((await page.locator('.story-demo-chip').count()) === 0, 'real file import was incorrectly marked as demo')
  assert((await page.locator('.story-progress .cinema-scene-count').innerText()).includes('/ 15'), 'story should have 15 pages')
  await page.locator('.story-mute').click()
  await page.waitForFunction(() => document.querySelector('.story-shell')?.getAttribute('data-music-state') === 'off')
  assert((await page.locator('.story-mute').getAttribute('aria-pressed')) === 'false', 'music toggle should switch off')
  assert((await page.locator('.story-mute').getAttribute('aria-label')) === '开启配乐', 'music toggle should show the off label')
  assert((await page.locator('.story-mute').getAttribute('title')) === '开启配乐', 'music toggle title should reflect the off state')
  await page.locator('.story-mute').click()
  await page.waitForFunction(() => document.querySelector('.story-shell')?.getAttribute('data-music-state') === 'on')
  assert((await page.locator('.story-mute').getAttribute('aria-pressed')) === 'true', 'music toggle should switch back on')
  await assertNoOverflow(page, 'desktop story cover')
  await page.screenshot({ path: resolve(previewDir, 'story-cover-desktop.png') })

  // One mouse-wheel notch turns exactly one page (cover -> totals) and waits for the reader.
  await page.mouse.move(720, 500)
  await page.mouse.wheel(0, 120)
  await waitStoryPage(page, 1)
  const pagesBox = await page.locator('.story-pages').evaluate((element) => ({
    top: element.scrollTop,
    height: element.clientHeight,
  }))
  assert(Math.abs(pagesBox.top - pagesBox.height) < 2, 'wheel did not land on page 2')
  await page.waitForTimeout(1900)
  assert((await page.locator('.sn-hero b').innerText()).trim() === '48', 'count-up did not reach conversation total')
  assert((await page.locator('.sn-row b').first().innerText()).replace(/\s/g, '') === '588', 'message total is wrong')
  assert((await page.locator('.st-totals-chips').innerText()).includes('平均每个活跃日'), 'totals per-day chip missing')
  assert((await page.locator('.st-note').innerText()).includes('48 天'), 'generated totals note missing')
  assert((await page.locator('.story-shell').getAttribute('data-active-index')) === '1', 'story did not wait for the reader')
  assert((await page.locator('.st-total-grid').count()) === 0, 'detail tiles should live on their own page, not the totals page')
  await page.screenshot({ path: resolve(previewDir, 'story-totals-desktop.png') })

  // Trackpad inertia: one swipe = one page. A single gesture emits dozens of wheel
  // events for over a second; the whole tail must not flip a second page.
  await page.evaluate(async () => {
    const el = document.querySelector('.story-pages')
    const fire = (dy) =>
      el.dispatchEvent(new WheelEvent('wheel', { deltaY: dy, bubbles: true, cancelable: true }))
    for (let i = 0; i < 75; i += 1) {
      fire(Math.max(5, Math.round(96 * (1 - i / 80))))
      await new Promise((resolve) => setTimeout(resolve, 16))
    }
  })
  await waitStoryPage(page, 2)
  await page.waitForTimeout(900)
  assert((await page.locator('.story-shell').getAttribute('data-active-index')) === '2', 'trackpad inertia flipped more than one page')
  const afterInertia = await page.locator('.story-pages').evaluate((element) => ({
    top: element.scrollTop,
    height: element.clientHeight,
  }))
  assert(Math.abs(afterInertia.top - 2 * afterInertia.height) < 2, 'trackpad inertia did not settle on page 3')

  // Page 3 is the first split-out big-number scene: you sent vs assistant replies.
  await page.waitForTimeout(1700)
  await assertSceneFits(page, 'desktop dialogue')
  assert((await page.locator('.st-duo').count()) === 1, 'dialogue duo block missing')
  const dialogueText = await page.locator('.st-dialogue').innerText()
  for (const expected of ['你发出', '294', '助手回复', '条消息 · 占全部 50%', '平均每段 6.1 轮', '你占全部消息']) {
    assert(dialogueText.includes(expected), `dialogue scene missing: ${expected}`)
  }
  assert(dialogueText.includes('50%') && dialogueText.includes('平均每段对话'), 'dialogue chips missing')
  assert((await page.locator('.st-duo-side.is-user b').innerText()).trim() === '294', 'user message big number wrong')
  assert((await page.locator('.st-duo-side.is-assistant b').innerText()).trim() === '294', 'assistant message big number wrong')
  assert((await page.locator('.st-duo-bar span').count()) === 2, 'dialogue ratio bar missing')
  await page.screenshot({ path: resolve(previewDir, 'story-dialogue-desktop.png') })

  // One more notch after the gesture settles → page 4 (your questions).
  await page.waitForTimeout(800)
  await page.mouse.move(720, 520)
  await page.mouse.wheel(0, 120)
  await waitStoryPage(page, 3)
  await page.waitForTimeout(2000)
  await assertSceneFits(page, 'desktop questions')
  assert((await page.locator('.st-questions .sn-hero b').innerText()).trim() === '250', 'question big number wrong')
  const questionsText = await page.locator('.st-questions').innerText()
  for (const expected of ['次像在提问', '294', '85%', '25', '平均每条提问', '问号']) {
    assert(questionsText.includes(expected), `questions scene missing: ${expected}`)
  }
  await page.screenshot({ path: resolve(previewDir, 'story-questions-desktop.png') })

  // Page 5: the words written this year.
  await gotoStoryPage(page, 4)
  await page.waitForTimeout(2000)
  await assertSceneFits(page, 'desktop words')
  assert(/3\.3\s*万/.test(await page.locator('.st-words .sn-hero b').innerText()), 'words hero number wrong')
  const wordsText = await page.locator('.st-words').innerText()
  for (const expected of ['字正文', '其中你写下', '7,220', '22%', '678', '平均每段对话']) {
    assert(wordsText.includes(expected), `words scene missing: ${expected}`)
  }
  await page.screenshot({ path: resolve(previewDir, 'story-words-desktop.png') })

  // Page 6: code blocks and estimated tokens.
  await gotoStoryPage(page, 5)
  await page.waitForTimeout(2000)
  await assertSceneFits(page, 'desktop code')
  const codeSceneText = await page.locator('.st-code').innerText()
  for (const expected of ['代码块', '6', 'Token 粗估', '1.8 万', '非账单', '每 8 段对话出现 1 段代码']) {
    assert(codeSceneText.includes(expected), `code scene missing: ${expected}`)
  }
  await page.screenshot({ path: resolve(previewDir, 'story-code-desktop.png') })

  // Page 7: monthly chart.
  await gotoStoryPage(page, 6)
  await page.waitForTimeout(2200)
  await assertSceneFits(page, 'desktop monthly')
  assert((await page.locator('.cr-col').count()) === 12, 'monthly chart should have 12 bars')
  assert((await page.locator('.cr-col.is-peak').count()) === 1, 'peak month bar missing')
  assert((await page.locator('.cr-hour').innerText()).includes('12'), 'peak month should be 12 for the demo')
  assert((await page.locator('.st-note').innerText()).includes('月'), 'monthly note missing')
  const monthCounts = await page.locator('.cr-counts').innerText()
  assert(monthCounts.includes('当月') && monthCounts.includes('全年共'), 'monthly count callout missing')
  const monthMainSize = await page.locator('.cr-count-main strong').evaluate((el) => parseFloat(getComputedStyle(el).fontSize))
  assert(monthMainSize >= 30, `monthly message count should be prominent, got ${monthMainSize}px`)
  await page.screenshot({ path: resolve(previewDir, 'story-monthly-desktop.png') })

  // Next notch → page 8, heatmap.
  await page.waitForTimeout(800)
  await page.mouse.wheel(0, 120)
  await waitStoryPage(page, 7)
  await page.waitForTimeout(2400)
  assert((await page.locator('.st-heat-cell:not(.is-blank)').count()) === 365, 'heatmap should render 365 days for 2026')
  assert((await page.locator('.st-heat-cell.is-busiest').count()) === 1, 'busiest day highlight missing')
  assert((await page.locator('.st-heat-cell.is-busiest .st-heat-crown').count()) === 1, 'busiest day crown badge missing')
  assert((await page.locator('.st-heat-cell.is-streak').count()) === 4, 'longest streak cells missing')
  assert((await page.locator('.st-heat-cell.is-streak .st-heat-ring').count()) === 4, 'longest streak dashed ring missing')
  const streakRings = await page.locator('.st-heat-cell.is-streak .st-heat-ring').evaluateAll((els) =>
    els.map((el) => {
      const style = getComputedStyle(el)
      return {
        width: parseFloat(style.borderTopWidth),
        style: style.borderTopStyle,
        joins: ['sk-join-t', 'sk-join-r', 'sk-join-b', 'sk-join-l'].filter((name) => el.classList.contains(name)).length,
      }
    }),
  )
  assert(
    streakRings.every((ring) => ring.style === 'dashed' && ring.width >= 0.9 && ring.width <= 1.5),
    `streak ring should be the original small dashed line: ${JSON.stringify(streakRings)}`,
  )
  assert(
    streakRings.every((ring) => ring.joins >= 1) && streakRings.filter((ring) => ring.joins === 2).length >= 2,
    `streak cells should join into one contour: ${JSON.stringify(streakRings)}`,
  )
  const streakCellOutline = await page.locator('.st-heat-cell.is-streak').first().evaluate((el) => getComputedStyle(el).outlineStyle)
  assert(streakCellOutline === 'none', `streak cells should not carry a heavy outline: ${streakCellOutline}`)
  assert((await page.locator('.st-heat-legend').innerText()).includes('虚线框'), 'heatmap legend should explain the dashed contour')
  const heatStats = await page.locator('.st-heat-stats').innerText()
  assert(heatStats.includes('48') && heatStats.includes('2 月 26 日'), 'heatmap summary stats missing')
  assert(/月 .*日 .*月 .*日/.test(heatStats.replace(/\s+/g, ' ')), 'streak date range missing from heatmap stats')
  await page.screenshot({ path: resolve(previewDir, 'story-heatmap-desktop.png') })

  await gotoStoryPage(page, 8)
  await page.waitForTimeout(2200)
  await assertSceneFits(page, 'desktop hourly')
  await assertScaleStable(page, 'desktop hourly')
  await assertHourbars(page, 'desktop hourly')
  assert((await page.locator('.st-hourbar').count()) === 24, 'hourly chart should have 24 bars')
  assert((await page.locator('.st-hourbar.is-peak').count()) === 1, 'peak hour bar missing')
  assert((await page.locator('.st-hourbar.is-peak .st-hour-bubble').innerText()).includes('%'), 'peak hour bubble missing')
  assert((await page.locator('.st-hour-peak').innerText()).replace(/\s/g, '').includes('23:00'), 'peak hour should be 23:00 for demo')
  assert((await page.locator('.st-hour-summary').innerText()).includes('深夜'), 'peak period label missing')
  // Day boundary is 04:30: latest comes from before 04:30, earliest from after.
  const extremesText = await page.locator('.st-extremes').innerText()
  assert(
    extremesText.includes('最晚的一次') && extremesText.includes('02:45') && extremesText.includes('3 月 11 日') && extremesText.includes('还在问'),
    'latest user moment should be the last prompt before 04:30 (02:45 on 3 月 11 日)',
  )
  assert(
    extremesText.includes('最早的一次') && extremesText.includes('09:29') && extremesText.includes('7 月 16 日') && extremesText.includes('已经开口'),
    'earliest user moment should be the first prompt at/after 04:30 (09:29 on 7 月 16 日)',
  )
  assert(!extremesText.includes('23:59') && !extremesText.includes('00:00'), 'old clock extremes leaked back into hourly page')
  assert((await page.locator('.st-extreme--late .st-extreme-icon svg').count()) === 1, 'latest moment icon missing')
  assert((await page.locator('.st-extreme--early .st-extreme-icon svg').count()) === 1, 'earliest moment icon missing')
  assert((await page.locator('.st-hourly .st-note').innerText()).includes('4:30'), 'hourly note should explain the 04:30 day boundary')
  await page.screenshot({ path: resolve(previewDir, 'story-hourly-desktop.png') })

  await gotoStoryPage(page, 9)
  await page.waitForTimeout(2200)
  await assertSceneFits(page, 'desktop weekly')
  assert((await page.locator('.st-week-col').count()) === 7, 'weekly chart should have 7 columns')
  assert((await page.locator('.st-week-col.is-weekend').count()) === 2, 'weekend columns missing')
  assert((await page.locator('.st-week-share b').innerText()).includes('%'), 'weekend share missing')
  assert((await page.locator('.st-week-counts').innerText()).includes('216'), 'weekday/weekend counts missing')
  assert((await page.locator('.st-week-split span').count()) === 2, 'weekday/weekend proportion bar missing')
  await page.screenshot({ path: resolve(previewDir, 'story-weekly-desktop.png') })

  await gotoStoryPage(page, 10)
  await page.waitForTimeout(2400)
  await assertSceneFits(page, 'desktop keywords')
  assert((await page.locator('.st-keyword-block .cw-word').count()) === 8, 'keyword scene should show 8 words above the catchphrase block')
  assert((await page.locator('.st-catch-item').count()) === 3, 'catchphrase block should list the top 3 phrases')
  const labelSizes = await page.locator('.st-keywords .st-sub-label').evaluateAll((els) =>
    els.map((el) => parseFloat(getComputedStyle(el).fontSize)),
  )
  assert(labelSizes.length === 2 && labelSizes.every((size) => size >= 15.5), `keyword/catchphrase headings too small: ${labelSizes}`)
  const catchText = await page.locator('.st-catch').innerText()
  for (const expected of ['怎么…', '× 105', '36%', '能不能…', '× 45', '15%', '帮我…', '× 31', '11%']) {
    assert(catchText.includes(expected), `catchphrase block missing: ${expected}`)
  }
  assert((await page.locator('.st-note').innerText()).includes('口头禅'), 'keyword note should mention catchphrases')
  assert((await page.locator('.st-note').innerText()).length > 10, 'keyword note missing')
  await page.screenshot({ path: resolve(previewDir, 'story-keywords-desktop.png') })

  await gotoStoryPage(page, 11)
  await page.waitForTimeout(2200)
  await assertSceneFits(page, 'desktop topics')
  assert((await page.locator('.st-topic-row').count()) === 7, 'topic list should have 7 rows')
  assert((await page.locator('.st-topic-strip span').count()) === 7, 'topic share strip missing')
  assert((await page.locator('.st-topic-row').first().innerText()).includes('%'), 'topic share missing')
  assert((await page.locator('.st-topic-row.is-top').count()) === 3, 'top-3 topic highlights missing')
  await page.screenshot({ path: resolve(previewDir, 'story-topics-desktop.png') })

  await gotoStoryPage(page, 12)
  await page.waitForTimeout(2000)
  await assertSceneFits(page, 'desktop longest')
  assert((await page.locator('.st-longest-card h3').innerText()).length > 0, 'longest conversation title missing')
  assert(Number((await page.locator('.st-longest-num b').innerText()).replace(/,/g, '')) > 0, 'longest message count missing')
  assert((await page.locator('.st-longest-compare').innerText()).includes('平均'), 'longest comparison missing')
  assert((await page.locator('.st-longest-bar-row').count()) === 2, 'longest comparison bars missing')
  await page.screenshot({ path: resolve(previewDir, 'story-longest-desktop.png') })

  await gotoStoryPage(page, 13)
  await page.waitForTimeout(2400)
  await assertSceneFits(page, 'desktop persona')
  assert((await page.locator('.cp-title').innerText()).includes('深夜漫游者'), 'persona reveal did not render')
  assert((await page.locator('.st-persona-desc').innerText()).length > 10, 'persona description missing')
  assert((await page.locator('.st-persona-shares > div').count()) === 3, 'persona share stats missing')
  await page.screenshot({ path: resolve(previewDir, 'story-persona-desktop.png') })

  await gotoStoryPage(page, 14)
  await page.waitForTimeout(1700)
  await assertSceneFits(page, 'desktop quote')
  await page.screenshot({ path: resolve(previewDir, 'story-quote-desktop.png') })

  // Built-in quote only.
  assert((await page.locator('.cq-edit').count()) === 0, 'quote edit entry should be removed')
  assert((await page.locator('.scene-quote blockquote').innerText()).trim() === '夜晚归你，答案也归你。', 'built-in annual quote did not match persona')
  assert((await page.locator('.st-continue-btn').count()) === 1, 'continue-to-final CTA missing on quote page')
  assert((await page.locator('.cq-layout').count()) === 1, 'quote + verse two-column layout missing')
  assert((await page.locator('.cq-verse').count()) === 1, 'persona verse card missing on quote page')
  const verseText = await page.locator('.cq-verse').innerText()
  for (const expected of ['A VERSE FOR YOU', '夜把喧嚣收走', '屏幕还亮着', '深夜漫游者 · NIGHT OWL']) {
    assert(verseText.includes(expected), `quote verse missing: ${expected}`)
  }
  const quoteColumns = await page.evaluate(() => getComputedStyle(document.querySelector('.cq-layout')).gridTemplateColumns.split(' ').length)
  assert(quoteColumns === 2, `desktop quote page should be two columns, got ${quoteColumns}`)

  // One more wheel notch on the last story page opens the separate final summary page.
  await page.waitForTimeout(900)
  await enterFinalByWheel(page)
  await page.waitForTimeout(800)
  assert((await page.locator('.story-shell').count()) === 0, 'story shell should be replaced by the final page')
  assert((await page.locator('.final-page').getAttribute('data-final-page')) === 'true', 'final page marker missing')
  assert((await page.locator('.final-page .final-lead').count()) === 0, 'final page lead paragraph should be removed')
  assert((await page.locator('.final-page .final-excl').count()) === 0, 'final page exclusion note should be removed')
  assert((await page.locator('.final-page .final-title').count()) === 1, 'final page title missing')
  const finalSideText = await page.locator('.final-side').innerText()
  assert(finalSideText.includes('YOUR YEAR IN ONE IMAGE'), 'final page kicker missing')
  assert(!finalSideText.includes('其余细节'), 'final page exclusion copy should be gone')
  assert(!finalSideText.includes('不进海报'), 'final page exclusion copy should be gone')
  assert(finalSideText.includes('保存分享海报'), 'final poster save action missing')
  assert(!finalSideText.includes('长图'), 'stale poster wording (长图) still present')
  assert((await page.locator('.final-includes').count()) === 0, 'final page included-blocks tags should be removed')
  for (const staleTag of ['年度人设', '年度金句', '年度数据', '全年热力图', '网站二维码']) {
    assert(!finalSideText.includes(staleTag), `final page should not list small tag: ${staleTag}`)
  }
  const finalText = await page.locator('.final-page').innerText()
  assert(!finalText.includes('这是总结不是原文'), 'stale summary disclaimer still on final page')
  assert(!finalText.includes('四个数字'), 'stale four-numbers wording still on final page')
  assert((await page.locator('.final-privacy').count()) === 0, 'final privacy block should be removed')
  assert((await page.locator('.final-page').getAttribute('data-final-year')) === '2026', 'final page should lead with 2026')
  assert((await page.locator('.final-top .st-year-picker select').inputValue()) === '2026', 'final year picker should start on 2026')
  assert((await page.locator('.final-poster-image').getAttribute('alt')) === '2026 年度分享海报', 'poster alt text is wrong')
  await assertFinalLayout(page, 'desktop final page')
  assert((await page.locator('.final-mute').count()) === 1, 'final page should keep the music toggle')
  assert((await page.locator('.final-page').getAttribute('data-music-state')) === 'on', 'music should keep playing on the final page')
  const finalBili = page.locator('.final-bili')
  assert((await finalBili.count()) === 1, 'final page should include the bilibili entry')
  assert((await finalBili.innerText()).replace(/\s+/g, ' ').trim() === 'by神码咚吸 · bilibili', 'final bilibili entry label is wrong')
  assert((await finalBili.getAttribute('href')) === 'https://b23.tv/dLxarkB', 'final bilibili link is wrong')
  assert((await finalBili.getAttribute('target')) === '_blank', 'final bilibili link should open in a new tab')
  const finalBiliRel = (await finalBili.getAttribute('rel')) || ''
  assert(finalBiliRel.includes('noopener') && finalBiliRel.includes('noreferrer'), 'final bilibili link should carry a safe rel')
  const finalBiliBox = await finalBili.boundingBox()
  const finalPanelBox = await page.locator('.final-side .final-panel').boundingBox()
  assert(
    finalBiliBox && finalPanelBox && finalBiliBox.y >= finalPanelBox.y + finalPanelBox.height - 1 && finalBiliBox.x + finalBiliBox.width <= 1440,
    `final bilibili entry should sit at the bottom of the final page: ${JSON.stringify(finalBiliBox)}`,
  )
  await page.locator('.final-mute').click()
  await page.waitForFunction(() => document.querySelector('.final-page')?.getAttribute('data-music-state') === 'off')
  assert((await page.locator('.final-mute').getAttribute('aria-pressed')) === 'false', 'final music toggle should switch off')
  await page.locator('.final-mute').click()
  await page.waitForFunction(() => document.querySelector('.final-page')?.getAttribute('data-music-state') === 'on')
  assert((await page.locator('.final-mute').getAttribute('aria-pressed')) === 'true', 'final music toggle should switch back on')
  await page.screenshot({ path: resolve(previewDir, 'final-page-desktop.png') })

  const poster = await grabPoster(page, resolve(previewDir, 'annual-report-2026-demo.png'), '.final-poster-image')
  assert(poster.width === 1080, 'poster width is not 1080')
  assert(poster.height === 1920, `poster should be a fixed 9:16 (1080x1920) portrait image, got ${poster.width}x${poster.height}`)
  // v0.11.1 · QR sits directly on the dark footer (no white card / border),
  // blended in the accent tint yet still visibly rendered.
  const qrRegion = await page.evaluate(() => {
    const image = document.querySelector('.final-poster-image')
    const canvas = document.createElement('canvas')
    canvas.width = 1080
    canvas.height = 1920
    const ctx = canvas.getContext('2d')
    ctx.drawImage(image, 0, 0)
    const data = ctx.getImageData(824, 1628, 180, 180).data
    let maxChannel = 0
    let litPixels = 0
    let darkPixels = 0
    for (let i = 0; i < data.length; i += 4) {
      const r = data[i]
      const g = data[i + 1]
      const b = data[i + 2]
      maxChannel = Math.max(maxChannel, r, g, b)
      const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b
      if (luma > 55) litPixels += 1
      if (luma < 45) darkPixels += 1
    }
    return { maxChannel, litPixels, darkPixels }
  })
  assert(qrRegion.maxChannel < 170, `poster QR still has a bright card/border: ${JSON.stringify(qrRegion)}`)
  assert(
    qrRegion.litPixels > 2500 && qrRegion.darkPixels > 4000,
    `poster QR modules should be visible directly on the background: ${JSON.stringify(qrRegion)}`,
  )
  assert((await page.locator('.final-save').isEnabled()), 'save button disabled with poster ready')
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('.final-save').click(),
  ])
  assert(download.suggestedFilename().includes('2026'), 'final poster download filename is wrong')
  assert(download.suggestedFilename().includes('年度分享海报'), 'final poster download name missing 年度分享海报')
  await download.saveAs(resolve(previewDir, 'annual-share-poster-2026.png'))

  // Back to the quote page, then return to final and restart the whole story.
  await page.locator('.final-secondary .cinema-text-btn').first().click()
  await page.locator('.story-shell').waitFor()
  await waitStoryPage(page, 14)
  assert((await page.locator('.scene-quote blockquote').innerText()).includes('夜晚归你'), 'back-to-quote lost quote page')
  await page.locator('.st-continue-btn').click()
  await page.locator('.final-page').waitFor()
  await page.locator('.final-replay').click()
  await page.locator('.story-shell').waitFor()
  await waitStoryPage(page, 0)
  assert((await page.locator('.story-pages').evaluate((element) => element.scrollTop)) === 0, 'restart did not return to cover')
  assert((await page.locator('.co-year').innerText()).trim() === '2026', 'story must stay on 2026 after restart')

  // Year switching exists only on the final poster page and swaps the poster in place.
  await gotoStoryPage(page, 14)
  await page.waitForTimeout(700)
  await page.locator('.st-continue-btn').click()
  await page.locator('.final-page').waitFor()
  await page.locator('.final-poster-image').waitFor({ timeout: 20000 })
  await page.waitForFunction(() => {
    const image = document.querySelector('.final-poster-image')
    return image && image.complete && image.naturalWidth === 1080 && image.naturalHeight === 1920
  })
  await page.waitForTimeout(600)
  await page.locator('.final-top .st-year-picker select').selectOption('2025')
  await page.waitForFunction(() => document.querySelector('.final-page')?.getAttribute('data-final-year') === '2025', {
    timeout: 10000,
  })
  await page.waitForFunction(() => {
    const image = document.querySelector('.final-poster-image')
    return image && image.complete && image.naturalWidth === 1080 && image.naturalHeight === 1920
  })
  await page.waitForTimeout(700)
  assert((await page.locator('.final-top .st-year-picker select').inputValue()) === '2025', 'final page year picker not on 2025')
  assert((await page.locator('.final-poster-image').getAttribute('alt')) === '2025 年度分享海报', 'poster alt did not follow the chosen year')
  const poster2025 = await grabPoster(page, resolve(previewDir, 'annual-report-2025-demo.png'), '.final-poster-image')
  assert(poster2025.width === 1080, '2025 poster width is not 1080')
  assert(poster2025.height === 1920, `2025 poster should also be 1080x1920, got ${poster2025.height}`)
  assert(!poster2025.buffer.equals(poster.buffer), '2025 poster looks identical to 2026')
  await assertFinalLayout(page, 'desktop final page 2025')
  await page.screenshot({ path: resolve(previewDir, 'final-page-2025-desktop.png') })

  // Going back to the story keeps the 2026 primary story untouched (no year switch there).
  await page.locator('.final-secondary .cinema-text-btn').first().click()
  await page.locator('.story-shell').waitFor()
  await waitStoryPage(page, 14)
  assert((await page.locator('.story-top .st-year-picker select').count()) === 0, 'story pages must not expose a year picker')
  assert((await page.locator('.cq-from').innerText()).includes('2026'), 'story quote must stay on the 2026 primary report')
  assert((await page.locator('.story-shell').getAttribute('data-active-page')) === 'quote', 'back-to-story did not return to the quote page')

  // The final page remembers the selected poster year; switching back swaps the poster in place.
  await page.locator('.st-continue-btn').click()
  await page.locator('.final-page').waitFor()
  await page.locator('.final-poster-image').waitFor({ timeout: 20000 })
  await page.waitForTimeout(500)
  assert((await page.locator('.final-page').getAttribute('data-final-year')) === '2025', 'poster year selection was lost on return')
  await page.locator('.final-top .st-year-picker select').selectOption('2026')
  await page.waitForFunction(() => document.querySelector('.final-page')?.getAttribute('data-final-year') === '2026', {
    timeout: 10000,
  })
  await page.waitForFunction(() => {
    const image = document.querySelector('.final-poster-image')
    return image && image.complete && image.naturalWidth === 1080 && image.naturalHeight === 1920
  })
  await page.waitForTimeout(500)
  assert((await page.locator('.final-top .st-year-picker select').inputValue()) === '2026', 'final page year picker did not return to 2026')
  await page.locator('.final-replay').click()
  await page.locator('.story-shell').waitFor()
  await waitStoryPage(page, 0)
  assert((await page.locator('.co-year').innerText()).trim() === '2026', 'replay should start from 2026')
  await page.locator('.story-reset-btn').click()
  await page.locator('.landing').waitFor()

  assert(problems.length === 0, `desktop console/page problems: ${problems.join(' | ')}`)
  assert(externalRequests.size === 0, `unexpected external requests: ${[...externalRequests].join(', ')}`)
  await context.close()

  // ---------------------------------------------------------------- //
  // Mobile flow                                                      //
  // ---------------------------------------------------------------- //
  const mobileContext = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 1,
    isMobile: true,
    hasTouch: true,
    locale: 'zh-CN',
    acceptDownloads: true,
  })
  const mobile = await mobileContext.newPage()
  const mobileProblems = []
  mobile.on('pageerror', (error) => mobileProblems.push(`pageerror: ${error.message}`))
  mobile.on('console', (message) => {
    if (message.type() === 'error') mobileProblems.push(`console: ${message.text()}`)
  })
  await mobile.goto(baseUrl, { waitUntil: 'networkidle' })
  await waitForFonts(mobile)
  await assertNoOverflow(mobile, 'mobile landing')
  const mobileHeroLines = await mobile.locator('.landing-hero h1 .hero-line').allInnerTexts()
  assert(
    mobileHeroLines.length === 3 && mobileHeroLines[0].replace(/\s+/g, '') === '你和' && mobileHeroLines[1].replace(/\s+/g, '') === 'DeepSeek，',
    `mobile landing headline should break after 你和: ${JSON.stringify(mobileHeroLines)}`,
  )
  assert((await mobile.locator('.story-mute').count()) === 0, 'mobile landing should not show the story music toggle')
  const mobileCta = await mobile.locator('.hero-actions .btn-lime').boundingBox()
  assert(
    mobileCta && mobileCta.y >= 0 && mobileCta.y + mobileCta.height <= 844,
    `mobile primary CTA should be visible on the first screen: ${JSON.stringify(mobileCta)}`,
  )
  const mobileHero = await mobile.locator('.landing-hero').boundingBox()
  const mobileFooter = await mobile.locator('.slim-footer').boundingBox()
  assert(
    mobileHero && mobileHero.y + mobileHero.height >= 844 - 1,
    `mobile hero should fill the first screen: ${JSON.stringify(mobileHero)}`,
  )
  assert(
    mobileFooter && mobileFooter.y >= 844 - 1,
    `mobile paper footer should stay below the first screen: ${JSON.stringify(mobileFooter)}`,
  )
  assert((await mobile.locator('.landing-demo-link').count()) === 0, 'mobile landing should not offer demo data')
  assert((await mobile.locator('.hero-export-hint').innerText()).includes('导出所有历史对话'), 'mobile export hint missing')
  await mobile.screenshot({ path: resolve(previewDir, 'landing-mobile.png') })
  await mobile.screenshot({ path: resolve(previewDir, 'landing-full-mobile.png'), fullPage: true })

  // On mobile the guide panel becomes a bottom sheet instead of a right drawer.
  await mobile.locator('.guide-trigger').click()
  await mobile.locator('.guide-drawer').waitFor()
  await mobile.waitForTimeout(500)
  const sheetBox = await mobile.locator('.guide-drawer').boundingBox()
  assert(
    sheetBox && sheetBox.x <= 1 && Math.abs(sheetBox.width - 390) <= 1 && Math.abs(sheetBox.y + sheetBox.height - 844) <= 2 && sheetBox.height < 844,
    `guide panel should be a bottom sheet on mobile: ${JSON.stringify(sheetBox)}`,
  )
  assert((await mobile.locator('.guide-section').count()) === 1, 'mobile guide sheet should only hold the privacy section')
  assert((await mobile.locator('.guide-faq').count()) === 0, 'mobile guide sheet should not contain an FAQ anymore')
  assert((await mobile.locator('.guide-privacy').innerText()).includes('不会上传'), 'mobile privacy statement missing')
  const mobileGuideBili = mobile.locator('.guide-bili')
  assert((await mobileGuideBili.count()) === 1, 'mobile guide sheet should include the bilibili entry')
  assert((await mobileGuideBili.innerText()).replace(/\s+/g, ' ').trim() === 'by神码咚吸 · bilibili', 'mobile guide bilibili label is wrong')
  assert((await mobileGuideBili.getAttribute('href')) === 'https://b23.tv/dLxarkB', 'mobile guide bilibili link is wrong')
  await assertNoOverflow(mobile, 'mobile guide sheet')
  await mobile.screenshot({ path: resolve(previewDir, 'guide-sheet-mobile.png') })
  await mobile.locator('.guide-close').click()
  await mobile.locator('.guide-drawer').waitFor({ state: 'detached' })
  assert((await mobile.evaluate(() => document.body.style.overflow)) !== 'hidden', 'closing mobile guide sheet should restore scroll')
  await mobile.locator('input[type="file"]').setInputFiles(demoPath)
  await mobile.locator('.story-shell').waitFor({ timeout: 25000 })
  await waitForFonts(mobile)
  await mobile.waitForTimeout(900)
  assert((await mobile.locator('.story-demo-chip').count()) === 0, 'story demo chip should be gone')
  assert((await mobile.locator('.story-top .st-year-picker select').count()) === 0, 'mobile story must not show a year picker')
  assert((await mobile.locator('.story-shell').getAttribute('data-theme')) === 'night-owl', 'mobile story theme is wrong')
  await mobile.waitForFunction(() => document.querySelector('.story-shell')?.getAttribute('data-music-state') === 'on', { timeout: 8000 })
  assert((await mobile.locator('.story-mute').count()) === 1, 'mobile story header should expose the music toggle')
  assert((await mobile.locator('.story-mute').getAttribute('aria-pressed')) === 'true', 'mobile built-in music should start right after parsing')
  await assertSceneFits(mobile, 'mobile story cover')
  await assertNoOverflow(mobile, 'mobile story cover')
  await mobile.screenshot({ path: resolve(previewDir, 'story-cover-mobile.png') })

  await gotoStoryPage(mobile, 1)
  await mobile.waitForTimeout(2700)
  assert((await mobile.locator('.sn-hero b').innerText()).trim() === '48', 'mobile count-up did not reach conversation total')
  await assertSceneFits(mobile, 'mobile totals')
  await mobile.screenshot({ path: resolve(previewDir, 'story-totals-mobile.png') })

  for (let index = 0; index < 15; index += 1) {
    await gotoStoryPage(mobile, index)
    await mobile.waitForTimeout(index === 0 ? 600 : index === 8 ? 2200 : 1000)
    await assertNoOverflow(mobile, `mobile story page ${index + 1}`)
    if (index > 0) await assertSceneFits(mobile, `mobile story page ${index + 1}`)
    if (index === 2) {
      assert((await mobile.locator('.st-duo-side b').count()) === 2, 'mobile dialogue duo block missing')
      assert((await mobile.locator('.st-duo-side.is-user b').innerText()).trim() === '294', 'mobile dialogue big number wrong')
    }
    if (index === 3) {
      await assertHeroSingleLine(mobile, '.st-questions', '208.4 万', 'mobile questions long hero')
    }
    if (index === 4) {
      assert(/3\.3\s*万/.test(await mobile.locator('.st-words .sn-hero b').innerText()), 'mobile words big number wrong')
      await assertHeroSingleLine(mobile, '.st-words', '208.4 万', 'mobile words long hero')
    }
    if (index === 5) {
      assert((await mobile.locator('.st-code .st-duo-side').count()) === 2, 'mobile code duo block missing')
    }
    if (index === 8) {
      await assertScaleStable(mobile, 'mobile hourly')
      await assertHourbars(mobile, 'mobile hourly')
      const mobileExtremes = await mobile.locator('.st-extremes').boundingBox()
      assert(mobileExtremes && mobileExtremes.width > 200 && mobileExtremes.height > 60, 'mobile earliest/latest block collapsed')
      const mobileExtremesText = await mobile.locator('.st-extremes').innerText()
      assert(mobileExtremesText.includes('02:45') && mobileExtremesText.includes('09:29'), 'mobile extremes missing 04:30-boundary moments')
      assert(!mobileExtremesText.includes('23:59') && !mobileExtremesText.includes('00:00'), 'mobile old clock extremes leaked back')
    }
    if (index === 14) {
      assert((await mobile.locator('.cq-verse').count()) === 1, 'mobile quote verse card missing')
      assert((await mobile.locator('.cq-verse').innerText()).includes('夜把喧嚣收走'), 'mobile verse text missing')
      const columns = await mobile.evaluate(() => getComputedStyle(document.querySelector('.cq-layout')).gridTemplateColumns.split(' ').length)
      assert(columns === 1, `mobile quote page should stack into one column, got ${columns}`)
    }
    if (index === 10) {
      assert((await mobile.locator('.st-catch-item').count()) === 3, 'mobile catchphrase block missing items')
      const catchBox = await mobile.locator('.st-catch').boundingBox()
      const phraseBox = await mobile.locator('.st-catch-phrase').first().boundingBox()
      assert(catchBox && catchBox.width > 300 && catchBox.height > 160, 'mobile catchphrase block is too small')
      assert(phraseBox && phraseBox.height >= 24, 'mobile catchphrase phrase is too small to read')
    }
    if ([2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14].includes(index)) {
      await mobile.waitForTimeout(1200)
      const pageId = await mobile.locator('.story-shell').getAttribute('data-active-page')
      await mobile.screenshot({ path: resolve(previewDir, `story-${pageId}-mobile.png`) })
    }
  }
  assert((await mobile.locator('.st-continue-btn').count()) === 1, 'mobile quote page missing continue CTA')
  await mobile.locator('.st-continue-btn').click()
  await mobile.locator('.final-page').waitFor()
  await mobile.locator('.final-poster-image').waitFor({ timeout: 20000 })
  await mobile.waitForFunction(() => {
    const image = document.querySelector('.final-poster-image')
    return image && image.complete && image.naturalWidth === 1080 && image.naturalHeight === 1920
  })
  await mobile.waitForTimeout(760)
  await assertFinalLayout(mobile, 'mobile final page')
  assert((await mobile.locator('.final-includes').count()) === 0, 'mobile final page included-blocks tags should be removed')
  assert((await mobile.locator('.final-side').innerText()).includes('保存分享海报'), 'mobile final poster save action missing')
  assert((await mobile.locator('.final-privacy').count()) === 0, 'mobile final privacy block should be removed')
  assert((await mobile.locator('.final-lead').count()) === 0, 'mobile final lead paragraph should be removed')
  assert((await mobile.locator('.final-excl').count()) === 0, 'mobile final exclusion note should be removed')
  assert(!(await mobile.locator('.final-side').innerText()).includes('其余细节'), 'mobile final exclusion copy should be gone')
  assert((await mobile.locator('.final-top .st-year-picker select').count()) === 1, 'mobile final page should keep the year picker')
  assert((await mobile.locator('.final-mute').count()) === 1, 'mobile final page should keep the music toggle')
  assert((await mobile.locator('.final-page').getAttribute('data-music-state')) === 'on', 'mobile music should keep playing on the final page')
  const mobileFinalBili = mobile.locator('.final-bili')
  assert((await mobileFinalBili.count()) === 1, 'mobile final page should include the bilibili entry')
  assert((await mobileFinalBili.innerText()).replace(/\s+/g, ' ').trim() === 'by神码咚吸 · bilibili', 'mobile final bilibili label is wrong')
  assert((await mobileFinalBili.getAttribute('href')) === 'https://b23.tv/dLxarkB', 'mobile final bilibili link is wrong')
  assert((await mobileFinalBili.getAttribute('target')) === '_blank', 'mobile final bilibili link should open in a new tab')
  const mobileFinalBiliBox = await mobileFinalBili.boundingBox()
  assert(
    mobileFinalBiliBox && mobileFinalBiliBox.x >= 0 && mobileFinalBiliBox.x + mobileFinalBiliBox.width <= 390,
    `mobile final bilibili entry is out of view: ${JSON.stringify(mobileFinalBiliBox)}`,
  )
  const mobileFinalSide = await mobile.locator('.final-side').innerText()
  for (const staleTag of ['年度人设', '年度金句', '年度数据', '全年热力图', '网站二维码']) {
    assert(!mobileFinalSide.includes(staleTag), `mobile final page should not list small tag: ${staleTag}`)
  }
  await mobile.screenshot({ path: resolve(previewDir, 'final-page-mobile.png'), fullPage: true })
  const mobileDownloadPromise = mobile.waitForEvent('download', { timeout: 8000 }).catch(() => null)
  await mobile.locator('.final-save').click()
  const mobileDownload = await mobileDownloadPromise
  assert(mobileDownload != null && mobileDownload.suggestedFilename().includes('2026'), 'mobile save did not start download')
  assert(mobileDownload.suggestedFilename().includes('年度分享海报'), 'mobile save filename missing 年度分享海报')
  await mobile.locator('.final-replay').click()
  await mobile.locator('.story-shell').waitFor()
  await waitStoryPage(mobile, 0)
  assert(mobileProblems.length === 0, `mobile console/page problems: ${mobileProblems.join(' | ')}`)
  await mobileContext.close()

  console.log(
    JSON.stringify(
      {
        ok: true,
        poster: { width: poster.width, height: poster.height, bytes: poster.buffer.length },
        poster2025: { width: poster2025.width, height: poster2025.height, bytes: poster2025.buffer.length },
        previewDir,
        checks,
      },
      null,
      2,
    ),
  )
} catch (error) {
  failures.push(error instanceof Error ? error.stack || error.message : String(error))
  console.error('E2E FAILED:', failures.join('\n'))
  process.exitCode = 1
} finally {
  if (browser) await browser.close()
  if (previewProcess) previewProcess.kill()
}
