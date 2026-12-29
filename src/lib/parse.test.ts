import { describe, expect, it } from 'vitest'
import JSZip from 'jszip'
import {
  ExportFormatError,
  UnsupportedExportVersionError,
  parseImportBlob,
  parseJsonText,
  parseZipBytes,
} from './parse'

const v3Session = {
  id: '9000000000000000001',
  title: '代码排错  记录 ',
  pinned: false,
  current_message_id: 4,
  inserted_at: '2026-01-02T15:30:00.000Z',
  updated_at: '2026-01-02T15:40:00.000Z',
  messages: [
    {
      id: 1,
      parent_id: null,
      role: 'USER',
      status: 'FINISHED',
      inserted_at: '2026-01-02T15:30:01.000Z',
      fragments: [{ type: 'REQUEST', content: '这段代码为什么报错？' }],
    },
    {
      id: 2,
      parent_id: 1,
      role: 'ASSISTANT',
      status: 'FINISHED',
      inserted_at: '2026-01-02T15:30:05.000Z',
      fragments: [
        { type: 'THINK', content: '不应该计入正文的思考片段' },
        { type: 'RESPONSE', content: '因为变量在函数外声明。\n```js\nlet x = 1\n```' },
        { type: 'TOOL_SEARCH', queries: ['secret tool query'] },
        { type: 'SEARCH', results: [{ title: '不应出现的搜索结果' }] },
      ],
    },
  ],
}

