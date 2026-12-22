// Flags medical-claim words (FR-25). Returns unique lowercase matches in order of appearance.
const CLAIM_RE = /\b(cur(?:e|es|ed|ing)|treat(?:s|ed|ing|ment|ments)?|prevent(?:s|ed|ing|ion)?|heal(?:s|ed|ing)?|guarantee(?:s|d)?)\b/gi;

function flaggedWords(text) {
  const seen = new Set();
  for (const m of String(text ?? '').matchAll(CLAIM_RE)) seen.add(m[1].toLowerCase());
  return [...seen];
}

module.exports = { flaggedWords };
