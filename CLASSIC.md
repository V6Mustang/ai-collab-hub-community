# AI Collab Hub Community · AI 协作中心 V2.8.4

> **常规版 v2.8.4**　使用[小镇融合版](README.md)请从仓库首页进入。新下载的 main 源码包含小镇。

[English](CLASSIC.en.md) · **简体中文**

**这个项目是我 100% 用 Vibe Coding 做出来的。**　— V6Mustang

我说想法，AI 写代码，我再自己动手试。哪儿用着不顺手，就接着聊、接着改。本来是自己做着玩，欢迎大家一起玩！

我经常在好几个 AI 窗口之间来回复制需求，传完材料又要整理不同意见。于是我做了这个 Windows 本机网页。现在可以让 Codex、Claude 和 Gemini 各自交一份方案，互相挑问题，再把改好的版本交回来。有时我只是打开它，点点几位桌宠，听听她们今天怎么接梗。

**[官网和桌宠预览](https://v6mustang.github.io/ai-collab-hub-community/)**　·　**[下载 Windows ZIP](https://github.com/V6Mustang/ai-collab-hub-community/releases/latest)**　·　[让 AI 帮你安装](docs/install.md)　·　[English](https://v6mustang.github.io/ai-collab-hub-community/en.html)

## 把 B 站的 AI 娘们搬进你的工作台

> 白龙娘负责写代码，大小姐负责挑毛病，猫娘负责出点子，大肥鱼负责干饭。

喜欢看 B 站的「AI娘日常」？那些「AI拟人」「AI娘化」二创里的熟面孔，现在成了会接梗的二次元桌宠。去[AI桌宠见面会](https://v6mustang.github.io/ai-collab-hub-community/#companions)点点抱着饭碗的 DeepSeek娘，看看这位「蓝色大肥鱼」怎么为自己正名。**DeepSeek 目前仅供角色预览，不接任务。**

想让 AI伙伴一起开工？接好模型，开一场 AI群聊。可以请 Codex（灵感来自 GPT龙娘）写代码，Claude大小姐挑漏洞，Gemini猫娘想新招。让她们互相评审，你只需要当甲方。分工随你换，人设也可以关。

这四位网页桌宠只在协作中心页面里活动，点按预览不调用模型。想动手改改这套开源桌宠？代码可以按 MIT 许可复用，[角色图与署名](AI协作中心/ARTWORK.md)另有使用条件。

## 先试一场读书会，连账号都不用

[下载 V2.8.4 Windows 运行包](https://github.com/V6Mustang/ai-collab-hub-community/releases/download/v2.8.4/AI-Collab-Hub-v2.8.4-Windows.zip)，完整解压，双击 **AI协作中心 → 第一次使用.html**（英文入口为 **Start Here.html**），点「开始体验」。

8 位陌生人，45 分钟，预算 100 元。Codex 排流程，Claude 算账，Gemini 想个让大家开口的点子。你可以突然说「只剩 20 分钟」，看看他们留下了哪几项。重玩一次，换成「免自我介绍」试试。

这是内置的离线示范。无需安装 Node.js 或登录模型，不用额度，也不写入任务历史。工作台里点「体验示范」可以重看。「填入示例」则会填入一份可以派发的任务草稿。

## 想听三个角度，只有一个 Gemini 账号怎么办？

在「成员与会话」里选三位 Gemini，各开一条新会话。还是同一场读书会，让一位想破冰游戏，一位专挑时间安排的漏洞，另一位替初来乍到的人提问。

- 只想对比三份答案，选「独立答复」，共 3 次调用。想先分工、再互评、修订和汇总，选「自主协作」并开启交叉评审，完整跑完是 11 次调用。新会话共用宿主账号的额度。
- 需要一张邀请图？另开一份 Gemini 独立答复，确认已开启全局工具规则，再选「收取交件到共享文件」和「原生生图」。结果页可以预览和下载原图。还可以直接跳回某一步看答复。
- 中途断开时先核对原单。已收到的答复会保留，确认后才补缺失的步骤。临时会话失效时，可另行同意让新会话接手。

[查看逐版更新](AI协作中心/CHANGELOG.md) · [多会话与调用预算](AI协作中心/简明使用说明.md)

## 我有自己的点子，但不会写代码

试试[自己动手改](https://v6mustang.github.io/ai-collab-hub-community/make.html)。可以给白龙换句台词、做一张读书会提问卡，也可以直接写自己的愿望。把页面生成的话发给能改文件的 AI，让它在空文件夹里用全新的源码做一个能点的小样。模拟预览保留原版，无需先装协作中心。

## 我想让 AI 帮我装好

把下面这段发给你电脑上能打开本地终端的 AI 客户端。

> 请在这台 Windows 电脑上帮我安装并启动 V6Mustang 的 AI Collab Hub Community（AI 协作中心）。先阅读 https://v6mustang.github.io/ai-collab-hub-community/install.md 并核对官方仓库 https://github.com/V6Mustang/ai-collab-hub-community 的最新稳定版。检查 Node.js 24+ 和已有安装，按指南核对安装器及 ZIP 的 SHA-256，安装到新的版本目录。在本机终端执行，下载只访问项目官方 GitHub 和 Pages，面板只监听回环地址，按客户端要求确认权限。已有副本请保留，遇到冲突先告诉我。最后报告版本、本机面板链接和成员状态。不要读取历史、派发任务、修改安全设置或替我登录。安装可选技能或绑定 Antigravity 前请单独问我。

## 接上自己的 AI

1. 在 Windows x64 电脑上安装 [Node.js 24+](https://nodejs.org/zh-cn/download)。在刚才的体验页点「接入我的 AI」，选择客户端，将白龙写好的接入指令发给能在本机执行命令的 AI。也可双击「启动协作中心.cmd」。
2. 打开工作台，先确认想找的成员已连接。可以只用 Codex。想玩桌宠，在「角色与人设」里还能请大肥鱼加入。窗口变小时，桌宠会移到顶栏，放大后回到原位。
3. 点「新建任务」，选好成员，写明共同目标和分工。点「查漏补缺」可追加一句要求，填错了可以撤销。「派发预览」能核对分工、附件名和收件人，不会调用模型。点「派发任务」会使用所选模型的账号与额度。想逐步把关，可在初稿完成后开启交叉评审，选择逐步确认。

| 你想做什么 | 用哪个入口 |
| --- | --- |
| 让本机客户端安装、检查、启动面板 | Codex、Antigravity、Claude Code、VS Code Copilot、Cursor、Gemini CLI、OpenCode 等，需对应客户端仍可用且能在本机执行命令 |
| 让面板给 Codex 派单 | 使用已登录的本机 Codex 客户端与可信的 codex.exe |
| 让 Claude 和 Gemini 参与讨论、收发文件 | [另配 Antigravity 专用连接](AI协作中心/connector/README.md)，普通任务用各自的固定会话，Gemini 还可新开会话 |
| 让其他 Codex 聊天找到协作中心 | 选择安装[本地技能](AI协作中心/skills/ai-collab-hub/SKILL.md)，保留自己的安装绑定 |
| 预览四位桌宠、点击看台词 | 无须登录模型。DeepSeek 目前仅供预览 |

## 想让他们一起讨论，还是分头把活儿做完？

- **群聊**　比如你问「读书会只剩 20 分钟，删掉哪一项？」每位成员都能看到本群之前的发言。你可以插话、指定谁来答，或请负责人收尾。
- **自主协作**　给一个目标，选负责人和参与者，定好最多调用几次。负责人安排先后顺序，最后汇总。要让成员自行查公开资料或转交新文件，可以分别开启「协作中心代搜」和「自主文件互传」。客户端自带的检索按各自设置运行。
- **补一份漏掉的材料**　如果一位成员报告缺件，回原单点「补料续跑」。确认文件和接收人后，只让这位成员重做，保留其他人的成果。后续步骤仍会消耗额度。
- **核对阅读范围**　要逐页检查长稿，上传 UTF-8 文本并选「核验附件全文」。展开成员回执，核对整文投递或逐页取完的字节数。再请成员引用关键段落，判断它是否理解。用量里会区分服务返回的 Token 数和文字粗估值。

## 让 Agent 帮你操作

在工作台运行时，进入解压后的 `AI协作中心` 目录，在 PowerShell 运行 `.\hub.cmd status` 检查连接。也可以对接好工具的助手说「用协作中心看看谁在线，先别发任务」。

- [命令行简明指南](AI协作中心/AGENTS.md) 和 [接口参考](AI协作中心/接口参考.md) 介绍如何分工、按请求编号查回原单。断线后先查原单，避免重复扣费。
- 支持本机 stdio 的客户端可以选用 [MCP](AI协作中心/MCP.md)。默认只读，可见所选项目的已有内容。只接入信任的客户端，派发需另行启用和授权。

## 换电脑后，怎么让新 Agent 认识协作中心？

把完整解压后的文件夹交给能读本地文件和运行命令的 Agent，再发这段话。

> 请打开 AI协作中心 目录，读 AGENTS.md 和接口参考的功能索引。运行 `node connect.cjs --check`，再查 `node agent-cli.cjs help sessions` 和 `node agent-cli.cjs schema sessions-all`。告诉我哪些功能能直接用、哪些需要配置、哪些只能在网页上做。先别读聊天或发任务。

新电脑要重新登录和配置连接。安装可选技能后，若移动了解压目录，请检查技能绑定。显示在线仍需核实账号和额度。

## 在本机运行

- 这是自托管的本地多智能体工作台。支持并行任务、图片和文件传递、结果汇总、交叉评审、中途暂停和人工介入。
- 运行包不含使用者的聊天、附件、账户、令牌或会话绑定。运行后会生成本地记录。向模型派发的任务与所选内容会经相关客户端送到对应服务。请只在可信单用户电脑上使用，保持本机回环监听，不转发端口。
- [用户手册](AI协作中心/简明使用说明.md) · [Agent 指南](AGENTS.md) · [常见问题](docs/FAQ.md) · [隐私与安全](SECURITY.md) · [版本和校验值](docs/release.json)

## 一起玩

欢迎提 [Issue](https://github.com/V6Mustang/ai-collab-hub-community/issues)、改文档、试新客户端或者来一份 [Pull Request](CONTRIBUTING.md)。告诉我哪一步卡住就很有用，记得把截图里的账号和对话打码。

代码和软件说明使用 [MIT](LICENSE)，署名 V6Mustang。角色美术和工作台插画单独列在[来源和许可](AI协作中心/ARTWORK.md)。本项目是个人制作的非官方工具，与所提厂商没有隶属关系。

## English

**I built this project entirely through vibe coding.** — V6Mustang. I made it for fun. Come try it and make it your own! Run a local multi-agent collaboration dashboard on Windows. Compare independent proposals from Codex, Claude and Gemini, share selected images and files, pause for human input, then run cross-review. Claude and Gemini require a separately configured Antigravity bridge. DeepSeek is a visual preview only.

Start with the [English quick start](https://v6mustang.github.io/ai-collab-hub-community/en.html), [full English README](README.en.md), [agent installation guide](docs/install.en.md) or [latest release](https://github.com/V6Mustang/ai-collab-hub-community/releases/latest). Open **Start Here.html** in the extracted ZIP for a scripted offline book club demo. The dashboard requires Windows x64 and Node.js 24+. No model subscriptions included. MIT covers software and documentation. [Artwork credits](AI协作中心/ARTWORK.en.md) list noncommercial character terms and the separate workspace illustration.
