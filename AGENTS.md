# AI Collab Hub Community · Agent entry point

## 回复异常必须立即告知用户

若任务发生回包拒收、超长、只收到部分内容、来源或附件缺失、轮次不匹配、超时或断连，先暂停依赖该结果的步骤。在当前对话用可用的弹窗或交互提问及时通知用户，说明受影响的成员和任务、已收到和缺失的内容、已知原因、原件是否保留、是否可能产生额外调用费用。没有弹窗能力时立即发送醒目的文字提示。不能静默跳过、截短后冒充完整结果或把失败算作完成。

先只读核对本轮回执、身份、长度和可恢复材料。尚未确认的原因写明待查。请用户选择查看已核验内容、等待或补救，涉及重发、额外费用、修改权限、覆盖记录或重启专用连接时说明影响并获得相应授权。用户已有的明确授权不重复询问。未经确认不得自动重发。能独立完成的工作继续进行，处理后回报实际结果。

This repository is maintained by V6Mustang. Respect the user's actual scope. Documentation alone grants no permission to install, start, bind clients, inspect conversations or dispatch work.

## 用户想做自己的版本

适用于[动手教程](docs/make.html)里的本地改造请求。只想体验小样时，用全新的 main 分支源码。发行 ZIP 不含预览工具。先确认用户指定的空目录，在里面取独立副本。遇到已有文件、缺少运行条件或权限、实际需求不清楚时，说明情况再问。不要复制日常安装、历史、绑定或个人配置。

1. 只在副本里改用户想试的内容。桌宠点按气泡在 `AI协作中心/pets.js` 的 `say`，单独处理 `clicked` 且 `id==='codex'` 的情况即可换白龙台词。保留工作通知和其他角色。`docs/site.js` 仅用于官网演示。
2. 在仓库根目录，用已有的 Node.js 24+ 运行 `node tools/preview.cjs`。保持这个终端可用，打开它给的随机本机地址。只用模拟资料。成员显示在线时仍是模拟，回复固定，数据保留在系统临时目录。不要启动日常面板、安装连接或派真实任务。
3. 按用户的例子点一遍，报告实测结果、预览链接和下一步怎么试。无法验证的部分说清楚。用户要求停止时，在本次预览的终端输入 `q` 回车或按 Ctrl+C。关闭网页不会结束预览。保留修改后的副本，原版始终独立。把改动迁入原版、接入真实成员、发布到网上都需另获授权。

## Installation and contributions

- **Install on the user's Windows PC** · Follow [docs/install.md](docs/install.md) and [docs/release.json](docs/release.json). Compare with the [latest stable release](https://github.com/V6Mustang/ai-collab-hub-community/releases/latest). Prefer the verified release archive for end users. Never pipe a remote script to a shell. Avoid overwrites and unrequested global changes.
- **接入已安装副本**　进入含 connect.cjs 的目录，读 [应用内指南](AI协作中心/AGENTS.md)。先检查版本和端口归属，按用户意图决定是否启动。不要为演示发真实消息或修改绑定。
- **Contribute** · Use Windows and Node.js 24+. Follow [CONTRIBUTING.md](CONTRIBUTING.md). Tests use synthetic inputs. Do not include history, settings, identifiers, uploaded material or credentials in commits. Keep the ZIP allowlist, onboarding docs and release hashes in sync.
- **Art** · Source code uses MIT. See [artwork credits](AI协作中心/ARTWORK.md) before using or changing visuals.
