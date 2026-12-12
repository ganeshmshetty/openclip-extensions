/**
 * Double Brackets — 把选中文字包成 [[选中文字]]
 *
 * OpenClip 扩展 · JavaScriptCore 运行时
 * 入口：action(selection)，返回值作为 text 结果（按用户点击偏好预览 / 粘贴 / 复制）
 */

var OPEN = "[[";
var CLOSE = "]]";

/**
 * 读取布尔型选项。OpenClip 把选项值以字符串形式存进 option store，
 * 这里统一归一化，任何版本下拿不到值都退回 fallback。
 */
function readFlag(id, fallback) {
  var raw;

  try {
    if (typeof openclip !== "undefined" && typeof openclip.option === "function") {
      raw = openclip.option(id);
    }
  } catch (e) {
    raw = undefined;
  }

  if (
    (raw === undefined || raw === null || raw === "") &&
    typeof openclip !== "undefined" &&
    openclip.options
  ) {
    raw = openclip.options[id];
  }

  if (raw === undefined || raw === null || raw === "") return fallback;

  var value = String(raw).toLowerCase();
  return !(value === "false" || value === "0" || value === "no" || value === "off");
}

/** 是否已被一对 [[ ]] 完整包裹 */
function isWrapped(text) {
  var openLength = OPEN.length;
  var closeLength = CLOSE.length;

  if (text.length < openLength + closeLength) return false;
  if (text.slice(0, openLength) !== OPEN) return false;
  if (text.slice(text.length - closeLength) !== CLOSE) return false;
  return true;
}

function action(selection) {
  var text = selection === undefined || selection === null ? "" : String(selection);

  if (readFlag("trim", true)) text = text.trim();
  if (text === "") return "";

  // 切换模式：选中的已经是 [[x]]，再执行一次就还原成 x
  if (readFlag("toggle", true) && isWrapped(text)) {
    var inner = text.slice(OPEN.length, text.length - CLOSE.length);

    // 内部仍含括号，说明选中的不是单个链接（如同时选中 [[a]] 与 [[b]]），保持原样不动
    var isSingleLink = inner.indexOf(OPEN) === -1 && inner.indexOf(CLOSE) === -1;
    if (isSingleLink && inner.trim() !== "") return inner;

    return text;
  }

  return OPEN + text + CLOSE;
}
