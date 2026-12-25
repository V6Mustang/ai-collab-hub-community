# Connect two dedicated Antigravity chats

[简体中文](./README.md) · [Agent quick start](../AGENTS.en.md)

These instructions cover a first installation on Windows. Use the standard Node.js installation in Program Files and the current user's Antigravity desktop client. The client must support local projects, background connections and `agentapi send-message --as-user`. Run commands from the extracted hub application directory.

The V2.7 local patch requires the updated relay-ag.cjs. Restart the connector and verify `preferences=agent-default-v1`, `materials=full-v1` and matching script hashes. Text, images and workspace deliveries use per-task receipts. Restore matching scripts before switching back to an older installation.

## Prepare an isolated project

1. Run `node connector/installer.cjs init` to create `connector/exchange`, `connector/reports` and an empty `connector/routes.local.json`. Running it again preserves existing contents.
2. In Antigravity, create a dedicated **This Computer** project containing **only `connector/exchange`**. Keep the parent folder and other projects out. Create one dedicated chat each for Claude and Gemini. Verify both belong to this project. Prefer empty conversations to avoid unrelated context.
3. Fill in `routes.local.json` locally. Set `projectId` to the project's UUID. In `routes.claude` and `routes.gemini` set `recipient` to the corresponding chat UUID and `model` to the exact model ID available to your account. Use lowercase IDs beginning with `claude-` and `gemini-` respectively. Display names are insufficient. The three UUIDs must all differ. Verify them in the client. If unsure, leave the fields empty. Do not guess or create public sharing links.

## Check before installing

Run `node connector/installer.cjs install --dry-run` first. This read-only check verifies the project's sole directory, routing format, program files and conflicting installations. Verify chat ownership, model access and image support separately in the client.

After approval, fully quit Antigravity and run `node connector/installer.cjs install`. The installer backs up the current user's settings under `.gemini/config`, creates a separate `sidecars/ai-hub-link` and adds its connection entry. It refuses an existing directory or registration with that name. It leaves the client stopped and sends no messages.

Reopen the client and hub and check readiness. If prompted for file access, review only the dedicated project. With permission, try one nonsensitive question per member. To verify vision, supply a test image whose answer appears only in the pixels and compare colors, shapes and positions against the reply. A delivery receipt only confirms that the client accepted the request.

## Limits and recovery

- The connector routes to the two selected chats only, with a combined limit of 12 deliveries per 10 minutes. Regular messages use the current task's materials. Choosing native image generation explicitly allows Gemini to use Antigravity's built-in image tool. A model provider may process the selected images and description online. The connector retrieves one new image from the task output folder or the bound chat's generation folder. It does not substitute another tool. After an upgrade, restart the connector and confirm `nativeImage` is true.
- Keep the installed location and bindings intact. If either route copy differs from the startup configuration, delivery stops. When a connection looks online without a receipt, check the directories and both copies first, then client and model status. Avoid duplicate dispatch.
- Disable `AI Hub Link` in the client if needed. Before restoring settings, close the client, verify the backup identified during installation and preserve later unrelated settings. The installer supports first-time setup only.
- Keep `routes.local.json`, `reports`, `exchange`, installed copies and configuration backups local. Share the original clean release ZIP.

## Long replies and recovery

The updated Antigravity link accepts up to 12,000 Unicode code points per reply, including spaces and line breaks. The complete JSON receipt can be up to 160,000 bytes. The same limits apply to captions for images and files. File size limits are separate. The dashboard reports the size of an oversized reply and leaves the original receipt on the local machine. Check the task and original before considering a retry. Never resend without permission or publish receipts, tokens or chat bindings.

Upgrading an existing ai-hub-link from this repository? Wait for idle, exit the app and client, then back up both the installation and the dedicated link. Keep the same install location and bindings. After updating in place, check that the link still points to this connector folder and both routes.local.json files match. Copy only the new connector/hub-sidecar.cjs, vision-entry.cjs and relay-ag.cjs over the corresponding three scripts in the dedicated link. Preserve all local JSON files. Restart and check the heartbeat, members and capabilities. If paths or bindings differ or you use a different link, stop and verify the setup first.
