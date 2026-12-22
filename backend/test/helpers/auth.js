const jwt = require('jsonwebtoken');

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';

const adminToken = () => jwt.sign({ id: '000000000000000000000001', role: 'admin' }, process.env.JWT_SECRET);
const authed = (req) => req.set('Authorization', `Bearer ${adminToken()}`);

module.exports = { adminToken, authed };
