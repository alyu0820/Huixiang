import JSZip from 'jszip'
import type {
  ConversationSource,
  ImportProgress,
  MessageRole,
  NormalizedConversation,
  NormalizedExport,
  NormalizedMessage,
} from '../types'
import { compactWhitespace } from './format'

export const SUPPORTED_OFFICIAL_VERSION = 3
export const MAX_INPUT_BYTES = 1024 * 1024 * 1024
const MAX_ZIP_ENTRIES = 50_000
const VISIBLE_FRAGMENTS = new Set(['REQUEST', 'RESPONSE', 'TEMPLATE_RESPONSE'])
const ASSISTANT_FRAGMENTS = new Set(['RESPONSE', 'TEMPLATE_RESPONSE', 'THINK'])

export type ProgressHandler = (progress: ImportProgress) => void

export class ExportFormatError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ExportFormatError'
  }
}

export class UnsupportedExportVersionError extends ExportFormatError {
  readonly version: number

  constructor(version: number) {
    super(`发现 export_format_version: ${version}，这个版本尚未验证。为避免算错，回响不会猜测统计。请保留原始导出包，并确认 DeepSeek 导出格式是否已经更新。`)
    this.name = 'UnsupportedExportVersionError'
    this.version = version
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isFiniteYear(value: number): boolean {
  return Number.isFinite(value) && value >= 2000 && value <= 2100
}

export function parseTimestamp(value: unknown): number | null {
  if (typeof value === 'number') {
    const ms = value < 1_000_000_000_000 ? value * 1000 : value
    if (!Number.isFinite(ms)) return null
    const year = new Date(ms).getFullYear()
    return isFiniteYear(year) ? ms : null
  }
  if (typeof value === 'string' && value.trim()) {
    const ms = Date.parse(value)
    if (!Number.isFinite(ms)) return null
    const year = new Date(ms).getFullYear()
    return isFiniteYear(year) ? ms : null
  }
  return null
}

function fragmentsOf(value: Record<string, unknown>): unknown[] {
  return Array.isArray(value.fragments) ? value.fragments : []
}

function inferRole(value: Record<string, unknown>, fragments: unknown[]): MessageRole | null {
  const rawRole = typeof value.role === 'string' ? value.role.toUpperCase() : ''
  if (rawRole === 'USER') return 'user'
  if (rawRole === 'ASSISTANT') return 'assistant'

  let sawAssistant = false
  let sawRequest = false
  for (const fragment of fragments) {
    if (!isRecord(fragment) || typeof fragment.type !== 'string') continue
    if (fragment.type === 'REQUEST') sawRequest = true
    if (ASSISTANT_FRAGMENTS.has(fragment.type)) sawAssistant = true
  }
  if (sawRequest && !sawAssistant) return 'user'
  if (sawAssistant) return 'assistant'
  return null
}

/**
 * Only request / answer prose contributes to the report. Thinking fragments and
 * tool payloads are deliberately left out of word counts and keyword extraction.
 */
function visibleText(value: Record<string, unknown>, fragments: unknown[]): string {
  if (fragments.length > 0) {
    const parts: string[] = []
    for (const fragment of fragments) {
      if (
        isRecord(fragment) &&
        typeof fragment.type === 'string' &&
        VISIBLE_FRAGMENTS.has(fragment.type) &&
        typeof fragment.content === 'string'
      ) {
        parts.push(fragment.content)
      }
    }
    return parts.join('\n')
  }
  return typeof value.content === 'string' ? value.content : ''
}

interface SessionOptions {
  idFallback: string
  source: ConversationSource
}

function normalizeMessageArrayMessage(
  raw: unknown,
  fallbackTime: number | null,
): NormalizedMessage | null {
  if (!isRecord(raw)) return null
  const fragments = fragmentsOf(raw)
  const role = inferRole(raw, fragments)
  if (!role) return null
  return {
    role,
    timestamp: parseTimestamp(raw.inserted_at) ?? parseTimestamp(raw.created_at) ?? fallbackTime,
    text: visibleText(raw, fragments),
  }
}

function normalizeMessageArraySession(
  raw: Record<string, unknown>,
  options: SessionOptions,
): NormalizedConversation | null {
  if (!Array.isArray(raw.messages)) return null
  const createdAt = parseTimestamp(raw.inserted_at) ?? parseTimestamp(raw.created_at)
  const updatedAt = parseTimestamp(raw.updated_at)
  const messages: NormalizedMessage[] = []
  for (const message of raw.messages) {
    const normalized = normalizeMessageArrayMessage(message, createdAt)
    if (normalized) messages.push(normalized)
  }
  const rawId = raw.id
  const id =
    typeof rawId === 'string' || typeof rawId === 'number' ? String(rawId) : options.idFallback
  return {
    id,
    title: typeof raw.title === 'string' ? compactWhitespace(raw.title) || '未命名对话' : '未命名对话',
    createdAt,
    updatedAt,
    messages,
    source: options.source,
  }
}

function normalizeLegacyMapping(
  raw: Record<string, unknown>,
  options: SessionOptions,
): NormalizedConversation | null {
  const mapping = raw.mapping
  if (!isRecord(mapping)) return null
  const createdAt = parseTimestamp(raw.inserted_at) ?? parseTimestamp(raw.created_at)
  const updatedAt = parseTimestamp(raw.updated_at)
  const messages: NormalizedMessage[] = []
  for (const node of Object.values(mapping)) {
    if (!isRecord(node) || !isRecord(node.message)) continue
    const message = node.message
    const fragments = fragmentsOf(message)
    const role = inferRole(message, fragments)
    if (!role) continue
    messages.push({
      role,
      timestamp: parseTimestamp(message.inserted_at) ?? parseTimestamp(node.inserted_at),
      text: visibleText(message, fragments),
    })
  }
  const rawId = raw.id
  const id =
    typeof rawId === 'string' || typeof rawId === 'number' ? String(rawId) : options.idFallback
  return {
    id,
    title: typeof raw.title === 'string' ? compactWhitespace(raw.title) || '未命名对话' : '未命名对话',
    createdAt,
    updatedAt,
    messages,
    source: 'legacy',
  }
}

function normalizeBrowserRecord(raw: Record<string, unknown>): NormalizedConversation | null {
  if (!isRecord(raw.chat_session) || !Array.isArray(raw.chat_messages)) return null
  const session = raw.chat_session
  const createdAt = parseTimestamp(session.inserted_at) ?? parseTimestamp(session.created_at)
  const messages: NormalizedMessage[] = []
  const firstMessageId = raw.chat_messages.find(isRecord)?.message_id
  for (const message of raw.chat_messages) {
    if (!isRecord(message)) continue
    const fragments = fragmentsOf(message)
    const role = inferRole(message, fragments)
    if (!role) continue
    messages.push({
      role,
      timestamp: parseTimestamp(message.inserted_at) ?? createdAt,
      text:
        typeof message.content === 'string' && fragments.length === 0
          ? message.content
          : visibleText(message, fragments),
    })
  }
  const rawId = session.id ?? session.chat_session_id
  return {
    id:
      typeof rawId === 'string' || typeof rawId === 'number'
        ? String(rawId)
        : `__anon-${String(firstMessageId ?? 'browser')}`,
    title:
      typeof session.title === 'string'
        ? compactWhitespace(session.title) || '未命名对话'
        : '未命名对话',
    createdAt,
    updatedAt: parseTimestamp(session.updated_at),
    messages,
    source: 'generic',
  }
}

interface JsonCollection {
  conversations: NormalizedConversation[]
  manifestVersion: number | null
  sawLegacy: boolean
  sawV3Like: boolean
  sawGeneric: boolean
  sawManifest: boolean
  anonCounter: number
  skippedUnknownVersion: number
}

function collectJson(
  value: unknown,
  collection: JsonCollection,
  depth = 0,
  basePath = '',
): void {
  if (depth > 6 || value == null) return
  if (Array.isArray(value)) {
    for (const item of value) collectJson(item, collection, depth + 1, basePath)
    return
  }
  if (!isRecord(value)) return

  if (Object.prototype.hasOwnProperty.call(value, 'export_format_version')) {
    const parsed = Number(value.export_format_version)
    if (!Number.isFinite(parsed)) {
      throw new ExportFormatError('manifest.json 里的 export_format_version 不是有效数字，无法识别这个导出格式。')
    }
    if (parsed !== SUPPORTED_OFFICIAL_VERSION) {
      throw new UnsupportedExportVersionError(parsed)
    }
    if (parsed === SUPPORTED_OFFICIAL_VERSION) {
      collection.manifestVersion = parsed
      collection.sawManifest = true
    }
    // A manifest has no conversation payload. If a wrapper combines a manifest
    // with more fields, the explicit keys below can still be handled.
    if (!('messages' in value) && !('mapping' in value) && !('conversations' in value)) return
  }

  if (isRecord(value.chat_session) && Array.isArray(value.chat_messages)) {
    const normalized = normalizeBrowserRecord(value)
    if (normalized) {
      collection.conversations.push(normalized)
      collection.sawGeneric = true
    }
    return
  }

  if (Array.isArray(value.messages)) {
    const looksConversation =
      'title' in value ||
      'current_message_id' in value ||
      'id' in value ||
      'pinned' in value ||
      'updated_at' in value
    if (looksConversation) {
      const source: ConversationSource = 'generic'
      const fallbackId = `__anon-session-${collection.anonCounter++}`
      const normalized = normalizeMessageArraySession(value, { idFallback: fallbackId, source })
      if (normalized) {
        collection.conversations.push(normalized)
        collection.sawV3Like = true
      }
      return
    }
  }

  if (isRecord(value.mapping)) {
    const fallbackId = `__anon-legacy-${collection.anonCounter++}`
    const normalized = normalizeLegacyMapping(value, { idFallback: fallbackId, source: 'legacy' })
    if (normalized) {
      collection.conversations.push(normalized)
      collection.sawLegacy = true
    }
    return
  }

  if (Array.isArray(value.conversations)) {
    for (const item of value.conversations) collectJson(item, collection, depth + 1, basePath)
    return
  }
  if (Array.isArray(value.records)) {
    for (const item of value.records) collectJson(item, collection, depth + 1, basePath)
    return
  }
  if (Array.isArray(value.data)) {
    for (const item of value.data) collectJson(item, collection, depth + 1, basePath)
    return
  }
  if (isRecord(value.data)) {
    if (isRecord(value.data.chat_session) && Array.isArray(value.data.chat_messages)) {
      const normalized = normalizeBrowserRecord(value.data)
      if (normalized) {
        collection.conversations.push(normalized)
        collection.sawGeneric = true
      }
      return
    }
    if (Array.isArray(value.data.messages) && 'id' in value.data) {
      const fallbackId = `__anon-session-${collection.anonCounter++}`
      const normalized = normalizeMessageArraySession(value.data, {
        idFallback: fallbackId,
        source: 'generic',
      })
      if (normalized) {
        collection.conversations.push(normalized)
        collection.sawV3Like = true
      }
      return
    }
    collectJson(value.data, collection, depth + 1, basePath)
    return
  }

  // Wrapper objects that also carry metadata: recurse only through known data keys.
  for (const key of ['conversations', 'records', 'sessions', 'items']) {
    if (isRecord(value[key]) || Array.isArray(value[key])) {
      collectJson(value[key], collection, depth + 1, basePath)
    }
  }
}

function dedupeConversations(
  conversations: NormalizedConversation[],
  warnings: string[],
): NormalizedConversation[] {
  const byId = new Map<string, number>()
  const result: NormalizedConversation[] = []
  let duplicates = 0
  for (const conversation of conversations) {
    const dedupeKey = conversation.id.startsWith('__anon-') ? null : conversation.id
    if (dedupeKey == null) {
      result.push(conversation)
      continue
    }
    const existingIndex = byId.get(dedupeKey)
    if (existingIndex === undefined) {
      byId.set(dedupeKey, result.length)
      result.push(conversation)
      continue
    }
    duplicates += 1
    if (conversation.messages.length > result[existingIndex].messages.length) {
      result[existingIndex] = conversation
    }
  }
  if (duplicates > 0) warnings.push(`发现 ${duplicates} 个重复会话，已按消息更多的版本保留。`)
  return result
}

function describeFormat(collection: JsonCollection, manifestVersion: number | null): string {
  const parts: string[] = []
  if (manifestVersion === SUPPORTED_OFFICIAL_VERSION) parts.push('官方导出 v3')
  if (collection.sawLegacy) parts.push('旧版导出')
  if (manifestVersion == null && collection.sawV3Like && parts.length === 0) parts.push('v3 结构')
  if (collection.sawGeneric) parts.push('通用记录')
  return parts.length > 0 ? `DeepSeek ${parts.join(' + ')}` : 'DeepSeek 聊天记录'
}

export function parseJsonText(text: string): NormalizedExport {
  let parsed: unknown
  try {
    parsed = JSON.parse(text.replace(/^\uFEFF/, ''))
  } catch {
    throw new ExportFormatError('这个文件不是有效的 JSON，无法读取其中的对话。')
  }
  const collection: JsonCollection = {
    conversations: [],
    manifestVersion: null,
    sawLegacy: false,
    sawV3Like: false,
    sawGeneric: false,
    sawManifest: false,
    anonCounter: 0,
    skippedUnknownVersion: 0,
  }
  collectJson(parsed, collection)
  const warnings: string[] = []
  const conversations = dedupeConversations(collection.conversations, warnings)
  if (conversations.length === 0) {
    throw new ExportFormatError(
      '没有在文件中认出 DeepSeek 对话。请确认选择的是“导出所有历史对话”得到的 ZIP，或其中的 conversations.json / chat_sessions 会话文件。',
    )
  }
  return {
    formatLabel: describeFormat(collection, collection.manifestVersion),
    manifestVersion: collection.manifestVersion,
    nickname: null,
    conversations,
    warnings,
  }
}

function basename(path: string): string {
  return path.replaceAll('\\', '/').split('/').pop() ?? path
}

function isMetadataFile(path: string): boolean {
  const base = basename(path).toLowerCase()
  return base === 'user.json' || base === 'manifest.json' || base === 'chat_session_index.json'
}

const NICKNAME_MAX_CHARS = 32

function cleanNickname(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const cleaned = value
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  if (!cleaned) return null
  const chars = Array.from(cleaned)
  return chars.length > NICKNAME_MAX_CHARS ? chars.slice(0, NICKNAME_MAX_CHARS).join('') : cleaned
}

/**
 * Reads only the display nickname from user.json (oauth_profiles[].profile_json.name).
 * Email, phone, user id and other account fields are deliberately never copied out.
 */
function extractNickname(userRaw: unknown): string | null {
  if (!isRecord(userRaw)) return null
  const profiles = Array.isArray(userRaw.oauth_profiles) ? userRaw.oauth_profiles : []
  for (const profile of profiles) {
    if (!isRecord(profile)) continue
    let details: unknown = profile.profile_json
    if (typeof details === 'string') {
      try {
        details = JSON.parse(details)
      } catch {
        continue
      }
    }
    if (!isRecord(details)) continue
    const nickname = cleanNickname(details.name)
    if (nickname) return nickname
  }
  return null
}

function isAttachmentPath(path: string): boolean {
  const normalized = path.replaceAll('\\', '/')
  return normalized.split('/').some((segment) => segment.endsWith('_files'))
}

function isDirectSessionPath(path: string): boolean {
  const normalized = path.replaceAll('\\', '/')
  return /(^|\/)chat_sessions\/[^/]+\.json$/i.test(normalized) && !isAttachmentPath(normalized)
}

function yieldToMain(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0))
}

