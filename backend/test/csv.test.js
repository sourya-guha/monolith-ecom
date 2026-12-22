const { test } = require('node:test');
const assert = require('node:assert');
const { parseCsv, parseCsvObjects } = require('../services/csv');

test('parses simple rows, CRLF and trailing newline', () => {
  assert.deepStrictEqual(parseCsv('a,b\r\n1,2\r\n'), [['a', 'b'], ['1', '2']]);
  assert.deepStrictEqual(parseCsv('a,b\n1,2'), [['a', 'b'], ['1', '2']]);
});
test('quotes: commas, escaped quotes, embedded newlines', () => {
  assert.deepStrictEqual(parseCsv('a,b\n"x, y","say ""hi"""\n"l1\nl2",z\n'), [['a', 'b'], ['x, y', 'say "hi"'], ['l1\nl2', 'z']]);
});
test('empty fields, BOM, blank lines', () => {
  assert.deepStrictEqual(parseCsv('\ufeffa,b,c\n\n1,,3\n,,\n'), [['a', 'b', 'c'], ['1', '', '3'], ['', '', '']]);
  assert.deepStrictEqual(parseCsv('a\n""\n'), [['a'], ['']]);
});
test('unterminated quote throws', () => {
  assert.throws(() => parseCsv('a,"b\n1'), /Unterminated/);
});
test('parseCsvObjects maps headers and trims', () => {
  const { headers, records } = parseCsvObjects('title, price\n Whey , 10 \n');
  assert.deepStrictEqual(headers, ['title', 'price']);
  assert.deepStrictEqual(records, [{ line: 2, values: { title: 'Whey', price: '10' } }]);
});
