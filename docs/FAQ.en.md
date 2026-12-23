# AI Collab Hub Community · FAQ

[简体中文](https://v6mustang.github.io/ai-collab-hub-community/FAQ.md) · [Home](https://v6mustang.github.io/ai-collab-hub-community/en.html) · [User guide](https://github.com/V6Mustang/ai-collab-hub-community/blob/main/AI协作中心/USER_GUIDE.en.md)

## Can I try it without an account?

Yes. Extract the entire [V2.4.0 Windows ZIP](https://github.com/V6Mustang/ai-collab-hub-community/releases/download/v2.4.0/AI-Collab-Hub-v2.4.0-Windows.zip) and open **Start Here.html**. Try planning a book club for eight strangers, then cut the meeting to 20 minutes. The demo works offline without Node.js, a login or model credits. It uses scripted replies and stays out of your task history.

## What’s the difference between the demo and a sample brief?

The demo opens in a separate tab and leaves your draft alone. The sample brief fills a real draft. Check the recipients, files and text before sending. Real tasks use your accounts and may incur charges.

## I don’t code. Can I still customize it?

Try the [interactive workshop](https://v6mustang.github.io/ai-collab-hub-community/make-en.html). Choose a small change, make an empty folder and paste the generated request into a local assistant that can edit files. It will work in a fresh copy with simulated replies. Try fictional data, and keep your regular installation separate.

## How do I get Codex, Claude and Gemini working together?

Start the local dashboard and check your Codex connection. Set up [two dedicated Antigravity conversations](https://github.com/V6Mustang/ai-collab-hub-community/blob/main/AI协作中心/connector/README.en.md) for Claude and Gemini. Choose members and assign their roles. After their independent proposals, you can run cross-review. You can pause and add instructions from the dashboard.

## What if I only have one client?

You can use a signed-in Codex client on its own. Other clients with terminal access can help you install or operate the hub. This does not make them recipients. Blue Whale, the DeepSeek companion, is a visual preview only.

## Where did the companions go?

In smaller windows they move to the top bar. Use the minus button to collapse them and the paw to bring them back. Enlarge the window to restore their previous position. Add Blue Whale from the character page. [Meet the crew and learn the running jokes](https://v6mustang.github.io/ai-collab-hub-community/credits-en.html).

## Can my AI install it?

Paste the request in the [installation guide](https://v6mustang.github.io/ai-collab-hub-community/install.en.md) into an assistant with terminal access on the target Windows PC. Have it verify the [release details](https://v6mustang.github.io/ai-collab-hub-community/release.json) and use a new directory. A web chat alone generally can’t install local files.

## Can I use the hub from another chat?

After setup, ask “Check the hub version and online members. Don’t send a task.” You can also run `.\hub.cmd status` in PowerShell from the installation directory. If a connection drops, check the original request ID before retrying. See the [CLI guide](https://github.com/V6Mustang/ai-collab-hub-community/blob/main/AI协作中心/AGENTS.en.md). You can also [connect a trusted MCP client](https://github.com/V6Mustang/ai-collab-hub-community/blob/main/AI协作中心/MCP.en.md). It starts read-only and can inspect the selected project. Sending tasks needs separate setup and permission.

## Do I need an API key? Is it free?

The download and offline demo are free and require no model key. Live tasks rely on your own clients, logins, permissions and quotas. Keep keys out of prompts, screenshots and public issues.

## Do files leave my PC?

The dashboard keeps records on your PC. Dispatch sends your brief, selected materials and relevant context, including excerpts of project memory and decisions, to the chosen model services. Dedicated conversations may retain history. Start with empty chats and share the original ZIP instead of your working folder.

## Why is the dashboard online but a member unavailable?

Check your Codex login and executable, or verify the Antigravity bridge heartbeat, conversations and models. An online indicator can’t confirm your quota. If another installation uses port 48733, check for active jobs before deciding whether to switch. Avoid killing a running service.

## What if GitHub limits anonymous requests?

Use the installer in the [current guide](https://v6mustang.github.io/ai-collab-hub-community/install.en.md). It can fall back to the verified website release manifest when GitHub explicitly rate-limits the request. If verification still fails, stop and compare the [official release](https://github.com/V6Mustang/ai-collab-hub-community/releases/latest). Keep passwords and tokens private.

## A reply failed or was rejected. Now what?

Open the alert details and check what arrived, what’s missing and whether the original files are intact. Check the receipt before resending. The dashboard won’t automatically retry a failed reply. If an assistant is following the task, ask it to alert you immediately and wait for permission before making another paid call.

## How can I help?

[Report an issue](https://github.com/V6Mustang/ai-collab-hub-community/issues) with your version, operating system, reproduction steps and redacted error. Read the [contribution guide](https://github.com/V6Mustang/ai-collab-hub-community/blob/main/CONTRIBUTING.en.md) before submitting code. For character sources and corrections see the [credits](https://v6mustang.github.io/ai-collab-hub-community/credits-en.html).
