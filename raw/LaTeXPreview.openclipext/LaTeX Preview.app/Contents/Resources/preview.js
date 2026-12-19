"use strict";

function renderSelection(source) {
  const preview = document.querySelector("#preview");
  const selection = source.trim();
  const delimiters = [
    {left: "$$", right: "$$", display: true},
    {left: "\\[", right: "\\]", display: true},
    ...["equation", "align", "alignat", "gather", "CD"].map(name => ({
      left: "\\begin{" + name + "}", right: "\\end{" + name + "}", display: true
    })),
    {left: "\\(", right: "\\)", display: false},
    {left: "$", right: "$", display: false}
  ];
  let errors = 0;
  const options = {
    trust: false,
    throwOnError: true,
    macros: {"\\defeq": "\\coloneqq"},
    maxExpand: 500,
    maxSize: 32,
    strict: "ignore",
    errorCallback: () => { errors += 1; }
  };
  preview.textContent = source;
  renderMathInElement(preview, {...options, delimiters});
  if (preview.childNodes.length === 1 && preview.firstChild.nodeType === Node.TEXT_NODE &&
      !errors && (/^\\[A-Za-z]+|[_^{}=]/.test(selection))) {
    try {
      katex.render(selection, preview, {...options, displayMode: true});
      if (preview.querySelector(".katex-error")) errors += 1;
    } catch (error) {
      errors += 1;
      preview.textContent = source;
    }
  }
  if ([...preview.childNodes].some(node => node.nodeType === Node.TEXT_NODE &&
      /\\(?:[A-Za-z]+|[\[($])/.test(node.textContent))) errors = Math.max(1, errors);
  if (errors) {
    const note = document.createElement("p");
    note.className = "error";
    note.textContent = "Some LaTeX could not be rendered.";
    preview.append(note);
  }
  return [preview.querySelectorAll(".katex").length, errors,
    Number(document.documentElement.scrollHeight > innerHeight),
    preview.querySelectorAll("img, a").length].join(",");
}

async function previewSize(maxWidth, cannotCompile) {
  const preview = document.querySelector("#preview");
  if (cannotCompile) {
    const note = preview.querySelector(".error") ?? document.createElement("p");
    note.className = "error";
    note.textContent = cannotCompile;
    if (!note.isConnected) preview.append(note);
  }
  await document.fonts.ready;
  preview.style.width = "max-content";
  const width = Math.min(maxWidth, Math.ceil(preview.getBoundingClientRect().width) + 2);
  preview.style.boxSizing = "border-box";
  preview.style.width = width + "px";
  const height = Math.ceil(preview.getBoundingClientRect().height) + 2;
  preview.style.width = "";
  return [width, height];
}
