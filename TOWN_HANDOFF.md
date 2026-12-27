# 继续开发协作小镇 · Developer handoff

[项目状态](PROJECT_STATE.json) · [长期要求](PROJECT_REQUIREMENTS.md) · [更新记录](AI协作中心/CHANGELOG.md) · [使用与连接](SHARE.md) · [回报问题](SECURITY.md)

## 开始一项改动

1. 在可信的源码根检查分支、已有修改和目标。不要在运行目录测试。下载了 ZIP 的用户需要区分 GitHub 的 **Source code** 和运行包。完整源码包含 `qa` 和 `tools`。
2. 用已有的 Node.js 24+ 执行 `node qa/takeover.cjs --resume`。它只读当前源码、文档和文件清单，不启动应用、不登录、不接触任务。报告里的 `changed` 表示与当前发布清单有差异。先看本地工作，避免覆盖。按用户本轮要求接着做。
3. 改动小镇时先看下表。这个分支已有可工作的展示、收信和交付流程。下一项产品改动由使用者决定。跨设备只继承代码与公开进度，不继承用户授权、历史任务、账号、密钥和私信。

Use the full source tree at a trusted revision and inspect local changes. Run `node qa/takeover.cjs --resume` at its root. It reads source and public handoff metadata locally, with no setup, login or dispatch. Review any differences before editing. Public source carries product progress. Accounts and personal activity remain on the original machine.

| 从哪里看 / Area | 当前实现 / Source |
| --- | --- |
| 链接、安装与连接 / Setup | `SHARE.md`, `qa/TownLink.cs`, `qa/TownNode.cs`, `qa/TownStart.cs`, `town-go.cjs`, `town-link.cjs` |
| 本机服务与成员就绪 / Local service | `town-local.cjs`, `hub.cjs`, `launcher.cjs`, `town-setup.cjs`, `town-agy.cjs` |
| 分工、合稿、文件 / Delivery | `sessions.cjs`, `sessions-steps.cjs`, `town-delivery.cjs`, `files.cjs` |
| 进入小镇、地块、纸片人 / Scene | `town/entry.js`, `town/watch.mjs`, `town/grid.mjs`, `town/residents.mjs`, `town/render.mjs` |
| 工作桌、私信、手记 / Desk, mail and replay | `town-desk.cjs`, `town-log.cjs`, `town/desk.mjs`, `town/notebook.mjs`, `town/seal.mjs` |
| 授权、用户操作 / Operator guide | `AI协作中心/TOWN_START.md`, `AGENTS.md`, `AGENTS.en.md` |

上表中应用文件相对于 `AI协作中心`。The application paths are relative to that folder.

## 本机验证 / Local verification

从新的可信 Windows x64 源码目录运行。核心测试依赖 Node.js 内置模块与 Windows 自带工具。两个绘图命令生成本地测试用 HTML，均被 Git 忽略。测试用模拟驱动，无需付费请求。

From a clean Windows x64 checkout, use Node.js 24+ and Windows tools. The artwork commands create ignored local HTML fixtures. Core tests use simulated connections.

```powershell
node qa/takeover.cjs --resume
node --require ./qa/local-only.cjs --test tools/*.test.cjs
node qa/town-start-race.cjs
Set-Location -LiteralPath ./AI协作中心
node build-parts.cjs
node build-whale.cjs
node --require ../qa/local-only.cjs --test --test-concurrency=3 *.test.cjs connector/connector.test.cjs
node package.cjs --check
Set-Location -LiteralPath ..
node qa/takeover.cjs --release
```

- `--release` 是版本核对。它比对 205 个运行文件、打包结果、公开链接和启动器。若主动改了源码，应先阅读差异。提交候选版时同步更新版本、校验值、文档和清单。只有已核对的新版本才更新 `qa/town-files.json`。生成候选清单可在根目录运行 `node qa/takeover.cjs --snapshot`，将 UTF-8 输出先保存到独立目录并审查。不要用更新摘要掩盖未知的改动。
- `node tools/preview.cjs` 可在临时项目看模拟界面。用虚构数据，输入 q 回车关闭。仅测试会话绝不派真实任务。已装 Playwright 和 Chrome 的开发者还可运行 `node --require ./qa/local-only.cjs qa/invite-welcome.cjs`、`qa/invite-shortcuts.cjs` 和 `qa/invite-share.cjs`，检查两种语言及窄屏。
- 发布前，在单独文件夹备齐 [发行版](https://github.com/V6Mustang/ai-collab-hub-community/releases/tag/v2.8.4-town.10.1) 中的七个附件。用 `node qa/verify-release.cjs <文件夹>` 查摘要、大小、视频、字幕和内嵌 ZIP。再用 `node qa/check-town-link.cjs <TownLink.exe的路径>` 测试安装器，临时用户目录必须与日用版分离。

The release check is strict. Edits belong in your workspace until reviewed. The preview tool has mock agents. Exit with q. Browser checks need a local Playwright and Chrome setup. To verify downloaded release assets, point `qa/verify-release.cjs` at a separate directory containing all seven files. Use `qa/check-town-link.cjs` with the verified installer path for isolated Windows setup tests.

## 构建和维护 / Build and maintain

运行 `node AI协作中心/package.cjs` 生成全新的干净 ZIP。它使用固定清单并拒绝覆盖。构建安装器需要已有 .NET Framework x64 编译器、Node.js 和用于图标的 sharp。用 `node qa/build-town-link.cjs` 将当前 ZIP 嵌入候选程序，只输出到 `.checks`。改了启动器源码时先用 `--launcher` 编译，复核后替换启动器并同步更新打包和连接脚本的摘要，再构建 ZIP 和安装器。不同工具版本生成的字节可能不同，核对下载的成品时以发布清单为准。

Build a clean ZIP with the reviewed package builder, then compile the installer from the root with `node qa/build-town-link.cjs`. The optional build toolchain needs the x64 .NET Framework compiler and sharp for the icon. For a launcher change, build with `--launcher` first, review it and update both launcher pins before repackaging. Rebuilds may differ. Do not replace a released file under an existing tag.

### 当前限制 / Limits

Windows x64 是本次安装目标。三人自动流程仅覆盖文字，需要各自可用的模型权限。安装和本地测试不检查第三方服务的实时可用性。缺少工具时可以先做离线开发。常规版 v2.8.4 仍使用旧安装器与默认端口，不应从小镇入口启动它。

Windows x64 is the installation target. Automatic trio work is text only and depends on model access. Local tests do not certify live providers. The classic v2.8.4 installer remains separate.
