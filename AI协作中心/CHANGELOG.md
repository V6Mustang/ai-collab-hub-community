# AI 协作中心更新记录 · AI Collab Hub changelog

这是 V6Mustang 自己做着玩的项目，100% 使用 Vibe Coding 制作。欢迎大家一起玩。
A hobby project by V6Mustang, built entirely through vibe coding. Have fun making it your own.

## V2.8.4 · v2.8.4-town.10.1 · 公开小镇预览 / Public town preview

- 中英文短片末尾加入夜间串门与盖毯彩蛋。两个版本共用 76.8 秒时间线。Both walkthroughs end with a quiet visit to Gemini’s home.
- 把 [同一个公开链接](https://github.com/V6Mustang/ai-collab-hub-community) 给本机助手即可安装、连接或接手源码。安装器核对文件后按用户安装，复用完整副本，遇到修改就停。只安装或查看进度不会派单。
- 用同一份任务记录切换列表与小镇。点角色看回复，在工作桌确认待办、取成稿，右键写私信或项目公开消息。公开手记可回放，采纳成项目记忆前须人工核对。
- 可选三人文字协作由 Codex 主理，Claude 和 Gemini 需要另行授权的 Google Antigravity CLI、账号与模型权限。社区版使用独立数据目录与随机本机端口。旧版 V2.8.4 仍可按原标签获取。
- Use the same public link for setup, reconnection and development. The installer checks its files, keeps local edits intact and sends no tasks. The community town has its own storage and a random local port.
- Switch between a task and its town, read replies, check the desk, send direct or team messages and replay public journals. Review excerpts before adding them to shared memory. Codex can lead a text task with Claude and Gemini when the optional Google client and accounts are ready.

## V2.8.4 · 工作台与会话交接 / Workspace and handoff

- 新建任务支持快捷补充要求、撤销、按主理选人和派发前预览。多会话结果页优先展示交件或汇总，提供阶段跳转和投递明细。海港工作室插画来自本轮 Gemini 原生生图实测。
- 新电脑接入指南增加中英文功能索引，区分文档、客户端能力、成员连接和实际授权。
- 修复同一浏览器打开多个页面后新页面加载受阻的问题。后台标签释放实时连接，连接名额不足时轮询更新计数。
- 原生生图回执先到时短暂等待原图凭证。内容变化、缺证或错配会报错，不会自动重发。
- 支持识别换行的原图清单，保持来源、时间、内容和唯一文件名校验。
- The workspace adds brief suggestions, undo, team selection and a preview before dispatch. Multi-session results highlight files or a summary, with stage navigation and delivery details. Gemini created the harbor artwork during a native image test.
- New computer guides include bilingual feature indexes and distinguish client support, connection readiness and permissions.
- Background tabs release live connections. Busy dashboards can poll for changes so additional tabs load normally.
- Wait briefly if native image evidence arrives after the reply. Reject changes or missing evidence without resending.
- Accept a single image filename on the line below its header. Keep source, timestamp, digest and single-file checks.

## V2.8.3 · 文件协作 / File collaboration

V2.8.2 与 V2.8.3 合并交付。本版面向私库验证，未发布到社区仓库。

- Gemini 多会话支持授权共享图片、文字、分页核验、原生生图入口、文件交付和定向互传。每个步骤有独立输入副本和交件目录。继续使用宿主的原生检索设置。
- 文件先校验再进入项目文件中心，可下载、预览并追查来源。缺件、页签不齐、未授权的文件或回执错配会阻止后续步骤。
- 补全中英文用户、Agent 和 MCP 指南，增加全量历史记录。后续维护时，每个版本要补记变动、验证情况、兼容限制和发布范围。
- 修复清单标题与文件名分行导致的误拒收。原件须与清单完全一致，仍会拒收多余文件。
- 真实验收使用三条 Gemini 会话和虚构场地图。C 初稿投递前中断，A、B 用原回执补收。原单续跑后共确认 11 次投递，回收 11 份答复和 7 份文件。三人都引用了同伴文件中独有的交接词。未实测原生生图或失效会话替换。
- Fixed false rejections for delivery lists with the header on its own line. Exact file matching still applies. Three real Gemini sessions used a synthetic floor plan. The run stopped before C’s draft. We recovered the original A and B receipts and continued in place. All 11 sends, 11 replies and seven files were verified. Each reviewer correctly quoted a marker unique to another draft. Native image generation and expired-session handoff were not tested live.
- Gemini sessions can use approved images and text, report page coverage, request native image generation and exchange checked deliverables. Each step gets its own copies and output directory. This is an application boundary in the host workspace. No separate OS sandbox is implied.
- Private build with V2.8.2. The community repository is unchanged. Future entries should include changes, tests, compatibility and release scope.

## V2.8.2 · 原单恢复 / Recovery

- 按任务保留检查点。旧版 sessions.json 继续只读兼容。重启或中断后，先查原回执，经确认只补缺失工作。失效会话需要另行确认再交接。
- 面板和 Agent 接口区分计划、已尝试、已投递、已回收、待核对和预算。支持增量取回。
- Per-run checkpoints, late receipt checks, approved selective recovery and explicit handoff for expired conversations. Legacy records remain readable. Separate dispatch, receipt, uncertainty and budget counters. Incremental results.

## 历史版本 / Earlier builds

以下依据保留的打包文件、版本验收和 Git 记录补录。合并版共用同一个安装包。表中列出本机迭代和已知社区版，未将全部旧版视为独立公开发行。早期无法区分的小改动按原包名称记载。
Reconstructed from archived packages, verification notes and Git history. Local builds and merged versions did not necessarily have individual releases.

| 版本 / Version | 更新内容 | English |
|---|---|---|
| 2.8.1 | 多会话加入自主协作、交叉评审、调用预算和连接重启提醒。三条 Gemini 实测完成 11 次调用 | Multi-session planning and review, budgets and connector notices. Tested with three Gemini sessions |
| 2.8.0 | 同模型独立聊天、新开与续聊、主理成员、会话管理，与 2.8.1 合并 | Independent sessions, chair selection and continuation, bundled with 2.8.1 |
| 2.7.5 | 在 Antigravity 自动创建并续接两条 Gemini 会话 | Dual Gemini pilot in Antigravity |
| 2.7.4 | 工作台与导航调整，扩展符合条件的全文回执容量 | Workbench and navigation update, larger eligible full-text receipts |
| 2.7.3 | 长文、回执和缺料恢复可靠性修复。社区版有对应标签 | Long-text and receipt recovery fixes. Community tag |
| 2.7.2 | 原单补料、单成员补跑和全文阅读凭证 | In-place supplements, per-member retries and text coverage |
| 2.7.1 | 材料不足时暂停，搜索中断时支持更换查询或跳过 | Stop on missing materials and recover interrupted searches |
| 2.7.0 | 长文完整传递、原生工具偏好和群聊上下文核验 | Long context and native tool preferences |
| 2.6.0 | 群聊、插话、成员互见、增量读取 | Group discussion, intervention and cursor reads |
| 2.5.1 | 授权后自主检索和转交新文件 | Approved autonomous search and file exchange |
| 2.5.0 | 自主规划、执行和汇总 | Autonomous planning, execution and synthesis |
| 2.4.0 | 中英双语、精简 Agent 接口、新手示例与小窗优化 | Bilingual UI, compact agent commands, demo and small-window layout |
| 2.3.0 | 开源社区仓库、接入与动手改造教程，代码和角色美术分别说明 | Community release, setup and customization guides, separate artwork terms |
| 2.2.5 | 通用分享版与新手引导，支持角色和交互展示 | Portable bundle with guided setup and character previews |
| 2.2.4 | 统一桌宠画风、更新人设与点击台词、同步技能指南 | Companion style, personas, reactions and skill guidance |
| 2.2.3 | 修复 Gemini 发尾裁切 | Fixed cropped hair on the Gemini companion |
| 2.2.2 | 新增白米饭造型的蓝鲸预览 | Rice-bowl whale preview |
| 2.2.1 | 全局工具偏好与原生工具选择 | Global tool preferences and native tools |
| 2.2.0 | 工作区原件互传与主理成员标识 | Workspace transfers and chair badge |
| 2.1.5 | 原画桌宠分层迭代 | Layered companion revision |
| 2.1.4 | 原画桌宠拆件与构建工具迭代 | Companion layers and build tooling |
| 2.1.3 | 原画桌宠动作与拆件预览 | Motion and parts previews |
| 2.1.2 | 原画桌宠版 | Illustrated companions |
| 2.1.1 | 桌宠版 | Desktop companions |
| 2.1 | 通用工作台与交叉评审 | General workbench and cross-review |
| 2.0 | 通用协作中心、并行任务与看图 | Portable collaboration, parallel tasks and image inputs |
| 经典版 / Classic | 本机常驻、会话桥接、对话与人工介入 | Local service, chat bridge and intervention |

## 升级与回退 / Migration

先等活动任务结束，备份当前目录、数据、技能和已装连接，使用新目录的启动入口。新旧目录不自动同步，切回旧版时需要恢复对应的连接组件。旧版无法读取新版独立的任务快照。更换连接后，席位可能失效。请先核对原单，不要重复发送。
Wait for idle, back up local state, skills and the installed connector, and start the new folder. Separate installs do not synchronize. Restore the matching connector if rolling back. Older versions cannot read the new checkpoints. Check receipts before continuing.
