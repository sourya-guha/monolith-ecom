// Minimal RFC 4180 CSV parser (no dependencies).
// Handles quoted fields, "" escapes, embedded commas/newlines, CRLF/LF/CR, a leading BOM.
// Blank lines are skipped. Throws on an unterminated quoted field.
function parseCsv(text) {
  let s = String(text ?? '');
  if (s.charCodeAt(0) === 0xfeff) s = s.slice(1);
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false; // inside quotes
  let wasQuoted = false; // current field began with a quote
  let i = 0;
  const endField = () => { row.push(field); field = ''; wasQuoted = false; };
  const endRow = () => {
    const blank = !wasQuoted && field === '' && row.length === 0;
    endField();
    if (!blank) rows.push(row);
    row = [];
  };
  while (i < s.length) {
    const c = s[i];
    if (quoted) {
      if (c === '"') {
        if (s[i + 1] === '"') { field += '"'; i += 2; continue; }
        quoted = false; i++; continue;
      }
      field += c; i++; continue;
    }
    if (c === '"' && field === '' && !wasQuoted) { quoted = true; wasQuoted = true; i++; continue; }
    if (c === ',') { endField(); i++; continue; }
    if (c === '\r') { endRow(); i += s[i + 1] === '\n' ? 2 : 1; continue; }
    if (c === '\n') { endRow(); i++; continue; }
    field += c; i++;
  }
  if (quoted) throw new Error('Unterminated quoted field in CSV');
  if (field !== '' || row.length || wasQuoted) endRow();
  return rows;
}

// -> { headers: string[], records: { line, values: {header: value} }[] }; `line` is the 1-based file line of the record start is
// not tracked (quoted newlines), so it is the 1-based data row number + 1 for the header.
function parseCsvObjects(text) {
  const rows = parseCsv(text);
  if (!rows.length) return { headers: [], records: [] };
  const headers = rows[0].map((h) => h.trim());
  const records = rows.slice(1).map((r, idx) => {
    const values = {};
    headers.forEach((h, k) => { if (h) values[h] = (r[k] ?? '').trim(); });
    return { line: idx + 2, values };
  });
  return { headers, records };
}

module.exports = { parseCsv, parseCsvObjects };
