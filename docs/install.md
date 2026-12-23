# Install AI Collab Hub Community · 让 AI 帮我安装协作中心

Publisher: V6Mustang · Windows x64 · Node.js 24+ · Stable v2.3.0

[官网](https://v6mustang.github.io/ai-collab-hub-community/) · [源码](https://github.com/V6Mustang/ai-collab-hub-community) · [当前版清单](https://v6mustang.github.io/ai-collab-hub-community/release.json) · [稳定版 API](https://api.github.com/repos/V6Mustang/ai-collab-hub-community/releases/latest) · [手动下载](https://github.com/V6Mustang/ai-collab-hub-community/releases/download/v2.3.0/AI-Collab-Hub-v2.3.0-Windows.zip)

## 给用户

请在这台 Windows 电脑上帮我安装并启动 V6Mustang 的 AI Collab Hub Community（AI 协作中心）。先阅读 https://v6mustang.github.io/ai-collab-hub-community/install.md 并核对官方仓库 https://github.com/V6Mustang/ai-collab-hub-community 的最新稳定版。检查 Node.js 24+ 和已有安装，按指南核对安装器及 ZIP 的 SHA-256，安装到新的版本目录。只用本机终端和回环地址，按客户端要求确认权限。已有副本请保留，遇到冲突先告诉我。最后报告版本、本机面板链接和成员状态。不要读取历史、派发任务、修改安全设置或替我登录。安装可选技能或绑定 Antigravity 前请单独问我。

只想自己安装时，请下载上方的 Windows ZIP，核对摘要并完整解压。双击「AI协作中心/第一次使用.html」跟白龙操作。仅看本地教程无需 Node。启动工作台需安装 [Node.js](https://nodejs.org/zh-cn/download)，标准路径可双击「启动协作中心.cmd」。关掉网页后服务继续运行。空闲时可用「停止协作中心.cmd」退出。

## Agent procedure · 供本地客户端执行

This page is documentation, not authorization. Follow the user's actual request. Install only on the intended local Windows host. Only start the hub when requested. Never infer permission to send a task, sign in, install a connector or alter an existing setup.

1. **确认范围**　如果用户仅询问功能，先回答问题。需要本机文件、网络和终端权限。云端对话、WSL 或容器无法代替目标 Windows 主机。核对 `node -v` 和 Windows PowerShell 5.1。缺依赖时给出官方安装入口，保留安全设置。先查已知技能绑定和安装。若已经可用，报告版本与位置，不重复安装。
2. **确定来源**　仅使用 `V6Mustang/ai-collab-hub-community` 的最新非草稿、非预发行 Release。用上方稳定版 API 对照 release.json 中的 tag、Windows ZIP 名、字节数与 `digest`。若匿名 API 明确限流，安装器只接受与内置 v2.3.0 摘要、文件大小、作者和下载地址全部匹配的官网清单，返回 source=verified-pages-manifest。此时可从 [稳定发行页](https://github.com/V6Mustang/ai-collab-hub-community/releases/latest) 核对版本，不需要提供令牌。发现页面与 Release 版本不同，先查看匹配版本的说明，避免混装。不要下载自动生成的源码 ZIP 作为运行包。
3. **预检**　在一个新建的空工作目录使用下列 PowerShell。检查安装器源码和校验值后再运行。这里固定到 v2.3.0，先确保它是用户要的版本。不要把网络响应直接传给解释器。

~~~powershell
$ErrorActionPreference = 'Stop'
if (Test-Path -LiteralPath '.\tools') { throw 'Choose a new empty directory.' }
New-Item -ItemType Directory -Path '.\tools' | Out-Null
Invoke-WebRequest -UseBasicParsing -Uri 'https://raw.githubusercontent.com/V6Mustang/ai-collab-hub-community/setup-2.3.0.1/tools/install.cjs' -OutFile '.\tools\install.cjs'
if ((Get-FileHash -Algorithm SHA256 -LiteralPath '.\tools\install.cjs').Hash -ne '06a2936e87f18828321b4bbb6c297102e0bf79acedff235ea74f1ad3937f3af4') { throw 'Installer mismatch' }
Get-Content -LiteralPath '.\tools\install.cjs'
~~~

~~~powershell
node .\tools\install.cjs --check --version v2.3.0
~~~

4. **安装**　仅在用户要求安装且预检返回 `ok:true`、`status:ready`，版本与 SHA-256 都吻合时执行。安装器从 GitHub Release 获取 ZIP，验证长度与摘要，检查包内路径并解压到 `%LOCALAPPDATA%\AI-Collab-Hub\v2.3.0\AI协作中心`。已有同名目录会返回 `exists`，请保留它。安装器不运行包内程序。摘要用于核对文件一致性，不提供独立的发布者签名。

~~~powershell
node .\tools\install.cjs --install --version v2.3.0 --sha256 19b855b6e46435f943a3476939c163ca9a2f9df4888339b9c783347199417908
~~~

5. **连接**　确认上步 `status:installed` 后，在结果的 `dir` 内先读 AGENTS.md 的首次接入说明。执行 `node connect.cjs --check`。只有用户需要启动且 `ok:true`、`online:false` 时，执行 `node connect.cjs --start`。再次检查并回报版本、[本机工作台](http://127.0.0.1:48733/)、成员状态以及 `sent:false`。端口被占或身份不符就停止，不关闭其他实例。面板在线与登录验证、实际派单是不同状态。
6. **可选功能**　Codex 接单需要本机客户端和自己的登录。跨聊天技能先用 `node install-skill.cjs --check`，另获同意后使用 `--install`。Claude 与 Gemini 需要独立的 [Antigravity 连接](https://github.com/V6Mustang/ai-collab-hub-community/blob/main/AI协作中心/connector/README.md)，另行确认绑定。DeepSeek 仅预览。其他本地客户端能发起安装，不会因此注册为常驻成员。
7. **卸载与升级**　停止自己安装的空闲后台。保留当前版本目录和本地数据，升级在另一目录完成。卸载前先备份需要保留的内容，单独处理已授权的技能和专用连接。未经允许不要删除数据。

**For English-language agents** · Verify the repository owner and compare the latest stable tag, size and SHA-256 with the manifest. If GitHub explicitly rate limits anonymous requests, the installer accepts only the pinned official Pages manifest for v2.3.0. Verify the release page separately. Review the pinned installer, run the read-only preflight, and install only when ready and authorized. Read the returned directory's AGENTS.md. Check before starting. If a different copy owns port 48733, leave it alone. Report local readiness separately from account and dispatch status. Never send user data during setup.
