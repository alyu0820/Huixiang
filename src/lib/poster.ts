import type { YearReport } from '../types'
import {
  daysInYear,
  formatCompact,
  pad2,
  weekdayMondayFirst,
} from './format'
import { buildQrMatrix } from './qr'
import { SITE_URL } from './site'
import { themeFromAccent, type ThemePalette } from './theme'

/**
 * 1080 × 1920 (9:16) portrait annual share poster, v0.9.0.
 *
 * Layout: themed deep-ink canvas with soft glow pools and a large concentric
 * "echo" motif radiating from behind the persona seal on the upper right
 * (rings + dashed orbit + subtle ticks, low alpha so text stays crisp).
 * Foreground: DeepSeek echo mark header; top-left year + nickname; top-right
 * persona seal & title; a restrained annual line on the left; a data card with
 * the big conversation total and six supporting numbers; the full-year
 * heatmap; footer with the site QR slot. Everything is coloured by the
 * persona's own theme (base, glow, accent, heatmap ramp). Keywords, topics,
 * monthly bars, hour/week rhythm, catchphrases and the longest conversation
 * title stay in the story only. While SITE_URL is empty the QR slot shows a
 * "make after deploy" placeholder.
 */
const WIDTH = 1080
const HEIGHT = 1920
const PAD = 76
const RIGHT = WIDTH - PAD // 1004
const RW = RIGHT - PAD // 928
const FOOTER_RULE_Y = 1616

const MANROPE = '"Manrope Variable", "Microsoft YaHei", "PingFang SC", sans-serif'
const SERIF = '"Noto Serif SC Variable", "Songti SC", STSong, serif'
const INK = '#f6f1e5'
const PAPER = '#f4f0e6'

function rgba(hex: string, alpha: number): string {
  const value = hex.replace('#', '')
  const normalized = value.length === 3 ? value.split('').map((char) => char + char).join('') : value
  const parsed = Number.parseInt(normalized, 16)
  const red = (parsed >> 16) & 255
  const green = (parsed >> 8) & 255
  const blue = parsed & 255
  return `rgba(${red}, ${green}, ${blue}, ${alpha})`
}

function roundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void {
  const r = Math.min(radius, width / 2, height / 2)
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + width, y, x + width, y + height, r)
  ctx.arcTo(x + width, y + height, x, y + height, r)
  ctx.arcTo(x, y + height, x, y, r)
  ctx.arcTo(x, y, x + width, y, r)
  ctx.closePath()
}

function drawText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  options: {
    weight?: number | string
    size: number
    family?: 'serif' | 'sans'
    color?: string
    align?: CanvasTextAlign
    tracking?: number
  },
): void {
  ctx.save()
  ctx.font = `${options.weight ?? 500} ${options.size}px ${options.family === 'serif' ? SERIF : MANROPE}`
  ctx.fillStyle = options.color ?? PAPER
  ctx.textAlign = options.align ?? 'left'
  ctx.textBaseline = 'alphabetic'
  if (options.tracking) ctx.letterSpacing = `${options.tracking}px`
  ctx.fillText(text, x, y)
  ctx.restore()
}

function drawHairline(ctx: CanvasRenderingContext2D, x: number, y: number, width: number, alpha = 0.14): void {
  ctx.fillStyle = `rgba(255, 255, 255, ${alpha})`
  ctx.fillRect(x, y, width, 1)
}

