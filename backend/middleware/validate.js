// Tiny hand-rolled body validator. Whitelists fields, coerces/validates types, and replaces req.body.
// Rule: { type: 'string'|'number'|'boolean'|'array'|'object'|'objectId'|'enum'|'url', required, min, max, values, items, trim }
const mongoose = require('mongoose');

function check(rule, v, name) {
  switch (rule.type) {
    case 'string': {
      if (typeof v !== 'string') return [`${name} must be a string`];
      const s = rule.trim === false ? v : v.trim();
      if (rule.required && !s) return [`${name} is required`];
      if (rule.min != null && s.length < rule.min) return [`${name} must be at least ${rule.min} characters`];
      if (rule.max != null && s.length > rule.max) return [`${name} must be at most ${rule.max} characters`];
      return [null, s];
    }
    case 'url': {
      if (typeof v !== 'string') return [`${name} must be a URL`];
      try { if (!/^https?:$/.test(new URL(v.trim()).protocol)) throw new Error(); } catch { return [`${name} must be a valid http(s) URL`]; }
      return [null, v.trim()];
    }
    case 'number': {
      const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v;
      if (typeof n !== 'number' || !Number.isFinite(n)) return [`${name} must be a number`];
      if (rule.min != null && n < rule.min) return [`${name} must be >= ${rule.min}`];
      if (rule.max != null && n > rule.max) return [`${name} must be <= ${rule.max}`];
      return [null, n];
    }
    case 'boolean':
      return typeof v === 'boolean' ? [null, v] : [`${name} must be true or false`];
    case 'enum':
      return (rule.values || []).includes(v) ? [null, v] : [`${name} must be one of: ${(rule.values || []).join(', ')}`];
    case 'objectId':
      return typeof v === 'string' && /^[a-f0-9]{24}$/i.test(v) && mongoose.isValidObjectId(v) ? [null, v] : [`${name} must be a valid id`];
    case 'array': {
      if (!Array.isArray(v)) return [`${name} must be an array`];
      if (rule.max != null && v.length > rule.max) return [`${name} has too many items (max ${rule.max})`];
      if (!rule.items) return [null, v];
      const out = [];
      for (let i = 0; i < v.length; i++) {
        const [err, val] = check(rule.items, v[i], `${name}[${i}]`);
        if (err) return [err];
        out.push(val);
      }
      return [null, out];
    }
    case 'object':
      if (v === null || typeof v !== 'object' || Array.isArray(v)) return [`${name} must be an object`];
      if (rule.shape) {
        const out = {};
        for (const [k, r] of Object.entries(rule.shape)) {
          if (v[k] === undefined || v[k] === null) { if (r.required) return [`${name}.${k} is required`]; continue; }
          const [err, c] = check(r, v[k], `${name}.${k}`);
          if (err) return [err];
          out[k] = c;
        }
        return [null, out];
      }
      if (rule.of) {
        const out = {};
        for (const [k, val] of Object.entries(v)) {
          const [err, c] = check(rule.of, val, `${name}.${k}`);
          if (err) return [err];
          out[k] = c;
        }
        return [null, out];
      }
      return [null, v];
    default:
      return [null, v];
  }
}

// partial: only validate fields that are present (PATCH/PUT); required is then ignored.
const validate = (schema, { partial = false } = {}) => (req, res, next) => {
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const out = {};
  for (const [field, rule] of Object.entries(schema)) {
    const v = body[field];
    if (v === undefined || v === null || (v === '' && rule.type !== 'string')) {
      if (rule.required && !partial) return res.status(400).json({ message: `${field} is required`, field });
      if (v === null && partial && rule.nullable) out[field] = null;
      continue;
    }
    const [err, val] = check(rule, v, field);
    if (err) return res.status(400).json({ message: err, field });
    out[field] = val;
  }
  req.body = out;
  next();
};

module.exports = { validate, check };
