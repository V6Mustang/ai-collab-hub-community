# Join in

[简体中文](./CONTRIBUTING.md)

## Developing the town

Run `node qa/takeover.cjs --resume` at the trusted repository root and follow the [handoff](TOWN_HANDOFF.md). Test with simulated data. Verify receipt, cancellation and retry behavior for dispatch changes. Verify that private mail stays outside journals and project memory. Update both package lists and tests for new runtime files. Keep user content, logs, tools and credentials out of changes and screenshots.

## Compatibility and classic tools

Contributions, translations and setup reports are welcome. Work in an isolated copy and include a small example showing the problem you solved. Keep tests away from active installations.

For a first experiment, see the [customization tutorial](https://v6mustang.github.io/ai-collab-hub-community/make.html). From a clean main-branch checkout run `node tools/preview.cjs` and open the full URL it prints. Members and replies are simulated. The preview sends no real tasks. Data stays in a system temporary folder, so use fictional examples. To stop, return to the same terminal, type `q` and press Enter.

Use Windows x64, Node.js 24+ and PowerShell. Start at the repository root. No npm dependencies are required.

~~~powershell
node --test tools/*.test.cjs
node tools/site.cjs
Set-Location -LiteralPath .\AI协作中心
node build-parts.cjs
node build-whale.cjs
node --test *.test.cjs connector/connector.test.cjs
node package.cjs --check
~~~

Run `node package.cjs` to build a clean ZIP containing only the runtime files on the allowlist. Share the original distribution package. Never compress your personal installation for sharing. The website's character assets come from the app via `tools/site.cjs`. Before a release, synchronize versions, download links, installer and ZIP digests, licenses and source credits.

Contribute code you have the right to license under MIT. Document artwork separately with the artist, source, license and changes. Do not submit other people's videos, original pictures or unauthorized character assets.
