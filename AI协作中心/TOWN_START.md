# 协作小镇 10 · 给接手的智能体 / For your assistant

[统一分享入口](https://github.com/V6Mustang/ai-collab-hub-community)。从链接安装时先按该提交根目录的 SHARE.md 下载和核对 TownLink.exe。先 `plan` 再 `install`，根据返回的 `appDir`、`node` 和 `agentGuide` 定位实际副本。安装成功后请把本机工作台网址和下次打开方式交给用户。不需要修改全局配置，连接和登录不等于已获准发单。若只拿到本目录，直接按下文处理。

## 从用户的话开始

- 用户只想看介绍、回放、了解功能或修改代码时，不派单。用户明确要求连接并交付一项工作时，按下列步骤执行。只确定存在文件的路径。不要要求用户粘贴密码、Cookie、验证码或令牌。
- 开发接手请先在**完整源码**根目录读 `AGENTS.md`、`PROJECT_REQUIREMENTS.md`、`PROJECT_STATE.json`、`TOWN_HANDOFF.md`。在可信目录用已有的 Node.js 24 或更高版本运行 `node qa/takeover.cjs --resume`。核对用户的目标、已有修改、分支 `main` 和社区版标签。使用者只有体验包时，先从公开社区仓库取得完整源码。
- 本文件与当前目录下两份 Agent 指南的预览 10 章节优先于旧版操作示例。不要为小镇运行主线的 cmd、agent-cli、MCP 安装入口或固定端口，不读写原客户端的项目绑定。不要新建系统服务。

## 安装或连接

1. 目标是 Windows x64 和一份独立、可写的目录。先检查现有 Node.js 24+、Codex 客户端与本地执行能力。打开本文件所在的应用目录。用户交来可信 ZIP 时完整解压到新的文件夹。不要覆盖用户的工作副本。如果当前目录是源码根目录，先进入 `AI协作中心`。
2. 用户只要求连接时执行 `node town-go.cjs connect`，它只在本机核对并返回当前副本的 `url` 和 `englishUrl`。若使用便携 Node，将命令中的 node 替换为已核对的运行时完整路径。只报告 `connected`、`codexReady`、`teamReady` 各自含义。连接不提交任何工作。无需三人时可到此停止。
3. 仅检查可选三人工具时用 `node town-setup.cjs --check`。若已通过，跳过安装。缺少必要组件时按用户规则取得明确授权。可选的三人自动连接需要 Google 官方 [Antigravity CLI](https://antigravity.google/docs/getting-started/?tab=cli) 1.6.4，约 320 MiB。它使用用户的 Google 登录和模型额度。只在取得安装授权后运行 `node town-setup.cjs --install-approved`。本地仅写入应用内 `本地工具/Antigravity`，不需管理员或 PATH。它校验固定下载长度、SHA512 和 Google LLC 的 Windows 签名。拒绝不匹配版本，不覆盖已有工具。不要执行远端安装脚本。
4. 使用 `node town-go.cjs check` 核对自动成员。它通过本版本启动器打开独立副本，保留任务栏控制窗。若提示缺少登录，先让用户自行在 Codex 或本目录的 `本地工具/Antigravity/agy.exe login` 完成官方登录。登录成功后重新核对。未取得所需模型时如实说明。只有未放入便携工具的副本提供「三人接力」。不自动降级，也不要擅自删除工具。用户仅想用 Codex 时可以单独打开「打开协作小镇.exe」。
5. 账号和模型资格由服务商管理。版本升级要重新审核程序摘要、发布者、权限和模型清单。关闭本副本后移除上述工具子目录即可卸载便携程序。登录记录或提供方的本机历史由其客户端管理。用户需要退出账号时请单独确认，不擅自登出共用账号。

## 一句话交付

当用户明确授权这项协作时，只提交用户指定的简报。三人会在默认项目中开全新会话。Codex 规划一次，三人分别提交一次，Codex 合稿一次，正常共五次请求，可能消耗套餐额度。使用 Google 提供的 Claude 和 Gemini 文字连接。额外消息、变更和重试另计。附件、图片、工具、其他项目或长期记忆需要单独核对，不能静默转成纯文本。协作中心本身不提供模型账号。

- 为这一次用户动作生成新的随机 UUID，记为 `REQUEST_KEY` 并在本机保留到交付。重连、查状态、重复启动都要用原编号。不要让用户手填编号。
- 执行 `node town-go.cjs start REQUEST_KEY`，通过标准输入写入 UTF-8 JSON 后关闭输入。字段 `goal` 为用户原题，`file` 可指定不含路径的普通 Markdown 文件名，`language` 可选 zh 或 en。文件名来自用户或取一个简短标题。不要传入任何聊天历史、令牌、环境变量或装饰性个人资料。
- 例子

```json
{"goal":"请写一张星灯夜市的中英双语邀请函。周六 18:30 在云杉广场，一起做一盏星灯。","file":"星灯夜市邀请函.md","language":"zh"}
```

- 有浏览器时把返回的 `url` 给用户，打开即可看到原单，点「在小镇中观看」切换。后台每隔几秒运行 `node town-go.cjs status REQUEST_KEY`，结束后执行 `node town-go.cjs result REQUEST_KEY`。也可改用单次 `node town-go.cjs run REQUEST_KEY` 传入同一结构的标准输入，读取逐行进度与结果。两种提交方式选一种。请勿执行第二次真实投递来验证第一单。
- 成功须同时有五份工作回执、写入后的文件校验和 `done` 状态。向用户交付文件名、链接和必要摘要，说明临时本机链接仅在本副本运行时有效。长期留存请从原任务下载文件或按用户指示将成稿保存到指定文件夹。收到 `text_only` 说明文本已收，进入工作桌点「补存成稿」。遇到超时、掉线、未知回执、暂停或报错时先查原单并报告，不自动重发，不改用另一个成员。
- 手记导入只提供回放。用户确认后才能把预览过的公开摘录加入项目记忆。服务重启后，先在新席位使用用户已确认的项目记忆，同一新席位可以接着聊。不会恢复服务重启前的供应商会话。私信只发给选中的独立收件会话，服务提供方仍会处理所发内容。不要在 Git 或交接样例里保存用户的任务、私信、身份信息、项目数据库或本地机器配置。

## English

For a link-based install, use the root SHARE.md at the same revision. Verify TownLink.exe, run `plan` then `install` and follow the returned `appDir`, `agentGuide` and `node`. Return the local link and launcher to the user. For an existing app folder, run `node town-go.cjs connect` for a basic connection. Use the full returned Node path if portable. Report the local app, Codex and automatic team separately. Connecting does not start or authorize any task.

On restart, a fresh seat can read the project memory the user approved and can then continue that new conversation. Provider sessions do not migrate. Manual trio relay is available in a separate copy without the portable client.

Use the trusted source folder or extract the ZIP into a new writable folder. Work from the folder that contains this file. Confirm Windows x64, Node.js 24+ and local Codex access. For development first read the root instructions, project requirements, state and handoff in the full source tree. Run `node qa/takeover.cjs --resume` from that root. Preserve local edits. Only claim the newest version after checking the upstream public main branch and matching release tag.

For an authorized setup run `node town-setup.cjs --check`. With permission to add the portable Google Antigravity CLI, use `node town-setup.cjs --install-approved`. It downloads about 320 MiB and checks the pinned length, SHA512 and publisher. It lives under `本地工具/Antigravity` and makes no PATH changes. Removing that folder removes the program. Sign-in state and provider history belong to the provider. Never sign the user out automatically.

Use `node town-go.cjs check` for readiness. Let the user sign in directly with the providers if necessary. For an authorized text request, generate one UUID per user action. Run `node town-go.cjs run REQUEST_KEY` with a UTF-8 JSON object on stdin, then close stdin.

```json
{"goal":"Write a Chinese and English invitation to Star Lantern Night Market at Spruce Square this Saturday at 18:30.","file":"Invitation.md","language":"en"}
```

Read one JSON line at a time. Share the task link as soon as it appears. **Watch in town** opens the same task. The finished reply includes a checked file and its temporary local download URL. Alternatively use `start`, then `status` and `result` with the same key. A normal run uses five model requests. This entry is for fresh text sessions in the default project. Images, attachments, extra memory and other projects require separate handling.

Check uncertain requests with the original key. Never switch providers or resend silently. For `text_only`, keep the answer and save it at the town desk. No private data goes into Git. Viewing, previewing and importing never grant permission to send a new task. Keep the everyday desktop service, folders, ports and conversation bindings separate.
