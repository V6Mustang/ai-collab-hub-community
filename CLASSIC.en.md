# AI Collab Hub Community · V2.8.4

> **Classic v2.8.4**　Use the [town guide](README.en.md) for the current main branch.

**English** · [简体中文](CLASSIC.md)

**I built this project 100% through vibe coding.** I’d describe an idea, the AI would write the code, and I’d try it out. Then we’d go back and forth until it felt right. I started this for fun. Come play with it and make it yours! — V6Mustang

I got tired of pasting the same question into three chats and collecting the replies. So I built a Windows dashboard where Codex, Claude and Gemini can work on the same brief, exchange files and review each other’s proposals. You can follow along, pause and weigh in. Sometimes I just open it to see what the little dragon has to say.

[Project website](https://v6mustang.github.io/ai-collab-hub-community/en.html) · [Download the Windows ZIP](https://github.com/V6Mustang/ai-collab-hub-community/releases/download/v2.8.4/AI-Collab-Hub-v2.8.4-Windows.zip) · [Agent setup](docs/install.en.md) · [Release checksums](docs/release.json)

## Meet the anime companions from Bilibili

> White Dragon writes the code. Lady Claude finds the bugs. Star Kitty dreams up new features. Big Fat Fish is on lunch duty.

Bilibili fans imagine AI models as anime characters and tell stories about their daily lives. That’s the idea behind *AI niáng* (AI娘). [Try the interactive desktop pets](https://v6mustang.github.io/ai-collab-hub-community/en.html#companions) and tap the one with the rice bowl. Fans call her “Big Fat Fish.” She’d like to remind you she’s a whale. **DeepSeek is a character preview only. She can’t take tasks.**

Connect Codex, Claude and Gemini and start a group chat. Codex wears the white dragon horns fans gave GPT. Ask her to write a feature, get Claude to review it and let Gemini pitch alternatives. You get the final say. Swap roles freely or turn off the personas.

These AI companions live inside the web dashboard. Tapping a preview uses no model credits. You can adapt the open-source desktop pet code under the MIT license. [Character artwork has separate terms](AI协作中心/ARTWORK.en.md).

## Try the offline demo

Extract the whole ZIP, open **Start Here.html** and start the book club demo. No account, Node.js installation or model credits required.

Eight strangers. Forty-five minutes. A budget of 100 yuan. Codex plans the schedule, Claude checks the costs and Gemini dreams up an icebreaker. Tell them the room is only available for 20 minutes. What stays? Replay it and see what changes if people can skip introductions.

The demo uses scripted replies and stays out of your task history. You can reopen it from the new task page. The separate sample brief fills in a real draft, which you can edit and send.

## Three perspectives with one Gemini account

Open **Members & sessions** and start three fresh Gemini conversations. For the book club, ask one to suggest an icebreaker, one to find scheduling problems and one to speak for a first-time guest.

- Pick independent replies for three answers in three calls. For a plan, drafts, peer review, revisions and a final summary, choose an autonomous run with cross-review. The full three-person run takes 11 calls against the same account.
- Want an invitation image? Start a separate independent Gemini request. With global tool rules on, enable file collection and native image generation. Preview or download the original from the results page. Select a stage to jump to its reply.
- If a run stops, check the original receipts. You can approve just the missing work. If a temporary conversation expired, you decide whether a new one can take over.

[Changelog](AI协作中心/CHANGELOG.md) · [Session modes and call budgets](AI协作中心/USER_GUIDE.en.md)

## Get help installing

Paste this into an AI client that can use a terminal on your Windows PC.

> Please install and start V6Mustang’s AI Collab Hub Community on this Windows PC. Read https://v6mustang.github.io/ai-collab-hub-community/install.en.md and check the latest stable release at https://github.com/V6Mustang/ai-collab-hub-community. Verify Node.js 24+, existing installations and the SHA-256 hashes of the installer and ZIP. Use a new version directory, run commands locally and keep the dashboard on loopback. Preserve existing copies and tell me about any conflict. Report the version, local URL and member status. Do not read history, send tasks, change security settings or sign in for me. Ask before installing an optional skill or binding Antigravity.

## Connect your own agents

1. For the dashboard, install [Node.js 24+](https://nodejs.org/en/download) on Windows x64. From **Start Here.html**, switch to the connection guide. Choose a client, then review and send the instructions it generates. You can also double-click **Start Hub.cmd**. Closing the tab leaves the service running. Use **Stop Hub.cmd** when the hub is idle. To check manually, run `node connect.cjs --check` in the extracted folder containing `connect.cjs`. If the check reports `ok: true` and `online: false`, run `node connect.cjs --start`.
2. Check who’s available. One connected member is enough. For a small first task, ask for three book club names. Sending work uses your own account and can cost model credits.
3. For independent proposals, pick several members and assign each a role. **Find gaps** adds a suggestion you can undo. **Preview** shows the brief, recipients, assignments and filenames without calling a model. After the first drafts, you can have them review each other’s work. Choose step-by-step review to decide when to continue. Reviews share material and use multiple calls.

| Goal | What you need |
| --- | --- |
| Install, check or start the local dashboard | A client with local terminal access, such as Codex, Antigravity, Claude Code, VS Code Copilot, Cursor, Gemini CLI or OpenCode, subject to availability |
| Send a task to Codex | A working local Codex login and trusted codex.exe |
| Send tasks and files to Claude and Gemini | [Antigravity bridge](AI协作中心/connector/README.en.md) with a dedicated conversation for each. Gemini can also start fresh sessions. |
| Use the hub in other Codex chats | The optional local skill described in the [user guide](AI协作中心/USER_GUIDE.en.md) |
| Try all four companions | Add Blue Whale from the character page. DeepSeek is a visual preview only. In a small window the companions move to the top bar and return when you enlarge it. |

## Talk it through or hand off the work?

- **Group chat** works well for a question like “We have 20 minutes left. What should we cut?” Each member sees earlier messages in the room. Jump in, address someone directly or ask the lead to wrap up.
- **Autonomous runs** start with a goal, a lead, teammates and a call limit. The lead plans the work and brings the results together. You can separately allow hub-assisted public search and handoffs of new files. Each client’s own search follows its settings.
- **Missing a file?** Open the original task and choose **Add material and retry**. Check the file and recipient first. Only that teammate retries. Finished work stays in place and the remaining steps can use more calls.
- **Reading a long draft?** Attach UTF-8 text and select **Verify full text**. Expand the receipt to check the byte count and whether the full document was delivered or fetched page by page. Ask for quotes from key passages to check understanding. Token details distinguish provider reports from rough text estimates.

## Use the hub from another chat

Once connected, ask “Check who’s online in AI Collab Hub. Don’t send a task.” You can also run `.\hub.cmd status` in PowerShell from the installation folder. If a connection drops during a job, check the original request ID before retrying to avoid a duplicate charge.

- [Agent guide](AI协作中心/AGENTS.en.md) · [Command reference](AI协作中心/REFERENCE.en.md) · [Repository instructions](AGENTS.en.md)
- [MCP setup](AI协作中心/MCP.en.md) lets a trusted client inspect the selected project, including existing content. Access is read-only by default. Sending tasks requires separate activation and permission.

## Moving to a new PC

Give an agent with local file and terminal access the extracted folder and this request.

> Open the AI协作中心 folder. Read AGENTS.en.md and the feature index in REFERENCE.en.md. Run `node connect.cjs --check`, `node agent-cli.cjs help sessions` and `node agent-cli.cjs schema sessions-all`. Tell me what works here, what needs setup and what I can only do in the dashboard. Leave chat history alone and don't send any tasks.

Sign in and configure connections on each computer. If you move the extracted folder, check the optional skill's binding again. An online indicator cannot confirm account access or remaining quota.

## Privacy, artwork and contributions

The release ZIP contains no user history, attachments, accounts, credentials or personal bindings. Running the hub creates local records. Dispatch sends the brief, selected files and relevant project context through the chosen clients to model services. Use a trusted single-user PC, keep the dashboard on loopback and share the original ZIP instead of your working directory.

[User guide](AI协作中心/USER_GUIDE.en.md) · [FAQ](docs/FAQ.en.md) · [Security](SECURITY.en.md) · [Contributing](CONTRIBUTING.en.md)

Want a little feature of your own? [Try the interactive tutorial](https://v6mustang.github.io/ai-collab-hub-community/make-en.html). You can change a line of dialogue or build a question card without writing code. [Tell me where you got stuck](https://github.com/V6Mustang/ai-collab-hub-community/issues) and remove private details from screenshots first.

Software and documentation are [MIT licensed](LICENSE) by V6Mustang. [Artwork credits](AI协作中心/ARTWORK.en.md) cover noncommercial character terms and the separate workspace illustration. This independent hobby project has no vendor affiliation.
