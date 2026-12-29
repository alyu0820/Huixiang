import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { parseZipBytes } from './parse'
import { computeAnnualDataset } from './stats'

describe('bundled synthetic v3 demo', () => {
  it('parses through the same ZIP pipeline and yields a rich, multi-year report', async () => {
    const bytes = await readFile(resolve(process.cwd(), 'public/demo/deepseek-demo-export.zip'))
    const exported = await parseZipBytes(new Uint8Array(bytes))
    const dataset = computeAnnualDataset(exported)
    expect(exported.manifestVersion).toBe(3)
    expect(dataset.years).toEqual([2026, 2025])
    expect(dataset.reports[2026].totals.conversations).toBe(48)
    expect(dataset.reports[2026].totals.messages).toBe(588)
    expect(dataset.reports[2026].totals.activeDays).toBeGreaterThan(25)
    expect(dataset.reports[2026].totals.codeBlocks).toBeGreaterThan(5)
    expect(dataset.reports[2026].content.topKeywords.length).toBeGreaterThan(5)
    expect(dataset.reports[2026].content.topics.length).toBe(7)
    expect(dataset.reports[2026].content.catchphrases.map((item) => item.phrase)).toEqual([
      '怎么…',
      '能不能…',
      '帮我…',
    ])
    // Day boundary is 04:30: earliest is the first prompt at/after it,
    // latest is the last prompt before it (so after midnight, not 23:59).
    expect(dataset.reports[2026].time.earliestUserMoment).toMatchObject({ time: '09:29', date: '2026-07-16' })
    expect(dataset.reports[2026].time.latestUserMoment).toMatchObject({ time: '02:45', date: '2026-03-11' })
    expect(dataset.reports[2026].persona.primary.id).toBe('night-owl')
    expect(dataset.reports[2025].totals.conversations).toBe(4)

    // The annual quote is a built-in line from the chosen persona, never user text.
    expect(dataset.reports[2026].defaultEvaluation).toBe(dataset.reports[2026].persona.primary.annualLine)
    expect(dataset.reports[2026].defaultEvaluation).toBe('夜晚归你，答案也归你。')
  })
})
