// Joins hard-wrapped lines into one line per paragraph.
// Blank lines separate paragraphs; list items (-, *, +, •, 1., 1)) start a new line.
function action(selection) {
    if (!selection) return "";
    var listItem = /^\s*(?:[-*+\u2022\u25e6\u2023]|\d+[.)])\s+/;
    var wordEnd = /[\p{L}\p{M}\p{N}]-$/u;
    var wordStart = /^[\p{L}\p{N}]/u;
    var paragraphs = [];
    var lines = [];
    function flush() {
        if (lines.length) paragraphs.push(lines.join("\n"));
        lines = [];
    }
    selection.split(/\r\n|\r|\n/).forEach(function(raw) {
        var line = raw.replace(/\s+$/, "");
        if (line.trim() === "") {
            flush();
        } else if (lines.length === 0 || listItem.test(line)) {
            lines.push(lines.length === 0 && !listItem.test(line) ? line.trim() : line.replace(/^\s+/, ""));
        } else {
            var index = lines.length - 1;
            var continuation = line.trim();
            var previous = lines[index];
            if (wordStart.test(continuation) && previous.endsWith("\u00AD")) {
                lines[index] = previous.slice(0, -1) + continuation;
            } else if (wordStart.test(continuation) && wordEnd.test(previous)) {
                lines[index] = previous + continuation;
            } else {
                lines[index] = previous + " " + continuation;
            }
        }
    });
    flush();
    return paragraphs.join("\n\n");
}

module.exports = action;
module.exports.action = action;
