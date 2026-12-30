/**
 * Remove Empty Lines — 删除空行
 *
 * OpenClip 扩展 · JavaScriptCore 运行时
 *
 * 主流程与 PopClip 版一致：
 *   1. 按行读取
 *   2. 丢掉去掉首尾空白后长度为 0 的行
 *   3. 其余行原样保留，用 \n 拼接
 *
 * 前置的三步清理，专门对付「从网页 / 聊天窗口复制来的脏文本」：
 *
 *   a) 零宽字符（U+200B/200C/2060/FEFF）
 *      会把 Markdown 列表标记顶开（"- " 变成 "-\u200B "），列表就不渲染了。
 *      U+200D（ZWJ）保留，否则 👨‍👩‍👧 这类组合 emoji 会被拆开。
 *
 *   b) Unicode 行分隔符（U+2028/2029/0085/000B/000C）
 *      /[^\r\n]+/ 不认这些字符，会把多行当成一行。
 *
 *   c) 被吃掉的换行
 *      列表项粘在前一项末尾（"扩展。4. 点击"、"- A- B"）。这里把标记补回去：
 *      · 无序标记 - * + • · 与数字序号 1. 1) 1、
 *      · 只在「标记紧贴前文」时拆，且前一个字不能是空格或数字
 *      · 行本身以标记开头时可以直接拆；否则要求前一个字是句末标点，
 *        避免误伤正文（"价格- 说明"、"版本 2.0"）
 *      · 中文序号（一、二、）只在句末标点后拆，避免误伤「统一、」
 *
 * 投递方式与 PopClip 版对齐：popclip.pasteText(...) 对应 openclip.paste(...)。
 */

var ZERO_WIDTH = /[\u200B\u200C\u2060\uFEFF]/g;
var EXOTIC_BREAKS = /[\u2028\u2029\u0085\u000B\u000C]/g;

/** 行首标记：无序标记或数字序号 */
var STARTS_WITH_MARKER = /^\s*(\d{1,3}[.)、]|[-*+•·])\s/;

/** 数字序号 / 无序标记，后面跟空白 */
var MARKER_LOOSE = /(\d{1,3}[.)、]|[-*+•·])\s+/g;

/** 中文序号，只在句末标点后拆 */
var MARKER_STRICT = /([一二三四五六七八九十]{1,3}、)\s*/g;

/** 句末标点：紧跟其后的标记几乎一定是新的一项 */
var STRONG_BREAK = /[。！？；：.!?;:）】》”』]/;

function collectMarkerPositions(line, pattern, kind, out) {
  pattern.lastIndex = 0;
  var match;
  while ((match = pattern.exec(line)) !== null) {
    out.push({ index: match.index, kind: kind });
  }
  return out;
}

/** 把「标记紧贴前文」的列表项拆开："扩展。4. 点击" → ["扩展。", "4. 点击"] */
function splitGluedListItems(line) {
  var startsWithMarker = STARTS_WITH_MARKER.test(line);
  var candidates = [];

  collectMarkerPositions(line, MARKER_LOOSE, "loose", candidates);
  collectMarkerPositions(line, MARKER_STRICT, "strict", candidates);

  if (candidates.length === 0) return [line];

  candidates.sort(function (a, b) {
    return a.index - b.index;
  });

  var parts = [];
  var start = 0;

  for (var i = 0; i < candidates.length; i++) {
    var index = candidates[i].index;
    if (index === 0) continue; // 行首标记不用拆
    if (index <= start) continue; // 已经切过

    var previous = line.charAt(index - 1);
    if (/\s/.test(previous)) continue; // 标记前有空格 → 本来就有分隔
    if (/\d/.test(previous)) continue; // 数字中间，如「2024. 」

    var strongBreak = STRONG_BREAK.test(previous);
    var allowed =
      candidates[i].kind === "strict"
        ? strongBreak // 中文序号：只认句末标点
        : strongBreak || startsWithMarker;

    if (!allowed) continue;

    parts.push(line.slice(start, index));
    start = index;
  }

  if (parts.length === 0) return [line];

  parts.push(line.slice(start));
  return parts;
}

function action(selection) {
  var text = selection === undefined || selection === null ? "" : String(selection);

  // a) 清掉零宽字符
  text = text.replace(ZERO_WIDTH, "");

  // b) 统一各种行分隔符
  text = text.replace(EXOTIC_BREAKS, "\n");

  // 按行读取
  var rawLines = text.match(/[^\r\n]+/g) || [];

  // c) 拆开被粘住的列表项
  var lines = [];
  for (var k = 0; k < rawLines.length; k++) {
    var parts = splitGluedListItems(rawLines[k]);
    for (var p = 0; p < parts.length; p++) {
      lines.push(parts[p]);
    }
  }

  // 文本转换
  var res = [];
  for (var i = 0; i < lines.length; i++) {
    // 判断是否是空行
    if (lines[i].replace(/^\s+|\s+$/g, "").length > 0) {
      res.push(lines[i]); // 保留非空行
    }
  }

  var output = res.join("\n"); // 将所有行拼接

  // 文本输出：显式纯文本粘贴（对应 popclip.pasteText）
  if (typeof openclip !== "undefined" && typeof openclip.paste === "function") {
    openclip.paste(output);
    return;
  }

  // 兜底：宿主没有 openclip.paste 时返回文本
  return output;
}

module.exports = action;
module.exports.action = action;
