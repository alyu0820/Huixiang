import {
  memo,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
  type TouchEvent,
} from 'react'
import type { YearReport } from '../types'
import { downloadBlob } from '../lib/browser'
import {
  clamp,
  daysInYear,
  formatCompact,
  formatDateKey,
  formatDateKeyWithYear,
  formatNumber,
  formatPercent,
  pad2,
  weekdayMondayFirst,
} from '../lib/format'
import { renderSharePoster } from '../lib/poster'
import { getPersonaVerse } from '../lib/persona'
import { themeCssVars, themeFromAccent } from '../lib/theme'
import { Brand } from './Brand'
import {
  IconArrowUpRight,
  IconChevronDown,
  IconDownload,
  IconRefresh,
  IconReplay,
  IconShare,
  IconSpark,
  IconVolume,
  IconVolumeOff,
} from './Icons'

const STORY_PAGES = [
  { id: 'opening', label: '开场' },
  { id: 'totals', label: '年度总量' },
  { id: 'dialogue', label: '对话两端' },
  { id: 'questions', label: '你的提问' },
  { id: 'words', label: '写下的字' },
  { id: 'code', label: '代码与用量' },
  { id: 'monthly', label: '十二个月' },
  { id: 'heatmap', label: '全年热力' },
  { id: 'hourly', label: '一天作息' },
  { id: 'weekly', label: '一周节奏' },
  { id: 'keywords', label: '高频词' },
  { id: 'topics', label: '话题' },
  { id: 'longest', label: '最长对话' },
  { id: 'persona', label: '年度人设' },
  { id: 'quote', label: '年度金句' },
] as const

type StoryPageId = (typeof STORY_PAGES)[number]['id']
type StoryStage = 'story' | 'final'

// v0.11.0 · 站方内置配乐：导出文件解析完成、进入《年度回响》时立刻循环播放；
// 顶栏圆形按钮可随时开关，故事与最终页沿用同一首（用户提供并选定：Yuku - Charuzu）。
const BUILTIN_MUSIC_SRC = './music/yuku-charuzu.m4a'
const HAS_BUILTIN_MUSIC = BUILTIN_MUSIC_SRC.length > 0

interface PosterReady {
  blob: Blob
  url: string
}

interface AnnualStoryProps {
  /** 2026 主报告：15 页故事始终围绕它。 */
  report: YearReport
  /** 最终海报页当前选中的年份；仅在最终页切换，不影响故事。 */
  posterReport: YearReport
  nickname: string | null
  years: number[]
  onYearChange: (year: number) => void
  onReset: () => void
  onToast: (message: string) => void
}

function easeOutCubic(value: number): number {
  const t = clamp(value, 0, 1)
  return 1 - Math.pow(1 - t, 3)
}

