// Turns a store's product HTML into plain lines, in memory only (FR-50: the text is never stored).
// Table rows become "cell | cell | cell" lines so label panels keep their columns.

const ENTITIES = { '&nbsp;': ' ', '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&ndash;': '–', '&mdash;': '—' };

function decode(s) {
  return s
    .replace(/&(nbsp|amp|lt|gt|quot|#39|ndash|mdash);/g, (m) => ENTITIES[m])
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)));
}

function htmlToLines(html) {
  const text = String(html || '')
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, '')
    .replace(/<\/t[dh]>/gi, ' | ')
    .replace(/<\/(tr|p|li|h[1-6]|div|table|ul|ol)>|<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '');
  return decode(text)
    .split('\n')
    .map((l) => l.replace(/[ \t\u00a0]+/g, ' ').replace(/(\s*\|\s*)+$/, '').trim())
    .filter(Boolean);
}

module.exports = { htmlToLines };
