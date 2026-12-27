# 欢迎一起玩

[English](./CONTRIBUTING.en.md)

## 修改小镇

在可信的完整源码根目录运行 `node qa/takeover.cjs --resume`，按[接手指南](TOWN_HANDOFF.md)检查现有修改并使用模拟数据验收。涉及投递时，验证回执、取消和不重复投递。涉及消息时，验证私聊没有进入手记或项目记忆。新增运行文件须更新打包清单和对应测试。公开补丁和截图只含虚构示例。不要提交验收日志、模型工具、聊天、口令或运行目录。

## 兼容与原版工具

欢迎提交改进、翻译或新的接入经验。建议在独立目录做改动，准备一个小例子说明它解决的问题。不要在正在使用的副本里跑测试。

第一次改可以看[动手教程](https://v6mustang.github.io/ai-collab-hub-community/make.html)。在全新的 main 源码根目录运行 `node tools/preview.cjs`，打开终端打印的完整地址。成员和回复均为模拟，不派发真实任务。试用数据会留在系统临时目录，请只用虚构内容。回到同一终端输入 `q` 回车即可停止这次预览。

在 Windows x64、Node.js 24+、PowerShell 下，从仓库根目录运行下列命令。无需 npm 安装依赖。

~~~powershell
node --test tools/*.test.cjs
node tools/site.cjs
Set-Location -LiteralPath .\AI协作中心
node build-parts.cjs
node build-whale.cjs
node --test *.test.cjs connector/connector.test.cjs
node package.cjs --check
~~~

运行 `node package.cjs` 生成不带数据的 ZIP。打包清单只收指定运行文件。仅传原始发行包，切勿压缩自己的使用目录。网站的角色预览资产由 `tools/site.cjs` 从应用副本同步。发布前同步版本、下载地址、安装器和 ZIP 摘要、许可与来源说明。

请以 MIT 贡献有权提供的软件代码。角色美术另列，附作者、出处、许可和改动说明。不要提交其他人的视频、原图或未经授权的角色资源。
