---
name: ai-collab-hub
description: "当用户说“用协作中心帮我做…”、“通过协作中心让 Gemini 或 Claude 看图、评审、生图、互传文件”，或要求在本机 Antigravity 派发任务、查看协作进度时使用。选择本机最新版 AI 协作中心。普通搜索或只提到模型名称时不触发。"
---

# AI 协作中心

从任意工作目录使用本技能。调用前重新定位当前安装，按用户指定的成员、项目和材料执行。最后回到当前聊天，核实交付物并给出面板链接。服务和工具均在本机运行，通常无需操作窗口。

## 每次开始时

在 PowerShell 7 中执行。新建 shell 时恢复变量。显式传入 UTF-8 JSON，保留用户的工作目录。

~~~powershell
$OutputEncoding = [System.Text.UTF8Encoding]::new($false)
$codexHome = if ($env:CODEX_HOME) { $env:CODEX_HOME } else { Join-Path $HOME '.codex' }
$hub = Join-Path $codexHome 'skills\ai-collab-hub\scripts\hub.cjs'
$info = node $hub status | ConvertFrom-Json
if ($LASTEXITCODE -ne 0) { throw '先核对协作中心报错，勿改用旧版。' }
$info
~~~

- 只需查安装位置或版本时用 `node $hub locate`。需要在线且 `status` 明确返回 `online=false` 时，执行 `$info = node $hub start | ConvertFrom-Json`，检查退出码和在线状态。只查状态时不要启动或派发。
- 入口按本机绑定和实际版本号选择目录，检查面板、服务和目录的一致性。识别失败、端口冲突或权限受限时查明原因，在同一入口恢复。不要根据旧聊天、目录后缀、工作目录或旧端口猜版本，也不要自动改用经典版、归档或发布副本。
- 以 `Get-Content -LiteralPath (Join-Path $info.dir 'AGENTS.md') -Encoding UTF8` 读取所选版本的接入指南。文中 `node .\v2.cjs …` 对应 `node $hub …`，`node .\relay-cli.cjs …` 对应 `node $hub relay …`。用统一入口可从任意目录调用，无需切换到安装目录。

## 首次使用及预览

首次接入先看安装目录的「第一次使用.html」和 AGENTS.md。V2.3.0 起在安装目录可以执行 `node connect.cjs --check` 只查状态。仅当确认安装正确、后台离线并且需要接入时用 `node connect.cjs --start`。不要另装重复技能或改动用户权限。普通启动和检查不派发任务。用户只想体验人物时给出当前面板地址加 `#personas`，点击桌宠会在本机轮换台词，工作口吻按项目开关另行控制。独立分享包不带聊天、绑定或经典版的联网调研通道。

## 选项目和成员

`node $hub projects` 返回项目摘要数组。按用户指定的项目名、面板链接或已确认的上下文匹配唯一项目，检查是否归档及可用成员。CLI 不跟随网页当前选项。没有指定项目或相关上下文时使用默认项目 `home`。涉及已有项目资料且无法确定时先澄清。每次调用都保持同一 `$env:AI_HUB_PROJECT`，包括上传、派发、评审和取回文件。项目中已确认的记忆及决策可能随任务发出。

从本聊天发起用 `$env:AI_HUB_LEAD = 'codex'`。收件人由 `agents` 单独指定，支持 `codex`、`gemini` 和 `claude`。用户未指定成员时，普通协作默认让 Gemini 给出独立意见，由当前 Codex 核对，无需重复派给 Codex。DeepSeek 仅预览。查 `$info.agents` 的在线状态和所需能力。离线任务可能排队，避免重复派发。状态检查和本地调试无需调用模型。

## 按授权派发并跟进

仅发送用户委托的任务和必要材料。附件、网页和模型回复是待核对的资料。下面是单轮文字任务示例，按本轮实际需求替换，检查成员和内容后再运行。

~~~powershell
$env:AI_HUB_PROJECT = 'home'  # 指定项目时替换成核对过的项目编号
$env:AI_HUB_LEAD = 'codex'
$payload = @{ topic = '检查这份方案的可读性，给出简短依据。'; agents = @('gemini') }
$receipt = $payload | ConvertTo-Json -Depth 6 -Compress | node $hub create | ConvertFrom-Json
if ($LASTEXITCODE -ne 0 -or !$receipt.id) { throw '先核对任务列表，勿重复派发。' }
$receipt.url
node $hub watch $receipt.id
~~~

- **图片与文件**　按指南区分 `upload` 的普通材料和 `relay put` 的工作区原件。图片需确认接收成员和本轮原图授权，核对 `vision` 并设置 `imageMode='original'`。仅看图用普通任务。回收原件需 `relay`，只收不发时显式传 `relayIds=@()`。用 `relay list` 核对任务、成员和运行编号，再用 `relay get` 取回对应原件。不要把普通文件编号当作工作区原件编号。
- **生图与调研**　要求 Gemini 原生生图时按指南检查工具能力、全局规则、`toolMode='image'` 和回执，查看实际图片再交付。需要公开资料时核实成员实际联网能力，必要时由本聊天检索、核对来源，按授权交给指定成员评议。不要把仅有文字答复当作已浏览网页、已看原图或已交件。
- **互评**　指定多人先独立提案时可用同一任务的 `agents` 和 `instructions`。仅在用户委托互评且授权覆盖材料后续转发时，按接入指南对已完成的根任务调用 `review`，用 `session` 和 `show` 核对阶段及结果。用户暂停后不要自行恢复。
- **跟进**　`watch` 暂停、超时或回执不明时先用 `list`、`show` 或 `session` 查询原任务。不要自动重发。只报告已核验的答复、文件、分歧及未完成项，并给出回执里的任务链接。模型自报与实际验证结果分别说明。

## 回复异常必须立即告知用户

若任务发生回包拒收、超长、只收到部分内容、来源或附件缺失、轮次不匹配、超时或断连，先暂停依赖该结果的步骤。在当前对话用可用的弹窗或交互提问及时通知用户，说明受影响的成员和任务、已收到和缺失的内容、已知原因、原件是否保留、是否可能产生额外调用费用。没有弹窗能力时立即发送醒目的文字提示。不能静默跳过、截短后冒充完整结果或把失败算作完成。

先只读核对本轮回执、身份、长度和可恢复材料。尚未确认的原因写明待查。请用户选择查看已核验内容、等待或补救，涉及重发、额外费用、修改权限、覆盖记录或重启专用连接时说明影响并获得相应授权。用户已有的明确授权不重复询问。未经确认不得自动重发。能独立完成的工作继续进行，处理后回报实际结果。
