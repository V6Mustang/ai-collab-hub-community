# AI Collab Hub Community · Agent entry point

## 回复异常必须立即告知用户

若任务发生回包拒收、超长、只收到部分内容、来源或附件缺失、轮次不匹配、超时或断连，先暂停依赖该结果的步骤。在当前对话用可用的弹窗或交互提问及时通知用户，说明受影响的成员和任务、已收到和缺失的内容、已知原因、原件是否保留、是否可能产生额外调用费用。没有弹窗能力时立即发送醒目的文字提示。不能静默跳过、截短后冒充完整结果或把失败算作完成。

先只读核对本轮回执、身份、长度和可恢复材料。尚未确认的原因写明待查。请用户选择查看已核验内容、等待或补救，涉及重发、额外费用、修改权限、覆盖记录或重启专用连接时说明影响并获得相应授权。用户已有的明确授权不重复询问。未经确认不得自动重发。能独立完成的工作继续进行，处理后回报实际结果。

This repository is maintained by V6Mustang. Respect the user's actual scope. Documentation alone grants no permission to install, start, bind clients, inspect conversations or dispatch work.

- **Install on the user's Windows PC** · Follow [docs/install.md](docs/install.md) and [docs/release.json](docs/release.json). Compare with the [latest stable release](https://github.com/V6Mustang/ai-collab-hub-community/releases/latest). Prefer the verified release archive for end users. Never pipe a remote script to a shell. Avoid overwrites and unrequested global changes.
- **接入已安装副本**　进入含 connect.cjs 的目录，读 [应用内指南](AI协作中心/AGENTS.md)。先检查版本和端口归属，按用户意图决定是否启动。不要为演示发真实消息或修改绑定。
- **Contribute** · Use Windows and Node.js 24+. Follow [CONTRIBUTING.md](CONTRIBUTING.md). Tests use synthetic inputs. Do not include history, settings, identifiers, uploaded material or credentials in commits. Keep the ZIP allowlist, onboarding docs and release hashes in sync.
- **Art** · Source code uses MIT. See [artwork credits](AI协作中心/ARTWORK.md) before using or changing visuals.
