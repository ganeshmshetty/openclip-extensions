import mermaid from 'mermaid';

function sourceText(selection) {
  const text = selection.trim();
  const fenced = text.match(/^(`{3,}|~{3,})mermaid[^\S\n]*\r?\n([\s\S]*?)\r?\n\1$/i);
  return fenced ? fenced[2].trim() : text;
}

function numericOption(value, choices, fallback) {
  const number = Number(value);
  return choices.includes(number) ? number : fallback;
}

function viewBoxRect(svg, width, height) {
  const match = svg.match(/\bviewBox="([^"]+)"/);
  if (match) {
    const parts = match[1].trim().split(/\s+/).map(Number);
    if (parts.length === 4 && parts.every(Number.isFinite)) {
      return { x: parts[0], y: parts[1], width: parts[2], height: parts[3] };
    }
  }
  return { x: 0, y: 0, width, height };
}

function portableSVG(svg, width, height, options) {
  if (options.transparent === 'true') return svg;
  const dark = options.theme === 'dark';
  const box = viewBoxRect(svg, width, height);
  const fill = dark ? '#13141f' : '#ffffff';
  return svg.replace(
    /^(<svg\b[^>]*>)/,
    `$1<rect x="${box.x}" y="${box.y}" width="${box.width}" height="${box.height}" fill="${fill}"/>`
  );
}

function diagramSlug(diagramType) {
  return String(diagramType || 'diagram')
    .replace(/-v\d+$/, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .toLowerCase();
}

function base64UTF8(text) {
  const bytes = encodeURIComponent(text).replace(/%([0-9A-F]{2})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const encoded = [];
  for (let index = 0; index < bytes.length; index += 3) {
    const a = bytes.charCodeAt(index);
    const b = bytes.charCodeAt(index + 1);
    const c = bytes.charCodeAt(index + 2);
    encoded.push(
      alphabet[a >> 2] + alphabet[((a & 3) << 4) | (b >> 4)] +
      (index + 1 < bytes.length ? alphabet[((b & 15) << 2) | (c >> 6)] : '=') +
      (index + 2 < bytes.length ? alphabet[c & 63] : '=')
    );
  }
  return encoded.join('');
}

module.exports = async function action(selection, options = {}) {
  try {
    const source = sourceText(selection);
    if (!source) {
      throw new Error(openclip.i18n({
        en: 'Select Mermaid code to render.',
        'zh-Hans': '请选择要渲染的 Mermaid 代码。',
        'zh-Hant': '請選取要渲染的 Mermaid 程式碼。',
        fr: 'Sélectionnez du code Mermaid à rendre.',
        ja: '描画する Mermaid コードを選択してください。'
      }));
    }
    const dark = options.theme === 'dark';
    const fontSize = numericOption(options.fontSize, [12, 16, 20, 24], 16);
    const padding = numericOption(options.padding, [8, 16, 24, 32], 8);
    const result = await mermaid.render('mermaid', source, {
      config: {
        theme: dark ? 'dark' : 'default',
        fontSize,
        themeVariables: { fontSize: `${fontSize}px` },
        flowchart: { padding, diagramPadding: padding },
        class: { padding, diagramPadding: padding },
        state: { padding },
        er: { diagramPadding: padding },
        sequence: { diagramMarginX: padding, diagramMarginY: padding },
        output: { cssVariables: false },
        linkSchemes: [],
        limits: { maxTextSize: 50000 }
      }
    });
    openclip.file({
      data: base64UTF8(portableSVG(result.svg, result.width, result.height, options)),
      filename: `mermaid-${diagramSlug(result.diagramType)}.svg`,
      mimeType: 'image/svg+xml',
      ...(openclip.input.isSecondaryClick ? { action: 'copy' } : {})
    });
  } catch (error) {
    openclip.toast(error instanceof Error ? error.message : String(error), 'error');
  }
};
