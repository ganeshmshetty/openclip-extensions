# Unwrap Paragraphs

Fix text that was copied from a PDF, an email or a terminal with a line break at the end of every line.

**Unwrap Paragraphs** joins the lines of each paragraph into one line, but keeps:

- **Paragraph breaks**: blank lines still separate paragraphs (several blank lines become one).
- **List items**: lines starting with `-`, `*`, `+`, `•`, `1.` or `1)` stay on their own line; wrapped continuation lines are joined onto the item.

Unlike Remove Line Breaks, which flattens everything into a single line, this keeps the document's structure.

A hyphen at the end of a line is kept, including one added only to split a word (`infor-mation`), so check those. Before common English and German suspended-hyphen words such as `and`, `or`, `to`, `und`, or `oder`, a space is added (`pre- and post-war`; suspended hyphens in other languages or phrases split across extra line breaks are not detected automatically). A discretionary soft hyphen at a word wrap is removed.

## Requirements

- OpenClip 1.13.0 or later.
