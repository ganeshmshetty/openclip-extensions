# Open in Editor

Select a file or folder path, run **Open in Editor**, and it opens in your code editor. Zed is the default. Requires macOS 14 or later.

## Examples

| Selection | Result |
|---|---|
| `/Users/me/project` | opens the folder |
| `~/notes/todo.md` | opens the file |
| `~/src/app.ts:12:3` | opens at line 12, column 3 |
| `"/Users/me/My Files/a.txt"` | quotes are removed |
| `file:///Users/me/My%20Files/a.txt` | the URL is decoded |

Paths must be absolute, start with `~/`, or be `file://` URLs. The action does not appear for bare relative paths such as `src/app.ts`. A path that does not exist shows an error; no file is ever created.

## Options

- **Editor path** (default `/Applications/Zed.app`): an `.app` or a command-line program, as an absolute or `~/` path. Leave it empty for the default. With the default, `~/Applications/Zed.app` is also tried.
- **Window** (default `new`): `new` opens a new window, `reuse` uses an existing one.

## Line numbers

| Editor (`.app` or command) | Line numbers | Window option |
|---|---|---|
| Zed (`zed`) | yes | yes |
| Visual Studio Code (`code`) | yes | yes |
| Sublime Text (`subl`) | yes | `new` only; `reuse` keeps Sublime's own behaviour |

Any other editor receives just the path: line numbers and the window option are ignored.
