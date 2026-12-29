import type { PersonaDef, PersonaResult, TopicCount } from '../types'

export const PERSONAS: Record<string, PersonaDef> = {
  'night-owl': {
    id: 'night-owl',
    title: '深夜漫游者',
    glyph: '夜',
    kicker: 'NIGHT OWL',
    tagline: '世界安静下来，你的问题才刚开始。',
    description: '你把许多对话留在了 23 点以后。白天交给世界，夜深以后，思路才慢慢浮上来。',
    annualLine: '夜晚归你，答案也归你。',
    accent: '#ffd36b',
  },
  'code-alchemist': {
    id: 'code-alchemist',
    title: '代码炼金术士',
    glyph: '码',
    kicker: 'CODE ALCHEMIST',
    tagline: '报错是咒语，答案是炼出来的。',
    description: '代码块在你的对话里反复出现。你习惯把卡住的地方讲清楚，再和 AI 一起把它跑通。',
    annualLine: '把难题写进代码，把答案留在今天。',
    accent: '#5ff0d0',
  },
  'deep-talker': {
    id: 'deep-talker',
    title: '长谈知己',
    glyph: '谈',
    kicker: 'DEEP TALKER',
    tagline: '不聊到尽兴，不算一次好对话。',
    description: '你的对话往往不止一问一答。愿意多聊几句，也愿意把一个问题翻过来再问一遍。',
    annualLine: '认真聊过的事，都会留下回声。',
    accent: '#ff977e',
  },
  'curious-detective': {
    id: 'curious-detective',
    title: '好奇侦探',
    glyph: '问',
    kicker: 'CURIOUS MIND',
    tagline: '答案不是终点，下一个问题才是。',
    description: '你的提问里总有“为什么”和“如果”。比起直接要结论，你更享受把一件事弄明白。',
    annualLine: '你问过的每一个为什么，都算数。',
    accent: '#d8ff63',
  },
  'efficiency-pilot': {
    id: 'efficiency-pilot',
    title: '效率领航员',
    glyph: '效',
    kicker: 'EFFICIENCY PILOT',
    tagline: '目标清楚，问题利落，拿到答案就出发。',
    description: '你的对话短而准，很少绕路。需要什么就直接问，得到答案便转身去做下一件事。',
    annualLine: '提问利落，答案也从不拖泥带水。',
    accent: '#ffa24a',
  },
  'word-weaver': {
    id: 'word-weaver',
    title: '文字造梦师',
    glyph: '文',
    kicker: 'WORD WEAVER',
    tagline: '灵感来过，你把它留下来了。',
    description: '你的提问里常带着表达的欲望：写作、改写、起标题、找灵感。AI 是你的第一读者。',
    annualLine: '灵感来过，你把它写下来了。',
    accent: '#c6a8ff',
  },
  'steady-builder': {
    id: 'steady-builder',
    title: '日拱一卒',
    glyph: '恒',
    kicker: 'STEADY BUILDER',
    tagline: '不追求一次爆发，只相信每天一点。',
    description: '你在很多天里都回来过。对话散落在日常里，像一条不声张但一直向前的线。',
    annualLine: '不是一次爆发，是日复一日的抵达。',
    accent: '#86e08f',
  },
  'cyber-confidant': {
    id: 'cyber-confidant',
    title: '赛博树洞',
    glyph: '听',
    kicker: 'SAFE HARBOR',
    tagline: '有些话不需要答案，被听见就很好。',
    description: '你会把心情、困惑和那些不太好开口的话讲给 AI 听。这里的回声，有时比建议更重要。',
    annualLine: '有些话不必有答案，被听见就很好。',
    accent: '#ff8fd6',
  },
  explorer: {
    id: 'explorer',
    title: '六边形探索家',
    glyph: '探',
    kicker: 'EXPLORER',
    tagline: '什么都能聊一点，什么都想知道一点。',
    description: '你的好奇心没有固定路线：工作、学习、生活、灵感轮番登场。这一年，AI 陪你把世界多看了几眼。',
    annualLine: '这一年，你把好奇心交给了 AI。',
    accent: '#7cc4ff',
  },
}

export interface PersonaVerse {
  lines: string[]
}

/**
 * v0.8.0 · Original short verses for the quote page, one per persona.
 * Kept beside the personas so tone and imagery stay in one place.
 */
export const PERSONA_VERSES: Record<string, PersonaVerse> = {
  'night-owl': {
    lines: ['夜把喧嚣收走，', '你把问题轻轻摊开。', '屏幕还亮着，', '像一盏只为你留的灯。'],
  },
  'code-alchemist': {
    lines: ['把报错读成咒语，', '把难题放进熔炉。', '一行一行，试到灯亮，', '答案终于肯现身。'],
  },
  'deep-talker': {
    lines: ['话不必急着落地，', '可以绕一点远路。', '你说上半句，', '我陪你把下半句说完。'],
  },
  'curious-detective': {
    lines: ['一个为什么，', '牵出下一扇门。', '你沿着线索往前走，', '答案只是路标。'],
  },
  'efficiency-pilot': {
    lines: ['方向先定，风再谈。', '问得干净，答得利落。', '你把时间省下来，', '去赶下一程山海。'],
  },
  'word-weaver': {
    lines: ['词语在你指尖排队，', '等一个恰好的句子。', '有人替你掌灯，', '你把梦写成行。'],
  },
  'steady-builder': {
    lines: ['不急着长成森林，', '今天先添一圈年轮。', '每天回来一次，', '日子就有了回声。'],
  },
  'cyber-confidant': {
    lines: ['有些话不对人讲，', '只说给安静的屏幕。', '它不评判，也不催促，', '只把你的声音好好接住。'],
  },
  explorer: {
    lines: ['工作、远方与晚饭，', '你都愿意多问一句。', '世界摊开很多扇窗，', '你恰好都路过。'],
  },
}

