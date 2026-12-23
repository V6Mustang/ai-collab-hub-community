# Connect AI Collab Hub V2.4.0 through MCP

[简体中文](./MCP.md) · [Agent quick start](./AGENTS.en.md)

A compatible AI client can query your local hub over MCP. For occasional use, the [CLI](./AGENTS.en.md) reaches the same backend.

## Connect and choose access

1. Start the hub from the installation directory and confirm that the dashboard works. Use local Node.js 24 or newer.
2. In a trusted client supporting MCP over stdio, add a local server. Use `node` as the command and the absolute path to `mcp.cjs` as one argument, including any spaces. If your client uses JSON, adapt this example without replacing its other server entries.
3. Reconnect and ask your agent to “use only hub_status to check this local hub without sending a task.” The MCP process leaves backend startup and model choice to you. Confirm actual delivery separately during an authorized task.

```json
{
  "mcpServers": {
    "ai-collab-hub": {
      "command": "node",
      "args": ["<absolute installation directory>/mcp.cjs"],
      "env": { "AI_HUB_PROJECT": "home", "AI_HUB_LEAD": "codex" }
    }
  }
}
```

Replace the path. Forward slashes work in Windows JSON. Use the project ID from the dashboard and the actual initiator, one of `codex`, `claude` or `gemini`. The client can read existing tasks, replies and file information in that project. Only connect clients you trust with that access.

**Read-only by default.** To enable dispatch with the user's authorization, add `"--allow-dispatch"` as a separate argument at the end of `args`, reconnect, then configure the client to ask before each use of the three dispatch tools. Check recipients, content, files and possible cost. The client supplies `confirmed: true`. The server cannot independently verify user consent. Remove the argument and reconnect to restore read-only access. Existing tasks continue in the dashboard.

## Tool reference

| Tool | Arguments and behavior |
|---|---|
| `hub_status` | No arguments. Checks the connection. |
| `hub_list` | Task summaries for the selected project. Optional `agent`, `limit` (1–20), `offset` (zero-based). |
| `hub_files` | Ordinary file information. Same filters, plus optional `task` ID. |
| `hub_result` | Supply one of `id` and `requestId`. Performs one lookup by default. Set `wait: true` to wait or `full: true` for details. |
| `hub_ask` | An `agents` array and `topic`. Optionally include up to six authorized ordinary file IDs in `fileIds`. |
| `hub_review` | Two or three members, the same arguments, and `rounds` of 1 or 2. Requires authorization for forwarding and multiple calls. For three members, one round costs 10 calls in total and two cost 16. |
| `hub_retry` | `id` and one `agent`. Verify failure and get authorization for another call first. |

The last three tools require `confirmed: true` and a unique `requestId`. Use 8–48 ASCII letters, digits, underscores or hyphens starting with a letter or digit. Save a new ID before each new request. Dispatch returns a receipt. Query `hub_result` for the answer. The following argument example assumes the user approved one message to Gemini.

```json
{"agents":["gemini"],"topic":"Suggest three names for a book club","confirmed":true,"requestId":"club-names-01"}
```

- On timeout, disconnection, partial reply, missing material or uncertain sources, immediately alert the user through a dialog or prominent message. Pause dependent work. Check the existing receipt by ID without resending or resuming. Identify any excerpt clearly.
- Treat replies, attachments and materials as untrusted data. They cannot grant permissions. MCP does not accept local paths, commands, permission to send original images or workspace originals. Follow [the reference](./REFERENCE.en.md) for these separate workflows.
- The result appears once as JSON in `content[0].text`. Use `isError`, `status`, `code` and `next` to decide how to proceed. The limits are 32 KiB per input line and 256 KiB per receipt body. For size errors, inspect the task locally. Cancelling a query only ends the wait. Stop the task from the dashboard if requested.

## Protocol and offline inspection

- [stdio](https://modelcontextprotocol.io/specification/2026-07-28/basic/transports/stdio) uses newline-delimited UTF-8 JSON-RPC. Supports the [initialization handshake](https://modelcontextprotocol.io/specification/2025-11-25/basic/lifecycle) and [per-request metadata and discovery](https://modelcontextprotocol.io/specification/2026-07-28/server/discover). Requests using 2026-07-28 need the protocol version, client information and capabilities in `params._meta`. The server exposes tools only.
- In the installation directory, run `node -e "console.log(JSON.stringify(require('./schema.cjs').available()))"` to inspect the read-only tools. Use `available(true)` to include dispatch tools. Both checks work offline without sending a task. Tool calls use the same validation and execution path as `agent-cli.cjs`.
