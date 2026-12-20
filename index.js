/**
 * Host half of dsh-kimi-workspace.
 *
 * A Kimi (Moonshot) workspace page in the DSH left Sidebar. This half owns the
 * Kimi API key, conversation storage, and four collaboration paths: an HTTP
 * surface for the browser page, a `kimi_ask` model tool, a session context
 * reader, and a handoff that queues a Kimi answer as the next user turn of the
 * live DSH agent.
 *
 * Data lives in `$DSH_HOME/kimi-workspace/state.json`; nothing else is written.
 */
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { randomUUID } from 'node:crypto'

const PREFIX = '/kimi-workspace'
const DEFAULT_BASE_URL = 'https://api.moonshot.cn/v1'
const DEFAULT_MODEL = 'kimi-k3.1-pro'
const MAX_CONVERSATIONS = 60
const MAX_MESSAGES = 240
const MAX_TEXT = 60_000
const MAX_UPLOAD_BYTES = 40 * 1024 * 1024
const MAX_EXTRACT_CHARS = 120_000
const MAX_ATTACHMENTS = 8
const MAX_UPLOADS_KEPT = 40
const MAX_CONTEXT_DOCS = 4
const MAX_CONTEXT_DOCS_CHARS = 160_000
const IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/bmp', 'image/heic', 'image/heif'])
const IMAGE_EXTENSIONS = /\.(png|jpe?g|gif|webp|bmp|heic|heif)$/i
const TEXT_EXTENSIONS = /\.(txt|md|markdown|csv|tsv|json|jsonl|log|yaml|yml|ini|conf|toml|xml|html?|css|js|mjs|cjs|ts|tsx|jsx|py|go|rs|h|hh|hpp|c|cc|cpp|cxx|cs|java|kt|kts|swift|rb|php|sh|bash|zsh|ps1|bat|cmd|sql|vue|svelte|lua|r|dart|scala|groovy|gradle|properties|env|gitignore)$/i
const DOC_EXTENSIONS = /\.(pdf|docx?|xlsx?|pptx?|dot|epub|mobi)$/i
const MODELS_TTL_MS = 10 * 60 * 1000

/** Catalog shown before the first successful `/models` read. */
const FALLBACK_MODELS = [
  { id: 'kimi-k3.1-pro', name: 'Kimi K3.1 Pro' },
  { id: 'kimi-k3', name: 'Kimi K3' },
  { id: 'kimi-k3.1-pro-highspeed', name: 'Kimi K3.1 Pro Highspeed' },
  { id: 'moonshot-v1-128k', name: 'Moonshot v1 128k' },
  { id: 'moonshot-v1-32k', name: 'Moonshot v1 32k' },
  { id: 'moonshot-v1-8k', name: 'Moonshot v1 8k' },
]

/** Collaboration thread that records every tool-initiated exchange. */
const COLLAB_TITLE = '与 DSH 协作'

const PERSONA = [
  '你是 Kimi，正在 DeepSeek Harness 左侧边栏的「Kimi 工作区」里与用户对话。',
  '用户同时在另一个面板使用 DeepSeek 智能体：它可以把你的回答一键接管继续执行，也可以向你提问。',
  '回答使用与用户相同的语言，直接、具体、可执行；涉及代码时给出可直接运行的完整片段。',
  '如果这次回答需要交给智能体执行，请在末尾用「交给智能体：」开头，列出明确的执行步骤。',
].join('\n')

export const inject = ['webServer']

/**
 * Mount the workspace routes and the `kimi_ask` tool.
 * @param ctx - host plugin context.
 * @param config - optional row config: `apiKey`, `baseURL`, `model`, `systemPrompt`.
 */