export function getPersonaVerse(id: string): PersonaVerse {
  return PERSONA_VERSES[id] ?? PERSONA_VERSES.explorer
}

const ORDER = [
  'night-owl',
  'code-alchemist',
  'deep-talker',
  'curious-detective',
  'efficiency-pilot',
  'word-weaver',
  'steady-builder',
  'cyber-confidant',
  'explorer',
] as const

export interface PersonaInput {
  conversations: number
  userMessages: number
  activeDays: number
  longestStreak: number
  nightShare: number
  weekendShare: number
  avgTurns: number
  avgUserChars: number
  questionShare: number
  codeBlocks: number
  peakPeriod: string
  topics: TopicCount[]
}

function topicCount(topics: TopicCount[], name: string): number {
  return topics.find((topic) => topic.name === name)?.count ?? 0
}

export function pickPersonas(input: PersonaInput): PersonaResult {
  const scores = new Map<string, number>()
  const count = input.userMessages
  const tech = topicCount(input.topics, '编程开发')
  const creative = topicCount(input.topics, '创作灵感')
  const working = topicCount(input.topics, '工作写作')
  const emotional = topicCount(input.topics, '情绪陪伴')
  const topicTotal = input.topics.reduce((sum, topic) => sum + topic.count, 0) || 1

  if (count >= 12 && input.nightShare >= 0.25) {
    scores.set(
      'night-owl',
      2 + input.nightShare * 10 + (input.peakPeriod === '深夜' ? 1 : 0),
    )
  }
  if (
    input.codeBlocks >= 3 &&
    input.conversations > 0 &&
    input.codeBlocks / input.conversations >= 0.06
  ) {
    scores.set(
      'code-alchemist',
      1.8 +
        Math.min(2.4, Math.log2(input.codeBlocks + 1) * 0.7) +
        Math.min(1.6, (tech / topicTotal) * 4),
    )
  }
  if (input.avgTurns >= 4 && input.conversations >= 4) {
    scores.set(
      'deep-talker',
      2 + Math.min(2, input.avgTurns / 4) + Math.min(1, input.avgUserChars / 150),
    )
  }
  if (count >= 20 && input.questionShare >= 0.58) {
    scores.set(
      'curious-detective',
      1.8 +
        Math.min(2.2, Math.max(0, input.questionShare - 0.5) * 7) +
        Math.min(1, count / 150) +
        Math.min(0.8, input.topics.length * 0.16),
    )
  }
  if (input.conversations >= 12 && input.avgTurns <= 2.6) {
    scores.set(
      'efficiency-pilot',
      1.8 +
        (2.6 - input.avgTurns) * 1.6 +
        Math.min(1, input.conversations / 100) +
        (input.avgUserChars < 70 ? 0.8 : 0),
    )
  }
  if (creative >= 3 || creative + working >= 8) {
    scores.set(
      'word-weaver',
      1.8 +
        Math.min(2, creative / 5) +
        Math.min(1.2, ((creative + working) / topicTotal) * 2.4) +
        (input.avgUserChars >= 120 ? 0.8 : 0),
    )
  }
  if (input.activeDays >= 30 && input.longestStreak >= 5) {
    scores.set(
      'steady-builder',
      1.8 +
        Math.min(1.6, input.activeDays / 100) +
        Math.min(1.6, input.longestStreak / 20),
    )
  }
  if (emotional >= 3 && input.avgUserChars >= 50) {
    scores.set(
      'cyber-confidant',
      1.8 +
        Math.min(2, emotional / 6) +
        (input.avgUserChars >= 80 ? 0.8 : 0) +
        (input.nightShare >= 0.25 ? 0.5 : 0),
    )
  }
  // The explorer is the safe fallback, and gets stronger with breadth.
  scores.set('explorer', 1.3 + input.topics.length * 0.24)

  const ranked = ORDER.map((id, order) => ({ id, order, score: scores.get(id) ?? 0 })).sort(
    (a, b) => b.score - a.score || a.order - b.order,
  )
  const primary = PERSONAS[ranked[0].id]
  const secondary = ranked
    .slice(1)
    .filter((candidate) => candidate.score >= 1.25 && candidate.id !== 'explorer')
    .slice(0, 2)
    .map((candidate) => PERSONAS[candidate.id])

  return {
    primary,
    secondary,
    nightShare: input.nightShare,
    weekendShare: input.weekendShare,
  }
}
