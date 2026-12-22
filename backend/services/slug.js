// slugify + uniqueness helpers.
function slugify(text) {
  return String(text ?? '')
    .replace(/₹/g, ' rs ')
    .replace(/&/g, ' and ')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '') // strip accents
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

// existsFn(slug) -> Promise<boolean>. Appends -2, -3, ... until free.
async function uniqueSlug(text, existsFn) {
  const base = slugify(text) || 'item';
  if (!(await existsFn(base))) return base;
  for (let n = 2; ; n++) {
    const candidate = `${base}-${n}`;
    if (!(await existsFn(candidate))) return candidate;
  }
}

module.exports = { slugify, uniqueSlug };