export interface ZipParseOptions {
  onProgress?: ProgressHandler
}

export async function parseZipBytes(
  bytes: Uint8Array | ArrayBuffer,
  options: ZipParseOptions = {},
): Promise<NormalizedExport> {
  const progress = options.onProgress
  if (bytes.byteLength > MAX_INPUT_BYTES) {
    throw new ExportFormatError('这个文件超过 1 GB。请先在电脑浏览器中下载导出包，再尝试用内存更充裕的设备打开。')
  }
  let zip: JSZip
  try {
    zip = await JSZip.loadAsync(bytes, { checkCRC32: false })
  } catch {
    throw new ExportFormatError('无法打开这个压缩包。它可能已损坏、已加密，或者并不是 DeepSeek 导出的 ZIP 文件。')
  }
  const entries = Object.values(zip.files)
  if (entries.length > MAX_ZIP_ENTRIES) {
    throw new ExportFormatError('这个压缩包内的文件数量异常多。为保护浏览器内存，已停止解析。')
  }

  const manifestEntries = entries.filter(
    (entry) => !entry.dir && basename(entry.name).toLowerCase() === 'manifest.json',
  )
  let manifestVersion: number | null = null
  if (manifestEntries.length > 0) {
    try {
      const manifestRaw = await manifestEntries[0].async('string')
      const manifest: unknown = JSON.parse(manifestRaw.replace(/^\uFEFF/, ''))
      if (isRecord(manifest) && Object.prototype.hasOwnProperty.call(manifest, 'export_format_version')) {
        const version = Number(manifest.export_format_version)
        if (!Number.isFinite(version)) {
          throw new ExportFormatError('manifest.json 里的 export_format_version 不是有效数字，无法识别这个导出格式。')
        }
        if (version !== SUPPORTED_OFFICIAL_VERSION) {
          throw new UnsupportedExportVersionError(version)
        }
        manifestVersion = version
      }
    } catch (error) {
      if (error instanceof ExportFormatError) throw error
      throw new ExportFormatError('导出包的 manifest.json 无法解析，可能文件不完整。请重新导出后再试。')
    }
  }

  let nickname: string | null = null
  const userEntry = entries.find(
    (entry) =>
      !entry.dir &&
      basename(entry.name).toLowerCase() === 'user.json' &&
      !isAttachmentPath(entry.name),
  )
  if (userEntry) {
    try {
      const userRaw = await userEntry.async('string')
      nickname = extractNickname(JSON.parse(userRaw.replace(/^\uFEFF/, '')))
    } catch {
      // A broken or unexpected user.json should never block reading conversations.
      nickname = null
    }
  }

  const candidates = entries
    .filter((entry) => {
      if (entry.dir) return false
      const normalized = entry.name.replaceAll('\\', '/')
      const base = basename(normalized).toLowerCase()
      if (isMetadataFile(normalized)) return false
      if (!base.endsWith('.json') && !base.endsWith('.jsonl')) return false
      if (isAttachmentPath(normalized)) return false
      return isDirectSessionPath(normalized) || !/(^|\/)chat_sessions\//i.test(normalized)
    })
    .sort((a, b) => a.name.localeCompare(b.name))

  if (candidates.length === 0) {
    throw new ExportFormatError('ZIP 里没有找到可读取的对话 JSON。请确认这是从 DeepSeek“导出所有历史对话”下载的完整压缩包。')
  }

  const collection: JsonCollection = {
    conversations: [],
    manifestVersion,
    sawLegacy: false,
    sawV3Like: false,
    sawGeneric: false,
    sawManifest: manifestVersion != null,
    anonCounter: 0,
    skippedUnknownVersion: 0,
  }
  let failedFiles = 0

  for (let index = 0; index < candidates.length; index += 1) {
    const entry = candidates[index]
    try {
      const content = await entry.async('string')
      const normalizedPath = entry.name.replaceAll('\\', '/')
      if (normalizedPath.toLowerCase().endsWith('.jsonl')) {
        let lineNo = 0
        for (const line of content.split(/\r?\n/)) {
          lineNo += 1
          const trimmed = line.trim()
          if (!trimmed) continue
          try {
            const value: unknown = JSON.parse(trimmed)
            const before = collection.conversations.length
            collectJson(value, collection)
            if (collection.conversations.length > before) {
              if (isDirectSessionPath(normalizedPath)) collection.sawV3Like = true
            }
          } catch (error) {
            if (error instanceof ExportFormatError) throw error
            failedFiles += 1
          }
        }
        void lineNo
      } else {
        let value: unknown
        try {
          value = JSON.parse(content.replace(/^\uFEFF/, ''))
        } catch {
          failedFiles += 1
          continue
        }
        const before = collection.conversations.length
        collectJson(value, collection)
        if (collection.conversations.length > before && isDirectSessionPath(normalizedPath)) {
          collection.sawV3Like = true
          // A standalone chat_sessions file has the v3 message shape even if the
          // manifest is absent. Keep the stronger structural label.
          if (value && isRecord(value) && Array.isArray(value.messages)) {
            const last = collection.conversations[collection.conversations.length - 1]
            if (last && last.source === 'generic') last.source = 'official-v3'
          }
        }
      }
    } catch (error) {
      if (error instanceof ExportFormatError) throw error
      failedFiles += 1
    }

    progress?.({
      step: 'unpack',
      percent: 12 + Math.round(((index + 1) / candidates.length) * 70),
      label: `正在读取对话文件 ${index + 1} / ${candidates.length}`,
    })
    if (index % 4 === 3) await yieldToMain()
  }

  const warnings: string[] = []
  if (failedFiles > 0) warnings.push(`有 ${failedFiles} 个 JSON 条目无法解析，已跳过；其余对话仍已计入。`)
  const conversations = dedupeConversations(collection.conversations, warnings)
  if (conversations.length === 0) {
    throw new ExportFormatError('压缩包里的 JSON 没有包含可识别的 DeepSeek 对话。它可能不是官方导出文件，或文件结构已经更新。')
  }
  return {
    formatLabel: describeFormat(collection, manifestVersion),
    manifestVersion,
    nickname,
    conversations,
    warnings,
  }
}