export function apply(ctx, config = {}) {
  const cfg = typeof config === 'object' && config !== null ? config : {}
  const home = process.env.DSH_HOME || path.join(os.homedir(), '.dsh')
  const dataDir = path.join(home, 'kimi-workspace')
  const stateFile = path.join(dataDir, 'state.json')

  const state = loadState()
  /** Last `/models` answer, keyed by endpoint + key so a key change refreshes. */
  let modelsCache = { at: 0, key: '', models: [], error: '' }
  /** Files uploaded from the composer, keyed by a short-lived upload id. */
  const uploads = new Map()

  /** Resolve the effective API key: row config, launch environment, then saved key. */
  function apiKey() {
    const fromConfig = typeof cfg.apiKey === 'string' ? cfg.apiKey.trim() : ''
    if (fromConfig !== '') return fromConfig
    for (const name of ['KIMI_API_KEY', 'MOONSHOT_API_KEY']) {
      const value = process.env[name]
      if (typeof value === 'string' && value.trim() !== '') return value.trim()
    }
    return typeof state.apiKey === 'string' ? state.apiKey : ''
  }

  /** Resolve the chat base URL without a trailing slash. */
  function baseURL() {
    const raw = (typeof cfg.baseURL === 'string' && cfg.baseURL.trim() !== ''
      ? cfg.baseURL
      : typeof state.baseURL === 'string' && state.baseURL.trim() !== ''
        ? state.baseURL
        : process.env.KIMI_BASE_URL || DEFAULT_BASE_URL).trim()
    return raw.replace(/\/+$/, '')
  }

  /** Resolve the selected model id, corrected to one the account actually serves. */
  function modelId() {
    const fromConfig = typeof cfg.model === 'string' ? cfg.model.trim() : ''
    const selected = fromConfig !== ''
      ? fromConfig
      : typeof state.model === 'string' && state.model.trim() !== ''
        ? state.model
        : DEFAULT_MODEL
    // A saved default can be retired by the provider; prefer a model the
    // remote catalog still advertises so chat and kimi_ask do not fail.
    const cacheKey = `${baseURL()}|${apiKey()}`
    if (modelsCache.key === cacheKey && modelsCache.models.length > 0
      && !modelsCache.models.some(entry => entry.id === selected)) {
      return modelsCache.models[0].id
    }
    return selected
  }

  /** Whether a key exists at all; never leaks the value. */
  function configured() {
    return apiKey() !== ''
  }

  function loadState() {
    try {
      const parsed = JSON.parse(fs.readFileSync(stateFile, 'utf8'))
      return {
        version: 1,
        apiKey: typeof parsed.apiKey === 'string' ? parsed.apiKey : '',
        baseURL: typeof parsed.baseURL === 'string' ? parsed.baseURL : '',
        model: typeof parsed.model === 'string' ? parsed.model : '',
        useContext: parsed.useContext === true,
        activeId: typeof parsed.activeId === 'string' ? parsed.activeId : '',
        conversations: Array.isArray(parsed.conversations) ? parsed.conversations.map(normalizeConversation).filter(Boolean) : [],
      }
    } catch {
      return { version: 1, apiKey: '', baseURL: '', model: '', useContext: true, activeId: '', conversations: [] }
    }
  }

  function save() {
    try {
      fs.mkdirSync(dataDir, { recursive: true })
      const tmp = `${stateFile}.${process.pid}.tmp`
      fs.writeFileSync(tmp, JSON.stringify(state, null, 2), 'utf8')
      fs.renameSync(tmp, stateFile)
      try {
        fs.chmodSync(stateFile, 0o600)
      } catch {
        /* Windows ignores the mode; the file is still inside the user profile */
      }
    } catch (error) {
      console.error('[kimi-workspace] cannot persist state:', error)
    }
  }

  function normalizeConversation(value) {
    if (typeof value !== 'object' || value === null || typeof value.id !== 'string') return undefined
    const messages = Array.isArray(value.messages)
      ? value.messages.filter(message => typeof message === 'object' && message !== null
        && typeof message.text === 'string' && (message.role === 'user' || message.role === 'assistant' || message.role === 'note'))
        .map(message => ({
          id: typeof message.id === 'string' ? message.id : randomUUID(),
          role: message.role,
          text: message.text.slice(0, MAX_TEXT),
          at: typeof message.at === 'number' ? message.at : Date.now(),
          model: typeof message.model === 'string' ? message.model : '',
          source: typeof message.source === 'string' ? message.source : '',
          error: message.error === true,
          attachments: normalizeAttachments(message.attachments),
        }))
        .slice(-MAX_MESSAGES)
      : []
    return {
      id: value.id,
      title: typeof value.title === 'string' && value.title.trim() !== '' ? value.title.slice(0, 80) : '新对话',
      createdAt: typeof value.createdAt === 'number' ? value.createdAt : Date.now(),
      updatedAt: typeof value.updatedAt === 'number' ? value.updatedAt : Date.now(),
      messages,
    }
  }

  /** Summaries for the sidebar; message bodies stay out of every list response. */
  function summaries() {
    return state.conversations
      .slice()
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .map(conversation => ({
        id: conversation.id,
        title: conversation.title,
        updatedAt: conversation.updatedAt,
        messageCount: conversation.messages.length,
        preview: previewOf(conversation),
      }))
  }

  function previewOf(conversation) {
    for (let index = conversation.messages.length - 1; index >= 0; index -= 1) {
      const message = conversation.messages[index]
      if (message.role === 'note') continue
      if (message.text.trim() !== '') return message.text.replace(/\s+/g, ' ').slice(0, 80)
      if (Array.isArray(message.attachments) && message.attachments.length > 0) {
        return `[文件] ${message.attachments.map(attachment => attachment.name).join('、')}`.slice(0, 80)
      }
      return ''
    }
    return ''
  }

  function findConversation(id) {
    return state.conversations.find(conversation => conversation.id === id)
  }

  function createConversation(title = '新对话') {
    const now = Date.now()
    const conversation = {
      id: `kimi-${randomUUID()}`,
      title: title.slice(0, 80) || '新对话',
      createdAt: now,
      updatedAt: now,
      messages: [],
    }
    state.conversations.unshift(conversation)
    if (state.conversations.length > MAX_CONVERSATIONS) state.conversations.length = MAX_CONVERSATIONS
    if (state.activeId === '') state.activeId = conversation.id
    save()
    return conversation
  }

  function appendMessage(conversation, message) {
    conversation.messages.push({
      id: `msg-${randomUUID()}`,
      role: message.role,
      text: message.text.slice(0, MAX_TEXT),
      at: Date.now(),
      model: message.model || '',
      source: message.source || '',
      error: message.error === true,
      attachments: normalizeAttachments(message.attachments),
    })
    if (conversation.messages.length > MAX_MESSAGES) {
      conversation.messages.splice(0, conversation.messages.length - MAX_MESSAGES)
    }
    if (conversation.title === '新对话' && message.role === 'user') {
      const firstFile = Array.isArray(message.attachments) && message.attachments.length > 0 ? message.attachments[0].name : ''
      const title = (message.text.replace(/\s+/g, ' ').trim() || firstFile).slice(0, 32)
      if (title !== '') conversation.title = title
    }
    conversation.updatedAt = Date.now()
  }

  /**
   * Latest text of one DSH session as context for Kimi. Live sessions come
   * from the in-memory store; archived or unopened sessions are read from the
   * session-query corpus (persisted logs) instead.
   */
  async function sessionBrief(sessionId, limit = 16) {
    const lines = []
    const push = (role, content) => {
      const raw = contentText(content)
      // Harness reminders are UI metadata, not conversation: keep them out of the prompt.
      const text = raw.replace(/<system-reminder>[\s\S]*?<\/system-reminder>/g, '').trim()
      if (text === '') return
      lines.push(`${role === 'user' ? '用户' : '助手'}：${text.slice(0, 1400)}`)
    }
    const live = ctx.get('sessions')?.get?.(sessionId)
    if (live !== undefined && live !== null) {
      try {
        for (const message of live.deriveMessages()) {
          if (message.role === 'user' || message.role === 'assistant') push(message.role, message.content)
        }
      } catch {
        /* fall through to the query service */
      }
    }
    if (lines.length === 0) {
      const query = ctx.get('sessionQuery')
      if (query !== undefined && typeof query.readSurface === 'function') {
        try {
          const surface = await query.readSurface(sessionId)
          for (const event of surface.events ?? []) {
            if (event.type === 'user/message') push('user', event.data?.content)
            else if (event.type === 'assistant/message') push('assistant', event.data?.message?.content)
          }
        } catch {
          /* an unknown or unreadable session yields an empty brief */
        }
      }
    }
    const tail = lines.slice(-limit)
    return { text: tail.join('\n\n').slice(0, 14000), count: tail.length }
  }

  /** Read log-backed titles for the given sessions; titles are cosmetic. */
  async function sessionTitles(ids) {
    const titles = new Map()
    const query = ctx.get('sessionQuery')
    if (query === undefined || typeof query.readTitleSnapshots !== 'function' || ids.length === 0) return titles
    try {
      const results = await query.readTitleSnapshots(ids)
      for (const result of results) {
        if (result?.status === 'fulfilled' && result.value?.title?.title) {
          titles.set(result.sessionId, result.value.title.title)
        }
      }
    } catch {
      /* a missing title only degrades the picker label */
    }
    return titles
  }

  function contentText(content) {
    if (!Array.isArray(content)) return ''
    return content
      .filter(block => block !== null && typeof block === 'object' && block.type === 'text' && typeof block.text === 'string')
      .map(block => block.text)
      .join('\n')
      .trim()
  }

  //#region attachments

  /** Keep only well-formed attachment descriptors stored on a message. */
  function normalizeAttachments(raw) {
    if (!Array.isArray(raw)) return []
    const out = []
    for (const item of raw.slice(0, MAX_ATTACHMENTS)) {
      if (typeof item !== 'object' || item === null) continue
      if (item.kind !== 'image' && item.kind !== 'doc') continue
      if (typeof item.name !== 'string' || item.name === '') continue
      const record = {
        id: typeof item.id === 'string' ? item.id : `att-${randomUUID()}`,
        name: item.name.slice(0, 200),
        mime: typeof item.mime === 'string' ? item.mime.slice(0, 100) : '',
        size: typeof item.size === 'number' && Number.isFinite(item.size) ? item.size : 0,
        kind: item.kind,
      }
      if (record.kind === 'image') {
        if (typeof item.fileId !== 'string' || item.fileId === '') continue
        record.fileId = item.fileId
      } else {
        record.text = typeof item.text === 'string' ? item.text.slice(0, MAX_EXTRACT_CHARS) : ''
        record.chars = record.text.length
        record.truncated = item.truncated === true
      }
      out.push(record)
    }
    return out
  }

  /** Client-facing descriptor: never ship extracted document text to the browser. */
  function publicAttachment(attachment) {
    const { text: _text, fileId: _fileId, ...rest } = attachment
    return rest
  }

  /** Conversation payload for the browser: attachment text stays on the Host. */
  function publicConversation(conversation) {
    return {
      ...conversation,
      messages: conversation.messages.map(message => ({
        ...message,
        attachments: (message.attachments ?? []).map(publicAttachment),
      })),
    }
  }

  function recordUpload(attachment) {
    uploads.set(attachment.uploadId, attachment)
    while (uploads.size > MAX_UPLOADS_KEPT) {
      const oldest = uploads.keys().next().value
      if (oldest === undefined) break
      uploads.delete(oldest)
    }
  }

  /** Upload one file to the Moonshot Files API and return its file id. */
  async function uploadKimiFile(key, bytes, name, mime, purpose) {
    const form = new FormData()
    form.append('purpose', purpose)
    form.append('file', new Blob([bytes], { type: mime || 'application/octet-stream' }), name)
    const response = await fetch(`${baseURL()}/files`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}` },
      body: form,
      signal: AbortSignal.timeout(120_000),
    })
    const payload = await response.json().catch(() => null)
    if (!response.ok) throw new Error(providerError(payload, response.status))
    const id = payload !== null && typeof payload === 'object' && typeof payload.id === 'string' ? payload.id : ''
    if (id === '') throw new Error('Kimi 文件上传没有返回文件 ID')
    return id
  }

  /** Moonshot returns `{ content: "..." }` JSON for extracted documents; accept plain text too. */
  function extractedText(raw) {
    try {
      const payload = JSON.parse(raw)
      if (payload !== null && typeof payload === 'object' && typeof payload.content === 'string') return payload.content
    } catch {
      /* plain text response */
    }
    return raw
  }

  function clampExtracted(text) {
    return {
      text: text.slice(0, MAX_EXTRACT_CHARS),
      chars: Math.min(text.length, MAX_EXTRACT_CHARS),
      truncated: text.length > MAX_EXTRACT_CHARS,
    }
  }

  /** Handle a multipart file upload from the composer, then convert it for Kimi. */
  async function handleUpload(req, res) {
    const key = apiKey()
    if (key === '') return sendJson(res, 409, { error: 'missing-api-key', message: '尚未配置 Kimi API Key' })
    const contentType = typeof req.headers['content-type'] === 'string' ? req.headers['content-type'] : ''
    if (!contentType.toLowerCase().startsWith('multipart/form-data')) {
      return sendJson(res, 400, { error: 'bad-request', message: '上传必须使用 multipart/form-data' })
    }
    const raw = await readBuffer(req, MAX_UPLOAD_BYTES + 2 * 1024 * 1024)
    if (raw === null) {
      return sendJson(res, 413, { error: 'too-large', message: `文件太大，单个文件上限 ${Math.round(MAX_UPLOAD_BYTES / 1024 / 1024)} MB` })
    }
    let form
    try {
      form = await new Request('http://kimi.local/upload', {
        method: 'POST',
        headers: { 'content-type': contentType },
        body: raw,
      }).formData()
    } catch {
      return sendJson(res, 400, { error: 'bad-form', message: '无法解析上传内容' })
    }
    const file = form.get('file')
    if (file === null || file === undefined || typeof file === 'string') {
      return sendJson(res, 400, { error: 'no-file', message: '没有收到文件' })
    }
    const bytes = Buffer.from(await file.arrayBuffer())
    const name = typeof file.name === 'string' && file.name.trim() !== '' ? file.name.trim() : 'file'
    const mime = typeof file.type === 'string' ? file.type : ''
    const size = bytes.length
    if (size === 0) return sendJson(res, 400, { error: 'empty-file', message: '文件是空的' })
    if (size > MAX_UPLOAD_BYTES) {
      return sendJson(res, 413, { error: 'too-large', message: `文件太大，单个文件上限 ${Math.round(MAX_UPLOAD_BYTES / 1024 / 1024)} MB` })
    }

    const uploadId = `up-${randomUUID()}`
    try {
      if (IMAGE_MIMES.has(mime) || IMAGE_EXTENSIONS.test(name)) {
        const fileId = await uploadKimiFile(key, bytes, name, mime, 'image')
        const attachment = { uploadId, name, mime, size, kind: 'image', fileId }
        recordUpload(attachment)
        return sendJson(res, 200, { ok: true, attachment: publicAttachment(attachment) })
      }
      // Text and code files are read locally: free, instant, no provider quota.
      if (TEXT_EXTENSIONS.test(name) || mime.startsWith('text/') || mime === 'application/json') {
        const clamped = clampExtracted(bytes.toString('utf8'))
        const attachment = { uploadId, name, mime, size, kind: 'doc', ...clamped }
        recordUpload(attachment)
        return sendJson(res, 200, { ok: true, attachment: publicAttachment(attachment) })
      }
      if (!DOC_EXTENSIONS.test(name)) {
        return sendJson(res, 415, {
          error: 'unsupported-type',
          message: `暂不支持这个文件类型：${name}。支持图片、文本/代码文件，以及 PDF / Word / Excel / PPT / EPUB 等文档。`,
        })
      }
      // Binary documents go through Moonshot file-extract, then the extracted Markdown is kept locally.
      const fileId = await uploadKimiFile(key, bytes, name, mime, 'file-extract')
      let extracted = ''
      try {
        const contentResponse = await fetch(`${baseURL()}/files/${encodeURIComponent(fileId)}/content`, {
          headers: { Authorization: `Bearer ${key}` },
          signal: AbortSignal.timeout(120_000),
        })
        const rawContent = await contentResponse.text()
        if (!contentResponse.ok) {
          let detail = rawContent
          try {
            detail = providerError(JSON.parse(rawContent), contentResponse.status)
          } catch {
            /* keep the raw body */
          }
          throw new Error(detail || `文件解析失败（HTTP ${contentResponse.status}）`)
        }
        extracted = extractedText(rawContent)
      } finally {
        // The extracted text is enough for later turns; release the uploaded copy.
        try {
          await fetch(`${baseURL()}/files/${encodeURIComponent(fileId)}`, {
            method: 'DELETE',
            headers: { Authorization: `Bearer ${key}` },
            signal: AbortSignal.timeout(20_000),
          })
        } catch {
          /* best-effort cleanup */
        }
      }
      if (extracted.trim() === '') throw new Error('Kimi 没有从该文件中提取到文本')
      const clamped = clampExtracted(extracted)
      const attachment = { uploadId, name, mime, size, kind: 'doc', ...clamped }
      recordUpload(attachment)
      return sendJson(res, 200, { ok: true, attachment: publicAttachment(attachment) })
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      return sendJson(res, 502, { error: 'upload-failed', message })
    }
  }

  //#endregion

  /** Hand a Kimi answer to the live DSH agent as its next user turn. */
  async function handoff(sessionId, text) {
    const agents = ctx.get('agents')
    const agent = agents?.get?.(sessionId)
    if (agent === undefined || agent === null || typeof agent.followup !== 'function') {
      return { ok: false, error: '当前 DSH 会话没有运行中的智能体，请先在 DSH 主界面打开该会话。' }
    }
    try {
      // `followup` takes a complete identified UserMessage; the Chat projection
      // reads its id and source, so a bare { content, source } would log a
      // malformed row. The click is the user's own action, hence source 'user'.
      await agent.followup({
        id: randomUUID(),
        role: 'user',
        content: [{ type: 'text', text }],
        source: { kind: 'user' },
      })
      return { ok: true }
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : String(error) }
    }
  }

  /** Compose the chat request body with an optional DSH session context block. */
  function buildMessages(conversation, contextText) {
    const messages = []
    let system = typeof cfg.systemPrompt === 'string' && cfg.systemPrompt.trim() !== ''
      ? cfg.systemPrompt
      : PERSONA
    if (contextText !== '') {
      system += `\n\n以下是用户当前 DeepSeek Harness 会话的最近记录，仅供参考，不必逐字复述：\n\n${contextText}`
    }
    messages.push({ role: 'system', content: system })

    // Document attachments become system messages, one per file, as Moonshot
    // recommends. Only recent messages keep carrying their extracted text.
    let docBudget = MAX_CONTEXT_DOCS_CHARS
    let docCount = 0
    const recent = conversation.messages.slice(-8)
    for (const message of recent) {
      if (message.role !== 'user' || !Array.isArray(message.attachments)) continue
      for (const attachment of message.attachments) {
        if (attachment.kind !== 'doc') continue
        const text = typeof attachment.text === 'string' ? attachment.text : ''
        if (text === '' || docCount >= MAX_CONTEXT_DOCS || docBudget <= 0) continue
        const slice = text.slice(0, docBudget)
        docBudget -= slice.length
        docCount += 1
        messages.push({
          role: 'system',
          content: `以下是用户上传的文件《${attachment.name}》的内容${attachment.truncated === true ? '（已截断）' : ''}：\n\n${slice}`,
        })
      }
    }

    for (const message of conversation.messages.slice(-24)) {
      if (message.role !== 'user' && message.role !== 'assistant') continue
      const images = message.role === 'user' && Array.isArray(message.attachments)
        ? message.attachments.filter(attachment => attachment.kind === 'image' && typeof attachment.fileId === 'string')
        : []
      if (images.length > 0) {
        const parts = images.map(attachment => ({
          type: 'image_url',
          image_url: { url: `ms://${attachment.fileId}` },
        }))
        if (message.text.trim() !== '') parts.push({ type: 'text', text: message.text })
        messages.push({ role: 'user', content: parts })
      } else {
        messages.push({ role: message.role, content: message.text })
      }
    }
    return messages
  }

  function requestBody(model, messages, stream) {
    const body = { model, messages, stream }
    if (typeof cfg.temperature === 'number') body.temperature = cfg.temperature
    if (typeof cfg.maxTokens === 'number') body.max_tokens = cfg.maxTokens
    return body
  }

  async function readModels(force = false, keyOverride = '') {
    const key = keyOverride !== '' ? keyOverride : apiKey()
    if (key === '') return { models: FALLBACK_MODELS.slice(), source: 'fallback', error: '尚未配置 Kimi API Key' }
    const cacheKey = `${baseURL()}|${key}`
    if (!force && modelsCache.key === cacheKey && Date.now() - modelsCache.at < MODELS_TTL_MS
      && (modelsCache.models.length > 0 || modelsCache.error !== '')) {
      return {
        models: modelsCache.models,
        source: modelsCache.models.length > 0 ? 'remote' : 'fallback',
        error: modelsCache.error,
      }
    }
    try {
      const response = await fetch(`${baseURL()}/models`, {
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(15_000),
      })
      const payload = await response.json().catch(() => null)
      if (!response.ok) throw new Error(providerError(payload, response.status))
      const rows = Array.isArray(payload?.data) ? payload.data : []
      const models = rows
        .filter(row => row !== null && typeof row === 'object' && typeof row.id === 'string')
        .map(row => ({ id: row.id, name: typeof row.name === 'string' && row.name !== '' ? row.name : row.id }))
      if (models.length === 0) throw new Error('Kimi 没有返回任何可用模型')
      modelsCache = { at: Date.now(), key: cacheKey, models, error: '' }
      return { models, source: 'remote', error: '' }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      modelsCache = { at: Date.now(), key: cacheKey, models: [], error: message }
      return { models: FALLBACK_MODELS.slice(), source: 'fallback', error: message }
    }
  }

  /** Models known without any network wait, for fast state reads. */
  function cachedModels() {
    const key = apiKey()
    if (key === '') return { models: FALLBACK_MODELS.slice(), source: 'fallback', error: '尚未配置 Kimi API Key' }
    const cacheKey = `${baseURL()}|${key}`
    if (modelsCache.key === cacheKey) {
      return {
        models: modelsCache.models.length > 0 ? modelsCache.models : FALLBACK_MODELS.slice(),
        source: modelsCache.models.length > 0 ? 'remote' : 'fallback',
        error: modelsCache.error,
      }
    }
    return { models: FALLBACK_MODELS.slice(), source: 'fallback', error: '正在读取模型列表…' }
  }

  let modelsLoading = false

  /** Refresh the model catalogue in the background when it is unknown or stale. */
  function ensureModels() {
    if (modelsLoading === true) return
    const key = apiKey()
    if (key === '') return
    const cacheKey = `${baseURL()}|${key}`
    if (modelsCache.key === cacheKey && Date.now() - modelsCache.at < MODELS_TTL_MS) return
    modelsLoading = true
    readModels(true).finally(() => { modelsLoading = false })
  }

  function providerError(payload, status) {
    const message = payload && typeof payload === 'object'
      ? payload.error?.message ?? payload.message ?? ''
      : ''
    return message === '' ? `Kimi 接口返回 HTTP ${status}` : String(message)
  }

  async function complete({ messages, model, signal }) {
    const key = apiKey()
    if (key === '') throw new Error('尚未配置 Kimi API Key，请在工作区右上角设置里填写。')
    const response = await fetch(`${baseURL()}/chat/completions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(requestBody(model, messages, false)),
      signal,
    })
    const payload = await response.json().catch(() => null)
    if (!response.ok) throw new Error(providerError(payload, response.status))
    const text = payload?.choices?.[0]?.message?.content
    if (typeof text !== 'string') throw new Error('Kimi 返回了无法识别的响应')
    return { text, usage: payload?.usage }
  }

  /**
   * Append one tool exchange to the shared collaboration conversation so the
   * desktop window shows what the DSH agent asked and what Kimi answered.
   */
  function recordCollab({ question, answer, model, sessionId, error }) {
    let conversation = state.conversations.find(entry => entry.title === COLLAB_TITLE)
    if (conversation === undefined) conversation = createConversation(COLLAB_TITLE)
    appendMessage(conversation, {
      role: 'user',
      text: `【DSH 智能体提问${sessionId ? ` · ${sessionId.slice(-6)}` : ''}】\n${question}`,
      source: 'dsh-tool',
    })
    appendMessage(conversation, {
      role: 'assistant',
      text: error ? `（失败）${error}` : answer,
      model,
      source: 'dsh-tool',
      error: error !== undefined,
    })
    save()
    return conversation.id
  }

  function registerTool() {
    const tools = ctx.get('tools')
    if (tools === undefined) return
    ctx.effect(() => tools.register({
      name: 'kimi_ask',
      description: 'Ask Kimi (Moonshot) through the Kimi workspace page in the sidebar. Use it when a second model opinion, a Kimi-specific capability, or a Chinese-language draft from Kimi would help. The exchange is also visible to the user in that workspace.',
      parameters: {
        type: 'object',
        properties: {
          question: {
            type: 'string',
            description: 'The complete question or task for Kimi, including any constraints it must follow.',
          },
          context: {
            type: 'string',
            description: 'Optional background material Kimi needs, such as the relevant code, findings, or requirements.',
          },
          model: {
            type: 'string',
            description: 'Optional Kimi model id. Defaults to the model selected in the Kimi workspace.',
          },
        },
        required: ['question'],
        additionalProperties: false,
      },
      output: {
        schema: {
          type: 'object',
          properties: {
            answer: { type: 'string' },
            model: { type: 'string' },
            conversationId: { type: 'string' },
          },
          required: ['answer', 'model', 'conversationId'],
          additionalProperties: false,
        },
        render: (args, value) => [{
          type: 'text',
          text: `Kimi（${value.model}）回答：\n\n${value.answer}`,
        }],
      },
      async execute(args, exec) {
        const question = typeof args?.question === 'string' ? args.question.trim() : ''
        if (question === '') throw new Error('question 不能为空')
        const catalog = await readModels()
        const requested = typeof args?.model === 'string' && args.model.trim() !== '' ? args.model.trim() : modelId()
        const chosen = catalog.source === 'remote' && catalog.models.length > 0
          && !catalog.models.some(entry => entry.id === requested)
          ? catalog.models[0].id
          : requested
        const context = typeof args?.context === 'string' ? args.context.trim() : ''
        const messages = [{ role: 'system', content: PERSONA }]
        if (context !== '') messages.push({ role: 'user', content: `背景材料：\n\n${context}` })
        messages.push({ role: 'user', content: question })
        const sessionId = exec?.agent?.id
        const timeout = AbortSignal.timeout(180_000)
        const signal = exec?.signal === undefined
          ? timeout
          : typeof AbortSignal.any === 'function' ? AbortSignal.any([exec.signal, timeout]) : timeout
        try {
          const result = await complete({ messages, model: chosen, signal })
          const conversationId = recordCollab({ question: context === '' ? question : `${question}\n\n（背景材料 ${context.length} 字）`, answer: result.text, model: chosen, sessionId })
          return { answer: result.text, model: chosen, conversationId }
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error)
          recordCollab({ question, answer: '', model: chosen, sessionId, error: message })
          throw error
        }
      },
    }), 'kimi-workspace: kimi_ask tool')
  }

  /**
   * Stream one chat turn to the browser as Server-Sent Events while persisting
   * the same exchange to conversation storage.
   */
  async function handleChat(req, res) {
    const body = await readJson(req)
    if (body === null) return sendJson(res, 400, { error: 'bad-json', message: '请求体不是合法 JSON' })
    const text = typeof body.text === 'string' ? body.text.trim() : ''
    const uploadIds = Array.isArray(body.attachments)
      ? body.attachments.filter(id => typeof id === 'string').slice(0, MAX_ATTACHMENTS)
      : []
    const attachments = []
    for (const uploadId of uploadIds) {
      const upload = uploads.get(uploadId)
      if (upload === undefined) continue
      const { uploadId: _uploadId, ...rest } = upload
      attachments.push({ ...rest, id: `att-${randomUUID()}` })
    }
    if (text === '' && attachments.length === 0) {
      return sendJson(res, 400, { error: 'empty-message', message: '消息不能为空' })
    }
    const key = apiKey()
    if (key === '') return sendJson(res, 409, { error: 'missing-api-key', message: '尚未配置 Kimi API Key' })

    let conversation = typeof body.conversationId === 'string' ? findConversation(body.conversationId) : undefined
    if (conversation === undefined) conversation = createConversation()
    const catalog = await readModels()
    const requested = typeof body.model === 'string' && body.model.trim() !== '' ? body.model.trim() : modelId()
    const chosen = catalog.source === 'remote' && catalog.models.length > 0
      && !catalog.models.some(entry => entry.id === requested)
      ? catalog.models[0].id
      : requested
    const useContext = body.useContext === true
    const brief = useContext && typeof body.sessionId === 'string' ? await sessionBrief(body.sessionId) : { text: '', count: 0 }

    appendMessage(conversation, { role: 'user', text, source: 'user', model: chosen, attachments })
    save()

    const messages = buildMessages(conversation, brief.text)
    const controller = new AbortController()
    let closed = false
    const deadline = setTimeout(() => controller.abort(new Error('Kimi 请求超时（300 秒）')), 300_000)
    res.on('close', () => {
      closed = true
      clearTimeout(deadline)
      controller.abort()
    })

    let upstream
    try {
      upstream = await fetch(`${baseURL()}/chat/completions`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(requestBody(chosen, messages, true)),
        signal: controller.signal,
      })
    } catch (error) {
      clearTimeout(deadline)
      const message = error instanceof Error ? error.message : String(error)
      sendJson(res, 502, { error: 'network', message: `无法连接 Kimi：${message}` })
      return
    }
    if (!upstream.ok) {
      clearTimeout(deadline)
      const payload = await upstream.json().catch(() => null)
      sendJson(res, 502, { error: 'provider', message: providerError(payload, upstream.status) })
      return
    }
    if (typeof upstream.body === 'undefined' || upstream.body === null) {
      clearTimeout(deadline)
      sendJson(res, 502, { error: 'provider', message: 'Kimi 没有返回流式响应体' })
      return
    }

    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    })
    res.flushHeaders?.()

    const assistantId = `msg-${randomUUID()}`
    const write = frame => {
      if (closed === true || res.writableEnded) return
      try {
        res.write(`data: ${JSON.stringify(frame)}\n\n`)
      } catch {
        closed = true
      }
    }
    write({ type: 'start', conversationId: conversation.id, messageId: assistantId, model: chosen, sessionContext: brief.count })

    const reader = upstream.body.getReader()
    const decoder = new TextDecoder()
    let buffer = ''
    let answer = ''
    let usage
    let failed = ''
    try {
      while (true) {
        const { done, value } = await reader.read()
        if (done === true) break
        buffer += decoder.decode(value, { stream: true })
        let index
        while ((index = buffer.indexOf('\n')) !== -1) {
          const line = buffer.slice(0, index).trim()
          buffer = buffer.slice(index + 1)
          if (!line.startsWith('data:')) continue
          const payload = line.slice(5).trim()
          if (payload === '' || payload === '[DONE]') continue
          let chunk
          try {
            chunk = JSON.parse(payload)
          } catch {
            continue
          }
          if (chunk?.usage) usage = chunk.usage
          const delta = chunk?.choices?.[0]?.delta
          const piece = delta?.content
          if (typeof piece === 'string' && piece !== '') {
            answer += piece
            write({ type: 'delta', text: piece })
          }
          const reasoning = delta?.reasoning_content
          if (typeof reasoning === 'string' && reasoning !== '') {
            write({ type: 'reasoning', text: reasoning })
          }
        }
      }
    } catch (error) {
      failed = error instanceof Error ? error.message : String(error)
    } finally {
      clearTimeout(deadline)
      try {
        await reader.cancel()
      } catch {
        /* the stream may already be closed */
      }
    }

    if (failed !== '' && answer === '') {
      write({ type: 'error', message: failed })
      res.end()
      return
    }
    if (answer !== '') {
      appendMessage(conversation, {
        role: 'assistant',
        text: answer,
        model: chosen,
        source: 'user',
        error: failed !== '',
      })
      save()
    }
    write({
      type: 'done',
      conversationId: conversation.id,
      messageId: assistantId,
      title: conversation.title,
      usage,
      error: failed,
    })
    res.end()
  }

  /**
   * Answer one HTTP request under the workspace prefix.
   * @param req - incoming request.
   * @param res - response owned here for its whole lifetime.
   */
  async function handle(req, res) {
    let pathname = ''
    try {
      pathname = decodeURIComponent(String(req.url ?? '').split('?')[0])
    } catch {
      pathname = ''
    }
    try {
      // The GUI is same-origin; a cross-site page must not reach the handoff
      // route with the user's ambient browser session. Local processes can
      // forge these headers, which the README states as a limitation.
      if (!sameOrigin(req)) return sendJson(res, 403, { error: 'cross-origin', message: '只接受来自 DSH 页面的请求' })
      if (pathname === `${PREFIX}/ping`) return sendJson(res, 200, { ok: true, version: 1 })
      if (pathname === `${PREFIX}/state` && req.method === 'GET') {
        // The first read after a start (or after the cache expires) waits for
        // the catalog once, so the returned model is one the account serves.
        const cacheKey = `${baseURL()}|${apiKey()}`
        const cold = configured() && modelsCache.key !== cacheKey
        const models = cold ? await readModels() : cachedModels()
        ensureModels()
        return sendJson(res, 200, {
          configured: configured(),
          model: modelId(),
          baseURL: baseURL(),
          models: models.models,
          modelsSource: models.source,
          modelsError: models.error,
          useContext: state.useContext === true,
          activeId: state.activeId,
          conversations: summaries(),
          collabTitle: COLLAB_TITLE,
        })
      }
      if (pathname === `${PREFIX}/config` && req.method === 'POST') {
        const body = await readJson(req)
        if (body === null) return sendJson(res, 400, { error: 'bad-json', message: '请求体不是合法 JSON' })
        const nextKey = typeof body.apiKey === 'string' ? body.apiKey.trim() : undefined
        const nextBase = typeof body.baseURL === 'string' ? body.baseURL.trim().replace(/\/+$/, '') : undefined
        const nextModel = typeof body.model === 'string' ? body.model.trim() : undefined
        if (body.clearKey === true) {
          state.apiKey = ''
          modelsCache = { at: 0, key: '', models: [], error: '' }
          save()
          return sendJson(res, 200, { ok: true, configured: configured(), model: modelId(), baseURL: baseURL() })
        }
        if (nextBase !== undefined && nextBase !== '' && !/^https?:\/\//.test(nextBase)) {
          return sendJson(res, 400, { error: 'bad-base-url', message: '接口地址必须以 http:// 或 https:// 开头' })
        }
        const previousBase = state.baseURL
        if (nextBase !== undefined) state.baseURL = nextBase
        if (nextKey !== undefined && nextKey !== '') {
          // Verify a new key before keeping it in the state file.
          modelsCache = { at: 0, key: '', models: [], error: '' }
          const check = await readModels(true, nextKey)
          if (check.source !== 'remote') {
            state.baseURL = previousBase
            return sendJson(res, 400, { error: 'key-rejected', message: check.error || 'Kimi API Key 校验失败' })
          }
        }
        if (nextModel !== undefined) state.model = nextModel
        if (nextKey !== undefined && nextKey !== '') state.apiKey = nextKey
        if (typeof body.useContext === 'boolean') state.useContext = body.useContext
        if (typeof body.activeId === 'string') state.activeId = body.activeId
        // Keep the saved default inside the provider's current catalog; a
        // retired model id otherwise fails every later request.
        const cacheKey = `${baseURL()}|${apiKey()}`
        if (modelsCache.key === cacheKey && modelsCache.models.length > 0
          && !modelsCache.models.some(entry => entry.id === state.model)) {
          state.model = modelsCache.models[0].id
        }
        save()
        return sendJson(res, 200, { ok: true, configured: configured(), model: modelId(), baseURL: baseURL() })
      }
      if (pathname === `${PREFIX}/models` && req.method === 'GET') {
        const models = await readModels(true)
        return sendJson(res, 200, models)
      }
      if (pathname === `${PREFIX}/conversation` && req.method === 'GET') {
        const id = new URL(req.url ?? '/', 'http://local').searchParams.get('id') ?? ''
        const conversation = findConversation(id)
        if (conversation === undefined) return sendJson(res, 404, { error: 'not-found', message: '对话不存在' })
        return sendJson(res, 200, { conversation: publicConversation(conversation) })
      }
      if (pathname === `${PREFIX}/conversation` && req.method === 'POST') {
        const body = (await readJson(req)) ?? {}
        const conversation = createConversation(typeof body.title === 'string' ? body.title : '新对话')
        state.activeId = conversation.id
        save()
        return sendJson(res, 200, { conversation })
      }
      if (pathname === `${PREFIX}/conversation/update` && req.method === 'POST') {
        const body = await readJson(req)
        if (body === null) return sendJson(res, 400, { error: 'bad-json', message: '请求体不是合法 JSON' })
        const conversation = typeof body.id === 'string' ? findConversation(body.id) : undefined
        if (conversation === undefined) return sendJson(res, 404, { error: 'not-found', message: '对话不存在' })
        if (typeof body.title === 'string' && body.title.trim() !== '') conversation.title = body.title.trim().slice(0, 80)
        if (body.clear === true) conversation.messages = []
        if (body.remove === true) {
          state.conversations = state.conversations.filter(entry => entry.id !== conversation.id)
          if (state.activeId === conversation.id) state.activeId = state.conversations[0]?.id ?? ''
        } else {
          state.activeId = conversation.id
        }
        save()
        return sendJson(res, 200, { ok: true, activeId: state.activeId, conversations: summaries() })
      }
      if (pathname === `${PREFIX}/chat` && req.method === 'POST') return await handleChat(req, res)
      if (pathname === `${PREFIX}/upload` && req.method === 'POST') return await handleUpload(req, res)
      if (pathname === `${PREFIX}/sessions` && req.method === 'GET') {
        const url = new URL(req.url ?? '/', 'http://local')
        const query = (url.searchParams.get('query') ?? '').trim().toLowerCase()
        const limit = Math.min(50, Math.max(1, Number(url.searchParams.get('limit') ?? 20) || 20))
        const queryService = ctx.get('sessionQuery')
        let records = []
        if (queryService !== undefined && typeof queryService.listSessions === 'function') {
          records = await queryService.listSessions()
        } else {
          const live = ctx.get('sessions')
          records = (live?.list?.() ?? []).map(session => ({ header: session.header, live: true, persisted: false }))
        }
        const ordered = records
          .filter(record => record.header.origin !== 'subagent')
          .map(record => ({
            id: record.header.id,
            cwd: record.header.cwd ?? '',
            createdAt: record.header.createdAt,
            live: record.live === true,
            persisted: record.persisted !== false,
          }))
          .sort((left, right) => right.createdAt - left.createdAt)
        // Bound title folding on large corpora: recent sessions only.
        const candidates = query === '' ? ordered.slice(0, limit) : ordered.slice(0, 80)
        const titles = await sessionTitles(candidates.map(item => item.id))
        const items = candidates
          .map(item => ({ ...item, title: titles.get(item.id) ?? '' }))
          .filter(item => query === ''
            || item.title.toLowerCase().includes(query)
            || item.id.toLowerCase().includes(query)
            || item.cwd.toLowerCase().includes(query))
          .slice(0, limit)
        return sendJson(res, 200, { sessions: items })
      }
      if (pathname === `${PREFIX}/session-context` && req.method === 'GET') {
        const sessionId = new URL(req.url ?? '/', 'http://local').searchParams.get('sessionId') ?? ''
        const brief = await sessionBrief(sessionId)
        return sendJson(res, 200, { text: brief.text, count: brief.count, sessionId })
      }
      if (pathname === `${PREFIX}/handoff` && req.method === 'POST') {
        const body = await readJson(req)
        if (body === null) return sendJson(res, 400, { error: 'bad-json', message: '请求体不是合法 JSON' })
        const sessionId = typeof body.sessionId === 'string' ? body.sessionId : ''
        const text = typeof body.text === 'string' ? body.text.trim() : ''
        if (sessionId === '' || text === '') return sendJson(res, 400, { error: 'bad-request', message: '缺少会话或内容' })
        return sendJson(res, 200, await handoff(sessionId, text))
      }
      sendJson(res, 404, { error: 'not-found', message: '未知的工作区接口' })
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      console.error('[kimi-workspace] route failed:', error)
      if (!res.headersSent) sendJson(res, 500, { error: 'internal', message })
      else res.end()
    }
  }

  ctx.effect(
    () => ctx.webServer.register({ kind: 'prefix', path: PREFIX, handler: handle }),
    'kimi-workspace: workspace routes',
  )
  registerTool()
}

/** Parse one JSON request body with a small size ceiling. */
async function readJson(req, limit = 1_000_000) {
  const chunks = []
  let size = 0
  try {
    for await (const chunk of req) {
      size += chunk.length
      if (size > limit) return null
      chunks.push(chunk)
    }
    if (chunks.length === 0) return null
    return JSON.parse(Buffer.concat(chunks).toString('utf8'))
  } catch {
    return null
  }
}

/** Read a request body into a Buffer; null when it exceeds the ceiling. */
async function readBuffer(req, limit) {
  const chunks = []
  let size = 0
  try {
    for await (const chunk of req) {
      size += chunk.length
      if (size > limit) return null
      chunks.push(chunk)
    }
    return Buffer.concat(chunks)
  } catch {
    return null
  }
}

/** Send one JSON response. */
function sendJson(res, status, payload) {
  if (res.writableEnded) return
  const body = JSON.stringify(payload)
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('Content-Length', String(Buffer.byteLength(body)))
  res.end(body)
}

/** Accept only requests a page at this origin makes; blocks cross-site browser calls. */
function sameOrigin(req) {
  const site = req.headers['sec-fetch-site']
  if (typeof site === 'string' && site !== '' && site !== 'same-origin' && site !== 'none') return false
  const origin = req.headers.origin
  if (typeof origin !== 'string' || origin === '') return true
  try {
    const host = req.headers.host
    return typeof host !== 'string' || new URL(origin).host === host
  } catch {
    return false
  }
}
