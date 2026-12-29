import type {
  AnnualDataset,
  ClockMoment,
  KeywordCount,
  MessageRole,
  NormalizedExport,
  NormalizedMessage,
  ReportSignals,
  ReportTotals,
  StreakInfo,
  TopicCount,
  YearReport,
} from '../types'
import { daysInYear, dayNumberFromKey, pad2, toLocalDateKey } from './format'
import { pickPersonas } from './persona'
import { countCatchphrases, detectTopics, extractKeywords } from './textAnalysis'

const QUESTION_PATTERN =
  /[?？]|(?:吗|呢)[。.!！\s]*$|^(为什么|怎么|如何|什么|是否|能否|可以|有没有|哪|谁|何时|多少|讲讲|解释|介绍)/

/**
 * A "day" for the earliest / latest moment starts at 04:30 local time.
 * Messages between 00:00 and 04:29 still belong to the previous night, so the
 * latest moment is taken from that window (it can sit after midnight), and the
 * earliest moment is the first message at or after 04:30.
 */
export const DAY_START_MINUTES = 4 * 60 + 30

export function periodForHour(hour: number): string {
  if (hour >= 23 || hour < 5) return '深夜'
  if (hour < 9) return '清晨'
  if (hour < 12) return '上午'
  if (hour < 14) return '午间'
  if (hour < 18) return '下午'
  if (hour < 20) return '傍晚'
  return '夜晚'
}

export function visibleCharCount(text: string): number {
  const compact = text.replace(/\s+/g, '')
  const surrogatePairs = compact.match(/[\uD800-\uDBFF][\uDC00-\uDFFF]/g)?.length ?? 0
  return compact.length - surrogatePairs
}

/** A deliberately labeled estimate, not a tokenizer and not billing data. */
export function estimateTokens(text: string): number {
  const compact = text.replace(/\s+/g, '')
  const han = compact.match(/\p{Script=Han}/gu)?.length ?? 0
  const codePoints = compact.length - (compact.match(/[\uD800-\uDBFF][\uDC00-\uDFFF]/g)?.length ?? 0)
  return han * 0.6 + Math.max(0, codePoints - han) * 0.3
}

export function countCodeBlocks(text: string): number {
  return text.match(/```[\s\S]*?```/g)?.length ?? 0
}

export function computeStreak(dateKeys: string[]): StreakInfo {
  if (dateKeys.length === 0) return { days: 0, start: null, end: null }
  const ordered = [...dateKeys].sort()
  let best = 1
  let bestStart = ordered[0]
  let bestEnd = ordered[0]
  let current = 1
  let currentStart = ordered[0]
  let previousDay = dayNumberFromKey(ordered[0])
  for (let index = 1; index < ordered.length; index += 1) {
    const currentDay = dayNumberFromKey(ordered[index])
    if (previousDay != null && currentDay != null && currentDay - previousDay === 1) {
      current += 1
    } else {
      current = 1
      currentStart = ordered[index]
    }
    if (current > best) {
      best = current
      bestStart = currentStart
      bestEnd = ordered[index]
    }
    previousDay = currentDay
  }
  return { days: best, start: bestStart, end: bestEnd }
}

function increment(map: Map<string, number>, key: string, amount = 1): void {
  map.set(key, (map.get(key) ?? 0) + amount)
}

function emptyWeekday(): number[] {
  return [0, 0, 0, 0, 0, 0, 0]
}

function peakIndex(values: number[]): number {
  let best = 0
  for (let index = 1; index < values.length; index += 1) {
    if (values[index] > values[best]) best = index
  }
  return best
}

interface YearConversation {
  id: string
  title: string
  messages: Array<{ role: MessageRole; timestamp: number; text: string }>
}