function stripOuterQuotes(text: string): string {
  return text.trim().replace(/^[“"'「『]+|[”"'」』]+$/gu, '')
}

function CountUp({
  value,
  delay = 0,
  duration = 1100,
  compact = false,
}: {
  value: number
  delay?: number
  duration?: number
  compact?: boolean
}) {
  const [display, setDisplay] = useState(0)

  useEffect(() => {
    let frame = 0
    let startedAt = 0
    const tick = (now: number) => {
      if (!startedAt) startedAt = now
      const progress = easeOutCubic((now - startedAt - delay) / duration)
      setDisplay(Math.round(value * progress))
      if (progress < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [value, delay, duration])

  return <>{compact ? formatCompact(display) : formatNumber(display)}</>
}

/** Small crown pinned to the busiest day cell. */
function CrownIcon() {
  return (
    <svg className="st-heat-crown" viewBox="0 0 24 18" aria-hidden="true">
      <path d="M2.2 14.8 3.5 4.2l5 4.8L12 1.5l3.5 7.5 5-4.8 1.3 10.6z" />
      <rect x="2.4" y="15.8" width="19.2" height="2.1" rx="1.05" />
    </svg>
  )
}

function MoonIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M20 14.4A8.6 8.6 0 0 1 9.6 4 8.6 8.6 0 1 0 20 14.4Z" fill="currentColor" stroke="none" />
    </svg>
  )
}

function SunIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="4" fill="currentColor" stroke="none" />
      <path
        d="M12 2.5v2.4M12 19.1v2.4M2.5 12h2.4M19.1 12h2.4M5.2 5.2l1.7 1.7M17.1 17.1l1.7 1.7M18.8 5.2l-1.7 1.7M6.9 17.1l-1.7 1.7"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
      />
    </svg>
  )
}

/* ------------------------------------------------------------------ */
/* 01 · 开场                                                            */
/* ------------------------------------------------------------------ */

const SceneOpening = memo(function SceneOpening({
  report,
  nickname,
  accent,
}: {
  report: YearReport
  nickname: string | null
  accent: string
}) {
  return (
    <div className="cinema-scene-body scene-opening" style={{ '--accent': accent } as CSSProperties}>
      <div className="co-rings" aria-hidden="true">
        <span className="co-ring co-ring-a" />
        <span className="co-ring co-ring-b" />
        <span className="co-ring co-ring-c" />
        <span className="co-spark" />
        <span className="co-star co-star-a" />
        <span className="co-star co-star-b" />
        <span className="co-star co-star-c" />
        <span className="co-star co-star-d" />
      </div>
      <span className="cinema-scene-kicker co-kicker">DEEPSEEK · YEAR IN DIALOGUE</span>
      {nickname && (
        <span className="co-hi">
          Hi, <b>{nickname}</b>
        </span>
      )}
      <div className="co-year">{report.year}</div>
      <h2 className="co-title">年度回响</h2>
      <p className="co-sub">这一年，你和 AI 聊出了什么？</p>
    </div>
  )
})

/* ------------------------------------------------------------------ */
/* 02 · 年度总量                                                        */
/* ------------------------------------------------------------------ */

function SceneTotals({ report, accent }: { report: YearReport; accent: string }) {
  const { totals } = report
  const perActive = totals.activeDays > 0 ? totals.messages / totals.activeDays : 0
  const perConversation = totals.conversations > 0 ? totals.messages / totals.conversations : 0
  return (
    <div className="cinema-scene-body scene-numbers st-totals" style={{ '--accent': accent } as CSSProperties}>
      <div className="st-totals-halo" aria-hidden="true">
        <span />
        <span />
        <span />
      </div>
      <span className="cinema-scene-kicker">YOUR YEAR IN NUMBERS</span>
      <h2 className="cinema-scene-title">
        这一年，
        <br />
        <em>你问了世界很多次。</em>
      </h2>
      <div className="sn-hero" aria-hidden="true">
        <b>
          <CountUp value={totals.conversations} compact duration={900} />
        </b>
        <span>段对话</span>
      </div>
      <div className="sn-row" aria-hidden="true">
        <div>
          <b>
            <CountUp value={totals.messages} delay={180} compact duration={1000} />
          </b>
          <span>条消息</span>
        </div>
        <div>
          <b>
            <CountUp value={totals.activeDays} delay={320} compact duration={1000} />
          </b>
          <span>个活跃日</span>
        </div>
        <div>
          <b>
            <CountUp value={totals.longestStreak} delay={460} duration={900} />
          </b>
          <span>天最长连续</span>
        </div>
      </div>
      <div className="st-totals-chips">
        <span>
          平均每个活跃日 <b>{perActive.toFixed(1)}</b> 条
        </span>
        <span>
          平均每段对话 <b>{perConversation.toFixed(1)}</b> 条
        </span>
      </div>
      <p className="st-note">{report.notes[0]}</p>
      <span className="cinema-sr-only">
        {report.year} 年共 {totals.conversations} 段对话，{totals.messages} 条消息，
        {totals.activeDays} 个活跃日，最长连续 {totals.longestStreak} 天。
      </span>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* 02b · 对话两端（你发出 / 助手回复）                                   */
/* ------------------------------------------------------------------ */

function SceneDialogue({ report, accent }: { report: YearReport; accent: string }) {
  const { totals } = report
  const roleTotal = Math.max(1, totals.userMessages + totals.assistantMessages)
  const userShare = totals.userMessages / roleTotal
  const userPct = Math.round(userShare * 100)
  const assistantPct = Math.max(0, 100 - userPct)
  return (
    <div className="cinema-scene-body scene-numbers st-dialogue" style={{ '--accent': accent } as CSSProperties}>
      <div className="st-totals-halo" aria-hidden="true">
        <span />
        <span />
        <span />
      </div>
      <span className="cinema-scene-kicker">BOTH SIDES OF THE CHAT</span>
      <h2 className="cinema-scene-title">
        你来我往，
        <br />
        <em>才凑成一整年。</em>
      </h2>
      <div className="st-duo">
        <div className="st-duo-side is-user">
          <span>你发出</span>
          <b>
            <CountUp value={totals.userMessages} compact duration={900} />
          </b>
          <small>条消息 · 占全部 {formatPercent(userShare)}</small>
        </div>
        <i className="st-duo-divider" aria-hidden="true" />
        <div className="st-duo-side is-assistant">
          <span>助手回复</span>
          <b>
            <CountUp value={totals.assistantMessages} delay={160} compact duration={900} />
          </b>
          <small>条回复 · 平均每段 {totals.avgTurns.toFixed(1)} 轮</small>
        </div>
      </div>
      <div className="st-duo-bar" aria-hidden="true">
        <span
          className="is-user"
          style={{ '--w': `${userPct}%`, '--d': '0.55s' } as CSSProperties}
        />
        <span
          className="is-assistant"
          style={{ '--w': `${assistantPct}%`, '--d': '0.65s' } as CSSProperties}
        />
      </div>
      <div className="st-totals-chips">
        <span>
          你占全部消息 <b>{formatPercent(userShare)}</b>
        </span>
        <span>
          平均每段对话 <b>{totals.avgTurns.toFixed(1)}</b> 轮
        </span>
      </div>
      <p className="st-note">
        一来一回，{totals.conversations} 段对话里共有 {formatNumber(totals.messages)} 条消息。
      </p>
      <span className="cinema-sr-only">
        {report.year} 年你发出 {totals.userMessages} 条消息，助手回复 {totals.assistantMessages}{' '}
        条，占全部消息 {formatPercent(userShare)}，平均每段对话 {totals.avgTurns.toFixed(1)} 轮。
      </span>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* 02c · 你的提问                                                       */
/* ------------------------------------------------------------------ */

function SceneQuestions({ report, accent }: { report: YearReport; accent: string }) {
  const { totals, signals } = report
  const heroText = formatCompact(totals.questionMessages)
  return (
    <div className="cinema-scene-body scene-numbers st-questions" style={{ '--accent': accent } as CSSProperties}>
      <div className="st-totals-halo" aria-hidden="true">
        <span />
        <span />
        <span />
      </div>
      <span className="cinema-scene-kicker">HOW YOU ASK</span>
      <h2 className="cinema-scene-title">
        聊着聊着，
        <br />
        <em>就问了这么多。</em>
      </h2>
      <div className={`sn-hero${heroText.length >= 6 ? ' is-long' : ''}`} aria-hidden="true">
        <b>
          <CountUp value={totals.questionMessages} compact duration={900} />
        </b>
        <span>次像在提问</span>
      </div>
      <div className="sn-row" aria-hidden="true">
        <div>
          <b>
            <CountUp value={totals.userMessages} delay={180} compact duration={1000} />
          </b>
          <span>条你发出的消息</span>
        </div>
        <div>
          <b>{formatPercent(signals.questionShare)}</b>
          <span>占你的消息</span>
        </div>
        <div>
          <b>
            <CountUp value={Math.round(totals.avgUserChars)} delay={360} duration={900} />
          </b>
          <span>字 · 平均每条提问</span>
        </div>
      </div>
      <p className="st-note">按问号与疑问句式识别，只统计你发出的消息。</p>
      <span className="cinema-sr-only">
        你发出 {totals.userMessages} 条消息，其中 {totals.questionMessages} 条像在提问，占你的消息{' '}
        {formatPercent(signals.questionShare)}，平均每条提问 {Math.round(totals.avgUserChars)} 字。
      </span>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* 02d · 写下的字                                                       */
/* ------------------------------------------------------------------ */

function SceneWords({ report, accent }: { report: YearReport; accent: string }) {
  const { totals } = report
  const charTotal = Math.max(1, totals.visibleChars)
  const userCharShare = totals.userChars / charTotal
  const avgCharsPerConversation =
    totals.conversations > 0 ? Math.round(totals.visibleChars / totals.conversations) : 0
  const heroText = formatCompact(totals.visibleChars)
  return (
    <div className="cinema-scene-body scene-numbers st-words" style={{ '--accent': accent } as CSSProperties}>
      <div className="st-totals-halo" aria-hidden="true">
        <span />
        <span />
        <span />
      </div>
      <span className="cinema-scene-kicker">THE WORDS YOU LEFT</span>
      <h2 className="cinema-scene-title">
        屏幕这头，
        <br />
        <em>你写下了这么多字。</em>
      </h2>
      <div className={`sn-hero${heroText.length >= 6 ? ' is-long' : ''}`} aria-hidden="true">
        <b>
          <CountUp value={totals.visibleChars} compact duration={1000} />
        </b>
        <span>字正文</span>
      </div>
      <div className="sn-row" aria-hidden="true">
        <div>
          <b>
            <CountUp value={totals.userChars} delay={180} compact duration={1000} />
          </b>
          <span>其中你写下</span>
        </div>
        <div>
          <b>{formatPercent(userCharShare)}</b>
          <span>占正文</span>
        </div>
        <div>
          <b>
            <CountUp value={avgCharsPerConversation} delay={360} compact duration={900} />
          </b>
          <span>字 · 平均每段对话</span>
        </div>
      </div>
      <p className="st-note">正文字数不含空白与换行，只统计本次导出包里的对话内容。</p>
      <span className="cinema-sr-only">
        正文共 {formatNumber(totals.visibleChars)} 字，其中你写下 {formatNumber(totals.userChars)} 字，占正文{' '}
        {formatPercent(userCharShare)}。
      </span>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* 02e · 代码与用量                                                     */
/* ------------------------------------------------------------------ */

function SceneCode({ report, accent }: { report: YearReport; accent: string }) {
  const { totals } = report
  const perCodeConversations =
    totals.codeBlocks > 0 && totals.conversations > 0 ? totals.conversations / totals.codeBlocks : 0
  const perCodeLabel = Number.isInteger(perCodeConversations)
    ? String(perCodeConversations)
    : perCodeConversations.toFixed(1)
  return (
    <div className="cinema-scene-body scene-numbers st-code" style={{ '--accent': accent } as CSSProperties}>
      <div className="st-totals-halo" aria-hidden="true">
        <span />
        <span />
        <span />
      </div>
      <span className="cinema-scene-kicker">CODE &amp; TOKENS</span>
      <h2 className="cinema-scene-title">
        敲下的代码，
        <br />
        <em>也留在了这一年里。</em>
      </h2>
      <div className="st-duo">
        <div className="st-duo-side is-user">
          <span>代码块</span>
          <b>
            <CountUp value={totals.codeBlocks} compact duration={900} />
          </b>
          <small>段 · 对话里出现过的代码</small>
        </div>
        <i className="st-duo-divider" aria-hidden="true" />
        <div className="st-duo-side is-assistant">
          <span>Token 粗估</span>
          <b>
            <CountUp value={totals.estimatedTokens} delay={160} compact duration={1000} />
          </b>
          <small>按字符粗估，非账单</small>
        </div>
      </div>
      <div className="st-totals-chips">
        <span>
          {totals.codeBlocks > 0 && totals.conversations > 0
            ? `平均每 ${perCodeLabel} 段对话出现 1 段代码`
            : '这次导出里没有出现代码块'}
        </span>
      </div>
      <p className="st-note">代码块按 Markdown 代码围栏统计；Token 为按字符粗估的用量，不代表账单。</p>
      <span className="cinema-sr-only">
        对话里出现过 {totals.codeBlocks} 段代码块，按字符粗估约 {formatNumber(totals.estimatedTokens)} Token。
      </span>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* 03 · 十二个月                                                        */
/* ------------------------------------------------------------------ */

const SceneMonthly = memo(function SceneMonthly({
  report,
  accent,
}: {
  report: YearReport
  accent: string
}) {
  const { time, signals, totals } = report
  const max = Math.max(...time.monthlyMessages, 1)
  const peakMonth = signals.peakMonth
  return (
    <div className="cinema-scene-body scene-rhythm st-monthly" style={{ '--accent': accent } as CSSProperties}>
      <span className="cinema-scene-kicker">MONTH BY MONTH</span>
      <h2 className="cinema-scene-title">
        十二个月，
        <br />
        <em>哪个月最热闹？</em>
      </h2>
      <div className="cr-chart" aria-hidden="true">
        {time.monthlyMessages.map((count, index) => {
          const height = count > 0 ? Math.max(10, Math.round((count / max) * 100)) : 2
          return (
            <div
              className={`cr-col ${index + 1 === peakMonth ? 'is-peak' : ''}`}
              key={index}
              title={`${index + 1} 月：${count} 条消息`}
              style={{ '--bar-delay': `${0.25 + index * 0.07}s` } as CSSProperties}
            >
              <span className="cr-bar" style={{ height: `${height}%` }} />
              <small>{index + 1}月</small>
            </div>
          )
        })}
      </div>
      <div className="cr-highlight">
        <div className="cr-hour">
          {peakMonth}
          <small>月</small>
        </div>
        <div className="cr-highlight-copy">
          <b>{peakMonth} 月最热闹</b>
          <div className="cr-counts">
            <span className="cr-count-main">
              当月 <strong>{formatNumber(time.monthlyMessages[peakMonth - 1])}</strong> 条
            </span>
            <span className="cr-count-sub">
              全年共 <strong>{formatNumber(totals.messages)}</strong> 条
            </span>
          </div>
        </div>
        <span className="cr-peak-month">
          {time.firstActiveMonth}–{time.lastActiveMonth} 月
        </span>
      </div>
      <p className="st-note">
        从 {time.firstActiveMonth} 月到 {time.lastActiveMonth} 月，你的问题散落在一年里；柱高代表当月消息总数。
      </p>
    </div>
  )
})

/* ------------------------------------------------------------------ */
/* 04 · 全年热力图                                                      */
/* ------------------------------------------------------------------ */

function longestStreakRange(dailyCounts: Record<string, number>, year: number) {
  const totalDays = daysInYear(year)
  let bestStart = -1
  let bestEnd = -1
  let currentStart = -1
  let bestLength = 0
  for (let dayIndex = 0; dayIndex < totalDays; dayIndex += 1) {
    const date = new Date(year, 0, 1 + dayIndex)
    const key = `${year}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`
    const active = (dailyCounts[key] ?? 0) > 0
    if (active) {
      if (currentStart < 0) currentStart = dayIndex
      const length = dayIndex - currentStart + 1
      if (length > bestLength) {
        bestLength = length
        bestStart = currentStart
        bestEnd = dayIndex
      }
    } else {
      currentStart = -1
    }
  }
  return { start: bestStart, end: bestEnd, length: bestLength }
}

function heatLevel(count: number): number {
  if (count <= 0) return 0
  if (count <= 2) return 1
  if (count <= 5) return 2
  if (count <= 10) return 3
  return 4
}

const SceneHeatmap = memo(function SceneHeatmap({
  report,
  accent,
}: {
  report: YearReport
  accent: string
}) {
  const { time, totals } = report
  const year = report.year
  const firstDay = new Date(year, 0, 1)
  const offset = weekdayMondayFirst(firstDay)
  const totalDays = daysInYear(year)
  const columns = Math.ceil((offset + totalDays) / 7)
  const streakRange = longestStreakRange(time.dailyCounts, year)
  const dateKeyAt = (dayIndex: number) => {
    const date = new Date(year, 0, 1 + dayIndex)
    return `${year}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`
  }
  const streakStartKey = streakRange.start >= 0 ? dateKeyAt(streakRange.start) : null
  const streakEndKey = streakRange.end >= 0 ? dateKeyAt(streakRange.end) : null
  const monthNames = ['1月', '2月', '3月', '4月', '5月', '6月', '7月', '8月', '9月', '10月', '11月', '12月']
  const gridStyle = { gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }
  const cells = Array.from({ length: columns * 7 }, (_, index) => {
    const column = Math.floor(index / 7)
    const row = index % 7
    const dayIndex = column * 7 + row - offset
    if (dayIndex < 0 || dayIndex >= totalDays) return null
    const date = new Date(year, 0, 1 + dayIndex)
    const dateKey = `${year}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`
    const count = time.dailyCounts[dateKey] ?? 0
    return {
      dateKey,
      dayIndex,
      count,
      level: heatLevel(count),
      isBusiest: time.busiestDay?.date === dateKey,
      isStreak: streakRange.start >= 0 && dayIndex >= streakRange.start && dayIndex <= streakRange.end,
      label: `${date.getMonth() + 1} 月 ${date.getDate()} 日`,
    }
  })
  // The longest streak is outlined as ONE dashed contour: nearby streak cells
  // hide the border on their shared side so the dashes wrap the whole run.
  // Cells flow row-major inside the 7-row grid, so visual neighbours live at
  // ±columns (above/below) and ±1 within a row (left/right).
  const streakAt = (gridIndex: number) => cells[gridIndex]?.isStreak === true
  const ringJoinAt = (gridIndex: number) => {
    const column = gridIndex % columns
    const joined: string[] = []
    if (gridIndex - columns >= 0 && streakAt(gridIndex - columns)) joined.push('sk-join-t')
    if (gridIndex + columns < cells.length && streakAt(gridIndex + columns)) joined.push('sk-join-b')
    if (column > 0 && streakAt(gridIndex - 1)) joined.push('sk-join-l')
    if (column < columns - 1 && streakAt(gridIndex + 1)) joined.push('sk-join-r')
    return joined.join(' ')
  }

  return (
    <div className="cinema-scene-body st-heat" style={{ '--accent': accent } as CSSProperties}>
      <span className="cinema-scene-kicker">A YEAR IN DAYS</span>
      <h2 className="cinema-scene-title">
        每一格，
        <br />
        <em>都是一天。</em>
      </h2>
      <div className="st-heat-wrap">
        <div className="st-heat-months" style={gridStyle} aria-hidden="true">
          {monthNames.map((label, month) => {
            const monthStart = new Date(year, month, 1)
            const dayOfYear = Math.round((monthStart.getTime() - firstDay.getTime()) / 86_400_000)
            const column = Math.floor((offset + dayOfYear) / 7) + 1
            return (
              <span key={label} style={{ gridColumn: `${column} / span 4` }}>
                {label}
              </span>
            )
          })}
        </div>
        <div
          className="st-heat-grid"
          style={gridStyle}
          role="img"
          aria-label={`${year} 年每日消息热力图，${totals.activeDays} 天有消息记录，最长连续 ${totals.longestStreak} 天`}
        >
          {cells.map((cell, index) =>
            cell ? (
              <span
                key={cell.dateKey}
                className={[
                  'st-heat-cell',
                  `st-heat-level-${cell.level}`,
                  cell.isBusiest ? 'is-busiest' : '',
                  cell.isStreak ? 'is-streak' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                title={`${cell.label} · ${cell.count} 条消息`}
                style={{ '--d': `${Math.min(1.35, cell.dayIndex * 0.0034)}s` } as CSSProperties}
              >
                {cell.isStreak && (
                  <span className={`st-heat-ring ${ringJoinAt(index)}`} aria-hidden="true" />
                )}
                {cell.isBusiest && <CrownIcon />}
              </span>
            ) : (
              <span key={`blank-${index}`} className="st-heat-cell is-blank" aria-hidden="true" />
            ),
          )}
        </div>
        <div className="st-heat-legend" aria-hidden="true">
          <span>少</span>
          <i className="st-heat-level-0" />
          <i className="st-heat-level-1" />
          <i className="st-heat-level-2" />
          <i className="st-heat-level-3" />
          <i className="st-heat-level-4" />
          <span>多</span>
          <em>皇冠 = 最忙的一天 · 虚线框 = 最长连续</em>
        </div>
      </div>
      <div className="st-heat-stats">
        <div>
          <span>活跃天数</span>
          <b>
            {formatNumber(totals.activeDays)}
            <small> / {totalDays} 天</small>
          </b>
          <em>占全年 {formatPercent(totals.activeDays / totalDays)}</em>
        </div>
        <div className="st-heat-stat st-heat-stat--busiest">
          <span>
            最忙的一天 <CrownIcon />
          </span>
          <b>{time.busiestDay ? formatDateKey(time.busiestDay.date) : '—'}</b>
          <em>{time.busiestDay ? `${formatNumber(time.busiestDay.count)} 条消息` : '暂无记录'}</em>
        </div>
        <div className="st-heat-stat st-heat-stat--streak">
          <span>最长连续</span>
          <b>
            {formatNumber(totals.longestStreak)}
            <small> 天</small>
          </b>
          <em>
            {streakStartKey && streakEndKey
              ? `${formatDateKey(streakStartKey)} – ${formatDateKey(streakEndKey)}`
              : '一天也没有断线'}
          </em>
        </div>
      </div>
    </div>
  )
})

/* ------------------------------------------------------------------ */
/* 05 · 一天的作息                                                      */
/* ------------------------------------------------------------------ */

const SceneHourly = memo(function SceneHourly({
  report,
  accent,
}: {
  report: YearReport
  accent: string
}) {
  const { time, signals, totals } = report
  const data = time.hourlyUser
  const total = data.reduce((sum, value) => sum + value, 0)
  const max = Math.max(...data, 1)
  return (
    <div className="cinema-scene-body st-hourly" style={{ '--accent': accent } as CSSProperties}>
      <span className="cinema-scene-kicker">HOUR BY HOUR</span>
      <h2 className="cinema-scene-title">
        一天里，
        <br />
        <em>你常在哪一刻开口？</em>
      </h2>
      <div className="st-hourchart">
        <div className="st-hour-night" aria-hidden="true" />
        <div className="st-hourbars" role="img" aria-label={`24 小时提问分布，最常在 ${signals.peakHour} 点出现`}>
          {data.map((count, hour) => {
            const height = count > 0 ? Math.max(6, Math.round((count / max) * 100)) : 2
            const isPeak = hour === time.peakHour
            return (
              <div
                className={`st-hourbar ${isPeak ? 'is-peak' : ''} ${hour >= 23 || hour < 5 ? 'is-night' : ''}`}
                key={hour}
                title={`${pad2(hour)}:00 · ${count} 条`}
                style={
                  {
                    '--h': `${height}%`,
                    '--d': `${0.2 + hour * 0.028}s`,
                  } as CSSProperties
                }
              >
                {isPeak && total > 0 && (
                  <b className="st-hour-bubble" aria-hidden="true">
                    {formatPercent(count / total)}
                  </b>
                )}
                <span />
                <i>{hour === 0 || hour === 6 || hour === 12 || hour === 18 ? pad2(hour) : hour === 23 ? '23' : ''}</i>
              </div>
            )
          })}
        </div>
      </div>
      <div className="st-hour-summary">
        <div className="st-hour-peak">
          {pad2(time.peakHour)}
          <small>:00</small>
        </div>
        <div>
          <b>你最常在{signals.peakPeriod}开口</b>
          <span>
            高峰 {pad2(time.peakHour)}:00–{pad2((time.peakHour + 1) % 24)}:00 · 夜间消息占{' '}
            {formatPercent(signals.nightShare)}
          </span>
        </div>
        <span className="st-hour-total">
          这一小时占 {formatPercent(total > 0 ? data[time.peakHour] / total : 0)}
        </span>
      </div>
      {(time.latestUserMoment || time.earliestUserMoment) && (
        <div className="st-extremes" aria-label="最早与最晚的一次提问">
          {time.latestUserMoment && (
            <div className="st-extreme st-extreme--late">
              <span className="st-extreme-tag">
                <i className="st-extreme-icon" aria-hidden="true">
                  <MoonIcon />
                </i>
                最晚的一次
              </span>
              <b className="st-extreme-time">{time.latestUserMoment.time}</b>
              <span className="st-extreme-meta">
                {formatDateKey(time.latestUserMoment.date)}，还在问
              </span>
            </div>
          )}
          {time.earliestUserMoment && (
            <>
              <span className="st-extreme-divider" aria-hidden="true" />
              <div className="st-extreme st-extreme--early">
                <span className="st-extreme-tag">
                  <i className="st-extreme-icon" aria-hidden="true">
                    <SunIcon />
                  </i>
                  最早的一次
                </span>
                <b className="st-extreme-time">{time.earliestUserMoment.time}</b>
                <span className="st-extreme-meta">
                  {formatDateKey(time.earliestUserMoment.date)}，已经开口
                </span>
              </div>
            </>
          )}
        </div>
      )}
      {time.latestUserMoment && time.earliestUserMoment && (
        <span className="cinema-sr-only">
          最晚的一次提问在 {time.latestUserMoment.time}，最早的一次在 {time.earliestUserMoment.time}。
        </span>
      )}
      <p className="st-note">
        按你发出的消息统计（共 {formatNumber(totals.userMessages)} 条）；以凌晨 4:30 为一天的开始——「最晚」只看
        4:30 之前，「最早」只看 4:30 之后。深夜时段指 23 点至次日 4 点。
      </p>
    </div>
  )
})

/* ------------------------------------------------------------------ */
/* 06 · 工作日与周末                                                    */
/* ------------------------------------------------------------------ */

const WEEKDAY_LABELS = ['一', '二', '三', '四', '五', '六', '日']

const SceneWeekly = memo(function SceneWeekly({
  report,
  accent,
}: {
  report: YearReport
  accent: string
}) {
  const { time, signals } = report
  const data = time.weekdayUser
  const max = Math.max(...data, 1)
  return (
    <div className="cinema-scene-body st-week" style={{ '--accent': accent } as CSSProperties}>
      <span className="cinema-scene-kicker">WEEKDAY / WEEKEND</span>
      <h2 className="cinema-scene-title">
        工作日与周末，
        <br />
        <em>节奏不太一样。</em>
      </h2>
      <div
        className="st-week-chart"
        role="img"
        aria-label={`一周消息分布，周末占 ${formatPercent(signals.weekendShare)}`}
      >
        {data.map((count, index) => {
          const isWeekend = index >= 5
          const height = count > 0 ? Math.max(8, Math.round((count / max) * 100)) : 2
          return (
            <div
              className={`st-week-col ${isWeekend ? 'is-weekend' : ''}`}
              key={WEEKDAY_LABELS[index]}
              title={`周${WEEKDAY_LABELS[index]}：${count} 条`}
            >
              <div className="st-week-track">
                <span style={{ '--h': `${height}%`, '--d': `${0.2 + index * 0.08}s` } as CSSProperties} />
              </div>
              <small>{WEEKDAY_LABELS[index]}</small>
            </div>
          )
        })}
      </div>
      <div className="st-week-split" aria-hidden="true">
        <span
          className="is-weekday"
          style={{ '--w': `${Math.max(0, Math.min(100, Math.round((1 - signals.weekendShare) * 100)))}%` } as CSSProperties}
        />
        <span
          className="is-weekend"
          style={{ '--w': `${Math.max(0, Math.min(100, Math.round(signals.weekendShare * 100)))}%` } as CSSProperties}
        />
      </div>
      <div className="st-week-summary">
        <div className="st-week-share">
          <b>{formatPercent(signals.weekendShare)}</b>
          <span>的消息发生在周末</span>
        </div>
        <div className="st-week-counts">
          <div>
            <span>工作日</span>
            <b>{formatNumber(time.weekdayMessages)} 条</b>
          </div>
          <div>
            <span>周末</span>
            <b>{formatNumber(time.weekendMessages)} 条</b>
          </div>
        </div>
      </div>
      <p className="st-note">
        {signals.weekendShare >= 0.32
          ? '周末在对话里占了不小的分量，自由时间也想和 AI 聊两句。'
          : '大多数问题发生在工作日，AI 像是你日常节奏里的一个固定搭档。'}
      </p>
    </div>
  )
})

/* ------------------------------------------------------------------ */
/* 07 · 高频词                                                          */
/* ------------------------------------------------------------------ */

const SceneKeywords = memo(function SceneKeywords({
  report,
  accent,
}: {
  report: YearReport
  accent: string
}) {
  const words = report.content.topKeywords.slice(0, 8).map((keyword) => keyword.word)
  const displayWords = words.length > 0 ? words : ['好奇心', '对话', '探索']
  const catchphrases = report.content.catchphrases
  const maxCatch = Math.max(...catchphrases.map((item) => item.count), 1)
  return (
    <div className="cinema-scene-body scene-words st-keywords" style={{ '--accent': accent } as CSSProperties}>
      <span className="cinema-scene-kicker">WORDS THAT RETURN</span>
      <h2 className="cinema-scene-title">
        有些词，
        <br />
        <em>一直在回来。</em>
      </h2>
      <div className="st-keyword-block">
        <span className="st-sub-label">年度高频词</span>
        <div className="cw-cloud" aria-label="年度高频词">
          {displayWords.map((word, index) => (
            <span
              key={`${word}-${index}`}
              className={`cw-word cw-size-${Math.min(index, 3)} cw-color-${index % 4}`}
              style={{ '--word-delay': `${0.35 + index * 0.16}s` } as CSSProperties}
              aria-hidden="true"
            >
              {word}
            </span>
          ))}
        </div>
        <span className="cinema-sr-only">高频词：{displayWords.join('、')}。</span>
      </div>
      {catchphrases.length > 0 && (
        <div className="st-catch" aria-label="你的口头禅">
          <div className="st-catch-head">
            <span className="st-sub-label">你的口头禅</span>
            <span className="st-catch-kicker">YOUR CATCHPHRASE</span>
          </div>
          <ol className="st-catch-list">
            {catchphrases.map((item, index) => (
              <li
                key={item.phrase}
                className="st-catch-item"
                style={{ '--d': `${0.55 + index * 0.18}s` } as CSSProperties}
              >
                <span className="st-catch-rank">{String(index + 1).padStart(2, '0')}</span>
                <b className="st-catch-phrase">{item.phrase}</b>
                <span className="st-catch-count">
                  × {formatNumber(item.count)}
                  <small>占你发出的 {formatPercent(item.share)}</small>
                </span>
                <span className="st-catch-track" aria-hidden="true">
                  <i
                    style={
                      {
                        '--w': `${Math.max(6, Math.round((item.count / maxCatch) * 100))}%`,
                      } as CSSProperties
                    }
                  />
                </span>
              </li>
            ))}
          </ol>
          <span className="cinema-sr-only">
            口头禅：{catchphrases.map((item) => `${item.phrase} ${item.count} 次`).join('，')}。
          </span>
        </div>
      )}
      <p className="st-note">
        {report.notes[3] ?? '高频词来自对话标题与你的提问节选；标题权重 ×2，代码块、链接等噪声已先去除。'}
        {catchphrases.length > 0 ? ' 口头禅按提问里的高频说法归类，只作趣味参考。' : ''}
      </p>
    </div>
  )
})

/* ------------------------------------------------------------------ */
/* 08 · 话题版图                                                        */
/* ------------------------------------------------------------------ */

const SceneTopics = memo(function SceneTopics({
  report,
  accent,
}: {
  report: YearReport
  accent: string
}) {
  const topics = report.content.topics
  const total = topics.reduce((sum, topic) => sum + topic.count, 0) || 1
  const max = Math.max(...topics.map((topic) => topic.count), 1)
  return (
    <div className="cinema-scene-body st-topics" style={{ '--accent': accent } as CSSProperties}>
      <span className="cinema-scene-kicker">WHAT IT WAS ABOUT</span>
      <h2 className="cinema-scene-title">
        聊得最多的，
        <br />
        <em>是这些话题。</em>
      </h2>
      {topics.length > 0 ? (
        <>
          <div className="st-topic-strip" aria-hidden="true">
            {topics.map((topic, index) => (
              <span
                key={topic.name}
                style={
                  {
                    '--w': `${Math.max(1, (topic.count / total) * 100)}%`,
                    '--i': index,
                    '--o': Math.max(0.36, 1 - index * 0.1),
                    '--d': `${0.25 + index * 0.08}s`,
                  } as CSSProperties
                }
                title={`${topic.name} ${formatPercent(topic.count / total)}`}
              />
            ))}
          </div>
          <div className="st-topic-list">
            {topics.map((topic, index) => (
              <div
                className={`st-topic-row ${index < 3 ? 'is-top' : ''}`}
                key={topic.name}
                style={{ '--d': `${0.2 + index * 0.09}s` } as CSSProperties}
              >
                <div className="st-topic-meta">
                  <span>
                    <i>{String(index + 1).padStart(2, '0')}</i>
                    {topic.name}
                  </span>
                  <b>
                    {formatNumber(topic.count)} 次 · {formatPercent(topic.count / total)}
                  </b>
                </div>
                <div className="st-topic-track">
                  <span
                    style={
                      {
                        '--w': `${Math.max(7, Math.round((topic.count / max) * 100))}%`,
                        '--d': `${0.2 + index * 0.09}s`,
                      } as CSSProperties
                    }
                  />
                </div>
              </div>
            ))}
          </div>
        </>
      ) : (
        <p className="st-empty">话题分布还不够明显，或许这一年你聊得比我们想象的更杂。</p>
      )}
      <p className="st-note">七个粗粒度主题按关键词命中次数排序；一次命中不等于一次对话，只看倾向。</p>
    </div>
  )
})

/* ------------------------------------------------------------------ */
/* 09 · 最长的一次对话                                                  */
/* ------------------------------------------------------------------ */

const SceneLongest = memo(function SceneLongest({
  report,
  accent,
}: {
  report: YearReport
  accent: string
}) {
  const longest = report.content.longestConversation
  const avg = Math.max(1, report.totals.avgMessages)
  const ratio = longest ? longest.messages / avg : 0
  return (
    <div className="cinema-scene-body st-longest" style={{ '--accent': accent } as CSSProperties}>
      <span className="cinema-scene-kicker">THE LONGEST CONVERSATION</span>
      <h2 className="cinema-scene-title">
        有一场对话，
        <br />
        <em>聊得格外久。</em>
      </h2>
      {longest ? (
        <div className="st-longest-card">
          <div className="st-longest-top">
            <span>最长的一次对话</span>
            <span>始于 {formatDateKeyWithYear(longest.date)}</span>
          </div>
          <h3>{longest.title}</h3>
          <div className="st-longest-num">
            <b>
              <CountUp value={longest.messages} duration={1200} />
            </b>
            <span>条消息</span>
          </div>
          <div className="st-longest-bars" aria-hidden="true">
            <div className="st-longest-bar-row is-this">
              <span>这一段</span>
              <div>
                <i style={{ '--w': '100%', '--d': '0.5s' } as CSSProperties} />
              </div>
              <b>{formatNumber(longest.messages)}</b>
            </div>
            <div className="st-longest-bar-row">
              <span>平均每段</span>
              <div>
                <i
                  style={
                    {
                      '--w': `${Math.max(4, Math.round((avg / longest.messages) * 100))}%`,
                      '--d': '0.65s',
                    } as CSSProperties
                  }
                />
              </div>
              <b>{report.totals.avgMessages.toFixed(1)}</b>
            </div>
          </div>
          <div className="st-longest-compare">
            <span>平均每段 {report.totals.avgMessages.toFixed(1)} 条</span>
            <strong>
              {ratio >= 1.05 ? `最长这段是平均的 ${ratio.toFixed(1)} 倍` : '几乎和平均长度持平'}
            </strong>
          </div>
        </div>
      ) : (
        <p className="st-empty">这一年，你还没有留下特别长的对话。</p>
      )}
      <p className="st-note">
        {report.notes[2] ??
          '最长的一次对话按消息条数计算。对话标题只在这一页出现，不会进入年度分享海报。'}
      </p>
    </div>
  )
})

/* ------------------------------------------------------------------ */
/* 10 · 年度人设                                                        */
/* ------------------------------------------------------------------ */

const ScenePersona = memo(function ScenePersona({
  report,
  accent,
}: {
  report: YearReport
  accent: string
}) {
  const { persona, signals } = report
  const primary = persona.primary
  return (
    <div className="cinema-scene-body scene-persona st-persona" style={{ '--accent': accent } as CSSProperties}>
      <span className="cinema-scene-kicker">YOUR PERSONA</span>
      <div className="cp-orbit" aria-hidden="true">
        <span className="cp-ring cp-ring-one" />
        <span className="cp-ring cp-ring-two" />
        <span className="cp-ring cp-ring-three" />
        <span className="cp-spark cp-spark-a" />
        <span className="cp-spark cp-spark-b" />
        <span className="cp-glyph">{primary.glyph}</span>
      </div>
      <span className="cp-persona-kicker">{primary.kicker}</span>
      <h2 className="cp-title">{primary.title}</h2>
      <p className="cp-tagline">{primary.tagline}</p>
      <p className="st-persona-desc">{primary.description}</p>
      {persona.secondary.length > 0 && (
        <div className="cp-secondary">
          {persona.secondary.map((secondary) => (
            <span key={secondary.id}>
              <i>{secondary.glyph}</i>
              {secondary.title}
            </span>
          ))}
        </div>
      )}
      <div className="st-persona-shares">
        <div>
          <b>{formatPercent(signals.nightShare)}</b>
          <span>消息在深夜</span>
        </div>
        <div>
          <b>{formatPercent(signals.weekendShare)}</b>
          <span>消息在周末</span>
        </div>
        <div>
          <b>{formatPercent(signals.questionShare)}</b>
          <span>像在提问</span>
        </div>
      </div>
    </div>
  )
})

/* ------------------------------------------------------------------ */
/* 11 · 年度金句                                                        */
/* ------------------------------------------------------------------ */

const SceneQuote = memo(function SceneQuote({
  report,
  onContinue,
}: {
  report: YearReport
  onContinue: () => void
}) {
  const quote = stripOuterQuotes(report.defaultEvaluation)
  const isLong = quote.length > 76
  const persona = report.persona.primary
  const verse = getPersonaVerse(persona.id)
  return (
    <div className="cinema-scene-body scene-quote st-quote">
      <span className="cinema-scene-kicker">ONE LINE FOR YOU</span>
      <div className="cq-layout">
        <div className="cq-main">
          <span className="cq-mark" aria-hidden="true">
            “
          </span>
          <blockquote className={isLong ? 'is-long' : ''}>{quote}</blockquote>
          <div className="cq-rule" aria-hidden="true" />
          <p className="cq-from">回响写给这一年的一句话 · {report.year}</p>
          <button className="st-continue-btn" type="button" onClick={onContinue}>
            查看最终总结图 <IconChevronDown size={15} />
          </button>
        </div>
        <aside className="cq-verse" aria-label={`写给${persona.title}的小诗`}>
          <span className="cq-verse-kicker">A VERSE FOR YOU</span>
          <p className="cq-verse-lines">
            {verse.lines.map((line, index) => (
              <span key={index} style={{ '--i': index } as CSSProperties}>
                {line}
              </span>
            ))}
          </p>
          <span className="cq-verse-sign">
            <i aria-hidden="true">{persona.glyph}</i>
            {persona.title} · {persona.kicker}
          </span>
        </aside>
      </div>
    </div>
  )
})

/* ------------------------------------------------------------------ */
/* 独立的最终总结图页                                                    */
/* ------------------------------------------------------------------ */

function FinalSummaryPage({
  report,
  nickname,
  accent,
  years,
  onYearChange,
  onReset,
  poster,
  posterError,
  canShare,
  onRetryPoster,
  onDownload,
  onShare,
  onRestart,
  onBack,
  hasMusic,
  musicActive,
  onToggleMusic,
}: {
  report: YearReport
  nickname: string | null
  accent: string
  years: number[]
  onYearChange: (year: number) => void
  onReset: () => void
  poster: PosterReady | null
  posterError: string | null
  canShare: boolean
  onRetryPoster: () => void
  onDownload: () => void
  onShare: () => void
  onRestart: () => void
  onBack: () => void
  hasMusic: boolean
  musicActive: boolean
  onToggleMusic: () => void
}) {
  // The final page follows the persona of the poster currently on screen.
  const themeStyle = themeCssVars(themeFromAccent(accent)) as CSSProperties
  return (
    <div
      className="final-page"
      style={themeStyle}
      data-final-page="true"
      data-final-year={report.year}
      data-music-state={musicActive ? 'on' : 'off'}
    >
      <header className="final-top">
        <Brand compact light />
        <div className="final-top-actions">
          {hasMusic && (
            <button
              className={`cinema-round-btn final-mute ${musicActive ? 'is-on' : 'is-off'}`}
              type="button"
              onClick={onToggleMusic}
              data-music-toggle="true"
              aria-pressed={musicActive}
              aria-label={musicActive ? '关闭配乐' : '开启配乐'}
              title={musicActive ? '关闭配乐' : '开启配乐'}
            >
              {musicActive ? <IconVolume size={18} /> : <IconVolumeOff size={18} />}
            </button>
          )}
          {years.length > 1 && (
            <label className="st-year-picker">
              <span className="cinema-sr-only">切换年份</span>
              <select value={report.year} onChange={(event) => onYearChange(Number(event.target.value))}>
                {years.map((year) => (
                  <option value={year} key={year}>
                    {year} 年
                  </option>
                ))}
              </select>
            </label>
          )}
          <button className="story-skip-btn" type="button" onClick={onReset}>
            <IconRefresh size={14} /> 换一份数据
          </button>
        </div>
      </header>

      <main className="final-main">
        <section className="final-poster-col">
          <div className="final-poster-frame">
            {poster ? (
              <img className="final-poster-image" src={poster.url} alt={`${report.year} 年度分享海报`} />
            ) : posterError ? (
              <div className="cinema-final-placeholder is-error">
                <span>!</span>
                <p>{posterError}</p>
                <button type="button" className="btn btn-dark-outline" onClick={onRetryPoster}>
                  再试一次
                </button>
              </div>
            ) : (
              <div className="cinema-final-placeholder" role="status">
                <IconSpark size={26} />
                <p>正在把这一年收进海报…</p>
              </div>
            )}
          </div>
        </section>

        <aside className="final-side">
          <div className="final-copy">
            <span className="cinema-scene-kicker">YOUR YEAR IN ONE IMAGE</span>
            <h1 className="final-title">
              这一年的回响，
              <br />
              <em>都在这一张图里。</em>
            </h1>
          </div>
          <div className="final-panel">
            <div className="final-actions">
              <button className="btn btn-lime btn-large final-save" type="button" onClick={onDownload} disabled={!poster}>
                <IconDownload size={21} /> 保存分享海报
              </button>
              {canShare && (
                <button className="btn btn-dark-outline final-share" type="button" onClick={onShare}>
                  <IconShare size={19} /> 系统分享
                </button>
              )}
              <div className="final-secondary">
                <button className="cinema-text-btn" type="button" onClick={onBack}>
                  回到金句页
                </button>
                <button className="cinema-text-btn final-replay" type="button" onClick={onRestart}>
                  <IconReplay size={17} /> 再看一遍
                </button>
              </div>
            </div>
          </div>
          <a
            className="final-bili"
            href="https://b23.tv/dLxarkB"
            target="_blank"
            rel="noopener noreferrer"
            data-final-bili="true"
          >
            <span className="final-bili-dot" aria-hidden="true" />
            by神码咚吸 · bilibili
            <IconArrowUpRight size={12} />
          </a>
        </aside>
      </main>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* 滚动故事容器                                                         */
/* ------------------------------------------------------------------ */

/**
 * v0.8.0 · Shrink-to-fit stage. Browser chrome leaves a smaller viewport than
 * the screen; each scene is measured in its natural size and uniformly scaled
 * (never up) so the whole page — from the kicker down to the footnote — stays
 * between the header and the progress bar on desktop and mobile.
 *
 * v0.8.0 修订 · Measure layout boxes (`offsetHeight` / `scrollWidth`) instead of the
 * transformed overflow of the wrapper, and apply the scale in a layout effect
 * straight to the DOM node. Entrance animations translate descendants down and
 * used to inflate `scrollHeight`, so the scale crept up after every page turn
 * (the "zoom in a little" jolt); layout metrics ignore transforms and stay put.
 */
function FitScene({ children }: { children: ReactNode }) {
  const outerRef = useRef<HTMLDivElement>(null)
  const innerRef = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const outer = outerRef.current
    const inner = innerRef.current
    if (!outer || !inner) return
    const scene = inner.firstElementChild instanceof HTMLElement ? inner.firstElementChild : null
    let applied = 0
    let timer = 0

    const measure = () => {
      const availH = outer.clientHeight
      const availW = outer.clientWidth
      const target = scene ?? inner
      if (availH <= 0 || availW <= 0) return
      const naturalH = Math.max(target.offsetHeight, 1)
      const naturalW = Math.max(target.scrollWidth, target.offsetWidth, 1)
      const raw = Math.min(1, availH / naturalH, availW / naturalW)
      const next = raw > 0.999 ? 1 : Number(raw.toFixed(4))
      if (applied !== 0 && Math.abs(applied - next) < 0.002) return
      applied = next
      inner.style.setProperty('--fit-scale', String(next))
    }

    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(outer)
    if (scene) observer.observe(scene)
    window.addEventListener('resize', measure)
    if (document.fonts?.ready) void document.fonts.ready.then(measure)
    timer = window.setTimeout(measure, 360)
    return () => {
      window.clearTimeout(timer)
      observer.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [])

  return (
    <div className="story-fit" ref={outerRef}>
      <div className="story-fit-inner" ref={innerRef} style={{ '--fit-scale': 1 } as CSSProperties}>
        {children}
      </div>
    </div>
  )
}

export function AnnualStory({
  report,
  posterReport,
  nickname,
  years,
  onYearChange,
  onReset,
  onToast,
}: AnnualStoryProps) {
  const [stage, setStage] = useState<StoryStage>('story')
  const [activeIndex, setActiveIndex] = useState(0)
  const [poster, setPoster] = useState<PosterReady | null>(null)
  const [posterError, setPosterError] = useState<string | null>(null)
  const [posterAttempt, setPosterAttempt] = useState(0)
  const [musicOn, setMusicOn] = useState(HAS_BUILTIN_MUSIC)
  const [musicBlocked, setMusicBlocked] = useState(false)
  const pagesRef = useRef<HTMLDivElement>(null)
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const musicOnRef = useRef(HAS_BUILTIN_MUSIC)
  const musicBlockedRef = useRef(false)
  const musicResumeCleanupRef = useRef<(() => void) | null>(null)
  const touchStartRef = useRef<{ y: number; index: number } | null>(null)
  const accent = report.persona.primary.accent
  const posterAccent = posterReport.persona.primary.accent
  // The story is always themed by the 2026 primary persona; the final page
  // follows whichever year's poster is currently displayed.
  const storyTheme = themeCssVars(themeFromAccent(accent)) as CSSProperties
  const isLastPage = activeIndex === STORY_PAGES.length - 1

  const filename = `回响-${posterReport.year}-年度分享海报.png`
  const canShare =
    poster != null &&
    typeof navigator !== 'undefined' &&
    typeof navigator.canShare === 'function' &&
    typeof File !== 'undefined' &&
    navigator.canShare({ files: [new File([poster.blob], filename, { type: 'image/png' })] })

  // Keep the final poster ready while the story is being read.
  useEffect(() => {
    let cancelled = false
    let createdUrl: string | null = null
    setPoster(null)
    setPosterError(null)
    renderSharePoster(posterReport, nickname)
      .then((result) => {
        if (cancelled) return
        createdUrl = URL.createObjectURL(result.blob)
        setPoster({ blob: result.blob, url: createdUrl })
      })
      .catch((reason: unknown) => {
        if (cancelled) return
        setPosterError(
          reason instanceof Error && /[\u4e00-\u9fff]/.test(reason.message)
            ? reason.message
            : '海报没有生成成功，可以重试。',
        )
      })
    return () => {
      cancelled = true
      if (createdUrl) URL.revokeObjectURL(createdUrl)
    }
  }, [posterReport, nickname, posterAttempt])

  useEffect(() => {
    return () => {
      musicResumeCleanupRef.current?.()
      musicResumeCleanupRef.current = null
      if (audioRef.current) {
        audioRef.current.pause()
        audioRef.current.src = ''
        audioRef.current = null
      }
    }
  }, [])

  // v0.11.0 · The built-in track starts the moment the story mounts (right after
  // the export finishes parsing). If the browser blocks autoplay, the first
  // pointer/key/wheel/touch gesture — or the music toggle — starts it instead.
  useEffect(() => {
    if (!HAS_BUILTIN_MUSIC) return
    requestMusicPlay()
    return () => detachMusicResume()
  }, [])

  const musicActive = HAS_BUILTIN_MUSIC && musicOn && !musicBlocked

  function ensureAudio(): HTMLAudioElement | null {
    if (!HAS_BUILTIN_MUSIC) return null
    if (!audioRef.current) {
      const audio = new Audio(BUILTIN_MUSIC_SRC)
      audio.preload = 'auto'
      audio.loop = true
      audio.volume = 1
      audioRef.current = audio
    }
    return audioRef.current
  }

  function markMusicBlocked(next: boolean) {
    musicBlockedRef.current = next
    setMusicBlocked(next)
  }

  function detachMusicResume() {
    musicResumeCleanupRef.current?.()
    musicResumeCleanupRef.current = null
  }

  function attachMusicResume() {
    if (musicResumeCleanupRef.current) return
    const resume = (event: Event) => {
      const target = event.target as Element | null
      if (target?.closest?.('[data-music-toggle]')) return
      if (!musicOnRef.current) return
      detachMusicResume()
      const audio = ensureAudio()
      if (!audio) return
      audio.play().then(
        () => markMusicBlocked(false),
        () => markMusicBlocked(true),
      )
    }
    window.addEventListener('pointerdown', resume, true)
    window.addEventListener('keydown', resume, true)
    window.addEventListener('wheel', resume, true)
    window.addEventListener('touchstart', resume, true)
    musicResumeCleanupRef.current = () => {
      window.removeEventListener('pointerdown', resume, true)
      window.removeEventListener('keydown', resume, true)
      window.removeEventListener('wheel', resume, true)
      window.removeEventListener('touchstart', resume, true)
    }
  }

  function requestMusicPlay(notify = false) {
    if (!HAS_BUILTIN_MUSIC || !musicOnRef.current) return
    const audio = ensureAudio()
    if (!audio) return
    audio.play().then(
      () => markMusicBlocked(false),
      (reason: unknown) => {
        if (reason instanceof DOMException && reason.name === 'AbortError') return
        if (reason instanceof DOMException && reason.name === 'NotAllowedError') {
          markMusicBlocked(true)
          attachMusicResume()
          return
        }
        markMusicBlocked(true)
        if (notify) onToast('配乐没有开始播放，可以继续浏览')
      },
    )
  }

  function toggleMusic() {
    if (!HAS_BUILTIN_MUSIC) return
    if (musicOnRef.current && !musicBlockedRef.current) {
      musicOnRef.current = false
      setMusicOn(false)
      detachMusicResume()
      audioRef.current?.pause()
      return
    }
    musicOnRef.current = true
    setMusicOn(true)
    detachMusicResume()
    requestMusicPlay(true)
  }

  function enterFinal() {
    setStage('final')
    window.scrollTo({ top: 0, behavior: 'auto' })
  }

  function backToStory() {
    const lastIndex = STORY_PAGES.length - 1
    setStage('story')
    setActiveIndex(lastIndex)
    requestAnimationFrame(() => {
      const target = pagesRef.current
      if (target) target.scrollTo({ top: (target.clientHeight || 1) * lastIndex, behavior: 'auto' })
    })
  }

  function restartStory() {
    setStage('story')
    setActiveIndex(0)
    window.scrollTo({ top: 0, behavior: 'auto' })
    if (HAS_BUILTIN_MUSIC && audioRef.current && musicOnRef.current) {
      audioRef.current.currentTime = 0
      audioRef.current.play().then(
        () => markMusicBlocked(false),
        () => undefined,
      )
    }
  }

  function handleScroll() {
    const el = pagesRef.current
    if (!el) return
    const height = el.clientHeight || 1
    const next = clamp(Math.round(el.scrollTop / height), 0, STORY_PAGES.length - 1)
    setActiveIndex((current) => (current === next ? current : next))
  }

  // One gesture = one page. A trackpad swipe keeps emitting wheel events (inertia)
  // for up to a couple of seconds; everything until the stream goes idle stays in
  // the same gesture and cannot flip a second page.
  useEffect(() => {
    if (stage !== 'story') return
    const el = pagesRef.current
    if (!el) return
    const IDLE_GAP = 180
    const LOCK_MS = 620
    const STEP_THRESHOLD = 24
    let lockUntil = 0
    let accumulated = 0
    let lastEventAt = 0
    let gestureUsed = false
    let baseIndex = 0

    const handleWheel = (event: WheelEvent) => {
      if (event.ctrlKey) return
      if (Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return
      const height = el.clientHeight || 1
      const delta =
        event.deltaMode === 1
          ? event.deltaY * 16
          : event.deltaMode === 2
            ? event.deltaY * height
            : event.deltaY
      if (delta === 0) return

      // The story owns scrolling: never let a native scroll + snap race our paging.
      event.preventDefault()

      const now = performance.now()
      const gap = now - lastEventAt
      lastEventAt = now

      if (gap > IDLE_GAP) accumulated = 0
      if (now < lockUntil) return
      if (gap > IDLE_GAP) {
        // A fresh gesture begins only once the previous one has fully settled.
        gestureUsed = false
        baseIndex = clamp(Math.round(el.scrollTop / height), 0, STORY_PAGES.length - 1)
      }
      // Inertia tail of the gesture that already flipped a page: swallow it.
      if (gestureUsed) return

      accumulated += delta
      if (Math.abs(accumulated) < STEP_THRESHOLD) return
      const direction = accumulated > 0 ? 1 : -1
      accumulated = 0
      gestureUsed = true

      if (baseIndex === STORY_PAGES.length - 1 && direction > 0) {
        lockUntil = now + LOCK_MS
        enterFinal()
        return
      }
      const target = clamp(baseIndex + direction, 0, STORY_PAGES.length - 1)
      if (target === baseIndex) return
      baseIndex = target
      lockUntil = now + LOCK_MS
      el.scrollTo({ top: target * height, behavior: 'smooth' })
    }

    el.addEventListener('wheel', handleWheel, { passive: false })
    return () => el.removeEventListener('wheel', handleWheel)
  }, [stage])

  function handleTouchStart(event: TouchEvent<HTMLDivElement>) {
    const el = pagesRef.current
    const height = el?.clientHeight || 1
    touchStartRef.current = {
      y: event.touches[0]?.clientY ?? 0,
      index: el ? clamp(Math.round(el.scrollTop / height), 0, STORY_PAGES.length - 1) : 0,
    }
  }

  function handleTouchEnd(event: TouchEvent<HTMLDivElement>) {
    const start = touchStartRef.current
    touchStartRef.current = null
    if (!start) return
    const el = pagesRef.current
    if (!el) return
    const endY = event.changedTouches[0]?.clientY ?? start.y
    const delta = start.y - endY
    if (Math.abs(delta) < 48) return
    const height = el.clientHeight || 1
    // Pin a swipe to exactly one neighbouring page, even when a fast fling would
    // otherwise carry through a second snap on browsers that ignore snap-stop.
    if (delta > 0) {
      if (start.index === STORY_PAGES.length - 1) {
        enterFinal()
        return
      }
      el.scrollTo({ top: Math.min(start.index + 1, STORY_PAGES.length - 1) * height, behavior: 'smooth' })
    } else if (start.index > 0) {
      el.scrollTo({ top: (start.index - 1) * height, behavior: 'smooth' })
    }
  }

  function handleDownload() {
    if (!poster) return
    downloadBlob(poster.blob, filename)
    onToast('海报已开始保存为 PNG')
  }

  async function handleShare() {
    if (!poster || !canShare) return
    try {
      await navigator.share({
        files: [new File([poster.blob], filename, { type: 'image/png' })],
        title: `回响 · ${posterReport.year} 年度对话报告`,
        text: '这是我的 DeepSeek 年度对话报告。',
      })
    } catch (reason) {
      if (reason instanceof DOMException && reason.name === 'AbortError') return
      onToast('系统分享没有完成，可以直接保存 PNG 后再分享')
    }
  }

  function renderScene(id: StoryPageId) {
    switch (id) {
      case 'opening':
        return <SceneOpening report={report} nickname={nickname} accent={accent} />
      case 'totals':
        return <SceneTotals report={report} accent={accent} />
      case 'dialogue':
        return <SceneDialogue report={report} accent={accent} />
      case 'questions':
        return <SceneQuestions report={report} accent={accent} />
      case 'words':
        return <SceneWords report={report} accent={accent} />
      case 'code':
        return <SceneCode report={report} accent={accent} />
      case 'monthly':
        return <SceneMonthly report={report} accent={accent} />
      case 'heatmap':
        return <SceneHeatmap report={report} accent={accent} />
      case 'hourly':
        return <SceneHourly report={report} accent={accent} />
      case 'weekly':
        return <SceneWeekly report={report} accent={accent} />
      case 'keywords':
        return <SceneKeywords report={report} accent={accent} />
      case 'topics':
        return <SceneTopics report={report} accent={accent} />
      case 'longest':
        return <SceneLongest report={report} accent={accent} />
      case 'persona':
        return <ScenePersona report={report} accent={accent} />
      case 'quote':
        return <SceneQuote report={report} onContinue={enterFinal} />
    }
  }

  if (stage === 'final') {
    return (
      <FinalSummaryPage
        report={posterReport}
        nickname={nickname}
        accent={posterAccent}
        years={years}
        onYearChange={onYearChange}
        onReset={onReset}
        poster={poster}
        posterError={posterError}
        canShare={canShare}
        onRetryPoster={() => setPosterAttempt((n) => n + 1)}
        onDownload={handleDownload}
        onShare={() => void handleShare()}
        onRestart={restartStory}
        onBack={backToStory}
        hasMusic={HAS_BUILTIN_MUSIC}
        musicActive={musicActive}
        onToggleMusic={toggleMusic}
      />
    )
  }

  const activeScene = STORY_PAGES[activeIndex] ?? STORY_PAGES[0]
  const hint = isLastPage
    ? '查看最终总结图'
    : activeIndex === 0
      ? '慢慢看 · 节奏由你定'
      : '继续看'

  return (
    <div
      className="story-shell"
      style={storyTheme}
      data-active-page={activeScene.id}
      data-active-index={activeIndex}
      data-story-stage={stage}
      data-theme={themeFromAccent(accent).id}
      data-music-state={musicActive ? 'on' : 'off'}
      data-music-blocked={musicBlocked ? 'true' : 'false'}
    >
      <div className="cinema-stage-bg" aria-hidden="true">
        <span className="cinema-stage-orb cinema-stage-orb-a" />
        <span className="cinema-stage-orb cinema-stage-orb-b" />
        <span className="cinema-stage-glow" />
        <span className="cinema-stage-grid" />
      </div>

      <header className="story-top">
        <Brand compact light />
        <div className="story-top-actions">
          {HAS_BUILTIN_MUSIC && (
            <button
              className={`cinema-round-btn story-mute ${musicActive ? 'is-on' : 'is-off'}`}
              type="button"
              onClick={toggleMusic}
              data-music-toggle="true"
              aria-pressed={musicActive}
              aria-label={musicActive ? '关闭配乐' : '开启配乐'}
              title={musicActive ? '关闭配乐' : '开启配乐'}
            >
              {musicActive ? <IconVolume size={18} /> : <IconVolumeOff size={18} />}
            </button>
          )}
          <button className="story-skip-btn story-reset-btn" type="button" onClick={onReset}>
            <IconRefresh size={14} /> 换一份数据
          </button>
        </div>
      </header>

      <div
        className="story-pages"
        ref={pagesRef}
        onScroll={handleScroll}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        tabIndex={-1}
        role="region"
        aria-label={`${report.year} 年度回响，共 ${STORY_PAGES.length} 页`}
      >
        {STORY_PAGES.map((page, index) => {
          const isActive = index === activeIndex
          return (
            <section
              key={page.id}
              className={`story-page story-page--${page.id} ${isActive ? 'is-active' : ''}`}
              data-page={page.id}
              aria-label={`${index + 1} / ${STORY_PAGES.length} ${page.label}`}
              aria-hidden={!isActive}
            >
              {isActive && (
                <div className="story-stage">
                  <FitScene>{renderScene(page.id)}</FitScene>
                </div>
              )}
            </section>
          )
        })}
      </div>

      <footer className="story-progress">
        <span className="cinema-scene-count">
          {String(activeIndex + 1).padStart(2, '0')} / {String(STORY_PAGES.length).padStart(2, '0')}
          <i>{activeScene.label}</i>
        </span>
        <div className="cinema-progress-bars story-progress-bars" aria-hidden="true">
          {STORY_PAGES.map((page, index) => (
            <span
              key={page.id}
              className={index === activeIndex ? 'is-current' : index < activeIndex ? 'is-past' : ''}
            >
              <i />
            </span>
          ))}
        </div>
        <span className="story-hint">
          {hint}
          <IconChevronDown size={14} />
        </span>
      </footer>
    </div>
  )
}
