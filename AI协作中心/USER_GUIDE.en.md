# AI Collab Hub V2.4.0 · User guide

[简体中文](./简明使用说明.md) · [Agent quick start](./AGENTS.en.md) · [Command reference](./REFERENCE.en.md) · [MCP](./MCP.en.md)

For English terminal help, use `$env:AI_HUB_LANG = 'en'` in PowerShell. The optional skill examples use PowerShell 7.

I built this with **100% vibe coding** for fun. Come try it and make it yours! — V6Mustang

## Give it a spin in a minute

Extract the entire Windows ZIP to a new writable folder. Open **[Start Here.html](./Start%20Here.html)** in the extracted application folder. Keep the scripts and images beside it. You can switch between English and Chinese.

Start the book club demo. Eight strangers have 45 minutes to meet and a budget of 100 yuan. Codex plans the agenda, Claude checks the cost and Gemini comes up with an icebreaker. Pause, skip ahead or tell them they only have 20 minutes. Copy the plan, then play again without introductions.

The demo runs offline with scripted replies. It needs no Node.js installation, login or credits and creates no task history. On the new task page, the demo opens separately. The sample brief fills an editable draft that you can send to real members.

## Connect your own AI

1. Install [Node.js 24 or later](https://nodejs.org/en/download) on Windows x64. For the standard installation, double-click **Start Hub.cmd**. You can also open the connection guide in **Start Here.html**, pick a local AI client and send it the instructions White Dragon prepares. Open the folder containing `connect.cjs` in that client first. Review requests for terminal and loopback access.
2. To check manually, open PowerShell in that folder and run `node connect.cjs --check`. When `ok` is true and `online` is false, run `node connect.cjs --start` if you want to launch the dashboard. The top-level online flag describes the hub. The individual member entries show connection readiness. A successful check sends no tasks and cannot verify your account quota.
3. Visit the [dashboard](http://127.0.0.1:48733/?lang=en) or reopen the [connection guide](http://127.0.0.1:48733/welcome.html?lang=en#connect). Use your own signed-in Codex client for Codex work. For Claude and Gemini, [set up Antigravity](./connector/README.en.md) with two dedicated conversations. Keep Antigravity running and signed in. Use only the designated exchange folder for that project. These chats may retain context across projects.
4. A local terminal client such as Claude Code, VS Code Copilot or Cursor can help operate the hub. That alone does not make it a recipient. The recipients are Codex, Claude and Gemini. DeepSeek is a local character preview.

**Upgrading?** Keep your old folder and back up your data. Check all projects for unfinished tasks before stopping the old service. Only one copy can own port 48733. Extract into a new folder and check the version and connections there. The clean ZIP has no user records, accounts, conversation bindings or preferences. It includes the character presets. Classic mode and its separate web research channel are outside this package.

## Send one small task

1. Pick a project and create a new task. Try “Plan a one-hour book club. Leave ten minutes for open discussion.”
2. Start with one member, or choose up to three. Give everyone the same task for independent proposals. For different roles, try “Draft a schedule,” “Find timing risks” and “Suggest an opening question.”
3. Check the members, files and brief before sending. **Each recipient gets the selected materials and can use your model credits.** Offline work may queue and send automatically when a member reconnects. For image tasks, check that every recipient can view images.
4. Open the task board to follow replies. Export a Markdown summary or start a follow-up task from a result. The crown marks the initiating agent. Its project workspace holds returned originals. You choose recipients and a review moderator separately.

## Use the hub in a chat or terminal

Ask a connected assistant “Check the hub version and online members. Don’t send a task.” For real work, specify the project, recipients, goal and allowed files. For example, “Ask Claude and Gemini for three book club names each. Bring back their answers and a link to the task.” That uses two model calls.

The first two PowerShell commands below only show help and status. **The last one sends a real task to Gemini** and waits for the reply.

~~~powershell
.\hub.cmd help
.\hub.cmd status
.\hub.cmd ask gemini "Suggest three book club names" --request-id bookclub01
~~~

Use a new request ID for each new task. If your terminal closes or the connection drops, run `.\hub.cmd result --request-id bookclub01` to check the original job. If an ID conflicts, inspect the first task before doing anything else. For a custom Node.js installation use `node agent-cli.cjs` in place of `.\hub.cmd`.

- For another Codex chat, the [optional skill](./skills/ai-collab-hub/SKILL.en.md) can locate this installation. Check with `node install-skill.cjs --check`. If you choose to install it and see `ready`, run `node install-skill.cjs --install`. Existing skill folders are preserved. Check an existing binding before adding another. State the project name in new chats.
- For a trusted client with local stdio support, [configure MCP](./MCP.en.md). It starts read-only and can read existing project data. Sending work takes separate setup and permission. Keep the project and initiating agent consistent across commands.

## Review ideas together

Wait for two or three independent drafts. Start cross-review on the original task, choose one or two rounds and pick a participating member to summarize. The first review starts immediately. Members receive relevant excerpts and may receive the original images and workspace files again. Review what you are willing to share before proceeding.

In step-by-step mode you can add instructions between stages, up to 600 characters combined. Automatic mode runs peer review, revisions and a final summary. The CLI shortcut `review` uses automatic mode. Original images and workspace files need the full workflow. Check the original task for complete replies when an excerpt is shortened.

| Members | Total calls for one round | Total calls for two rounds |
| --- | --- | --- |
| 2 | 7 | 11 |
| 3 | 10 | 16 |

Totals include the initial drafts. Each round adds two calls per participant and the final summary adds one. Retries and follow-up edits cost extra. The two Antigravity conversations share a limit of 12 deliveries per ten minutes. Codex calls are separate. At the limit, wait, check receipts and retry only unfinished work.

## Share materials and collect files

**Ordinary uploads** work for quick discussion. Drop, paste or select files. Uploads initially stay local. Dispatch sends the selected items to every recipient. For a private one-person review, create a separate task for that member. Select up to six items total across both kinds of storage.

- Each ordinary upload can be up to 20 MiB. Ordinary project storage is 512 MiB, including removed items. PNG, JPEG and WebP images can be up to 16,384 pixels on the longest edge and 64 million pixels overall. Crop sensitive details before sharing. On the image canvas, add a point or box with up to 300 characters. Reusing the image can include your annotations. Put critical dimensions in the brief too.
- For PNGs with data after the image ends, confirm the cleanup prompt to upload a separate `.clean.png` copy. The source stays intact. This strips trailing bytes only. Metadata inside the image may remain. The size limit applies before cleanup. Canceling abandons the batch. Re-export damaged or oversized images. Workspace copies retain all bytes, but sending a PNG with trailing data is blocked.
- Ordinary UTF-8 text, HTML and SVG excerpts total up to 4,800 characters. For PDF, GLB and ZIP files, members receive basic file information only in this mode. Export relevant PDF pages as images for visual review.

**Workspace transfers** are for larger originals, returned files and handoffs. Choose the project and lead, upload a nonempty original of up to 8 GiB and leave disk space for copies. Select the files in a task and enable receipt of originals. To request new files without inputs, just enable receipt and describe what you need, such as an agenda in Markdown and assignments in CSV. Each member can return up to six files. Check sender, task and contents before opening files. Select a returned file in a new task for the next member. Removing a listing can leave a disk copy.

File size and model access are separate. Claude and Gemini need a transfer-capable bridge. The temporary read-only Codex session can inspect supported images and text excerpts. For other formats it may see just basic information. New Codex text files such as Markdown, CSV, JSON, HTML and SVG share a 1 MiB output limit.

## Generate an image

Global tool rules apply across projects to future dispatches. Keep private project information out of them. For image generation, enable native generation on a new task and choose a ready Gemini connection. Describe the image, check the recipients and include only approved references. Each request uses credits for one image through Antigravity’s built-in Nano Banana tool. Leave generation off for image review.

Look in the lead’s workspace for the original. Compare it with a shared image in the task view without making another call. Check both the tool report and the verified original. If the receipt is missing, check the original conversation and files before considering another request. This mode currently requires Gemini.

## Keep a project organized

Each project has its own members, files, tasks, annotations, saved outputs and memory. Finish or stop pending work before changing members or models, or archiving a project. You can set Codex’s model and reasoning level by project. Claude and Gemini use the models assigned to their dedicated chats.

- Project memory holds up to 4,000 characters. A confirmed decision holds up to 500. Future work receives excerpts of up to 900 characters combined. Repeat essential requirements in the brief and include only context that the project members may see.
- A review can raise open questions. Save the decisions you actually make. Saving an output with the same title adds a version you can compare line by line. Restoring an earlier version adds another revision and keeps the intervening ones.

## Meet the companions

The [character page](http://127.0.0.1:48733/?lang=en#personas) lets you try each voice. The persona switch affects the wording of future work in that project. Existing tasks and their reviews keep their original setting. Clicking a companion is a separate local interaction. It uses no credits.

| Companion | The running joke |
| --- | --- |
| White Dragon · Codex | Every disclaimer adds another scale to her armor. She’ll deny she’s blushing, but her tail gives her away. |
| Lady Claude | A Chinese pun turns an account ban into a noble title. You might get knighted for a headpat. |
| Star Kitty · Gemini | Her “remarkably, remarkably” enthusiastic praise is a fan favorite. A ball of yarn is a plot thread waiting to happen. |
| Blue Whale · DeepSeek | Fans call her “Big Fat Fish.” She insists she’s a whale and runs on rice. Think of each grain as a token. |

In a small window the crew docks in the top bar. Enlarge the window to restore their position and drag them as a group. Use the minus to collapse, the paw to expand, and the dots or right-click to change size, motion and status bubbles. Blue means working, green ready, orange waiting or paused, and gray disconnected or outside the project. Check the task card for the actual status.

Try the [whale preview](http://127.0.0.1:48733/?lang=en#deepseek) to add her to the crew or watch her eat. Click for headpats, winks and starry eyes. Each companion has 12 click lines and the whale has four extra mealtime lines. Action previews last eight seconds. Press Esc to end one early. You can inspect the layers and save the whale’s transparent artwork. See the [credits and artwork terms](./ARTWORK.en.md).

## Pause, stop and handle problems

- Pausing holds back pending deliveries. Messages already sent may still finish. Stopping cancels queued work and stops accepting replies. It cannot recall messages already sent.
- When a failure alert appears, check what arrived, what is missing and whether the original files are intact. On reconnect, inspect the task and relevant receipt first. Retry only the affected member after deciding whether another call is worth the cost.
- Closing a tab leaves the service running. Before exiting, check all projects and finish or stop queued, running and paused tasks and reviews. Double-click **Stop Hub.cmd** when idle. Keep the service on loopback. To share the hub with someone else, give them the original release ZIP.

Software and documentation use [MIT](./LICENSE). The [character art](./ARTWORK.en.md) has separate noncommercial terms.

## Long replies and recovery

The updated Antigravity link accepts up to 12,000 Unicode code points per reply, including spaces and line breaks. The complete JSON receipt can be up to 160,000 bytes. The same limits apply to captions for images and files. File size limits are separate. The dashboard reports the size of an oversized reply and leaves the original receipt on the local machine. Check the task and original before considering a retry. Never resend without permission or publish receipts, tokens or chat bindings.
