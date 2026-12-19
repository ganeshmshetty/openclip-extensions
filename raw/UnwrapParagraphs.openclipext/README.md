# Unwrap Paragraphs

Fix text that was copied from a PDF, an email or a terminal with a line break at the end of every line.

**Unwrap Paragraphs** joins the lines of each paragraph into one line, but keeps:

- **Paragraph breaks**: blank lines still separate paragraphs (several blank lines become one).
- **List items**: lines starting with `-`, `*`, `+`, `•`, `1.` or `1)` stay on their own line; wrapped continuation lines are joined onto the item.

A printed hyphen at a word wrap stays in place, so `multi-` followed by `center` becomes `multi-center`. A discretionary soft hyphen at a word wrap is removed.

## Requirements

- OpenClip 1.1.0 or later.
