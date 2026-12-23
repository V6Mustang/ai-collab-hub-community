# AI Collab Hub Community · AI 协作中心

**这个项目是我 100% 用 Vibe Coding 做出来的。**　— V6Mustang

我说想法，AI 写代码，我再自己动手试。哪儿用着不顺手，就接着聊、接着改。本来是自己做着玩，欢迎大家一起玩！

我经常在好几个 AI 窗口之间来回复制需求，传完材料又要整理不同意见。于是我做了这个 Windows 本机网页。现在可以让 Codex、Claude 和 Gemini 各自交一份方案，互相挑问题，再把改好的版本交回来。有时我只是打开它，点点右下角的四个小家伙。

**[官网和桌宠预览](https://v6mustang.github.io/ai-collab-hub-community/)**　·　**[下载 Windows ZIP](https://github.com/V6Mustang/ai-collab-hub-community/releases/latest)**　·　[让 AI 帮你安装](docs/install.md)　·　[English](https://v6mustang.github.io/ai-collab-hub-community/en.html)

## 我有自己的点子，但不会写代码

试试[自己动手改](https://v6mustang.github.io/ai-collab-hub-community/make.html)。可以给白龙换句台词、做一张读书会提问卡，也可以直接写自己的愿望。把页面生成的话发给能改文件的 AI，让它在空文件夹里用全新的源码做一个能点的小样。模拟预览保留原版，无需先装协作中心。

## 我想让 AI 帮我装好

把下面这段发给你电脑上能打开本地终端的 AI 客户端。

> 请在这台 Windows 电脑上帮我安装并启动 V6Mustang 的 AI Collab Hub Community（AI 协作中心）。先阅读 https://v6mustang.github.io/ai-collab-hub-community/install.md 并核对官方仓库 https://github.com/V6Mustang/ai-collab-hub-community 的最新稳定版。检查 Node.js 24+ 和已有安装，按指南核对安装器及 ZIP 的 SHA-256，安装到新的版本目录。只用本机终端和回环地址，按客户端要求确认权限。已有副本请保留，遇到冲突先告诉我。最后报告版本、本机面板链接和成员状态。不要读取历史、派发任务、修改安全设置或替我登录。安装可选技能或绑定 Antigravity 前请单独问我。

## 怎么开始

1. 下载 [v2.3.0 运行包](https://github.com/V6Mustang/ai-collab-hub-community/releases/download/v2.3.0/AI-Collab-Hub-v2.3.0-Windows.zip)，完整解压后打开 **AI协作中心 → 第一次使用.html**。白龙会根据你选择的客户端生成可复制的接入指令。教程能离线看。
2. 安装 [Node.js 24+](https://nodejs.org/zh-cn/download)，使用 Windows x64。双击「启动协作中心.cmd」打开本机面板，或按指令让 AI 检查和启动。想先看角色可以直接进「角色与人设」。
3. 找一件小事先试试。比如让三位成员各写一份周末读书会流程，再让大家互相查时间冲突。也能只选 Codex 一人。真实派发会使用所选模型的账号与额度。

| 你想做什么 | 用哪个入口 |
| --- | --- |
| 让本机客户端安装、检查、启动面板 | Codex、Antigravity、Claude Code、VS Code Copilot、Cursor、Gemini CLI、OpenCode 等，需对应客户端仍可用且能在本机执行命令 |
| 让面板给 Codex 派单 | 使用已登录的本机 Codex 客户端与可信的 codex.exe |
| 让 Claude 和 Gemini 参与讨论、收发文件 | [另配 Antigravity 专用连接](AI协作中心/connector/README.md)，两条独立会话 |
| 让其他 Codex 聊天找到协作中心 | 选择安装[本地技能](AI协作中心/skills/ai-collab-hub/SKILL.md)，保留自己的安装绑定 |
| 预览四位桌宠、点击看台词 | 无须登录模型。DeepSeek 目前仅供预览 |

## 在本机运行

- 这是自托管的本地多智能体工作台。支持并行任务、图片和文件传递、结果汇总、交叉评审、中途暂停和人工介入。
- 运行包不含使用者的聊天、附件、账户、令牌或会话绑定。运行后会生成本地记录。向模型派发的任务与所选内容会经相关客户端送到对应服务。请只在可信单用户电脑上使用，保持本机回环监听，不转发端口。
- [用户手册](AI协作中心/简明使用说明.md) · [Agent 指南](AGENTS.md) · [常见问题](docs/FAQ.md) · [隐私与安全](SECURITY.md) · [版本和校验值](docs/release.json)

## 一起玩

欢迎提 [Issue](https://github.com/V6Mustang/ai-collab-hub-community/issues)、改文档、试新客户端或者来一份 [Pull Request](CONTRIBUTING.md)。告诉我哪一步卡住就很有用，记得把截图里的账号和对话打码。

代码和软件说明使用 [MIT](LICENSE)，署名 V6Mustang。角色美术单独列在[来源和许可](AI协作中心/ARTWORK.md)。本项目是个人制作的非官方工具，与所提厂商没有隶属关系。

## English

**I built this project entirely through vibe coding.** — V6Mustang. I made it for fun. Come try it and make it your own! Run a local multi-agent collaboration dashboard on Windows. Compare independent proposals from Codex, Claude and Gemini, share selected images and files, pause for human input, then run cross-review. Claude and Gemini require a separately configured Antigravity bridge. DeepSeek is a visual preview only.

Start with the [English quick start](https://v6mustang.github.io/ai-collab-hub-community/en.html), [agent installation guide](docs/install.md) or [latest release](https://github.com/V6Mustang/ai-collab-hub-community/releases/latest). Windows x64 and Node.js 24+ required. No model subscriptions included. MIT covers software and documentation. [Fan artwork](AI协作中心/ARTWORK.md) is separate and non-commercial.
