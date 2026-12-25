# 接入 Antigravity 的两条固定会话

[English](./README.en.md) · 简体中文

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

- 连接仅投递给配置中的两条会话，每 10 分钟最多 12 次。常规消息仅处理本轮材料。显式选择「原生生图」时，Gemini 可调用 Antigravity 内置生图助手，模型服务可能通过网络处理选定图片和描述。连接只回收本轮任务输出目录或绑定会话生成目录中的单张新图片，工具不可用时不降级。升级后须重新启动专用连接，并确认状态中的 nativeImage 为 true。
- 安装后不要移动安装目录或单独编辑绑定。任意一份路由副本与启动时不符，连接将停止投递。若连接在线却一直没有回执，先检查目录与副本，再核对客户端和模型状态。避免重复发送。
- 可在客户端停用 `AI Hub Link`。恢复配置前先关闭客户端，核对安装时打印的备份文件，保留之后新增的其他设置。安装器仅支持初装。
- 请将 `routes.local.json`、`reports`、`exchange`、安装副本和配置备份留在本机。重新分发请使用干净的发行包。

## 长回复与异常处理

新版 Antigravity 专用连接允许每份文字回复最多 12,000 个 Unicode 字符（按码点，含换行和标点），整份回执 JSON 最多 160,000 字节。图片和文件交件的说明也遵守这一限制，原件大小另计。短问题仍可简答。超限时面板提示实收长度与上限，原始回执留在本机。先核对原单和原件，未经授权不重发。不要把令牌、回执或固定会话配置分享到网上。

仅针对按本仓库说明安装过的 ai-hub-link，升级前先确认后台空闲并退出客户端，备份原安装目录及专用连接，保留原绑定和路径。按原目录原位升级应用，核对 ai-hub-link 的绑定仍指向该目录的 connector，并确认两处 routes.local.json 一致。仅用新包中的 connector/hub-sidecar.cjs、vision-entry.cjs、relay-ag.cjs 同步替换专用连接目录内对应的三个脚本。保留本地 JSON 文件，切勿以空模板覆盖。重启后检查心跳、成员状态和功能。不同目录、其他连接或绑定不一致时先停止核对。
