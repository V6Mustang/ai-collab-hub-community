# AI Collab Hub Community · FAQ

> **Town edition**　Use the [single project link](https://github.com/V6Mustang/ai-collab-hub-community) for setup or development. This page is for classic v2.8.4.

[简体中文](./FAQ.md) · [Home](https://v6mustang.github.io/ai-collab-hub-community/en.html) · [User guide](https://github.com/V6Mustang/ai-collab-hub-community/blob/main/AI协作中心/USER_GUIDE.en.md)

## Can I try it without an account?

Yes. Extract the entire [V2.8.4 Windows ZIP](https://github.com/V6Mustang/ai-collab-hub-community/releases/download/v2.8.4/AI-Collab-Hub-v2.8.4-Windows.zip) and open **Start Here.html**. Try planning a book club for eight strangers, then cut the meeting to 20 minutes. The demo works offline without Node.js, a login or model credits. It uses scripted replies and stays out of your task history.

## Can I meet the anime-style AI companions first?

Yes. [Try the desktop pets in your browser](https://v6mustang.github.io/ai-collab-hub-community/en.html#companions). Click the one holding a bowl of rice. Fans call her “Big Fat Fish,” but she insists she’s a whale. Each character has a few scripted lines. Clicks cost no model credits, and the pets stay inside the page.

Bilibili fans imagine AI models as anime characters. In this project, the white dragon from GPT fan art represents Codex. For a real group chat, you choose who does what. Lady Claude could write the code and Gemini’s Star Kitty could review it. DeepSeek’s Blue Whale is here for the rice and is preview-only. If you want to remix these open-source desktop pets, MIT covers the code. Check the [separate artwork terms](https://v6mustang.github.io/ai-collab-hub-community/credits-en.html) before adapting or sharing the designs.

## What’s the difference between the demo and a sample brief?

The demo opens in a separate tab and leaves your draft alone. The sample brief fills a real draft. Check the recipients, files and text before sending. Real tasks use your accounts and may incur charges.

## I don’t code. Can I still customize it?

Try the [interactive workshop](https://v6mustang.github.io/ai-collab-hub-community/make-en.html). Choose a small change, make an empty folder and paste the generated request into a local assistant that can edit files. It will work in a fresh copy with simulated replies. Try fictional data, and keep your regular installation separate.

## How do I get Codex, Claude and Gemini working together?

Start the local dashboard and check your Codex connection. Set up [two dedicated Antigravity conversations](https://github.com/V6Mustang/ai-collab-hub-community/blob/main/AI协作中心/connector/README.en.md) for Claude and Gemini. Choose members and assign their roles. After their independent proposals, you can run cross-review. You can pause and add instructions from the dashboard.

## Should I start a group chat or an autonomous run?

Choose **Group chat** to let teammates respond to each other. Each turn includes the original question and earlier messages in that room. Jump in or ask the lead to wrap up. Choose **Autonomous runs** for a deliverable. Set a lead and a call limit, then let the lead plan the order of work and summarize it. Leave room for a final summary in either mode.

## Can I get independent answers from the same model?

Yes. In Members & sessions, choose one to six conversations. Cross-review needs at least two. Gemini starts new Antigravity conversations. Codex uses temporary read-only threads, up to three per run. Claude still uses a dedicated conversation. Separate chats share the host project and account limits. Three independent Gemini answers take three calls. Planning, drafting, cross-review, revisions and a summary together take 11 calls for that team.

## Can a new agent learn what the hub does?

Give it the extracted folder, the [agent guide](https://github.com/V6Mustang/ai-collab-hub-community/blob/main/AI协作中心/AGENTS.en.md) and the [feature index](https://github.com/V6Mustang/ai-collab-hub-community/blob/main/AI协作中心/REFERENCE.en.md#feature-index). An agent with local terminal access can run `node agent-cli.cjs help sessions` and `node agent-cli.cjs schema sessions-all` to discover session tools beyond the basic list. On a new PC, sign in and set up connections again. Chats, preferences and conversation bindings stay on the previous computer.

## Can sessions exchange files or generate an image?

For multi-session runs, file features currently require an all-Gemini team. Collecting deliverables saves them in Shared files. If you also allow forwarding, later speakers or assigned reviewers can receive them. Independent replies keep files separate. To make a new image, enable global tool rules, choose independent Gemini replies, then turn on file collection and native image generation. Verify the returned file and receipt. If you only get a description, check the original run first.

## What does a replacement conversation receive?

Check the original run first for replies and potentially billable attempts. Replacing an expired conversation requires separate approval. Its replacement receives the original brief, relevant history for that member on this run and approved materials. Other projects' chat history stays behind. Recovery only resumes missing work and may use more credits. Increasing the overall budget requires separate approval.

## What can teammates search or share?

**Hub-assisted search** lets teammates propose public terms for the hub to look up. The search provider receives the query, so keep private details out. With this option off, each client can still use its own native search settings. To request no web research, start the topic with `[offline]`, turn off hub search and leave out web links. The model service itself may still need a network connection.

**File handoffs** require separate permission. Teammates can choose which new files to pass on and who receives them. You can also select a workspace original and send it directly to a particular member. A quote in a reply may appear in the conversation or final summary.

## Does everyone start over if one person is missing a file?

Open the original task and check who needs what. Choose **Add material and retry** and supply a note or file. To replace an earlier draft, exclude it from that member’s inputs. Check the recipient and files before confirming. Only that member retries. Completed work stays in place and subsequent steps share the original budget. Even failed requests can incur charges once sent. This option is unavailable in cross-review and image generation.

## How do I check whether the entire document arrived?

Choose **Verify full text** and provide nonempty UTF-8 text. Expand the member’s receipt for the file name, byte count and delivery method. Inline and verified bundle receipts cover delivery to the connector. Paged receipts require continuous retrieval from the beginning to the end. To check understanding, ask for a quote from the middle and how it supports the conclusion. Supply a text version for images, scans and archives.

## Can I use the token counts to calculate my bill?

Reported tokens appear only when a connector supplies them. A missing value means unknown. Estimates leave out attachments, tools, system instructions and private client history. Repeated text does not guarantee a cache hit. Check your provider’s billing records for charges.

## What if I only have one client?

You can use a signed-in Codex client on its own. Other clients with terminal access can help you install or operate the hub. This does not make them recipients. Blue Whale, the DeepSeek companion, is a visual preview only.

## Where did the companions go?

In smaller windows they move to the top bar. Use the minus button to collapse them and the paw to bring them back. Enlarge the window to restore their previous position. Add Blue Whale from the character page. [Meet the crew and learn the running jokes](https://v6mustang.github.io/ai-collab-hub-community/credits-en.html).

## Can my AI install it?

Paste the request in the [installation guide](./install.en.md) into an assistant with terminal access on the target Windows PC. Have it verify the [release details](https://v6mustang.github.io/ai-collab-hub-community/release.json) and use a new directory. A web chat alone generally can’t install local files.

## Can I use the hub from another chat?

After setup, ask “Check the hub version and online members. Don’t send a task.” You can also run `.\hub.cmd status` in PowerShell from the installation directory. If a connection drops, check the original request ID before retrying. See the [CLI guide](https://github.com/V6Mustang/ai-collab-hub-community/blob/main/AI协作中心/AGENTS.en.md). You can also [connect a trusted MCP client](https://github.com/V6Mustang/ai-collab-hub-community/blob/main/AI协作中心/MCP.en.md). It starts read-only and can inspect the selected project. Sending tasks needs separate setup and permission.

## Do I need an API key? Is it free?

The download and offline demo are free and require no model key. Live tasks rely on your own clients, logins, permissions and quotas. Keep keys out of prompts, screenshots and public issues.

## Do files leave my PC?

The dashboard keeps records on your PC. Dispatch sends your brief, selected materials and relevant context, including excerpts of project memory and decisions, to the chosen model services. Dedicated conversations may retain history. Start with empty chats and share the original ZIP instead of your working folder.

## Why is the dashboard online but a member unavailable?

Check your Codex login and executable, or verify the Antigravity bridge heartbeat, conversations and models. After an upgrade, also check that the connector still points to the right installation and uses matching scripts. If they differ, preserve your bindings and files and follow the connector guide before trying again. An online indicator can’t confirm your quota. If another installation uses port 48733, check for active jobs before deciding whether to switch. Avoid killing a running service.

## What if GitHub limits anonymous requests?

Use the installer in the [current guide](./install.en.md). It can fall back to the verified website release manifest when GitHub explicitly rate-limits the request. If verification still fails, stop and compare the [official release](https://github.com/V6Mustang/ai-collab-hub-community/releases/latest). Keep passwords and tokens private.

## A reply failed or was rejected. Now what?

Open the alert details and check what arrived, what’s missing and whether the original files are intact. Check the receipt before resending. The dashboard won’t automatically retry a failed reply. If an assistant is following the task, ask it to alert you immediately and wait for permission before making another paid call.

## How can I help?

[Report an issue](https://github.com/V6Mustang/ai-collab-hub-community/issues) with your version, operating system, reproduction steps and redacted error. Read the [contribution guide](https://github.com/V6Mustang/ai-collab-hub-community/blob/main/CONTRIBUTING.en.md) before submitting code. For character sources and corrections see the [credits](https://v6mustang.github.io/ai-collab-hub-community/credits-en.html).
