import type { CatchphraseCount, KeywordCount, TopicCount } from '../types'

const STOP_WORDS = new Set([
  // Chinese function words and filler that would otherwise dominate a word cloud.
  '我们', '你们', '他们', '她们', '它们', '这个', '那个', '这些', '那些', '一个', '一种', '一些',
  '一下', '一点', '没有', '可以', '可能', '如何', '怎么', '怎样', '为什么', '什么', '哪里', '哪个',
  '是否', '能否', '请问', '帮我', '帮忙', '告诉', '知道', '觉得', '认为', '需要', '应该', '能够',
  '还是', '就是', '只是', '不是', '如果', '那么', '因为', '所以', '但是', '然后', '而且', '以及',
  '或者', '关于', '对于', '通过', '进行', '使用', '想要', '希望', '现在', '时候', '问题', '方法',
  '内容', '东西', '事情', '地方', '方面', '情况', '样子', '自己', '大家', '这里', '那里', '这样',
  '那样', '已经', '还有', '比较', '非常', '真的', '有点', '一直', '一起', '一样', '开始', '之后',
  '之前', '的话', '来说', '而言', '同时', '其中', '并且', '以便', '用来', '还有', '很多', '多少',
  '怎么办', '怎么样', '是什么', '为什么', '能不能', '可不可以', '有没有', '是不是', '请问一下',
  '麻烦', '谢谢', '你好', '您好', '请帮', '我想', '我要', '想要', '需要', '希望', '直接', '具体',
  '详细', '简单', '一下', '一次', '这种', '那种', '这种', '有点', '不会', '不要', '不能', '不用',
  '如何写', '怎么写', '怎么用', '怎么做', '怎么说', '是什么', '有哪些', '有什么', '哪一个',
  '哪些', '不想', '总是', '换个', '换成', '补充', '再聊', '一次', '看看', '到底', '一下子',
  '能不能', '要不要', '是不是', '有没有', '可不可以', '会不会', '该怎么办', '应该怎么',
  // English function words.
  'the', 'and', 'for', 'that', 'this', 'with', 'from', 'have', 'has', 'had', 'you', 'your', 'are',
  'was', 'were', 'will', 'would', 'can', 'could', 'should', 'about', 'into', 'what', 'how', 'why',
  'when', 'where', 'which', 'who', 'please', 'help', 'make', 'make', 'using', 'use', 'used', 'want',
  'need', 'not', 'but', 'just', 'like', 'than', 'then', 'there', 'their', 'them', 'they', 'been',
  'being', 'also', 'more', 'most', 'some', 'such', 'only', 'very', 'much', 'does', 'did', 'doing',
  'its', 'it', 'is', 'are', 'am', 'be', 'to', 'of', 'in', 'on', 'at', 'as', 'by', 'or', 'if', 'an',
  'a', 'me', 'my', 'we', 'our', 'us', 'do', 'so', 'no', 'yes', 'up', 'out', 'all', 'any', 'each',
])