function buildYearReport(year: number, conversations: YearConversation[]): YearReport {
  const monthlyMessages = new Array<number>(12).fill(0)
  const hourlyUser = new Array<number>(24).fill(0)
  const hourlyAll = new Array<number>(24).fill(0)
  const weekdayUser = emptyWeekday()
  const weekdayAll = emptyWeekday()
  const dailyMap = new Map<string, number>()
  const titles: string[] = []
  const promptSamples: string[] = []

  let messages = 0
  let userMessages = 0
  let assistantMessages = 0
  let visibleChars = 0
  let userChars = 0
  let assistantChars = 0
  let estimatedTokens = 0
  let codeBlocks = 0
  let questionMessages = 0
  let promptBudget = 320_000
  let longestConversation: YearReport['content']['longestConversation'] = null
  let earliestUserMoment: ClockMoment | null = null
  let latestUserMoment: ClockMoment | null = null
  let earliestUserStamp = Number.POSITIVE_INFINITY
  let latestUserStamp = Number.NEGATIVE_INFINITY

  for (const conversation of conversations) {
    titles.push(conversation.title)
    if (
      conversation.messages.length > 0 &&
      (longestConversation == null || conversation.messages.length > longestConversation.messages)
    ) {
      longestConversation = {
        title: conversation.title,
        messages: conversation.messages.length,
        date: toLocalDateKey(conversation.messages[0].timestamp),
      }
    }
    for (const message of conversation.messages) {
      const date = new Date(message.timestamp)
      const dateKey = toLocalDateKey(message.timestamp)
      const monthIndex = date.getMonth()
      const hour = date.getHours()
      const weekday = (date.getDay() + 6) % 7
      const chars = visibleCharCount(message.text)
      const tokens = estimateTokens(message.text)
      messages += 1
      visibleChars += chars
      estimatedTokens += tokens
      monthlyMessages[monthIndex] += 1
      hourlyAll[hour] += 1
      weekdayAll[weekday] += 1
      increment(dailyMap, dateKey)
      codeBlocks += countCodeBlocks(message.text)

      if (message.role === 'user') {
        userMessages += 1
        userChars += chars
        hourlyUser[hour] += 1
        weekdayUser[weekday] += 1
        const minutes = hour * 60 + date.getMinutes()
        const moment: ClockMoment = {
          time: `${pad2(hour)}:${pad2(date.getMinutes())}`,
          minutes,
          date: dateKey,
        }
        if (minutes >= DAY_START_MINUTES) {
          // 04:30 之后（含 04:30）算新的一天：只在这里取“最早的一次”。
          if (
            earliestUserMoment == null ||
            minutes < earliestUserMoment.minutes ||
            (minutes === earliestUserMoment.minutes && message.timestamp < earliestUserStamp)
          ) {
            earliestUserMoment = moment
            earliestUserStamp = message.timestamp
          }
        } else {
          // 00:00–04:29 仍是前一天的深夜：只在这里取“最晚的一次”。
          if (
            latestUserMoment == null ||
            minutes > latestUserMoment.minutes ||
            (minutes === latestUserMoment.minutes && message.timestamp > latestUserStamp)
          ) {
            latestUserMoment = moment
            latestUserStamp = message.timestamp
          }
        }
        if (QUESTION_PATTERN.test(message.text.trim())) questionMessages += 1
        if (promptBudget > 0) {
          const sample = message.text.slice(0, Math.min(1400, promptBudget))
          if (sample.trim()) promptSamples.push(sample)
          promptBudget -= sample.length
        }
      } else {
        assistantMessages += 1
        assistantChars += chars
      }
    }
  }

  const conversationCount = conversations.length
  const dateKeys = [...dailyMap.keys()].sort()
  const activeDays = dateKeys.length
  const streak = computeStreak(dateKeys)
  const useUserHabits = userMessages > 0
  const hourlyHabit = useUserHabits ? hourlyUser : hourlyAll
  const weekdayHabit = useUserHabits ? weekdayUser : weekdayAll
  const habitTotal = useUserHabits ? userMessages : messages
  const nightHabitCount = hourlyHabit[23] + hourlyHabit[0] + hourlyHabit[1] + hourlyHabit[2] + hourlyHabit[3] + hourlyHabit[4]
  const weekendMessages = weekdayHabit[5] + weekdayHabit[6]
  const weekdayMessages = habitTotal - weekendMessages
  const peakHour = peakIndex(hourlyHabit)
  const peakPeriod = periodForHour(peakHour)
  const peakMonth = peakIndex(monthlyMessages) + 1
  const nightShare = habitTotal > 0 ? nightHabitCount / habitTotal : 0
  const weekendShare = habitTotal > 0 ? weekendMessages / habitTotal : 0
  const avgTurns = conversationCount > 0 ? assistantMessages / conversationCount : 0
  const avgMessages = conversationCount > 0 ? messages / conversationCount : 0
  const avgUserChars = userMessages > 0 ? userChars / userMessages : 0
  const questionShare = userMessages > 0 ? questionMessages / userMessages : 0

  let busiestDay: YearReport['time']['busiestDay'] = null
  for (const [dateKey, count] of dailyMap) {
    if (
      busiestDay == null ||
      count > busiestDay.count ||
      (count === busiestDay.count && dateKey < busiestDay.date)
    ) {
      busiestDay = { date: dateKey, count }
    }
  }

  const firstActiveMonth = monthlyMessages.findIndex((value) => value > 0) + 1
  const lastActiveMonth = monthlyMessages.length - [...monthlyMessages].reverse().findIndex((value) => value > 0)

  const topKeywords: KeywordCount[] = extractKeywords(titles, promptSamples, 12)
  const topics: TopicCount[] = detectTopics(titles, promptSamples, 7)
  const catchphrases = countCatchphrases(promptSamples, userMessages, 3)
  const persona = pickPersonas({
    conversations: conversationCount,
    userMessages,
    activeDays,
    longestStreak: streak.days,
    nightShare,
    weekendShare,
    avgTurns,
    avgUserChars,
    questionShare,
    codeBlocks,
    peakPeriod,
    topics,
  })

  const totals: ReportTotals = {
    conversations: conversationCount,
    messages,
    userMessages,
    assistantMessages,
    visibleChars,
    userChars,
    assistantChars,
    activeDays,
    longestStreak: streak.days,
    estimatedTokens: Math.round(estimatedTokens),
    avgTurns,
    avgMessages,
    avgUserChars,
    codeBlocks,
    questionMessages,
  }

  const signals: ReportSignals = {
    nightShare,
    weekendShare,
    questionShare,
    avgTurns,
    avgMessages,
    avgUserChars,
    peakHour,
    peakPeriod,
    peakMonth,
    activeDayShare: activeDays / daysInYear(year),
  }

  const notes: string[] = []
  notes.push(
    `${year} 年，你在 ${activeDays} 天里留下 ${messages.toLocaleString('zh-CN')} 条消息；平均每个活跃日 ${(messages / Math.max(1, activeDays)).toFixed(1)} 条。`,
  )
  notes.push(
    `${peakPeriod}是你最常出现的时段，${String(peakHour).padStart(2, '0')}:00 左右最常开口；${peakMonth} 月是最热闹的月份。`,
  )
  if (longestConversation) {
    const dateParts = longestConversation.date.split('-').map(Number)
    notes.push(
      `最长的一次对话围绕「${longestConversation.title}」展开，共 ${longestConversation.messages} 条消息，始于 ${dateParts[1]} 月 ${dateParts[2]} 日。`,
    )
  }
  if (topKeywords.length > 0) {
    notes.push(
      `反复出现的关键词有 ${topKeywords
        .slice(0, 3)
        .map((keyword) => `「${keyword.word}」`)
        .join('、')}。它们来自标题与提问节选，原文不会被写进报告。`,
    )
  }

  return {
    year,
    totals,
    time: {
      monthlyMessages,
      hourlyUser,
      weekdayUser,
      weekdayMessages,
      weekendMessages,
      peakHour,
      peakPeriod,
      busiestDay,
      dailyCounts: Object.fromEntries(dailyMap),
      firstActiveMonth,
      lastActiveMonth,
      earliestUserMoment,
      latestUserMoment,
    },
    content: {
      topKeywords,
      topics,
      longestConversation,
      catchphrases,
    },
    persona,
    signals,
    defaultEvaluation: persona.primary.annualLine,
    notes,
  }
}

