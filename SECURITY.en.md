# Security and privacy

[简体中文](./SECURITY.md)

- The dashboard is intended for a trusted personal PC. It trusts local loopback at `127.0.0.1` and cannot distinguish all users on the same machine. Never publish the port on a LAN, the internet or a reverse proxy. Avoid untrusted multi-user environments.
- The installer checks the download size and GitHub Release SHA-256 and refuses to overwrite a version directory. A digest verifies file integrity only. Verify the source and inspect the code first. Installation needs no administrator access, persistent access token or execution policy change.
- Use your own client accounts. Binding Antigravity is a separate step. The connector installer backs up and updates personal settings. The connector sends messages to dedicated chats as the user. Run the preflight and share only the exchange directory. Instructions alone cannot isolate processes or files.
- Clean distribution archives exclude personal data. Local records and deliverables may remain in plain text on this PC. Model providers may receive selected materials and project context on dispatch. Check attachments, results and prompts. Do not run code from unreviewed files.
- For privacy or security concerns, use the repository's private reporting option in Security if available. Otherwise open an issue asking for a private contact, describing only the category of impact. Keep real conversations, workspaces, tokens, raw chat identifiers, unsanitized logs and actionable details out of public reports.
