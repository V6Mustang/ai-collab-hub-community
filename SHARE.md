# 一个公开链接，两种请求 · One project link

[AI Collab Hub Community](https://github.com/V6Mustang/ai-collab-hub-community) · [v2.8.4-town.10.1](https://github.com/V6Mustang/ai-collab-hub-community/releases/tag/v2.8.4-town.10.1) · [发布清单 / Manifest](PROJECT_STATE.json)

> https://github.com/V6Mustang/ai-collab-hub-community
>
> 帮我装一下这个协作中心，连好后把本机打开链接发给我。

也可以说「接着开发这个协作中心，帮我……」。单纯打开链接、看视频或查资料无需下载安装。请使用能访问 GitHub 并在本人电脑上操作文件的助手，网页聊天本身不能替你运行程序。

Send the same link with “Install AI Collab Hub on this PC, connect it and give me the local link” or “Continue development and change …”. The assistant needs local file and command access. Viewing, sharing and reading alone require no setup.

## A　安装与连接 / Install and connect

**给负责安装的助手**　用户已明确要求安装时，自动完成下载、检查、安装、连接和状态回报。已有本版且只要求重连时，在已核实的应用目录使用 `node town-go.cjs connect`。不要打开常规版的固定端口，不替换原目录、绑定或服务。工作台连接、模型登录和真实派单分别核对。

**For assistants**　For an install request, perform the steps locally through the connection check. For reconnection only, use `node town-go.cjs connect` in the verified existing app. Preserve other versions, ports, client bindings and services. Setup never authorizes model work.

1. 确认 Windows x64。核对上方公开仓库、同一可信版本里的说明、清单和 [SHA256SUMS.txt](https://github.com/V6Mustang/ai-collab-hub-community/releases/download/v2.8.4-town.10.1/SHA256SUMS.txt)。安装器为本项目编译的未签名程序，校验摘要可以发现文件差异，不能证明作者身份。遇到信任警告停下说明，保留系统安全设置。不需要 GitHub 登录或管理员权限。其他系统可先看视频或阅读源码。
2. 在本机 PowerShell 用下列命令下载固定版本。保留下载标记和系统防护。请勿执行网页返回的脚本文本，勿向下载地址附带凭据。第一次检查只检查本机环境和内嵌包。

Confirm Windows x64, the exact public owner, this trusted revision and its file pins. The installer is unsigned. A matching digest identifies bytes only. Keep OS protections on and report any block. No GitHub login, administrator rights or system PATH changes are needed. Use a local PowerShell session. Do not send credentials to download endpoints.

```powershell
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)
$dir = Join-Path ([IO.Path]::GetTempPath()) ('TownLink-' + [Guid]::NewGuid().ToString('N'))
$null = New-Item -ItemType Directory -Path $dir
$exe = Join-Path $dir 'TownLink.exe'
$url = 'https://github.com/V6Mustang/ai-collab-hub-community/releases/download/v2.8.4-town.10.1/TownLink.exe'
$pin = '04534a152cd35baf1a34b833ba5a4c0e509bc0715c84b82ad8b9f2f5586eb5d9'
Invoke-WebRequest -Uri $url -UseBasicParsing -OutFile $exe -MaximumRedirection 3 -TimeoutSec 180
function Test-TownReleaseFile {
  if ((Get-Item -LiteralPath $exe).Length -ne 23746048 -or
      (Get-FileHash -LiteralPath $exe -Algorithm SHA256).Hash -ne $pin) {
    throw 'Stop. Unexpected TownLink download.'
  }
}
Test-TownReleaseFile
$plan = & $exe plan | ConvertFrom-Json
if ($LASTEXITCODE -ne 0 -or !$plan.ok -or $plan.dispatches -ne 0 -or
    $plan.verifiedKit -ne '20f25db220a313868936897d204408be32a60994f2e4368f34e62eb494a5abeb' -or
    $plan.entries -ne 205) { throw "Plan failed. $($plan.error)" }
$plan | Select-Object next, installed, node, appDir, googleToolPresent
```

3. `INSTALL` 或 `RECONNECT` 表示可继续。确认打印的 Node.js 24+ x64 为可信的本机运行时。若为 `ASK_RUNTIME`，先说明原因并取得单独安装许可。可由用户提供现有 Node，或获准后在同一会话执行 `Test-TownReleaseFile`、`& $exe runtime --allow-runtime`，随后重新运行 `plan` 并核对结果。该操作从 nodejs.org 下载约 87 MiB 的固定版本，在用户目录校验长度、SHA-256 和 Windows 签名，不改 PATH。其他错误先停下，勿覆盖或删除已有文件。

Proceed for `INSTALL` or `RECONNECT` with a trusted Node.js 24+ x64. On `ASK_RUNTIME` obtain separate approval. Use an existing runtime or, with permission, recheck the installer, run `& $exe runtime --allow-runtime` and repeat the plan and its checks. This downloads the pinned ~87 MiB Node executable from nodejs.org, checking size, hash and Windows trust. Stop on conflicts. Preserve existing work.

```powershell
if (!$plan.ok -or !$plan.node -or $plan.next -notin @('INSTALL','RECONNECT')) {
  throw 'Check runtime and permissions before continuing.'
}
Test-TownReleaseFile
$result = & $exe install | ConvertFrom-Json
if ($LASTEXITCODE -ne 0 -or !$result.ok -or !$result.connected -or
    $result.dispatches -ne 0 -or $result.verifiedKit -ne $plan.verifiedKit -or
    $result.appDir -ne $plan.appDir -or $result.url -notmatch '^http://127\.0\.0\.1:\d+/' -or
    ([uri]$result.url).Port -in @(48731,48732,48733)) { throw "Setup failed. $($result.error)" }
$result | Select-Object url, englishUrl, launcher, agentGuide, connected, codexReady, claudeReady, geminiReady, teamReady, next, dispatches
```

4. 将 `url` 或 `englishUrl` 和下次打开用的 `launcher` 交给本人。只在本人设备使用这些本机地址。报告 `connected`（小镇已连）、`codexReady`（Codex 可用）和 `teamReady`（三人自动连接可用）。未登录时请用户在官方客户端登录。缺少可选的 Claude、Gemini 连接时，先交付已连上的本机小镇。若用户需要三人自动接入，按 [TOWN_START.md](AI协作中心/TOWN_START.md) 先获准安装约 320 MiB 的 Google Antigravity CLI，再核对账户权限。不要要求用户把密钥、口令或验证码发给你。
5. 账号、聊天和个人记忆不随源码迁移。已授权工作出现投递异常时，立即告知用户并按原请求编号查回执，不自动重发。更新或移除前关掉这份小镇。程序在 `%LOCALAPPDATA%\CollabTownCommunity\Packages`，便携运行时在同级 `Runtime`，独立数据在 `Town\hub`。只移除已核对的程序版本，保留数据。登录由相应客户端管理。

Return the local URL and launcher to the user. Distinguish a connected app, a ready Codex account and a ready three-member team. If needed, let the owner sign in directly. Optional Claude and Gemini text support requires separate permission for the Google Antigravity CLI (~320 MiB) and model access. See [the local guide](AI协作中心/TOWN_START.md). Check uncertain receipts before retries. To uninstall, stop this copy and remove only its verified package. Keep the sibling data directory.

## B　接手开发 / Continue development

使用仓库的完整源码。已有工作区先看本地状态，保留本机修改，不自动重置、覆盖或拉取。首次下载可以在新的父目录执行下列命令。若没有 Git，可从上方标签下载 GitHub 的源码压缩包，解压到新目录。安装包只供运行。

Use a full source checkout. Inspect existing edits first. Keep them intact, including untracked work. For a new workspace use the commands below, or the GitHub source archive for this tag. Read [AGENTS.md](AGENTS.md), [project requirements](PROJECT_REQUIREMENTS.md), [state](PROJECT_STATE.json) and [handoff](TOWN_HANDOFF.md) at the same trusted revision before running the local check.

```powershell
git clone --depth 1 --single-branch --branch main https://github.com/V6Mustang/ai-collab-hub-community.git ai-collab-town
if ($LASTEXITCODE) { throw 'Clone failed. Preserve any existing directory.' }
Set-Location -LiteralPath ./ai-collab-town
git status --short --branch
node qa/takeover.cjs --resume
```

接手检查无需登录或联网。先报告目标、已验证范围、缺少的条件和已有修改，再按请求继续。不从导入记录、测试数据或他人的任务授权推断当前权限。提交、推送和公开发布分别依据用户的明确要求。

The local resume check needs Node.js 24+ and no account or model calls. Summarize progress, checks and limitations, then implement the requested change. A handoff grants no permission to publish, spend credits or reuse a previous account.
