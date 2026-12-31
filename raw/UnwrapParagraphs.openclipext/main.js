// Joins hard-wrapped lines into one line per paragraph.
// Blank lines separate paragraphs; list items (-, *, +, •, 1., 1)) start a new line.
function action(selection) {
    if (!selection) return "";
    var listItem = /^\s*(?:[-*+\u2022\u25e6\u2023]|\d+[.)])\s+/;
    var wordEnd = /[\p{L}\p{M}\p{N}][-\u2010\u2011]$/u;
    var softHyphenEnd = /[\p{L}\p{M}\p{N}]\u00AD$/u;
    var wordStart = /^[\p{L}\p{N}]/u;
    var suspendedHyphenNext = /^(?:and(?:\/or)?|or|nor|to|but|as\s+well\s+as|versus|vs\.?|und(?:\/oder)?|oder|sowie|bzw\.|bis|u\.)(?=[\s,;:\).!?\u2014]|$)/i;
    var paragraphs = [];
    var lines = [];
    function flush() {
        if (lines.length) {
            paragraphs.push(lines.map(function(parts) { return parts.join(""); }).join("\n"));
        }
        lines = [];
    }
    selection.split(/\r\n|\r|\n/).forEach(function(raw) {
        var line = raw.replace(/\s+$/, "");
        if (line.trim() === "") {
            flush();
        } else if (lines.length === 0 || listItem.test(line)) {
            lines.push([lines.length === 0 && !listItem.test(line) ? line.trim() : line.replace(/^\s+/, "")]);
        } else {
            var parts = lines[lines.length - 1];
            var continuation = line.trim();
            var prevPart = parts[parts.length - 1];
            var tail = prevPart.slice(-4);
            if (wordStart.test(continuation) && softHyphenEnd.test(tail)) {
                parts[parts.length - 1] = prevPart.slice(0, -1);
                parts.push(continuation);
            } else if (wordStart.test(continuation) && wordEnd.test(tail) && !suspendedHyphenNext.test(continuation)) {
                parts.push(continuation);
            } else {
                parts.push(" ", continuation);
            }
        }
    });
    flush();
    return paragraphs.join("\n\n");
}

module.exports = action;
module.exports.action = action;
