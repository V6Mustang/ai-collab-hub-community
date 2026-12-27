# AI Collab Hub V2.8.4 · User guide

[简体中文](./简明使用说明.md) · [Agent quick start](./AGENTS.en.md) · [Command reference](./REFERENCE.en.md) · [MCP](./MCP.en.md)

## Town preview 10 · One link to start

Send [the project link](https://github.com/V6Mustang/ai-collab-hub-community) to your local assistant and say “Please install AI Collab Hub.” In New task or Help, choose **Share hub** to copy just the link or include a request. Use an assistant that can download files and run local commands. It checks the package, installs a separate copy for the current user and returns a local link. Approve missing components and sign in yourself if needed. Setup sends no task.

Use **the same link** to say “Continue developing AI Collab Hub and change …”. The assistant reads the source, release state, outstanding work and test evidence. Accounts and private tasks remain on the original computer.

Already set up? Open [Quick start](./快速开始.html#en) and choose **Start a task**. Replace the example with your own idea. Real requests can use model credits.

- You can also open **打开协作小镇.exe**. With all three connected, enter a brief in New task and choose **Let Codex lead**. One confirmation starts a plan, three contributions and a final edit. The original task includes a downloadable Markdown file.
- Choose **Watch in town** to see the same work. Click a resident to see received answers. Right-click or hold the name to write a private or public message. Public updates can inform later steps. Use the desk to check files and pending actions or export the public record.
- Save the final file locally before closing. Check the original task after interruptions. If file saving failed, save the retained text from the desk without another model call.
- Automatic collaboration here uses fresh text conversations. The assistant entry uses the default project. It requires Windows x64, Node.js 24+, Codex access and Google model access. With no portable CLI installed, manual relay is still an option.
- For development on another computer, download the main branch of the public repository. Transfer public project journals separately. Only approved excerpts become shared memory. See [the handoff](./TOWN_START.md).

## Working in town

Extract the whole package into a separate folder. Open **打开协作小镇.exe** on Windows with an existing Node.js 24 or newer. The launcher opens a browser and a control window. Review pending work and mail before closing it.

- The launcher uses a random loopback port and separate data in `%LOCALAPPDATA%\CollabTownCommunity\Town\hub`. This folder is exclusive to the community town. Codex connects locally. With no optional client you can choose manual text relay for Claude and Gemini. A fresh install has an empty project. The setup and default port described under “Moving to another computer” apply to the regular installation.
- Watch the [English walkthrough](https://github.com/V6Mustang/ai-collab-hub-community/releases/download/v2.8.4-town.10.1/Town-Guide-en.mp4). Watch all the way to the end. It shows the package route. You can now just send the public link. Never share your own working folder.
- Open a task and select **Watch in town**. Select the colored table in the square or **Desk**. The wooden sign in front opens the noticeboard. Escape closes the menu, drawer, room or recording before exiting.
- Watching sends no work. The desk offers actions depending on the task. Pause future dispatches, confirm a resume, clarify requirements, check receipts, save decisions, supply missing material, retry a step or restore a copy. A retry can consume credits. Check the original if a required action is unavailable.

### Sending mail

Right-click a character or name, long-press it, or focus its name and press Shift+F10. Select **Send a message** and check the exact seat name, including its A or B suffix.

- **Private** is the default. The addressee gets a separate isolated conversation for one extra call. Private text stays out of shared work, journals and handoffs. Delivery is disabled when an isolated conversation is unavailable.
- **Project** addresses a named member in a public post on the current task. Turn off the reply request to post without an extra call. Future dispatches on that task receive recent posts, up to 12. Calls already sent remain unchanged. Use reviewed project memory for another task.
- Delivery and reply animations follow actual receipts. Resolve any uncertain receipt before considering a resend. The mailbox supports search and pages of 50 messages.

### Files, journals and memory

1. Save a verified reply as Markdown in **Tasks**. A file tag shows the name and extension. Inspect the list to distinguish originals, automatic copies and your own saves.
2. Under **Journal**, export a task or preview the project and export all chapters. Public `.town.json` includes public answers, messages, handoffs and file names. Private mail and attachment bytes are excluded. Review quoted material before sharing.
3. Preview an import, optionally keep it on this computer and play a chapter. The arrows change chapters and **Back to live** restores the original town. Timing is compressed.
4. Prepare a handoff from one chapter or the latest eight. Review and edit the extract before appending to the 4,000-character project memory. Enable confirmed memory and decisions for a new multi-session task.
5. Under **Mail → Private → Archive**, save a separate `.townmail` with a passphrase of at least ten characters. Keep the passphrase elsewhere. Imported archives can be searched and retained as encrypted copies. They never supply model context. Live mail in the local database has no separate encryption.

### Viewing tasks

1. Choose **Watch in town** in a task, review, group chat, autonomous run or multi-session detail. The viewer follows the current task without sending work. Choose **Back to task** to return directly. Escape closes the drawer, leaves a room, then exits.
2. Bubbles show progress. Select a person or **Replies** to read confirmed answers. User posts and reference materials stay out of the group log here. Members can still quote them in a reply. Older completed review text is retrieved on demand within the same project and review.
3. Select a building or **Homes** to visit. A resident reported offline sleeps in an armchair and can be tucked in. Loss of the dashboard connection holds the last update. DeepSeek is a preview. A project chair need not have a work seat.
4. Completed work can be replayed at different speeds. Replay timing is illustrative. Check original records for files, calls, charges, errors and permissions.
5. Use **Replay this step** on a completed reply. A purple review card goes to the named reviewer’s partner. A green folder represents a completed receiving step for an original. General reviews use the shared tray. A microphone marks a group speaker.
6. In **Replies**, choose **All** for dependencies, file handoffs, calls and outstanding decisions. Copy status, original files, reading evidence and saved versions are separate. Use the desk to record a pending decision. A complete inbox does not establish user approval.
7. An original can go to several people. In a completed task, find the sender’s reply and choose **To Claude** or another recipient to replay a specific receipt. A late confirmation adds a green folder animation without increasing the reply count.
8. The board, recent items and Ctrl+K share the latest project status. Each group chat or autonomous run occupies one row. Choose **Needs attention** or combine a seat name and status in search. A finished review can still have open decisions.
9. Choose **Noticeboard** or the sign in the square. Follow parallel work, dependencies and changes. Independent workers have separate folders. Street numbers come from this project's session history. A replacement keeps its seat. A busy neighbor reveals no details of another task.
10. The material view shows consecutive bytes read for each paged original. Check full-text evidence separately. **Show in task** returns to the relevant step or member. The desk handles eligible material requests and pending decisions. Earlier delivery attempts may still require checking.
11. Explicit agreement, disagreement and open-question headings link to the source summary. Version numbers and restore markers apply to saves of that particular reply. Check the original work before approval.
12. Open an item from a filtered board or archive and return to that list to resume at the same row. Clear filters if the item no longer matches. Reloading the page clears this state. Short numbers match visible text. Use an ID prefix or at least four hexadecimal characters to search internal IDs.
13. From a child task, choose **Watch full run in town** to view the parent workflow's posted messages. Exit to the same child task. If verification fails, review that task before taking further action.
14. While reading, use the new-replies button to jump to incoming answers. A member filter counts only that person's responses. After opening an original reply from the noticeboard, choose **Noticeboard** again to return to the same row. Group chats show new messages at the bottom. When a narrow panel fully covers the town, drawing pauses while the hub keeps working.
15. Review journal entries before sharing them. Even a public task may contain sensitive information.
16. If the town says **Reply received, copy not saved**, the reply is still readable. Open the desk and verify the sender before restoring their copy. Check the updated copy status in town. If the task record itself could not be saved, check the task and its receipts before dispatching anything else.
17. While the town covers the workbench, the desk companions pause their animations and stop following the pointer. Replies still arrive. Return to the same task to see the latest status, with your existing docking and motion settings.

### Run your first trio

1. Sign in to local Codex and check that it is ready. Write a brief and select **Trio relay** on New task, or use **Members & sessions → Codex-led trio**. The shortcut opens an editable proposal. It copies the brief and visible assignments for selected members. Hidden roles, files, earlier replies, permissions and memory stay behind. Save unsent drafts before reloading.
2. Put Codex A first to plan and edit. Give Claude B and Gemini C one text assignment each. The default budget covers one plan, three drafts and the final edit. The project chair is a separate badge. Review the audience, the five calls and any memory you want to include before confirming.
3. Open **Watch in town** and select the colored table. In **Tasks**, open the handoff for one seat. Review it, copy the entire slip, open a fresh blank conversation with the right external model and send it. Start a new chat for every manual turn, including private mail. Never use a work chat to handle private mail.
4. Mark the turn sent only after sending it. Paste the code and complete response. A folded first line is accepted. Empty, mixed, duplicate and mismatched replies are rejected. A draft survives returning to the queue in the same tab. A code matches a turn. It cannot verify the external model or delivery.
5. Keep the launcher running while a handoff is pending. If interrupted, check the original receipt, the external conversation and possible cost before considering a retry. There is no automatic resend. Codex uses its own eligible thread to combine the drafts and public updates. Verify the final reply and file at the desk.
6. This copy supports one manual seat each for Claude and Gemini. These seats are text-only. Use session modes for relayed collaboration. Standard group chats, autonomous runs, file transfers and image tools require the matching connections.

### Check visibility during handoff

- Match the name and seat letter before writing. Only pending mail for that recipient and channel appears in the manual mail queue. The two channels keep separate drafts. A public post without a reply request adds no model call.
- Import is a preview. Keeping a journal on this device and appending memory are separate actions. Review the final files and latest public corrections before older replies. Edits to a chapter and the recent-project extract are kept separately. Opt in when dispatching a new session.
- In a cross-review summary, write each actionable question on its own line after **Decision needed:**. Open question, Pending decision and the Chinese equivalent are recognized. A title alone is for navigation. Repeated questions, fenced examples and explicit empty answers add no pending items.
- The live run used native Codex and operator-relayed Claude and Gemini. It covered five work replies, three private replies, one public reply and three new-session checks. It used no fixed chats from the desktop installation.

Recovery used synthetic fixtures. Without WebGL 2, reading and return remain available.

## Moving to another computer

Extract the entire ZIP on Windows, then open 第一次使用.html. Choose the demo to explore without contacting a model. If your agent can read local files and run commands, give it the extracted folder and this request.

> Read AGENTS.en.md and the feature index in REFERENCE.en.md. Check for Node.js 24 or later, run node connect.cjs --check and node install-skill.cjs --check, and check help sessions and schema sessions-all. List what works here, what requires setup or permission and what only the web UI offers. Include file delivery, multi-session work and handoff. Do not read conversations or dispatch tasks. Ask before installing anything or signing in.

The [agent guide](./AGENTS.en.md) explains where to look. Each client determines whether it can use skills, a terminal or MCP. The optional Codex skill needs a separate install. Check its binding again if you move the folder.

Sign in and choose a project on each computer. To use Gemini or Claude, [set up the Antigravity connector](./connector/README.md) on that computer. Downloads exclude your personal memory, chat history, working files, credentials and conversation bindings. A ready connection does not verify quota or delivery.

## Draft a task and check the result

Write your brief. Compare, Find gaps and Plan steps add one instruction at a time. Undo removes the last addition until you edit it. Click a member card to select a recipient. Lead only and Select all are available for regular tasks. Open Settings to choose the lead or collect files.

Preview shows recipients, assignments, the brief and filenames without calling any model. Check project memory and tool permissions separately. Go back to edit before sending. Delivery may be irreversible. Recheck materials and permissions when switching to multiple sessions.

For a finished multi-session run, start with the result or files at the top. Select a stage to find its reply. If interrupted, inspect delivery details before resuming. Background tabs release their live connection and catch up when you return. Save any drafts before refreshing older tabs after an update.

## File exchange and recovery

[Change history](./CHANGELOG.md) · Recheck the original run before authorizing recovery.

1. **Select materials.** Upload to Shared files, then select up to six images or text files in Members & sessions. Each file can be up to 20 MiB. Sharing original images requires explicit permission. Full-text verification accepts text only, up to 260,000 UTF-16 units in total. Each participant receives the material on its first step. Later turns retain context. Page markers check coverage, not comprehension. Image acknowledgements are self-reported. Verify details that matter.
2. **Choose who gets files.** Multi-session files currently require Gemini. Collecting files saves them to the project. When you also enable handoff, later speakers receive group chat files. Reviewers receive assigned drafts, authors receive any review attachments and the coordinator gets revisions or unrevised drafts when review is off. Independent answers do not exchange files. Up to three deliverables per step. Planning has none. Reviewer files are optional. Other execution steps require files when collection is on.
3. **Native images.** Enable global tool preferences. Choose independent Gemini answers, collect files and request native image generation. The hub requests Nano Banana and checks the conversation folder, timestamps and content of one image. It reports unverifiable output. File evidence alone cannot prove the specific model.
4. **Check before continuing.** Review the plan, attempts, confirmed sends, valid replies and uncertain charges. Check the original receipt first. Confirm only the missing steps. Completed work stays in place. Late replies are checked again before dispatch. Approve any higher total budget. If a session expired, separately authorize handoff of its relevant history, original brief and approved material to a fresh conversation. Unrelated conversation history stays behind.
5. **Understand the boundary.** Each step gets separate input copies and a delivery folder. The hub rejects links, nested folders and unlisted files. Antigravity conversations still share the host project. There is no OS-level isolation. Use the existing workspace and standard tasks for large files, other models and archives. Legacy sessions.json remains readable. New runs use per-run checkpoints. Use only one server per data directory.

## Session modes and call budgets

Open **Members & sessions** in your project. Pick a mode, then choose a model and a fresh or existing conversation for each member. Roles are optional. New requests start fresh. Include approved project memory and decisions only when needed. Check the audience and call limit before sending.

| Goal | Mode | Calls for N members |
|---|---|---|
| Independent answers | Ask | N |
| Each person hears earlier speakers | Chat | N |
| The first member assigns work and combines results | Autonomous | N + 2 |
| Independent drafts, peer review, revision and a final answer | Cross-review | 3N + 1 |
| Plan first, then run the full review | Autonomous with review | 3N + 2 |

For example, Codex can chair a team of three Gemini sessions in 11 calls. A plans, A reviews B, B reviews C and C reviews A. The authors revise their own drafts and A combines them. Select a project member as chair in the dashboard or specify --lead gemini. The badge costs no extra call. When enabled, custom global preferences accompany the first turn for each participant. One multi-session run can be active per project. Pauses and notes affect upcoming batches. Stopping cannot recall messages already sent. Check the original receipt after a failure. The hub never resends it automatically.

- Choose 1–6 conversations, including at most three read-only temporary Codex threads. Reviews need at least two participants. Gemini starts separate Antigravity conversations. Use fixed chats for integrations without session creation, including Claude.
- Continue a single session or the whole group, or reuse roles with clean context. Archiving preserves history. Continued threads retain earlier context. The hub never silently replaces an expired session. Connector restarts invalidate temporary Gemini bindings. Codex threads expire after 30 idle minutes, 64 turns or a server restart.
- Up to 24,000 UTF-16 units per task and 12,000 Unicode code points per reply. Separate chats share a filesystem. Antigravity may choose a different model. Distinguish client metadata from self-reports. The connector shares a rolling 12-call allowance over ten minutes. Batches wait for capacity. Check the client for actual charges.
- **If prompted to restart**, save your work, finish active jobs and reload the affected connector first. Recheck or snooze for 15 minutes. The dashboard polls while open. Check agent status when it is closed. Clients that expose no version or upgrade signal cannot reliably trigger a notice. Simply going offline does not require a restart.

## Legacy pairs

Open the legacy Dual Gemini view from Members & sessions and write a question in each column. Starting a pair creates two separate Gemini conversations and sends one turn to each. The Hub does not attach project memory, the pinned chat or the other reply. After both succeed, follow up in one or both columns. Leave a column blank to skip it. Start another pair for fresh context.

Text only. Both chats share a project directory. Separate conversations do not isolate file access. Antigravity may fall back to Flash if the requested Gemini model is unavailable. The connector allows 12 calls in total per 10 minutes. Restarting the connector ends temporary bindings but keeps local history. Stopping a wait cannot recall messages. Check the original receipt before considering another billable call.

In the installation directory, run `node twins-cli.cjs status`. Check AI_HUB_PROJECT before sending. With approval, use `node twins-cli.cjs open --a "First question" --b "Second question" --request-id pairdemo01`. Read the result with `node twins-cli.cjs result --request-id pairdemo01`. Follow up using `node twins-cli.cjs continue g-ID --a "More detail" --request-id pairdemo02`. Use a new request ID for each new action.

**V2.8.4 local interface preview.** Keep this and earlier versions in separate folders and back up your data. Both use port 48733, so only one can run at a time. Check all projects for unfinished work before stopping the previous version. Start the new copy from its own folder and verify the version.

## Using the workbench

- Press **Ctrl + K** (⌘ K on Mac) or select **Quick find** to search loaded pages, tasks, group chats and runs in this project. Use ↑ ↓ to select, Enter to open and Esc to return. Searches stay local and never start a run.
- Expand **Permissions** before a chat or run to review Hub search, file handoffs and any approved web pages. Turning off Hub search leaves native tools at their client defaults. Check members and the call budget before confirming.
- If a draft is too long, the editor keeps the text and tells you how much to trim. Check errors in the dialog and verify the original request before retrying. Drafts are in this tab’s memory only. Save them before reloading. Reselect files if their upload was never confirmed.

For new, standalone Antigravity tasks with strict full-text verification and text-only input, V2.8.4 can retain up to 48,000 Unicode code points per reply. The complete JSON receipt still has a 160,000-byte ceiling. The first limit reached applies. Existing tasks, group chats, autonomous runs, reviews, original-file transfers and images keep their previous limits. The link still recommends at most 12,000 code points. Use a file for longer deliverables.

## V2.7.3 stable

- Projects take turns when using the same teammate. Pausing or cancelling prevents new dispatches. A call that already reached the client can still incur charges.
- If a new task, chat or autonomous run loses its acknowledgment, the dashboard checks the original request without sending it again. If the result is unclear, open the original record or run `result --request-id ORIGINAL_ID --full` or `flow --request-id ORIGINAL_ID --full`. Do not change the ID and resend. Use a distinct operation ID for each authorized retry or supplement.
- If the binding or connector capabilities change, check the linked chats and restart the affected connection. Verify the original task first. On a failure or `ATTENTION_REQUIRED`, tell the user immediately what was saved, what is missing and which calls may incur charges. A missing shared copy can be restored with approval from the saved reply without a model call.
- Use **Verify full text** for complete text attachments, limited to approved recipients and files. Check the receipt and independently verify key details. If no usage data is available, the dashboard only estimates visible text.

## V2.7.2 · Continue after a missing file

1. Open the original task, group chat or autonomous run. Find the teammate who flagged missing material. Check the missing item, completed work and calls left.
2. Choose **Add material and retry**. Add a note or file. To replace a draft, exclude the old one and add the new one. This only changes the recipient’s next input. The original stays on disk and in the history. Choose **Verify full text** for a complete, nonempty UTF-8 text attachment.
3. Check the recipient and the retained and added files before confirming. Only that teammate retries. Completed work stays in place. Pending steps and the final summary can proceed within the original budget. Replies may quote the attachment. If disconnected, check the original run. A failed call may still incur charges.
4. Expand the supplement history and token details to inspect the earlier report, delivery method and byte counts. Reported tokens appear when available. Estimates exclude files, tools and private client history. Use provider records for billing.

Verification shows that the connector received the full text or that the reader fetched every page. Check references in the answer to assess comprehension. Supply text for images, scans and archives. If the text is too large, split it and confirm the next step. Supplementing a review or image generation task is currently unavailable.

## When a run needs attention in V2.7.1

- **A teammate reports missing material.** Open the original task to see what was missing. When a teammate starts a reply with `[MATERIALS_INCOMPLETE]` or `【材料不全】`, the hub keeps the failure report and blocks dependent steps and the summary. A passing mention in the body is harmless. Calls already sent may cost credits. Check the original before authorizing a retry.
- **Search stopped.** In the same run or chat, replace the query or skip that search. Use 2–100 characters of public keywords on one line, for example `MDN dialog`. Rejected queries stay out of the search service. If the network failed, you can retry the original search. Completed assignments, replies and files stay in place. New turns count toward the original cap. If you skip, flag the gap in your conclusion.
- **A reply is missing its shared copy.** Open the finished plain-text task and choose **Save shared copy**. This writes the saved reply to Markdown without calling a model. It works for all three teammates on standalone tasks. Images, workspace transfers, reviews and flows are excluded.
- **Check a long file.** For a truncated Codex workspace text, the card distinguishes a preview, partial pagination and all pages returned. Byte counts start at the beginning, exclude the preview and count each range once. They show data fetched by the tool. They cannot establish comprehension. Claude and Gemini do not expose equivalent page records.
The lead receives a note when search terms change. Blocked terms stay out of the summary instructions.

## Check what a teammate received

- Open **Call history**, select a turn, then open **Round context**. The topic appears separately. Earlier posts keep their IDs. A correction takes effect on the next turn. Group chat leaves out project memory. If a summary exceeds the 1,000-character limit for a new topic, you can select a passage from the original.
- Standard tasks and reviews include confirmed memory, decisions and your notes on the selected images. An autonomous step receives complete replies from its dependencies. Reviewers get the complete comments addressed to them. Only named recipients get original files. Anything discussed in the room is visible to the group.
- Try “Check the total and quote the exception in the original.” Codex can calculate, find a passage and page through long text originals. Its task card shows verified tool counts. Claude and Gemini can use the read-only analysis, calculation, planning and public search tools their clients provide.
- Long inputs travel as a checked attachment. A delivery receipt cannot prove that a model read every page. For an important decision, ask for the exact clause and compare it with your copy. If a limit is reached, inspect the receipt and originals before deciding whether to split and resend. Long discussions use more input tokens.

## When will agents search the web?

Give the team your question. In regular tasks, reviews, autonomous runs and chats, each member follows the brief and otherwise uses its client’s built-in public search settings. Codex inherits reasoning effort unless you select a level for the project. Group chat no longer asks for a fixed reply length.

- To request research, ask for recent primary sources and links. Ask the team to say which pages they read in full. Search availability depends on the client.
- **Hub-assisted search** lets members ask the hub to run public queries and share snippets. Leaving it unchecked still allows a client’s native search. The hub logs only its own queries.
- To use supplied materials only, start the original brief with `[offline]` and leave hub search and selected web pages off. This disables Codex web search and explicitly instructs Claude and Gemini to avoid the web. Merely mentioning offline research does not switch modes.

Keep queries public. Exclude sensitive materials, names, credentials and internal addresses. Models still connect to their providers. A no-search instruction does not provide network isolation. File transfers and image generation require separate authorization.

## Start a group conversation

Open [Group chat](http://127.0.0.1:48733/?lang=en#chat) to let people build on one another’s ideas. For independent answers, use a new task. For assignments and dependencies, choose an autonomous run.

**Have a long reference?** Put your question in the opening message. Expand **Attach text** and paste the reference. The topic accepts 1,000 UTF-16 units and the reference accepts 12,000. Some emoji count as two units. Everyone gets the reference from the first turn, which adds to input usage. Expand post #2 to inspect it. Put instructions and mentions in the topic or a follow-up. Mentions in references do not route work. Oversized drafts stay editable. Copy them before refreshing.

1. **Start with a question.** Try “Our book club has 40 minutes. Half the group didn’t finish the book. How can everyone take part? Challenge each other’s suggestions and agree on a schedule.” Pick two or three members, choose a lead, check permissions and the call limit, then select **Start chat**.
2. **Follow the conversation.** One member speaks at a time. The next person can quote a reply, challenge it, add an idea or pass. Use **Reply** or type `@Gemini` to invite a response. The scheduler prioritizes mentions while saving a turn for anyone who has yet to speak.
3. **Join in.** Try “@Claude We have just one volunteer. Can we simplify?” Send with Ctrl + Enter or the Send button. Your change applies to the next dispatch. It cannot rewrite an answer already in progress. You can add 30 follow-ups of up to 12,000 UTF-16 units each. You can also pause, post a correction and resume. Drafts only live in this tab. Copy unsent text before reloading.
4. **Wrap up.** The lead closes with agreements, differences and next steps when everyone agrees, no one has anything to add or only one call remains. Select **Summarize** to wrap up early. **Stop** ends the chat without requesting another answer. **Start from summary** opens an editable draft with fresh permission choices.

Each group chat appears once in Recent tasks and on the task board. Open the chat and expand **Call history** to inspect individual turns. In a small window, open **Details** first.

**Calls and context.** Choose 4–12 calls, 7 by default, including synthesis. A pass, a search follow-up or a retry can each consume a call. Adding a user message costs no call. Each turn includes all earlier room posts. The character counter shows the total history assembled across turns.

**Privacy.** Everyone invited can read group posts. Bound chats may retain a copy. Public search and file handoffs are separate options. Search returns cited snippets. Only named recipients get original files, but recipients may discuss the contents with the group. Keep sensitive data out of searchable tasks. Check the original task and possible costs before recovering from an error.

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

**Keep your data private.** An installation you have used may contain chats, files, account bindings and personal settings. Keep that folder to yourself. V2.7.3 can read selected public pages during an autonomous run without starting Classic mode. Classic still has its own separate research channel.

## Send one small task

1. Pick a project and create a new task. Try “Plan a one-hour book club. Leave ten minutes for open discussion.”
2. Start with one member, or choose up to three. Give everyone the same task for independent proposals. For different roles, try “Draft a schedule,” “Find timing risks” and “Suggest an opening question.”
3. Check the members, files and brief before sending. **Each recipient gets the selected materials and can use your model credits.** Offline work may queue and send automatically when a member reconnects. For image tasks, check that every recipient can view images.
4. Open the task board to follow replies. Export a Markdown summary or start a follow-up task from a result. The crown marks the initiating agent. Its project workspace holds returned originals. You choose recipients and a review moderator separately.

## Let the team divide up the work

Use a standard task when you know who should do what. If you have a goal and want the team to work out the steps and deliver one answer, open [Autonomous runs](http://127.0.0.1:48733/?lang=en#auto).

1. **Describe the result.** Select **Try an example** for a workshop with 12 participants, or write your own goal and constraints in up to 1,000 characters. The example fills a draft. Confirming **Start run** sends real work and can use credits.
2. **Choose a lead, a team and a call limit.** Select two or three online members of this project, including the lead. The limit ranges from 4 to 9 calls and defaults to 6. The lead plans once and summarizes once. Each other member answers once. That takes 3 calls for two people or 4 calls for three. A three-member team with a limit of 4 has no spare calls for help or retries. The counter tracks calls assigned by the hub. Check your clients for actual charges.
3. **Choose the permissions.** Use the options below to enable public search or file handoffs. To include specific sources, enter up to three public HTTPS addresses, one per line. Confirm the participants and the addresses before starting.
4. **Follow the run log.** Independent assignments can run in parallel. A step marked **Depends on** waits for the earlier reply. A member can ask another selected member for help with a specific gap. Each request costs one extra call. The hub reserves a call for the final answer and shows skipped requests. Expand any step or select **Open task** to inspect the original. Return to **Project runs** to pick up where you left off.

**Let the team look things up and exchange files.** Open [Autonomous runs](http://127.0.0.1:48733/?lang=en#auto), choose a lead and invite the team. Both permissions start off and apply only to this run. Try a limit of 7–8 calls for three people with both options enabled.

- **Hub-assisted search.** The lead can search while planning. Each contributor can also request one search before answering if a call remains. The hub sends public keywords to a search service and returns links and snippets. Identical requests can reuse results. A follow-up answer costs one model call. A snippet does not prove anyone read the full page. To share an excerpt from a specific page, use **Include specific public pages**.
- **File handoffs.** The team decides whether to share a new file, what to send and who receives it. The recipient gets the file with their next assignment. If they already answered, the hub can schedule a follow-up within the call limit. Check the handoff record for the original and its recipient. Delivery means the recipient answered a task with that attachment. To check comprehension, ask for a detail found only in the file.
- **Privacy and costs.** Enable search only for public topics. Keep credentials, private project names and personal data out. Search runs omit project memory. File handoffs only use work created by members of this run. They cannot browse your machine or select files from other projects. Originals stay in the lead’s workspace. Bound chats may keep a copy. Check the run before resuming. Follow-ups and approved retries count toward the limit. You can review a failed search or handoff and choose to skip it on the run page.

Try “Write a tip about cancelling a browser download. Have one contributor research the topic and send a draft file to another for review. Give me the final tip and sources.”

**Specific pages** are separate from keyword search. The hub reads up to 1,200 characters of static text per approved page and only follows same-origin redirects. If a page fails, resuming retries the approved pages.

### Change the brief or recover a reply

- Select **Pause**, then **Resume** to add instructions for upcoming steps. You can add up to five notes of 300 characters each. Requests already sent can still finish and use credits. **Stop** ends the run permanently. If the service restarts unexpectedly, check the run log and resolve any interrupted steps before resuming manually.
- If the lead answered but the plan failed validation, read the original reply. Select **Resume** to enter each assignment and choose who should wait for whom. Avoid having two people wait for each other. This saves a second planning call.
- If a step fails or the connection drops, check the original task and chat first. When **Recover reply** appears, select **Verify and restore**. This checks the original receipt on your computer and restores the answer to the same task only if it matches. Recovery makes no new model call. It works only for ordinary text replies from Claude or Gemini through Antigravity with a matching delivery record from this version. Missing, incomplete or mismatched receipts cannot be restored. Image tasks, file transfers, cross-reviews and Codex replies are excluded.
- After recovery, read the answer and select **Resume**. The original limit still applies. Choose **Retry step** only if a fresh answer is necessary. Each confirmed retry uses one more call within the limit. The hub keeps enough calls for the remaining required steps. Avoid starting a duplicate run.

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

Wait for two or three independent drafts. Start cross-review on the original task, choose one or two rounds and pick a participating member to summarize. The first review starts immediately. Members receive complete replies relevant to their role and may receive the original images and workspace files again. Review what you are willing to share before proceeding.

In step-by-step mode you can add instructions between stages, up to 600 characters combined. Automatic mode runs peer review, revisions and a final summary. The CLI shortcut `review` uses automatic mode. Original images and workspace files need the full workflow. Check the original task if a delivery fails.

| Members | Total calls for one round | Total calls for two rounds |
| --- | --- | --- |
| 2 | 7 | 11 |
| 3 | 10 | 16 |

Totals include the initial drafts. Each round adds two calls per participant and the final summary adds one. Retries and follow-up edits cost extra. The two Antigravity conversations share a limit of 12 deliveries per ten minutes. Codex calls are separate. At the limit, wait, check receipts and retry only unfinished work.

## Share materials and collect files

**Ordinary uploads** work for quick discussion. Drop, paste or select files. Uploads initially stay local. Dispatch sends the selected items to every recipient. For a private one-person review, create a separate task for that member. Select up to six items total across both kinds of storage.

- Each ordinary upload can be up to 20 MiB. Ordinary project storage is 512 MiB, including removed items. PNG, JPEG and WebP images can be up to 16,384 pixels on the longest edge and 64 million pixels overall. Crop sensitive details before sharing. On the image canvas, add a point or box with up to 300 characters. Reusing the image can include your annotations. Put critical dimensions in the brief too.
- For PNGs with data after the image ends, confirm the cleanup prompt to upload a separate `.clean.png` copy. The source stays intact. This strips trailing bytes only. Metadata inside the image may remain. The size limit applies before cleanup. Canceling abandons the batch. Re-export damaged or oversized images. Workspace copies retain all bytes, but sending a PNG with trailing data is blocked.
- Ordinary UTF-8 text, HTML and SVG share a 96,000-character limit. Oversized inputs stop dispatch. For PDF, GLB and ZIP files, members receive basic file information only in this mode. Export relevant PDF pages as images for visual review.

**Workspace transfers** are for larger originals, returned files and handoffs. Choose the project and lead, upload a nonempty original of up to 8 GiB and leave disk space for copies. Select the files in a task and enable receipt of originals. To request new files without inputs, just enable receipt and describe what you need, such as an agenda in Markdown and assignments in CSV. Each member can return up to six files. Check sender, task and contents before opening files. Select a returned file in a new task for the next member. Removing a listing can leave a disk copy.

File size and model access are separate. Claude and Gemini need a transfer-capable bridge. The temporary read-only Codex session can inspect supported images and text. It can page through long UTF-8 originals beyond the initial 80,000-unit preview. For other formats it may see just basic information. New Codex text files such as Markdown, CSV, JSON, HTML and SVG share a 1 MiB output limit.

## Generate an image

Global tool rules apply across projects to future dispatches. Keep private project information out of them. For image generation, enable native generation on a new task and choose a ready Gemini connection. Describe the image, check the recipients and include only approved references. Each request uses credits for one image through Antigravity’s built-in Nano Banana tool. Leave generation off for image review.

Look in the lead’s workspace for the original. Compare it with a shared image in the task view without making another call. Check both the tool report and the verified original. If the receipt is missing, check the original conversation and files before considering another request. This mode currently requires Gemini.

## Keep a project organized

Each project has its own members, files, tasks, annotations, saved outputs and memory. Finish or stop pending work before changing members or models, or archiving a project. You can set Codex’s model and reasoning level by project. Claude and Gemini use the models assigned to their dedicated chats.

- Project memory holds up to 4,000 characters. A confirmed decision holds up to 500. Standard tasks and reviews include both in full. Repeat essential requirements in the brief and include only context that the project members may see.
- A review can raise open questions. Save the decisions you actually make. Saving an output with the same title adds a version you can compare line by line. Restoring an earlier version adds another revision and keeps the intervening ones.

## Meet the companions

The [character page](http://127.0.0.1:48733/?lang=en#personas) lets you try each voice. The persona switch affects the wording of future work in that project. Existing tasks and their reviews keep their original setting. Clicking a companion is a separate local interaction. It uses no credits.

| Companion | The running joke |
| --- | --- |
| White Dragon · Codex | Every disclaimer adds another scale to her armor. She’ll deny she’s blushing, but her tail gives her away. |
| Lady Claude | A Chinese pun turns an account ban into a noble title. You might get knighted for a headpat. |
| Star Kitty · Gemini | Her “remarkably, remarkably” enthusiastic praise is a fan favorite. A ball of yarn is a plot thread waiting to happen. |
| Blue Whale · DeepSeek | Fans call her “Big Fat Fish.” She insists she’s a whale and runs on rice. Think of each grain as a token. |

**Why is the crew stuck at the top?** Since V2.4, the crew docks in the toolbar whenever the page is 1,440 CSS pixels wide or less, or 940 pixels tall or less. This keeps controls clear. Enlarge the window or zoom out until both dimensions exceed those limits. The crew returns to its last floating position, initially the bottom right. Drag any character to move the group. Use the minus to collapse, the paw to expand, and the dots or right-click to change size, motion and status bubbles. Blue means working, green ready, orange waiting or paused, and gray disconnected or outside the project. Check the task card for the actual status.

Try the [whale preview](http://127.0.0.1:48733/?lang=en#deepseek) to add her to the crew or watch her eat. Click for headpats, winks and starry eyes. Each companion has 12 click lines and the whale has four extra mealtime lines. Action previews last eight seconds. Press Esc to end one early. You can inspect the layers and save the whale’s transparent artwork. See the [credits and artwork terms](./ARTWORK.en.md).

## Pause, stop and handle problems

- Pausing holds back pending deliveries. Messages already sent may still finish. Stopping cancels queued work and stops accepting replies. It cannot recall messages already sent.
- When a failure alert appears, check what arrived, what is missing and whether the original files are intact. On reconnect, inspect the task and relevant receipt first. Retry only the affected member after deciding whether another call is worth the cost.
- Closing a tab leaves the service running. Before exiting, check all projects and finish or stop queued, running and paused tasks, reviews and autonomous runs. Double-click **Stop Hub.cmd** when idle. Keep the service on loopback.

Software and documentation use [MIT](./LICENSE). The [character art](./ARTWORK.en.md) has separate noncommercial terms.

## Long replies and recovery

The default Antigravity limit is 12,000 Unicode code points per reply, including spaces and line breaks. The complete JSON receipt can be up to 160,000 bytes. The same limits apply to captions for images and files. File size limits are separate. The dashboard reports the size of an oversized reply and leaves the original receipt on the local machine. Check the task and original before considering a retry. Never resend without permission or publish receipts, tokens or chat bindings.
