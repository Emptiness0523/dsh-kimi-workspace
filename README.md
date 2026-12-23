# Kimi 工作区（dsh-kimi-workspace）

在 DeepSeek Harness 左侧边栏里常驻一个 **「Kimi 工作区」** 入口：点开后在中间面板打开完整工作区——左侧对话列表、流式回答、API Key 设置，并与正在运行的 DSH 智能体**双向协作**。

仓库：<https://github.com/Emptiness0523/dsh-kimi-workspace>

## 安装

1. 把本仓库克隆或下载到本机任意目录。
2. 在 DSH 的 **设置 → 插件 → 添加插件** 中选择这个目录（或使用 `plugin_manager` 的 `install_bundle` 指向该目录）。
3. 启用后左侧栏出现「Kimi 工作区」，点开按提示填 Moonshot API Key。

要求 DSH 提供左侧栏全局面板扩展位（`sidebar.panellist` + `main`），本插件在 `0.2.2-rc.5` 与 `0.3.0-rc.4` 桌面版上验证过。

## 打开方式

1. 在左侧栏找到带月亮图标的 **「Kimi 工作区」** 一行（和 Plugins、Automation tasks 同级）。
2. 点击后中间面板切换到 Kimi 工作区；再点左侧的会话即可回到对话。
3. 首次使用会要求填写 Moonshot API Key（`sk-…`），保存时会调用 `/models` 校验。
4. 开始和 Kimi 对话；窗口宽度随主面板自适应，窄屏时对话列表收窄。

## 和 DSH 智能体协作

| 方向 | 用法 |
| --- | --- |
| Kimi → DSH | 每条 Kimi 回答下的 **交给 DSH**：把该回答排成当前会话的下一条用户消息，智能体随即开始处理。 |
| DSH → Kimi | 输入框上方 **带上 DSH 会话**：默认带当前会话，点「选择」可以从**任意 DSH 会话**（包括已归档/未打开的历史会话）里挑一个，把最近 16 条消息作为上下文一起发给 Kimi；状态栏显示抓到的条数。 |
| 智能体 → Kimi | 智能体可调用 `kimi_ask` 工具向 Kimi 提问（`question`、可选 `context` / `model`），回答直接回到智能体的工具结果里。 |
| 记录 | 智能体与 Kimi 的每次往来都会写进「与 DSH 协作」对话，在工作区里可回看。 |

工作区是全局面板，所以选中哪个会话由一个小型桥接组件记录：只要你在 DSH 里打开过会话，上下文和转交就会指向最近的那一个。

Kimi 生成过程中可以切到别的会话/面板：请求会在 Host 继续跑完并保存。切走时右下角会弹一条「Kimi 回复完成」提示（带「打开」按钮，9 秒后自动消失），点开直达工作区；切回时如果还在生成，输入框上方会显示「Kimi 正在思考…」，结束后自动刷新出结果。

生成中继续按 Enter 或点发送不会丢消息：它会进入**排队**，等当前这条说完自动按顺序发出。输入框上方会显示排队条（第几条、预览、清空），某条排队消息发送失败时会退回队列并暂停，点「继续」恢复。

## 发文件

输入框左侧的回形针按钮（一次最多 8 个，单文件 ≤ 40 MB）：

- **图片**（png / jpg / gif / webp / bmp / heic / heif）：上传到 Moonshot Files（`purpose=image`），以 `ms://<file_id>` 作为视觉输入发给 Kimi（`kimi-k3` / `kimi-k3.1-pro` 支持图片理解）。
- **文本 / 代码文件**（txt、md、csv、json、yaml、js、ts、py、go、html 等）：直接在本机读取为文字，不占 Kimi 文件配额。
- **PDF / Word / Excel / PPT / EPUB / MOBI** 等：上传 Moonshot `purpose=file-extract`，取回抽取的 Markdown 后**立即删除**服务端文件，抽取文本保存在本机会话里。
- 文档内容会以独立的 system message 进入上下文（近 4 个文件、约 16 万字符上限）；图片在后续追问中继续以文件 ID 引用。历史消息里只保留文件名等元数据，不把长篇抽取文本塞进浏览器。
- 附件可以随文本一起发送，也支持“只发文件不写字”；排队中的消息也会带着附件。失败时会在附件条上提示原因。

## 模型选择里的 Kimi（DSH 主模型）