async function readBlobWithProgress(blob: Blob, onProgress?: ProgressHandler): Promise<Uint8Array> {
  const total = blob.size
  if (total === 0) return new Uint8Array()
  if (blob.stream) {
    const reader = blob.stream().getReader()
    const chunks: Uint8Array[] = []
    let received = 0
    try {
      for (;;) {
        const { value, done } = await reader.read()
        if (done) break
        if (value) {
          chunks.push(value)
          received += value.byteLength
          onProgress?.({
            step: 'read',
            percent: Math.min(12, Math.round((received / total) * 12)),
            label: '正在读取导出文件',
          })
        }
      }
    } finally {
      reader.releaseLock()
    }
    const result = new Uint8Array(received)
    let offset = 0
    for (const chunk of chunks) {
      result.set(chunk, offset)
      offset += chunk.byteLength
    }
    return result
  }
  return new Uint8Array(await blob.arrayBuffer())
}

export function looksLikeZip(bytes: Uint8Array): boolean {
  return (
    bytes.byteLength >= 4 &&
    bytes[0] === 0x50 &&
    bytes[1] === 0x4b &&
    (bytes[2] === 0x03 || bytes[2] === 0x05 || bytes[2] === 0x07)
  )
}

export async function parseImportBlob(
  blob: Blob,
  options: { onProgress?: ProgressHandler } = {},
): Promise<NormalizedExport> {
  const progress = options.onProgress
  if (blob.size === 0) throw new ExportFormatError('这个文件是空的，请重新选择 DeepSeek 导出的原始文件。')
  if (blob.size > MAX_INPUT_BYTES) {
    throw new ExportFormatError('这个文件超过 1 GB。请尝试在内存更充裕的电脑浏览器中打开，或重新导出一份完整压缩包。')
  }
  progress?.({ step: 'read', percent: 0, label: '正在读取导出文件' })
  const bytes = await readBlobWithProgress(blob, progress)
  if (looksLikeZip(bytes)) {
    return parseZipBytes(bytes, options)
  }
  let text: string
  try {
    text = new TextDecoder('utf-8', { fatal: false }).decode(bytes)
  } catch {
    throw new ExportFormatError('无法以 UTF-8 读取这个文件。请确认上传的是 DeepSeek 导出的 ZIP 或 JSON。')
  }
  if (/^\s*<!doctype html|^\s*<html/i.test(text)) {
    throw new ExportFormatError('读取到的是网页，而不是导出文件。下载链接可能已过期、需要登录，或返回了错误页面。请改用浏览器下载后的 ZIP 上传。')
  }
  progress?.({ step: 'unpack', percent: 80, label: '正在识别 JSON 对话结构' })
  return parseJsonText(text)
}