const DEFAULT_TOPIC_KEYWORDS: Array<{ name: string; keywords: string[] }> = [
  {
    name: '编程开发',
    keywords: [
      '代码', '编程', '程序', '报错', 'bug', '调试', '函数', '变量', '接口', '数据库', 'sql', 'python',
      'java', 'javascript', 'typescript', 'react', 'vue', 'node', 'html', 'css', '前端', '后端', '算法',
      '部署', '服务器', 'linux', 'git', 'docker', '正则', '爬虫', '测试', '重构', '架构', '小程序', 'excel',
      'api',
    ],
  },
  {
    name: '学习成长',
    keywords: [
      '学习', '复习', '考试', '考研', '考公', '论文', '文献', '作业', '课程', '英语', '单词', '语法',
      '数学', '物理', '化学', '历史', '读书', '笔记', '知识点', '刷题', '面试', '留学', '申请', '摘要', '翻译',
    ],
  },
  {
    name: '工作写作',
    keywords: [
      '工作', '周报', '日报', '月报', '汇报', '邮件', '简历', 'ppt', '演示', '方案', '计划', '总结',
      '会议', '纪要', '项目', '需求', '述职', '汇报', '演讲稿', '文案', '报告', '策划', '沟通', '职场',
      '领导', '同事', '客户', '产品', '运营',
    ],
  },
  {
    name: '创作灵感',
    keywords: [
      '写诗', '诗歌', '小说', '故事', '剧本', '取名', '起名', '标题', '创意', '灵感', '脚本', '文章',
      '歌词', '散文', '设计', '绘画', '文案', '写作', '改写', '润色', '叙事', '角色', '世界观', '分镜',
    ],
  },
  {
    name: '生活规划',
    keywords: [
      '旅行', '旅游', '攻略', '路线', '菜谱', '做饭', '美食', '健身', '运动', '减肥', '健康', '睡眠',
      '理财', '预算', '存钱', '装修', '购物', '护肤', '穿搭', '行程', '酒店', '机票', '养宠', '收纳',
      '租房', '搬家', '汽车', '驾驶',
    ],
  },
  {
    name: '情绪陪伴',
    keywords: [
      '难过', '焦虑', '压力', '孤独', '心情', '情绪', '失眠', '烦恼', '开心', '迷茫', '倾诉', '安慰',
      '陪伴', '内耗', '崩溃', '委屈', '失恋', '烦躁', '害怕', '想家', '心事', '睡不着',
    ],
  },
  {
    name: '信息探索',
    keywords: [
      '科普', '解释', '区别', '对比', '推荐', '了解', '查询', '新闻', '科学', '宇宙', '生物', '地理',
      '文化', '哲学', '经济', '金融', '法律', '是什么', '为什么', '原理', '趋势', '研究',
    ],
  },
]

interface SegmentToken {
  segment: string
  isWordLike?: boolean
}

interface SegmenterLike {
  segment(input: string): Iterable<SegmentToken>
}

type SegmenterConstructor = new (
  locales?: string | string[],
  options?: { granularity: 'word' | 'sentence' | 'grapheme' },
) => SegmenterLike

function getSegmenter(): SegmenterLike | null {
  const intl = Intl as unknown as { Segmenter?: SegmenterConstructor }
  if (!intl.Segmenter) return null
  try {
    return new intl.Segmenter('zh-CN', { granularity: 'word' })
  } catch {
    return null
  }
}

const segmenter = getSegmenter()

