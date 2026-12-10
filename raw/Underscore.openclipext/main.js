function action(selection) {
  if (!selection) return "";
  if (/[^\S\r\n]/.test(selection)) {
    return selection.replace(/[^\S\r\n]+/g, "_");
  }
  return selection.replace(/_+/g, " ");
}
