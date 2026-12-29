# Send to OpenTodo

Turns the selected text into a task in your OpenTodo Inbox on your own server.

## Features
- First line → task title; remaining lines → the task's note (Markdown kept).
- Works with servers on localhost, your LAN, or the internet (http or https).
- Shows a confirmation, or the server's error message if something goes wrong.

## Usage Examples
- Select "Call the plumber" → task "Call the plumber".
- Select an email snippet: subject line becomes the title, body becomes the note.

## Configuration
- **Server URL**: your OpenTodo address, e.g. `http://localhost:8080` or `https://todo.example.com`. A trailing `/` is fine.
- **API Token**: create one in OpenTodo **Settings → Integrations → API tokens** with **full** access
  (read-only tokens can't create tasks). Stored as a secret on this Mac.

## Requirements
- A self-hosted OpenTodo server and an API token.
- `jq` (built into macOS 15 and later; otherwise `brew install jq`).
- Accounts with end-to-end encryption can't receive tasks this way.

The selected text is sent only to the server you configure. Proxy settings are not used.
