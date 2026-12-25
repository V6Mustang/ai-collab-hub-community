# 接入 Antigravity

[English](./README.en.md) · 简体中文

## V2.8.3 · 成员与会话

升级前先确认服务空闲并备份现有连接。若提示重启，请只重启专用连接，或退出再打开 Antigravity。回到协作中心目录运行 node agent-cli.cjs sessions status 核对心跳和版本，先处理提示再发送。重启可能导致临时会话失效，先核对原单，再确认是否授权新会话接替。详见[文件互传和中断续跑](../简明使用说明.md)。

## 兼容入口 · 双 Gemini

从「成员与会话」进入旧版「双 Gemini」，分别写 A、B 的问题，按「新开并发送」。每次新开都会创建两条会话并各发送一道题，消耗两次 Gemini 调用。两路不会自动附带固定聊天、项目记忆或彼此的回答。成功后可选择跟进，在要继续的栏中输入问题，留空的一路不发送。需要清空上下文时再新开，旧会话仍留在客户端。

目前只接文字。两路共享专用项目的交换目录，不提供文件权限隔离。请求使用固定 Gemini 线路的型号，客户端可能回退到 Flash，请看实际回执。专用连接每 10 分钟合计最多 12 次。重启连接后保留记录，临时绑定失效。停止等待不能撤回已投递的消息。失败时先查原单和会话，可能已计费，不自动重发。

在当前安装目录使用 `node twins-cli.cjs status` 查看就绪状态。核对 AI_HUB_PROJECT 后，按授权调用 `node twins-cli.cjs open --a "问题甲" --b "问题乙" --request-id pairdemo01`。用 `node twins-cli.cjs result --request-id pairdemo01` 查进度。需要追问时使用 `node twins-cli.cjs continue g-ID --a "接着说" --request-id pairdemo02`。每次新操作使用新的请求编号。

适用于 Windows 本机初装。请先安装标准版 Node.js 到 Program Files，并使用当前用户的 Antigravity 桌面客户端。客户端需要支持本地项目、后台连接和 `agentapi send-message --as-user`。以下命令均在解压后的协作中心根目录运行。

V2.7 本机修正版需新版 relay-ag.cjs。重启后核对心跳标记 `preferences=agent-default-v1`、`materials=full-v1` 及脚本摘要。普通文字、图片和工作区原件任务按本轮有校验的标记投递。专用连接过旧时请更新，勿改用旧离线投递。切回旧版前恢复对应脚本并重启。

## 准备专用项目

1. 运行 `node connector/installer.cjs init`，生成 `connector/exchange`、`connector/reports` 和空白的 `connector/routes.local.json`。重复执行保留现有内容。
2. 在 Antigravity 建立专用的 This Computer 项目，**只添加 `connector/exchange`**。不要共享上级目录或整个工程。为 Claude 和 Gemini 各准备一条独立会话，确认它们属于这个项目。优先使用空会话，避免已有内容干扰判断。
3. 在本机填写 `routes.local.json`。将 `projectId` 设为该项目的 UUID。在 `routes.claude` 与 `routes.gemini` 中分别填入会话 UUID 作为 `recipient`，再将 `model` 填为账号实际可选的模型标识，分别以 `claude-` 和 `gemini-` 开头。填写小写标识，显示名称不能代替模型标识。三个 UUID 应各不相同。请通过客户端显示的信息核对，无法确认时留空，避免猜测或创建公开分享链接。

## 先核对，再安装

先运行 `node connector/installer.cjs install --dry-run`。预检只读，检查项目唯一目录、绑定格式、程序文件和同名安装。**预检无法验证会话归属、模型权限或图片读取能力**，这些需要在客户端核对。

确认后完全退出 Antigravity，运行 `node connector/installer.cjs install`。安装器在当前用户的 `.gemini/config` 下备份配置，创建独立的 `sidecars/ai-hub-link`，仅向配置添加同名连接。已有同名目录或注册项时会拒绝安装。安装器不会启动客户端或发消息。

重新打开客户端和协作中心，确认连接在线。若客户端要求权限，只核对该专用项目内的文件读写。首次试用可分别发送一个不含敏感信息的问题。需要验收读图时，分别提供答案仅在画面中的测试图片，核对回答中的颜色、形状和位置。成功投递只代表客户端接受了请求。

## 边界与恢复

- 连接默认投递给配置中的两条会话，双 Gemini 模式可按需新开，每 10 分钟最多 12 次。常规消息仅处理本轮材料。显式选择「原生生图」时，Gemini 可调用 Antigravity 内置生图助手，模型服务可能通过网络处理选定图片和描述。连接只回收本轮任务输出目录或绑定会话生成目录中的单张新图片，工具不可用时不降级。升级后须重新启动专用连接，并确认状态中的 nativeImage 为 true。
- 安装后不要移动安装目录或单独编辑绑定。任意一份路由副本与启动时不符，连接将停止投递。若连接在线却一直没有回执，先检查目录与副本，再核对客户端和模型状态。避免重复发送。
- 可在客户端停用 `AI Hub Link`。恢复配置前先关闭客户端，核对安装时打印的备份文件，保留之后新增的其他设置。安装器仅支持初装。
- 请将 `routes.local.json`、`reports`、`exchange`、安装副本和配置备份留在本机。重新分发请使用干净的发行包。

## 长回复与异常处理

新版 Antigravity 专用连接允许每份文字回复最多 12,000 个 Unicode 字符（按码点，含换行和标点），整份回执 JSON 最多 160,000 字节。图片和文件交件的说明也遵守这一限制，原件大小另计。短问题仍可简答。超限时面板提示实收长度与上限，原始回执留在本机。先核对原单和原件，未经授权不重发。不要把令牌、回执或固定会话配置分享到网上。

仅针对按本仓库说明安装过的 ai-hub-link，升级前先确认后台空闲并退出客户端，备份原安装目录及专用连接，保留原绑定和路径。按原目录原位升级应用，核对 ai-hub-link 的绑定仍指向该目录的 connector，并确认两处 routes.local.json 一致。仅用新包中的 connector/hub-sidecar.cjs、vision-entry.cjs、relay-ag.cjs 和 twins-bridge.cjs 同步替换专用连接目录内对应的三个脚本。保留本地 JSON 文件，切勿以空模板覆盖。重启后检查心跳、成员状态和功能。不同目录、其他连接或绑定不一致时先停止核对。