/** Echo mark pulled from the site logo, tinted with the persona accent. */
function drawEchoMark(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  palette: ThemePalette,
): void {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(scale, scale)
  ctx.lineCap = 'round'
  ctx.lineWidth = 3.4
  ctx.strokeStyle = PAPER
  ctx.beginPath()
  ctx.arc(0, 0, 16, Math.PI, Math.PI * 2)
  ctx.stroke()
  ctx.strokeStyle = palette.accent
  ctx.beginPath()
  ctx.arc(0, 0, 28, Math.PI, Math.PI * 2)
  ctx.stroke()
  ctx.fillStyle = palette.accent
  ctx.beginPath()
  ctx.arc(0, 0, 5.4, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

/* ------------------------------------------------------------------ */
/* Ambient backdrop                                                    */
/* ------------------------------------------------------------------ */

function background(ctx: CanvasRenderingContext2D, palette: ThemePalette): void {
  ctx.fillStyle = palette.ink
  ctx.fillRect(0, 0, WIDTH, HEIGHT)

  const glow = ctx.createRadialGradient(930, 30, 0, 930, 30, 880)
  glow.addColorStop(0, `rgba(${palette.glowRgb}, 0.5)`)
  glow.addColorStop(0.42, `rgba(${palette.glowRgb}, 0.2)`)
  glow.addColorStop(1, `rgba(${palette.inkRgb}, 0)`)
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, WIDTH, 980)

  const lowerGlow = ctx.createRadialGradient(40, 1860, 0, 40, 1860, 760)
  lowerGlow.addColorStop(0, `rgba(${palette.accentRgb}, 0.11)`)
  lowerGlow.addColorStop(1, `rgba(${palette.inkRgb}, 0)`)
  ctx.fillStyle = lowerGlow
  ctx.fillRect(0, 1180, 900, 740)

  // Faint editorial grid, visible only in the upper-right atmosphere.
  ctx.save()
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.035)'
  ctx.lineWidth = 1
  for (let x = 640; x < WIDTH; x += 64) {
    ctx.beginPath()
    ctx.moveTo(x, 0)
    ctx.lineTo(x, 540)
    ctx.stroke()
  }
  for (let y = 44; y < 540; y += 64) {
    ctx.beginPath()
    ctx.moveTo(560, y)
    ctx.lineTo(WIDTH, y)
    ctx.stroke()
  }
  ctx.restore()

  // Echo motif: concentric rings + dashed orbit + radial ticks centred behind
  // the persona seal (upper right). Same idea as the cover page on the site.
  const echoX = RIGHT - 58
  const echoY = 330
  const bloom = ctx.createRadialGradient(echoX, echoY, 0, echoX, echoY, 430)
  bloom.addColorStop(0, `rgba(${palette.glowRgb}, 0.34)`)
  bloom.addColorStop(0.38, `rgba(${palette.glowRgb}, 0.12)`)
  bloom.addColorStop(1, `rgba(${palette.glowRgb}, 0)`)
  ctx.fillStyle = bloom
  ctx.beginPath()
  ctx.arc(echoX, echoY, 430, 0, Math.PI * 2)
  ctx.fill()

  ctx.save()
  ctx.lineWidth = 1.6
  for (let ring = 0; ring < 6; ring += 1) {
    const radius = 118 + ring * 92
    ctx.beginPath()
    ctx.strokeStyle = `rgba(${palette.accentRgb}, ${Math.max(0.03, 0.2 - ring * 0.03)})`
    if (ring === 2) {
      ctx.setLineDash([4, 12])
    } else if (ring === 4) {
      ctx.setLineDash([2, 9])
    } else {
      ctx.setLineDash([])
    }
    ctx.arc(echoX, echoY, radius, 0, Math.PI * 2)
    ctx.stroke()
  }
  ctx.setLineDash([])

  // Short radial ticks on the outer orbit — a quiet pulse around the seal.
  ctx.lineCap = 'round'
  for (let tick = 0; tick < 48; tick += 1) {
    const angle = (Math.PI * 2 * tick) / 48
    const inner = 668 + (tick % 4 === 0 ? 0 : 6)
    const outer = inner + (tick % 4 === 0 ? 18 : tick % 2 === 0 ? 10 : 6)
    ctx.beginPath()
    ctx.lineWidth = tick % 4 === 0 ? 2.4 : 1.4
    ctx.strokeStyle = `rgba(${palette.accentRgb}, ${tick % 4 === 0 ? 0.24 : 0.1})`
    ctx.moveTo(echoX + Math.cos(angle) * inner, echoY + Math.sin(angle) * inner)
    ctx.lineTo(echoX + Math.cos(angle) * outer, echoY + Math.sin(angle) * outer)
    ctx.stroke()
  }
  ctx.restore()

  // Soft vertical fade so the lower heatmap/footer area settles into ink.
  const lowerFade = ctx.createLinearGradient(0, 1040, 0, 1620)
  lowerFade.addColorStop(0, `rgba(${palette.inkRgb}, 0)`)
  lowerFade.addColorStop(1, `rgba(${palette.inkRgb}, 0.5)`)
  ctx.fillStyle = lowerFade
  ctx.fillRect(0, 1040, WIDTH, 580)
}