本 bundle 除了 Kimi 工作区，还会通过 DSH 自带的 `@deepseek-ai/dsh-llm-pi-ai/provider` 挂一条 Kimi 路由，所以 **DSH 的模型选择器 / 设置 → 模型** 里会多出一个 **Kimi (Moonshot)** 提供商，可以像 DeepSeek 一样作为主对话或子智能体的模型：

- 路由 id：`moonshotai-cn`（pi-ai 内置目录，接口 `https://api.moonshot.cn/v1`，OpenAI 兼容协议）。
- 可选模型：`kimi-k3.1-pro`、`kimi-k3.1-pro-highspeed`、`kimi-k3`（按账号 `/models` 实际可用列表填写）。
- 密钥：走 DSH 凭据引用 `MOONSHOT_API_KEY`（`~/.dsh/.credentials.yaml` 的 `refs`，或环境变量 `MOONSHOT_API_KEY`）。可以在 **设置 → 模型 → Kimi (Moonshot)** 里直接填 Key；工作区的 Key 存在它自己的 `state.json` 里，两处互不影响。
- 安装/启用本 bundle 后模型即可选；停用 bundle 会同时移除这条 Kimi 路由。

## 设置

- **API Key**：Moonshot 开放平台（`platform.moonshot.cn`）。
- **接口地址**：中国站 `https://api.moonshot.cn/v1`、国际站 `https://api.moonshot.ai/v1`。
- **默认模型**：默认 `kimi-k3.1-pro`，保存 Key 后会从 `/models` 拉取可用模型列表；若保存的模型已下线，会自动改用账号仍可用的第一个模型（标题栏下拉框随时可换）。
- **默认带上下文**：新对话是否默认附带 DSH 会话。

## 数据与隐私

- 对话、所选模型、API Key 保存在本机 `~/.dsh/kimi-workspace/state.json`（Windows 为 `C:\Users\<你>\.dsh\kimi-workspace\state.json`），文件权限尽量设为仅本人可读。
- Key 以明文保存在该文件里；设置面板提供「清除已保存的 Key」，关闭插件不会自动删除它。
- 请求只发往你配置的 Moonshot 接口，不经过其他服务；浏览器半侧只在首次设置时把 Key 交给本机 Host，之后不再读取它。
- 模型选择里的 Kimi 路由用的是 DSH 凭据库中的 `MOONSHOT_API_KEY`（`~/.dsh/.credentials.yaml`，由 DSH 凭据服务管理并在保存/外部修改后自动重载）；它和工作区 `state.json` 里的 Key 是两份独立记录。
- 关闭插件会移除侧边栏入口、工作区面板与 `kimi_ask` 工具；已保存的对话与 Key 文件保留。停用整个 bundle 还会移除模型选择里的 Kimi 路由。

## 文件结构

```text
index.js            Host 半侧：Kimi API 代理、会话存储、DSH 会话上下文、交接到智能体、kimi_ask 工具、HTTP 路由
client.js           Web 半侧：侧边栏入口、工作区面板、流式聊天、排队与完成提示、设置页（React，无构建）
cordis.patch.yml    Bundle 入口行：Kimi 工作区 + Kimi (Moonshot) 模型提供商路由
package.json        包清单（dsh.bundle / dsh.client / exports）
locale/{zh,en}.json 插件商店与详情页的标题/描述
icon.svg            插件图标
```

## 限制

- 上下文抓取只读所选会话最近的消息（正文），不含工具结果与系统提示；已归档会话通过 DSH 的 session-query 语料读取。`<system-reminder>` 之类的界面标记会被剔除。
- 「交给 DSH」需要该会话有运行中的智能体；只存在于历史里的会话会提示先在 DSH 主界面打开它。转交的消息会以普通用户消息写入会话（`source` 为 `user`）。
- 会话保存在 Host 进程内，多个 DSH 实例共用同一份 `state.json` 时以最后写入为准。
- Host 路由只接受来自同一页面来源的请求（校验 `Origin` / `Sec-Fetch-Site`），阻止其他网页跨站调用；能访问本机的其他进程仍可伪造请求头，因此不要把 GUI 端口暴露到本机之外。
- 修改 `client.js` 后，浏览器里已打开的页面需要刷新一次才会载入新代码；Host 侧路由需要插件重启（插件开关一次）才会载入新代码。
