# Security and privacy

[简体中文](./SECURITY.md)

## Community town preview

- Use the [official community source](https://github.com/V6Mustang/ai-collab-hub-community) and [town release](https://github.com/V6Mustang/ai-collab-hub-community/releases/tag/v2.8.4-town.10.1). Compare [PROJECT_STATE.json](PROJECT_STATE.json) with [SHA256SUMS.txt](https://github.com/V6Mustang/ai-collab-hub-community/releases/download/v2.8.4-town.10.1/SHA256SUMS.txt). The installer and launcher are unsigned. Hashes check bytes and cannot independently identify the publisher. Keep Windows protections on. Never pipe a download into an interpreter.
- Run `plan` first. Approve missing components separately. Use only trusted local runtimes and clients. Files are isolated by version. A conflicting, edited or linked installation must be reviewed. Installation does not need credentials, system PATH changes or task dispatch.
- The town uses a random 127.0.0.1 port and stores data in `%LOCALAPPDATA%\CollabTownCommunity\Town\hub`. Other local processes under the same account can read user data. Use a trusted personal PC and keep the local URL and port private.
- A private message goes to its selected model conversation. Its provider still processes it. Local records may be plain text. A private backup passphrase protects only the exported archive. Inspect journal messages, quoted replies and filenames before sharing. Never commit personal history, databases, credentials, raw logs or account bindings.
- Report concerns privately when available. Otherwise ask for a private contact in Issues with only the impact category.

## Classic release and general guidance

- The dashboard is intended for a trusted personal PC. It trusts local loopback at `127.0.0.1` and cannot distinguish all users on the same machine. Never publish the port on a LAN, the internet or a reverse proxy. Avoid untrusted multi-user environments.
- The installer checks the download size and GitHub Release SHA-256 and refuses to overwrite a version directory. A digest verifies file integrity only. Verify the source and inspect the code first. Installation needs no administrator access, persistent access token or execution policy change.
- Use your own client accounts. Binding Antigravity is a separate step. The connector installer backs up and updates personal settings. The connector sends messages to dedicated chats as the user. Run the preflight and share only the exchange directory. Instructions alone cannot isolate processes or files.
- Clean distribution archives exclude personal data. Local records and deliverables may remain in plain text on this PC. Model providers may receive selected materials and project context on dispatch. Check attachments, results and prompts. Do not run code from unreviewed files.
- For privacy or security concerns, use the repository's private reporting option in Security if available. Otherwise open an issue asking for a private contact, describing only the category of impact. Keep real conversations, workspaces, tokens, raw chat identifiers, unsanitized logs and actionable details out of public reports.
