export type MessageRole = 'user' | 'assistant'

export type ConversationSource = 'official-v3' | 'legacy' | 'generic'

export interface NormalizedMessage {
  role: MessageRole
  timestamp: number | null
  /** Visible request / response text. Thinking fragments and tool metadata are excluded. */
  text: string
}

export interface NormalizedConversation {
  id: string
  title: string
  createdAt: number | null
  updatedAt: number | null
  messages: NormalizedMessage[]
  source: ConversationSource
}

export interface NormalizedExport {
  formatLabel: string
  manifestVersion: number | null
  /** Display nickname from the account profile, when the export provides one. */
  nickname: string | null
  conversations: NormalizedConversation[]
  warnings: string[]
}

export interface KeywordCount {
  word: string
  count: number
}

export interface TopicCount {
  name: string
  count: number
}

export interface CatchphraseCount {
  /** Canonical label such as “帮我…” or “哈哈哈”. */
  phrase: string
  count: number
  /** ask = question opener, tone = emotional filler. */
  tone: 'ask' | 'tone'
  /** Count divided by the user's own message count. */
  share: number
}

export interface ClockMoment {
  /** Local wall-clock time, HH:MM. */
  time: string
  /** Minutes since local midnight. */
  minutes: number
  /** Local date key, YYYY-MM-DD. */
  date: string
}

export interface PersonaDef {
  id: string
  title: string
  glyph: string
  kicker: string
  tagline: string
  description: string
  annualLine: string
  accent: string
}

export interface PersonaResult {
  primary: PersonaDef
  secondary: PersonaDef[]
  nightShare: number
  weekendShare: number
}

export interface ReportSignals {
  nightShare: number
  weekendShare: number
  questionShare: number
  avgTurns: number
  avgMessages: number
  avgUserChars: number
  peakHour: number
  peakPeriod: string
  peakMonth: number
  activeDayShare: number
}

export interface StreakInfo {
  days: number
  start: string | null
  end: string | null
}

export interface LongestConversation {
  title: string
  messages: number
  date: string
}

export interface ReportTotals {
  conversations: number
  messages: number
  userMessages: number
  assistantMessages: number
  visibleChars: number
  userChars: number
  assistantChars: number
  activeDays: number
  longestStreak: number
  estimatedTokens: number
  avgTurns: number
  avgMessages: number
  avgUserChars: number
  codeBlocks: number
  questionMessages: number
}

export interface ReportTime {
  monthlyMessages: number[]
  hourlyUser: number[]
  weekdayUser: number[]
  weekdayMessages: number
  weekendMessages: number
  peakHour: number
  peakPeriod: string
  busiestDay: { date: string; count: number } | null
  dailyCounts: Record<string, number>
  firstActiveMonth: number
  lastActiveMonth: number
  /** Earliest moment at/after 04:30 and latest moment before 04:30 (local). */
  earliestUserMoment: ClockMoment | null
  latestUserMoment: ClockMoment | null
}

export interface ReportContent {
  topKeywords: KeywordCount[]
  topics: TopicCount[]
  longestConversation: LongestConversation | null
  catchphrases: CatchphraseCount[]
}

export interface YearReport {
  year: number
  totals: ReportTotals
  time: ReportTime
  content: ReportContent
  persona: PersonaResult
  signals: ReportSignals
  defaultEvaluation: string
  notes: string[]
}

export interface AllTimeInfo {
  earliestMessageDate: string | null
  missingTimestamps: number
  conversationCount: number
  messageCount: number
}

export interface AnnualDataset {
  formatLabel: string
  manifestVersion: number | null
  nickname: string | null
  years: number[]
  reports: Record<number, YearReport>
  warnings: string[]
  allTime: AllTimeInfo
}

export interface ImportProgress {
  step: 'read' | 'unpack' | 'stat' | 'report'
  percent: number
  label: string
}
