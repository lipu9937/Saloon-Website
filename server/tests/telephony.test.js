process.env.TELEPHONY_WEBHOOK_SECRET = 'test-secret';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const { verifySignature } = require('../src/services/telephony');

const sign = (body) => crypto.createHmac('sha256', 'test-secret').update(body).digest('hex');

test('accepts a correctly signed webhook body', () => {
  const body = Buffer.from('{"callId":"1","event":"missed_call"}');
  assert.equal(verifySignature(body, sign(body)), true);
});

test('rejects wrong, missing or tampered signatures', () => {
  const body = Buffer.from('{"callId":"1"}');
  assert.equal(verifySignature(body, 'abc'), false);
  assert.equal(verifySignature(body, undefined), false);
  assert.equal(verifySignature(Buffer.from('{"callId":"2"}'), sign(body)), false);
});