describe('parseDeepSeek export formats', () => {
  it('normalizes v3 messages and excludes thinking/tool fragments from visible text', () => {
    const result = parseJsonText(JSON.stringify(v3Session))
    expect(result.conversations).toHaveLength(1)
    const conversation = result.conversations[0]
    expect(conversation.title).toBe('代码排错 记录')
    expect(conversation.messages).toHaveLength(2)
    expect(conversation.messages[0]).toMatchObject({ role: 'user', text: '这段代码为什么报错？' })
    expect(conversation.messages[1].role).toBe('assistant')
    expect(conversation.messages[1].text).toContain('变量在函数外声明')
    expect(conversation.messages[1].text).not.toContain('不应该计入')
    expect(conversation.messages[1].text).not.toContain('secret tool query')
    expect(conversation.messages[1].text).not.toContain('不应出现的搜索结果')
    expect(conversation.messages[0].timestamp).toBe(Date.parse('2026-01-02T15:30:01.000Z'))
  })

  it('reads a v3 ZIP, skips account/index files, and ignores unsupported root metadata', async () => {
    const zip = new JSZip()
    zip.file('deepseek_data-demo/manifest.json', JSON.stringify({ export_format_version: 3 }))
    zip.file('deepseek_data-demo/user.json', JSON.stringify({ email: 'private@example.com', token: 'nope' }))
    zip.file(
      'deepseek_data-demo/chat_session_index.json',
      JSON.stringify([{ id: v3Session.id, title: v3Session.title, message_count: 2 }]),
    )
    zip.file('deepseek_data-demo/chat_sessions/9000000000000000001.json', JSON.stringify(v3Session))
    zip.file('deepseek_data-demo/chat_sessions/9000000000000000001_files/900_files_notes.txt', 'attachment')
    const bytes = await zip.generateAsync({ type: 'uint8array' })

    const stages: string[] = []
    const result = await parseZipBytes(bytes, {
      onProgress: (progress) => {
        if (stages[stages.length - 1] !== progress.step) stages.push(progress.step)
      },
    })
    expect(result.formatLabel).toBe('DeepSeek 官方导出 v3')
    expect(result.manifestVersion).toBe(3)
    expect(result.conversations).toHaveLength(1)
    expect(result.warnings).toEqual([])
    expect(stages).toContain('unpack')
    expect(JSON.stringify(result)).not.toContain('private@example.com')
    expect(JSON.stringify(result)).not.toContain('nope')
  })

  it('reads only the display nickname from user.json without keeping other account fields', async () => {
    const zip = new JSZip()
    zip.file('manifest.json', JSON.stringify({ export_format_version: 3 }))
    zip.file(
      'user.json',
      JSON.stringify({
        user_id: 'secret-user-id',
        email: 'private@example.com',
        mobile: { mobile_number: '13800000000', area_code: '+86' },
        oauth_profiles: [
          {
            provider: 'WECHAT',
            profile_json: JSON.stringify({
              name: '  aluminum  ',
              id: 'secret-openid',
              email: 'private@example.com',
            }),
          },
        ],
      }),
    )
    zip.file('chat_sessions/9000000000000000001.json', JSON.stringify(v3Session))
    const bytes = await zip.generateAsync({ type: 'uint8array' })
    const result = await parseZipBytes(bytes)
    expect(result.nickname).toBe('aluminum')
    const serialized = JSON.stringify(result)
    expect(serialized).not.toContain('private@example.com')
    expect(serialized).not.toContain('13800000000')
    expect(serialized).not.toContain('secret-user-id')
    expect(serialized).not.toContain('secret-openid')
  })

  it('still parses conversations when user.json is malformed', async () => {
    const zip = new JSZip()
    zip.file('manifest.json', JSON.stringify({ export_format_version: 3 }))
    zip.file('user.json', '{not valid json')
    zip.file('chat_sessions/9000000000000000001.json', JSON.stringify(v3Session))
    const bytes = await zip.generateAsync({ type: 'uint8array' })
    const result = await parseZipBytes(bytes)
    expect(result.nickname).toBeNull()
    expect(result.conversations).toHaveLength(1)
  })

  it('rejects an explicit, unknown export format version instead of guessing', async () => {
    expect(() => parseJsonText(JSON.stringify({ export_format_version: 4 }))).toThrow(
      UnsupportedExportVersionError,
    )
    const zip = new JSZip()
    zip.file('manifest.json', JSON.stringify({ export_format_version: 4 }))
    zip.file('chat_sessions/s1.json', JSON.stringify(v3Session))
    const bytes = await zip.generateAsync({ type: 'uint8array' })
    await expect(parseZipBytes(bytes)).rejects.toThrow(UnsupportedExportVersionError)
  })

  it('reads legacy conversations.json mapping and infers roles from fragments', () => {
    const legacy = {
      conversations: [
        {
          id: 'legacy-1',
          title: '旧版对话',
          inserted_at: '2025-05-01T02:00:00.000+08:00',
          updated_at: '2025-05-01T02:10:00.000+08:00',
          mapping: {
            root: { id: 'root', parent: null, children: ['m1'] },
            m1: {
              id: 'm1',
              parent: 'root',
              children: ['m2'],
              message: {
                model: 'deepseek-chat',
                inserted_at: '2025-05-01T02:00:01.000+08:00',
                fragments: [{ type: 'REQUEST', content: '旧版提问' }],
              },
            },
            m2: {
              id: 'm2',
              parent: 'm1',
              children: [],
              message: {
                inserted_at: '2025-05-01T02:00:05.000+08:00',
                fragments: [
                  { type: 'THINK', content: '旧版思考' },
                  { type: 'RESPONSE', content: '旧版回答' },
                ],
              },
            },
          },
        },
      ],
    }
    const result = parseJsonText(JSON.stringify(legacy))
    expect(result.formatLabel).toBe('DeepSeek 旧版导出')
    expect(result.conversations).toHaveLength(1)
    expect(result.conversations[0].messages.map((message) => message.role)).toEqual([
      'user',
      'assistant',
    ])
    expect(result.conversations[0].messages[1].text).toBe('旧版回答')
    expect(result.conversations[0].messages[1].text).not.toContain('旧版思考')
  })

  it('accepts common wrappers and de-duplicates the same session id', () => {
    const one = { ...v3Session, id: 'same-id' }
    const longer = {
      ...one,
      messages: [
        ...one.messages,
        {
          id: 3,
          parent_id: 2,
          role: 'USER',
          inserted_at: '2026-01-02T15:31:00.000Z',
          fragments: [{ type: 'REQUEST', content: '再补一句' }],
        },
      ],
    }
    const result = parseJsonText(JSON.stringify({ records: [[one], longer] }))
    expect(result.conversations).toHaveLength(1)
    expect(result.conversations[0].messages).toHaveLength(3)
    expect(result.warnings.join(' ')).toContain('重复会话')
  })

  it('recognizes a browser record shape without requiring asset file bodies', () => {
    const record = {
      data: {
        chat_session: { id: 'browser-1', title: '浏览器记录', updated_at: '2026-03-01T10:00:00.000Z' },
        chat_messages: [
          {
            message_id: 1,
            parent_id: null,
            role: 'USER',
            inserted_at: '2026-03-01T09:59:00.000Z',
            fragments: [{ type: 'REQUEST', content: '你好' }],
          },
          {
            message_id: 2,
            parent_id: 1,
            role: 'ASSISTANT',
            inserted_at: '2026-03-01T10:00:00.000Z',
            fragments: [{ type: 'RESPONSE', content: '你好，有什么可以帮你？' }],
          },
        ],
      },
    }
    const result = parseJsonText(JSON.stringify(record))
    expect(result.conversations).toHaveLength(1)
    expect(result.conversations[0].messages).toHaveLength(2)
    expect(result.formatLabel).toContain('通用记录')
  })

  it('turns an HTML login response into a helpful format error', async () => {
    const html = new Blob(['<!doctype html><html><body>Please sign in</body></html>'], {
      type: 'text/html',
    })
    await expect(parseImportBlob(html)).rejects.toThrow(ExportFormatError)
    await expect(parseImportBlob(html)).rejects.toThrow('读取到的是网页')
  })
})