/* ------------------------------------------------------------------ */
/* Foreground blocks                                                   */
/* ------------------------------------------------------------------ */

function drawHeader(ctx: CanvasRenderingContext2D, palette: ThemePalette): void {
  drawEchoMark(ctx, PAD + 18, 86, 0.6, palette)
  drawText(ctx, 'DeepSeek', PAD + 48, 100, { weight: 800, size: 50, color: '#ffffff' })
  ctx.save()
  ctx.font = `800 50px ${MANROPE}`
  const brandW = ctx.measureText('DeepSeek').width
  ctx.restore()
  drawText(ctx, '年度对话报告', PAD + 48 + brandW + 16, 97, {
    weight: 600,
    size: 29,
    color: 'rgba(244,240,230,0.78)',
  })
  drawText(ctx, '回响 HUIXIANG', RIGHT, 96, {
    weight: 700,
    size: 22,
    color: 'rgba(244,240,230,0.5)',
    align: 'right',
  })
  drawHairline(ctx, PAD, 124, RW, 0.16)
}

function drawNickname(
  ctx: CanvasRenderingContext2D,
  nickname: string | null,
  x: number,
  baseline: number,
  size: number,
  color: string,
  maxWidth = RW - 10,
): void {
  const baseLabel = ' 的年度回响'
  let displayName = nickname?.trim() ?? ''
  const labelFor = (value: string) => (value ? `${value}${baseLabel}` : '你的年度回响')
  let label = labelFor(displayName)
  let current = size
  ctx.save()
  ctx.font = `600 ${current}px ${MANROPE}`
  while (current > 22 && ctx.measureText(label).width > maxWidth) {
    current -= 1
    ctx.font = `600 ${current}px ${MANROPE}`
  }
  while (displayName && ctx.measureText(label).width > maxWidth) {
    const chars = Array.from(displayName)
    chars.pop()
    displayName = chars.join('')
    label = labelFor(displayName ? `${displayName}…` : '')
  }
  ctx.restore()
  drawText(ctx, label, x, baseline, { weight: 600, size: current, color })
}

function drawYear(ctx: CanvasRenderingContext2D, report: YearReport, nickname: string | null): void {
  drawText(ctx, String(report.year), 46, 356, { weight: 800, size: 182, color: '#f9f5ec' })
  drawNickname(ctx, nickname, PAD + 2, 416, 38, 'rgba(244,240,230,0.68)', 560)
  drawText(ctx, `DEEPSEEK · YEAR IN DIALOGUE · ${report.year}`, PAD + 4, 458, {
    weight: 700,
    size: 18,
    color: 'rgba(244,240,230,0.42)',
    tracking: 2.4,
  })
}

/**
 * Persona seal anchored to the top-right and enlarged (r=56, ring r=70);
 * title and kicker sit right-aligned to its left.
 */
