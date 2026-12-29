import { describe, expect, it } from 'vitest'
import type { NormalizedExport } from '../types'
import {
  computeAnnualDataset,
  computeStreak,
  countCodeBlocks,
  estimateTokens,
  visibleCharCount,
} from './stats'
import { countCatchphrases, detectTopics, extractKeywords } from './textAnalysis'
import { pickPersonas } from './persona'

function local(year: number, month: number, day: number, hour: number, minute = 0): number {
  return new Date(year, month - 1, day, hour, minute, 0, 0).getTime()
}

function fixture(): NormalizedExport {
  return {
    formatLabel: 'DeepSeek 官方导出 v3',
    manifestVersion: 3,
    nickname: '测试昵称',
    warnings: [],
    conversations: [
      {
        id: 'a',
        title: '测试 A',
        createdAt: local(2026, 1, 2, 23, 30),
        updatedAt: local(2026, 1, 3, 0, 10),
        source: 'official-v3',
        messages: [
          { role: 'user', timestamp: local(2026, 1, 2, 23, 30), text: 'aa?' },
          { role: 'assistant', timestamp: local(2026, 1, 2, 23, 40), text: 'bbbb' },
          { role: 'user', timestamp: local(2026, 1, 2, 23, 50), text: 'ccc' },
          { role: 'assistant', timestamp: local(2026, 1, 3, 0, 10), text: 'dddd' },
        ],
      },
      {
        id: 'b',
        title: '代码排错',
        createdAt: local(2026, 1, 3, 10),
        updatedAt: local(2026, 1, 4, 0, 35),
        source: 'official-v3',
        messages: [
          { role: 'user', timestamp: local(2026, 1, 3, 10), text: 'why?' },
          {
            role: 'assistant',
            timestamp: local(2026, 1, 3, 10, 5),
            text: 'see\n```js\nx\n```\nend',
          },
          { role: 'user', timestamp: local(2026, 1, 4, 0, 30), text: 'thanks' },
          { role: 'assistant', timestamp: local(2026, 1, 4, 0, 35), text: 'ok' },
        ],
      },
      {
        id: 'c',
        title: '去年',
        createdAt: local(2025, 12, 31, 23),
        updatedAt: local(2025, 12, 31, 23, 5),
        source: 'official-v3',
        messages: [
          { role: 'user', timestamp: local(2025, 12, 31, 23), text: 'old' },
          { role: 'assistant', timestamp: local(2025, 12, 31, 23, 5), text: 'past' },
          { role: 'user', timestamp: null, text: 'undated' },
        ],
      },
    ],
  }
}

describe('annual statistics', () => {
  it('computes core totals, active days, streak, rhythm, and year scoping', () => {
    const dataset = computeAnnualDataset(fixture())
    expect(dataset.years).toEqual([2026, 2025])
    expect(dataset.nickname).toBe('测试昵称')
    expect(dataset.allTime.missingTimestamps).toBe(1)
    expect(dataset.warnings.join(' ')).toContain('1 条消息缺少有效时间')
    expect(dataset.allTime.earliestMessageDate).toBe(
      `${new Date(local(2025, 12, 31, 23)).getFullYear()}-12-31`,
    )

    const report = dataset.reports[2026]
    expect(report.totals).toMatchObject({
      conversations: 2,
      messages: 8,
      userMessages: 4,
      assistantMessages: 4,
      visibleChars: 41,
      userChars: 16,
      assistantChars: 25,
      activeDays: 3,
      longestStreak: 3,
      estimatedTokens: 12,
      codeBlocks: 1,
    })
    expect(report.totals.avgTurns).toBe(2)
    expect(report.totals.avgMessages).toBe(4)
    expect(report.totals.avgUserChars).toBe(4)
    expect(report.time.monthlyMessages[0]).toBe(8)
    expect(report.time.monthlyMessages.slice(1).every((value) => value === 0)).toBe(true)
    expect(report.time.peakHour).toBe(23)
    expect(report.time.peakPeriod).toBe('深夜')
    expect(report.time.weekendMessages).toBe(2)
    expect(report.time.weekdayMessages).toBe(2)
    expect(report.signals.weekendShare).toBe(0.5)
    expect(report.signals.nightShare).toBe(0.75)
    expect(report.signals.peakMonth).toBe(1)
    expect(report.time.busiestDay).toEqual({ date: '2026-01-02', count: 3 })
    expect(report.content.longestConversation).toMatchObject({ title: '测试 A', messages: 4 })
    // A day starts at 04:30: latest comes from 00:00–04:29 (not 23:59),
    // earliest comes from the first message at/after 04:30.
    expect(report.time.earliestUserMoment).toEqual({ time: '10:00', minutes: 600, date: '2026-01-03' })
    expect(report.time.latestUserMoment).toEqual({ time: '00:30', minutes: 30, date: '2026-01-04' })
    expect(report.content.catchphrases).toEqual([])
    expect(report.content.topics.find((topic) => topic.name === '编程开发')?.count).toBeGreaterThan(0)
    expect(report.persona.primary.id).toBe('explorer')
  })

  it('scopes overlapping year data to the selected calendar year', () => {
    const dataset = computeAnnualDataset(fixture())
    expect(dataset.reports[2025].totals.conversations).toBe(1)
    expect(dataset.reports[2025].totals.messages).toBe(2)
    expect(dataset.reports[2025].totals.activeDays).toBe(1)
    expect(dataset.reports[2025].totals.userChars).toBe(3)
  })

  it('treats 04:30 as the day boundary for the earliest and latest moments', () => {
    const dataset = computeAnnualDataset({
      formatLabel: 'DeepSeek 官方导出 v3',
      manifestVersion: 3,
      nickname: null,
      warnings: [],
      conversations: [
        {
          id: 'boundary',
          title: '日界线',
          createdAt: local(2026, 2, 1, 0, 10),
          updatedAt: local(2026, 2, 2, 23, 59),
          source: 'official-v3',
          messages: [
            { role: 'user', timestamp: local(2026, 2, 1, 0, 10), text: 'a' },
            { role: 'user', timestamp: local(2026, 2, 1, 4, 29), text: 'b' },
            { role: 'user', timestamp: local(2026, 2, 1, 4, 30), text: 'c' },
            { role: 'user', timestamp: local(2026, 2, 1, 7, 5), text: 'd' },
            { role: 'user', timestamp: local(2026, 2, 1, 23, 59), text: 'e' },
            { role: 'assistant', timestamp: local(2026, 2, 2, 2, 0), text: 'f' },
          ],
        },
      ],
    })
    const report = dataset.reports[2026]
    expect(report.time.earliestUserMoment).toEqual({ time: '04:30', minutes: 270, date: '2026-02-01' })
    expect(report.time.latestUserMoment).toEqual({ time: '04:29', minutes: 269, date: '2026-02-01' })
  })

  it('computes longest consecutive streak using local date keys', () => {
    expect(computeStreak([])).toEqual({ days: 0, start: null, end: null })
    expect(computeStreak(['2026-01-01', '2026-01-02', '2026-01-04'])).toEqual({
      days: 2,
      start: '2026-01-01',
      end: '2026-01-02',
    })
    expect(
      computeStreak(['2026-02-28', '2026-03-01', '2026-03-02', '2026-03-03']),
    ).toMatchObject({ days: 4 })
  })

  it('counts visible characters and estimates tokens with documented exclusions', () => {
    expect(visibleCharCount('你 好\n world😊')).toBe(8)
    expect(estimateTokens('你好 world')).toBeCloseTo(1.2 + 1.5, 5)
    expect(countCodeBlocks('a\n```ts\nconst x = 1\n```\nb\n```\n2\n```')).toBe(2)
  })
})

