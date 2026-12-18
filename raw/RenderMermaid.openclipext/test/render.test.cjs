const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const bundle = fs.readFileSync(path.join(__dirname, '../dist/main.js'), 'utf8');

async function run(selection, secondary = false, options = {}) {
  const effects = [];
  const context = vm.createContext({
    module: { exports: {} },
    openclip: {
      input: { isSecondaryClick: secondary },
      file: payload => effects.push({ type: 'file', ...payload }),
      toast: (message, style) => effects.push({ type: 'toast', message, style }),
      i18n: translations => translations.en
    }
  });
  vm.runInContext(bundle, context);
  context.selection = selection;
  context.options = options;
  await vm.runInContext('module.exports(selection, options)', context, { timeout: 5000 });
  return effects;
}

async function diagram(selection, secondary, options) {
  const effects = await run(selection, secondary, options);
  assert.equal(effects.length, 1);
  assert.equal(effects[0].type, 'file', effects[0].message);
  assert.equal(effects[0].mimeType, 'image/svg+xml');
  return { payload: effects[0], svg: Buffer.from(effects[0].data, 'base64').toString('utf8') };
}

test('renders raw source without browser or Node globals and exports literal colors', async () => {
  const { payload, svg } = await diagram('flowchart LR\n A[Start] --> B[Done]');
  assert.equal(payload.filename, 'mermaid-flowchart.svg');
  assert.equal(payload.action, undefined);
  assert.match(svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
  assert.match(svg, /fill="#ffffff"/);
  const viewBox = svg.match(/viewBox="([^\s"]+) ([^\s"]+) ([\d.]+) ([\d.]+)"/);
  assert.ok(svg.includes(`<rect x="${viewBox[1]}" y="${viewBox[2]}" width="${viewBox[3]}" height="${viewBox[4]}" fill="#ffffff"/>`));
  assert.match(svg, /fill="#f0f1fe"/);
  assert.doesNotMatch(svg, /var\(/);
});

test('accepts backtick and tilde fences with Windows line endings', async () => {
  for (const fence of ['```', '~~~~']) {
    const { payload, svg } = await diagram(`${fence}mermaid\r\nsequenceDiagram\r\nAlice->>Bob: Hi\r\n${fence}`);
    assert.equal(payload.filename, 'mermaid-sequence.svg');
    assert.match(svg, /mermaid-sequence/);
  }
});

test('preserves Unicode labels and CSS-looking label text', async () => {
  const { svg } = await diagram('flowchart LR\n A["你好 café 🚀 var(--_fg)"] --> B["終わり"]');
  assert.match(svg, /你好 café 🚀/);
  assert.match(svg, /var\(--_fg\)/);
  assert.match(svg, /終わり/);
  assert.doesNotMatch(svg, /<tspan\b[^>]*\b(?:x|y)=/);
  assert.match(svg, /<text\b[^>]*\bx="0"[^>]*\by="[^"]+"[^>]*>你好 café 🚀<\/text>/);
  assert.match(svg, /<text\b[^>]*\bx="0"[^>]*\by="[^"]+"[^>]*>var\(--_fg\)<\/text>/);
});

test('secondary click copies the SVG file', async () => {
  assert.equal((await diagram('graph TD\n A --> B', true)).payload.action, 'copy');
});

test('renders pie chart series colors and additional Mermaid 13 diagrams', async () => {
  const { svg } = await diagram('pie title Fruit\n "Apple" : 30\n "Pear" : 70');
  assert.match(svg, /#f4bcfc/);
  assert.match(svg, /#96eadf/);
  assert.doesNotMatch(svg, /var\(/);

  const er = await diagram('erDiagram\n CUSTOMER ||--o{ ORDER : places');
  assert.equal(er.payload.filename, 'mermaid-er.svg');
  assert.match(er.svg, /CUSTOMER/);
});

test('rejects empty, unsupported, malformed, and oversized input without file effects', async () => {
  for (const source of ['', '   ', '```mermaid\n\n```', 'hello world', 'flowchart TD\n A[broken', 'x'.repeat(50001)]) {
    const effects = await run(source);
    assert.equal(effects.length, 1);
    assert.equal(effects[0].type, 'toast');
    assert.equal(effects[0].style, 'error');
    assert.ok(effects[0].message.length > 0);
  }
});

test('does not export diagram navigation links', async () => {
  const { svg } = await diagram('flowchart LR\n A[Example]\n click A "https://example.com"');
  assert.doesNotMatch(svg, /href=|<script\b|onclick=/);
});

test('applies the dark theme without unresolved CSS variables', async () => {
  const { svg } = await diagram('flowchart LR\n A --> B', false, { theme: 'dark' });
  assert.match(svg, /fill="#13141f"/);
  assert.match(svg, /fill="#e8e9f7"/);
  assert.match(svg, /stroke="#8a8ff5"/);
  assert.doesNotMatch(svg, /var\(/);
});

test('transparent exports omit only the full background rectangle', async () => {
  const { svg } = await diagram('flowchart LR\n A --> B', false, { transparent: 'true' });
  assert.doesNotMatch(svg, /^<svg\b[^>]*><rect/);
  assert.match(svg, /class="nodes"/);
});

test('font size and padding affect output dimensions, with safe defaults for invalid values', async () => {
  const source = 'flowchart LR\n A[Label] --> B[Another label]';
  const normal = (await diagram(source)).svg;
  const large = (await diagram(source, false, { fontSize: '24', padding: '32' })).svg;
  assert.match(large, /font-size="24"/);
  const dimensions = svg => svg.match(/viewBox="[^\s"]+ [^\s"]+ ([\d.]+) ([\d.]+)"/).slice(1).map(Number);
  assert.ok(dimensions(large)[0] > dimensions(normal)[0]);
  assert.ok(dimensions(large)[1] > dimensions(normal)[1]);
  assert.equal((await diagram(source, false, { fontSize: 'Infinity', padding: '-1' })).svg, normal);
});