function drawPersona(ctx: CanvasRenderingContext2D, report: YearReport): void {
  const persona = report.persona.primary
  const accent = persona.accent
  const sealX = RIGHT - 58
  const sealY = 330
  ctx.save()
  ctx.fillStyle = rgba(accent, 0.16)
  ctx.strokeStyle = accent
  ctx.lineWidth = 2.6
  ctx.beginPath()
  ctx.arc(sealX, sealY, 56, 0, Math.PI * 2)
  ctx.fill()
  ctx.stroke()
  ctx.setLineDash([3, 10])
  ctx.strokeStyle = rgba(accent, 0.42)
  ctx.beginPath()
  ctx.arc(sealX, sealY, 70, 0, Math.PI * 2)
  ctx.stroke()
  ctx.setLineDash([])
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = accent
  ctx.font = `900 72px ${SERIF}`
  ctx.fillText(persona.glyph, sealX, sealY + 4)
  ctx.restore()

  const pRight = sealX - 92
  const pMax = 470
  let titleSize = 54
  ctx.font = `700 ${titleSize}px ${SERIF}`
  while (titleSize > 36 && ctx.measureText(persona.title).width > pMax) {
    titleSize -= 2
    ctx.font = `700 ${titleSize}px ${SERIF}`
  }
  drawText(ctx, '年度人设 · PERSONA', pRight, sealY - 56, {
    weight: 700,
    size: 18,
    color: 'rgba(244,240,230,0.42)',
    align: 'right',
    tracking: 1,
  })
  drawText(ctx, persona.title, pRight, sealY + 2, {
    weight: 700,
    size: titleSize,
    family: 'serif',
    align: 'right',
  })
  let kickerSize = 24
  ctx.font = `700 ${kickerSize}px ${MANROPE}`
  while (kickerSize > 16 && ctx.measureText(persona.kicker).width > pMax) {
    kickerSize -= 1
    ctx.font = `700 ${kickerSize}px ${MANROPE}`
  }
  drawText(ctx, persona.kicker, pRight, sealY + 40, {
    weight: 700,
    size: kickerSize,
    color: accent,
    align: 'right',
  })
}

