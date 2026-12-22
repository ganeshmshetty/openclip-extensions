# Remove Empty Lines


By [lifein](https://lifein.vip) — extensions and more at [https://lifein.vip](https://lifein.vip)

Delete the blank lines from the selected text. Nothing else changes.

Select a block of text and run **Remove Empty Lines**: every blank line is dropped, and every other line is kept exactly as it was — same wording, same indentation, same line breaks. A paragraph that spans four lines stays four lines; it is never joined into one.

## Features

- **Only blank lines are removed**: content lines are passed through untouched, including their leading indentation and trailing spaces.
- **Whitespace-aware**: a line holding only spaces or tabs counts as blank and is removed too.
- **No paragraph merging**: line breaks between content lines are preserved, so paragraphs, list items, and code keep their original shape.
- **Predictable output**: lines are joined with a single `\n`, and no trailing blank line is left behind.
- **Fast & private**: runs locally in milliseconds, no network, no tracking.

## Usage Examples

```text
第一段第一行
第一段第二行

第二段

- 列表项一

- 列表项二
```

becomes:

```text
第一段第一行
第一段第二行
第二段
- 列表项一
- 列表项二
```

The four content lines keep their own line breaks; only the three blank lines disappear.

Indented content is preserved as-is:

```text
function hello() {

    return "hi";
}
```

becomes:

```text
function hello() {
    return "hi";
}
```

## Requirements

- OpenClip 1.1.0 or later.
- Works with any app that provides a text selection. Result delivery follows your OpenClip click preference (paste over the selection by default).
