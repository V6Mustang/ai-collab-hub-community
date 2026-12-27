# 安全与隐私 · Security

[English](./SECURITY.en.md)

## 小镇公开预览

- 请从[官方社区仓库](https://github.com/V6Mustang/ai-collab-hub-community)进入[小镇发行版](https://github.com/V6Mustang/ai-collab-hub-community/releases/tag/v2.8.4-town.10.1)，核对 [PROJECT_STATE.json](PROJECT_STATE.json) 和 [SHA256SUMS.txt](https://github.com/V6Mustang/ai-collab-hub-community/releases/download/v2.8.4-town.10.1/SHA256SUMS.txt)。TownLink 和本机启动器没有代码签名。校验值可以发现字节变化，不能独立证明发布者身份。请保留 Windows 的安全检查。不要把下载内容直接传给命令解释器。
- 先用 `plan` 检查本机环境。缺少运行时先征求同意。程序按版本放在当前用户目录中，遇到额外文件、文件差异或目录链接会停下。请只使用受信任的本机 Node.js 与 Codex 程序。安装不会要求提供密钥、修改系统 PATH 或派发模型任务。
- 小镇仅在 127.0.0.1 的随机端口上运行。社区版数据存放在 `%LOCALAPPDATA%\CollabTownCommunity\Town\hub`。本机服务只适合个人可信电脑，同一系统账户中的其他进程仍能读取本地资料。请勿开放端口或公开本机任务链接。
- 私信的收件规则与公开手记分开。私信仍会由所选模型提供方处理。日常记录可在本机明文保存，私聊备份的口令仅保护导出的文件。公开手记可能含姓名、文件名、对话和回复引用，分享前逐条检查。不要把数据库、私信、截图、绑定、账号状态或原始日志提交到 GitHub。
- 安全问题可私下报告。若无私密报告入口，在 Issues 中只说明问题类别并请求联系。请勿公开真实资料或可被滥用的细节。

## 常规版及通用提醒

- 面板仅为可信个人电脑设计。它将 127.0.0.1 当作本机信任范围，不区分同一台机器上的所有用户。不要将端口映射到公网、局域网或反向代理。不要在不受信任的多用户环境部署。
- 安装器检查 GitHub Release 提供的 SHA-256 和下载长度，拒绝覆盖版本目录。完整性校验不能代替可信签名。请先确认来源并审查脚本。无需管理员权限、长期访问令牌或降低执行策略。
- 使用自己的客户端账号。绑定 Antigravity 是独立操作，安装连接会备份并更新个人设置，向固定会话以用户身份投递。先用预检，只共享专用交换目录。指令约束不能代替操作系统隔离。
- 新安装的运行包不含私人数据。本地记录和交付物可能以明文留存在电脑上。派发时选定的内容和项目上下文可能交给第三方模型服务。检查附件、交付物和提示词，勿对未审核的文件执行代码。
- 发现隐私或安全问题，请优先使用仓库 Security 中的私下报告入口（若可用），或先在 Issues 请求私下联系，仅描述影响类别。切勿公开上传真实聊天、工作区、令牌、原始会话标识、未脱敏日志或可直接利用的细节。

Local, single-user use only. Never expose the loopback service. Review the code and permissions before installation or dispatch. Keep credentials, logs and user content out of public reports.
