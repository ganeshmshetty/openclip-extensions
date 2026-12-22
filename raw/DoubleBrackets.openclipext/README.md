# Double Brackets


By [lifein](https://lifein.vip) — extensions and more at [https://lifein.vip](https://lifein.vip)

Wrap the selected text in double brackets `[[ ... ]]`.

Select anything and run **Double Brackets** — the text is instantly enclosed as `[[text]]`. Built for wiki-style links and double-bracket notation used by Obsidian, Logseq, Roam Research, Tana, and similar tools.

## Features

- **One-click enclosing**: turns any selection into `[[selection]]`.
- **Unwrap on repeat**: run it again on `[[text]]` and the brackets are removed, so it works as a toggle.
- **Whitespace-safe**: surrounding spaces and line breaks are trimmed first, so you never get `[[ text ]]` or a broken link from a trailing newline.
- **Safe on multiple links**: if the selection spans several existing links (e.g. `[[a]] and [[b]]`), the text is left untouched instead of being stripped.
- **Fast & private**: runs locally in milliseconds, no network, no tracking.

## Usage Examples

| Selection | Result |
| :--- | :--- |
| `OpenClip` | `[[OpenClip]]` |
| `Product Roadmap` | `[[Product Roadmap]]` |
| `[[OpenClip]]` | `OpenClip` (unwrap) |
| `  Daily Notes  ` | `[[Daily Notes]]` |

Typical flows:

- In **Obsidian / Logseq**, highlight a phrase and turn it into a link without typing `[[` and `]]` by hand.
- In any editor, convert a plain-text reference into wiki-link notation before pasting.

## Configuration

Both options live in the extension's settings sheet.

| Option | Default | Description |
| :--- | :--- | :--- |
| **Trim surrounding whitespace** | On | Remove leading and trailing spaces/newlines before wrapping. Turn off to preserve the selection exactly. |
| **Unwrap when already [[ wrapped ]]** | On | Treat a second run on an already bracketed selection as an unwrap. Turn off to always add another pair. |

## Requirements

- OpenClip 1.1.0 or later.
- Works with any app that provides a text selection. Result delivery follows your OpenClip click preference (paste over the selection by default).
