# 欢迎一起玩

欢迎提交改进、翻译或新的接入经验。建议在独立目录做改动，准备一个小例子说明它解决的问题。不要在正在使用的副本里跑测试。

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