const HAN = /\p{Script=Han}/u
const LATIN_WORD = /^[a-z][a-z0-9+#.-]*$/i

export function stripNoise(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`[^`]*`/g, ' ')
    .replace(/https?:\/\/\S+/gi, ' ')
    .replace(/www\.\S+/gi, ' ')
    .replace(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/gi, ' ')
    .replace(/<[^>]{1,120}>/g, ' ')
    .replace(/\b[0-9a-f]{12,}\b/gi, ' ')
    .replace(/[#>*_~|]/g, ' ')
}

function normalizeToken(token: string): string | null {
  const cleaned = token.trim().toLowerCase()
  if (!cleaned) return null
  if (STOP_WORDS.has(cleaned)) return null
  if (/^[\d\s.,:;!?()[\]{}%+\-/_\\]+$/.test(cleaned)) return null
  const isHan = HAN.test(cleaned)
  if (isHan) {
    if ([...cleaned].length < 2) return null
    if (!/^[\p{Script=Han}]+$/u.test(cleaned)) return null
    return cleaned
  }
  if (!LATIN_WORD.test(cleaned)) return null
  if (cleaned.length < 2) return null
  return cleaned
}

function fallbackTokens(text: string): string[] {
  const tokens: string[] = []
  const matches = text.match(/[a-zA-Z][a-zA-Z0-9+#.-]*|[\u3400-\u9fff]+/g) ?? []
  for (const match of matches) {
    if (/^[a-zA-Z]/.test(match)) {
      tokens.push(match)
      continue
    }
    const chars = [...match]
    if (chars.length <= 4) {
      tokens.push(match)
    } else {
      for (let i = 0; i < chars.length - 1; i += 1) tokens.push(chars[i] + chars[i + 1])
    }
  }
  return tokens
}

export function countKeywordsFromText(text: string): Map<string, number> {
  const counts = new Map<string, number>()
  const cleaned = stripNoise(text)
  const rawTokens: string[] = []
  if (segmenter) {
    for (const token of segmenter.segment(cleaned)) {
      if (token.isWordLike === false) continue
      rawTokens.push(token.segment)
    }
  } else {
    rawTokens.push(...fallbackTokens(cleaned))
  }
  for (const raw of rawTokens) {
    const normalized = normalizeToken(raw)
    if (!normalized) continue
    counts.set(normalized, (counts.get(normalized) ?? 0) + 1)
  }
  return counts
}

export function extractKeywords(
  titles: string[],
  prompts: string[],
  limit = 12,
): KeywordCount[] {
  const counts = new Map<string, number>()
  // Titles are short human-readable summaries, so they get double weight.
  const add = (text: string, weight: number) => {
    for (const [word, count] of countKeywordsFromText(text)) {
      counts.set(word, (counts.get(word) ?? 0) + count * weight)
    }
  }
  for (const title of titles) add(title, 2)
  let budget = 320_000
  for (const prompt of prompts) {
    if (budget <= 0) break
    const sample = prompt.slice(0, Math.min(prompt.length, 1400, budget))
    add(sample, 1)
    budget -= sample.length
  }

  return [...counts.entries()]
    .filter(([word, count]) => count >= 2 || (count === 1 && word.length >= 4))
    .sort((a, b) => b[1] - a[1] || b[0].length - a[0].length || a[0].localeCompare(b[0], 'zh-CN'))
    .slice(0, limit)
    .map(([word, count]) => ({ word, count }))
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function countOccurrences(text: string, keyword: string): number {
  const needle = keyword.toLowerCase()
  if (/^[a-z0-9 +#.-]+$/i.test(needle)) {
    const matcher = new RegExp(`(?<![a-z0-9])${escapeRegExp(needle)}(?![a-z0-9])`, 'gi')
    return text.match(matcher)?.length ?? 0
  }
  let count = 0
  let position = 0
  for (;;) {
    const found = text.indexOf(needle, position)
    if (found === -1) break
    count += 1
    position = found + needle.length
  }
  return count
}

export function detectTopics(titles: string[], prompts: string[], limit = 4): TopicCount[] {
  const parts: string[] = []
  let budget = 360_000
  for (const title of titles) parts.push(title)
  for (const prompt of prompts) {
    if (budget <= 0) break
    const sample = prompt.slice(0, Math.min(prompt.length, 1600, budget))
    parts.push(sample)
    budget -= sample.length
  }
  const corpus = stripNoise(parts.join('\n')).toLowerCase()
  if (!corpus) return []
  const topics: TopicCount[] = []
  for (const topic of DEFAULT_TOPIC_KEYWORDS) {
    let score = 0
    for (const keyword of new Set(topic.keywords)) {
      score += countOccurrences(corpus, keyword)
    }
    if (score > 0) topics.push({ name: topic.name, count: score })
  }
  return topics
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'zh-CN'))
    .slice(0, limit)
}

interface CatchphraseGroup {
  phrase: string
  tone: 'ask' | 'tone'
  surfaces: string[]
}

// Surface forms are matched longest-first, so “帮我看看” is counted once instead of also
// counting “帮我”. Labels stay short and fixed so the story page can set them in large type.
const CATCHPHRASE_GROUPS: CatchphraseGroup[] = [
  {
    phrase: '帮我…',
    tone: 'ask',
    surfaces: [
      '帮我看一下', '帮我看看', '帮我看下', '帮我写', '帮我改', '帮我做', '帮我总结', '帮我分析',
      '帮我整理', '帮我翻译', '帮我查', '帮我找', '帮我生成', '帮我解释', '帮我检查', '帮我搭',
      '帮我排', '帮我制定', '帮我压缩', '帮我改一下', '帮我一下', '帮我',
    ],
  },
  { phrase: '为什么', tone: 'ask', surfaces: ['为什么', '为啥', '为何'] },
  {
    phrase: '怎么…',
    tone: 'ask',
    surfaces: [
      '怎么办', '怎么样', '怎么做', '怎么写', '怎么弄', '怎么用', '怎么改', '怎么排', '怎么定',
      '怎么算', '怎么选', '怎么理解', '怎么准备', '怎么讲', '怎么标注', '怎么练', '怎么组织',
      '怎么分配', '怎么检查', '怎么测试', '怎么开口', '怎么记', '怎么换', '怎么避免', '怎么看',
      '怎么',
    ],
  },
  {
    phrase: '能不能…',
    tone: 'ask',
    surfaces: ['可不可以', '能不能', '可以吗', '行不行', '要不要', '是不是', '有没有', '该不该'],
  },
  { phrase: '给我…', tone: 'ask', surfaces: ['给我一个', '给我写', '给我指', '给我'] },
  { phrase: '请问…', tone: 'ask', surfaces: ['请问一下', '请问', '请教一下', '请教'] },
  { phrase: '我想…', tone: 'ask', surfaces: ['我想问一下', '我想问', '我想', '我要'] },
  {
    phrase: '是什么',
    tone: 'ask',
    surfaces: ['是什么意思', '有什么区别', '是什么', '什么是'],
  },
  { phrase: '哈哈哈', tone: 'tone', surfaces: ['哈哈哈哈', '哈哈哈', '哈哈'] },
  { phrase: '谢谢', tone: 'tone', surfaces: ['太谢谢', '谢谢', '感谢', '多谢'] },
  { phrase: '救命', tone: 'tone', surfaces: ['救救我', '救命'] },
  { phrase: '绝了', tone: 'tone', surfaces: ['太绝了', '绝了'] },
  { phrase: '唉', tone: 'tone', surfaces: ['唉', '哎'] },
  { phrase: '麻了', tone: 'tone', surfaces: ['人麻了', '麻了'] },
  { phrase: '好吧', tone: 'tone', surfaces: ['好吧', '行吧'] },
  { phrase: '离谱', tone: 'tone', surfaces: ['太离谱', '离谱'] },
]

const CATCHPHRASE_MIN_TOTAL = 4
const CATCHPHRASE_MIN_SHARE = 0.02

function buildCatchphraseMatcher(): { matcher: RegExp; surfaceToGroup: Map<string, CatchphraseGroup> } {
  const surfaceToGroup = new Map<string, CatchphraseGroup>()
  for (const group of CATCHPHRASE_GROUPS) {
    for (const surface of group.surfaces) {
      if (!surfaceToGroup.has(surface)) surfaceToGroup.set(surface, group)
    }
  }
  const ordered = [...surfaceToGroup.keys()].sort((a, b) => b.length - a.length)
  const matcher = new RegExp(ordered.map(escapeRegExp).join('|'), 'g')
  return { matcher, surfaceToGroup }
}

const catchphraseMatcher = buildCatchphraseMatcher()

/**
 * Counts recurring question openers and emotional fillers in the user's own prompts.
 * Only the canonical label is returned — never the surrounding sentence. Groups that are
 * too rare for the sample (fewer than 4 hits or under 2% of messages) are dropped so a
 * small export never produces a “top phrase” from one stray match.
 */
export function countCatchphrases(
  prompts: string[],
  userMessages: number,
  limit = 3,
): CatchphraseCount[] {
  if (prompts.length === 0 || userMessages <= 0) return []
  const hits = new Map<string, number>()
  let budget = 320_000
  for (const prompt of prompts) {
    if (budget <= 0) break
    const sample = prompt.slice(0, Math.min(1400, budget))
    budget -= sample.length
    const text = stripNoise(sample).toLowerCase().replace(/\s+/g, '')
    if (!text) continue
    catchphraseMatcher.matcher.lastIndex = 0
    let match: RegExpExecArray | null
    while ((match = catchphraseMatcher.matcher.exec(text)) !== null) {
      const group = catchphraseMatcher.surfaceToGroup.get(match[0])
      if (!group) continue
      hits.set(group.phrase, (hits.get(group.phrase) ?? 0) + 1)
    }
  }
  const minCount = Math.max(CATCHPHRASE_MIN_TOTAL, Math.ceil(userMessages * CATCHPHRASE_MIN_SHARE))
  const toneByPhrase = new Map(CATCHPHRASE_GROUPS.map((group) => [group.phrase, group.tone]))
  return [...hits.entries()]
    .filter(([, count]) => count >= minCount)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'zh-CN'))
    .slice(0, limit)
    .map(([phrase, count]) => ({
      phrase,
      count,
      tone: toneByPhrase.get(phrase) ?? 'ask',
      share: count / userMessages,
    }))
}
