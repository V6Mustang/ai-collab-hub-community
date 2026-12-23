# AI 协作中心常见问题 · FAQ

[English](https://v6mustang.github.io/ai-collab-hub-community/FAQ.en.md) · [回到首页](https://v6mustang.github.io/ai-collab-hub-community/)

## 第一次来，怎样免费试一遍？

下载并完整解压 [V2.4.0 Windows ZIP](https://github.com/V6Mustang/ai-collab-hub-community/releases/download/v2.4.0/AI-Collab-Hub-v2.4.0-Windows.zip)，双击「第一次使用.html」或英文入口「Start Here.html」。点「开始体验」，让三位成员一起筹办读书会。中途选「只剩 20 分钟」或「免自我介绍」，看看时间表怎么变。示范使用内置内容，离线可玩，不需要安装 Node.js，不写入任务历史。

## 「体验示范」和「填入示例」有什么区别？

在「新建任务」页点「体验示范」会另开页面，保留你正在写的草稿。「填入示例」会把示例写进真实任务草稿。核对收件人、内容和材料，决定好再点派发。真实派发可能消耗账号额度。

## 我不会编程，也能改成自己喜欢的样子吗？

可以先[跟着三个小例子试试](https://v6mustang.github.io/ai-collab-hub-community/make.html)。在电脑上建个空文件夹，让能改文件的 AI 打开它，把页面生成的文字发过去。第一次只做一个小改动。预览里的成员只回模拟内容，用虚构资料就好。预览不会自动替换日常使用的版本。

## 怎样让 Codex、Claude 和 Gemini 一起工作？

在 Windows 本机安装协作中心，先连 Codex，再按 [Antigravity 指南](https://github.com/V6Mustang/ai-collab-hub-community/blob/main/AI协作中心/connector/README.md) 配置 Claude 和 Gemini。新建任务并选择成员，写清每位成员的分工。也可以让三人独立提案，再启动交叉评审。用户能够在网页查看进度、暂停和补充要求。

## 只装了一个客户端能用吗？

可以看教程、角色页和桌宠。有本机 Codex 的用户可以只给 Codex 派单。能通过终端检查面板的客户端不会自动注册为收件成员。DeepSeek 大肥鱼仅作预览。白龙是本项目用来代表 Codex 的桌宠。

## 怎样让 AI 自动安装和接入？

把 [安装说明](https://v6mustang.github.io/ai-collab-hub-community/install.md) 顶部的文字粘贴到能操作同一台 Windows 电脑的客户端。检查官方 Release 后锁定版本和摘要，安装器不会覆盖已有文件。纯网页聊天通常没有目标电脑的文件和终端权限。另见[版本清单](https://v6mustang.github.io/ai-collab-hub-community/release.json)。

## 小窗口里找不到桌宠怎么办？

看顶部工具栏。点小人仍能互动，点减号收起，点爪印展开。放大窗口后，桌宠会回到原来的位置。第四位大肥鱼可以在「角色与人设」中加入小队。

## 我习惯用聊天窗口，能直接让 Agent 操作吗？

可以。接入后先说「检查协作中心的版本和在线成员，不派发任务」，也可以在安装目录的 PowerShell 里运行 `.\hub.cmd status`。断线时按请求编号查看原任务，先别重发。详见[命令行指南](https://github.com/V6Mustang/ai-collab-hub-community/blob/main/AI协作中心/AGENTS.md)。支持 MCP 的客户端可选[默认只读接入](https://github.com/V6Mustang/ai-collab-hub-community/blob/main/AI协作中心/MCP.md)，只向可信客户端开放项目内容，启动派发需另行配置和授权。

## 我需要 API Key 吗？免费吗？

下载和本地预览不需要模型密钥。真实任务依赖用户已有的模型客户端、账号、权限和可用额度，可能收费。项目不会代你购买服务。不要在指令、公开 Issue 或截图里附密钥。

## 文件会离开电脑吗？

网站展示说明与预览。工作台在本机，派发时会把任务和选定的材料交给对应模型服务。已确认的项目记忆和决策也可能随任务发送。专用会话可能有历史，建议从空会话开始。运行后的整个目录不适合转发。请只分享原始下载链接。

## 后台在线，为什么成员不可用？

检查 Codex 登录和 codex.exe，或查看 Antigravity 专用连接心跳、两条会话和可用模型。检测在线不保证账号可用。48733 被另一副本占用时不要强制结束进程。确认没有任务，再由使用者决定是否切换。

## GitHub 提示匿名请求过多怎么办？

使用[当前安装指南](https://v6mustang.github.io/ai-collab-hub-community/install.md)中的安装器。它只在 GitHub 明确限流时改读已核对的官网发行清单。若校验仍失败，请停止安装并核对[发行页](https://github.com/V6Mustang/ai-collab-hub-community/releases/latest)，不要交出密码或令牌。

## 回复失败或被拒收怎么办？

任务或评审新出现失败时，已打开的面板会询问是否查看详情。请先核对已收内容、缺失项和原件。网页不会自动重发。委托 AI 跟进时，也要求它及时弹窗或明确告知，未经确认不要重复调用。

## 怎么提建议？

在 [Issues](https://github.com/V6Mustang/ai-collab-hub-community/issues) 留下版本、操作系统、最短重现步骤和脱敏报错。贡献代码前请看 [贡献指南](https://github.com/V6Mustang/ai-collab-hub-community/blob/main/CONTRIBUTING.md)。角色出处及异议处理见[署名页](https://v6mustang.github.io/ai-collab-hub-community/credits.html)。