function stripOuterQuotes(text: string): string {
  return text
    .trim()
    .replace(/^[“"'「『]+/u, '')
    .replace(/[”"'」』]+$/u, '')
}

function splitQuote(text: string): string[] {
  const clean = stripOuterQuotes(text).replace(/\s+/g, ' ').trim()
  if (!clean) return ['这一年，值得一个回声。']
  if ([...clean].length <= 12) return [clean]
  const comma = clean.lastIndexOf('，')
  if (comma > 0 && comma < clean.length - 1) {
    return [clean.slice(0, comma + 1), clean.slice(comma + 1)]
  }
  const chars = [...clean]
  const mid = Math.ceil(chars.length / 2)
  return [chars.slice(0, mid).join(''), chars.slice(mid).join('')]
}

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const clean = text.replace(/\s+/g, ' ').trim()
  if (!clean) return ['']
  const lines: string[] = []
  let line = ''
  const closingPunctuation = '，。！？；：、”’）》】…'
  for (const char of clean) {
    const candidate = line + char
    if (line && ctx.measureText(candidate).width > maxWidth) {
      if (closingPunctuation.includes(char)) {
        line = candidate
        continue
      }
      lines.push(line.trimEnd())
      line = char.trimStart()
      if (lines.length === maxLines) break
    } else {
      line = candidate
    }
  }
  if (lines.length < maxLines && line) lines.push(line.trimEnd())
  if (lines.length > maxLines) lines.length = maxLines
  return lines
}

function layoutQuote(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxSize: number,
  minSize: number,
): { lines: string[]; size: number } {
  let lines = splitQuote(text)
  let size = maxSize
  ctx.save()
  ctx.font = `700 ${size}px ${SERIF}`
  const widest = () => Math.max(...lines.map((line) => ctx.measureText(line).width))
  while (size > minSize && widest() > maxWidth) {
    size -= 2
    ctx.font = `700 ${size}px ${SERIF}`
  }
  if (widest() > maxWidth) lines = wrapLines(ctx, lines.join(''), maxWidth, 2)
  ctx.restore()
  return { lines, size }
}

/** Restrained annual line on the left, with a slim accent bar (no quote mark). */
function drawQuote(ctx: CanvasRenderingContext2D, report: YearReport): void {
  const accent = report.persona.primary.accent
  const textX = PAD + 30
  const maxWidth = 640
  const { lines, size } = layoutQuote(ctx, report.defaultEvaluation, maxWidth, 50, 38)
  const lineHeight = Math.round(size * 1.32)
  const blockHeight = (lines.length - 1) * lineHeight + size
  const centerY = 560
  const firstBaseline = Math.round(centerY - blockHeight / 2 + size * 0.82)

  roundedRect(ctx, PAD, firstBaseline - size - 4, 5, size + 4, 2.5)
  ctx.fillStyle = accent
  ctx.fill()
  ctx.save()
  ctx.font = `700 ${size}px ${SERIF}`
  ctx.fillStyle = '#f8f3e8'
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
  lines.forEach((line, index) => ctx.fillText(line, textX, firstBaseline + index * lineHeight))
  ctx.restore()
}

function formatAverage(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return '0'
  if (value >= 100) return formatCompact(Math.round(value))
  return Number.isInteger(value) ? String(value) : value.toFixed(1)
}

function statItems(report: YearReport): Array<{ label: string; value: string; unit: string }> {
  const { totals } = report
  return [
    { label: '消息', value: formatCompact(totals.messages), unit: '条' },
    { label: '活跃', value: formatCompact(totals.activeDays), unit: '天' },
    { label: '你写下', value: formatCompact(totals.userChars), unit: '字' },
    { label: '平均每次', value: formatAverage(totals.avgTurns), unit: '轮' },
    { label: '最长连续', value: formatCompact(totals.longestStreak), unit: '天' },
    { label: '提问', value: formatCompact(totals.questionMessages), unit: '条' },
  ]
}

/**
 * Data card: big conversation total in the persona accent plus six supporting
 * numbers in a 3 × 2 grid. Deep ink fill keeps it calm over the backdrop.
 */
function drawStatBand(ctx: CanvasRenderingContext2D, report: YearReport, top: number, palette: ThemePalette): void {
  const height = 416
  const innerX = PAD + 44
  const innerW = RW - 88
  roundedRect(ctx, PAD, top, RW, height, 32)
  ctx.fillStyle = `rgba(${palette.inkRgb}, 0.84)`
  ctx.fill()
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.11)'
  ctx.lineWidth = 1.5
  ctx.stroke()

  const mainValue = formatCompact(report.totals.conversations)
  const mainUnit = '次对话'
  let mainSize = 138
  ctx.font = `800 ${mainSize}px ${MANROPE}`
  while (mainSize > 88) {
    const w = ctx.measureText(mainValue).width
    ctx.font = `650 42px ${MANROPE}`
    const unitW = ctx.measureText(mainUnit).width
    ctx.font = `800 ${mainSize}px ${MANROPE}`
    if (w + 18 + unitW <= innerW) break
    mainSize -= 4
    ctx.font = `800 ${mainSize}px ${MANROPE}`
  }
  ctx.font = `800 ${mainSize}px ${MANROPE}`
  ctx.fillStyle = palette.accent
  ctx.textBaseline = 'alphabetic'
  ctx.textAlign = 'left'
  ctx.fillText(mainValue, innerX, top + 120)
  const mainWidth = ctx.measureText(mainValue).width
  drawText(ctx, mainUnit, innerX + mainWidth + 18, top + 114, {
    weight: 650,
    size: 42,
    color: 'rgba(244,240,230,0.68)',
  })
  drawHairline(ctx, innerX, top + 148, innerW, 0.14)

  const items = statItems(report)
  const colGap = 18
  const colWidth = (innerW - colGap * 2) / 3
  const labelSize = 24
  const unitSize = 28
  const rowLabels = [196, 318]
  const rowValues = [268, 390]
  items.forEach((item, index) => {
    const col = index % 3
    const row = Math.floor(index / 3)
    const x = innerX + col * (colWidth + colGap)
    const labelBaseline = top + rowLabels[row]
    const valueBaseline = top + rowValues[row]
    drawText(ctx, item.label, x, labelBaseline, {
      weight: 600,
      size: labelSize,
      color: 'rgba(244,240,230,0.52)',
    })
    let valueSize = 68
    ctx.font = `800 ${valueSize}px ${MANROPE}`
    while (valueSize > 42) {
      ctx.font = `600 ${unitSize}px ${MANROPE}`
      const unitW = ctx.measureText(item.unit).width
      ctx.font = `800 ${valueSize}px ${MANROPE}`
      if (ctx.measureText(item.value).width + 8 + unitW <= colWidth - 4) break
      valueSize -= 2
    }
    ctx.font = `800 ${valueSize}px ${MANROPE}`
    ctx.fillStyle = INK
    ctx.textBaseline = 'alphabetic'
    ctx.fillText(item.value, x, valueBaseline)
    const valueWidth = ctx.measureText(item.value).width
    drawText(ctx, item.unit, x + valueWidth + 8, valueBaseline - 4, {
      weight: 600,
      size: unitSize,
      color: 'rgba(244,240,230,0.55)',
    })
  })
}

function heatColor(count: number, palette: ThemePalette): string {
  if (count <= 0) return palette.heat[0]
  if (count <= 2) return palette.heat[1]
  if (count <= 5) return palette.heat[2]
  if (count <= 10) return palette.heat[3]
  return palette.heat[4]
}

function monthDayLabel(dateKey: string): string {
  const parts = dateKey.split('-').map(Number)
  if (parts.length !== 3 || parts.some((part) => !Number.isFinite(part))) return dateKey
  return `${parts[1]} 月 ${parts[2]} 日`
}

function drawHeatmap(ctx: CanvasRenderingContext2D, report: YearReport, top: number, palette: ThemePalette): void {
  const accent = palette.accent
  const year = report.year
  drawText(ctx, `${year} 全年热力`, PAD, top + 32, { weight: 700, size: 32, family: 'serif' })

  // Legend, right aligned on the heading row.
  const legendX = RIGHT - 186
  drawText(ctx, '少', legendX, top + 30, {
    weight: 600,
    size: 20,
    color: 'rgba(244,240,230,0.45)',
    align: 'right',
  })
  for (let i = 0; i < palette.heat.length; i += 1) {
    roundedRect(ctx, legendX + 30 + i * 20, top + 14, 15, 15, 4)
    ctx.fillStyle = palette.heat[i]
    ctx.fill()
  }
  drawText(ctx, '多', RIGHT, top + 30, {
    weight: 600,
    size: 20,
    color: 'rgba(244,240,230,0.45)',
    align: 'right',
  })

  const firstDay = new Date(year, 0, 1)
  const offset = weekdayMondayFirst(firstDay)
  const totalDays = daysInYear(year)
  const columns = Math.ceil((offset + totalDays) / 7)
  const cell = 15
  const cellGap = 2
  const gridWidth = columns * cell + (columns - 1) * cellGap
  const gridX = PAD + Math.floor((RW - gridWidth) / 2)
  const monthBaseline = top + 76
  const gridY = top + 92

  const monthNames = ['1月', '2月', '3月', '4月', '5月', '6月', '7月', '8月', '9月', '10月', '11月', '12月']
  for (let month = 0; month < 12; month += 1) {
    const monthStart = new Date(year, month, 1)
    const dayOfYear = Math.round((monthStart.getTime() - firstDay.getTime()) / 86_400_000)
    const column = Math.floor((offset + dayOfYear) / 7)
    const x = gridX + column * (cell + cellGap)
    drawText(ctx, monthNames[month], Math.min(x, RIGHT - 40), monthBaseline, {
      weight: 600,
      size: 17,
      color: 'rgba(244,240,230,0.46)',
    })
  }

  for (let column = 0; column < columns; column += 1) {
    for (let row = 0; row < 7; row += 1) {
      const dayIndex = column * 7 + row - offset
      if (dayIndex < 0 || dayIndex >= totalDays) continue
      const date = new Date(year, 0, 1 + dayIndex)
      const dateKey = `${year}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`
      const count = report.time.dailyCounts[dateKey] ?? 0
      roundedRect(ctx, gridX + column * (cell + cellGap), gridY + row * (cell + cellGap), cell, cell, 3)
      ctx.fillStyle = heatColor(count, palette)
      ctx.fill()
    }
  }

  const gridBottom = gridY + 7 * cell + 6 * cellGap
  const captionBaseline = gridBottom + 44
  const parts = [`最长连续 ${report.totals.longestStreak} 天`]
  if (report.time.busiestDay) {
    parts.push(`最忙的一天 ${monthDayLabel(report.time.busiestDay.date)}`)
  }
  drawText(ctx, parts.join('  ·  '), PAD, captionBaseline, {
    weight: 650,
    size: 28,
    color: 'rgba(244,240,230,0.74)',
  })
  drawText(ctx, `活跃 ${report.totals.activeDays} / ${totalDays} 天`, RIGHT, captionBaseline, {
    weight: 600,
    size: 26,
    color: 'rgba(244,240,230,0.52)',
    align: 'right',
  })
  // Accent underline sits between the heading and the month labels.
  roundedRect(ctx, PAD, top + 46, 46, 4, 2)
  ctx.fillStyle = accent
  ctx.fill()
}

function drawQrBlock(
  ctx: CanvasRenderingContext2D,
  siteUrl: string,
  palette: ThemePalette,
  ruleY: number,
): void {
  const qrSize = 180
  const qrX = RIGHT - qrSize
  const qrY = ruleY + 12
  const url = siteUrl.trim()
  if (!url) {
    roundedRect(ctx, qrX, qrY, qrSize, qrSize, 22)
    ctx.fillStyle = 'rgba(255, 255, 255, 0.045)'
    ctx.fill()
    ctx.save()
    ctx.setLineDash([7, 7])
    ctx.lineWidth = 2
    ctx.strokeStyle = 'rgba(244, 240, 230, 0.3)'
    ctx.stroke()
    ctx.restore()
    drawText(ctx, '二维码', qrX + qrSize / 2, qrY + qrSize / 2 - 2, {
      weight: 650,
      size: 26,
      color: 'rgba(244,240,230,0.5)',
      align: 'center',
    })
    drawText(ctx, '部署后生成', qrX + qrSize / 2, qrY + qrSize / 2 + 30, {
      weight: 600,
      size: 18,
      color: 'rgba(244,240,230,0.36)',
      align: 'center',
    })
    drawText(ctx, '网站二维码 · 部署后生成', RIGHT, ruleY + 238, {
      weight: 600,
      size: 20,
      color: 'rgba(244,240,230,0.5)',
      align: 'right',
    })
    return
  }

  // Real QR: no card or border — the modules sit straight on the dark footer
  // background in a quiet accent tint, blended into the canvas instead of
  // reading as a bright white sticker. The surrounding ink still provides the
  // quiet zone; module squares stay crisp so the code remains scannable.
  const matrix = buildQrMatrix(url)
  const count = matrix.length
  const moduleSize = Math.max(1, Math.floor(qrSize / (count + 8)))
  const drawn = moduleSize * count
  // Align the code to the right margin like every other right-aligned block.
  const originX = RIGHT - drawn
  const originY = qrY + Math.round((qrSize - drawn) / 2)
  ctx.save()
  ctx.globalAlpha = 0.48
  ctx.fillStyle = palette.accent
  for (let row = 0; row < count; row += 1) {
    for (let column = 0; column < count; column += 1) {
      if (matrix[row][column]) {
        ctx.fillRect(originX + column * moduleSize, originY + row * moduleSize, moduleSize, moduleSize)
      }
    }
  }
  ctx.restore()
  drawText(ctx, '扫码做你的年度回响', RIGHT, ruleY + 222, {
    weight: 600,
    size: 18,
    color: 'rgba(244,240,230,0.42)',
    align: 'right',
  })
}

function drawFooter(
  ctx: CanvasRenderingContext2D,
  report: YearReport,
  siteUrl: string,
  palette: ThemePalette,
): void {
  drawHairline(ctx, PAD, FOOTER_RULE_Y, RW, 0.14)
  drawEchoMark(ctx, PAD + 18, FOOTER_RULE_Y + 64, 0.68, palette)
  drawText(ctx, '回响', PAD + 50, FOOTER_RULE_Y + 74, { weight: 700, size: 34, family: 'serif' })
  drawText(ctx, '把这一年，留成回声。', PAD + 136, FOOTER_RULE_Y + 72, {
    weight: 500,
    size: 24,
    color: 'rgba(244,240,230,0.5)',
  })
  drawText(ctx, '数据只在本机解析 · 非 DeepSeek 官方产品', PAD + 50, FOOTER_RULE_Y + 136, {
    weight: 500,
    size: 21,
    color: 'rgba(244,240,230,0.42)',
  })
  drawText(ctx, `${report.year} · YEAR IN DIALOGUE`, PAD + 50, FOOTER_RULE_Y + 184, {
    weight: 650,
    size: 20,
    color: 'rgba(244,240,230,0.5)',
  })
  drawQrBlock(ctx, siteUrl, palette, FOOTER_RULE_Y)
}

async function ensurePosterFonts(report: YearReport, nickname: string | null): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts) return
  const sample = `${nickname ?? ''}${report.persona.primary.title}${report.defaultEvaluation}最长连续最忙的一天次对话消息活跃你写下平均每次提问`
  const accentText = report.persona.primary.kicker
  try {
    await Promise.all([
      document.fonts.load(`700 50px ${SERIF}`, sample),
      document.fonts.load(`700 54px ${SERIF}`, report.persona.primary.title),
      document.fonts.load(`900 72px ${SERIF}`, report.persona.primary.glyph),
      document.fonts.load(`800 182px ${MANROPE}`, String(report.year)),
      document.fonts.load(`800 138px ${MANROPE}`, '0123456789'),
      document.fonts.load(`800 68px ${MANROPE}`, '0123456789'),
      document.fonts.load(`650 42px ${MANROPE}`, '次对话 条 天 字 轮 12345'),
      document.fonts.load(`700 32px ${SERIF}`, '全年热力 2026 年'),
      document.fonts.load(`600 38px ${MANROPE}`, '的年度回响 你的年度回响'),
      document.fonts.load(`700 ${accentText.length > 8 ? 20 : 24}px ${MANROPE}`, accentText),
      document.fonts.load(`600 18px ${MANROPE}`, '扫码做你的年度回响 网站二维码 部署后生成'),
      document.fonts.ready,
    ])
  } catch {
    // System fallbacks still produce a valid poster if a variable font fails.
  }
}

export interface PosterResult {
  blob: Blob
  width: number
  height: number
}

/**
 * Draws the 9:16 share poster in the persona's theme. `siteUrl` defaults to
 * the deploy constant; pass a value explicitly only for previews/tests
 * (empty string = QR placeholder).
 */
export async function renderSharePoster(
  report: YearReport,
  nickname: string | null = null,
  siteUrl: string = SITE_URL,
): Promise<PosterResult> {
  const palette = themeFromAccent(report.persona.primary.accent)
  await ensurePosterFonts(report, nickname)
  const canvas = document.createElement('canvas')
  canvas.width = WIDTH
  canvas.height = HEIGHT
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('浏览器无法创建画布，请换一个较新的浏览器再试。')

  background(ctx, palette)
  drawHeader(ctx, palette)
  drawYear(ctx, report, nickname)
  drawPersona(ctx, report)
  drawQuote(ctx, report)
  drawStatBand(ctx, report, 632, palette)
  drawHeatmap(ctx, report, 1082, palette)
  drawFooter(ctx, report, siteUrl, palette)

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (result) => (result ? resolve(result) : reject(new Error('海报生成失败，请稍后再试。'))),
      'image/png',
    )
  })
  return { blob, width: WIDTH, height: HEIGHT }
}
