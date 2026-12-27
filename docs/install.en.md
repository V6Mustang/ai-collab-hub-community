# Install AI Collab Hub Community with a local Agent

> **Town edition**　Use the [single project link](https://github.com/V6Mustang/ai-collab-hub-community) for setup or development. This page is for classic v2.8.4.

[简体中文](./install.md) · V6Mustang · Windows x64 · Node.js 24+ · Stable v2.8.4

[Website](https://v6mustang.github.io/ai-collab-hub-community/en.html) · [Source](https://github.com/V6Mustang/ai-collab-hub-community) · [Release manifest](https://v6mustang.github.io/ai-collab-hub-community/release.json) · [Stable release API](https://api.github.com/repos/V6Mustang/ai-collab-hub-community/releases/latest) · [Windows ZIP](https://github.com/V6Mustang/ai-collab-hub-community/releases/download/v2.8.4/AI-Collab-Hub-v2.8.4-Windows.zip)

## Try the demo or use your own AI

Here for the Bilibili-inspired anime AI companions? [Meet the four desktop pets in your browser](https://v6mustang.github.io/ai-collab-hub-community/en.html#companions). Their lines are scripted. You can try them without installing anything or calling a model. DeepSeek is a character preview only.

**Try it offline.** Download the Windows ZIP above. Check its length of `19605797` bytes and SHA-256 of `8becbed0ff1a70b33a812ee35f78dc75947fa54c09cca544a05924080ba1bcd7`. Extract the whole archive and open `AI协作中心/Start Here.html`. Watch three members plan a book club, then tell them they only have 20 minutes. This simulation needs no login or Node.js, consumes no model quota and creates no task history.

**Connect your own AI.** Follow the white dragon's setup guide to choose a client. The new task page lets you replay the demo or fill in a draft that can be dispatched. To start manually, install [Node.js 24+](https://nodejs.org/en/download) in the standard location and double-click `Start Hub.cmd`. Closing the browser leaves the backend running. When idle, use `Stop Hub.cmd` to exit.

**Prefer help from your Agent?** Send this to an assistant with local terminal access on your Windows PC.

> Please install and start V6Mustang's AI Collab Hub Community on this Windows PC. Read https://v6mustang.github.io/ai-collab-hub-community/install.en.md and verify the latest stable release from https://github.com/V6Mustang/ai-collab-hub-community. Check Node.js 24+, existing installations and both SHA-256 digests. Use a new version directory and keep the dashboard on loopback. Respect client permission prompts. Preserve previous copies and report conflicts before proceeding. Report version, dashboard URL and member status. Do not read history, dispatch tasks, change security settings or sign in for me. Ask separately before installing an optional skill or binding Antigravity.

## Procedure for local clients

This guide grants no permissions. Follow the user's actual request. Install on the intended Windows host only. Start the hub only when requested. Preserve existing setups and obtain appropriate permission for any connector or account action.

1. **Check scope.** If the user only wants the offline demo, follow the steps above. Installation requires local filesystem, terminal and network access on the target PC. Use native Windows, outside WSL and containers. Check `node -v` and Windows PowerShell 5.1. Point to official installers for missing dependencies and retain security settings. Check known installations and skill bindings first. If a working copy exists, report the version and local URL and avoid duplicate installation. Keep tokens, personal paths, chat IDs and client settings private.
2. **Verify sources.** Use the latest stable, published release of `V6Mustang/ai-collab-hub-community`. Match the manifest's `version`, `file`, `bytes` and `sha256` to the release's `tag_name` and Windows asset `name`, `size` and `digest` after stripping the `sha256:` prefix. If GitHub explicitly rate-limits anonymous API requests, the installer accepts only the official Pages manifest matching its pinned v2.8.4 digest, size, owner and URL and reports `source=verified-pages-manifest`. Verify the [stable release page](https://github.com/V6Mustang/ai-collab-hub-community/releases/latest) separately. No token is required. Resolve mismatches before proceeding. Use the Windows asset rather than the automatically generated source archives.
3. **Preflight.** Use a new empty working directory. This guide pins v2.8.4. Confirm that version, verify the installer digest and inspect the source before executing it. Never pipe an HTTP response into an interpreter.

Download the installer from the versioned Pages directory first. If the download fails, use the same tagged file on GitHub. Stop on any checksum mismatch and do not run the script.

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

4. **Install.** Require authorization plus `ok:true`, `status:ready` and matching version and digest. The installer retrieves the official ZIP, verifies its length and digest, validates archive paths and extracts to `%LOCALAPPDATA%\AI-Collab-Hub\v2.8.4\AI协作中心`. If `exists` is returned, preserve that directory and verify its origin. The installer does not execute programs inside the package. A digest verifies integrity only and supplies no independent publisher signature.

~~~powershell
node .\tools\install.cjs --install --version v2.8.4 --sha256 8becbed0ff1a70b33a812ee35f78dc75947fa54c09cca544a05924080ba1bcd7
~~~

5. **Connect.** After `status:installed`, enter the returned `dir` and read `AGENTS.en.md`. Use `$env:AI_HUB_LANG = 'en'` in this PowerShell session for English terminal messages. Run `node connect.cjs --check`. Only if startup is requested and `ok:true` and `online:false`, run `node connect.cjs --start`. Check again. Report version, [local dashboard](http://127.0.0.1:48733/?lang=en), member status and `sent:false`. Leave other instances alone on port or identity conflicts. Top-level `online` describes the backend. `agents` describes connection conditions. No dispatch means model quota and live delivery remain unverified.
6. **Optional tools.** Codex requires the user's own installation and account to receive work. For a cross-chat skill, check `node install-skill.cjs --check`, then use `--install` only when ready and separately approved. Claude and Gemini require a dedicated [Antigravity connector](https://github.com/V6Mustang/ai-collab-hub-community/blob/v2.8.4/AI协作中心/connector/README.en.md) and separate permission to bind chats. DeepSeek is a preview character. Other terminal-capable clients can initiate installation without becoming recipients.
7. **Upgrades and removal.** Preserve local data and use a separate version directory. Multiple versions may use port 48733. Stop an old backend only if idle and authorized to switch. Back up needed data before removal. Handle skills and connectors separately. Never delete data without permission. Share the original ZIP only. A used installation can contain conversations, files and settings.

### Upgrading an existing connector

A separate installation directory does not automatically inherit an older connection. If Claude or Gemini is already connected, use the guide above to verify the installation path, both chat bindings and matching connector scripts. Preserve settings and backups. Confirm the hub is idle and obtain authorization before updates or restarts. Stop on a script digest, path or routing mismatch. Leave existing configuration intact.

Once the dashboard is available, run `node agent-cli.cjs status --full`. Check the version, intended members, long-text support (`fullContext`) and workspace access (`relay`). No test message is needed. For live testing, confirm the recipients, material and potential cost first.

V2.8.4 includes an updated multi-session connector. Follow any restart prompt after upgrading and check the new heartbeat with `node agent-cli.cjs sessions status`. A restart can expire temporary sessions. Check the original run with `sessions recheck r-ID` first. Get explicit approval before handing off to another conversation. Native image deliveries require evidence of the original file from this run.

## Find features on a new computer

Read `AGENTS.en.md` and the feature index in `REFERENCE.en.md` in the extracted app. Run `node agent-cli.cjs help sessions` and `node agent-cli.cjs schema sessions-all` offline. The basic tool list omits the three session tools. Opt in with `--sessions` for MCP and authorize writes separately. Check what the local client can actually use. Sign-ins, bindings, conversations and project files do not transfer with the download.

## Short commands after setup

In the application directory, `node agent-cli.cjs help ask` works offline. Once online, `node agent-cli.cjs status` checks readiness. Set `AI_HUB_PROJECT` and `AI_HUB_LEAD` for the actual project and initiator. Defaults are `home` and `codex`. The selected browser project does not set the command-line project.

Only with authorization for a message to Gemini, `node agent-cli.cjs ask gemini "Suggest three book club names" --request-id clubname01` makes one request and may use quota. Use a new ID per new task, 8–48 ASCII letters, digits, hyphens or underscores starting with a letter or digit. The default waits for results. Add `--no-wait` for just a receipt. Originals, forwarding, review rounds and retries need matching authorization.

For an authorized discussion or autonomous run, see `help chat` or `help auto`. Use `flow --request-id START_ID` to recover the same run. Authorize hub-assisted search and file handoffs separately. For complete UTF-8 attachments use `--require-full` and check `readEvidence` on completion. If a file is missing, inspect the original task and see `help supplement` before an authorized retry.

**Immediately alert the user** for timeouts, disconnection, rejected or incomplete replies and missing sources or attachments. Pause dependent steps. Use a dialog or interactive question, or a prominent message if unavailable. Explain received and missing items, known causes, original file status and possible charges. In the same project check `node agent-cli.cjs result --request-id clubname01`. Avoid silent truncation, unauthorized retries or resuming without consent.

Read the [runtime guide](https://github.com/V6Mustang/ai-collab-hub-community/blob/v2.8.4/AI协作中心/AGENTS.en.md), [reference](https://github.com/V6Mustang/ai-collab-hub-community/blob/v2.8.4/AI协作中心/REFERENCE.en.md) and [MCP guide](https://github.com/V6Mustang/ai-collab-hub-community/blob/v2.8.4/AI协作中心/MCP.en.md). MCP defaults to read-only, including project tasks and file information. Use a trusted client. Test connectivity with `hub_status` alone.
