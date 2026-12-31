// Edge cases for Unwrap Paragraphs. Run: node scripts/test-unwrap-paragraphs.cjs
const assert = require('node:assert');
const path = require('node:path');
global.openclip = { options: {}, input: { text: '' } };
const unwrap = require(path.join(__dirname, '..', 'raw', 'UnwrapParagraphs.openclipext', 'main.js'));

assert.strictEqual(unwrap(''), '');
assert.strictEqual(unwrap('one line'), 'one line');
assert.strictEqual(unwrap('This is a\nhard wrapped\nparagraph.\n\nSecond one\nhere.'), 'This is a hard wrapped paragraph.\n\nSecond one here.');
assert.strictEqual(unwrap('Win\r\nlines\r\n\r\nNext'), 'Win lines\n\nNext');
assert.strictEqual(unwrap('a\n\n\n\nb'), 'a\n\nb');
assert.strictEqual(unwrap('List:\n- one\n  continues\n- two\n* three\n• four\n1. five\n2) six\n   more'),
  'List:\n- one continues\n- two\n* three\n• four\n1. five\n2) six more');
assert.strictEqual(unwrap('  trailing   \n  spaces  '), 'trailing spaces');
assert.strictEqual(unwrap('日本語の\n文章です\n\nCafé\nau lait'), '日本語の 文章です\n\nCafé au lait');
assert.strictEqual(unwrap('Already one line.\n\nAnother.'), 'Already one line.\n\nAnother.');
assert.strictEqual(unwrap('\n\nlead\n\n'), 'lead');
assert.strictEqual(unwrap('multi-\ncenter trial'), 'multi-center trial');
assert.strictEqual(unwrap('ran\u00ad\ndomized trial'), 'randomized trial');
assert.strictEqual(unwrap('e\u0301-\r\nlan\n10-\r20'), 'e\u0301-lan 10-20');
assert.strictEqual(unwrap('Αντι-\nφάση'), 'Αντι-φάση');
assert.strictEqual(unwrap('dash -\nwith spaces\ndouble--\nwrapped\nem—\ndash'), 'dash - with spaces double-- wrapped em— dash');
assert.strictEqual(unwrap('first-\n\nnext-\n- list-\n  continuation\n- second'), 'first-\n\nnext-\n- list-continuation\n- second');
assert.strictEqual(unwrap('un\u00adbroken word'), 'un\u00adbroken word');
assert.strictEqual(unwrap('pre-\nand post-war'), 'pre- and post-war');
assert.strictEqual(unwrap('two-\nto three-fold'), 'two- to three-fold');
assert.strictEqual(unwrap('pre-\nand/or post-test'), 'pre- and/or post-test');
assert.strictEqual(unwrap('pre-\nand, in some cases, post-war'), 'pre- and, in some cases, post-war');
assert.strictEqual(unwrap('short-\nas well as long-term'), 'short- as well as long-term');
assert.strictEqual(unwrap('pro-\nbut not anti-war'), 'pro- but not anti-war');
assert.strictEqual(unwrap('pre-\nvs. post-test'), 'pre- vs. post-test');
assert.strictEqual(unwrap('Ein-\nund/oder Ausfahrt'), 'Ein- und/oder Ausfahrt');
assert.strictEqual(unwrap('short-\nor long-term'), 'short- or long-term');
assert.strictEqual(unwrap('Ein-\nund Ausgang'), 'Ein- und Ausgang');
assert.strictEqual(unwrap('X-\nY axis\nco-\ned dorm\nbrok-\nen glass\nmark-\net share\nmeth-\nod call'), 'X-Y axis co-ed dorm brok-en glass mark-et share meth-od call');
assert.strictEqual(unwrap('end.\u00ad\nNext\nin\u00ad\nto'), 'end.\u00ad Next into');
assert.strictEqual(unwrap('pre-\nand: post-war\n(pre-\nor) post'), 'pre- and: post-war (pre- or) post');
assert.strictEqual(unwrap('co\u2010\noperate\nnon\u2011\nbreaking'), 'co\u2010operate non\u2011breaking');
console.log('unwrap paragraphs: all tests passed');
