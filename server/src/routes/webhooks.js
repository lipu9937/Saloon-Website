const router = require('express').Router();
const { verifySignature, handleCallEvent } = require('../services/telephony');
const { wrap, HttpError } = require('../utils/http');
const env = require('../config/env');

// Incoming-call events from a telephony provider. Body: { callId, event: "missed_call", from: "+91..." }
// Header x-signature: HMAC-SHA256 (hex) of the raw request body with TELEPHONY_WEBHOOK_SECRET.
router.post('/telephony/call', wrap(async (req, res) => {
  if (!env.telephonySecret) throw new HttpError(503, 'Telephony webhook is not configured');
  if (!verifySignature(req.rawBody, req.headers['x-signature'])) throw new HttpError(401, 'Invalid signature');
  const { callId, event, from } = req.body || {};
  res.json(await handleCallEvent({ callId, event, from }));
}));

module.exports = router;