/**
 * Converts normalized conversations into year reports. Raw message text is used
 * only inside this function and never copied into the returned dataset.
 */
export function computeAnnualDataset(exported: NormalizedExport): AnnualDataset {
  const buckets = new Map<number, YearConversation[]>()
  let missingTimestamps = 0
  let earliestTimestamp: number | null = null
  let messageCount = 0
  let conversationCount = 0

  for (const conversation of exported.conversations) {
    const byYear = new Map<number, YearConversation['messages']>()
    let validMessages = 0
    for (const message of conversation.messages) {
      if (message.timestamp == null || !Number.isFinite(message.timestamp)) {
        missingTimestamps += 1
        continue
      }
      validMessages += 1
      messageCount += 1
      if (earliestTimestamp == null || message.timestamp < earliestTimestamp) {
        earliestTimestamp = message.timestamp
      }
      const year = new Date(message.timestamp).getFullYear()
      const yearMessages = byYear.get(year) ?? []
      yearMessages.push({
        role: message.role,
        timestamp: message.timestamp,
        text: message.text,
      })
      byYear.set(year, yearMessages)
    }
    if (validMessages > 0) {
      conversationCount += 1
      for (const [year, messages] of byYear) {
        const list = buckets.get(year) ?? []
        list.push({ id: conversation.id, title: conversation.title, messages })
        buckets.set(year, list)
      }
    }
  }

  if (buckets.size === 0) {
    throw new Error(
      '对话里没有可用的时间信息，因此无法按年份生成年度报告。请确认这是 DeepSeek 官方导出的原始文件，而不是二次整理过的文本。',
    )
  }

  const reports: Record<number, YearReport> = {}
  const years = [...buckets.keys()].sort((a, b) => b - a)
  for (const year of years) {
    const conversations = buckets.get(year) ?? []
    if (conversations.length > 0) reports[year] = buildYearReport(year, conversations)
  }

  const warnings = [...exported.warnings]
  if (missingTimestamps > 0) {
    warnings.push(`有 ${missingTimestamps} 条消息缺少有效时间，未计入年度报告。`)
  }

  return {
    formatLabel: exported.formatLabel,
    manifestVersion: exported.manifestVersion,
    nickname: exported.nickname ?? null,
    years,
    reports,
    warnings,
    allTime: {
      earliestMessageDate: earliestTimestamp == null ? null : toLocalDateKey(earliestTimestamp),
      missingTimestamps,
      conversationCount,
      messageCount,
    },
  }
}

export type { NormalizedMessage }
