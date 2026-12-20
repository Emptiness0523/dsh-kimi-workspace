/**
 * Browser half of dsh-kimi-workspace.
 *
 * The Kimi workspace lives in the left Sidebar as a first-class navigation
 * row ("Kimi 工作区") whose main panel holds the conversation rail, streaming
 * chat, per-answer handoff to the current DSH agent, and the API-key setup.
 * A tiny Session-scoped bridge mirrors the selected Session id into this
 * root-scoped panel so context capture and handoff stay pointed at it.
 *
 * The page talks to the Host half over `/kimi-workspace/*`; it never stores
 * the API key.
 */
window.__ModuleLoader__.load({
  id: 'dsh-kimi-workspace',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useState, useEffect, useRef, useReducer, useMemo } = React

    const PREFIX = '/kimi-workspace'
    const NS = 'kimi-workspace'
    const STYLE_ID = 'dsh-kimi-workspace-style'
    const MAX_PENDING_FILES = 8

    //#region locales
    const zh = {
      'app.title': 'Kimi 工作区',
      'app.subtitle': 'Moonshot API · 工作区',
      'app.opening': '正在打开工作区…',
      'rail.new': '新建对话',
      'rail.empty': '还没有对话',
      'rail.settings': '设置',
      'rail.hint': '智能体调用 Kimi 时，记录会出现在「与 DSH 协作」里。',
      'rail.delete': '删除对话',
      'rail.deleteConfirm': '再点一次删除',
      'rail.count': '{count} 条',
      'chat.placeholder': '问 Kimi 任何问题，Enter 发送，Shift+Enter 换行',
      'chat.send': '发送',
      'chat.queue': '排队',
      'queue.label': '排队中 {count} 条：{first}',
      'queue.paused': '排队已暂停，点「继续」发送',
      'queue.resume': '继续',
      'queue.clear': '清空',
      'chat.stop': '停止',
      'chat.copy': '复制',
      'chat.copied': '已复制',
      'chat.handoff': '交给 DSH',
      'chat.handing': '转交中…',
      'chat.contextOn': '带上 DSH 会话',
      'chat.contextOff': '不带上下文',
      'chat.contextCount': '已连接当前会话（{count} 条记录）',
      'chat.contextEmpty': '当前会话还没有可带的内容',
      'chat.pick': '选择',
      'picker.title': '选择要带上的 DSH 会话',
      'picker.search': '搜索标题、目录或会话 ID',
      'picker.hint': 'Kimi 会读取该会话最近的消息作为上下文，不会修改它。',
      'picker.current': '当前会话',
      'picker.empty': '没有找到会话',
      'picker.loading': '加载中…',
      'picker.live': '进行中',
      'picker.close': '关闭',
      'chat.noSession': '未连接 DSH 会话：先在 DSH 主界面打开一个会话。',
      'chat.emptyTitle': 'Kimi 工作区',
      'chat.emptyHint': '和 Kimi 讨论，然后把满意的回答一键交给 DSH 智能体继续执行。',
      'chat.suggestion1': '总结当前 DSH 会话，列出下一步该做什么',
      'chat.suggestion2': '把这段结论整理成给团队的说明',
      'chat.suggestion3': '为接下来的实现挑出三个风险点',
      'chat.thinking': 'Kimi 正在思考…',
      'chat.reasoning': '思考中',
      'chat.error': '这次请求失败了：{message}',
      'chat.stopped': '已停止生成',
      'chat.inputLabel': '给 Kimi 的消息',
      'chat.attach': '添加文件',
      'chat.attachTip': '添加文件：图片交给 Kimi 视觉理解；文档会提取文字作为上下文',
      'chat.uploading': '上传中…',
      'chat.uploadFailed': '文件上传失败：{name}（{message}）',
      'chat.tooManyFiles': '一次最多添加 8 个文件',
      'chat.waitUpload': '等文件上传完成再发送',
      'chat.removeFile': '移除文件',
      'file.image': '图片',
      'file.doc': '文档',
      'file.truncated': '已截断',
      'msg.you': '你',
      'msg.dshCall': 'DSH 调用',
      'msg.failed': '未完成',
      'setup.title': '连接 Kimi API',
      'setup.hint': '填入 Moonshot 开放平台的 API Key。Key 保存在本机，对话请求会带着它发往你选择的 Moonshot 接口。',
      'setup.key': 'API Key',
      'setup.keyPlaceholder': 'sk-…',
      'setup.base': '接口地址',
      'setup.baseCN': '中国站 api.moonshot.cn',
      'setup.baseGlobal': '国际站 api.moonshot.ai',
      'setup.save': '保存并验证',
      'setup.verifying': '验证中…',
      'setup.getKey': '在 platform.moonshot.cn 创建 API Key',
      'setup.invalid': 'Key 校验失败：{message}',
      'setup.keyRequired': '请先填写 API Key',
      'settings.title': '工作区设置',
      'settings.key': '更换 API Key',
      'settings.keyKeep': '留空则沿用已保存的 Key',
      'settings.model': '默认模型',
      'settings.context': '新对话默认带上 DSH 会话上下文',
      'settings.back': '返回对话',
      'settings.saved': '设置已保存',
      'settings.danger': '危险操作',
      'settings.clear': '清空当前对话',
      'settings.clearConfirm': '确认清空？',
      'settings.remove': '删除当前对话',
      'settings.removeConfirm': '确认删除？',
      'settings.clearKey': '清除已保存的 Key',
      'settings.clearKeyConfirm': '确认清除 Key？',
      'status.ready': '已连接 Kimi',
      'status.missing': '未配置 Key',
      'status.session': 'DSH 会话 · {id}',
      'status.noSession': '未连接 DSH 会话',
      'status.models': '{count} 个模型',
      'status.warn': 'Key 已保存，模型列表读取失败',
      'notice.handed': '已交给 DSH 智能体，去会话里看它的处理。',
      'notice.handoffFailed': '转交失败：{message}',
      'notice.newChat': '已新建对话',
      'notice.deleted': '对话已删除',
      'notice.cleared': '对话已清空',
      'notice.keyCleared': '已清除保存的 API Key',
      'notice.loadFailed': '读取工作区失败：{message}',
      'notice.conversationFailed': '读取对话失败：{message}',
      'notice.connected': '已连接 Kimi',
      'notice.copyFailed': '复制失败，请手动选择文本',
      'notice.queued': '已加入排队，等 Kimi 说完这条自动发送',
      'common.retry': '重试',
      'toast.done': 'Kimi 回复完成',
      'toast.error': 'Kimi 请求失败',
      'toast.stopped': 'Kimi 已停止生成',
      'toast.open': '打开',
      'toast.dismiss': '关闭',
      'handoff.prefix': '【来自 Kimi 工作区】用户在与 Kimi 讨论后，把下面这段回答转交给你继续处理：\n\n',
      'handoff.suffix': '\n\n（以上内容来自 Kimi 工作区。请基于它继续当前工作，需要时补充说明你的处理结果。）',
    }
    const en = {
      'app.title': 'Kimi workspace',
      'app.subtitle': 'Moonshot API · workspace',
      'app.opening': 'Opening the workspace…',
      'rail.new': 'New chat',
      'rail.empty': 'No conversations yet',
      'rail.settings': 'Settings',
      'rail.hint': 'When the agent calls Kimi, the exchange is recorded in “与 DSH 协作”.',
      'rail.delete': 'Delete conversation',
      'rail.deleteConfirm': 'Click again to delete',
      'rail.count': '{count} messages',
      'chat.placeholder': 'Ask Kimi anything. Enter sends, Shift+Enter adds a line',
      'chat.send': 'Send',
      'chat.queue': 'Queue',
      'queue.label': 'Queued {count}: {first}',
      'queue.paused': 'Queue paused — press Resume to continue',
      'queue.resume': 'Resume',
      'queue.clear': 'Clear',
      'chat.stop': 'Stop',
      'chat.copy': 'Copy',
      'chat.copied': 'Copied',
      'chat.handoff': 'Hand to DSH',
      'chat.handing': 'Handing over…',
      'chat.contextOn': 'Include DSH session',
      'chat.contextOff': 'No context',
      'chat.contextCount': 'Current session attached ({count} entries)',
      'chat.contextEmpty': 'Nothing to attach from this session yet',
      'chat.pick': 'Choose',
      'picker.title': 'Choose a DSH session to include',
      'picker.search': 'Search title, directory, or session id',
      'picker.hint': 'Kimi reads the latest messages of that session as context; it never modifies it.',
      'picker.current': 'Current session',
      'picker.empty': 'No sessions found',
      'picker.loading': 'Loading…',
      'picker.live': 'live',
      'picker.close': 'Close',
      'chat.noSession': 'No DSH session attached: open a session in the DSH main window first.',
      'chat.emptyTitle': 'Kimi workspace',
      'chat.emptyHint': 'Talk with Kimi, then hand a good answer to the DSH agent to carry out.',
      'chat.suggestion1': 'Summarize the current DSH session and list the next steps',
      'chat.suggestion2': 'Turn this conclusion into a note for the team',
      'chat.suggestion3': 'Name the three biggest risks in the coming implementation',
      'chat.thinking': 'Kimi is thinking…',
      'chat.reasoning': 'Thinking',
      'chat.error': 'This request failed: {message}',
      'chat.stopped': 'Generation stopped',
      'chat.inputLabel': 'Message to Kimi',
      'chat.attach': 'Attach files',
      'chat.attachTip': 'Attach files: images go to Kimi vision; documents are converted to text context',
      'chat.uploading': 'Uploading…',
      'chat.uploadFailed': 'Upload failed: {name} ({message})',
      'chat.tooManyFiles': 'Up to 8 files at a time',
      'chat.waitUpload': 'Wait for the upload to finish',
      'chat.removeFile': 'Remove file',
      'file.image': 'image',
      'file.doc': 'document',
      'file.truncated': 'truncated',
      'msg.you': 'You',
      'msg.dshCall': 'DSH call',
      'msg.failed': 'Incomplete',
      'setup.title': 'Connect the Kimi API',
      'setup.hint': 'Paste a Moonshot platform API key. It is saved on this machine, and each chat request sends it to the Moonshot endpoint you choose.',
      'setup.key': 'API key',
      'setup.keyPlaceholder': 'sk-…',
      'setup.base': 'Endpoint',
      'setup.baseCN': 'China · api.moonshot.cn',
      'setup.baseGlobal': 'Global · api.moonshot.ai',
      'setup.save': 'Save and verify',
      'setup.verifying': 'Verifying…',
      'setup.getKey': 'Create an API key at platform.moonshot.cn',
      'setup.invalid': 'Key rejected: {message}',
      'setup.keyRequired': 'Enter an API key first',
      'settings.title': 'Workspace settings',
      'settings.key': 'Replace the API key',
      'settings.keyKeep': 'Leave empty to keep the saved key',
      'settings.model': 'Default model',
      'settings.context': 'New chats include the DSH session context by default',
      'settings.back': 'Back to chat',
      'settings.saved': 'Settings saved',
      'settings.danger': 'Danger zone',
      'settings.clear': 'Clear this conversation',
      'settings.clearConfirm': 'Confirm clear?',
      'settings.remove': 'Delete this conversation',
      'settings.removeConfirm': 'Confirm delete?',
      'settings.clearKey': 'Clear the saved API key',
      'settings.clearKeyConfirm': 'Clear the saved key?',
      'status.ready': 'Kimi connected',
      'status.missing': 'No API key',
      'status.session': 'DSH session · {id}',
      'status.noSession': 'No DSH session',
      'status.models': '{count} models',
      'status.warn': 'Key saved, model list unavailable',
      'notice.handed': 'Handed to the DSH agent — watch it continue in the session.',
      'notice.handoffFailed': 'Handoff failed: {message}',
      'notice.newChat': 'New chat created',
      'notice.deleted': 'Conversation deleted',
      'notice.cleared': 'Conversation cleared',
      'notice.keyCleared': 'Saved API key cleared',
      'notice.loadFailed': 'Could not load the workspace: {message}',
      'notice.conversationFailed': 'Could not load the conversation: {message}',
      'notice.connected': 'Kimi connected',
      'notice.copyFailed': 'Copy failed — select the text manually',
      'notice.queued': 'Queued — Kimi sends it as soon as this answer finishes',
      'common.retry': 'Retry',
      'toast.done': 'Kimi finished answering',
      'toast.error': 'Kimi request failed',
      'toast.stopped': 'Kimi stopped generating',
      'toast.open': 'Open',
      'toast.dismiss': 'Dismiss',
      'handoff.prefix': '[From the Kimi workspace] The user discussed the following with Kimi and handed this answer to you to continue:\n\n',
      'handoff.suffix': '\n\n(The content above came from the Kimi workspace. Continue the current work from it and report what you did.)',
    }
    //#endregion

    let translate = key => key
    const localeListeners = new Set()
    function t(key, params) {
      const value = translate(key, params)
      return typeof value === 'string' && value !== '' ? value : key
    }
    function useLocale() {
      const [, force] = useReducer(count => count + 1, 0)
      useEffect(() => {
        localeListeners.add(force)
        return () => { localeListeners.delete(force) }
      }, [])
    }

    /**
     * Session bridge: the Kimi page is a root-scoped main panel, so a tiny
     * Session-scoped occupant mirrors the selected Session id here; context
     * capture and handoff then target the Session the user is working in.
     */
    const store = {
      sessionId: '',
      /** Explicit context choice for "带上 DSH 会话"; empty id follows the current Session. */
      context: { id: '', title: '' },
      listeners: new Set(),
      subscribe(listener) {
        this.listeners.add(listener)
        return () => { this.listeners.delete(listener) }
      },
      emit() {
        for (const listener of Array.from(this.listeners)) listener()
      },
      setSession(sessionId) {
        if (typeof sessionId !== 'string' || sessionId === '' || sessionId === this.sessionId) return
        this.sessionId = sessionId
        this.emit()
      },
      setContext(context) {
        this.context = { id: context?.id ?? '', title: context?.title ?? '' }
        this.emit()
      },
    }

    /**
     * Frame-wide completion toasts. A chat keeps running on the Host after the
     * workspace page unmounts (switching to another conversation only swaps the
     * main panel), so completion is announced here instead of disappearing with
     * that page.
     */
    /** Opens the Kimi panel; assigned by apply(), used by completion toasts. */
    let showWorkspace = () => {}

    const toastRuntime = {
      items: [],
      listeners: new Set(),
      subscribe(listener) {
        this.listeners.add(listener)
        return () => { this.listeners.delete(listener) }
      },
      publish(items) {
        this.items = items
        for (const listener of Array.from(this.listeners)) listener(items)
      },
      push(item) {
        const id = `kw-toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
        this.publish([...this.items, { ...item, id }].slice(-3))
        window.setTimeout(() => { this.dismiss(id) }, 9000)
      },
      dismiss(id) {
        this.publish(this.items.filter(entry => entry.id !== id))
      },
    }

    /**
     * Cross-mount chat runtime: tracks the one in-flight Kimi request (if any)
     * and fans completion events out to whichever workspace instance is mounted,
     * so returning to the page mid-stream shows progress and refreshes on end.
     */
    const runtime = {
      pageVisible: false,
      pending: null,
      queue: [],
      paused: false,
      listeners: new Set(),
      subscribe(listener) {
        this.listeners.add(listener)
        return () => { this.listeners.delete(listener) }
      },
      emit(event) {
        for (const listener of Array.from(this.listeners)) listener(event)
      },
      begin(instance, conversationId) {
        this.pending = { instance, conversationId, startedAt: Date.now() }
        this.emit({ type: 'begin', pending: this.pending })
      },
      end(instance, outcome) {
        if (this.pending !== null && this.pending.instance === instance) this.pending = null
        this.emit({ type: 'end', outcome })
        if (this.pageVisible === false) toastRuntime.push(outcome)
      },
      enqueue(text, attachments = []) {
        this.queue = [...this.queue, { id: `kw-q-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`, text, attachments: Array.isArray(attachments) ? attachments : [] }]
        this.emit({ type: 'queue' })
      },
      enqueueFront(text, attachments = []) {
        this.queue = [{ id: `kw-q-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`, text, attachments: Array.isArray(attachments) ? attachments : [] }, ...this.queue]
        this.emit({ type: 'queue' })
      },
      dequeue() {
        const [first, ...rest] = this.queue
        this.queue = rest
        this.emit({ type: 'queue' })
        return first
      },
      clearQueue() {
        if (this.queue.length === 0 && this.paused === false) return
        this.queue = []
        this.paused = false
        this.emit({ type: 'queue' })
      },
      resume() {
        if (this.paused === false) return
        this.paused = false
        this.emit({ type: 'queue' })
      },
    }

    class WorkspaceError extends Error {
      constructor(message, status) {
        super(message)
        this.name = 'WorkspaceError'
        this.status = status
      }
    }

    async function request(path, options) {
      const response = await fetch(`${PREFIX}${path}`, {
        cache: 'no-store',
        ...options,
        headers: { 'Content-Type': 'application/json', ...(options && options.headers) },
      })
      const payload = await response.json().catch(() => null)
      if (!response.ok) {
        throw new WorkspaceError(payload && payload.message ? payload.message : `HTTP ${response.status}`, response.status)
      }
      return payload ?? {}
    }
    const apiGet = path => request(path, { method: 'GET' })
    const apiPost = (path, body) => request(path, { method: 'POST', body: JSON.stringify(body ?? {}) })

    /** Read one SSE response and hand each JSON frame to the caller. */
    async function readFrames(response, onFrame) {
      if (response.body === null) throw new Error('empty stream')
      const reader = response.body.getReader()
      const decoder = new TextDecoder()
      let buffer = ''
      while (true) {
        const { done, value } = await reader.read()
        if (done === true) break
        buffer += decoder.decode(value, { stream: true }).replace(/\r/g, '')
        let index
        while ((index = buffer.indexOf('\n\n')) !== -1) {
          const block = buffer.slice(0, index)
          buffer = buffer.slice(index + 2)
          for (const line of block.split('\n')) {
            if (!line.startsWith('data:')) continue
            let frame
            try {
              frame = JSON.parse(line.slice(5).trim())
            } catch {
              continue
            }
            onFrame(frame)
          }
        }
      }
    }

    //#region icons
    function LogoIcon(props) {
      const size = props && props.size ? props.size : 18
      return h('svg', {
        width: size, height: size, viewBox: '0 0 36 36', fill: 'none', 'aria-hidden': true,
      },
      h('rect', { x: 4.6, y: 6.4, width: 26.8, height: 23.2, rx: 6, stroke: 'var(--dsw-alias-brand-primary, #7c8cf8)', strokeWidth: 2 }),
      h('path', { d: 'M4.6 12.4h26.8', stroke: 'var(--dsw-alias-brand-primary, #7c8cf8)', strokeWidth: 2 }),
      h('circle', { cx: 9.4, cy: 9.4, r: 1.05, fill: 'var(--dsw-alias-brand-primary, #7c8cf8)' }),
      h('path', {
        d: 'M22.6 15.9a6.1 6.1 0 1 0 4.3 9.6 6.8 6.8 0 1 1-4.3-9.6Z',
        fill: 'var(--dsw-alias-state-warn-primary, #f0c25f)',
      }))
    }

    function SendIcon() {
      return h('svg', { width: 15, height: 15, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.9, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true },
        h('path', { d: 'M4.5 12h14' }),
        h('path', { d: 'm12.5 6 6 6-6 6' }))
    }

    function StopIcon() {
      return h('svg', { width: 13, height: 13, viewBox: '0 0 24 24', fill: 'currentColor', 'aria-hidden': true },
        h('rect', { x: 6, y: 6, width: 12, height: 12, rx: 2 }))
    }

    function MoonMark() {
      return h('svg', { width: 14, height: 14, viewBox: '0 0 24 24', fill: 'none', 'aria-hidden': true },
        h('path', { d: 'M20 14.6A8.2 8.2 0 0 1 9.4 4 8.4 8.4 0 1 0 20 14.6Z', fill: 'currentColor' }))
    }

    function ClipIcon(props) {
      const size = props && props.size ? props.size : 13
      return h('svg', { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true },
        h('path', { d: 'M20.5 11.5l-8.1 8.1a5 5 0 0 1-7.1-7.1l8.5-8.5a3.3 3.3 0 0 1 4.7 4.7l-8.5 8.5a1.7 1.7 0 0 1-2.4-2.4l7.8-7.8' }))
    }
    //#endregion

    /** Render plain text with fenced code blocks preserved. */
    function MessageBody({ text }) {
      const parts = useMemo(() => {
        const out = []
        const fence = /```([^\n`]*)\n([\s\S]*?)```/g
        let last = 0
        let match
        while ((match = fence.exec(text)) !== null) {
          if (match.index > last) out.push({ kind: 'text', text: text.slice(last, match.index) })
          out.push({ kind: 'code', lang: match[1].trim(), text: match[2].replace(/\n$/, '') })
          last = fence.lastIndex
        }
        if (last < text.length) out.push({ kind: 'text', text: text.slice(last) })
        return out
      }, [text])
      return h('div', { className: 'kw-md' }, parts.map((part, index) => {
        if (part.kind === 'code') {
          return h('pre', { key: index, className: 'kw-code' },
            part.lang === '' ? null : h('span', { className: 'kw-code-lang' }, part.lang),
            h('code', null, part.text))
        }
        return h('div', { key: index, className: 'kw-text' }, part.text.split('\n').map((line, lineIndex) => (
          h('p', { key: lineIndex, className: line === '' ? 'kw-line kw-line-empty' : 'kw-line' }, line)
        )))
      }))
    }

    function MessageCard({ message, onCopy, onHandoff, handoffBusy }) {
      useLocale()
      const [copied, setCopied] = useState(false)
      const assistant = message.role === 'assistant'
      return h('article', { className: `kw-msg kw-msg-${assistant ? 'assistant' : 'user'}${message.error ? ' kw-msg-error' : ''}` },
        h('div', { className: 'kw-msg-avatar', 'aria-hidden': true },
          assistant ? h(MoonMark) : h('span', null, t('msg.you'))),
        h('div', { className: 'kw-msg-main' },
          h('div', { className: 'kw-msg-meta' },
            h('span', { className: 'kw-msg-name' }, assistant ? `Kimi${message.model ? ` · ${message.model}` : ''}` : t('msg.you')),
            message.source === 'dsh-tool' ? h('span', { className: 'kw-tag' }, t('msg.dshCall')) : null,
            message.error ? h('span', { className: 'kw-tag kw-tag-error' }, t('msg.failed')) : null),
          h(MessageBody, { text: message.text }),
          Array.isArray(message.attachments) && message.attachments.length > 0
            ? h('div', { className: 'kw-attachments' }, message.attachments.map((attachment, index) => h('span', {
                key: attachment.id || `${attachment.name}-${index}`,
                className: 'kw-attachment',
                title: attachment.name,
              },
              h(ClipIcon), h('span', { className: 'kw-attachment-name' }, attachment.name),
              attachment.truncated === true ? h('span', { className: 'kw-attachment-note' }, t('file.truncated')) : null)))
            : null,
          assistant
            ? h('div', { className: 'kw-msg-actions' },
                h('button', {
                  type: 'button',
                  className: 'kw-ghost',
                  disabled: message.error === true || handoffBusy,
                  onClick: () => {
                    if (message.error === true || handoffBusy) return
                    const text = t('handoff.prefix') + message.text + t('handoff.suffix')
                    onHandoff(text)
                  },
                }, handoffBusy ? t('chat.handing') : t('chat.handoff')),
                h('button', {
                  type: 'button',
                  className: 'kw-ghost',
                  onClick: async () => {
                    const ok = await onCopy(message.text)
                    if (!ok) return
                    setCopied(true)
                    window.setTimeout(() => setCopied(false), 1400)
                  },
                }, copied ? t('chat.copied') : t('chat.copy')))
            : null))
    }

    function SetupCard({ baseURL, onSaved, notify }) {
      useLocale()
      const [key, setKey] = useState('')
      const [base, setBase] = useState(baseURL || 'https://api.moonshot.cn/v1')
      const [busy, setBusy] = useState(false)
      const [error, setError] = useState('')
      const save = async () => {
        if (busy) return
        if (key.trim() === '') {
          setError(t('setup.keyRequired'))
          return
        }
        setBusy(true)
        setError('')
        try {
          await apiPost('/config', { apiKey: key.trim(), baseURL: base })
          setKey('')
          notify(t('notice.connected'))
          onSaved()
        } catch (failure) {
          setError(failure.message || String(failure))
        } finally {
          setBusy(false)
        }
      }
      return h('div', { className: 'kw-setup' },
        h('div', { className: 'kw-setup-mark' }, h(LogoIcon, { size: 34 })),
        h('h2', null, t('setup.title')),
        h('p', { className: 'kw-setup-hint' }, t('setup.hint')),
        h('label', { className: 'kw-field' },
          h('span', null, t('setup.key')),
          h('input', {
            type: 'password',
            value: key,
            autoComplete: 'off',
            placeholder: t('setup.keyPlaceholder'),
            onChange: event => setKey(event.target.value),
            onKeyDown: event => { if (event.key === 'Enter') save() },
          })),
        h('label', { className: 'kw-field' },
          h('span', null, t('setup.base')),
          h('select', { value: base, onChange: event => setBase(event.target.value) },
            h('option', { value: 'https://api.moonshot.cn/v1' }, t('setup.baseCN')),
            h('option', { value: 'https://api.moonshot.ai/v1' }, t('setup.baseGlobal')))),
        error === '' ? null : h('p', { className: 'kw-error' }, t('setup.invalid', { message: error })),
        h('button', { type: 'button', className: 'kw-primary', disabled: busy, onClick: save },
          busy ? t('setup.verifying') : t('setup.save')),
        h('button', {
          type: 'button',
          className: 'kw-link',
          onClick: () => { window.open('https://platform.moonshot.cn/console/api-keys', '_blank', 'noopener,noreferrer') },
        }, t('setup.getKey')))
    }

    function SettingsPanel({ snapshot, onSaved, notify, onClear, onRemove, onClearKey, onBack }) {
      useLocale()
      const [key, setKey] = useState('')
      const [busy, setBusy] = useState(false)
      const [model, setModel] = useState(snapshot.model)
      const [context, setContext] = useState(snapshot.useContext === true)
      const [error, setError] = useState('')
      const [confirmClear, setConfirmClear] = useState(false)
      const [confirmRemove, setConfirmRemove] = useState(false)
      const [confirmKey, setConfirmKey] = useState(false)
      const save = async () => {
        setBusy(true)
        setError('')
        try {
          const body = { model, useContext: context }
          if (key.trim() !== '') body.apiKey = key.trim()
          await apiPost('/config', body)
          setKey('')
          notify(t('settings.saved'))
          onSaved()
        } catch (failure) {
          setError(failure.message || String(failure))
        } finally {
          setBusy(false)
        }
      }
      return h('div', { className: 'kw-settings' },
        h('div', { className: 'kw-settings-head' },
          h('h2', null, t('settings.title')),
          h('button', { type: 'button', className: 'kw-ghost', onClick: onBack }, t('settings.back'))),
        h('label', { className: 'kw-field' },
          h('span', null, t('settings.key')),
          h('input', {
            type: 'password',
            value: key,
            autoComplete: 'off',
            placeholder: t('settings.keyKeep'),
            onChange: event => setKey(event.target.value),
          })),
        h('label', { className: 'kw-field' },
          h('span', null, t('settings.model')),
          h('select', { value: model, onChange: event => setModel(event.target.value) },
            modelsFor(snapshot).map(entry => h('option', { key: entry.id, value: entry.id }, entry.name === entry.id ? entry.id : `${entry.name} · ${entry.id}`)))),
        h('label', { className: 'kw-check' },
          h('input', { type: 'checkbox', checked: context, onChange: event => setContext(event.target.checked) }),
          h('span', null, t('settings.context'))),
        error === '' ? null : h('p', { className: 'kw-error' }, error),
        h('button', { type: 'button', className: 'kw-primary', disabled: busy, onClick: save }, busy ? t('setup.verifying') : t('setup.save')),
        h('div', { className: 'kw-danger' },
          h('h3', null, t('settings.danger')),
          h('div', { className: 'kw-danger-row' },
            h('button', {
              type: 'button',
              className: 'kw-ghost',
              onClick: () => {
                if (!confirmClear) {
                  setConfirmClear(true)
                  return
                }
                setConfirmClear(false)
                onClear()
              },
            }, confirmClear ? t('settings.clearConfirm') : t('settings.clear')),
            h('button', { type: 'button', className: 'kw-ghost kw-ghost-danger', onClick: () => {
              if (!confirmRemove) {
                setConfirmRemove(true)
                return
              }
              setConfirmRemove(false)
              onRemove()
            } }, confirmRemove ? t('settings.removeConfirm') : t('settings.remove')),
            h('button', { type: 'button', className: 'kw-ghost kw-ghost-danger', onClick: () => {
              if (!confirmKey) {
                setConfirmKey(true)
                return
              }
              setConfirmKey(false)
              onClearKey()
            } }, confirmKey ? t('settings.clearKeyConfirm') : t('settings.clearKey')))))
    }

    function modelsFor(snapshot) {
      const list = Array.isArray(snapshot.models) ? snapshot.models.slice() : []
      if (!list.some(entry => entry.id === snapshot.model)) list.unshift({ id: snapshot.model, name: snapshot.model })
      return list
    }

    /** One-line preview for a queued message. */
    function previewText(text, max = 42) {
      const flat = String(text).replace(/\s+/g, ' ').trim()
      return flat.length > max ? `${flat.slice(0, max)}…` : flat
    }

    /** Human-friendly size for attachment chips. */
    function formatBytes(bytes) {
      if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes <= 0) return ''
      if (bytes < 1024) return `${bytes} B`
      if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
      return `${(bytes / 1024 / 1024).toFixed(1)} MB`
    }

    let instanceSeq = 0

    function KimiWorkspace() {
      const [, force] = useReducer(count => count + 1, 0)
      useLocale()
      const [snapshot, setSnapshot] = useState(null)
      const [active, setActive] = useState(null)
      const [view, setView] = useState('chat')
      const [draft, setDraft] = useState('')
      const [sending, setSending] = useState(false)
      const [streamText, setStreamText] = useState('')
      const [streamReasoning, setStreamReasoning] = useState('')
      const [notice, setNotice] = useState('')
      const [loadError, setLoadError] = useState('')
      const [contextCount, setContextCount] = useState(null)
      const [confirmDelete, setConfirmDelete] = useState('')
      const [handoffBusy, setHandoffBusy] = useState(false)
      const [model, setModel] = useState('')
      const [remotePending, setRemotePending] = useState(runtime.pending !== null)
      const [queued, setQueued] = useState(runtime.queue.slice())
      const [paused, setPaused] = useState(runtime.paused)
      const [contextTarget, setContextTarget] = useState(store.context)
      const [pickerOpen, setPickerOpen] = useState(false)
      const [pickerQuery, setPickerQuery] = useState('')
      const [pickerItems, setPickerItems] = useState([])
      const [pickerLoading, setPickerLoading] = useState(false)
      const [pendingFiles, setPendingFiles] = useState([])
      const abortRef = useRef(null)
      const scrollRef = useRef(null)
      const loadingRef = useRef(false)
      const flushingRef = useRef(false)
      const sendTextRef = useRef(null)
      const fileInputRef = useRef(null)
      const instanceRef = useRef(0)
      if (instanceRef.current === 0) instanceRef.current = ++instanceSeq
      const mountedRef = useRef(true)
      const contextSessionId = contextTarget.id !== '' ? contextTarget.id : store.sessionId

      useEffect(() => store.subscribe(force), [])

      /** Refresh the sidebar list and model catalogue without touching the open draft. */
      const refreshSummary = async () => {
        try {
          const next = await apiGet('/state')
          setSnapshot(next)
          setModel(next.model)
        } catch {
          /* focus refreshes stay silent; the explicit refresh reports failures */
        }
      }

      const loadContextCount = async () => {
        if (contextSessionId === '') {
          setContextCount(null)
          return
        }
        try {
          const payload = await apiGet(`/session-context?sessionId=${encodeURIComponent(contextSessionId)}`)
          setContextCount(payload.count)
        } catch {
          setContextCount(null)
        }
      }

      const refresh = async () => {
        if (loadingRef.current) return
        loadingRef.current = true
        try {
          const next = await apiGet('/state')
          setSnapshot(next)
          setModel(next.model)
          setLoadError('')
          if (next.activeId && (active === null || active.id !== next.activeId)) {
            await openConversation(next.activeId, false)
          } else if (active === null && next.conversations.length > 0) {
            await openConversation(next.conversations[0].id, false)
          }
        } catch (failure) {
          setLoadError(failure.message || String(failure))
        } finally {
          loadingRef.current = false
        }
      }

      const openConversation = async (id, activate = true, keepDraft = false) => {
        try {
          const payload = await apiGet(`/conversation?id=${encodeURIComponent(id)}`)
          setActive(payload.conversation)
          if (!keepDraft) setDraft('')
          setStreamText('')
          if (activate) await apiPost('/config', { activeId: id })
          setView('chat')
          return true
        } catch (failure) {
          setNotice(t('notice.conversationFailed', { message: failure.message || String(failure) }))
          return false
        }
      }

      useEffect(() => {
        void refresh()
        void loadContextCount()
      }, [])

      // Stay attached to the cross-mount runtime: a request started by a
      // previous instance keeps running after the panel is swapped out.
      useEffect(() => {
        mountedRef.current = true
        runtime.pageVisible = true
        setRemotePending(runtime.pending !== null)
        const off = runtime.subscribe(event => {
          if (event.type === 'begin') {
            setRemotePending(true)
            return
          }
          if (event.type === 'queue') {
            setQueued(runtime.queue.slice())
            setPaused(runtime.paused)
            return
          }
          if (event.type !== 'end') return
          setRemotePending(false)
          const outcome = event.outcome
          if (outcome.instance === instanceRef.current) return
          if (typeof outcome.conversationId === 'string' && outcome.conversationId !== '') {
            void openConversation(outcome.conversationId, true, true)
          } else {
            void refresh()
          }
        })
        return () => {
          mountedRef.current = false
          runtime.pageVisible = false
          off()
        }
      }, [])

      useEffect(() => {
        void loadContextCount()
        const onFocus = () => {
          void refreshSummary()
          void loadContextCount()
        }
        const onVisibility = () => {
          if (document.visibilityState === 'visible') onFocus()
        }
        window.addEventListener('focus', onFocus)
        document.addEventListener('visibilitychange', onVisibility)
        return () => {
          window.removeEventListener('focus', onFocus)
          document.removeEventListener('visibilitychange', onVisibility)
        }
      }, [store.sessionId, contextTarget.id])

      useEffect(() => {
        const node = scrollRef.current
        if (node === null) return
        node.scrollTop = node.scrollHeight
      }, [active, streamText, sending])

      useEffect(() => {
        if (notice === '') return undefined
        const timer = window.setTimeout(() => setNotice(''), 4200)
        return () => window.clearTimeout(timer)
      }, [notice])

      // Session picker: query the DSH corpus (live + archived) on demand.
      useEffect(() => {
        if (!pickerOpen) return undefined
        let cancelled = false
        const timer = window.setTimeout(async () => {
          setPickerLoading(true)
          try {
            const payload = await apiGet(`/sessions?query=${encodeURIComponent(pickerQuery)}&limit=40`)
            if (!cancelled) setPickerItems(Array.isArray(payload.sessions) ? payload.sessions : [])
          } catch {
            if (!cancelled) setPickerItems([])
          } finally {
            if (!cancelled) setPickerLoading(false)
          }
        }, 180)
        return () => {
          cancelled = true
          window.clearTimeout(timer)
        }
      }, [pickerOpen, pickerQuery])

      const pickContext = item => {
        const next = item === null
          ? { id: '', title: '' }
          : { id: item.id, title: typeof item.title === 'string' && item.title !== '' ? item.title : item.id.slice(-8) }
        store.setContext(next)
        setContextTarget(next)
        setPickerOpen(false)
        setPickerQuery('')
      }

      /** Upload chosen files to the Host; images become Kimi vision inputs, documents extracted text. */
      const uploadFiles = async fileList => {
        const files = Array.from(fileList ?? [])
        if (files.length === 0) return
        if (pendingFiles.length + files.length > MAX_PENDING_FILES) setNotice(t('chat.tooManyFiles'))
        const room = Math.max(0, MAX_PENDING_FILES - pendingFiles.length)
        for (const file of files.slice(0, room)) {
          const localId = `up-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
          setPendingFiles(prev => [...prev, { localId, name: file.name, size: file.size, mime: file.type || '', kind: '', status: 'uploading' }])
          try {
            const form = new FormData()
            form.append('file', file, file.name)
            const response = await fetch(`${PREFIX}/upload`, { method: 'POST', body: form })
            const payload = await response.json().catch(() => null)
            if (!response.ok) throw new WorkspaceError(payload && payload.message ? payload.message : `HTTP ${response.status}`, response.status)
            setPendingFiles(prev => prev.map(entry => entry.localId === localId ? { ...entry, ...payload.attachment, localId, status: 'ready' } : entry))
          } catch (failure) {
            const message = failure.message || String(failure)
            setPendingFiles(prev => prev.map(entry => entry.localId === localId ? { ...entry, localId, status: 'error', error: message } : entry))
            setNotice(t('chat.uploadFailed', { name: file.name, message }))
          }
        }
        if (fileInputRef.current !== null) fileInputRef.current.value = ''
      }

      const removePendingFile = localId => {
        setPendingFiles(prev => prev.filter(entry => entry.localId !== localId))
      }

      const saveModel = async nextModel => {
        setModel(nextModel)
        try {
          await apiPost('/config', { model: nextModel })
          setSnapshot(current => current === null ? current : { ...current, model: nextModel })
        } catch (failure) {
          setNotice(failure.message || String(failure))
        }
      }

      const stop = () => {
        if (abortRef.current !== null) abortRef.current.abort()
      }

      /** Send one message; returns true on completion, false on failure/abort. */
      const sendText = async (text, attachmentFiles = []) => {
        if (text.trim() === '' && attachmentFiles.length === 0) return true
        const target = active === null ? { id: '', title: '新对话', messages: [] } : active
        const instanceId = instanceRef.current
        setSending(true)
        setStreamText('')
        setStreamReasoning('')
        const localAttachments = attachmentFiles.map(file => ({
          id: file.localId || file.id || `att-${Date.now()}`,
          name: file.name,
          mime: file.mime || '',
          size: file.size || 0,
          kind: file.kind,
          chars: file.chars,
          truncated: file.truncated === true,
        }))
        setActive({ ...target, messages: [...target.messages, { id: `local-${Date.now()}`, role: 'user', text, at: Date.now(), attachments: localAttachments }] })
        const controller = new AbortController()
        abortRef.current = controller
        let collected = ''
        let conversationId = target.id
        runtime.begin(instanceId, conversationId)
        try {
          const response = await fetch(`${PREFIX}/chat`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: controller.signal,
            body: JSON.stringify({
              conversationId: target.id,
              text,
              model,
              useContext: snapshot !== null && snapshot.useContext === true,
              sessionId: contextSessionId,
              attachments: attachmentFiles.map(file => file.uploadId).filter(id => typeof id === 'string'),
            }),
          })
          if (!response.ok) {
            const payload = await response.json().catch(() => null)
            throw new WorkspaceError(payload && payload.message ? payload.message : `HTTP ${response.status}`, response.status)
          }
          await readFrames(response, frame => {
            if (frame.type === 'start') {
              conversationId = frame.conversationId
            } else if (frame.type === 'delta') {
              collected += frame.text
              setStreamText(collected)
            } else if (frame.type === 'reasoning') {
              setStreamReasoning(current => current + frame.text)
            } else if (frame.type === 'done') {
              conversationId = frame.conversationId
            } else if (frame.type === 'error') {
              throw new WorkspaceError(frame.message || 'unknown error', 502)
            }
          })
          if (!mountedRef.current) {
            runtime.end(instanceId, { ok: true, instance: instanceId, conversationId, kind: 'done', text: collected.slice(0, 140) })
            return true
          }
          setStreamText('')
          setStreamReasoning('')
          setSending(false)
          abortRef.current = null
          runtime.end(instanceId, { ok: true, instance: instanceId, conversationId, kind: 'done', text: collected.slice(0, 140) })
          if (conversationId !== '') await openConversation(conversationId, true, true)
          await refresh()
          void loadContextCount()
          return true
        } catch (failure) {
          const aborted = failure !== null && typeof failure === 'object' && failure.name === 'AbortError'
          const message = failure instanceof Error ? failure.message : String(failure)
          if (!mountedRef.current) {
            runtime.end(instanceId, {
              ok: false,
              instance: instanceId,
              conversationId,
              kind: aborted ? 'stopped' : 'error',
              text: aborted ? '' : message,
            })
            return false
          }
          setSending(false)
          abortRef.current = null
          setStreamText('')
          setStreamReasoning('')
          runtime.end(instanceId, {
            ok: false,
            instance: instanceId,
            conversationId,
            kind: aborted ? 'stopped' : 'error',
            text: aborted ? '' : message,
          })
          if (aborted) {
            setNotice(t('chat.stopped'))
            if (conversationId !== '') await openConversation(conversationId, false, true)
          } else {
            setNotice(t('chat.error', { message }))
            if (conversationId !== '') await openConversation(conversationId, false, true)
            else await refresh()
          }
          return false
        }
      }
      sendTextRef.current = sendText

      /** Queue the draft while Kimi is generating, otherwise send it now. */
      const send = () => {
        const text = draft.trim()
        const readyFiles = pendingFiles.filter(entry => entry.status === 'ready')
        const uploading = pendingFiles.some(entry => entry.status === 'uploading')
        if (text === '' && readyFiles.length === 0) return
        if (uploading) {
          setNotice(t('chat.waitUpload'))
          return
        }
        setDraft('')
        setPendingFiles([])
        runtime.resume()
        if (sending || remotePending || runtime.pending !== null) {
          runtime.enqueue(text, readyFiles)
          setNotice(t('notice.queued'))
          return
        }
        void sendText(text, readyFiles)
      }

      // One in-flight answer at a time: when it settles, send the next queued
      // message. A failed queued send goes back to the front and pauses the
      // queue instead of silently dropping it.
      useEffect(() => {
        if (snapshot === null || sending || remotePending) return
        if (runtime.paused) return
        if (queued.length === 0) return
        if (flushingRef.current) return
        const next = runtime.queue[0]
        if (next === undefined || sendTextRef.current === null) return
        flushingRef.current = true
        runtime.dequeue()
        void Promise.resolve(sendTextRef.current(next.text, next.attachments || []))
          .then(ok => {
            if (ok === false) {
              runtime.enqueueFront(next.text, next.attachments || [])
              runtime.paused = true
              runtime.emit({ type: 'queue' })
            }
          })
          .finally(() => { flushingRef.current = false })
      }, [snapshot, sending, remotePending, queued, paused])

      const newConversation = async () => {
        try {
          const payload = await apiPost('/conversation', {})
          setActive(payload.conversation)
          setDraft('')
          setView('chat')
          setNotice(t('notice.newChat'))
          await refresh()
        } catch (failure) {
          setNotice(failure.message || String(failure))
        }
      }

      const removeConversation = async id => {
        try {
          await apiPost('/conversation/update', { id, remove: true })
          setConfirmDelete('')
          setNotice(t('notice.deleted'))
          if (active !== null && active.id === id) setActive(null)
          setSnapshot(current => current === null ? current : { ...current, conversations: current.conversations.filter(entry => entry.id !== id) })
          await refresh()
        } catch (failure) {
          setNotice(failure.message || String(failure))
        }
      }

      const clearConversation = async () => {
        if (active === null) return
        try {
          await apiPost('/conversation/update', { id: active.id, clear: true })
          setActive({ ...active, messages: [] })
          setNotice(t('notice.cleared'))
        } catch (failure) {
          setNotice(failure.message || String(failure))
        }
      }

      const handoff = async text => {
        if (handoffBusy) return
        if (store.sessionId === '') {
          setNotice(t('chat.noSession'))
          return
        }
        setHandoffBusy(true)
        try {
          const payload = await apiPost('/handoff', { sessionId: store.sessionId, text })
          setNotice(payload.ok === true ? t('notice.handed') : t('notice.handoffFailed', { message: payload.error || '' }))
        } catch (failure) {
          setNotice(t('notice.handoffFailed', { message: failure.message || String(failure) }))
        } finally {
          setHandoffBusy(false)
        }
      }

      /** Copy one answer; reports failure instead of claiming success. */
      const copy = async text => {
        try {
          await navigator.clipboard.writeText(text)
          return true
        } catch {
          setNotice(t('notice.copyFailed'))
          return false
        }
      }

      const clearKey = async () => {
        try {
          await apiPost('/config', { clearKey: true })
          setSnapshot(current => current === null ? current : { ...current, configured: false, modelsSource: 'fallback', modelsError: '尚未配置 Kimi API Key' })
          setNotice(t('notice.keyCleared'))
        } catch (failure) {
          setNotice(failure.message || String(failure))
        }
      }

      const configured = snapshot !== null && snapshot.configured === true
      const conversations = snapshot === null ? [] : snapshot.conversations
      const activeMessages = active === null ? [] : active.messages
      const contextEnabled = snapshot !== null && snapshot.useContext === true
      const statusWarning = configured && snapshot !== null && snapshot.modelsSource === 'fallback' && snapshot.modelsError !== ''
      const readyFileCount = pendingFiles.filter(entry => entry.status === 'ready').length
      const uploadingFiles = pendingFiles.some(entry => entry.status === 'uploading')
      return h('div', { className: 'kw-page' },
        h('header', { className: 'kw-page-head' },
          h('span', { className: 'kw-page-logo' }, h(LogoIcon, { size: 20 })),
          h('div', { className: 'kw-page-title' },
            h('strong', null, t('app.title')),
            h('span', null, t('app.subtitle'))),
          h('span', { className: 'kw-spacer' }),
          configured
            ? h('select', {
                className: 'kw-model',
                value: model,
                'aria-label': t('settings.model'),
                onChange: event => { void saveModel(event.target.value) },
              }, modelsFor({ models: snapshot.models, model }).map(entry => h('option', { key: entry.id, value: entry.id }, entry.name === entry.id ? entry.id : entry.name)))
            : null),
        h('div', { className: 'kw-body' },
          h('aside', { className: 'kw-rail' },
            h('button', { type: 'button', className: 'kw-new', onClick: () => { void newConversation() } },
              h('span', { className: 'kw-plus' }, '+'),
              h('span', null, t('rail.new'))),
            h('div', { className: 'kw-rail-list' },
              conversations.length === 0
                ? h('p', { className: 'kw-empty-rail' }, t('rail.empty'))
                : conversations.map(entry => h('div', {
                    key: entry.id,
                    className: `kw-rail-item${active !== null && active.id === entry.id ? ' is-active' : ''}`,
                  },
                  h('button', {
                    type: 'button',
                    className: 'kw-rail-open',
                    onClick: () => { void openConversation(entry.id) },
                  },
                  h('span', { className: 'kw-rail-title' }, entry.title),
                  h('span', { className: 'kw-rail-sub' }, entry.preview === '' ? t('rail.count', { count: entry.messageCount }) : entry.preview)),
                  h('button', {
                    type: 'button',
                    className: `kw-rail-delete${confirmDelete === entry.id ? ' is-confirm' : ''}`,
                    title: confirmDelete === entry.id ? t('rail.deleteConfirm') : t('rail.delete'),
                    'aria-label': t('rail.delete'),
                    onClick: event => {
                      event.stopPropagation()
                      if (confirmDelete === entry.id) void removeConversation(entry.id)
                      else setConfirmDelete(entry.id)
                    },
                  }, confirmDelete === entry.id ? '!' : '×')))),
            h('div', { className: 'kw-rail-foot' },
              h('p', { className: 'kw-rail-hint' }, t('rail.hint')),
              configured
                ? h('button', { type: 'button', className: 'kw-ghost', onClick: () => setView(view === 'settings' ? 'chat' : 'settings') }, t('rail.settings'))
                : null)),
          h('main', { className: 'kw-main' },
            loadError === ''
              ? null
              : h('div', { className: 'kw-banner' },
                  h('span', null, t('notice.loadFailed', { message: loadError })),
                  h('button', { type: 'button', className: 'kw-ghost', onClick: () => { setLoadError(''); void refresh() } }, t('common.retry'))),
            notice === '' ? null : h('div', { className: 'kw-notice kw-notice-global', role: 'status' }, notice),
            snapshot === null
              ? h('div', { className: 'kw-loading' }, h('span', { className: 'kw-spinner' }), t('app.opening'))
              : !configured
                ? h(SetupCard, { baseURL: snapshot.baseURL, notify: setNotice, onSaved: () => { void refresh() } })
                : view === 'settings'
                  ? h(SettingsPanel, {
                      snapshot,
                      notify: setNotice,
                      onSaved: () => { void refresh() },
                      onClear: () => { void clearConversation() },
                      onRemove: () => { if (active !== null) void removeConversation(active.id) },
                      onClearKey: () => { void clearKey() },
                      onBack: () => setView('chat'),
                    })
                  : h('div', { className: 'kw-chat' },
                      h('div', { className: 'kw-scroll', ref: scrollRef },
                        activeMessages.length === 0 && !sending
                          ? h('div', { className: 'kw-welcome' },
                              h('div', { className: 'kw-welcome-mark' }, h(LogoIcon, { size: 40 })),
                              h('h2', null, t('chat.emptyTitle')),
                              h('p', null, t('chat.emptyHint')),
                              h('div', { className: 'kw-suggestions' },
                                ['chat.suggestion1', 'chat.suggestion2', 'chat.suggestion3'].map(key => h('button', {
                                  key,
                                  type: 'button',
                                  className: 'kw-suggestion',
                                  onClick: () => setDraft(t(key)),
                                }, t(key)))))
                          : h('div', { className: 'kw-thread' },
                              activeMessages.map(message => h(MessageCard, {
                                key: message.id,
                                message,
                                onCopy: copy,
                                onHandoff: text => { void handoff(text) },
                                handoffBusy,
                              })),
                              sending || remotePending
                                ? h('article', { className: 'kw-msg kw-msg-assistant kw-msg-streaming' },
                                    h('div', { className: 'kw-msg-avatar', 'aria-hidden': true }, h(MoonMark)),
                                    h('div', { className: 'kw-msg-main' },
                                      h('div', { className: 'kw-msg-meta' },
                                        h('span', { className: 'kw-msg-name' }, `Kimi${model ? ` · ${model}` : ''}`),
                                        streamReasoning === '' ? null : h('span', { className: 'kw-tag' }, t('chat.reasoning'))),
                                      streamReasoning === '' ? null : h('p', { className: 'kw-reasoning' }, streamReasoning),
                                      streamText === ''
                                        ? h('p', { className: 'kw-typing' }, h('span', { className: 'kw-spinner' }), t('chat.thinking'))
                                        : h(MessageBody, { text: streamText })))
                                : null)),
                      h('footer', { className: 'kw-composer' },
                        queued.length > 0 || paused
                          ? h('div', { className: 'kw-queue' },
                              h('span', { className: 'kw-queue-text' },
                                paused
                                  ? t('queue.paused')
                                  : queued.length === 0
                                    ? ''
                                    : t('queue.label', { count: queued.length, first: previewText(queued[0].text) || (queued[0].attachments || []).map(entry => entry.name).join('、') })),
                              paused
                                ? h('button', { type: 'button', className: 'kw-queue-action', onClick: () => runtime.resume() }, t('queue.resume'))
                                : null,
                              h('button', { type: 'button', className: 'kw-queue-action', onClick: () => runtime.clearQueue() }, t('queue.clear')))
                          : null,
                        pendingFiles.length > 0
                          ? h('div', { className: 'kw-pending-files' }, pendingFiles.map(entry => h('span', {
                              key: entry.localId,
                              className: `kw-pending-file is-${entry.status}`,
                              title: entry.error || entry.name,
                            },
                            entry.status === 'uploading' ? h('span', { className: 'kw-spinner' }) : h(ClipIcon, { size: 12 }),
                            h('span', { className: 'kw-pending-name' }, entry.name),
                            entry.status === 'ready'
                              ? h('span', { className: 'kw-pending-meta' },
                                  `${entry.kind === 'image' ? t('file.image') : t('file.doc')}${entry.chars ? ` · ${entry.chars}` : ''} · ${formatBytes(entry.size)}`)
                              : null,
                            entry.status === 'uploading' ? h('span', { className: 'kw-pending-meta' }, t('chat.uploading')) : null,
                            entry.status === 'error' ? h('span', { className: 'kw-pending-meta kw-pending-error' }, '!') : null,
                            h('button', {
                              type: 'button',
                              className: 'kw-pending-remove',
                              title: t('chat.removeFile'),
                              'aria-label': t('chat.removeFile'),
                              onClick: () => removePendingFile(entry.localId),
                            }, '×'))))
                          : null,
                        h('div', { className: 'kw-composer-box' },
                          h('textarea', {
                            className: 'kw-input',
                            value: draft,
                            rows: 1,
                            placeholder: t('chat.placeholder'),
                            'aria-label': t('chat.inputLabel'),
                            onChange: event => setDraft(event.target.value),
                            onKeyDown: event => {
                              if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                                event.preventDefault()
                                void send()
                              }
                            },
                          }),
                          h('div', { className: 'kw-composer-row' },
                            h('button', {
                              type: 'button',
                              className: 'kw-attach',
                              title: t('chat.attachTip'),
                              'aria-label': t('chat.attach'),
                              onClick: () => { if (fileInputRef.current !== null) fileInputRef.current.click() },
                            }, h(ClipIcon, { size: 15 })),
                            h('input', {
                              ref: fileInputRef,
                              type: 'file',
                              multiple: true,
                              style: { display: 'none' },
                              onChange: event => { void uploadFiles(event.target.files) },
                            }),
                            h('button', {
                              type: 'button',
                              className: `kw-context${contextEnabled ? ' is-on' : ''}`,
                              'aria-pressed': contextEnabled,
                              title: contextSessionId === '' ? t('chat.noSession') : t('chat.contextCount', { count: contextCount === null ? 0 : contextCount }),
                              onClick: async () => {
                                if (snapshot === null) return
                                const next = !contextEnabled
                                setSnapshot(current => current === null ? current : { ...current, useContext: next })
                                try {
                                  await apiPost('/config', { useContext: next })
                                } catch (failure) {
                                  setSnapshot(current => current === null ? current : { ...current, useContext: contextEnabled })
                                  setNotice(failure.message || String(failure))
                                }
                              },
                            }, h('span', { className: 'kw-dot' }), contextEnabled ? t('chat.contextOn') : t('chat.contextOff')),
                            contextEnabled
                              ? h('button', {
                                  type: 'button',
                                  className: 'kw-ghost kw-pick',
                                  title: t('picker.title'),
                                  onClick: () => setPickerOpen(true),
                                }, t('chat.pick'))
                              : null,
                            h('span', { className: 'kw-context-meta' },
                              contextSessionId === ''
                                ? t('chat.noSession')
                                : contextCount === null
                                  ? (contextTarget.id !== '' ? contextTarget.title : t('status.session', { id: contextSessionId.slice(-6) }))
                                  : contextCount === 0
                                    ? t('chat.contextEmpty')
                                    : `${contextTarget.id !== '' ? `${contextTarget.title} · ` : ''}${t('chat.contextCount', { count: contextCount })}`),
                            h('span', { className: 'kw-spacer' }),
                            sending
                              ? h(React.Fragment, null,
                                  draft.trim() === '' && readyFileCount === 0
                                    ? null
                                    : h('button', {
                                        type: 'button',
                                        className: 'kw-send',
                                        onClick: () => { void send() },
                                      }, h(SendIcon), h('span', null, t('chat.queue'))),
                                  h('button', { type: 'button', className: 'kw-send is-stop', onClick: stop, title: t('chat.stop') }, h(StopIcon), h('span', null, t('chat.stop'))))
                              : h('button', {
                                  type: 'button',
                                  className: 'kw-send',
                                  disabled: (draft.trim() === '' && readyFileCount === 0) || uploadingFiles,
                                  onClick: () => { void send() },
                                }, h(SendIcon), h('span', null, remotePending ? t('chat.queue') : t('chat.send'))))))))),
        h('footer', { className: 'kw-statusbar' },
          h('span', { className: `kw-status-dot${statusWarning ? ' is-warn' : configured ? ' is-on' : ''}` }),
          h('span', { title: statusWarning && snapshot !== null ? snapshot.modelsError : undefined },
            configured ? (statusWarning ? t('status.warn') : t('status.ready')) : t('status.missing')),
          h('span', { className: 'kw-status-sep' }),
          h('span', null, snapshot === null ? '' : t('status.models', { count: snapshot.models.length })),
          h('span', { className: 'kw-spacer' }),
          h('span', null, store.sessionId === '' ? t('status.noSession') : t('status.session', { id: store.sessionId.slice(-6) }))),
        pickerOpen
          ? h('div', {
              className: 'kw-picker-overlay',
              onPointerDown: event => { if (event.target === event.currentTarget) setPickerOpen(false) },
            },
            h('div', { className: 'kw-picker', role: 'dialog', 'aria-label': t('picker.title') },
              h('div', { className: 'kw-picker-head' },
                h('strong', null, t('picker.title')),
                h('button', {
                  type: 'button',
                  className: 'kw-ghost kw-picker-close',
                  'aria-label': t('picker.close'),
                  onClick: () => setPickerOpen(false),
                }, '×')),
              h('input', {
                className: 'kw-picker-search',
                autoFocus: true,
                value: pickerQuery,
                placeholder: t('picker.search'),
                'aria-label': t('picker.search'),
                onChange: event => setPickerQuery(event.target.value),
              }),
              h('p', { className: 'kw-picker-hint' }, t('picker.hint')),
              h('div', { className: 'kw-picker-list' },
                h('button', {
                  type: 'button',
                  className: `kw-picker-item${contextTarget.id === '' ? ' is-active' : ''}`,
                  onClick: () => pickContext(null),
                },
                h('span', { className: 'kw-picker-title' }, t('picker.current')),
                h('span', { className: 'kw-picker-sub' }, store.sessionId === '' ? '—' : store.sessionId.slice(-8))),
                pickerLoading
                  ? h('p', { className: 'kw-picker-empty' }, t('picker.loading'))
                  : pickerItems.length === 0
                    ? h('p', { className: 'kw-picker-empty' }, t('picker.empty'))
                    : pickerItems.map(item => h('button', {
                        key: item.id,
                        type: 'button',
                        className: `kw-picker-item${contextTarget.id === item.id ? ' is-active' : ''}`,
                        onClick: () => pickContext(item),
                      },
                      h('span', { className: 'kw-picker-title' }, item.title !== '' ? item.title : item.id.slice(-8)),
                      h('span', { className: 'kw-picker-sub' }, `${item.id.slice(-8)}${item.cwd ? ` · ${item.cwd}` : ''}`),
                      item.live ? h('span', { className: 'kw-picker-live' }, t('picker.live')) : null)))))
          : null)
    }

    /** Left-sidebar icon: the shell draws the labeled navigation row around it. */
    function KimiSidebarIcon(props) {
      useLocale()
      const size = props !== null && typeof props === 'object' && typeof props.size === 'number' ? props.size : 16
      const active = props !== null && typeof props === 'object' && props.active === true
      return h('span', { className: `kw-nav-icon${active ? ' is-active' : ''}` }, h(LogoIcon, { size }))
    }

    /**
     * Invisible Session-scoped bridge: mirrors the selected Session into the
     * root-scoped workspace so handoff and context stay pointed at it.
     */
    function SessionBridge(props) {
      const sessionId = props !== null && typeof props === 'object' ? props.sessionId : undefined
      useEffect(() => {
        if (typeof sessionId === 'string' && sessionId !== '') store.setSession(sessionId)
      }, [sessionId])
      return null
    }

    /** Frame-wide completion toasts; one click opens the Kimi panel. */
    function CompletionToasts() {
      useLocale()
      const [items, setItems] = useState(toastRuntime.items)
      useEffect(() => {
        setItems(toastRuntime.items)
        return toastRuntime.subscribe(next => setItems(next))
      }, [])
      if (items.length === 0) return null
      return h('div', { className: 'kw-toasts' }, items.map(item => h('div', {
        key: item.id,
        className: 'kw-toast',
        role: 'status',
      },
      h('div', { className: 'kw-toast-body' },
        h('strong', null, item.kind === 'done' ? t('toast.done') : item.kind === 'stopped' ? t('toast.stopped') : t('toast.error')),
        item.text === '' || item.text === undefined ? null : h('span', null, item.text)),
      h('button', {
        type: 'button',
        className: 'kw-toast-open',
        onClick: () => {
          toastRuntime.dismiss(item.id)
          showWorkspace()
        },
      }, t('toast.open')),
      h('button', {
        type: 'button',
        className: 'kw-toast-close',
        'aria-label': t('toast.dismiss'),
        onClick: () => toastRuntime.dismiss(item.id),
      }, '×'))))
    }

    const STYLE = `
.kw-nav-icon{display:inline-flex;align-items:center;justify-content:center;flex:none;color:var(--dsw-alias-brand-primary,#7c8cf8);opacity:.9}
.kw-nav-icon.is-active{opacity:1}
.kw-page{display:flex;flex-direction:column;flex:1 1 auto;width:100%;height:100%;min-height:0;overflow:hidden;
  font-family:inherit;font-size:13px;line-height:1.55;background:transparent;
  color:var(--dsw-alias-label-primary,#eee)}
.kw-page *{box-sizing:border-box}
.kw-page-head{display:flex;align-items:center;gap:10px;height:46px;flex:none;padding:0 16px;
  border-bottom:1px solid var(--dsw-alias-border-l1,rgba(255,255,255,.08));
  background:color-mix(in srgb,var(--dsw-alias-bg-layer-2,#232329) 52%,transparent);
  backdrop-filter:blur(16px) saturate(1.15);-webkit-backdrop-filter:blur(16px) saturate(1.15)}
.kw-page-logo{display:flex;align-items:center;justify-content:center;width:28px;height:28px;border-radius:9px;
  background:color-mix(in srgb,var(--dsw-alias-brand-primary,#7c8cf8) 16%,transparent);color:var(--dsw-alias-brand-primary,#7c8cf8)}
.kw-page-title{display:flex;flex-direction:column;min-width:0;line-height:1.2}
.kw-page-title strong{font-size:13px;font-weight:600;white-space:nowrap}
.kw-page-title span{font-size:10.5px;color:var(--dsw-alias-label-secondary,#a9a9b3);white-space:nowrap}
.kw-model{max-width:200px;height:27px;padding:0 8px;border-radius:8px;font:inherit;font-size:11.5px;
  background:color-mix(in srgb,var(--dsw-alias-bg-base,#141419) 70%,transparent);color:var(--dsw-alias-label-secondary,#c8c8d0);
  border:1px solid var(--dsw-alias-border-l1,rgba(255,255,255,.1));cursor:pointer}
.kw-model:hover{color:var(--dsw-alias-label-primary,#eee)}
.kw-body{display:flex;flex:1;min-height:0}
.kw-rail{display:flex;flex-direction:column;gap:8px;width:214px;flex:none;padding:10px 8px;
  border-right:1px solid var(--dsw-alias-border-l1,rgba(255,255,255,.08));
  background:color-mix(in srgb,var(--dsw-specific-sidebar-fill,#141419) 58%,transparent);
  backdrop-filter:blur(16px) saturate(1.1);-webkit-backdrop-filter:blur(16px) saturate(1.1)}
.kw-new{display:flex;align-items:center;gap:8px;width:100%;height:32px;padding:0 10px;border-radius:9px;cursor:pointer;
  font:inherit;font-size:12.5px;font-weight:600;color:var(--dsw-alias-brand-primary,#8a9bff);
  border:1px dashed color-mix(in srgb,var(--dsw-alias-brand-primary,#7c8cf8) 45%,transparent);
  background:color-mix(in srgb,var(--dsw-alias-brand-primary,#7c8cf8) 8%,transparent)}
.kw-new:hover{background:color-mix(in srgb,var(--dsw-alias-brand-primary,#7c8cf8) 15%,transparent)}
.kw-plus{font-size:15px;line-height:1;font-weight:400}
.kw-rail-list{display:flex;flex-direction:column;gap:2px;flex:1;min-height:0;overflow:auto;padding-right:2px;
  scrollbar-width:thin;scrollbar-color:var(--dsw-alias-border-l2,transparent) transparent}
.kw-rail-item{position:relative;display:flex;align-items:center;border-radius:9px}
.kw-rail-item:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary,#eee) 6%,transparent)}
.kw-rail-item.is-active{background:color-mix(in srgb,var(--dsw-alias-brand-primary,#7c8cf8) 16%,transparent)}
.kw-rail-open{display:flex;flex-direction:column;gap:1px;flex:1;min-width:0;padding:7px 26px 7px 9px;border:0;border-radius:9px;
  background:transparent;color:inherit;text-align:left;cursor:pointer;font:inherit}
.kw-rail-title{font-size:12px;font-weight:600;color:var(--dsw-alias-label-primary,#eee);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.kw-rail-sub{font-size:10.5px;color:var(--dsw-alias-label-secondary,#9a9aa4);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.kw-rail-delete{position:absolute;right:4px;top:50%;transform:translateY(-50%);width:18px;height:18px;padding:0;border:0;border-radius:5px;
  background:transparent;color:var(--dsw-alias-label-secondary,#9a9aa4);font-size:12px;line-height:1;cursor:pointer;opacity:0;transition:opacity .12s}
.kw-rail-item:hover .kw-rail-delete,.kw-rail-delete:focus-visible{opacity:1}
.kw-rail-delete:hover{background:color-mix(in srgb,var(--dsw-alias-state-error-primary,#e5484d) 20%,transparent);color:var(--dsw-alias-state-error-primary,#ff6369)}
.kw-rail-delete.is-confirm{opacity:1;background:var(--dsw-alias-state-error-primary,#e5484d);color:#fff}
.kw-rail-foot{display:flex;flex-direction:column;gap:8px;padding-top:6px;border-top:1px solid var(--dsw-alias-border-l1,rgba(255,255,255,.07))}
.kw-rail-hint{margin:0;font-size:10.5px;line-height:1.45;color:var(--dsw-alias-label-secondary,#8f8f99)}
.kw-empty-rail{margin:8px 4px;font-size:11.5px;color:var(--dsw-alias-label-secondary,#8f8f99)}
.kw-ghost{height:26px;padding:0 9px;border-radius:7px;border:1px solid var(--dsw-alias-border-l1,rgba(255,255,255,.12));
  background:transparent;color:var(--dsw-alias-label-secondary,#b6b6bd);font:inherit;font-size:11.5px;cursor:pointer}
.kw-ghost:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary,#eee) 8%,transparent);color:var(--dsw-alias-label-primary,#eee)}
.kw-ghost:disabled{opacity:.5;cursor:default}
.kw-ghost-danger:hover{border-color:var(--dsw-alias-state-error-primary,#e5484d);color:var(--dsw-alias-state-error-primary,#ff6369);background:color-mix(in srgb,var(--dsw-alias-state-error-primary,#e5484d) 12%,transparent)}
.kw-main{display:flex;flex-direction:column;flex:1;min-width:0;min-height:0;background:transparent}
.kw-banner{display:flex;align-items:center;gap:10px;padding:8px 14px;font-size:11.5px;
  color:var(--dsw-alias-state-error-primary,#ff6369);
  background:color-mix(in srgb,var(--dsw-alias-state-error-primary,#e5484d) 10%,transparent);
  border-bottom:1px solid var(--dsw-alias-border-l1,rgba(255,255,255,.08))}
.kw-loading{display:flex;align-items:center;justify-content:center;gap:9px;height:100%;color:var(--dsw-alias-label-secondary,#a9a9b3);font-size:12px}
.kw-spinner{display:inline-block;width:12px;height:12px;border-radius:50%;
  border:1.6px solid color-mix(in srgb,var(--dsw-alias-label-primary,#eee) 25%,transparent);
  border-top-color:var(--dsw-alias-brand-primary,#8a9bff);animation:kw-spin .8s linear infinite;flex:none}
@keyframes kw-spin{to{transform:rotate(360deg)}}
.kw-chat{display:flex;flex-direction:column;flex:1;min-height:0}
.kw-scroll{flex:1;min-height:0;overflow-y:auto;padding:16px 20px 6px;scrollbar-width:thin;scrollbar-color:var(--dsw-alias-border-l2,transparent) transparent}
.kw-thread{display:flex;flex-direction:column;gap:18px;max-width:760px;margin:0 auto;padding-bottom:6px}
.kw-welcome{display:flex;flex-direction:column;align-items:center;text-align:center;gap:6px;max-width:520px;margin:7vh auto 0}
.kw-welcome-mark{display:flex;align-items:center;justify-content:center;width:64px;height:64px;border-radius:18px;
  background:color-mix(in srgb,var(--dsw-alias-brand-primary,#7c8cf8) 12%,transparent);margin-bottom:4px}
.kw-welcome h2{margin:0;font-size:17px;font-weight:650}
.kw-welcome p{margin:0;font-size:12px;line-height:1.6;color:var(--dsw-alias-label-secondary,#a9a9b3)}
.kw-suggestions{display:flex;flex-direction:column;gap:6px;width:100%;margin-top:14px}
.kw-suggestion{padding:9px 12px;border-radius:10px;text-align:left;cursor:pointer;font:inherit;font-size:12px;
  color:var(--dsw-alias-label-secondary,#c5c5cc);border:1px solid var(--dsw-alias-border-l1,rgba(255,255,255,.1));
  background:color-mix(in srgb,var(--dsw-alias-bg-layer-2,#232329) 45%,transparent)}
.kw-suggestion:hover{border-color:color-mix(in srgb,var(--dsw-alias-brand-primary,#7c8cf8) 50%,transparent);color:var(--dsw-alias-label-primary,#eee)}
.kw-msg{display:flex;gap:10px;align-items:flex-start}
.kw-msg-avatar{display:flex;align-items:center;justify-content:center;flex:none;width:26px;height:26px;border-radius:8px;margin-top:2px;
  background:color-mix(in srgb,var(--dsw-alias-brand-primary,#7c8cf8) 14%,transparent);color:var(--dsw-alias-brand-primary,#8a9bff);font-size:10px;font-weight:700}
.kw-msg-user .kw-msg-avatar{background:color-mix(in srgb,var(--dsw-alias-label-primary,#eee) 10%,transparent);color:var(--dsw-alias-label-secondary,#c5c5cc)}
.kw-msg-main{flex:1;min-width:0;display:flex;flex-direction:column;gap:5px}
.kw-msg-meta{display:flex;align-items:center;gap:6px;font-size:10.5px;color:var(--dsw-alias-label-secondary,#9a9aa4)}
.kw-msg-name{font-weight:600;color:var(--dsw-alias-label-secondary,#b6b6bd)}
.kw-tag{padding:0 5px;border-radius:4px;font-size:9.5px;line-height:15px;
  background:color-mix(in srgb,var(--dsw-alias-label-primary,#eee) 8%,transparent);color:var(--dsw-alias-label-secondary,#b6b6bd)}
.kw-tag-error{background:color-mix(in srgb,var(--dsw-alias-state-error-primary,#e5484d) 18%,transparent);color:var(--dsw-alias-state-error-primary,#ff8a8f)}
.kw-md{font-size:13px;line-height:1.62}
.kw-text{margin:0}
.kw-line{margin:0;white-space:pre-wrap;overflow-wrap:anywhere}
.kw-line-empty{height:.5em}
.kw-code{position:relative;margin:8px 0;padding:12px 12px 10px;border-radius:10px;overflow-x:auto;
  background:color-mix(in srgb,var(--dsw-alias-label-primary,#eee) 8%,transparent);
  border:1px solid var(--dsw-alias-border-l2,rgba(255,255,255,.14))}
.kw-code code{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:11.5px;line-height:1.55;white-space:pre;color:var(--dsw-alias-label-primary,#e6e6ec)}
.kw-code-lang{position:absolute;top:4px;right:8px;font-size:9.5px;color:var(--dsw-alias-label-secondary,#7f7f8a);text-transform:uppercase;letter-spacing:.04em}
.kw-msg-actions{display:flex;gap:4px;opacity:0;transition:opacity .12s}
.kw-msg:hover .kw-msg-actions,.kw-msg-actions:focus-within{opacity:1}
.kw-msg-streaming .kw-msg-actions{display:none}
.kw-reasoning{margin:0;padding:6px 9px;border-radius:8px;font-size:11.5px;line-height:1.55;white-space:pre-wrap;overflow-wrap:anywhere;
  color:var(--dsw-alias-label-secondary,#a9a9b3);background:color-mix(in srgb,var(--dsw-alias-label-primary,#eee) 4%,transparent)}
.kw-typing{display:flex;align-items:center;gap:8px;margin:0;font-size:12px;color:var(--dsw-alias-label-secondary,#a9a9b3)}
.kw-msg-error .kw-md{color:var(--dsw-alias-state-error-primary,#ff8a8f)}
.kw-composer{flex:none;padding:6px 20px 12px}
.kw-notice{max-width:760px;margin:0 auto 6px;padding:6px 10px;border-radius:8px;font-size:11.5px;
  color:var(--dsw-alias-label-secondary,#c5c5cc);background:color-mix(in srgb,var(--dsw-alias-brand-primary,#7c8cf8) 12%,transparent)}
.kw-notice-global{margin:8px 20px 0;max-width:none}
.kw-attach{display:inline-flex;align-items:center;justify-content:center;flex:none;width:26px;height:26px;padding:0;border-radius:7px;border:0;background:transparent;color:var(--dsw-alias-label-secondary,#a9a9b3);cursor:pointer}
.kw-attach:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary,#eee) 9%,transparent);color:var(--dsw-alias-label-primary,#eee)}
.kw-pending-files{display:flex;flex-wrap:wrap;gap:6px;max-width:760px;margin:0 auto 6px}
.kw-pending-file{display:inline-flex;align-items:center;gap:5px;max-width:300px;padding:4px 6px 4px 8px;border-radius:8px;font-size:10.5px;
  border:1px solid var(--dsw-alias-border-l2,rgba(255,255,255,.16));color:var(--dsw-alias-label-secondary,#b6b6bd);
  background:color-mix(in srgb,var(--dsw-alias-bg-layer-2,#232329) 55%,transparent)}
.kw-pending-file.is-error{border-color:var(--dsw-alias-state-error-primary,#e5484d);color:var(--dsw-alias-state-error-primary,#ff8a8f)}
.kw-pending-name{max-width:150px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--dsw-alias-label-primary,#eee)}
.kw-pending-meta{white-space:nowrap}
.kw-pending-error{color:var(--dsw-alias-state-error-primary,#ff8a8f)}
.kw-pending-remove{flex:none;width:16px;height:16px;padding:0;border:0;border-radius:4px;background:transparent;color:var(--dsw-alias-label-secondary,#9a9aa4);font-size:11px;line-height:1;cursor:pointer}
.kw-pending-remove:hover{background:color-mix(in srgb,var(--dsw-alias-state-error-primary,#e5484d) 18%,transparent);color:var(--dsw-alias-state-error-primary,#ff8a8f)}
.kw-attachments{display:flex;flex-wrap:wrap;gap:5px;margin-top:2px}
.kw-attachment{display:inline-flex;align-items:center;gap:4px;max-width:280px;padding:2px 7px;border-radius:6px;font-size:10.5px;
  border:1px solid var(--dsw-alias-border-l1,rgba(255,255,255,.12));color:var(--dsw-alias-label-secondary,#b6b6bd);
  background:color-mix(in srgb,var(--dsw-alias-label-primary,#eee) 5%,transparent)}
.kw-attachment-name{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.kw-attachment-note{font-size:9px;color:var(--dsw-alias-state-warn-primary,#e3b341)}
.kw-queue{display:flex;align-items:center;gap:8px;max-width:760px;margin:0 auto 6px;padding:5px 8px 5px 10px;border-radius:9px;
  font-size:10.5px;color:var(--dsw-alias-label-secondary,#a9a9b3);
  border:1px dashed color-mix(in srgb,var(--dsw-alias-brand-primary,#7c8cf8) 40%,transparent);
  background:color-mix(in srgb,var(--dsw-alias-brand-primary,#7c8cf8) 8%,transparent)}
.kw-queue-text{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.kw-queue-action{flex:none;height:20px;padding:0 7px;border-radius:6px;cursor:pointer;font:inherit;font-size:10px;
  border:1px solid var(--dsw-alias-border-l1,rgba(255,255,255,.12));background:transparent;color:var(--dsw-alias-label-secondary,#b6b6bd)}
.kw-queue-action:hover{color:var(--dsw-alias-label-primary,#eee);background:color-mix(in srgb,var(--dsw-alias-label-primary,#eee) 8%,transparent)}
.kw-picker-overlay{position:fixed;inset:0;z-index:90;display:flex;align-items:center;justify-content:center;padding:24px;
  background:color-mix(in srgb,#000 38%,transparent)}
.kw-picker{display:flex;flex-direction:column;gap:10px;width:min(460px,100%);max-height:min(560px,80vh);padding:16px;border-radius:14px;
  border:1px solid var(--dsw-alias-border-l2,rgba(255,255,255,.16));
  background:var(--dsw-alias-bg-overlay,#1f1f26);color:var(--dsw-alias-label-primary,#eee);
  box-shadow:0 24px 64px rgba(0,0,0,.42)}
.kw-picker-head{display:flex;align-items:center;justify-content:space-between;gap:10px;font-size:13px}
.kw-picker-close{width:24px;height:24px;padding:0;font-size:14px}
.kw-picker-search{height:32px;padding:0 10px;border-radius:8px;font:inherit;font-size:12px;
  background:color-mix(in srgb,var(--dsw-alias-bg-base,#141419) 70%,transparent);color:var(--dsw-alias-label-primary,#eee);
  border:1px solid var(--dsw-alias-border-l2,rgba(255,255,255,.14))}
.kw-picker-search:focus{outline:none;border-color:color-mix(in srgb,var(--dsw-alias-brand-primary,#7c8cf8) 60%,transparent)}
.kw-picker-hint{margin:0;font-size:10.5px;line-height:1.45;color:var(--dsw-alias-label-secondary,#8f8f99)}
.kw-picker-list{display:flex;flex-direction:column;gap:2px;min-height:0;overflow:auto;padding-right:2px}
.kw-picker-item{display:flex;flex-direction:column;gap:1px;align-items:flex-start;position:relative;padding:7px 9px;border:0;border-radius:8px;
  background:transparent;color:inherit;text-align:left;cursor:pointer;font:inherit}
.kw-picker-item:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary,#eee) 7%,transparent)}
.kw-picker-item.is-active{background:color-mix(in srgb,var(--dsw-alias-brand-primary,#7c8cf8) 15%,transparent)}
.kw-picker-title{font-size:12px;font-weight:600;max-width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.kw-picker-sub{font-size:10.5px;color:var(--dsw-alias-label-secondary,#9a9aa4);max-width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.kw-picker-live{position:absolute;right:9px;top:9px;font-size:9.5px;color:var(--dsw-alias-state-success-primary,#3fb950)}
.kw-picker-empty{margin:6px 2px;font-size:11.5px;color:var(--dsw-alias-label-secondary,#9a9aa4)}
.kw-composer-box{max-width:760px;margin:0 auto;border:1px solid var(--dsw-alias-border-l2,rgba(255,255,255,.14));border-radius:14px;
  background:color-mix(in srgb,var(--dsw-alias-bg-layer-2,#232329) 58%,transparent);
  backdrop-filter:blur(14px) saturate(1.1);-webkit-backdrop-filter:blur(14px) saturate(1.1);
  padding:8px 8px 6px;transition:border-color .15s}
.kw-composer-box:focus-within{border-color:color-mix(in srgb,var(--dsw-alias-brand-primary,#7c8cf8) 65%,transparent)}
.kw-input{display:block;width:100%;min-height:34px;max-height:150px;padding:4px 6px;border:0;resize:none;outline:none;
  background:transparent;color:var(--dsw-alias-label-primary,#eee);font:inherit;font-size:13px;line-height:1.55;field-sizing:content}
.kw-input::placeholder{color:var(--dsw-alias-label-secondary,#8f8f99)}
.kw-composer-row{display:flex;align-items:center;gap:7px;padding:2px 2px 0;flex-wrap:wrap;row-gap:6px}
.kw-context{display:inline-flex;align-items:center;gap:5px;height:23px;padding:0 8px;border-radius:6px;cursor:pointer;font:inherit;font-size:10.5px;
  border:1px solid var(--dsw-alias-border-l1,rgba(255,255,255,.1));background:transparent;color:var(--dsw-alias-label-secondary,#9a9aa4)}
.kw-context.is-on{border-color:color-mix(in srgb,var(--dsw-alias-state-success-primary,#3fb950) 45%,transparent);
  color:var(--dsw-alias-state-success-primary,#56d364);background:color-mix(in srgb,var(--dsw-alias-state-success-primary,#3fb950) 10%,transparent)}
.kw-dot{width:5px;height:5px;border-radius:50%;background:currentColor;flex:none}
.kw-context-meta{font-size:10px;color:var(--dsw-alias-label-secondary,#7f7f8a);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.kw-spacer{flex:1}
.kw-send{display:inline-flex;align-items:center;gap:5px;height:28px;padding:0 12px;border:0;border-radius:8px;cursor:pointer;
  font:inherit;font-size:12px;font-weight:600;color:var(--dsw-alias-label-primary-foreground,#fff);background:var(--dsw-alias-brand-primary,#5b74f0)}
.kw-send:hover:not(:disabled){filter:brightness(1.08)}
.kw-send:disabled{opacity:.45;cursor:default}
.kw-send.is-stop{color:#fff;background:color-mix(in srgb,var(--dsw-alias-state-error-primary,#e5484d) 85%,#000)}
.kw-statusbar{display:flex;align-items:center;gap:7px;flex:none;height:26px;padding:0 12px;font-size:10.5px;
  color:var(--dsw-alias-label-secondary,#8f8f99);border-top:1px solid var(--dsw-alias-border-l1,rgba(255,255,255,.08));
  background:color-mix(in srgb,var(--dsw-alias-bg-layer-2,#232329) 42%,transparent)}
.kw-status-dot{width:6px;height:6px;border-radius:50%;background:var(--dsw-alias-state-idle-primary,#8b8b93);flex:none}
.kw-status-dot.is-on{background:var(--dsw-alias-state-success-primary,#3fb950);box-shadow:0 0 0 3px color-mix(in srgb,var(--dsw-alias-state-success-primary,#3fb950) 18%,transparent)}
.kw-status-dot.is-warn{background:var(--dsw-alias-state-warn-primary,#e3b341)}
.kw-status-sep{width:1px;height:10px;background:var(--dsw-alias-border-l1,rgba(255,255,255,.12))}
.kw-setup{display:flex;flex-direction:column;gap:10px;width:min(430px,86%);margin:7vh auto 0;text-align:left}
.kw-setup-mark{display:flex;align-items:center;justify-content:center;width:54px;height:54px;border-radius:16px;
  background:color-mix(in srgb,var(--dsw-alias-brand-primary,#7c8cf8) 13%,transparent)}
.kw-setup h2{margin:2px 0 0;font-size:16px;font-weight:650}
.kw-setup-hint{margin:0;font-size:11.5px;line-height:1.6;color:var(--dsw-alias-label-secondary,#a9a9b3)}
.kw-field{display:flex;flex-direction:column;gap:4px;font-size:11px;color:var(--dsw-alias-label-secondary,#a9a9b3)}
.kw-field input,.kw-field select{height:32px;padding:0 10px;border-radius:8px;font:inherit;font-size:12px;
  background:color-mix(in srgb,var(--dsw-alias-bg-base,#141419) 75%,transparent);color:var(--dsw-alias-label-primary,#eee);
  border:1px solid var(--dsw-alias-border-l2,rgba(255,255,255,.14))}
.kw-field input:focus,.kw-field select:focus{outline:none;border-color:color-mix(in srgb,var(--dsw-alias-brand-primary,#7c8cf8) 65%,transparent)}
.kw-check{display:flex;align-items:center;gap:7px;font-size:11.5px;color:var(--dsw-alias-label-secondary,#b6b6bd);cursor:pointer}
.kw-check input{accent-color:var(--dsw-alias-brand-primary,#5b74f0)}
.kw-primary{align-self:flex-start;height:32px;padding:0 16px;border:0;border-radius:8px;cursor:pointer;
  font:inherit;font-size:12px;font-weight:600;color:var(--dsw-alias-label-primary-foreground,#fff);background:var(--dsw-alias-brand-primary,#5b74f0)}
.kw-primary:hover:not(:disabled){filter:brightness(1.08)}
.kw-primary:disabled{opacity:.5;cursor:default}
.kw-link{align-self:flex-start;padding:0;border:0;background:transparent;color:var(--dsw-alias-brand-primary,#8a9bff);font:inherit;font-size:10.5px;text-decoration:underline;text-underline-offset:2px;cursor:pointer}
.kw-link:hover{filter:brightness(1.15)}
.kw-error{margin:0;font-size:11px;color:var(--dsw-alias-state-error-primary,#ff6369)}
.kw-settings{display:flex;flex-direction:column;gap:12px;width:min(460px,88%);margin:5vh auto 0}
.kw-settings-head{display:flex;align-items:center;justify-content:space-between;gap:10px}
.kw-settings-head h2{margin:0;font-size:16px;font-weight:650}
.kw-danger{margin-top:6px;padding-top:12px;border-top:1px solid var(--dsw-alias-border-l1,rgba(255,255,255,.08));display:flex;flex-direction:column;gap:8px}
.kw-danger h3{margin:0;font-size:11.5px;font-weight:600;color:var(--dsw-alias-state-error-primary,#ff6369)}
.kw-danger-row{display:flex;gap:8px;flex-wrap:wrap}
.kw-toasts{position:fixed;right:20px;bottom:64px;z-index:80;display:flex;flex-direction:column;gap:8px;pointer-events:none;font-family:inherit}
.kw-toast{pointer-events:auto;display:flex;align-items:center;gap:10px;max-width:min(380px,calc(100vw - 40px));
  padding:9px 8px 9px 12px;border-radius:12px;
  border:1px solid var(--dsw-alias-border-l2,rgba(255,255,255,.16));
  background:color-mix(in srgb,var(--dsw-alias-bg-layer-2,#232329) 84%,transparent);
  backdrop-filter:blur(16px) saturate(1.15);-webkit-backdrop-filter:blur(16px) saturate(1.15);
  box-shadow:0 12px 32px rgba(0,0,0,.28);color:var(--dsw-alias-label-primary,#eee);animation:kw-toast-in .18s ease-out}
@keyframes kw-toast-in{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}
.kw-toast-body{display:flex;flex-direction:column;gap:1px;min-width:0;flex:1}
.kw-toast-body strong{font-size:12px;font-weight:600;white-space:nowrap}
.kw-toast-body span{font-size:10.5px;line-height:1.4;color:var(--dsw-alias-label-secondary,#a9a9b3);overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
.kw-toast-open{flex:none;height:24px;padding:0 9px;border-radius:7px;cursor:pointer;font:inherit;font-size:11px;
  border:1px solid var(--dsw-alias-border-l1,rgba(255,255,255,.14));background:transparent;color:var(--dsw-alias-brand-primary,#8a9bff)}
.kw-toast-open:hover{background:color-mix(in srgb,var(--dsw-alias-brand-primary,#7c8cf8) 14%,transparent)}
.kw-toast-close{flex:none;width:20px;height:20px;padding:0;border:0;border-radius:6px;background:transparent;cursor:pointer;
  color:var(--dsw-alias-label-secondary,#9a9aa4);font-size:13px;line-height:1}
.kw-toast-close:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary,#eee) 9%,transparent);color:var(--dsw-alias-label-primary,#eee)}
@media (max-width:760px){
  .kw-rail{width:150px}
  .kw-page-title span{display:none}
  .kw-model{max-width:120px}
  .kw-rail-hint{display:none}
  .kw-context-meta{display:none}
}
`

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        if (typeof document === 'undefined' || document.body === null) return
        showWorkspace = () => { ctx.get('layout')?.selectPanel?.('kimi-workspace') }
        ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'kimi-workspace: dictionaries')
        translate = ctx.locale.bind(NS)
        ctx.effect(() => ctx.locale.subscribe(() => {
          for (const listener of Array.from(localeListeners)) listener()
        }), 'kimi-workspace: locale listeners')

        const style = document.createElement('style')
        style.id = STYLE_ID
        style.textContent = STYLE
        for (const stale of Array.from(document.querySelectorAll(`#${STYLE_ID}`))) stale.remove()
        document.head.appendChild(style)
        ctx.effect(() => () => style.remove(), 'kimi-workspace: styles')

        ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
          name: 'sidebar.panellist',
          id: 'kimi-workspace',
          order: 30,
          label: () => t('app.title'),
        }, KimiSidebarIcon))

        ctx.slots.inject('main', () => ctx.slots.register({
          name: 'main',
          key: 'kimi-workspace',
        }, KimiWorkspace))

        ctx.slots.inject('conversation.session.header.utilities', () => ctx.slots.register({
          name: 'conversation.session.header.utilities',
          id: 'kimi-workspace-session',
          order: 40,
        }, SessionBridge))

        ctx.slots.inject('shell.overlay', () => ctx.slots.register({
          name: 'shell.overlay',
          id: 'kimi-workspace-toast',
          order: 45,
        }, CompletionToasts))
      },
    }
  },
})
