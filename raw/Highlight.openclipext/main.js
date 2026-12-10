var combos = {
  "com.apple.Preview": ["h", ["control", "command"]],
  "com.readdle.PDFExpert-Mac": ["h", ["control", "command"]],
  "net.sourceforge.skim-app.skim": ["h", ["control", "command"]],
  "com.evernote.Evernote": ["h", ["control", "command"]],
  "md.obsidian": ["h", ["control", "command"]],
  "com.ngocluu.goodlinks": ["h", ["control", "command"]],
  "com.apple.iWork.Pages": ["h", ["shift", "command"]],
  "com.literatureandlatte.scrivener2": ["h", ["shift", "command"]],
  "com.literatureandlatte.scrivener3": ["h", ["shift", "command"]],
  "com.electron.logseq": ["h", ["shift", "command"]],
  "com.Alternote": ["l", ["shift", "command"]],
  "com.devon-technologies.thinkpro2": ["l", ["shift", "command"]],
  "com.devon-technologies.think3": ["l", ["shift", "command"]],
  "com.devon-technologies.think": ["l", ["shift", "command"]],
  "pro.writer.mac": ["u", ["shift", "command"]],
  "net.ia.presenter": ["u", ["shift", "command"]],
  "com.smileonmymac.PDFpen": ["1", ["option", "shift", "command"]],
  "com.smileonmymac.PDFpenPro": ["1", ["option", "shift", "command"]],
  "com.apple.Notes": ["e", ["shift", "command"]]
};

function action(selection) {
  if (!selection) return;
  var combo = combos[openclip.input.app.bundleID];
  if (combo) openclip.keyPress(combo[0], combo[1]);
}