describe('keywords, topics, and personas', () => {
  it('extracts meaningful repeated words and coarse topics from titles and prompts', () => {
    const keywords = extractKeywords(
      ['用 Python 分析代码报错', '整理项目周报', '周末去杭州旅行'],
      [
        '帮我看一下这段 Python 代码为什么报错，顺便整理项目周报。',
        '我想规划一次杭州旅行，预算不要太高，帮我做计划。',
        '这个代码错误应该怎么调试？',
      ],
      12,
    )
    const words = keywords.map((keyword) => keyword.word)
    expect(words).toContain('代码')
    expect(words).toContain('项目')
    expect(words).not.toContain('什么')
    const topics = detectTopics(
      ['用 Python 分析代码报错', '周末去杭州旅行'],
      ['帮我调试代码报错', '规划杭州旅行的行程和预算'],
    )
    expect(topics.map((topic) => topic.name)).toEqual(
      expect.arrayContaining(['编程开发', '生活规划']),
    )
  })

  it('counts catchphrases by group, classifies tone, and drops rare groups', () => {
    const prompts = new Array(60).fill('帮我看看这段代码为什么报错，能不能改一下？谢谢')
    const phrases = countCatchphrases(prompts, 100, 3)
    const byPhrase = new Map(phrases.map((item) => [item.phrase, item]))
    expect(phrases).toHaveLength(3)
    expect(byPhrase.get('帮我…')).toMatchObject({ count: 60, tone: 'ask' })
    expect(byPhrase.get('帮我…')?.share).toBeCloseTo(0.6, 5)
    expect(byPhrase.get('为什么')?.tone).toBe('ask')
    expect(byPhrase.get('能不能…')?.tone).toBe('ask')
    // “谢谢” is the 4th group and gets cut by the limit of 3; the tone classifier still tags it.
    const toneOnly = countCatchphrases(new Array(20).fill('谢谢，太离谱了'), 100, 3)
    expect(toneOnly.find((item) => item.phrase === '谢谢')).toMatchObject({ tone: 'tone', count: 20 })
    expect(toneOnly.find((item) => item.phrase === '离谱')).toMatchObject({ tone: 'tone', count: 20 })
    // A single stray match must not become a “top phrase”.
    expect(countCatchphrases(['帮我看看'], 1000)).toEqual([])
    expect(countCatchphrases([], 100)).toEqual([])
  })

  it('selects a night-owl persona for a strong late-night pattern', () => {
    const result = pickPersonas({
      conversations: 30,
      userMessages: 140,
      activeDays: 42,
      longestStreak: 5,
      nightShare: 0.48,
      weekendShare: 0.3,
      avgTurns: 4.7,
      avgUserChars: 76,
      questionShare: 0.72,
      codeBlocks: 12,
      peakPeriod: '深夜',
      topics: [
        { name: '编程开发', count: 20 },
        { name: '学习成长', count: 12 },
        { name: '情绪陪伴', count: 4 },
      ],
    })
    expect(result.primary.id).toBe('night-owl')
    expect(result.secondary).toHaveLength(2)
    expect(result.nightShare).toBe(0.48)
    expect(result.weekendShare).toBe(0.3)
  })

  it('falls back to the explorer for sparse signals', () => {
    const result = pickPersonas({
      conversations: 1,
      userMessages: 1,
      activeDays: 1,
      longestStreak: 1,
      nightShare: 0,
      weekendShare: 0,
      avgTurns: 1,
      avgUserChars: 8,
      questionShare: 1,
      codeBlocks: 0,
      peakPeriod: '上午',
      topics: [],
    })
    expect(result.primary.id).toBe('explorer')
    expect(result.secondary).toEqual([])
  })
})
