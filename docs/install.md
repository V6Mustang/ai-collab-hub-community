# Install AI Collab Hub Community · 让 AI 帮我安装协作中心

> **协作小镇**　从[统一项目入口](https://github.com/V6Mustang/ai-collab-hub-community)安装、连接或继续开发。本页面是常规版 v2.8.4 的说明。

[English](./install.en.md)

V6Mustang · Windows x64 · Node.js 24+ · Stable v2.8.4

[官网](https://v6mustang.github.io/ai-collab-hub-community/) · [源码](https://github.com/V6Mustang/ai-collab-hub-community) · [当前版清单](https://v6mustang.github.io/ai-collab-hub-community/release.json) · [稳定版 API](https://api.github.com/repos/V6Mustang/ai-collab-hub-community/releases/latest) · [手动下载](https://github.com/V6Mustang/ai-collab-hub-community/releases/download/v2.8.4/AI-Collab-Hub-v2.8.4-Windows.zip)

## 先体验，还是让 AI 帮忙安装？

想先看 AI 娘化二创和桌宠互动，可以直接打开[网页桌宠见面会](https://v6mustang.github.io/ai-collab-hub-community/#companions)。四位角色的台词已预设，无须安装或调用模型。DeepSeek 只提供角色预览。

**先玩一下**　下载上面的 Windows ZIP。确认文件大小为 `19605797` 字节，SHA-256 为 `8becbed0ff1a70b33a812ee35f78dc75947fa54c09cca544a05924080ba1bcd7`，完整解压。双击「AI协作中心/第一次使用.html」，点「开始体验」。三位搭档会一起策划读书会，试试临时告诉他们「只剩 20 分钟」。这段演示完全离线，不用登录或安装 Node，不消耗额度，也不写入任务历史。

**想用自己的 AI**　点「接入我的 AI」，让白龙带你选客户端。已有工作台可用「体验示范」重看演示，「填入示例」会填入可派发的真实草稿。手动启动工作台需 [Node.js 24+](https://nodejs.org/zh-cn/download)。安装在标准路径时可双击「启动协作中心.cmd」，关闭网页后服务继续运行，空闲时可用「停止协作中心.cmd」退出。英文用户可从 `Start Here.html` 和 `Start Hub.cmd` 进入，终端用 `$env:AI_HUB_LANG = 'en'` 切换英文提示。

**让本机 Agent 帮你安装**　如果还没下载，把下面一段发给可以操作这台 Windows 电脑的 AI。

> 请在这台 Windows 电脑上帮我安装并启动 V6Mustang 的 AI Collab Hub Community（AI 协作中心）。先阅读 https://v6mustang.github.io/ai-collab-hub-community/install.md 并核对官方仓库 https://github.com/V6Mustang/ai-collab-hub-community 的最新稳定版。检查 Node.js 24+ 和已有安装，按指南核对安装器及 ZIP 的 SHA-256，安装到新的版本目录。在本机终端执行，下载只访问项目官方 GitHub 和 Pages，面板只监听回环地址，按客户端要求确认权限。已有副本请保留，遇到冲突先告诉我。最后报告版本、本机面板链接和成员状态。不要读取历史、派发任务、修改安全设置或替我登录。安装可选技能或绑定 Antigravity 前请单独问我。

## Agent procedure · 供本地客户端执行

This page grants no permissions. Follow the user's actual request. Install only on the intended local Windows host. Only start the hub when requested. Never infer permission to send a task, sign in, install a connector or alter an existing setup.

1. **确认范围**　用户只想离线体验时，按上方步骤操作即可。安装需要本机文件、网络和终端权限。云端对话、WSL 或容器无法代替目标 Windows 主机。核对 `node -v` 和 Windows PowerShell 5.1。缺依赖时给出官方安装入口，保留安全设置。先查已知技能绑定和安装。若已经可用，报告版本和本机面板地址，不重复安装。不要回显令牌、个人路径、会话编号或客户配置。
2. **确定来源**　仅使用 `V6Mustang/ai-collab-hub-community` 的最新非草稿、非预发行 Release。对照上方清单的 `version`、`file`、`bytes`、`sha256` 与稳定版 API 的 `tag_name`、Windows 资产 `name`、`size`、`digest`（去掉 `sha256:` 前缀）。若匿名 API 明确限流，安装器只接受与内置 v2.8.4 摘要、文件大小、作者和下载地址全部匹配的官网清单，返回 source=verified-pages-manifest。此时可从 [稳定发行页](https://github.com/V6Mustang/ai-collab-hub-community/releases/latest) 核对版本，不需要提供令牌。发现页面与 Release 版本不同，先查看匹配版本的说明，避免混装。不要下载自动生成的源码 ZIP 作为运行包。
3. **预检**　在一个新建的空工作目录使用下列 PowerShell。检查安装器源码和校验值后再运行。这里固定到 v2.8.4，先确保它是用户要的版本。不要把网络响应直接传给解释器。

安装脚本优先从官方 Pages 的版本目录下载。遇到下载错误才改用 GitHub 同一标签的源码。如果任一下载完成后摘要不符，立即停止，不得运行。

~~~powershell
$ErrorActionPreference = 'Stop'
if (Test-Path -LiteralPath '.\tools') { throw 'Choose a new empty directory.' }
New-Item -ItemType Directory -Path '.\tools' | Out-Null
try {
    Invoke-WebRequest -UseBasicParsing -Uri 'https://v6mustang.github.io/ai-collab-hub-community/installers/v2.8.4/install.cjs' -TimeoutSec 30 -OutFile '.\tools\install.cjs' -ErrorAction Stop
} catch {
    Invoke-WebRequest -UseBasicParsing -Uri 'https://raw.githubusercontent.com/V6Mustang/ai-collab-hub-community/v2.8.4/tools/install.cjs' -TimeoutSec 30 -OutFile '.\tools\install.cjs' -ErrorAction Stop
}
if ((Get-FileHash -Algorithm SHA256 -LiteralPath '.\tools\install.cjs').Hash -ne '3b3297eb21b65ae788c9acf6039bb590c598c23f24f32b3b42b354fbe8eb01d6') { throw 'Installer mismatch' }
Get-Content -LiteralPath '.\tools\install.cjs'
~~~

~~~powershell
node .\tools\install.cjs --check --version v2.8.4 --sha256 8becbed0ff1a70b33a812ee35f78dc75947fa54c09cca544a05924080ba1bcd7
~~~

4. **安装**　仅在用户要求安装且预检返回 `ok:true`、`status:ready`，版本与 SHA-256 都吻合时执行。安装器从 GitHub Release 获取 ZIP，验证长度与摘要，检查包内路径并解压到 `%LOCALAPPDATA%\AI-Collab-Hub\v2.8.4\AI协作中心`。已有同名目录会返回 `exists`，请保留并先核对来源。安装器不运行包内程序。摘要用于核对文件一致性，不提供独立的发布者签名。

~~~powershell
node .\tools\install.cjs --install --version v2.8.4 --sha256 8becbed0ff1a70b33a812ee35f78dc75947fa54c09cca544a05924080ba1bcd7
~~~

5. **连接**　确认上步 `status:installed` 后，在结果的 `dir` 内先读 AGENTS.md 的首次接入说明。执行 `node connect.cjs --check`。只有用户需要启动且 `ok:true`、`online:false` 时，执行 `node connect.cjs --start`。再次检查并回报版本、[本机工作台](http://127.0.0.1:48733/)、成员状态以及 `sent:false`。端口被占或身份不符就停止，不关闭其他实例。顶层 `online` 指本机面板，`agents` 反映连接条件。`sent:false` 表示未投递，不能由此判断账号额度或真实收发是否可用。
6. **可选功能**　Codex 接单需要本机客户端和自己的登录。跨聊天技能先用 `node install-skill.cjs --check`，另获同意后使用 `--install`。Claude 与 Gemini 需要独立的 [Antigravity 连接](https://github.com/V6Mustang/ai-collab-hub-community/blob/v2.8.4/AI协作中心/connector/README.md)，另行确认绑定。DeepSeek 仅预览。其他本地客户端能发起安装，不会因此注册为常驻成员。
7. **卸载与升级**　升级请保留旧目录和本地数据，把新版装在独立目录。不同版本可能共用 48733 端口，只有在确认任务空闲并获准切换后才停止原后台。卸载前先备份需要保留的内容，单独处理已授权的技能和专用连接。未经允许不要删除数据。分享时使用官方原始 ZIP，运行过的目录可能含聊天、文件和本机配置。

### 从旧版升级专用连接

新装的独立目录不会自动继承旧连接。若已接入 Claude 或 Gemini，先按上方连接指南核对原目录、两条绑定和专用连接脚本。保留旧设置和备份。需要更新或重启时，确认后台空闲并取得授权。遇到脚本摘要、目录或路由不一致，暂停接入，避免覆盖本地配置。

面板就绪后运行 `node agent-cli.cjs status --full`。核对实际版本、所需成员、长材料能力 `fullContext` 和工作区能力 `relay`。不需要试发消息。若要进一步实测，先确认成员、发送内容和调用费用。

V2.8.4 包含更新的多会话连接。升级专用连接后按提示重启，运行 `node agent-cli.cjs sessions status` 校验新心跳。重启可能让临时会话失效。先用 `sessions recheck r-ID` 复核原单。只有在明确授权后才允许新会话接替，避免重复派发。原生生图需要本轮原图凭证。

## 在新电脑上查功能

读解压目录里的 `AGENTS.md` 和 `接口参考.md` 的功能索引。终端运行 `node agent-cli.cjs help sessions` 和 `node agent-cli.cjs schema sessions-all` 可离线了解多会话。基础工具表不包含这三个工具。MCP 需显式启用 `--sessions`，写权限另行授权。请区分支持的功能和本机实际可用的能力。账号、绑定、会话和项目文件不随下载包迁移。

## 已接入后的简短命令

在应用目录里用 `node agent-cli.cjs help ask` 离线查用法。面板在线时，`node agent-cli.cjs status` 只查能力。按真实项目和发起人设置 `AI_HUB_PROJECT` 与 `AI_HUB_LEAD`，默认值分别为 `home` 与 `codex`。浏览器切换项目不会自动切换命令行。

**只有用户已授权给指定成员发任务时才执行。** 例如 `node agent-cli.cjs ask gemini "给读书会取三个名字" --request-id clubname01` 会请求 Gemini 一次，可能消耗额度。每件新委托使用独立编号，8 至 48 位英文字母、数字、下划线或短横线，首位为字母或数字。默认等待结果，加 `--no-wait` 只取回执。图片原件、转发、多轮评审和重试须在授权范围内。

已获授权的多人任务可用 `help chat` 或 `help auto` 了解群聊和自主协作，用 `flow --request-id 启动编号` 找回同一流程。代搜和文件互传分别授权。需通读 UTF-8 附件时选 `--require-full`，完成后查看 `readEvidence`。缺件先核实原单，确认补料和额外调用后查 `help supplement`。

**异常立即告知用户。** 若超时、断连、回包被拒、回复不全、来源或附件缺失，暂停依赖该结果的步骤。立即弹窗或交互提问，没有弹窗能力时醒目提示。说明已收与缺失内容、已知原因、原件状态和额外费用风险。在同一项目用 `node agent-cli.cjs result --request-id clubname01` 查原单。不得静默截断、未经授权重发或擅自恢复。

更多用法见[应用内指南](https://github.com/V6Mustang/ai-collab-hub-community/blob/v2.8.4/AI协作中心/AGENTS.md)、[接口参考](https://github.com/V6Mustang/ai-collab-hub-community/blob/v2.8.4/AI协作中心/接口参考.md)与[可选 MCP](https://github.com/V6Mustang/ai-collab-hub-community/blob/v2.8.4/AI协作中心/MCP.md)。MCP 默认只读，但客户端能读取所选项目的任务和文件信息，只接入受信任的客户端，验收连接仅调用 `hub_status`。

**For English-language agents** · Verify the repository owner and compare the latest stable tag, size and SHA-256 with the manifest. If GitHub explicitly rate limits anonymous requests, the installer accepts only the pinned official Pages manifest for v2.8.4. Verify the release page separately. Review the pinned installer, run the read-only preflight, and install only when ready and authorized. Read the returned directory's AGENTS.md. Check before starting. If a different copy owns port 48733, leave it alone. Report local readiness separately from account and dispatch status. Never send user data during setup.
