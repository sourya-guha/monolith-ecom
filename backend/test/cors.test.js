// Browsers send a CORS preflight before PATCH/DELETE; the admin UI saves with PATCH.
const test = require('node:test');
const assert = require('node:assert');
const request = require('supertest');
const app = require('../server');

for (const method of ['PATCH', 'DELETE', 'POST']) {
  test(`CORS preflight allows ${method}`, async () => {
    const res = await request(app)
      .options('/api/admin/products/123')
      .set('Origin', 'http://localhost:3000')
      .set('Access-Control-Request-Method', method);
    assert.ok(res.status === 204 || res.status === 200, `status ${res.status}`);
    assert.match(res.headers['access-control-allow-methods'] || '', new RegExp(method));
  });
}
