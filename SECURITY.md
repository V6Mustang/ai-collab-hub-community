# 安全与隐私 · Security

[English](./SECURITY.en.md)

- 面板仅为可信个人电脑设计。它将 127.0.0.1 当作本机信任范围，不区分同一台机器上的所有用户。不要将端口映射到公网、局域网或反向代理。不要在不受信任的多用户环境部署。
- 安装器检查 GitHub Release 提供的 SHA-256 和下载长度，拒绝覆盖版本目录。完整性校验不能代替可信签名。请先确认来源并审查脚本。无需管理员权限、长期访问令牌或降低执行策略。
- 使用自己的客户端账号。绑定 Antigravity 是独立操作，安装连接会备份并更新个人设置，向固定会话以用户身份投递。先用预检，只共享专用交换目录。指令约束不能代替操作系统隔离。
- 新安装的运行包不含私人数据。本地记录和交付物可能以明文留存在电脑上。派发时选定的内容和项目上下文可能交给第三方模型服务。检查附件、交付物和提示词，勿对未审核的文件执行代码。
- 发现隐私或安全问题，请优先使用仓库 Security 中的私下报告入口（若可用），或先在 Issues 请求私下联系，仅描述影响类别。切勿公开上传真实聊天、工作区、令牌、原始会话标识、未脱敏日志或可直接利用的细节。

Local, single-user use only. Never expose the loopback service. Review the code and permissions before installation or dispatch. Keep credentials, logs and user content out of public reports.
